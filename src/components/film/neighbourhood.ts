import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Vector2,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { random } from "./random";
import { box, paint, pictureOf } from "./shapes";
import { setStage, toward, type Stage } from "./shots";

/* The quarter around the home, in metres: flat brick roofs, lit windows, and dishes that all look one way. */

type Size = [number, number, number];

const LOT = 13;
const STREET = 8;
const REACH = 9;
const WALLS = ["#a08367", "#8d7660", "#b39a7c", "#77695d", "#a99480", "#8a6a55"];
const FLOOR = 3.1;

/** Where a row of houses stands: two rows back to back, then a street. */
const rowAt = (row: number) => row * LOT + Math.floor((row + 1) / 2) * STREET;

const glowPicture = () =>
  pictureOf(128, 128, (context) => {
    const glow = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of [[0, 1], [0.15, 0.62], [0.4, 0.2], [0.7, 0.05], [1, 0]] as const) {
      glow.addColorStop(at, `rgba(255,255,255,${alpha})`);
    }
    context.fillStyle = glow;
    context.fillRect(0, 0, 128, 128);
  });

/** A round bowl that looks toward -z, with its arm and LNB. */
function dishGeometry(): BufferGeometry {
  const profile = Array.from({ length: 9 }, (_, i) => new Vector2((i / 8) * 0.62, ((i / 8) * 0.62) ** 2 * 0.62));
  const arm = new CylinderGeometry(0.022, 0.022, 0.86, 6).rotateX(0.82).translate(0, -0.29, -0.4);
  return mergeGeometries([
    // The lathe opens toward +y.
    paint(new LatheGeometry(profile, 28).rotateX(-Math.PI / 2), "#f1ece0"),
    paint(arm, "#8d979c"),
    paint(new CylinderGeometry(0.07, 0.055, 0.2, 10).rotateX(Math.PI / 2).translate(0, 0, -0.72), "#ffffff"),
  ]);
}

