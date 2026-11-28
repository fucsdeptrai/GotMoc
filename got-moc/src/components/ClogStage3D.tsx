import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  Box3, CatmullRomCurve3, Group, LatheGeometry, MathUtils, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, Vector2, Vector3,
  type Material, type Object3D
} from "three";

const ASSET_DIRECTORY = "assets/showcase/";
const STUDIO_ENVIRONMENT_PATH = ASSET_DIRECTORY + "studio_small_03_1k.hdr";
export const CLOG_MODELS = [
  { slug: "wabi", path: ASSET_DIRECTORY + "wabi.glb" },
  { slug: "re-play", path: ASSET_DIRECTORY + "re-play.glb", excludeNode: "Chiếc trái · trục di chuyển" },
  { slug: "sabi", path: ASSET_DIRECTORY + "sabi.glb" },
  { slug: "uy-linh-moc", path: ASSET_DIRECTORY + "uy-linh-moc.glb" },
  { slug: "uyen-moc", path: ASSET_DIRECTORY + "uyen-moc.glb" }
];
const MODEL_PATHS = CLOG_MODELS.map(({ path }) => path);
const FLOOR_Y = -.06;
const PLINTHS = [
  { x: 0, z: 0, top: .32, radius: .75, color: "#d3c4ab" },
  { x: -1.57, z: -.69, top: .34, radius: .525, color: "#bdb9ad" },
  { x: -.633, z: -1.72, top: .48, radius: .525, color: "#d4c4a4" },
  { x: .633, z: -1.72, top: .48, radius: .525, color: "#c9b28c" },
  { x: 1.57, z: -.69, top: .34, radius: .525, color: "#b69575" }
];
const SLOTS = PLINTHS.map(({ x, top, z }) => new Vector3(x, top, z));
const ORBIT = new CatmullRomCurve3(SLOTS, true);

const HERO_LENGTH = 1.19;
const HERO_ROTATION: [number, number, number] = [0, -Math.PI / 6, 0];
const HERO_ANGLE = HERO_ROTATION[1];
const VIEW_TARGET = new Vector3(0, .54, 0);
const OVERVIEW_POSITION: [number, number, number] = [0, .9, 3.05];
const OVERVIEW_DISTANCE = new Vector3(...OVERVIEW_POSITION).distanceTo(VIEW_TARGET);
const FOCUS_DISTANCE = 1.95;

export function wrapClog(index: number) {
  return MathUtils.euclideanModulo(index, CLOG_MODELS.length);
}

const glbName = (name: string) => name.replace(/[\s_|]/g, "").toLowerCase();

function roundedStone(radius: number, height: number) {
  const bevel = Math.min(.035, height / 4);
  return new LatheGeometry([
    [0, 0], [radius - bevel, 0], [radius - bevel * .3, bevel * .3],
    [radius, bevel], [radius, height - bevel],
    [radius - bevel * .3, height - bevel * .3], [radius - bevel, height], [0, height]
  ].map(([x, y]) => new Vector2(x, y)), 64);
}

function stoneFinish(color: string) {
  const material = new MeshStandardMaterial({ color, roughness: .98 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vStonePosition;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvStonePosition = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `
        #include <common>
        varying vec3 vStonePosition;
        float stoneHash(vec3 p) {
          return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
        }
        float stoneGrain(vec3 p) {
          vec3 i = floor(p);
          vec3 t = fract(p);
          t = t * t * (3. - 2. * t);
          vec4 a = vec4(stoneHash(i), stoneHash(i + vec3(0., 1., 0.)),
            stoneHash(i + vec3(0., 0., 1.)), stoneHash(i + vec3(0., 1., 1.)));
          i.x += 1.;
          vec4 b = vec4(stoneHash(i), stoneHash(i + vec3(0., 1., 0.)),
            stoneHash(i + vec3(0., 0., 1.)), stoneHash(i + vec3(0., 1., 1.)));
          vec4 grain = mix(a, b, t.x);
          return mix(mix(grain.x, grain.y, t.y), mix(grain.z, grain.w, t.y), t.z);
        }
      `)
      .replace("#include <color_fragment>", `
        #include <color_fragment>
        float mottling = stoneGrain(vStonePosition * 18.);
        float pores = stoneGrain(vStonePosition * 115.);
        diffuseColor.rgb *= .89 + mottling * .16 - smoothstep(.68, .91, pores) * .21;
      `);
  };
  return material;
}

