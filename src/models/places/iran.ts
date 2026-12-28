import { polygon, rectangle, type Kit, type V2, type V3 } from "../kit";
import { alcove, arch, bulb, LAMP, minaret, windowRing } from "./shapes";

/* Landmarks of Iranian cities, in metres. */

const BRICK = "#c9a577";
const TURQUOISE = "#2f9db0";
const BLUE = "#2a5fa0";
const GOLD = "#e3ac35";
const CREAM = "#e8dcc0";

/** Milad Tower: an eight-sided lobby, a tapering concrete shaft, a head of twelve floors and the mast. */
export function milad(kit: Kit) {
  const concrete = "#cfcac0";
  kit.loft([[0, polygon(8, 46, 0.5)], [5, polygon(8, 46, 0.5)], [5.01, polygon(8, 42, 0.5)], [10, polygon(8, 42, 0.5)]], "#b9b3a6");
  kit.loft([[10, polygon(8, 33, 0.5)], [21, polygon(8, 27, 0.5)]], "#a9b7bd", { finish: "metal" });
  kit.around(8, () => kit.windows(26, 3.4, 13, 1, [0, 7.6, 39.1], { share: 0.8 }));
  // The shaft is an octagon with four ribs that hold the lifts and the stairs.
  const widths: [number, number][] = [[0, 15.5], [40, 12.6], [120, 10.4], [200, 9.2], [262, 8.6], [315, 8]];
  kit.loft(widths.map(([y, r]) => [y, polygon(8, r, 0.5)]), concrete, { foot: 0.86 });
  for (const facing of [0, 90, 180, 270]) {
    kit.place({ turn: [0, facing, 0] }, () => {
      kit.loft(widths.slice(0, 5).map(([y, r]): [number, V2[]] => [y, rectangle(r * 0.62, 5).map(([x, z]): V2 => [x, z + r * 0.92 + 1])]), "#dad5ca", { foot: 0.86 });
      for (let y = 34; y < 245; y += 12) kit.box([0.9, 4.2, 0.3], [0, y, widthAt(widths, y) * 0.92 + 3.6], y % 36 === 34 ? LAMP : "#6f7a80", { finish: y % 36 === 34 ? "lights" : "matte" });
    });
  }
  // The head opens like a flower and closes again in steps.
  const glass = "#6f8b99";
  kit.turned([[8.5, 247], [12, 252], [19.5, 261], [25.5, 270]], [0, 0, 0], "#d9d6cd", { sides: 32 });
  kit.turned([[25.5, 270], [29.2, 278], [30, 283]], [0, 0, 0], glass, { sides: 32, finish: "metal" });
  kit.turned([[30.4, 283], [30.4, 285], [27.4, 285.4], [27.2, 292]], [0, 0, 0], "#e4e1d8", { sides: 32 });
  kit.turned([[26.5, 292], [23, 299], [19.5, 304]], [0, 0, 0], glass, { sides: 32, finish: "metal" });
  kit.turned([[20, 304], [20, 305.4], [13, 306], [11.5, 314], [6, 315.4], [0, 315.4]], [0, 0, 0], "#e4e1d8", { sides: 32 });
  kit.around(16, () => {
    kit.tube([19.5, 261, 0], [25.7, 270, 0], 0.45, "#a49f94", { sides: 5 });
    kit.tube([25.7, 270, 0], [30.2, 283, 0], 0.4, "#e4e1d8", { sides: 5 });
    kit.tube([27.3, 292, 0], [19.7, 304, 0], 0.4, "#e4e1d8", { sides: 5 });
  });
  for (const [y, r] of [[272.5, 27.3], [276, 28.8], [279.6, 29.9], [288.5, 27.7], [294.6, 25.6], [298.2, 23.8], [301.6, 21.6]] as const) {
    windowRing(kit, [0, y, 0], r, 1.5, 48, 0.8, "#ffd89a");
  }
  // The mast, in four stages.
  const stages: [number, number, number, string][] = [[315, 344, 3.4, "#e4e1d8"], [344, 374, 2.3, "#d8452f"], [374, 405, 1.5, "#e4e1d8"], [405, 435, 0.8, "#d8452f"]];
  for (const [from, to, r, color] of stages) {
    kit.tube([0, from, 0], [0, to, 0], r, color, { sides: 10, end: r * 0.85 });
    kit.ring(r * 1.5, 0.35, [0, from + 0.6, 0], "#b9b3a6", { sides: 16 });
    kit.ball(r * 0.5 + 0.5, [0, to, 0], "#ff4a38", { finish: "lights", sides: 8 });
  }
}

