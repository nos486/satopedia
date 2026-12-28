import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  NormalBlending,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ORBIT_RADIUS } from "@/lib/look";
import { onGlobe, satelliteGeometry } from "../globe/geometry";
import { paint } from "./shapes";
import type { Stage } from "./shots";

/** The turn of a satellite that faces the Earth with its -x side and stretches from north to south. */
function facingEarth(at: Vector3, north: Vector3): Matrix4 {
  const outward = at.clone().add(new Vector3(0, 1, 0)).normalize();
  return new Matrix4().makeBasis(outward, north, outward.clone().cross(north)).setPosition(at);
}

/** A communications satellite in general, close enough to see its foil and solar cells. */
function createSatellite(): Group {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [128, 128];
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#16315e";
  context.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 4; x++) {
    for (let y = 0; y < 4; y++) {
      context.fillStyle = (x * 3 + y * 5) % 4 ? "#24508f" : "#2b5c9f";
      context.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29);
      context.fillStyle = "rgba(190,215,235,0.35)";
      context.fillRect(x * 32 + 10, y * 32 + 1.5, 1, 29);
      context.fillRect(x * 32 + 21, y * 32 + 1.5, 1, 29);
    }
  }
  const cells = new CanvasTexture(canvas);
  cells.colorSpace = SRGBColorSpace;
  cells.wrapS = cells.wrapT = RepeatWrapping;
  cells.repeat.set(2, 1.6);
  cells.anisotropy = 4;

  const bowl = (radius: number) =>
    new LatheGeometry(
      Array.from({ length: 9 }, (_, i) => new Vector2((i / 8) * radius, ((i / 8) * radius) ** 2 * (0.22 / radius))),
      36,
    ).rotateZ(Math.PI / 2);
  const parts = [
    paint(new BoxGeometry(0.15, 0.2, 0.15), "#f0ae58"),
    paint(new BoxGeometry(0.012, 0.21, 0.16).translate(-0.077, 0, 0), "#d8d3c4"),
    paint(new BoxGeometry(0.155, 0.012, 0.156).translate(0, 0.045, 0), "#8a6a34"),
    paint(new BoxGeometry(0.155, 0.012, 0.156).translate(0, -0.045, 0), "#8a6a34"),
    paint(new CylinderGeometry(0.006, 0.006, 0.3, 8), "#aab4b8"),
    paint(new CylinderGeometry(0.028, 0.012, 0.05, 20).rotateZ(Math.PI / 2).translate(-0.105, 0.05, 0), "#ecebe4"),
    paint(new CylinderGeometry(0.02, 0.009, 0.04, 20).rotateZ(Math.PI / 2).translate(-0.1, -0.04, 0.035), "#ecebe4"),
    paint(new CylinderGeometry(0.02, 0.009, 0.04, 20).rotateZ(Math.PI / 2).translate(-0.1, -0.04, -0.035), "#ecebe4"),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      paint(bowl(0.095).rotateY(side * 0.22).translate(-0.03, 0, side * 0.185), "#efeadd"),
      paint(new CylinderGeometry(0.005, 0.005, 0.12, 6).rotateX(Math.PI / 2).translate(-0.01, 0, side * 0.12), "#aab4b8"),
      paint(new CylinderGeometry(0.004, 0.004, 0.09, 6).translate(0, side * 0.14, 0), "#aab4b8"),
    );
  }
  const body = new Mesh(
    mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part))),
    new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, shininess: 45, specular: "#6b5a3a" }),
  );
  const panels: BufferGeometry[] = [];
  const frames: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (const panel of [0, 1, 2]) {
      const y = side * (0.225 + panel * 0.125);
      panels.push(new PlaneGeometry(0.17, 0.115).rotateY(-Math.PI / 2).translate(-0.004, y, 0));
      panels.push(new PlaneGeometry(0.17, 0.115).rotateY(Math.PI / 2).translate(0.004, y, 0));
      frames.push(new BoxGeometry(0.006, 0.12, 0.176).translate(0, y, 0));
    }
  }
  const group = new Group();
  group.add(
    body,
    new Mesh(
      mergeGeometries(panels),
      new MeshPhongMaterial({ map: cells, shininess: 70, specular: "#88aac8", emissive: "#ffffff", emissiveMap: cells, emissiveIntensity: 0.22 }),
    ),
    new Mesh(mergeGeometries(frames), new MeshLambertMaterial({ color: "#9aa6ac" })),
  );
  return group;
}

