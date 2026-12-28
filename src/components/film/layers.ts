import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector2 } from "three";
import { LAYER_COLORS } from "../layer-colors";
import { onRing, type Ring } from "./rings";

const STEPS = 96;

/** The orbits of the layers as thin bands. A light runs along each, as much slower as satellites are higher up. */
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

    setRings(rings: readonly Ring[]) {
      const count = rings.length * (STEPS + 1) * 2;
      const [at, next, color] = [0, 1, 2].map(() => new Float32Array(count * 3)) as Float32Array[];
      const run = new Float32Array(count * 4);
      const side = new Float32Array(count);
      const index: number[] = [];
      const paint = new Color();
      let vertex = 0;
      rings.forEach((ring, which) => {
        paint.set(LAYER_COLORS[ring.layer]);
        for (let step = 0; step <= STEPS; step++) {
          const here = onRing(ring, step / STEPS);
          const ahead = onRing(ring, (step + 0.25) / STEPS);
          for (const edge of [-1, 1]) {
            at!.set(here, vertex * 3);
            next!.set(ahead, vertex * 3);
            color!.set([paint.r, paint.g, paint.b], vertex * 3);
            run.set([step / STEPS, ring.pace, (which * 0.618) % 1, ring.isFaint ? 0.3 : 1], vertex * 4);
            side[vertex++] = edge;
          }
          if (step < STEPS) index.push(vertex - 2, vertex - 1, vertex, vertex, vertex - 1, vertex + 1);
        }
      });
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
