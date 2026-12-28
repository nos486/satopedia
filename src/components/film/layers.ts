import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector2 } from "three";
import { LAYER_COLORS } from "../layer-colors";
import { onRing, type Ring } from "./rings";

const STEPS = 96;

/** A line to draw, on the axes of the globe. */
export type Line = {
  points: readonly (readonly [number, number, number])[];
  color: string;
  /** 1 for the usual strength. */
  strength: number;
  /** Times that a light runs along it in a second of the picture, and the share of the way where it starts. */
  pace: number;
  start: number;
};

export const linesOf = (rings: readonly Ring[]): Line[] =>
  rings.map((ring, which) => ({
    points: Array.from({ length: STEPS + 1 }, (_, step) => onRing(ring, step / STEPS)),
    color: LAYER_COLORS[ring.layer],
    strength: ring.isFaint ? 0.3 : 1,
    pace: ring.pace,
    start: (which * 0.618) % 1,
  }));

/** Lines such as the orbits of the layers, as thin bands. A light runs along each, as much slower as satellites are higher up. */
export function createLayers() {
  const uniforms = {
    uTime: { value: 0 },
    uFade: { value: 0 },
    uWidth: { value: 1 },
    uScreen: { value: new Vector2(1, 1) },
  };
  const mesh = new Mesh(
    new BufferGeometry(),
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `
        attribute vec3 aNext;
        attribute vec3 aColor;
        attribute vec4 aRun; // share of the way around, pace, start, strength
        attribute float aSide;
        uniform float uWidth;
        uniform vec2 uScreen;
        varying vec3 vColor;
        varying vec4 vRun;
        varying float vSide;
        void main() {
          vColor = aColor;
          vRun = aRun;
          vSide = aSide;
          vec4 here = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          vec4 ahead = projectionMatrix * modelViewMatrix * vec4(aNext, 1.0);
          vec2 path = (ahead.xy / ahead.w - here.xy / here.w) * uScreen;
          vec2 side = normalize(vec2(-path.y, path.x) + vec2(1e-7, 0.0));
          here.xy += side * aSide * uWidth / uScreen * here.w;
          gl_Position = here;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uFade;
        varying vec3 vColor;
        varying vec4 vRun;
        varying float vSide;
        void main() {
          float light = pow(fract(vRun.x - uTime * vRun.y + vRun.z), 9.0);
          float strength = (0.3 + 0.7 * light) * (1.0 - smoothstep(0.4, 1.0, abs(vSide)));
          gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.45 * light), strength * uFade * vRun.w);
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;

  return {
    mesh,

    setLines(lines: readonly Line[]) {
      const count = lines.reduce((sum, { points }) => sum + points.length * 2, 0);
      const [at, next, color] = [0, 1, 2].map(() => new Float32Array(count * 3)) as Float32Array[];
      const run = new Float32Array(count * 4);
      const side = new Float32Array(count);
      const index: number[] = [];
      const paint = new Color();
      let vertex = 0;
      for (const { points, color: name, strength, pace, start } of lines) {
        paint.set(name);
        const last = points.length - 1;
        points.forEach((here, step) => {
          // At the end the line goes on as it came.
          const [from, to] = [points[Math.min(step, last - 1)]!, points[Math.min(step + 1, last)]!];
          const ahead = here.map((value, axis) => value + (to[axis]! - from[axis]!) * 0.25);
          for (const edge of [-1, 1]) {
            at!.set(here, vertex * 3);
            next!.set(ahead, vertex * 3);
            color!.set([paint.r, paint.g, paint.b], vertex * 3);
            run.set([step / last, pace, start, strength], vertex * 4);
            side[vertex++] = edge;
          }
          if (step < last) index.push(vertex - 2, vertex - 1, vertex, vertex, vertex - 1, vertex + 1);
        });
      }
      mesh.geometry.dispose();
      mesh.geometry = new BufferGeometry()
        .setAttribute("position", new BufferAttribute(at!, 3))
        .setAttribute("aNext", new BufferAttribute(next!, 3))
        .setAttribute("aColor", new BufferAttribute(color!, 3))
        .setAttribute("aRun", new BufferAttribute(run, 4))
        .setAttribute("aSide", new BufferAttribute(side, 1))
        .setIndex(index);
    },

    /** `pixel` is the size of a pixel of the page in the picture. */
    show(fade: number, time: number, pixel: number, screen: Vector2) {
      mesh.visible = fade > 0.01 && mesh.geometry.index !== null && mesh.geometry.index.count > 0;
      uniforms.uFade.value = fade;
      uniforms.uTime.value = time;
      uniforms.uWidth.value = 1.7 * pixel;
      uniforms.uScreen.value.copy(screen);
    },
  };
}
