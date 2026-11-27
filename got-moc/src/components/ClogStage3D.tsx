import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { ContactShadows, Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  Box3, CatmullRomCurve3, Color, Group, MathUtils, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, Vector3,
  type Material, type Object3D
} from "three";

const ASSET_DIRECTORY = "assets/showcase/";
export const STAGE_MODEL_PATH = ASSET_DIRECTORY + "carousel-stage.glb";
const STUDIO_ENVIRONMENT_PATH = ASSET_DIRECTORY + "studio_small_03_1k.hdr";
export const CLOG_MODELS = [
  { slug: "wabi", path: ASSET_DIRECTORY + "wabi.glb" },
  { slug: "re-play", path: ASSET_DIRECTORY + "re-play.glb", excludeNode: "Chiếc trái · trục di chuyển" },
  { slug: "sabi", path: ASSET_DIRECTORY + "sabi.glb" },
  { slug: "uy-linh-moc", path: ASSET_DIRECTORY + "uy-linh-moc.glb" },
  { slug: "uyen-moc", path: ASSET_DIRECTORY + "uyen-moc.glb" }
];
const MODEL_PATHS = [STAGE_MODEL_PATH, ...CLOG_MODELS.map(({ path }) => path)];

const PEDESTALS = [
  "Hero | Basalt upper body",
  "Satellite 01 | Basalt disc", "Satellite 02 | Basalt disc",
  "Satellite 03 | Basalt disc", "Satellite 04 | Basalt disc"
];
const HERO_LENGTH = 1.19;
const HERO_ROTATION: [number, number, number] = [0, -Math.PI / 6, 0];
const HERO_ANGLE = HERO_ROTATION[1];
const VIEW_TARGET = new Vector3(0, .54, 0);
const OVERVIEW_POSITION: [number, number, number] = [0, .9, 3.05];
const OVERVIEW_DISTANCE = new Vector3(...OVERVIEW_POSITION).distanceTo(VIEW_TARGET);
const FOCUS_DISTANCE = 1.95;
const AMBER = "#F5C77E";

export function wrapClog(index: number) {
  return MathUtils.euclideanModulo(index, CLOG_MODELS.length);
}

const glbName = (name: string) => name.replace(/[\s_|]/g, "").toLowerCase();

function prepareStage(source: Object3D) {
  const importedStage = source.getObjectByName("Carousel_Stage") ?? source;
  const stage = importedStage.clone(true);
  // The Blender cyclorama would add a hard edge when the user orbits the stage.
  stage.getObjectByName("Curved_concrete_studio")?.removeFromParent();
  stage.updateMatrixWorld(true);

  const surfaces = PEDESTALS.map(name => {
    let surface: Object3D | undefined;
    stage.traverse(object => {
      if (glbName(object.name) === glbName(name)) {
        surface = object;
      }
    });
    if (!surface) throw new Error("Missing showcase pedestal: " + name);
    return surface;
  });
  const slots = surfaces.map(surface => {
    const bounds = new Box3().setFromObject(surface, true);
    const top = bounds.getCenter(new Vector3());
    top.y = bounds.max.y;
    return top;
  });
  return { stage, satellites: surfaces.slice(1), slots, orbit: new CatmullRomCurve3(slots, true) };
}

