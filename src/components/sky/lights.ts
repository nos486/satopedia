import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  OneFactor,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  Vector3,
  ZeroFactor,
} from "three";
import type { Vec } from "@/lib/sky/directions";
import { starVector } from "@/lib/sky/heavens";
import { MOON_SURFACE } from "./worlds";

/** How far away the sky is drawn. Everything in it is a direction, so only the order matters. */
export const SKY = 100;
const ANGLE = 180 / 32767;

/** Adds light and leaves the picture as see-through as it was, for the times when a camera's picture is behind it. */
const adding = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;
const additive = { ...adding, transparent: true, depthTest: false, depthWrite: false };

/** The colour of a star, from hot blue to cool orange, for its B−V. */
function starColor(bv: number): Color {
  const [blue, white, orange] = [new Color("#a9c6ff"), new Color("#fffaf2"), new Color("#ffb87a")];
  return bv < 0.4 ? blue.lerp(white, Math.max(0, (bv + 0.3) / 0.7)) : white.lerp(orange, Math.min(1, (bv - 0.4) / 1.3));
}

/** Real stars. The points turn with the sky. */
export function createStars(data: Int16Array) {
  const count = data.length / 4;
  const position = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const magnitude = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    position.set(starVector(data[i * 4]! * ANGLE, data[i * 4 + 1]! * ANGLE).map((v) => v * SKY), i * 3);
    starColor(data[i * 4 + 3]! / 1000).toArray(color, i * 3);
    magnitude[i] = data[i * 4 + 2]! / 1000;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setAttribute("magnitude", new BufferAttribute(magnitude, 1));
  const uniforms = {
    uScale: { value: 1 },
    uFaintest: { value: 5 },
    uFade: { value: 0 },
    uTime: { value: 0 },
    uTwinkle: { value: 1 },
  };
  const material = new ShaderMaterial({
    ...additive,
    uniforms,
    vertexShader: `
      attribute vec3 color;
      attribute float magnitude;
      uniform float uScale;
      uniform float uFaintest;
      uniform float uFade;
      uniform float uTime;
      uniform float uTwinkle;
      varying vec3 vColor;
      varying float vBright;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        float up = normalize(world.xyz).y;
        // Air near the horizon dims the stars and makes them flicker.
        float margin = uFaintest - magnitude - 0.25 / max(up, 0.04);
        float seed = fract(sin(dot(position.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float flicker = sin(uTime * (3.0 + seed * 5.0) + seed * 40.0) * sin(uTime * (1.3 + seed * 2.0) + seed * 17.0);
        float swing = uTwinkle * mix(0.38, 0.10, smoothstep(0.1, 0.8, up));
        float shown = smoothstep(-0.2, 1.4, margin) * smoothstep(-0.01, 0.03, up);
        vColor = color * uFade * shown * (0.55 + 0.45 * smoothstep(0.0, 4.0, margin)) * (1.0 + flicker * swing);
        vBright = smoothstep(3.6, 6.2, margin);
        gl_PointSize = shown <= 0.0 ? 0.0 : clamp(2.0 + max(margin, 0.0) * 1.15 + vBright * 7.0, 2.0, 19.0) * uScale;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vBright;
      void main() {
        vec2 at = (gl_PointCoord - 0.5) * 2.0;
        float away = length(at);
        float core = exp(-away * away * mix(4.0, 26.0, vBright));
        float halo = exp(-away * 4.2) * 0.35 * vBright;
        float rays = exp(-abs(at.x) * 34.0) * exp(-abs(at.y) * 4.5) + exp(-abs(at.y) * 34.0) * exp(-abs(at.x) * 4.5);
        gl_FragColor = vec4(vColor * (core + halo + rays * 0.5 * vBright) * (1.0 - smoothstep(0.75, 1.0, away)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return { points, uniforms };
}

/** The lines that join the stars of a constellation. */
export function createFigures(data: Int16Array) {
  const position = new Float32Array((data.length / 2) * 3);
  for (let i = 0; i < data.length / 2; i++) {
    position.set(starVector(data[i * 2]! * ANGLE, data[i * 2 + 1]! * ANGLE).map((v) => v * SKY), i * 3);
  }
  const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(position, 3));
  const lines = new LineSegments(geometry, new LineBasicMaterial({ ...additive, color: "#4f93a8", opacity: 0 }));
  lines.frustumCulled = false;
  return lines;
}

/** Points of light that move: satellites and planets. Sizes are in pixels. */
export function createGlints(capacity: number) {
  const position = new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
  const color = new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
  const shape = new BufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", color);
  geometry.setAttribute("shape", shape); // size, and how much it sparkles
  const uniforms = { uScale: { value: 1 } };
  const material = new ShaderMaterial({
    ...additive,
    uniforms,
    vertexShader: `
      attribute vec3 color;
      attribute vec2 shape;
      uniform float uScale;
      varying vec3 vColor;
      varying float vSpark;
      void main() {
        vColor = color;
        vSpark = shape.y;
        gl_PointSize = shape.x * uScale;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vSpark;
      void main() {
        vec2 at = (gl_PointCoord - 0.5) * 2.0;
        float away = length(at);
        float strength = max(vColor.r, max(vColor.g, vColor.b));
        vec3 core = mix(vColor, vec3(strength), 0.6) * exp(-away * away * 30.0) * 1.3;
        float rays = exp(-abs(at.x) * 40.0) * exp(-abs(at.y) * 3.6) + exp(-abs(at.y) * 40.0) * exp(-abs(at.x) * 3.6);
        vec3 glow = vColor * (exp(-away * 5.0) * 0.42 + rays * 0.7 * vSpark);
        gl_FragColor = vec4((core + glow) * (1.0 - smoothstep(0.7, 1.0, away)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  let used = 0;
  return {
    points,
    uniforms,
    begin: () => void (used = 0),
    add(direction: Vec, tint: Color, strength: number, size: number, spark = 0) {
      if (used >= capacity || strength <= 0.004) return;
      position.setXYZ(used, direction[0] * SKY, direction[1] * SKY, direction[2] * SKY);
      color.setXYZ(used, tint.r * strength, tint.g * strength, tint.b * strength);
      shape.setXY(used, size, spark);
      used++;
    },
    end() {
      geometry.setDrawRange(0, used);
      for (const attribute of [position, color, shape]) attribute.needsUpdate = true;
    },
  };
}

/** A line across the sky with an even width on screen. */
export function createRibbon(capacity: number, tint: string, style: "belt" | "path" | "trail" | "signal" | "horizon") {
  const position = new BufferAttribute(new Float32Array(capacity * 6), 3).setUsage(DynamicDrawUsage);
  const next = new BufferAttribute(new Float32Array(capacity * 6), 3).setUsage(DynamicDrawUsage);
  const place = new BufferAttribute(new Float32Array(capacity * 4), 2).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("next", next);
  geometry.setAttribute("place", place); // side, then degrees along the line, or the share of a trail
  geometry.setIndex(Array.from({ length: capacity - 1 }, (_, i) => [0, 1, 2, 2, 1, 3].map((v) => v + i * 2)).flat());
  const uniforms = {
    uColor: { value: new Color(tint) },
    uFade: { value: 0 },
    uWidth: { value: 6 },
    uTime: { value: 0 },
    uScreen: { value: new Vector2(1, 1) },
  };
  const material = new ShaderMaterial({
    ...additive,
    uniforms,
    side: 2,
    defines: { [style.toUpperCase()]: "" },
    vertexShader: `
      attribute vec3 next;
      attribute vec2 place;
      uniform float uWidth;
      uniform vec2 uScreen;
      varying vec2 vPlace;
      varying float vUp;
      void main() {
        vPlace = place;
        vUp = normalize(position).y;
        vec4 here = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 there = projectionMatrix * modelViewMatrix * vec4(next, 1.0);
        vec2 along = (there.xy / max(there.w, 0.01) - here.xy / max(here.w, 0.01)) * uScreen;
        float size = length(along);
        along = size > 0.0 ? along / size : vec2(1.0, 0.0);
        here.xy += vec2(-along.y, along.x) * place.x * uWidth / uScreen * here.w;
        gl_Position = here;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uFade;
      uniform float uTime;
      varying vec2 vPlace;
      varying float vUp;
      void main() {
        float across = abs(vPlace.x);
        float strength = exp(-across * across * 26.0) + 0.22 * exp(-across * across * 4.0);
        #ifdef BELT
          float pulse = fract(vPlace.y / 24.0 - uTime * 0.07);
          strength *= 0.30 + 0.70 * smoothstep(0.62, 1.0, pulse) * (1.0 - smoothstep(0.985, 1.0, pulse));
        #endif
        #ifdef PATH
          strength *= 0.25 + 0.75 * smoothstep(0.2, 0.28, abs(fract(vPlace.y / 3.0 - uTime * 0.25) - 0.5));
        #endif
        #ifdef TRAIL
          strength *= vPlace.y * vPlace.y;
        #endif
        #ifdef SIGNAL
          // Down from the satellite, which is at 1, to the receiver at 0.
          float wave = fract(vPlace.y * 5.0 + uTime * 0.55);
          strength *= (0.22 + 0.78 * smoothstep(0.7, 1.0, wave) * (1.0 - smoothstep(0.98, 1.0, wave))) * smoothstep(0.0, 0.03, vPlace.y);
        #elif !defined(HORIZON)
          strength *= smoothstep(0.0, 0.06, vUp);
        #endif
        strength *= (1.0 - smoothstep(0.9, 1.0, across));
        gl_FragColor = vec4(uColor * strength * uFade, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  geometry.setDrawRange(0, 0);
  return {
    mesh,
    uniforms,
    /** `along` gives a place on the line for every point; without it the line counts its degrees. */
    set(points: readonly Vec[], along?: (i: number) => number) {
      const count = Math.min(points.length, capacity);
      let degrees = 0;
      for (let i = 0; i < count; i++) {
        const here = points[i]!;
        const before = points[i - 1] ?? here;
        const there = points[i + 1] ?? ([0, 1, 2] as const).map((axis) => 2 * here[axis] - before[axis]);
        degrees += (Math.hypot(here[0] - before[0], here[1] - before[1], here[2] - before[2]) * 180) / Math.PI;
        for (const side of [0, 1]) {
          position.setXYZ(i * 2 + side, here[0] * SKY, here[1] * SKY, here[2] * SKY);
          next.setXYZ(i * 2 + side, there[0]! * SKY, there[1]! * SKY, there[2]! * SKY);
          place.setXY(i * 2 + side, side * 2 - 1, along ? along(i) : degrees);
        }
      }
      geometry.setDrawRange(0, Math.max(0, count - 1) * 6);
      for (const attribute of [position, next, place]) attribute.needsUpdate = true;
    },
  };
}

/** The Moon is drawn larger than it is, or it would be a few pixels wide. */
export const MOON_ENLARGED = 4;
const ROOM = 2.4; // for the glow around the disc

/** The Moon in the sky, with its real phase. */
export function createMoon() {
  const uniforms = { uSun: { value: new Vector3() }, uFade: { value: 1 } };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vAt;
      varying vec3 vRight;
      varying vec3 vUp;
      varying vec3 vToward;
      void main() {
        vAt = (uv * 2.0 - 1.0) * ${ROOM.toFixed(1)};
        vRight = normalize(modelMatrix[0].xyz);
        vUp = normalize(modelMatrix[1].xyz);
        vToward = normalize(modelMatrix[2].xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uSun;
      uniform float uFade;
      varying vec2 vAt;
      varying vec3 vRight;
      varying vec3 vUp;
      varying vec3 vToward;
      ${MOON_SURFACE}
      void main() {
        float away = length(vAt);
        vec3 color = vec3(0.80, 0.86, 0.95);
        float cover = 0.0;
        if (away < 1.0) {
          vec3 inside = vec3(vAt, sqrt(1.0 - away * away));
          vec3 normal = vRight * inside.x + vUp * inside.y + vToward * inside.z;
          color = moonSurface(inside) * 1.25;
          // The dark side has the colour of the sky behind it.
          cover = (1.0 - smoothstep(0.97, 1.0, away)) * (smoothstep(-0.03, 0.25, dot(normal, uSun)) + 0.03);
        }
        // The fuller the Moon, the brighter the air around it.
        float full = 0.5 + 0.5 * dot(uSun, vToward);
        float glow = exp(-max(away - 1.0, 0.0) * 3.6) * (1.0 - smoothstep(1.7, 2.35, away)) * 0.16 * full;
        gl_FragColor = vec4(color, (away < 1.0 ? cover : glow) * uFade);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.scale.setScalar(SKY * Math.tan((0.26 * MOON_ENLARGED * Math.PI) / 180) * ROOM);
  return { mesh, uniforms };
}