const widthAt = (widths: [number, number][], y: number) => {
  const next = widths.findIndex(([height]) => height >= y);
  const [[y0, r0], [y1, r1]] = [widths[next - 1]!, widths[next]!];
  return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
};

/** Azadi Tower: four feet that sweep up into one tower around a great arch. */
export function azadi(kit: Kit) {
  const marble = "#eeeae0";
  const flare = (y: number) => 1 + 1.5 * Math.max(0, 1 - y / 27) ** 2.1;
  const side = Array.from({ length: 24 }, (_, i): V2 => {
    const y = (i / 23) * 41;
    return [11.2 + 20.5 * Math.max(0, 1 - y / 27) ** 2.1, y];
  });
  /** Half the width of the passage at a height. */
  const passage = (y: number) => (y < 12.5 ? 10.5 : 10.5 * Math.sqrt(Math.max(0, 1 - ((y - 12.5) / 10.5) ** 2)));
  for (let i = 0; i + 1 < side.length; i++) {
    const [[x0, y0], [x1, y1]] = [side[i]!, side[i + 1]!];
    const [p0, p1] = [passage(y0), passage(y1)];
    const [z0, z1] = [8.5 * flare(y0), 8.5 * flare(y1)];
    for (const way of [-1, 1]) {
      for (const front of [-1, 1]) face([way * p0, y0, front * z0], [way * x0, y0, front * z0], [way * x1, y1, front * z1], [way * p1, y1, front * z1]);
      face([way * x0, y0, -z0], [way * x0, y0, z0], [way * x1, y1, z1], [way * x1, y1, -z1]);
      if (p0 > 0) face([way * p0, y0, z0], [way * p0, y0, -z0], [way * p1, y1, -z1], [way * p1, y1, z1]);
    }
  }
  function face(a: V3, b: V3, c: V3, d: V3) {
    kit.sheet([a, b, c, a, c, d], marble);
  }
  for (const front of [-1, 1]) {
    // Ribs follow the sweep of the feet up to the crown.
    for (const share of [0.34, 0.62, 0.9]) {
      for (const way of [-1, 1]) {
        const along = side.map(([x, y]): V3 => [way * (10.5 + (x - 10.5) * share - (1 - share) * 4 * Math.min(1, y / 30)), y, front * (8.5 * flare(y) + 0.1)]);
        for (let i = share < 0.5 ? 12 : 0; i + 1 < along.length; i++) kit.tube(along[i]!, along[i + 1]!, 0.32, "#d4cfc2", { sides: 5 });
      }
    }
    kit.plate(arch(8.4, 11.5, 0.6), 0.6, [0, 25.6, front * 8.6], "#3f8fa6");
    for (const x of [-2.4, 0, 2.4]) kit.box([0.9, 6, 0.4], [x, 29.4, front * 9], LAMP, { finish: "lights" });
    for (const x of [-7.4, 7.4]) for (const y of [28, 32.5, 37]) kit.box([1.1, 2.8, 0.4], [x, y, front * 8.6], "#7b8f96");
  }
  for (const way of [-1, 1]) for (let y = 24; y < 40; y += 4) kit.box([0.4, 2.4, 6], [way * 11.4, y, 0], "#7b8f96");
  // The turquoise dome shows between the battlements.
  kit.block([22.6, 3, 17.2], [0, 41, 0], marble);
  for (let x = -10; x <= 10; x += 4) for (const z of [-7.8, 7.8]) kit.block([2, 1.4, 1.2], [x, 44, z], marble);
  for (const x of [-10.6, 10.6]) for (let z = -5; z <= 5; z += 3.3) kit.block([1.2, 1.4, 1.8], [x, 44, z], marble);
  kit.turned(bulb(5, 3.2, 0), [0, 44, 0], TURQUOISE);
  kit.block([92, 0.5, 74], [0, -0.45, 0], "#a7b092");
}

