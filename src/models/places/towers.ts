import { polygon, rectangle, type Kit, type V2, type V3 } from "../kit";
import { LAMP, windowRing } from "./shapes";

/* Towers of steel lattice and concrete, in metres. */

/** Half the width of a lattice tower at each height. */
type Curve = [height: number, half: number][];

const halfAt = (curve: Curve, y: number) => {
  const next = Math.max(1, curve.findIndex(([height]) => height >= y));
  const [[y0, w0], [y1, w1]] = [curve[next - 1]!, curve[next]!];
  return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0);
};

/** Four legs of crossed bars that lean together. `color` may change with the height. */
function lattice(kit: Kit, curve: Curve, legs: Curve, levels: number[], color: (y: number) => string, bar: number) {
  for (let i = 0; i + 1 < levels.length; i++) {
    const [y0, y1] = [levels[i]!, levels[i + 1]!];
    const [a0, a1] = [halfAt(curve, y0), halfAt(curve, y1)];
    const [b0, b1] = [Math.max(0, a0 - halfAt(legs, y0)), Math.max(0, a1 - halfAt(legs, y1))];
    const thick = bar * (0.45 + 0.55 * (a0 / curve[0]![1]));
    const paint = color((y0 + y1) / 2);
    kit.around(4, () => {
      // One leg: its outer and inner edges, and the crosses on two of its faces.
      for (const [p, q] of [[a0, a1], [b0, b1]] as const) kit.tube([p, y0, p], [q, y1, q], thick, paint, { sides: 4 });
      kit.tube([b0, y0, a0], [b1, y1, a1], thick, paint, { sides: 4 });
      kit.tube([a0, y0, b0], [a1, y1, b1], thick, paint, { sides: 4 });
      for (const [s, e] of [[[b0, a0], [a1, a1]], [[a0, a0], [b1, a1]]] as const) {
        kit.tube([s[0], y0, s[1]], [e[0], y1, e[1]], thick * 0.5, paint, { sides: 4 });
        kit.tube([s[1], y0, s[0]], [e[1], y1, e[0]], thick * 0.5, paint, { sides: 4 });
      }
      kit.tube([b1, y1, a1], [a1, y1, a1], thick * 0.5, paint, { sides: 4 });
      kit.tube([a1, y1, b1], [a1, y1, a1], thick * 0.5, paint, { sides: 4 });
      kit.ball(thick * 0.8, [a1, y1, a1], LAMP, { finish: "lights", sides: 6 });
    });
  }
}

const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

export function eiffel(kit: Kit) {
  const iron = "#8a6a4c";
  const curve: Curve = [[0, 62.5], [57, 34.5], [115, 19.5], [160, 11.6], [210, 7.4], [276, 4.4]];
  const legs: Curve = [[0, 25], [57, 15], [115, 10.5], [160, 11.6], [276, 5]];
  lattice(kit, curve, legs, [...steps(4, 57, 5), ...steps(57, 115, 5).slice(1), ...steps(115, 276, 17).slice(1)], () => iron, 1.25);
  kit.around(4, () => kit.block([27, 4, 27], [50, 0, 50], "#b8ad98"));
  for (const [y, half, height] of [[56, 37, 5], [114, 21, 4.4], [274, 7.5, 4]] as const) {
    kit.loft([[y, rectangle(half * 1.9, half * 1.9)], [y + height * 0.5, rectangle(half * 2, half * 2)], [y + height, rectangle(half * 2, half * 2)]], "#7c5f45");
    kit.around(4, () => kit.windows(half * 1.8, height * 0.34, Math.round(half * 0.7), 1, [0, y + height * 0.72, half + 0.1], { share: 0.9 }));
  }
  // The arches between the feet.
  kit.around(4, () => {
    const at = (i: number, r: number): V3 => {
      const angle = (i / 16) * Math.PI;
      return [Math.cos(angle) * r, 12 + Math.sin(angle) * r, 0];
    };
    for (let i = 0; i < 16; i++) {
      const lean = (y: number) => halfAt(curve, Math.min(57, y)) - 1;
      const point = (j: number, r: number): V3 => [at(j, r)[0], at(j, r)[1], lean(at(j, r)[1])];
      kit.tube(point(i, 37), point(i + 1, 37), 0.8, iron, { sides: 4 });
      kit.tube(point(i, 40.5), point(i + 1, 40.5), 0.8, iron, { sides: 4 });
      kit.tube(point(i, 37), point(i + 1, 40.5), 0.4, iron, { sides: 4 });
    }
  });
  kit.turned([[5, 278], [5, 283], [3.4, 286], [2, 293], [1.4, 300]], [0, 0, 0], "#7c5f45", { sides: 16 });
  kit.tube([0, 300, 0], [0, 330, 0], 1, iron, { end: 0.3 });
  kit.ball(2, [0, 297, 0], "#fff0c8", { finish: "lights" });
}

