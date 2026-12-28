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
  Points,
  PointsMaterial,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ORBIT_RADIUS } from "@/lib/look";
import { formatPosition } from "@/lib/format";
import type { Kind, Layer } from "@/lib/kinds";
import { inOrbit, onGlobe, satelliteGeometry } from "../globe/geometry";
import { LAYER_COLORS } from "../layer-colors";
import { createLayers } from "./layers";
import type { Ring } from "./rings";
import { paint, pictureOf } from "./shapes";
import type { Spot, Stage } from "./shots";

/** The turn of a satellite that faces the Earth with its -x side and stretches from north to south. */
function facingEarth(at: Vector3, north: Vector3): Matrix4 {
  const outward = at.clone().add(new Vector3(0, 1, 0)).normalize();
  const side = outward.clone().cross(north).normalize();
  return new Matrix4().makeBasis(outward, side.clone().cross(outward), side).setPosition(at);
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
function createWave(color: string, isDashed: boolean) {
  const uniforms = {
    uFrom: { value: new Vector3() },
    uRay: { value: new Vector3() },
    uSwing: { value: new Vector3() },
    uLength: { value: 1 },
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
    const along = (i / STEPS) ** 1.25;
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
          vAlong = position.x * uLength;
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
    const along = 0.02 + 0.96 * (i / spokes);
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
          vAlong = position.x * uLength;
          vAcross = position.y * 0.4 * clamp(uSize * 6.0, 0.0, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(waveAt(vAlong, position.y), 1.0);
        }`,
      fragmentShader: fragment,
    }),
  );
  line.frustumCulled = arrows.frustumCulled = false;
  return { line, arrows, uniforms };
}

/** Letters on a picture, for the degrees along the belt. `size` is their height in units of the scene. */
function sign(text: string, size: number): Sprite {
  const map = pictureOf(192, 64, (context) => {
    context.font = `600 44px ${getComputedStyle(document.body).fontFamily}`;
    context.fillStyle = "#a3afb4";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, 96, 34);
  });
  const result = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false }));
  result.scale.set(size * 4.4, size * 1.46, 1);
  return result;
}

const MOST_DOTS = 1000;
const WHITE = new Color("#ffffff");
/** A satellite at its real place at this moment, on the axes of the globe. */
export type Dot = { name: string; slug: string | null; kinds: readonly Kind[]; layer: Layer | null; at: Vector3 };

/** The satellites of one orbital position. */
export type Berth = { position: number; count: number; isUp: boolean };

/** How much of each thing a view shows, from 0 to 1 unless it says otherwise. */
export type Show = {
  belt: number;
  /** Degrees along the belt. */
  scale: number;
  /** The orbits of the other layers. */
  layers: number;
  /** Lines from the home to everything above its horizon. */
  rays: number;
  /** Size of the satellites, and of the one that the view is about. */
  fleet: number;
  hero: number;
  /** Swing of the vertical wave; at 0 it is a straight line. */
  swing: number;
  /** How far the two waves have come from the satellite, in Earth radii. */
  vertical: number;
  horizontal: number;
  /** Width of the vertical wave in pixels. */
  width: number;
  /** 1 where the visitor looks around on the globe, and the real ground comes into sight from close by. */
  ground: number;
  /** 1 where the evening of the city comes with the way down to it. */
  dusk: number;
};

export function createSpace() {
  const group = new Group();
  // Everything that stands still over the turning Earth keeps the axes of the globe.
  const globe = new Group();
  globe.matrixAutoUpdate = false;
  group.add(globe);

  // Drawn into depth only, so that the Earth hides what is behind it.
  const earth = new Mesh(new SphereGeometry(0.998, 64, 48), new MeshBasicMaterial({ colorWrite: false }));
  earth.renderOrder = -1;

  const lineOf = (color: string) => new LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  const belt = new LineLoop(
    new BufferGeometry().setFromPoints(Array.from({ length: 360 }, (_, degrees) => inOrbit(degrees))),
    lineOf("#f0b23e"),
  );
  const ticks = new LineSegments(
    new BufferGeometry().setFromPoints(
      Array.from({ length: 36 }, (_, i) => i * 10).flatMap((degrees) => [
        onGlobe(0, degrees, ORBIT_RADIUS + 0.22),
        onGlobe(0, degrees, ORBIT_RADIUS + (degrees % 30 === 0 ? 0.55 : 0.36)),
      ]),
    ),
    lineOf("#a3afb4"),
  );
  const signs = Array.from({ length: 12 }, (_, i) => i * 30 - 150).map((degrees) => {
    const made = sign(degrees === 180 ? "180°" : formatPosition(degrees), 0.24);
    made.position.copy(onGlobe(0, degrees, ORBIT_RADIUS + 0.95));
    return made;
  });
  const rays = new LineSegments(new BufferGeometry(), lineOf("#f0b23e"));
  const home = new Mesh(new SphereGeometry(0.02, 16, 12), new MeshBasicMaterial({ color: "#f0b23e" }));

  const fleet = new InstancedMesh(satelliteGeometry(), new MeshLambertMaterial({ vertexColors: true }), 1024);
  fleet.count = 0;
  belt.frustumCulled = ticks.frustumCulled = rays.frustumCulled = fleet.frustumCulled = false;
  const layers = createLayers();
  /** Satellites whose place at this moment is known. */
  const dots = new Points(
    new BufferGeometry()
      .setAttribute("position", new BufferAttribute(new Float32Array(MOST_DOTS * 3), 3))
      .setAttribute("color", new BufferAttribute(new Float32Array(MOST_DOTS * 3), 3)),
    new PointsMaterial({
      map: pictureOf(32, 32, (context) => {
        const glow = context.createRadialGradient(16, 16, 0, 16, 16, 16);
        glow.addColorStop(0, "#fff");
        glow.addColorStop(0.35, "#fff");
        glow.addColorStop(0.5, "rgba(255,255,255,0.35)");
        glow.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = glow;
        context.fillRect(0, 0, 32, 32);
      }),
      vertexColors: true,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
    }),
  );
  dots.frustumCulled = false;
  dots.geometry.setDrawRange(0, 0);
  globe.add(earth, belt, layers.mesh, dots, ticks, ...signs, rays, home, fleet);

  const hero = createSatellite();
  const vWave = createWave("#f0b23e", false);
  const hWave = createWave("#58b4d8", true);
  const light = new DirectionalLight("#fff0dc", 2.9);
  const soft = new DirectionalLight("#b9cbd4", 1.3);
  group.add(hero, hWave.arrows, vWave.arrows, hWave.line, vWave.line);
  group.add(light, soft, soft.target, new AmbientLight("#b4aaa0", 0.8));

  let berths: readonly Berth[] = [];
  /** The position whose first satellite is drawn as the hero instead. */
  let chosen: number | null = null;
  let drawnAt = -1;
  /** Size of the large satellite, see Spot. */
  let size = 1;
  const item = new Object3D();
  const color = new Color();

  function drawFleet(scale: number, hidden: number | null) {
    drawnAt = scale;
    chosen = hidden;
    const north = new Vector3(0, 1, 0);
    let index = 0;
    for (const { position, count, isUp } of berths) {
      const out = onGlobe(0, position);
      item.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(out, north, out.clone().cross(north)));
      item.scale.setScalar(scale);
      for (let i = position === hidden ? 1 : 0; i < count && index < fleet.instanceMatrix.count; i++) {
        // Neighbours in one position are really tens of kilometres apart. Here they are fanned out to be seen.
        const row = position === hidden ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.6 : (i % 3) - (Math.min(count, 3) - 1) / 2;
        item.position.copy(out).multiplyScalar(ORBIT_RADIUS + (position === hidden ? 0 : Math.floor(i / 3) * 0.14));
        item.position.y += row * scale * 0.95;
        item.updateMatrix();
        fleet.setMatrixAt(index, item.matrix);
        fleet.setColorAt(index, color.set(isUp ? "#ffffff" : "#59656d"));
        index++;
      }
    }
    fleet.count = index;
    fleet.instanceMatrix.needsUpdate = true;
    if (fleet.instanceColor) fleet.instanceColor.needsUpdate = true;
  }

  const [ray, vertical, horizontal, target] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

  return {
    group,
    globe,
    soft,
    vertical: vWave.uniforms,
    horizontal: hWave.uniforms,

    setFleet(next: readonly Berth[]) {
      berths = next;
      drawnAt = -1;
    },

    setRings: (rings: readonly Ring[]) => layers.setRings(rings),

    setDots(next: readonly Dot[]) {
      const { position, color: tint } = dots.geometry.attributes as Record<"position" | "color", BufferAttribute>;
      const count = Math.min(next.length, MOST_DOTS);
      for (let i = 0; i < count; i++) {
        position.setXYZ(i, ...next[i]!.at.toArray());
        color.set(LAYER_COLORS[next[i]!.layer ?? "beyond"]).lerp(WHITE, 0.45);
        tint.setXYZ(i, color.r, color.g, color.b);
      }
      position.needsUpdate = tint.needsUpdate = true;
      dots.geometry.setDrawRange(0, count);
    },

    /** Moves everything that depends on the home and the satellite. */
    aim(stage: Stage, spot: Spot | null, isHomeShown: boolean) {
      globe.matrix.copy(stage.turn).setPosition(0, -1, 0);
      globe.matrixWorldNeedsUpdate = true;
      const at = onGlobe(stage.place.lat, stage.place.lon, 1.002);
      home.position.copy(at);
      home.visible = isHomeShown;
      rays.geometry.dispose();
      rays.geometry = new BufferGeometry().setFromPoints(
        isHomeShown ? berths.filter((berth) => berth.isUp).flatMap((berth) => [at, inOrbit(berth.position)]) : [],
      );

      target.copy(spot ? stage.fromGlobe(spot.at) : stage.target);
      size = spot?.size ?? 1;
      facingEarth(target, stage.north).decompose(hero.position, hero.quaternion, hero.scale);
      ray.copy(target).negate().normalize();
      // At the satellite, vertical is along the Earth's axis and horizontal is along the belt.
      horizontal.crossVectors(ray, stage.north).normalize();
      vertical.crossVectors(horizontal, ray).normalize();
      for (const [{ uniforms }, swing] of [[vWave, vertical], [hWave, horizontal]] as const) {
        uniforms.uFrom.value.copy(target);
        uniforms.uRay.value.copy(ray);
        uniforms.uSwing.value.copy(swing);
        uniforms.uLength.value = target.length();
      }
      light.position.copy(stage.sun).addScaledVector(stage.north, 0.5);
    },

    show(show: Show, heroAt: number | null, time: number, pixel: number, screen: Vector2) {
      belt.material.opacity = 0.5 * show.belt;
      layers.show(show.layers, time, pixel, screen);
      dots.material.opacity = Math.min(1, show.layers * 1.6);
      dots.material.size = 9 * pixel;
      dots.visible = show.layers > 0.01;
      ticks.material.opacity = 0.5 * show.scale;
      ticks.visible = show.scale > 0;
      for (const one of signs) {
        one.material.opacity = show.scale;
        one.visible = show.scale > 0;
      }
      rays.material.opacity = 0.2 * show.rays;
      rays.visible = show.rays > 0;
      hero.visible = show.hero > 0.02;
      hero.scale.setScalar(Math.max(0.0005, 1.15 * size * show.hero));
      const hidden = show.hero > 0.02 ? heroAt : null;
      if (Math.abs(drawnAt - show.fleet) > 1e-4 || chosen !== hidden) drawFleet(show.fleet, hidden);
      for (const [wave, front, swing, width] of [
        [vWave, show.vertical, show.swing, show.width],
        [hWave, show.horizontal, 0.82 * SWING, 2.6],
      ] as const) {
        const { uniforms } = wave;
        uniforms.uTime.value = time;
        uniforms.uScreen.value.copy(screen);
        uniforms.uWidth.value = pixel * width;
        uniforms.uSize.value = swing;
        uniforms.uFront.value = front;
        uniforms.uFade.value = 1;
        wave.line.visible = wave.arrows.visible = front > 0;
      }
    },

    target,
    home,
    /** The large satellite. Its model can be another one: 1 long, and the Earth towards -x. */
    hero,
    /** Points on the crests of the two waves, for their labels. */
    crest: (which: "vertical" | "horizontal", along: number, swing: number) =>
      target
        .clone()
        .addScaledVector(ray, along)
        .addScaledVector(which === "vertical" ? vertical : horizontal, swing),
  };
}

/** Swing of the wave when it is seen up close, in Earth radii. */
export const SWING = 0.4;