/** An iwan: a high gate with an arch in it and, when asked for, two minarets. */
function iwan(kit: Kit, at: V3, width: number, height: number, depth: number, { face = BLUE, inside = "#1f4a7a", facing = 0, towers = 0, tower = TURQUOISE, cap = TURQUOISE }: { face?: string; inside?: string; facing?: number; towers?: number; tower?: string; cap?: string } = {}) {
  kit.place({ at, turn: [0, facing, 0] }, () => {
    kit.block([width, height, depth], [0, 0, 0], CREAM);
    kit.block([width * 0.94, height * 0.97, 0.5], [0, 0, depth / 2 + 0.1], face);
    alcove(kit, width * 0.6, height * 0.84, [0, 0, depth / 2 + 0.6], { inside, light: 0.42 });
    if (towers) for (const x of [-1, 1]) minaret(kit, [x * width * 0.44, height * 0.9, 0], towers - height * 0.9, width * 0.055, tower, cap, { band: CREAM });
  });
}

/** Walls of arched niches on two floors, along x. */
function arcade(kit: Kit, at: V3, count: number, step: number, height: number, facing = 0) {
  kit.place({ at, turn: [0, facing, 0] }, () => {
    kit.block([count * step, height, step], [0, 0, -step / 2], BRICK);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * step;
      alcove(kit, step * 0.62, height * 0.4, [x, height * 0.05, 0.1], { inside: BLUE, light: i % 2 ? 0.6 : 0 });
      alcove(kit, step * 0.62, height * 0.4, [x, height * 0.53, 0.1], { inside: BLUE, light: i % 3 ? 0 : 0.6 });
    }
  });
}

/** The Shah Mosque of Isfahan: the gate on the square, the court behind it and the turquoise dome. */
export function naqshJahan(kit: Kit) {
  iwan(kit, [0, 0, 62], 25, 27, 9, { towers: 42 });
  for (const side of [-1, 1]) arcade(kit, [side * 34, 0, 62], 6, 7, 12);
  for (const side of [-1, 1]) arcade(kit, [side * 27, 0, 14], 9, 7, 13, -side * 90);
  arcade(kit, [0, 0, 47], 7, 7, 13, 180);
  iwan(kit, [0, 0, -20], 25, 33, 9, { towers: 48 });
  for (const side of [-1, 1]) {
    iwan(kit, [side * 28, 0, 14], 17, 20, 7, { facing: -side * 90 });
    arcade(kit, [side * 22, 0, -18], 3, 7, 13);
    kit.turned(bulb(7, 9), [side * 26, 13, -38], BRICK);
    kit.block([20, 13, 28], [side * 26, 0, -38], BRICK);
  }
  kit.block([34, 18, 34], [0, 0, -42], BRICK);
  kit.tube([0, 18, -42], [0, 29, -42], 13.2, BLUE, { sides: 40 });
  windowRing(kit, [0, 24, -42], 13.3, 4, 16, 1);
  kit.ring(13.4, 0.4, [0, 28.6, -42], CREAM);
  kit.turned(bulb(13, 23, 0.16), [0, 29, -42], TURQUOISE, { sides: 48, finish: "metal" });
  kit.tube([0, 51.5, -42], [0, 55, -42], 0.3, GOLD);
  // Pale scrolls climb the dome.
  kit.place({ at: [0, 29, -42] }, () => kit.around(16, (i) => {
    const line = bulb(13.15, 23, 0.16);
    for (let j = 1; j < 14; j++) {
      const [a, b] = [line[j]!, line[j + 1]!];
      const wave = (k: number) => Math.sin(k * 1.1 + (i % 2) * Math.PI) * 0.7 * (1 - k / 16);
      kit.tube([a[0], a[1], wave(j)], [b[0], b[1], wave(j + 1)], 0.14, i % 2 ? CREAM : "#1f4a7a", { sides: 4 });
    }
  }));
  kit.block([22, 0.3, 26], [0, 0, 14], "#4f8398", { finish: "metal" });
}

