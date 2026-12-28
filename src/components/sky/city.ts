import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Scene,
  Vector2,
  type BufferGeometry,
  type Material,
  type Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { toward } from "@/lib/sky/directions";
import { random } from "../film/random";
import { box, paint } from "../film/shapes";

/*
 * The roofs around the visitor, in metres. They stand on a roof at height 0, with the street 12 m below.
 * The quarter is made up; only the landmark belongs to the city.
 */

const GROUND = -12;
export const EYE = 1.65;
const LOT = 17;
const WALLS = ["#a08367", "#8d7660", "#b39a7c", "#77695d", "#a99480", "#8a6a55", "#9c9488"];
/** How high the landmark stands in the picture, in degrees. */
const LANDMARK_HEIGHT = 15;

type House = { x: number; z: number; width: number; depth: number; top: number };

export function createCity() {
  const next = random(4117);
  const between = (low: number, high: number) => low + (high - low) * next();
  const scene = new Scene();
  const fog = new Fog("#000", 40, 1500);
  scene.fog = fog;
  const houses: House[] = [];

  for (let row = -44; row <= 44; row++) {
    for (let column = -44; column <= 44; column++) {
      if (Math.abs(row) < 1 && Math.abs(column) < 1) continue;
      const x = column * LOT + Math.floor((column + 1) / 2) * 7;
      const z = row * LOT + Math.floor((row + 2) / 3) * 9;
      const away = Math.hypot(x, z);
      if (away > 700 || next() < 0.08 + (away > 260 ? 0.45 : 0)) continue;
      const isTall = away > 90 && next() < 0.1;
      // Near roofs stay below the eye, so that the sky is open; far ones may reach a few degrees above it.
      const top = isTall ? between(6, 10 + away * 0.06) : between(-7, Math.min(0.9, -1.5 + away * 0.04));
      houses.push({ x, z, width: LOT - between(0.5, 3), depth: LOT - between(0.5, 3), top });
    }
  }
  const walls = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new MeshLambertMaterial(), houses.length);
  const item = new Object3D();
  houses.forEach(({ x, z, width, depth, top }, i) => {
    item.position.set(x, GROUND, z);
    item.scale.set(width, top - GROUND, depth);
    item.updateMatrix();
    walls.setMatrixAt(i, item.matrix);
    walls.setColorAt(i, new Color(WALLS[Math.floor(next() * WALLS.length)]).multiplyScalar(between(0.65, 1.05)));
  });

  // Windows only where the visitor can see them: on the two walls of a house that face this roof.
  const panes: { x: number; y: number; z: number; turn: number; color: Color }[] = [];
  const roof: BufferGeometry[] = [];
  for (const { x, z, width, depth, top } of houses) {
    const away = Math.hypot(x, z);
    if (away > 330) continue;
    for (const isSide of [false, true]) {
      const out = isSide ? -Math.sign(x) * (width / 2 + 0.05) : -Math.sign(z) * (depth / 2 + 0.05);
      const wall = isSide ? depth : width;
      const count = away < 130 ? 4 : 3;
      for (let y = top - 2; y > Math.max(GROUND, top - (away < 60 ? 9 : 30)); y -= 3.2) {
        for (let i = 0; i < count; i++) {
          if (next() > 0.42) continue;
          const shift = ((i + 0.5) / count - 0.5) * wall * 0.9;
          const color = new Color("#ffab45").lerp(new Color(next() < 0.18 ? "#a9d4ea" : "#ffd9a0"), next());
          panes.push({
            x: isSide ? x + out : x + shift,
            z: isSide ? z + shift : z + out,
            y,
            turn: isSide ? (-Math.sign(x) * Math.PI) / 2 : z > 0 ? Math.PI : 0,
            color: color.multiplyScalar(between(0.35, 1)),
          });
        }
      }
    }
    if (away > 75) continue;
    // What stands on the near roofs: a parapet, a cooler, a tank, a dish.
    for (const side of [-1, 1]) {
      roof.push(box([width, 0.6, 0.2], [x, top, z + side * (depth / 2 - 0.1)], "#8f8172"));
      roof.push(box([0.2, 0.6, depth], [x + side * (width / 2 - 0.1), top, z], "#8f8172"));
    }
    if (next() < 0.7) roof.push(box([1.15, 1.2, 1.15], [x + between(-4, 4), top, z + between(-4, 4)], "#a9b3b1", 0.7));
    if (next() < 0.5) {
      const tank = new CylinderGeometry(0.6, 0.6, 1.4, 14).translate(x + between(-4, 4), top + 0.8, z + between(-4, 4));
      roof.push(paint(tank, next() < 0.5 ? "#4f8398" : "#c9ccc6", 0.6));
    }
    if (next() < 0.6) {
      const profile = Array.from({ length: 7 }, (_, i) => new Vector2((i / 6) * 0.7, ((i / 6) * 0.7) ** 2 * 0.6));
      const bowl = new LatheGeometry(profile, 20).rotateX(Math.PI / 4).translate(x + between(-3, 3), top + 1, z + between(-3, 3));
      roof.push(paint(bowl, "#e8e2d4"));
    }
  }
  const glow = new MeshBasicMaterial();
  const windows = new InstancedMesh(new PlaneGeometry(1.3, 1.5), glow, panes.length);
  panes.forEach(({ x, y, z, turn, color }, i) => {
    item.position.set(x, y, z);
    item.rotation.set(0, turn, 0);
    item.scale.setScalar(1);
    item.updateMatrix();
    windows.setMatrixAt(i, item.matrix);
    windows.setColorAt(i, color);
  });

  // The visitor's own roof.
  roof.push(box([14, 0.3, 14], [0, -0.3, 0], "#77716a"));
  for (const side of [-1, 1]) {
    roof.push(box([14, 0.85, 0.28], [0, 0, side * 6.9], "#9a8a78"));
    roof.push(box([0.28, 0.85, 14], [side * 6.9, 0, 0], "#9a8a78"));
    roof.push(box([14.2, 0.07, 0.42], [0, 0.85, side * 6.9], "#c3b6a3"));
    roof.push(box([0.42, 0.07, 14.2], [side * 6.9, 0.85, 0], "#c3b6a3"));
  }
  const details = new Mesh(
    mergeGeometries(roof.map((part) => (part.index ? part.toNonIndexed() : part))),
    new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
  );
  const ground = new Mesh(new PlaneGeometry(3200, 3200).rotateX(-Math.PI / 2).translate(0, GROUND, 0), new MeshLambertMaterial({ color: "#4a4744" }));

  const sunlight = new DirectionalLight("#fff", 0);
  const air = new HemisphereLight("#fff", "#6b4a30", 1);
  scene.add(ground, walls, windows, details, sunlight, air);

  let landmark: Group | null = null;
  const nightLights: { material: Material & { color?: Color; emissiveIntensity?: number }; color?: Color }[] = [];
  const horizon = new Color();
  const parts = { night: new Color(0.03, 0.026, 0.026), dusk: new Color(0.2, 0.1, 0.075), day: new Color(0.33, 0.48, 0.58) };

  return {
    scene,
    /** Puts the city's landmark in the picture, always about equally high, so a tower stands farther than a gate. */
    place(model: Group, height: number, width: number, azimuth: number) {
      const size = Math.max(height, width * 0.6);
      const distance = Math.max(95 + width / 2, size / Math.tan(LANDMARK_HEIGHT * MathUtils.DEG2RAD));
      const [x, , z] = toward(azimuth, 0);
      const holder = new Group();
      holder.add(model);
      holder.position.set(x * distance, GROUND, z * distance);
      holder.rotation.y = Math.atan2(-x, -z);
      // Nothing tall may stand in front of it, or inside it.
      const half = Math.max(width / 2 + 10, 14);
      houses.forEach((house, i) => {
        const along = house.x * x + house.z * z;
        const across = Math.abs(house.x * z - house.z * x);
        if (along < 0 || along > distance + width / 2 + 12 || across > half) return;
        const isInside = along > distance - width / 2 - 12;
        item.position.set(house.x, GROUND, house.z);
        item.rotation.set(0, 0, 0);
        item.scale.set(house.width, isInside ? 0.01 : Math.min(house.top, -4) - GROUND, house.depth);
        item.updateMatrix();
        walls.setMatrixAt(i, item.matrix);
        panes.forEach((pane, k) => {
          if (Math.abs(pane.x - house.x) > house.width / 2 + 0.1 || Math.abs(pane.z - house.z) > house.depth / 2 + 0.1) return;
          if (!isInside && pane.y < -5) return;
          item.scale.setScalar(0);
          item.updateMatrix();
          windows.setMatrixAt(k, item.matrix);
        });
      });
      walls.instanceMatrix.needsUpdate = windows.instanceMatrix.needsUpdate = true;
      model.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        // The haze would swallow a tower that stands far away.
        for (const one of [object.material].flat() as (Material & { fog?: boolean })[]) one.fog = false;
        if (object.name !== "lights") return;
        const material = object.material as Material & { color?: Color; emissiveIntensity?: number };
        nightLights.push({ material, color: material.color?.clone() });
      });
      landmark = holder;
      scene.add(holder);
    },
    clearLandmark() {
      landmark?.removeFromParent();
      landmark = null;
      nightLights.length = 0;
    },
    /** Lights the roofs for the height of the Sun in degrees. */
    light(sun: Vector3, height: number, drawn: number) {
      const day = MathUtils.smoothstep(height, -5, 12);
      const dusk = MathUtils.smoothstep(height, -16, -4) * (1 - MathUtils.smoothstep(height, 2, 14));
      const dim = 1 - 0.55 * drawn * MathUtils.smoothstep(height, -8, 2);
      horizon.copy(parts.night).lerp(parts.day, day).lerp(parts.dusk, dusk * 0.75).multiplyScalar(dim);
      fog.color.copy(horizon);
      sunlight.position.copy(sun);
      sunlight.intensity = MathUtils.smoothstep(height, -1, 8) * 3 * dim;
      sunlight.color.setRGB(1, MathUtils.lerp(0.62, 0.95, day), MathUtils.lerp(0.36, 0.86, day));
      air.color.set("#4d6478").lerp(new Color("#cfe2ee"), day);
      air.groundColor.set("#6e4a34").lerp(new Color("#8a7a68"), day);
      air.intensity = (0.75 + 1.1 * day + 0.6 * dusk) * dim;
      const night = 1 - MathUtils.smoothstep(height, -6, 3);
      glow.color.setScalar(0.03 + 0.97 * night);
      for (const { material, color } of nightLights) {
        if (color && material.type === "MeshBasicMaterial") material.color!.copy(color).multiplyScalar(0.12 + 0.88 * night);
        else if (material.emissiveIntensity !== undefined) material.emissiveIntensity = night;
      }
    },
  };
}