const STEPS = 420;

/**
 * The signal, a band of even width on screen. With no swing it is a straight line, so the same shape is
 * the line of sight from far away and turns into a wave as the camera comes close.
 */
function createWave(from: Vector3, ray: Vector3, swing: Vector3, color: string, isDashed: boolean) {
  const length = from.length();
  const uniforms = {
    uFrom: { value: from },
    uRay: { value: ray },
    uSwing: { value: swing },
    uLength: { value: length },
    uTime: { value: 0 },
    uSize: { value: 0 },
    uFront: { value: 0 },
    uWidth: { value: 3 },
    uScreen: { value: new Vector2(1, 1) },
    uColor: { value: new Color(color) },
    uFade: { value: 0 },
  };
  const wave = `
    uniform vec3 uFrom;
    uniform vec3 uRay;
    uniform vec3 uSwing;
    uniform float uLength;
    uniform float uTime;
    uniform float uSize;
    const float WAVELENGTH = 0.62;
    vec3 waveAt(float along, float share) {
      float ends = smoothstep(0.12, 0.62, along) * smoothstep(0.0, 0.9, uLength - along);
      float phase = 6.2831853 * (along / WAVELENGTH - uTime * 0.62);
      return uFrom + uRay * along + uSwing * (uSize * ends * sin(phase) * share);
    }`;
  const fragment = `
    uniform vec3 uColor;
    uniform float uFade;
    uniform float uFront;
    uniform float uTime;
    uniform float uSize;
    varying float vAlong;
    varying float vAcross;
    void main() {
      if (vAlong > uFront) discard;
      float strength = uFade;
      #ifdef DASHED
        if (fract(vAlong * 17.0) > 0.58) discard;
      #endif
      #ifdef SPOKES
        strength *= 0.12 + 0.88 * vAcross;
      #else
        strength *= 1.0 - smoothstep(0.55, 1.0, abs(vAcross));
        // Pulses run down the line while it is still a line.
        float pulse = fract(vAlong * 0.55 - uTime * 0.5);
        strength *= mix(0.42 + 0.58 * smoothstep(0.75, 1.0, pulse), 1.0, clamp(uSize * 6.0, 0.0, 1.0));
        strength += uFade * 0.8 * exp(-(uFront - vAlong) * 9.0) * step(uFront, 5.0);
      #endif
      gl_FragColor = vec4(uColor, min(strength, 1.0));
      #include <colorspace_fragment>
    }`;

  const band = new BufferGeometry();
  const at = new Float32Array((STEPS + 1) * 2 * 3);
  const index: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    // More steps near the satellite, where the camera is.
    const along = length * (i / STEPS) ** 1.25;
    at.set([along, -1, 0, along, 1, 0], i * 6);
    if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  band.setAttribute("position", new BufferAttribute(at, 3));
  band.setIndex(index);
  const line = new Mesh(
    band,
    new ShaderMaterial({
      uniforms,
      defines: isDashed ? { DASHED: 1 } : {},
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: NormalBlending,
      vertexShader: `
        ${wave}
        uniform float uWidth;
        uniform vec2 uScreen;
        varying float vAlong;
        varying float vAcross;
        void main() {
          vAlong = position.x;
          vAcross = position.y;
          vec4 here = projectionMatrix * modelViewMatrix * vec4(waveAt(vAlong, 1.0), 1.0);
          vec4 ahead = projectionMatrix * modelViewMatrix * vec4(waveAt(vAlong + 0.004, 1.0), 1.0);
          vec2 path = (ahead.xy / ahead.w - here.xy / here.w) * uScreen;
          vec2 side = normalize(vec2(-path.y, path.x) + vec2(1e-7, 0.0));
          here.xy += side * position.y * uWidth / uScreen * here.w;
          gl_Position = here;
        }`,
      fragmentShader: fragment,
    }),
  );

  const spokes = 190;
  const spokeAt = new Float32Array(spokes * 2 * 3);
  for (let i = 0; i < spokes; i++) {
    const along = 0.1 + (length - 0.2) * (i / spokes);
    spokeAt.set([along, 0, 0, along, 1, 0], i * 6);
  }
  const fan = new BufferGeometry().setAttribute("position", new BufferAttribute(spokeAt, 3));
  const arrows = new LineSegments(
    fan,
    new ShaderMaterial({
      uniforms,
      defines: { SPOKES: 1 },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: `
        ${wave}
        varying float vAlong;
        varying float vAcross;
        void main() {
          vAlong = position.x;
          vAcross = position.y * 0.4 * clamp(uSize * 6.0, 0.0, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(waveAt(vAlong, position.y), 1.0);
        }`,
      fragmentShader: fragment,
    }),
  );
  line.frustumCulled = arrows.frustumCulled = false;
  return { line, arrows, uniforms };
}