/** The pavilion over the grave of Hafez: eight columns and a copper roof like a dervish's hat. */
export function hafez(kit: Kit) {
  const stone = "#e6dcc6";
  for (let i = 0; i < 5; i++) kit.tube([0, i * 0.2, 0], [0, (i + 1) * 0.2, 0], 5.2 - i * 0.42, i % 2 ? "#d8cdb5" : stone, { sides: 48 });
  kit.around(8, () => {
    kit.tube([2.75, 1, 0], [2.75, 1.35, 0], 0.32, stone);
    kit.tube([2.75, 1.35, 0], [2.75, 5.5, 0], 0.21, stone, { end: 0.18, sides: 16 });
    kit.turned([[0.18, 0], [0.24, 0.2], [0.42, 0.6], [0.42, 0.75]], [2.75, 5.4, 0], stone, { sides: 12 });
  }, 22.5);
  kit.loft([[6.1, polygon(8, 3.25, 0.5)], [6.9, polygon(8, 3.25, 0.5)]], stone);
  kit.loft([[6.95, polygon(8, 3.5, 0.5)], [7.1, polygon(8, 3.5, 0.5)]], TURQUOISE);
  kit.turned([[3.3, 7.1], [3.05, 7.35], [2.75, 8.2], [2.1, 9], [1.1, 9.6], [0.25, 9.95], [0.18, 10.4], [0, 10.6]], [0, 0, 0], "#7f8f78", { sides: 32, finish: "metal" });
  kit.tube([0, 5.95, 0], [0, 6.1, 0], 2.9, "#b5552f", { sides: 32 });
  kit.ring(2, 0.06, [0, 5.93, 0], LAMP, { finish: "lights" });
  kit.block([0.95, 0.75, 2.3], [0, 1, 0], "#d9c9a4");
  // The hall of twenty columns behind it, and two pools.
  kit.block([34, 0.9, 5], [0, 0, -17], stone);
  for (let i = 0; i < 20; i++) for (const z of [-15.2, -18.8]) kit.tube([-15.7 + i * 1.65, 0.9, z], [-15.7 + i * 1.65, 5.3, z], 0.2, stone, { sides: 10 });
  kit.block([34.4, 1, 5.4], [0, 5.3, -17], stone);
  for (const side of [-1, 1]) kit.block([5, 0.3, 12], [side * 10.5, 0, -4], "#4f8398", { finish: "metal" });
}

/** The shrine in Mashhad: the golden dome between its courts. */
export function razavi(kit: Kit) {
  kit.block([30, 15, 30], [0, 0, 0], CREAM);
  kit.tube([0, 15, 0], [0, 23, 0], 8.6, GOLD, { sides: 40, finish: "metal" });
  windowRing(kit, [0, 19.5, 0], 8.7, 2.6, 16, 1);
  kit.ring(8.75, 0.35, [0, 22.7, 0], BLUE);
  kit.turned(bulb(8.4, 14.5, 0.13), [0, 23, 0], GOLD, { sides: 48, finish: "metal" });
  kit.tube([0, 37.3, 0], [0, 41, 0], 0.25, GOLD, { finish: "metal" });
  iwan(kit, [0, 0, 20], 17, 21, 8, { face: GOLD, inside: "#a8741f" });
  minaret(kit, [-10.6, 0, 18], 40, 1.8, GOLD, GOLD, { band: "#c98a24" });
  minaret(kit, [22, 0, 62], 40, 1.8, GOLD, GOLD, { band: "#c98a24" });
  iwan(kit, [0, 0, 66], 17, 19, 7, { face: GOLD, inside: "#a8741f" });
  for (const side of [-1, 1]) {
    iwan(kit, [side * 34, 0, 42], 13, 17, 6, { facing: -side * 90 });
    for (const z of [27, 57]) arcade(kit, [side * 31, 0, z], 3, 5.6, 11, -side * 90);
    arcade(kit, [side * 21, 0, 24], 4, 5.6, 11);
    arcade(kit, [side * 21, 0, 67], 4, 5.6, 7);
  }
  // Goharshad's mosque, with the turquoise dome.
  kit.block([26, 15, 24], [-30, 0, -26], BRICK);
  iwan(kit, [-30, 0, -12], 17, 22, 6, { towers: 38 });
  kit.tube([-30, 15, -28], [-30, 22, -28], 8, BLUE, { sides: 36 });
  kit.turned(bulb(8, 14, 0.15), [-30, 22, -28], TURQUOISE, { sides: 40, finish: "metal" });
  kit.tube([0, 0, 42], [0, 0.8, 42], 5, "#4f8398", { sides: 8, finish: "metal" });
  kit.tube([0, 0.8, 42], [0, 4, 42], 1.4, GOLD, { sides: 8, finish: "metal" });
}

