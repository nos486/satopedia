import { Matrix3, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";

const vertexShader = `
  uniform mat4 uUnproject;
  uniform mat3 uTurnCamera;
  varying vec3 vRay;
  void main() {
    vec4 point = uUnproject * vec4(position.xy, 1.0, 1.0);
    vRay = uTurnCamera * (point.xyz / point.w);
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }`;

/* The colour of a clear sky for the real height of the Sun, and the Milky Way where it really is. */
const fragmentShader = `
  uniform vec3 uSun;
  uniform vec3 uMoon;
  uniform float uMoonLight;
  uniform mat3 uToStars;
  uniform float uDrawn; // 0 is what the eye sees, 1 is the drawn sky, which is darker so that the marks stand out
  uniform float uMilky;
  varying vec3 vRay;

  // The pole of the Milky Way and its centre, J2000.
  const vec3 POLE = vec3(-0.8677, -0.1981, 0.4560);
  const vec3 CENTRE = vec3(-0.0549, -0.8734, -0.4838);

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }

  void main() {
    vec3 ray = normalize(vRay);
    float up = max(ray.y, 0.0);
    float height = degrees(asin(clamp(uSun.y, -1.0, 1.0)));
    float towardSun = dot(ray, uSun);
    float low = exp(-up * 5.5);

    vec3 night = mix(vec3(0.0032, 0.0066, 0.0125), vec3(0.012, 0.022, 0.030), low);
    night += vec3(0.060, 0.030, 0.011) * exp(-up * 9.0); // the lights of the city in the haze
    night += vec3(0.010, 0.016, 0.024) * uMoonLight * (0.4 + 1.6 * exp((dot(ray, uMoon) - 1.0) * 14.0));

    vec3 day = mix(vec3(0.040, 0.130, 0.360), vec3(0.330, 0.500, 0.620), low);
    day += vec3(0.50, 0.42, 0.28) * exp((towardSun - 1.0) * 24.0) * 0.6;

    float side = pow(towardSun * 0.5 + 0.5, 3.0);
    vec3 dusk = mix(vec3(0.012, 0.034, 0.090), vec3(0.030, 0.060, 0.120), low);
    dusk = mix(dusk, vec3(0.150, 0.085, 0.120), exp(-pow((up - 0.24) / 0.16, 2.0)) * 0.45 * side);
    dusk += vec3(0.95, 0.34, 0.070) * exp(-up * 8.0) * side * 0.85;

    float isDay = smoothstep(-4.0, 9.0, height);
    float isDusk = smoothstep(-17.0, -5.0, height) * (1.0 - smoothstep(1.0, 12.0, height));
    vec3 color = mix(night, day, isDay);
    color = mix(color, dusk + day * isDay * 0.6, isDusk * 0.9);
    color *= mix(1.0, 0.36, uDrawn * smoothstep(-9.0, 2.0, height));

    if (uMilky > 0.0) {
      vec3 star = uToStars * ray;
      float across = dot(star, POLE);
      float along = dot(star, CENTRE);
      float cloud = noise(star * 5.0) * 0.5 + noise(star * 12.0) * 0.3 + noise(star * 27.0) * 0.2;
      float width = mix(34.0, 16.0, smoothstep(0.2, 1.0, along));
      float band = exp(-across * across * width) * (0.35 + 0.95 * smoothstep(-0.3, 1.0, along));
      float dust = smoothstep(0.42, 0.68, noise(star * 8.0 + 7.0)) * exp(-across * across * 150.0);
      vec3 tint = mix(vec3(0.055, 0.075, 0.105), vec3(0.120, 0.090, 0.065), smoothstep(0.4, 1.0, along));
      color += tint * band * smoothstep(0.18, 0.85, cloud) * (1.0 - 0.75 * dust) * uMilky * (1.0 - low);
    }

    // The disc of the Sun and the light around it.
    float away = degrees(acos(clamp(towardSun, -1.0, 1.0)));
    float risen = smoothstep(-1.0, 0.0, height);
    color += vec3(1.0, 0.86, 0.62) * risen * ((1.0 - smoothstep(0.5, 0.75, away)) * 3.0 + exp(-away * 0.55) * 0.7);

    color = mix(color, color * vec3(0.5, 0.45, 0.42), smoothstep(0.0, -0.06, ray.y));
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    gl_FragColor = vec4(min(color, 1.0), 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += grain / 255.0;
  }`;

export function createDome() {
  const uniforms = {
    uUnproject: { value: new Matrix4() },
    uTurnCamera: { value: new Matrix3() },
    uSun: { value: new Vector3(0, -1, 0) },
    uMoon: { value: new Vector3(0, -1, 0) },
    uMoonLight: { value: 0 },
    uToStars: { value: new Matrix3() },
    uDrawn: { value: 1 },
    uMilky: { value: 0 },
  };
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