export function tokyoTower(kit: Kit) {
  const orange = "#e2542c";
  const bands = (y: number) => (y > 262 || y < 150 ? orange : Math.floor((y - 150) / 28) % 2 ? orange : "#f0ece4");
  const curve: Curve = [[0, 44], [40, 28], [90, 17.5], [145, 10.5], [225, 5], [262, 2.4]];
  const legs: Curve = [[0, 13], [60, 10], [145, 10.5], [262, 3]];
  lattice(kit, curve, legs, [...steps(0, 145, 14), ...steps(145, 262, 14).slice(1)], bands, 0.95);
  kit.loft([[0, rectangle(56, 42)], [17, rectangle(56, 42)]], "#b9b3a6");
  kit.windows(50, 12, 18, 4, [0, 9, 21.1]);
  kit.loft([[145, rectangle(25, 25)], [156, rectangle(27, 27)]], "#f0ece4");
  for (const y of [148.6, 153]) kit.around(4, () => kit.windows(24, 2, 14, 1, [0, y, 13.5], { share: 0.95 }));
  kit.tube([0, 223, 0], [0, 229, 0], 7.4, "#f0ece4", { end: 7.8, sides: 24 });
  windowRing(kit, [0, 226, 0], 7.8, 2.2, 24, 1);
  for (const [from, to, r, color] of [[262, 290, 1.5, "#f0ece4"], [290, 312, 1.1, orange], [312, 333, 0.6, "#f0ece4"]] as const) kit.tube([0, from, 0], [0, to, 0], r, color);
  kit.ball(1.4, [0, 333, 0], "#ff4a38", { finish: "lights", sides: 8 });
}

/** The mast of a television tower in red and white, with its warning lights. */
function mast(kit: Kit, from: number, to: number, radius: number, parts: number, colors: [string, string] = ["#d8452f", "#efece4"]) {
  const heights = steps(from, to, parts);
  for (let i = 0; i < parts; i++) {
    const wide = radius * (1 - (i / parts) * 0.75);
    kit.tube([0, heights[i]!, 0], [0, heights[i + 1]!, 0], wide, colors[i % 2]!, { end: wide * 0.92, sides: 12 });
  }
  for (const share of [0.33, 0.66, 1]) kit.ball(radius * 0.4 + 0.5, [0, from + (to - from) * share, 0], "#ff4a38", { finish: "lights", sides: 8 });
}

export function fernsehturm(kit: Kit) {
  kit.turned([[21, 0], [14.5, 6], [10.5, 16], [8, 40], [6.6, 100], [5.4, 190]], [0, 0, 0], "#c4c0b7", { sides: 32, foot: 0.85 });
  // The low pavilions fold up like paper.
  kit.around(6, () => kit.loft([[0, rectangle(24, 18)], [6, rectangle(26, 22)], [9, rectangle(4, 22)]], "#e3e0d8", { at: [30, 0, 0] }));
  kit.ball(16, [0, 210, 0], "#c3cace", { sides: 40, finish: "metal" });
  // Its steel skin is made of pyramids.
  for (let row = -4; row <= 4; row++) {
    const y = row * 3.2;
    const r = Math.sqrt(16 ** 2 - y ** 2);
    if (row === 0 || row === -1) windowRing(kit, [0, 210 + y, 0], r + 0.2, 1.8, 40, 0.95);
    else kit.around(Math.round(r * 2), () => kit.tube([r - 0.2, 210 + y, 0], [r + 0.7, 210 + y * 1.05, 0], 1.1, "#d9dfe2", { end: 0.05, sides: 4, finish: "metal" }));
  }
  kit.turned([[6, 224], [6, 232], [4.6, 233], [4.6, 247], [3, 250]], [0, 0, 0], "#c4c0b7", { sides: 24 });
  mast(kit, 250, 368, 2.6, 9);
}

