import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  Vector3,
  type Matrix4,
} from "three";
import { onGlobe } from "../globe/geometry";
import { random } from "./random";
import { METRE } from "./shots";

const fragmentShader = `
  varying vec3 vColor;
  void main() {
    float away = length(gl_PointCoord - 0.5) * 2.0;
    float glow = exp(-away * away * 3.5) * (1.0 - smoothstep(0.8, 1.0, away));
    gl_FragColor = vec4(vColor * glow, 1.0);
    #include <colorspace_fragment>
  }`;

const additive = { fragmentShader, blending: AdditiveBlending, transparent: true, depthTest: false, depthWrite: false };

function points(positions: Float32Array, colors: Float32Array, material: ShaderMaterial): Points {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  const result = new Points(geometry, material);
  result.frustumCulled = false;
  return result;
}

/**
 * The street lights of the home town. Each ring around the home, twice as wide as the one before, holds
 * equally many, so there is something to fly past at every height.
 */
export function createTown(count: number) {
  const next = random(42);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const warm = new Color("#ff9d3c");
  const pale = new Color("#ffe2b0");
  const cold = new Color("#9fd0e6");
  const color = new Color();
  for (let i = 0; i < count; i++) {
    const distance = 60 * 600 ** (next() ** 0.9);
    const angle = next() * 2 * Math.PI;
    let [x, z] = [distance * Math.cos(angle), distance * Math.sin(angle)];
    // Lights stand along streets, and the farther out, the wider the streets that still show.
    const spacing = 42 * 2 ** Math.max(0, Math.floor(Math.log2(distance / 160)));
    if (next() < 0.86) {
      if (next() < 0.5) x = Math.round(x / spacing) * spacing;
      else z = Math.round(z / spacing) * spacing;
    }
    [x, z] = [x * METRE, z * METRE];
    positions.set([x, 5 * METRE - (x * x + z * z) / 2, z], i * 3);
    color.copy(warm).lerp(next() < 0.12 ? cold : pale, next() * 0.8);
    const edge = Math.min(1, Math.max(0, (36_000 - distance) / 28_000));
    color.multiplyScalar((0.25 + 0.95 * next() ** 2) * edge).toArray(colors, i * 3);
  }
  const uniforms = { uScale: { value: 1 }, uFade: { value: 1 } };
  const material = new ShaderMaterial({
    ...additive,
    uniforms,
    vertexShader: `
      attribute vec3 color;
      uniform float uScale;
      uniform float uFade;
      varying vec3 vColor;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        float distance = -view.z;
        float size = clamp(${(9 * METRE).toExponential(4)} * projectionMatrix[1][1] / distance * 500.0, 1.6, 4.6);
        vColor = color * uFade * clamp(length(position) / distance * 9.0, 0.16, 1.0);
        gl_PointSize = size * uScale;
        gl_Position = projectionMatrix * view;
      }`,
  });
  return { points: points(positions, colors, material), uniforms };
}

/** The night lights of real cities, seen from space. `data` holds latitudes and longitudes, largest first. */
export function createCities(data: Int16Array, turn: Matrix4, sun: Vector3) {
  const count = data.length / 2;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new Color("#ffb55c");
  for (let i = 0; i < count; i++) {
    onGlobe(data[i * 2]! / 100, data[i * 2 + 1]! / 100, 1.0008).applyMatrix4(turn).toArray(positions, i * 3);
    const rank = 1 - i / count;
    color.clone().multiplyScalar(0.16 + 0.9 * rank ** 5).toArray(colors, i * 3);
  }
  const uniforms = { uScale: { value: 1 }, uFade: { value: 0 }, uSun: { value: sun }, uEye: { value: new Vector3() } };
  const material = new ShaderMaterial({
    ...additive,
    uniforms,
    vertexShader: `
      attribute vec3 color;
      uniform float uScale;
      uniform float uFade;
      uniform vec3 uSun;
      uniform vec3 uEye;
      varying vec3 vColor;
      void main() {
        vec3 fromHome = position - vec3(0.0, 1.0, 0.0);
        vec4 view = modelViewMatrix * vec4(fromHome, 1.0);
        float facing = dot(position, normalize(uEye - fromHome));
        float night = 1.0 - smoothstep(-0.10, 0.06, dot(position, uSun));
        vColor = color * uFade * night * smoothstep(0.0, 0.25, facing);
        gl_PointSize = clamp((1.6 + color.r * 3.0) * 3.4 / -view.z, 1.5, 5.5) * uScale;
        gl_Position = projectionMatrix * view;
      }`,
  });
  return { points: points(positions, colors, material), uniforms };
}

/** A made-up sky, as a backdrop. */
export function createStars(count: number) {
  const next = random(7);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    new Vector3().setFromSphericalCoords(1, Math.acos(2 * next() - 1), 2 * Math.PI * next()).toArray(positions, i * 3);
    const brightness = 0.2 + 0.8 * next() ** 5;
    colors.set([brightness * 0.92, brightness * 0.97, brightness], i * 3);
  }
  const uniforms = { uScale: { value: 1 }, uFade: { value: 1 }, uEye: { value: new Vector3() }, uAbove: { value: 0 } };
  const material = new ShaderMaterial({
    ...additive,
    uniforms,
    vertexShader: `
      attribute vec3 color;
      uniform float uScale;
      uniform float uFade;
      uniform vec3 uEye;
      uniform float uAbove;
      varying vec3 vColor;
      void main() {
        // The Earth hides the stars behind it.
        float along = dot(uEye + vec3(0.0, 1.0, 0.0), position);
        float hidden = step(along, 0.0) * step(uAbove, along * along);
        vColor = color * uFade * (1.0 - hidden);
        gl_PointSize = (1.5 + color.g * 2.2) * uScale;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }`,
  });
  return { points: points(positions, colors, material), uniforms };
}