function centerClog(source: Object3D, config: typeof CLOG_MODELS[number]) {
  const { slug, excludeNode } = config;
  const isUyenMoc = slug === "uyen-moc";
  const model = source.clone(true);
  if (excludeNode) model.children.find(child => glbName(child.name) === glbName(excludeNode))?.removeFromParent();
  const finishes = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  model.traverse(object => {
    if (!(object instanceof Mesh)) return;
    const tune = (material: Material) => {
      if (!(material instanceof MeshStandardMaterial) || (!material.metalnessMap && material.metalness >= .5)) return material;
      const existing = finishes.get(material);
      if (existing) return existing;

      // Keep the baked maps and reduce the studio reflections over wood and fabric.
      const finish = material.clone();
      if (finish instanceof MeshPhysicalMaterial) {
        finish.specularIntensity *= .45;
        finish.clearcoat *= .25;
        if (!finish.roughnessMap) finish.roughness = Math.max(finish.roughness, .68);
      }
      if (finish.map) {
        // Adjust the baked base color before lighting, leaving normal and roughness maps intact.
        const pivot = isUyenMoc ? ".76" : ".48";
        const gamma = isUyenMoc ? "1.6" : "1.22";
        finish.customProgramCacheKey = () => `clog-contrast-${pivot}-${gamma}`;
        finish.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
            #include <map_fragment>
            float luma = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
            float value = sqrt(clamp(luma, 0., 1.));
            float adjusted = value < ${pivot}
              ? ${pivot} * pow(value / ${pivot}, ${gamma})
              : 1. - (1. - ${pivot}) * pow((1. - value) / (1. - ${pivot}), ${gamma});
            diffuseColor.rgb *= adjusted * adjusted / max(luma, .0001);
          `);
        };
      }
      finishes.set(material, finish);
      return finish;
    };
    object.material = Array.isArray(object.material) ? object.material.map(tune) : tune(object.material);
  });
  const bounds = new Box3().setFromObject(model, true);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const scale = HERO_LENGTH / Math.max(size.x, size.z);

  const pivot = new Group();
  pivot.add(model);
  model.position.sub(new Vector3(center.x, bounds.min.y, center.z));
  pivot.scale.setScalar(scale);
  return pivot;
}

function AmberHalo() {
  const uniforms = useMemo(() => ({ amber: { value: new Color(AMBER) } }), []);
  return (
    <mesh position={[0, .161, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec2 point;
          void main() {
            point = (uv - .5) * 2.;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }
        `}
        fragmentShader={`
          varying vec2 point;
          uniform vec3 amber;
          void main() {
            float distanceToRing = abs(length(point) - .736);
            float glow = exp(-distanceToRing * 35.);
            gl_FragColor = vec4(amber, glow * .32);
            #include <colorspace_fragment>
          }
        `}
      />
    </mesh>
  );
}

type SceneProps = {
  step: number;
  auto: boolean;
  focusRequest: number;
  visible: boolean;
  reducedMotion: boolean;
  onPick: (index: number) => void;
  onReady: () => void;
};

function Scene({ step, auto, focusRequest, visible, reducedMotion, onPick, onReady }: SceneProps) {
  const models = useGLTF(MODEL_PATHS, false, true);
  const { stage, satellites, slots, orbit } = useMemo(() => prepareStage(models[0].scene), [models]);
  const clogs = useMemo(() => models.slice(1).map((model, index) => centerClog(model.scene, CLOG_MODELS[index])), [models]);
  const groups = useRef<(Group | null)[]>([]);
  const dragging = useRef(false);
  const zoomTarget = useRef<number | null>(null);
  const cameraOffset = useMemo(() => new Vector3(), []);
  const phase = useRef(step);
  const spotlightTarget = useMemo(() => new Group(), []);
  const { camera, size, invalidate } = useThree();
  const heroY = slots[0].y;

  useEffect(() => {
    if (!size.width || !size.height) return;
    const perspective = camera as PerspectiveCamera;
    const aspect = size.width / size.height;
    const fitWidth = 2 * Math.atan(Math.tan(MathUtils.degToRad(64 / 2)) / aspect);
    perspective.fov = Math.max(32, MathUtils.radToDeg(fitWidth));
    perspective.updateProjectionMatrix();
    invalidate();
  }, [camera, size.width, size.height, invalidate]);

  useLayoutEffect(() => {
    camera.lookAt(VIEW_TARGET);
  }, [camera]);

  useEffect(() => {
    if (!focusRequest) return;
    zoomTarget.current = Math.min(camera.position.distanceTo(VIEW_TARGET), FOCUS_DISTANCE);
    invalidate();
  }, [camera, focusRequest, invalidate]);

  useEffect(() => {
    onReady();
  }, [onReady]);

  useEffect(() => {
    if (visible) invalidate();
  }, [step, auto, visible, reducedMotion, invalidate]);

  useFrame((_, elapsed) => {
    const delta = Math.min(elapsed, .05);
    const target = zoomTarget.current;
    if (target !== null) {
      const distance = cameraOffset.copy(camera.position).sub(VIEW_TARGET).length();
      const done = reducedMotion || Math.abs(distance - target) < .005;
      const next = done ? target : MathUtils.damp(distance, target, 9, delta);
      camera.position.copy(cameraOffset.setLength(next).add(VIEW_TARGET));
      if (done) zoomTarget.current = null;
    }
    const active = wrapClog(step);
    const closeUp = focusRequest > 0 && (zoomTarget.current !== null ||
      camera.position.distanceTo(VIEW_TARGET) < OVERVIEW_DISTANCE - .025);
    satellites.forEach(disc => { disc.visible = !closeUp; });

    const moving = !reducedMotion && Math.abs(step - phase.current) > .002;
    phase.current = moving ? MathUtils.damp(phase.current, step, 8, delta) : step;

    groups.current.forEach((group, index) => {
      if (!group) return;
      group.visible = !closeUp || index === active;
      const slot = wrapClog(index - phase.current);
      const settledSlot = Number.isInteger(slot);
      if (settledSlot) group.position.copy(slots[slot]);
      else {
        orbit.getPoint(slot / slots.length, group.position);
        const progress = slot % 1;
        group.position.y += Math.sin(Math.PI * progress) * .15;
      }

      const heroWeight = 1 - Math.min(1, Math.min(slot, slots.length - slot));
      group.scale.setScalar(.7 + .3 * heroWeight);

      if (!moving && index === active) {
        if (visible && auto && !dragging.current) group.rotation.y = (group.rotation.y + delta * .38) % (Math.PI * 2);
      } else {
        const angle = Math.atan2(Math.sin(HERO_ANGLE - group.rotation.y), Math.cos(HERO_ANGLE - group.rotation.y));
        group.rotation.y += angle * (reducedMotion ? 1 : 1 - Math.exp(-9 * delta));
      }
    });

    if (visible && (zoomTarget.current !== null || moving || (auto && !dragging.current) || groups.current.some((group, index) =>
      group && index !== active &&
      Math.abs(Math.sin((HERO_ANGLE - group.rotation.y) / 2)) > .002))) invalidate();
  });

  function pick(event: ThreeEvent<MouseEvent>, index: number) {
    if (!groups.current[index]?.visible || event.delta > 5 || event.nativeEvent.detail > 1) return;
    event.stopPropagation();
    onPick(index);
  }

  return (
    <>
      <primitive object={stage} />
      <primitive object={spotlightTarget} position={[0, heroY, 0]} />
      <spotLight
        position={[.1, 3.4, .8]} target={spotlightTarget} color="#FFE0B2"
        intensity={12} angle={.73} penumbra={.85}
      />
      <hemisphereLight color="#FFF4E5" groundColor="#A7836E" intensity={1.12} />
      <directionalLight color="#FFF4E8" position={[-2, 2.8, 1.4]} intensity={.65} />
      <pointLight color={AMBER} position={[0, .16, .72]} intensity={.25} distance={.8} />
      <AmberHalo />
      {clogs.map((clog, index) => (
        <group
          key={CLOG_MODELS[index].slug}
          ref={group => { groups.current[index] = group; }}
          rotation={HERO_ROTATION}
          onClick={event => pick(event, index)}
        >
          <primitive object={clog} />
        </group>
      ))}
      <ContactShadows
        position={[0, heroY + .001, 0]} scale={1.38} resolution={128}
        opacity={.48} blur={2.6} far={.65}
      />
      {focusRequest > 0 && (
        <OrbitControls
          enablePan={false} enableDamping={!reducedMotion} target={VIEW_TARGET}
          minPolarAngle={.24} maxPolarAngle={1.49} minDistance={1.3} maxDistance={OVERVIEW_DISTANCE}
          onStart={() => { dragging.current = true; zoomTarget.current = null; }}
          onEnd={() => { dragging.current = false; invalidate(); }}
        />
      )}
    </>
  );
}

class StageBoundary extends Component<{ children: ReactNode; onUnavailable: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onUnavailable();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function ClogStage3D({ onUnavailable, ...sceneProps }: SceneProps & { onUnavailable: () => void }) {
  return (
    <StageBoundary onUnavailable={onUnavailable}>
      <Canvas
        camera={{ position: OVERVIEW_POSITION, fov: 32, near: .05, far: 30 }}
        dpr={[1, 1.6]}
        frameloop="demand"
        gl={{ alpha: true, antialias: true }}
        fallback={<span>Trình duyệt không hỗ trợ WebGL.</span>}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", onUnavailable, { once: true });
        }}
      >
        <Suspense fallback={null}>
          <Environment files={STUDIO_ENVIRONMENT_PATH} environmentIntensity={.3} />
          <Scene {...sceneProps} />
        </Suspense>
      </Canvas>
    </StageBoundary>
  );
}
