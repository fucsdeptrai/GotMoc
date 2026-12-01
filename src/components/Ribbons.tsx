import { useEffect, useRef } from "react";

interface RibbonsProps {
  interactionTarget?: HTMLElement;
  interactive?: boolean;
  driftSpeed?: number;
  colors?: readonly string[];
  baseSpring?: number;
  baseFriction?: number;
  baseThickness?: number;
  offsetFactor?: number;
  maxAge?: number;
  pointCount?: number;
  speedMultiplier?: number;
  enableFade?: boolean;
  enableShaderEffect?: boolean;
  effectAmplitude?: number;
  backgroundColor?: readonly [number, number, number, number];
}

const palette = ["#8B5A2B", "#C49A6C", "#E2C6A6"];
const transparent = [0, 0, 0, 0] as const;
const frameLength = 1000 / 60;
const stride = 8;

type Point = { x: number; y: number };

const vertex = `
  precision highp float;
  attribute vec2 aPosition;
  attribute vec2 aNext;
  attribute vec2 aPrevious;
  attribute float aSide;
  attribute float aAge;
  uniform vec2 uResolution;
  uniform float uDPR;
  uniform float uThickness;
  uniform float uTime;
  uniform float uAmplitude;
  varying float vAge;

  void main() {
    vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
    vec2 delta = (aNext - aPrevious) * aspect;
    float segment = length(delta);
    vec2 tangent = delta / max(segment, 0.00001);
    vec2 normal = vec2(-tangent.y, tangent.x) / aspect;
    float taper = mix(1.0, 0.1, pow(abs(aAge - 0.5) * 2.0, 2.0));
    normal *= taper * smoothstep(0.0, 0.02, segment) * uThickness * uDPR / uResolution.y;
    vec2 position = aPosition - normal * aSide;
    position += normal * sin(uTime + aPosition.x * 10.0) * uAmplitude;
    vAge = aAge;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const fragment = `
  precision mediump float;
  uniform vec3 uColor;
  uniform float uFade;
  varying float vAge;

  void main() {
    float opacity = 0.35 * (1.0 - uFade * smoothstep(0.0, 1.0, vAge));
    gl_FragColor = vec4(uColor, opacity);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, text: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, text);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function createRenderer(background: NonNullable<RibbonsProps["backgroundColor"]>, fade: boolean, amplitude: number) {
  const canvas = document.createElement("canvas");
  let gl: WebGLRenderingContext | null;
  try {
    gl = canvas.getContext("webgl", { alpha: true, depth: false, antialias: true, powerPreference: "low-power" });
  } catch {
    return null;
  }
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, vertex);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  if (vs && fs && program) {
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
  }
  if (vs) gl.deleteShader(vs);
  if (fs) gl.deleteShader(fs);
  if (!program) return null;
  const buffer = vs && fs && gl.getProgramParameter(program, gl.LINK_STATUS) ? gl.createBuffer() : null;
  if (!buffer) {
    gl.deleteProgram(program);
    return null;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const attributes = [
    ["aPosition", 2, 0], ["aNext", 2, 2], ["aPrevious", 2, 4], ["aSide", 1, 6], ["aAge", 1, 7]
  ] as const;
  for (const [name, size, offset] of attributes) {
    const attribute = gl.getAttribLocation(program, name);
    if (attribute < 0) continue;
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, stride * 4, offset * 4);
  }
  const resolution = gl.getUniformLocation(program, "uResolution");
  const dprUniform = gl.getUniformLocation(program, "uDPR");
  const thicknessUniform = gl.getUniformLocation(program, "uThickness");
  const timeUniform = gl.getUniformLocation(program, "uTime");
  const colorUniform = gl.getUniformLocation(program, "uColor");
  gl.uniform1f(gl.getUniformLocation(program, "uFade"), Number(fade));
  gl.uniform1f(gl.getUniformLocation(program, "uAmplitude"), amplitude);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(background[0] * background[3], background[1] * background[3], background[2] * background[3], background[3]);

  let sized = false;
  return {
    canvas,
    resize(width: number, height: number) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.round(width * dpr));
      const pixelHeight = Math.max(1, Math.round(height * dpr));
      if (!sized || pixelWidth !== canvas.width || pixelHeight !== canvas.height) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        gl.viewport(0, 0, pixelWidth, pixelHeight);
        gl.uniform2f(resolution, pixelWidth, pixelHeight);
        sized = true;
      }
      gl.uniform1f(dprUniform, dpr);
    },
    draw(vertices: Float32Array, time: number, pointsPerLine: number, lines: { color: number; thickness: number }[]) {
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(timeUniform, time);
      lines.forEach(({ color, thickness }, index) => {
        gl.uniform3f(colorUniform, ((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
        gl.uniform1f(thicknessUniform, thickness);
        gl.drawArrays(gl.TRIANGLE_STRIP, index * pointsPerLine * 2, pointsPerLine * 2);
      });
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      canvas.remove();
    }
  };
}

export function Ribbons({
  interactionTarget,
  interactive = true,
  driftSpeed = 1,
  colors = palette,
  baseSpring = .025,
  baseFriction = .9,
  baseThickness = 26,
  offsetFactor = .04,
  maxAge = 450,
  pointCount = 50,
  speedMultiplier = .45,
  enableFade = true,
  enableShaderEffect = true,
  effectAmplitude = 1.2,
  backgroundColor = transparent
}: RibbonsProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const area = interactionTarget ?? container?.parentElement;
    if (!container || !area || !colors.length || typeof window.WebGLRenderingContext === "undefined") return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const count = Math.max(2, Math.floor(pointCount));
    const target: Point = { x: .18, y: -.45 };
    const center = (colors.length - 1) / 2;
    const lines = colors.map((color, index) => {
      const offset = index - center;
      const points = Array.from({ length: count }, (_, i) => {
        const age = i / (count - 1);
        return { x: target.x + offset * offsetFactor - .54 * age, y: target.y + offset * .025 + .12 * Math.sin(age * Math.PI) };
      });
      return {
        points, velocity: { x: 0, y: 0 },
        offsetX: offset * offsetFactor, offsetY: offset * .025,
        spring: baseSpring + offset * .002, friction: baseFriction,
        thickness: baseThickness + offset * 1.2,
        color: Number.parseInt(color.slice(1), 16)
      };
    });
    const vertices = new Float32Array(lines.length * count * 2 * stride);
    let renderer: ReturnType<typeof createRenderer> = null;
    let unavailable = false;
    let inView = !("IntersectionObserver" in window);
    let tracking = false;
    let frame: number | undefined;
    let lastTime = 0;
    let phase = 0;

    function stop() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      lastTime = 0;
    }

    function frameStep(time: number) {
      const elapsed = lastTime ? Math.min(time - lastTime, 50) : frameLength;
      const step = elapsed / frameLength;
      lastTime = time;
      phase += elapsed * driftSpeed / 1000;
      if (!tracking) {
        target.x = .18 + .59 * Math.sin(phase * .65);
        target.y = -.45 + .18 * Math.sin(phase * .85);
      }
      const follow = Number.isFinite(maxAge) && maxAge > 0
        ? Math.min(1, elapsed * speedMultiplier * (count - 1) / maxAge)
        : .9;

      let offset = 0;
      for (const line of lines) {
        const head = line.points[0];
        const friction = line.friction ** step;
        line.velocity.x = (line.velocity.x + (target.x + line.offsetX - head.x) * line.spring * step) * friction;
        line.velocity.y = (line.velocity.y + (target.y + line.offsetY - head.y) * line.spring * step) * friction;
        head.x += line.velocity.x * step;
        head.y += line.velocity.y * step;

        for (let i = 1; i < count; i++) {
          const point = line.points[i];
          const previous = line.points[i - 1];
          point.x += (previous.x - point.x) * follow;
          point.y += (previous.y - point.y) * follow;
        }
        for (let i = 0; i < count; i++) {
          const point = line.points[i];
          const next = line.points[Math.min(i + 1, count - 1)];
          const previous = line.points[Math.max(i - 1, 0)];
          for (let side = -1; side <= 1; side += 2) {
            vertices[offset++] = point.x;
            vertices[offset++] = point.y;
            vertices[offset++] = next.x;
            vertices[offset++] = next.y;
            vertices[offset++] = previous.x;
            vertices[offset++] = previous.y;
            vertices[offset++] = side;
            vertices[offset++] = i / (count - 1);
          }
        }
      }
      renderer?.draw(vertices, phase, count, lines);
      frame = requestAnimationFrame(frameStep);
    }

    function contextLost() {
      unavailable = true;
      stop();
      if (renderer) renderer.canvas.hidden = true;
    }

    function sync() {
      if (renderer) renderer.canvas.hidden = motion.matches || unavailable;
      const width = container!.clientWidth;
      const height = container!.clientHeight;
      if (!inView || document.hidden || motion.matches || unavailable || !width || !height) {
        stop();
        return;
      }
      if (!renderer) {
        renderer = createRenderer(backgroundColor, enableFade, enableShaderEffect ? effectAmplitude : 0);
        if (!renderer) {
          unavailable = true;
          return;
        }
        renderer.canvas.addEventListener("webglcontextlost", contextLost);
        container!.append(renderer.canvas);
      }
      renderer.resize(width, height);
      if (frame === undefined) frame = requestAnimationFrame(frameStep);
    }

    function updateTarget(x: number, y: number) {
      if (!renderer || !inView || motion.matches || unavailable) return;
      const bounds = area!.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      tracking = true;
      target.x = (x - bounds.left) * 2 / bounds.width - 1;
      target.y = 1 - (y - bounds.top) * 2 / bounds.height;
    }
    const mouseMove = (event: MouseEvent) => updateTarget(event.clientX, event.clientY);
    const touchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) updateTarget(touch.clientX, touch.clientY);
    };
    const release = () => { tracking = false; };

    const visibility = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (!inView) release();
      sync();
    }) : null;
    const resize = "ResizeObserver" in window ? new ResizeObserver(sync) : null;
    visibility?.observe(container);
    resize?.observe(container);
    window.addEventListener("resize", sync);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    if (interactive) {
      area.addEventListener("mousemove", mouseMove);
      area.addEventListener("mouseleave", release);
      area.addEventListener("touchmove", touchMove, { passive: true });
      area.addEventListener("touchend", release);
      area.addEventListener("touchcancel", release);
    }
    sync();

    return () => {
      stop();
      visibility?.disconnect();
      resize?.disconnect();
      window.removeEventListener("resize", sync);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      if (interactive) {
        area.removeEventListener("mousemove", mouseMove);
        area.removeEventListener("mouseleave", release);
        area.removeEventListener("touchmove", touchMove);
        area.removeEventListener("touchend", release);
        area.removeEventListener("touchcancel", release);
      }
      renderer?.canvas.removeEventListener("webglcontextlost", contextLost);
      renderer?.dispose();
    };
  }, [interactionTarget, interactive, driftSpeed, colors, baseSpring, baseFriction, baseThickness, offsetFactor, maxAge, pointCount, speedMultiplier, enableFade, enableShaderEffect, effectAmplitude, backgroundColor]);

  return <div ref={containerRef} className="ribbons-canvas" aria-hidden="true" />;
}

export default Ribbons;
