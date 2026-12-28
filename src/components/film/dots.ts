import { BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Sphere, Vector3 } from "three";
import type { Layer } from "@/lib/kinds";
import { ORBIT_RADIUS, ORBIT_RADIUS_KM } from "@/lib/look";
import type { Vec } from "@/lib/sky/directions";
import type { Step } from "@/lib/sky/swarm";
import { LAYER_COLORS } from "../layer-colors";

const SCALE = ORBIT_RADIUS / ORBIT_RADIUS_KM;
/** From kilometres with z to the north pole to the axes of the globe. */
export const toGlobe = ([x, y, z]: Vec, to = new Vector3()) => to.set(x, z, -y).multiplyScalar(SCALE);

/** From this many on, the dots get smaller, or thousands of them would run together. */
const [FEW, MANY] = [300, 5000];

/**
 * Satellites at their real places. The graphics card moves them between the places at two moments, so thousands
 * of them cost no more than a few. Those above the horizon of the visitor are white and larger.
 */
export function createDots() {
  const uniforms = {
    uPassed: { value: 0 },
    uFade: { value: 0 },
    uSize: { value: 1 },
    uHome: { value: new Vector3() },
  };
  const points = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec3 aTo;
        attribute vec3 aColor;
        attribute float aShown;
        uniform float uPassed;
        uniform float uSize;
        uniform vec3 uHome;
        varying vec3 vColor;
        varying float vStrength;
        void main() {
          vec3 km = mix(position, aTo, uPassed);
          vec3 at = vec3(km.x, km.z, -km.y) * ${SCALE};
          // What is higher than the ground at the home, seen from the middle of the Earth, is above its horizon.
          float up = step(1.0, dot(at, uHome));
          vColor = mix(aColor, vec3(1.0), up);
          vStrength = 0.75 + 0.25 * up;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
          gl_PointSize = uSize * (1.0 + 0.45 * up);
          if (aShown < 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        }`,
      fragmentShader: `
        uniform float uFade;
        varying vec3 vColor;
        varying float vStrength;
        void main() {
          float away = length(gl_PointCoord - 0.5) * 2.0;
          float strength = 1.0 - smoothstep(0.55, 0.75, away) + 0.35 * (1.0 - smoothstep(0.6, 1.0, away));
          gl_FragColor = vec4(vColor, min(1.0, strength) * vStrength * uFade);
          #include <colorspace_fragment>
        }`,
    }),
  );
  points.frustumCulled = false;
  // Satellites without a place now have no number here, so three.js must not measure how far they reach.
  points.geometry.boundingSphere = new Sphere(new Vector3(), 2 * ORBIT_RADIUS);
  points.visible = false;
  let places: Step | null = null;
  let shown = new Uint8Array();
  let size = 9;
  let passed = 0;

  return {
    points,

    /** Which satellites there are, by the layer of each, and which of them are shown. */
    setMembers(layers: readonly (Layer | null)[], visible: Uint8Array<ArrayBuffer>) {
      shown = visible;
      const color = new Float32Array(layers.length * 3);
      const white = new Color("#ffffff");
      const paints = new Map([...new Set(layers)].map((layer) => [layer, new Color(LAYER_COLORS[layer ?? "beyond"]).lerp(white, 0.2)]));
      layers.forEach((layer, index) => paints.get(layer)!.toArray(color, index * 3));
      points.geometry.setAttribute("aColor", new BufferAttribute(color, 3));
      points.geometry.setAttribute("aShown", new BufferAttribute(visible, 1));
      const count = visible.reduce((sum, one) => sum + one, 0);
      size = 9 - 4.5 * Math.min(1, Math.max(0, (count - FEW) / (MANY - FEW)));
    },

    setPlaces(next: Step) {
      places = next;
      points.geometry.setAttribute("position", new BufferAttribute(next.from, 3));
      points.geometry.setAttribute("aTo", new BufferAttribute(next.to, 3));
      points.geometry.setDrawRange(0, next.from.length / 3);
    },

    /** White marks what is above the horizon of this point, one Earth radius from the middle. */
    setHome(home: Vector3 | null) {
      uniforms.uHome.value.copy(home ?? new Vector3());
    },

    show(fade: number, moment: number, pixel: number) {
      points.visible = fade > 0.01 && places !== null && shown.length * 3 === places.from.length;
      if (!places) return;
      passed = (moment - places.at) / (places.until - places.at);
      uniforms.uPassed.value = passed;
      uniforms.uFade.value = fade;
      uniforms.uSize.value = size * pixel;
    },

    /** Calls `visit` with every satellite in the picture and its place. The vector is used again for the next one. */
    each(visit: (index: number, at: Vector3) => void) {
      if (!places || !points.visible) return;
      const { from, to } = places;
      const at = new Vector3();
      for (let index = 0; index < shown.length; index++) {
        if (!shown[index]) continue;
        const [x, y, z] = [0, 1, 2].map((axis) => from[index * 3 + axis]! + (to[index * 3 + axis]! - from[index * 3 + axis]!) * passed) as [number, number, number];
        if (x === x) visit(index, toGlobe([x, y, z], at));
      }
    },
  };
}
