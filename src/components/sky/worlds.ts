import { Color, DoubleSide, Group, Mesh, RingGeometry, ShaderMaterial, SphereGeometry, type Vector3 } from "three";
import type { Planet } from "@/lib/sky/heavens";

/** The Moon's seas roughly where they are, seen with north up. The finer grain is made up. */
export const MOON_SURFACE = `
  float moonHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float moonNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(moonHash(i), moonHash(i + vec2(1, 0)), f.x), mix(moonHash(i + vec2(0, 1)), moonHash(i + vec2(1, 1)), f.x), f.y);
  }
  float moonSea(vec2 at, vec2 centre, float size) { return 1.0 - smoothstep(size * 0.55, size * 1.15, length(at - centre)); }
  vec3 moonSurface(vec3 n) {
    vec2 at = n.xy + (vec2(moonNoise(n.xy * 7.0), moonNoise(n.yx * 7.0 + 9.0)) - 0.5) * 0.14;
    float sea = moonSea(at, vec2(-0.30, 0.52), 0.30);
    sea = max(sea, moonSea(at, vec2(0.27, 0.45), 0.22));
    sea = max(sea, moonSea(at, vec2(0.48, 0.14), 0.24));
    sea = max(sea, moonSea(at, vec2(0.83, 0.28), 0.12));
    sea = max(sea, moonSea(at, vec2(0.74, -0.08), 0.17));
    sea = max(sea, moonSea(at, vec2(-0.62, 0.20), 0.36) * 0.9);
    sea = max(sea, moonSea(at, vec2(-0.25, -0.34), 0.24) * 0.85);
    float grain = moonNoise(n.xy * 22.0) * 0.6 + moonNoise(n.xy * 55.0) * 0.4;
    float tycho = exp(-pow(length(n.xy - vec2(-0.12, -0.70)) / 0.07, 2.0));
    return mix(vec3(0.74, 0.72, 0.67), vec3(0.30, 0.31, 0.32), sea * 0.85) * (0.78 + 0.34 * grain) + tycho * 0.25;
  }`;

const LOOKS: Record<Planet, { colors: [string, string, string]; bands: number; storm?: boolean }> = {
  mercury: { colors: ["#8f857b", "#6f675f", "#b2a89c"], bands: 0 },
  venus: { colors: ["#f0dcae", "#d8b777", "#fff1d0"], bands: 3 },
  mars: { colors: ["#c8683a", "#8a4127", "#e8a070"], bands: 0 },
  jupiter: { colors: ["#e0c8a4", "#a8744c", "#f4e8d4"], bands: 15, storm: true },
  saturn: { colors: ["#e8d3a0", "#c8a868", "#f6ead0"], bands: 11 },
};

/** The Moon or a planet close up, lit from the direction of `sun`. Its longest side is about 1. */
export function createWorld(name: Planet | "moon", sun: Vector3): Group {
  const group = new Group();
  const look = name === "moon" ? null : LOOKS[name];
  const hasRings = name === "saturn";
  const material = new ShaderMaterial({
    uniforms: {
      uSun: { value: sun },
      uColors: { value: (look?.colors ?? ["#fff", "#fff", "#fff"]).map((color) => new Color(color)) },
      uBands: { value: look?.bands ?? 0 },
      uStorm: { value: look?.storm ? 1 : 0 },
    },
    defines: look ? {} : { MOON: "" },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vAt;
      void main() {
        vAt = normalize(position);
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uSun;
      uniform vec3 uColors[3];
      uniform float uBands;
      uniform float uStorm;
      varying vec3 vNormal;
      varying vec3 vAt;
      ${MOON_SURFACE}
      float rough(vec3 p) {
        return moonNoise(p.xy * 4.0 + p.z * 3.0) * 0.5 + moonNoise(p.yz * 9.0 + p.x * 5.0) * 0.3 + moonNoise(p.zx * 21.0 + p.y * 8.0) * 0.2;
      }
      void main() {
        float light = smoothstep(-0.05, 0.9, dot(vNormal, uSun)) * 1.15 + 0.012;
        #ifdef MOON
          vec3 color = moonSurface(vAt);
        #else
          float grain = rough(vAt);
          float stripe = uBands > 0.0 ? sin(vAt.y * uBands + (grain - 0.5) * 1.6) * 0.5 + 0.5 : smoothstep(0.35, 0.65, grain);
          vec3 color = mix(uColors[0], uColors[1], stripe * 0.75);
          color = mix(color, uColors[2], smoothstep(0.55, 0.8, grain) * 0.5);
          vec2 spot = vec2(atan(vAt.x, vAt.z) * 0.8, (vAt.y + 0.36) * 1.9);
          color = mix(color, vec3(0.55, 0.16, 0.07), uStorm * (1.0 - smoothstep(0.12, 0.2, length(spot))));
        #endif
        gl_FragColor = vec4(color * light, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  group.add(new Mesh(new SphereGeometry(hasRings ? 0.23 : 0.42, 64, 48), material));
  if (hasRings) {
    const rings = new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      vertexShader: `
        varying float vAway;
        void main() {
          vAway = length(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying float vAway;
        void main() {
          float at = (vAway - 0.29) / 0.21;
          float gap = smoothstep(0.02, 0.035, abs(at - 0.68));
          float grain = 0.72 + 0.28 * sin(at * 90.0) * sin(at * 37.0);
          gl_FragColor = vec4(vec3(0.72, 0.60, 0.42) * grain, gap * smoothstep(0.0, 0.12, at) * (1.0 - smoothstep(0.94, 1.0, at)) * 0.9);
          #include <colorspace_fragment>
        }`,
    });
    group.add(new Mesh(new RingGeometry(0.29, 0.5, 96, 1).rotateX(-Math.PI / 2), rings));
  }
  return group;
}
