import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
  type Texture,
} from "three";
import { random } from "./random";

/** Soft noise that repeats, for the clouds. Made here because a picture of it would have to be downloaded. */
function noiseTexture(): DataTexture {
  const size = 256;
  const next = random(11);
  const values = new Float32Array(size * size);
  for (let cells = 4, weight = 1; cells <= 64; cells *= 2, weight *= 0.55) {
    const grid = Float32Array.from({ length: cells * cells }, next);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)]!;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [u, v] = [(x / size) * cells, (y / size) * cells];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const [s, t] = [(u - i) ** 2 * (3 - 2 * (u - i)), (v - j) ** 2 * (3 - 2 * (v - j))];
        const top = at(i, j) * (1 - s) + at(i + 1, j) * s;
        const bottom = at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s;
        values[y * size + x]! += (top * (1 - t) + bottom * t) * weight;
      }
    }
  }
  const texture = new DataTexture(Uint8Array.from(values, (value) => (value / 2.12) * 255), size, size, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** The air between the eye and the ground, for everything that shows the ground. Needs `uEye` and `uSun` of its own. */
export const AIR = `
  uniform float uAltitude;
  uniform float uDay; // 1 where the ground is lit from everywhere, to look at it from close by
  const vec3 DAYLIGHT = vec3(1.12, 1.10, 1.06);

  // A sun high enough for a blue sky, whatever the hour is.
  float daySun(float sunHeight) {
    return mix(sunHeight, max(sunHeight, 0.5), uDay);
  }

  // Height over which the air thins out.
  float airScale() {
    return mix(0.00125, 0.012, smoothstep(-4.0, 0.0, log(uAltitude)));
  }

  vec3 airColor(float sunHeight, float towardSun) {
    vec3 night = vec3(0.010, 0.026, 0.040);
    vec3 day = vec3(0.12, 0.36, 0.52);
    float edge = (sunHeight + 0.05) / 0.16;
    vec3 dusk = mix(vec3(0.05, 0.09, 0.15), vec3(0.95, 0.36, 0.09), pow(towardSun * 0.5 + 0.5, 7.0)) * exp(-edge * edge);
    return mix(night, day, smoothstep(-0.12, 0.25, sunHeight)) + dusk;
  }

  // Light on the ground when the sun stands at this height.
  vec3 sunlight(float sunHeight) {
    vec3 light = vec3(1.25, 1.18, 1.05) * smoothstep(-0.06, 0.38, sunHeight);
    light += vec3(0.9, 0.38, 0.14) * 0.45 * exp(-pow((sunHeight - 0.03) / 0.09, 2.0));
    return light + vec3(0.10, 0.16, 0.22);
  }

  // The colour of the ground at the distance t.
  vec3 throughAir(vec3 color, float t, float sunHeight, float towardSun) {
    float s = airScale();
    float amount = uAltitude > 0.000015 ? (s / uAltitude) * (1.0 - exp(-uAltitude / s)) : 1.0;
    float through = exp(-0.34 / s * t * amount);
    return color * through + airColor(sunHeight, towardSun) * (1.0 - through) * mix(0.55, 1.0, smoothstep(0.02, 0.6, uAltitude));
  }`;

const vertexShader = `
  uniform mat4 uUnproject;
  uniform mat3 uTurnCamera;
  varying vec3 vRay;
  void main() {
    vec4 point = uUnproject * vec4(position.xy, 1.0, 1.0);
    vRay = uTurnCamera * (point.xyz / point.w);
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }`;

/*
 * The Earth, its air and the clouds, worked out per pixel instead of drawn as a mesh. A mesh cannot be
 * both round from orbit and flat from a rooftop; this can, because every distance is measured from the home.
 */
const fragmentShader = `
  uniform vec3 uEye;
  uniform float uAbove; // |eye - centre|^2 - 1, handed over because it is lost in the rounding here
  uniform vec3 uSun;
  uniform float uClouds;
  uniform mat3 uToGlobe;
  uniform sampler2D uEarth;
  uniform float uHasEarth;
  uniform sampler2D uNoise;
  uniform float uDrift;
  varying vec3 vRay;
  ${AIR}

  const float PI = 3.14159265;
  const vec3 SPACE = vec3(0.0037, 0.0060, 0.0080); // the background colour of the site
  const float CLOUDS = 0.00075;

  // How much air a ray that climbs from height h meets, for air that thins out over the height s.
  float airAbove(float h, float climb, float s) {
    return s * exp(-h / s) / (climb + sqrt(2.0 * s / PI));
  }

  float cloudAt(vec2 p) {
    float large = texture2D(uNoise, p * 34.0 + uDrift).r;
    float small = texture2D(uNoise, p * 190.0 - uDrift * 2.0).r;
    float fine = texture2D(uNoise, p * 900.0).r;
    float amount = large * 0.52 + small * 0.33 + fine * 0.15;
    return smoothstep(0.47, 0.72, amount) * exp(-dot(p, p) * 90.0);
  }

  void main() {
    vec3 ray = normalize(vRay);
    vec3 fromCentre = uEye + vec3(0.0, 1.0, 0.0);
    float b = dot(fromCentre, ray);
    float d = b * b - uAbove;
    float s = airScale();
    float thickness = 0.34 / s;
    float towardSun = dot(ray, uSun);
    vec3 color;

    if (b < 0.0 && d > 0.0) {
      float t = uAbove / (-b + sqrt(d));
      vec3 near = uEye + ray * t;
      vec3 normal = normalize(near + vec3(0.0, 1.0, 0.0));
      float sunHeight = dot(normal, uSun);

      vec3 onGlobe = uToGlobe * normal;
      vec2 uv = vec2(atan(-onGlobe.z, onGlobe.x) / (2.0 * PI) + 0.5, asin(clamp(onGlobe.y, -1.0, 1.0)) / PI + 0.5);
      vec2 dx = dFdx(uv);
      vec2 dy = dFdy(uv);
      dx.x -= floor(dx.x + 0.5);
      dy.x -= floor(dy.x + 0.5);
      vec3 ground = mix(vec3(0.030, 0.038, 0.042), textureGrad(uEarth, uv, dx, dy).rgb, uHasEarth);
      // Close up the picture of the Earth is a blur; a plain dark ground suits the streets better.
      ground = mix(vec3(0.050, 0.052, 0.056), ground, smoothstep(0.002, 0.03, uAltitude));

      color = throughAir(ground * mix(sunlight(sunHeight), DAYLIGHT, uDay), t, daySun(sunHeight), towardSun);
    } else {
      float closest = b < 0.0 ? sqrt(max(1.0 - d, 1.0)) - 1.0 : uAltitude;
      float air = b < 0.0
        ? 2.0 * airAbove(max(closest, 0.0), 0.0, s) - airAbove(uAltitude, -b / (1.0 + uAltitude), s)
        : airAbove(uAltitude, b / (1.0 + uAltitude), s);
      vec3 at = normalize(fromCentre + ray * max(-b, 0.0));
      float glow = 1.0 - exp(-thickness * max(air, 0.0));
      // Twilight is orange only near the horizon and turns blue above it.
      vec3 lit = airColor(daySun(dot(at, uSun)), towardSun);
      vec3 high = mix(vec3(0.030, 0.075, 0.115), lit, glow * glow);
      color = SPACE + mix(lit, high, exp(-uAltitude * 60.0)) * glow;
    }

    // One thin layer of clouds around the home, seen from both sides.
    float c = (uAltitude - CLOUDS) * (2.0 + uAltitude + CLOUDS);
    float e = b * b - c;
    if (uAltitude < 0.35 && e > 0.0 && (c < 0.0 || b < 0.0)) {
      float root = sqrt(e);
      float t = c < 0.0 ? (b > 0.0 ? -c / (b + root) : root - b) : c / (root - b);
      vec3 near = uEye + ray * t;
      float cover = uClouds * cloudAt(near.xz) * exp(-t * 22.0 / (1.0 + uAltitude * 400.0)) * (1.0 - smoothstep(0.05, 0.35, uAltitude));
      vec3 lit = airColor(uSun.y + 0.03, towardSun) * 0.7 + vec3(0.05, 0.07, 0.09);
      color = mix(color, lit, cover * (c < 0.0 ? 0.55 : 0.8));
    }
    // The moment of flying through them.
    float inside = exp(-pow(log(uAltitude / CLOUDS) / 0.45, 2.0));
    color = mix(color, vec3(0.055, 0.072, 0.098), inside * 0.7 * uClouds);

    // Dark gradients show steps on an 8 bit screen; a little noise hides them.
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    gl_FragColor = vec4(max(color, 0.0), 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += grain / 255.0;
  }`;

export function createSky() {
  const noise = noiseTexture();
  const uniforms = {
    uUnproject: { value: new Matrix4() },
    uTurnCamera: { value: new Matrix3() },
    uEye: { value: new Vector3() },
    uAbove: { value: 0 },
    uAltitude: { value: 0 },
    uSun: { value: new Vector3() },
    uToGlobe: { value: new Matrix3() },
    uEarth: { value: noise as Texture },
    uHasEarth: { value: 0 },
    uNoise: { value: noise },
    uDrift: { value: 0 },
    uDay: { value: 0 },
    uClouds: { value: 1 },
  };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