function createPlinths() {
  return PLINTHS.map(({ x, z, top, radius, color }, index) => {
    const stand = new Group();
    stand.position.set(x, FLOOR_Y, z);
    const finish = stoneFinish(color);
    const cap = index === 0 ? top - FLOOR_Y : .085;
    const surface = new Mesh(roundedStone(radius, cap), finish);
    surface.position.y = top - FLOOR_Y - cap;
    stand.add(surface);
    if (index > 0) {
      stand.add(new Mesh(roundedStone(radius * .58, surface.position.y + .012), finish));
    }
    for (const mesh of stand.children) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    return stand;
  });
}

function centerClog(source: Object3D, config: typeof CLOG_MODELS[number], anisotropy: number) {
  const { slug, excludeNode } = config;
  const isUyenMoc = slug === "uyen-moc";
  const model = source.clone(true);
  if (excludeNode) model.children.find(child => glbName(child.name) === glbName(excludeNode))?.removeFromParent();
  const finishes = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  model.traverse(object => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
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
      const ivoryBrocade = material.name.startsWith("Gấm trắng");
      if (ivoryBrocade || material.name.startsWith("Uyển Mộc · gấm")) {
        for (const texture of [finish.map, finish.normalMap, finish.roughnessMap]) {
          if (texture && texture.anisotropy !== anisotropy) {
            texture.anisotropy = anisotropy;
            texture.needsUpdate = true;
          }
        }
        if (finish instanceof MeshPhysicalMaterial) finish.sheen *= .65;
      }
      if (finish.map) {
        // Adjust the baked base color before lighting, leaving normal and roughness maps intact.
        const pivot = isUyenMoc || ivoryBrocade ? ".76" : ".48";
        const gamma = isUyenMoc ? "1.6" : ivoryBrocade ? "1.43" : "1.22";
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
  const plinths = useMemo(createPlinths, []);
  const { camera, gl, size, invalidate } = useThree();
  const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const clogs = useMemo(() => models.map((model, index) =>
    centerClog(model.scene, CLOG_MODELS[index], anisotropy)), [models, anisotropy]);
  const groups = useRef<(Group | null)[]>([]);
  const dragging = useRef(false);
  const zoomTarget = useRef<number | null>(null);
  const cameraOffset = useMemo(() => new Vector3(), []);
  const phase = useRef(step);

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
    plinths.forEach((plinth, index) => { plinth.visible = index === 0 || !closeUp; });

    const moving = !reducedMotion && Math.abs(step - phase.current) > .002;
    phase.current = moving ? MathUtils.damp(phase.current, step, 8, delta) : step;

    groups.current.forEach((group, index) => {
      if (!group) return;
      group.visible = !closeUp || index === active;
      const slot = wrapClog(index - phase.current);
      const settledSlot = Number.isInteger(slot);
      if (settledSlot) group.position.copy(SLOTS[slot]);
      else {
        ORBIT.getPoint(slot / SLOTS.length, group.position);
        const progress = slot % 1;
        group.position.y += Math.sin(Math.PI * progress) * .15;
      }

      const heroWeight = 1 - Math.min(1, Math.min(slot, SLOTS.length - slot));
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
      {plinths.map((plinth, index) => <primitive key={index} object={plinth} />)}
      <hemisphereLight color="#fff5e6" groundColor="#b9a58c" intensity={1.2} />
      <directionalLight
        castShadow position={[3.4, 5, 1.9]} color="#fff1d9" intensity={2.15}
        shadow-mapSize={[1024, 1024]} shadow-camera-left={-3.7} shadow-camera-right={3.7}
        shadow-camera-top={3.7} shadow-camera-bottom={-3.7} shadow-camera-far={13}
        shadow-normalBias={.018}
      />
      <mesh receiveShadow position={[0, FLOOR_Y - .002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[16, 16]} />
        <shadowMaterial opacity={.34} depthWrite={false} />
      </mesh>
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
        shadows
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