export function ostankino(kit: Kit) {
  kit.turned([[30, 0], [23, 14], [16, 40], [9.4, 63], [8, 120], [6.6, 220], [5, 322], [4.4, 385]], [0, 0, 0], "#cfcbc2", { sides: 30, foot: 0.86 });
  // Ten legs with arches between them.
  kit.around(10, () => {
    kit.box([0.8, 13, 8.4], [28.4, 6.5, 0], "#4e565b");
    kit.box([0.6, 3, 5.4], [18.7, 34, 0], "#6f7a80");
  }, 18);
  for (const y of [70, 96, 122, 148, 174, 200, 226, 252]) windowRing(kit, [0, y, 0], 8.9 - (y - 70) * 0.0155, 2, 10, 0.5);
  for (const [y, r, h] of [[253, 8.4, 4], [269, 8.4, 4], [296, 8, 4], [303, 8, 4]] as const) kit.tube([0, y, 0], [0, y + h, 0], r, "#e3e0d8", { sides: 28 });
  kit.turned([[6, 322], [9.4, 326], [9.4, 331], [8.4, 332], [8.4, 337], [9.4, 338], [9.4, 343], [7.6, 344], [7.6, 356], [5.4, 360]], [0, 0, 0], "#d6d9da", { sides: 32, finish: "metal" });
  for (const y of [328.5, 334.5, 340.5, 349]) windowRing(kit, [0, y, 0], y === 334.5 ? 8.6 : y === 349 ? 7.8 : 9.6, 2.2, 28, 0.9);
  mast(kit, 385, 540, 3.4, 9);
}

export function cnTower(kit: Kit) {
  const concrete = "#c9c3b7";
  // Three legs around a six-sided core.
  const legs: [number, number][] = [[0, 33], [30, 24], [80, 17.5], [160, 13], [260, 10], [334, 8.6]];
  kit.loft([[0, polygon(6, 10)], [334, polygon(6, 7.5)], [447, polygon(6, 4.6)]], concrete, { foot: 0.85 });
  kit.around(3, () => kit.loft(legs.map(([y, r]): [number, V2[]] => [y, [[r, 2.6], [0, 4], [0, -4], [r, -2.6]]]), concrete, { foot: 0.85 }));
  kit.around(3, () => kit.windows(1.6, 280, 1, 34, [0, 170, 9.2], { share: 0.5 }), 90);
  kit.turned([[9, 330], [18, 335], [22.5, 339], [22.5, 342], [18, 344]], [0, 0, 0], "#f0eee6", { sides: 40 });
  kit.turned([[21, 344], [21, 349], [19.4, 350], [19.4, 356], [14, 358], [14, 364], [5, 366]], [0, 0, 0], "#7f929b", { sides: 40, finish: "metal" });
  windowRing(kit, [0, 346.5, 0], 21.1, 2.4, 40, 0.95);
  windowRing(kit, [0, 353, 0], 19.6, 2.6, 40, 0.95);
  kit.ring(22.6, 0.45, [0, 340.5, 0], "#ff5a40", { finish: "lights" });
  kit.turned([[4.6, 443], [8, 447], [8, 452], [4, 456]], [0, 0, 0], "#e3e0d8", { sides: 28 });
  windowRing(kit, [0, 449.5, 0], 8.1, 1.8, 24, 1);
  mast(kit, 456, 553, 3, 6, ["#efece4", "#d5d2ca"]);
}

export function orientalPearl(kit: Kit) {
  const pink = "#b2476a";
  const leg = "#d6d3cb";
  // Three columns, with three more that lean against the lower sphere.
  kit.around(3, () => {
    kit.tube([7.6, 0, 0], [7.6, 290, 0], 4.5, leg, { sides: 20 });
    kit.tube([46, 1.4, 0], [10, 92, 0], 3.5, leg, { sides: 16 });
  });
  for (let y = 115; y < 250; y += 28) kit.ball(6, [0, y, 0], pink, { sides: 18, finish: "metal" });
  const sphere = (y: number, r: number) => {
    kit.ball(r, [0, y, 0], pink, { sides: 40, finish: "metal" });
    for (const share of [-0.35, 0, 0.35]) windowRing(kit, [0, y + share * r, 0], r * Math.sqrt(1 - share ** 2) + 0.15, r * 0.13, 36, 0.8, share ? "#ff9fbe" : LAMP);
    kit.ring(r * 1.01, r * 0.03, [0, y - r * 0.14, 0], "#e9e6de");
  };
  sphere(93, 25);
  sphere(272, 22.5);
  kit.tube([0, 290, 0], [0, 335, 0], 4.4, leg, { sides: 20 });
  sphere(342, 8);
  mast(kit, 350, 468, 3.2, 5, ["#d6d3cb", "#b2476a"]);
  kit.tube([0, 0, 0], [0, 8, 0], 32, "#c4c0b7", { sides: 36 });
  kit.around(3, () => kit.ball(7, [52, 7, 0], pink, { sides: 20, finish: "metal" }), 60);
}