export function createSpace(stage: Stage, positions: readonly number[]) {
  const { target, north, fromGlobe, satellite, sun } = stage;
  const group = new Group();

  // Drawn into depth only, so that the Earth hides what is behind it.
  const globe = new Mesh(new SphereGeometry(0.998, 64, 48), new MeshBasicMaterial({ colorWrite: false }));
  globe.position.set(0, -1, 0);
  globe.renderOrder = -1;

  const beltMaterial = new LineBasicMaterial({ color: "#f0b23e", transparent: true, opacity: 0 });
  const belt = new LineLoop(
    new BufferGeometry().setFromPoints(
      Array.from({ length: 360 }, (_, degrees) => fromGlobe(onGlobe(0, degrees, ORBIT_RADIUS))),
    ),
    beltMaterial,
  );
  belt.frustumCulled = false;

  const others = positions.filter((position) => position !== satellite);
  const fleet = new InstancedMesh(satelliteGeometry(), new MeshLambertMaterial({ vertexColors: true }), Math.max(1, others.length));
  fleet.count = others.length;
  fleet.frustumCulled = false;
  const item = new Object3D();
  let fleetSize = 0;
  /** From afar the others are drawn large enough to see. Next to the signal they step back. */
  const sizeFleet = (size: number) => {
    if (size === fleetSize) return;
    fleetSize = size;
    others.forEach((position, i) => {
      const at = facingEarth(fromGlobe(onGlobe(0, position, ORBIT_RADIUS)), north);
      at.decompose(item.position, item.quaternion, item.scale);
      item.scale.setScalar(size);
      item.updateMatrix();
      fleet.setMatrixAt(i, item.matrix);
    });
    fleet.instanceMatrix.needsUpdate = true;
  };

  const hero = createSatellite();
  facingEarth(target, north).decompose(hero.position, hero.quaternion, hero.scale);
  hero.scale.setScalar(1.15);

  const ray = target.clone().negate().normalize();
  // At the satellite, vertical is along the Earth's axis and horizontal is along the belt.
  const horizontal = ray.clone().cross(north).normalize();
  const vertical = horizontal.clone().cross(ray).normalize();
  const vWave = createWave(target, ray, vertical, "#f0b23e", false);
  const hWave = createWave(target, ray, horizontal, "#58b4d8", true);

  const light = new DirectionalLight("#fff0dc", 2.9);
  light.position.copy(sun).addScaledVector(north, 0.5);
  const soft = new DirectionalLight("#b9cbd4", 1.3);
  group.add(globe, belt, fleet, hero, hWave.arrows, vWave.arrows, hWave.line, vWave.line);
  group.add(light, soft, soft.target, new AmbientLight("#b4aaa0", 0.8));

  return {
    group,
    beltMaterial,
    sizeFleet,
    soft,
    vertical: vWave.uniforms,
    horizontal: hWave.uniforms,
    /** Points on the crests of the two waves, for their labels. */
    crest: (which: "vertical" | "horizontal", along: number, swing: number) =>
      target
        .clone()
        .addScaledVector(ray, along)
        .addScaledVector(which === "vertical" ? vertical : horizontal, swing),
  };
}