/** El Goli of Tabriz: a pavilion in the middle of its square lake. */
export function elGoli(kit: Kit) {
  const white = "#efe9db";
  kit.block([112, 0.8, 112], [0, 0, 0], "#8c8f7d");
  kit.block([104, 0.25, 104], [0, 0.75, 0], "#3f7f92", { finish: "metal" });
  kit.block([6, 1.5, 42], [0, 0, 32], "#c9c0ab");
  for (const side of [-1, 1]) for (let z = 13; z < 54; z += 4) {
    kit.block([0.35, 1.3, 0.35], [side * 2.7, 1.5, z], white);
    kit.ball(0.3, [side * 2.7, 3.1, z], LAMP, { finish: "lights", sides: 8 });
  }
  kit.loft([[0, polygon(8, 17, 0.5)], [2, polygon(8, 17, 0.5)]], "#c9c0ab");
  for (const [y, r, h] of [[2, 11.5, 4.6], [6.9, 9, 3.8]] as const) {
    kit.loft([[y, polygon(8, r, 0.5)], [y + h, polygon(8, r, 0.5)]], white);
    kit.loft([[y + h, polygon(8, r + 1.5, 0.5)], [y + h + 0.35, polygon(8, r + 1.5, 0.5)]], "#b5552f");
    const flat = r * Math.cos(Math.PI / 8);
    kit.around(8, () => {
      for (const x of [-r * 0.21, r * 0.21]) alcove(kit, r * 0.27, h * 0.72, [x, y + 0.3, flat + 0.05], { frame: "#3f8fa6", inside: "#46555c", light: 0.8 });
    });
    kit.around(8, () => kit.tube([r + 1.1, y, 0], [r + 1.1, y + h, 0], 0.2, white, { sides: 8 }), 22.5);
  }
  kit.loft([[11, polygon(8, 5, 0.5)], [12.2, polygon(8, 3, 0.5)], [13, polygon(8, 0.3, 0.5)]], "#b5552f");
}

/** Amir Chakhmaq in Yazd: three floors of alcoves that rise towards two minarets. */
export function amirChakhmaq(kit: Kit) {
  const mud = "#d2a870";
  const cells = (from: number, to: number, floor: number) => {
    for (let i = from; i <= to; i++) {
      for (const side of i === 0 ? [1] : [-1, 1]) {
        alcove(kit, 4.1, 5.6, [side * i * 5.4, floor * 7 + 0.5, 3.05], { frame: "#e9d2a4", inside: "#7a5432", light: 0.62 });
      }
    }
  };
  kit.block([5.4 * 15, 7, 6], [0, 0, 0], mud);
  kit.block([5.4 * 11, 7, 6], [0, 7, 0], mud);
  kit.block([5.4 * 5, 7.4, 6], [0, 14, 0], mud);
  cells(2, 7, 0);
  cells(2, 5, 1);
  cells(1, 2, 2);
  // The tall middle gate, two floors high.
  kit.block([12.4, 21.6, 7.4], [0, 0, 0], "#dcb27a");
  alcove(kit, 8.6, 13, [0, 0.2, 3.8], { frame: "#3f8fa6", inside: "#8a6038", light: 0.45 });
  for (const x of [-3.4, 0, 3.4]) alcove(kit, 2.5, 5, [x, 14.8, 3.8], { frame: "#3f8fa6", inside: "#7a5432", light: 0.6 });
  for (const side of [-1, 1]) minaret(kit, [side * 4.7, 21.4, 0], 13, 1, mud, TURQUOISE, { gallery: 0.74 });
  kit.block([64, 0.5, 18], [0, 0, 30], "#4f8398", { finish: "metal" });
  for (const side of [-1, 1]) for (let z = 16; z < 44; z += 7) kit.tube([side * 36, 0, z], [side * 36, 4, z], 0.12, "#59646a");
}