export function kuwaitTowers(kit: Kit) {
  const spire = (x: number, z: number, height: number, foot: number) => kit.turned([[foot, 0], [foot * 0.72, height * 0.2], [foot * 0.42, height * 0.62], [0.15, height]], [x, 0, z], "#e9e6dc", { sides: 24 });
  /** A sphere covered in rows of enamelled discs. */
  const sphere = (x: number, y: number, z: number, r: number) => {
    kit.ball(r, [x, y, z], "#2f8f9e", { sides: 32, finish: "metal" });
    for (let row = 1; row < 10; row++) {
      const angle = (row / 10) * Math.PI;
      const wide = Math.sin(angle) * r;
      kit.place({ at: [x, y + Math.cos(angle) * r, z] }, () => kit.around(Math.max(5, Math.round(wide * 1.5)), (i) => kit.ball(0.85, [wide, 0, 0], ["#54c0c4", "#3a6fb0", "#79d0b4"][(i + row) % 3]!, { sides: 6, finish: "metal" }), row * 11));
    }
  };
  spire(0, 0, 187, 10);
  sphere(0, 82, 0, 15);
  sphere(0, 122, 0, 9.4);
  windowRing(kit, [0, 84, 0], 15.3, 2.4, 36, 0.9);
  windowRing(kit, [0, 123, 0], 9.7, 1.8, 26, 0.9);
  spire(-44, -26, 147, 8.5);
  sphere(-44, 74, -26, 14);
  spire(40, -34, 113, 5.5);
  kit.ball(1, [0, 187, 0], "#ff4a38", { finish: "lights", sides: 8 });
}

export function spaceNeedle(kit: Kit) {
  const white = "#ece8dc";
  // Three pairs of legs draw together and open again under the saucer.
  const curve: [number, number][] = [[0, 18], [40, 11.6], [80, 6.8], [113, 4.7], [135, 6.2], [150, 12.5]];
  kit.around(3, () => {
    for (const z of [-1.6, 1.6]) for (let i = 0; i + 1 < curve.length; i++) {
      const [[y0, r0], [y1, r1]] = [curve[i]!, curve[i + 1]!];
      kit.tube([r0, y0, z * (1 + r0 / 14)], [r1, y1, z * (1 + r1 / 14)], 0.95, white, { sides: 6 });
    }
    for (let y = 12; y < 112; y += 12) kit.box([1, 0.8, 4.4], [18 - y * 0.12 - (y < 80 ? (y * (80 - y)) / 1100 : 0), y, 0], white);
  });
  kit.loft([[0, polygon(6, 3.6)], [150, polygon(6, 3.6)]], "#b8b2a4");
  kit.tube([0, 30, 0], [0, 33, 0], 13, "#d9d5c8", { sides: 24 });
  kit.turned([[8, 148], [18, 151], [21, 153], [21, 154.4], [17.5, 155]], [0, 0, 0], white, { sides: 44 });
  kit.turned([[17, 155], [17.6, 158]], [0, 0, 0], "#5c707a", { sides: 44, finish: "metal" });
  windowRing(kit, [0, 156.5, 0], 17.5, 1.9, 40, 0.95);
  kit.turned([[21.5, 158], [21.5, 158.8], [15, 160.6], [10, 161], [8, 164.5], [2, 166.5], [1.4, 169]], [0, 0, 0], "#d98a4a", { sides: 44 });
  kit.ring(21.6, 0.3, [0, 158.4, 0], LAMP, { finish: "lights" });
  kit.tube([0, 169, 0], [0, 184, 0], 0.9, white, { end: 0.2 });
  kit.ball(0.9, [0, 184, 0], "#ff4a38", { finish: "lights", sides: 8 });
}