export function createNeighbourhood() {
  // The quarter is the same everywhere. Elsewhere it is turned as a whole, so that the camera sees it alike.
  const { cameraAzimuth } = setStage(null);
  const next = random(20260816);
  const between = (low: number, high: number) => low + (high - low) * next();
  const group = new Group();
  const solid: BufferGeometry[] = [];
  const windows: BufferGeometry[] = [];
  const dishes: { dish: Object3D; slip: number }[] = [];
  const pools: { x: number; y: number; z: number; size: number; flat: boolean; strength: number }[] = [];

  const window = (x: number, y: number, z: number, turned: boolean, facing: 1 | -1) => {
    const isLit = next() < 0.4;
    const pane = new PlaneGeometry(1.25, 1.35).rotateY((turned ? Math.PI / 2 : 0) + (facing < 0 ? Math.PI : 0));
    const warmth = new Color("#ffb648").lerp(new Color(next() < 0.16 ? "#a9d4ea" : "#ffd9a0"), next());
    // Brighter at the top, where the lamp is.
    windows.push(paint(pane.translate(x, y, z), isLit ? warmth.multiplyScalar(between(0.6, 1.1)) : "#1a262d", 0.5));
    const deep = turned ? 0.07 : 1.45;
    const wide = turned ? 1.45 : 0.07;
    solid.push(box([wide, 0.1, deep].map((v, i) => (i === 1 ? v : v + 0.04)) as Size, [x, y - 0.76, z], "#b9ab98"));
    solid.push(box([turned ? 0.06 : 0.07, 1.35, turned ? 0.07 : 0.06], [x, y - 0.675, z], "#2a2f33"));
  };

  for (let row = -REACH; row <= REACH; row++) {
    for (let column = -REACH; column <= REACH; column++) {
      const isHome = row === 0 && column === 0;
      const x = column * LOT + (column > 3 ? STREET : 0) - (column < -3 ? STREET : 0);
      const z = rowAt(row);
      if (Math.hypot(x, z) > 118) continue;
      if (!isHome && next() < 0.06) {
        for (let i = 0; i < 3; i++) tree(x + between(-4, 4), z + between(-4, 4));
        continue;
      }
      const isNear = Math.abs(row) < 2 && Math.abs(column) < 3;
      const floors = isHome ? 2 : isNear ? 1 + Math.floor(next() * 1.7) : 1 + Math.floor(next() * 3.4);
      const top = floors * FLOOR;
      const width = LOT - between(0.15, 1.4);
      const depth = LOT - between(0.6, 2.4);
      const wall = new Color(WALLS[Math.floor(next() * WALLS.length)]).multiplyScalar(between(0.8, 1.1));

      solid.push(box([width, top, depth], [x, 0, z], wall, 0.45));
      const rail = wall.clone().multiplyScalar(1.12);
      for (const side of [-1, 1]) {
        solid.push(box([width, 0.75, 0.22], [x, top, z + side * (depth / 2 - 0.11)], rail));
        solid.push(box([0.22, 0.75, depth], [x + side * (width / 2 - 0.11), top, z], rail));
      }
      solid.push(box([width - 0.4, 0.06, depth - 0.4], [x, top, z], "#6d6a66"));

      for (let floor = 0; floor < floors; floor++) {
        const y = floor * FLOOR + 1.75;
        for (const facing of [-1, 1] as const) {
          for (const shift of [-0.29, 0, 0.29]) {
            if (next() < 0.86) window(x + shift * width, y, z + facing * (depth / 2 + 0.03), false, facing);
          }
          if (isNear || next() < 0.4) window(x + facing * (width / 2 + 0.03), y, z + between(-2, 2), true, facing);
        }
      }

      // What stands on a roof: the stair head, a cooler, a water tank.
      const corner = next() < 0.5 ? -1 : 1;
      if (next() < 0.75) {
        solid.push(box([2.6, 2.3, 3], [x + corner * (width / 2 - 1.9), top, z - depth / 2 + 2], wall.clone().multiplyScalar(0.92), 0.7));
      }
      if (next() < 0.7) {
        const [cx, cz] = [x - corner * between(2, 4), z - between(1, 3.4)];
        solid.push(box([1.1, 0.5, 1.1], [cx, top, cz], "#4b5257"));
        solid.push(box([1.15, 1.05, 1.15], [cx, top + 0.5, cz], "#a9b3b1", 0.7));
      }
      if (next() < 0.45) {
        const tank = new CylinderGeometry(0.62, 0.62, 1.5, 14).translate(x + corner * 1.6, top + 0.95, z - 3);
        solid.push(paint(tank, next() < 0.5 ? "#4f8398" : "#c9ccc6", 0.6));
      }

      const count = isHome ? 1 : next() < 0.82 ? 1 + Math.floor(next() * 2.3) : 0;
      for (let i = 0; i < count; i++) {
        const dish = new Object3D();
        const size = isHome ? 1.9 : between(1, 1.45);
        const spot = isHome ? [0, 1.4] : [between(-0.36, 0.36) * width, between(-0.1, 0.36) * depth];
        dish.position.set(x + spot[0]!, top + size * 0.85, z + spot[1]!);
        dish.scale.setScalar(size);
        // Nobody aims perfectly.
        const slip = isHome ? 0 : between(-2.5, 2.5);
        dishes.push({ dish, slip });
        const { x: px, y: py, z: pz } = dish.position;
        const pole = new CylinderGeometry(0.045, 0.045, py - top, 8).translate(px, (py + top) / 2, pz);
        solid.push(paint(pole, "#7c878c"));
        solid.push(box([0.6, 0.08, 0.6], [px, top + 0.05, pz], "#5b6a72"));
      }
    }
  }

  function tree(x: number, z: number) {
    const size = between(1.3, 2.3);
    const isTall = next() < 0.35;
    const crown = isTall ? new ConeGeometry(size * 0.55, size * 4, 8) : new IcosahedronGeometry(size, 1);
    solid.push(box([0.24, 2, 0.24], [x, 0, z], "#4a3d33"));
    solid.push(paint((crown.index ? crown.toNonIndexed() : crown).translate(x, 1.6 + size * (isTall ? 1.9 : 1), z), "#3c5644", 0.4));
  }

  // Trees and lamps along the streets.
  for (let row = -REACH + 1; row <= REACH; row += 2) {
    const middle = (rowAt(row) + rowAt(row - 1)) / 2;
    for (let x = -110; x <= 110; x += 19) {
      if (Math.hypot(x, middle) > 112) continue;
      const side = Math.round(x / 19) % 2 === 0 ? 1 : -1;
      if (next() < 0.7) tree(x + 8, middle + side * 3.1);
      const z = middle - side * 3.2;
      solid.push(box([0.12, 6, 0.12], [x, 0, z], "#59646a"));
      solid.push(box([0.3, 0.1, 1.2], [x, 6, z + side * 0.5], "#59646a"));
      pools.push({ x, y: 5.9, z: z + side, size: 2.6, flat: false, strength: 0.9 });
      pools.push({ x, y: 0.12, z: z + side, size: 17, flat: true, strength: 0.42 });
    }
  }

  // The rest of the town is plain blocks, too far away to show more.
  const blocks: { at: [number, number]; size: Size; shade: number }[] = [];
  for (let row = -36; row <= 36; row++) {
    for (let column = -36; column <= 36; column++) {
      const [x, z] = [column * LOT + Math.floor(column / 6) * STREET, rowAt(row)];
      const away = Math.hypot(x, z);
      if (away < 122 || away > 470 || next() < 0.12 + (away / 470) ** 3 * 0.8) continue;
      blocks.push({ at: [x, z], size: [LOT - 1, FLOOR * (1 + Math.floor(next() ** 2 * 5)), LOT - 2], shade: between(0.6, 1) });
    }
  }
  const blockShape = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  // Windows belong on the walls. The roof and the floor take their colour from the dark corner of the picture.
  for (let i = 8; i < 16; i++) blockShape.getAttribute("uv").setXY(i, 0.002, 0.002);
  const lit = pictureOf(128, 128, (context) => {
    context.fillStyle = "#000";
    context.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 3; y++) {
        if (next() < 0.5) continue;
        context.fillStyle = next() < 0.15 ? "#7fa9bd" : `rgba(255,184,84,${between(0.45, 1)})`;
        context.fillRect(8 + x * 24, 12 + y * 40, 13, 18);
      }
    }
  });
  const town = new InstancedMesh(
    blockShape,
    new MeshLambertMaterial({ emissive: "#ffffff", emissiveMap: lit }),
    blocks.length,
  );
  const block = new Object3D();
  blocks.forEach(({ at: [x, z], size, shade }, i) => {
    block.position.set(x, 0, z);
    block.scale.set(...size);
    block.updateMatrix();
    town.setMatrixAt(i, block.matrix);
    town.setColorAt(i, new Color("#8d7a68").multiplyScalar(shade));
  });

  // The merge only takes shapes of one kind, and some of them come without an index.
  const plain = (parts: BufferGeometry[]) =>
    mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));
  const houses = new Mesh(plain(solid), new MeshLambertMaterial({ vertexColors: true }));
  const panes = new Mesh(plain(windows), new MeshBasicMaterial({ vertexColors: true }));
  const bowls = new InstancedMesh(
    dishGeometry(),
    new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
    dishes.length,
  );
  bowls.frustumCulled = false;

  const glow = glowPicture();
  const light = { map: glow, blending: AdditiveBlending, transparent: true, depthWrite: false };
  const lamps = new Group();
  const flatPools = pools.filter((pool) => pool.flat);
  const floorGlow = new InstancedMesh(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ ...light, color: "#d98a34" }),
    flatPools.length,
  );
  const bulbs = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ ...light, color: "#ffd08a" }), pools.length - flatPools.length);
  const item = new Object3D();
  flatPools.forEach(({ x, y, z, size, strength }, i) => {
    item.position.set(x, y, z);
    item.scale.setScalar(size);
    item.updateMatrix();
    floorGlow.setMatrixAt(i, item.matrix);
    floorGlow.setColorAt(i, new Color().setScalar(strength));
  });
  const cameraTurn = (180 - cameraAzimuth) * (Math.PI / 180);
  pools.filter((pool) => !pool.flat).forEach(({ x, y, z, size }, i) => {
    item.position.set(x, y, z);
    item.rotation.set(0, cameraTurn, 0);
    item.scale.setScalar(size);
    item.updateMatrix();
    bulbs.setMatrixAt(i, item.matrix);
  });
  lamps.add(floorGlow, bulbs);

  // Cars, each a body with a pair of lights and the light it throws ahead.
  const cars = [
    { row: 1, speed: 7.5, start: -20 },
    { row: -1, speed: -6, start: 46 },
    { row: 3, speed: -8, start: 10 },
    { row: -3, speed: 7, start: -50 },
  ].map(({ row, speed, start }) => {
    const car = new Group();
    const body = mergeGeometries([
      box([4.2, 0.75, 1.7], [0, 0.3, 0], "#39454c"),
      box([2.1, 0.6, 1.5], [-0.2, 1.05, 0], "#1c262b"),
    ]);
    car.add(new Mesh(body, new MeshLambertMaterial({ vertexColors: true })));
    const lampOf = (color: string, x: number, size: number, isFlat: boolean, stretch = 1) => {
      const lamp = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ ...light, color }));
      if (isFlat) lamp.rotation.x = -Math.PI / 2;
      else lamp.rotation.y = speed > 0 ? cameraTurn : cameraTurn + Math.PI;
      lamp.position.set(x, isFlat ? 0.15 : 0.7, 0);
      lamp.scale.set(size * stretch, size, 1);
      if (!isFlat) lamp.material.side = DoubleSide;
      car.add(lamp);
    };
    lampOf("#ffe9c0", 6.2, 5, true, 2);
    lampOf("#fff1d6", 2.2, 2.2, false);
    lampOf("#ff3d22", -2.2, 1.5, false);
    car.rotation.y = speed > 0 ? 0 : Math.PI;
    const middle = (rowAt(row) + rowAt(row - 1)) / 2;
    car.position.z = middle + Math.sign(speed) * 1.4;
    return { car, speed, start };
  });

  // The street itself, fading out where the lights of the town take over.
  const ground = new Mesh(
    new PlaneGeometry(980, 980).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: pictureOf(1024, 1024, (context) => {
        const scale = 1024 / 980;
        context.fillStyle = "#1a2226";
        context.fillRect(0, 0, 1024, 1024);
        for (let row = -37; row <= 37; row += 1) {
          if (Math.abs(row) % 2 !== 1) continue;
          const middle = (rowAt(row) + rowAt(row - 1)) / 2;
          context.fillStyle = "#273136";
          context.fillRect(0, 512 + (middle - 3) * scale, 1024, 6 * scale);
        }
        const fade = context.createRadialGradient(512, 512, 250, 512, 512, 508);
        fade.addColorStop(0, "rgba(0,0,0,1)");
        fade.addColorStop(1, "rgba(0,0,0,0)");
        context.globalCompositeOperation = "destination-in";
        context.fillStyle = fade;
        context.fillRect(0, 0, 1024, 1024);
      }),
    }),
  );
  ground.renderOrder = -2;
  floorGlow.renderOrder = -1;

  const dusk = new DirectionalLight("#ff9a52", 2.6);
  dusk.position.copy(toward(cameraAzimuth + 180 - 48, 13));
  // A little light from behind the camera, or every wall in the picture would be black.
  const fill = new DirectionalLight("#9dbfd0", 1.5);
  fill.position.copy(toward(cameraAzimuth - 50, 38));
  group.add(ground, town, houses, panes, bowls, lamps, ...cars.map(({ car }) => car));
  group.add(new HemisphereLight("#7ea3b8", "#7a5634", 1.25), dusk, fill);

  return {
    group,
    /** Turns the quarter for a city, and its dishes to the satellite. */
    aim(stage: Stage) {
      const rad = Math.PI / 180;
      const turned = stage.cameraAzimuth - cameraAzimuth;
      group.rotation.y = -turned * rad;
      dishes.forEach(({ dish, slip }, i) => {
        dish.rotation.set((stage.dish.elevation + slip) * rad, -(stage.dish.azimuth - turned + slip) * rad, 0, "YXZ");
        dish.updateMatrix();
        bowls.setMatrixAt(i, dish.matrix);
      });
      bowls.instanceMatrix.needsUpdate = true;
    },
    move(seconds: number) {
      for (const { car, speed, start } of cars) {
        car.position.x = ((((start + speed * seconds + 110) % 220) + 220) % 220) - 110;
      }
    },
  };
}