/** The White Bridge over the Karun: a road hung from two steel arches. */
export function whiteBridge(kit: Kit) {
  const white = "#eef0ee";
  kit.block([330, 0.3, 90], [0, 0, 0], "#4b7c80", { finish: "metal" });
  kit.block([330, 1.2, 10.5], [0, 7.4, 0], "#9aa0a0");
  for (const z of [-5.4, 5.4]) {
    kit.block([330, 1.1, 0.3], [0, 8.6, z], white);
    for (const middle of [-67, 67]) {
      const span = 128;
      const at = (i: number, lift = 0): V3 => {
        const t = i / 20;
        return [middle + (t - 0.5) * span, 4 + (20.5 + lift) * 4 * t * (1 - t), z];
      };
      for (let i = 0; i < 20; i++) {
        kit.tube(at(i), at(i + 1), 0.62, white, { sides: 6 });
        kit.tube(at(i, 1.8), at(i + 1, 1.8), 0.4, white, { sides: 6 });
        if (i > 1 && i < 19) kit.tube(at(i), [at(i)[0], 8, z], 0.12, white, { sides: 5 });
        if (i % 2 === 0) kit.ball(0.45, at(i, 2.4), LAMP, { finish: "lights", sides: 6 });
      }
    }
  }
  for (const middle of [-67, 67]) for (const i of [6, 8, 10, 12, 14]) {
    const t = i / 20;
    kit.tube([middle + (t - 0.5) * 128, 4 + 88 * t * (1 - t), -5.4], [middle + (t - 0.5) * 128, 4 + 88 * t * (1 - t), 5.4], 0.35, white, { sides: 6 });
  }
  for (const x of [-160, -132, -1, 1, 132, 160]) kit.block([5, 7.6, 12.5], [x, 0, 0], "#c9c4b6", { foot: 0.7 });
  for (let x = -156; x <= 156; x += 24) for (const z of [-4.7, 4.7]) {
    kit.tube([x, 8.6, z], [x, 14, z], 0.1, "#8d979c", { sides: 5 });
    kit.ball(0.4, [x, 14, z], LAMP, { finish: "lights", sides: 6 });
  }
}

/** Avicenna's tomb in Hamadan: twelve pillars that meet in a cone, after the tower of Qabus. */
export function avicenna(kit: Kit) {
  const granite = "#b9b1a3";
  kit.block([34, 6, 28], [0, 0, 0], "#c4bcad");
  for (let i = 0; i < 10; i++) kit.block([1, 5, 1], [-14.4 + i * 3.2, 0.5, 15.4], granite);
  kit.block([34, 1, 4.4], [0, 5.3, 14.8], granite);
  for (let i = 0; i < 9; i++) kit.box([1.4, 3.4, 0.2], [-12.8 + i * 3.2, 2.8, 14.02], i % 2 ? LAMP : "#4a5257", { finish: i % 2 ? "lights" : "matte" });
  kit.tube([0, 6.3, 0], [0, 7.2, 0], 5, "#c4bcad", { sides: 12 });
  kit.around(12, () => {
    kit.place({ at: [3.5, 7, 0] }, () => kit.loft([[0, rectangle(1.5, 0.75)], [13.4, rectangle(1.3, 0.7)]], granite));
  });
  for (const y of [12.5, 19.8]) kit.tube([0, y, 0], [0, y + 0.6, 0], 3.9, granite, { sides: 24 });
  kit.loft([[20.4, polygon(12, 4.5)], [21.2, polygon(12, 4.5)]], granite);
  kit.loft([[21.2, polygon(12, 4)], [28.6, polygon(12, 0.25)]], "#a59d90");
  kit.tube([0, 7.2, 0], [0, 11.5, 0], 0.5, LAMP, { finish: "lights" });
}
