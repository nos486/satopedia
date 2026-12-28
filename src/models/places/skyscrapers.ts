import { polygon, rectangle, type Kit, type V2, type V3 } from "../kit";
import { LAMP, windowRing } from "./shapes";

/* Glass and steel, in metres. */

/** Lit windows on all four sides of a square floor plan. */
function facades(kit: Kit, at: V3, width: number, depth: number, height: number, columns: number, rows: number, share = 0.35, color = LAMP) {
  [0, 90, 180, 270].forEach((facing, i) => {
    const across = i % 2 ? depth : width;
    const out = (i % 2 ? width : depth) / 2 + 0.15;
    const [x, z] = [[0, out], [out, 0], [0, -out], [-out, 0]][i]!;
    kit.windows(across * 0.92, height * 0.94, Math.max(2, Math.round((columns * across) / Math.max(width, depth))), rows, [at[0] + x!, at[1] + height / 2, at[2] + z!], { facing, share, color, seed: i * 13 + Math.round(at[1]) });
  });
}

/** Burj Khalifa: three wings that step back in a spiral around a core. */
export function burjKhalifa(kit: Kit) {
  const glass = "#9fb0ba";
  const steel = "#cfd6d9";
  const tops = [[120, 250, 390, 500, 585], [160, 300, 430, 530, 600], [205, 345, 465, 555, 612]];
  kit.around(3, (wing) => {
    tops[wing]!.forEach((top, step) => {
      const reach = 47 - step * 8.4;
      const wide = 17.5 - step * 1.7;
      const from = step ? tops[wing]![step - 1]! - 1 : 0;
      kit.block([reach, top - from, wide], [reach / 2, from, 0], glass, { finish: "metal" });
      kit.tube([reach, from, 0], [reach, top, 0], wide / 2, glass, { sides: 14, finish: "metal" });
      for (let y = from + 8; y < top; y += 26) kit.tube([reach, y, 0], [reach, y + 1.4, 0], wide / 2 + 0.25, steel, { sides: 14, finish: "metal" });
      kit.windows(reach * 0.8, top - from - 6, Math.round(reach / 4), Math.round((top - from) / 9), [reach / 2, (from + top) / 2, wide / 2 + 0.2], { share: 0.28 });
      kit.windows(reach * 0.8, top - from - 6, Math.round(reach / 4), Math.round((top - from) / 9), [reach / 2, (from + top) / 2, -wide / 2 - 0.2], { share: 0.28, facing: 180, seed: 3 });
    });
  });
  kit.loft([[0, polygon(6, 14)], [640, polygon(6, 11)]], glass, { finish: "metal" });
  for (const [from, to, r] of [[640, 690, 7.6], [690, 735, 5], [735, 785, 2.9], [785, 828, 1.2]] as const) kit.tube([0, from, 0], [0, to, 0], r, steel, { end: r * 0.82, sides: 16, finish: "metal" });
  for (const y of [612, 640, 690, 735, 828]) kit.ball(1.6, [0, y, y < 650 ? 11 : 0], "#ff4a38", { finish: "lights", sides: 8 });
  kit.around(3, () => kit.block([64, 9, 34], [36, 0, 0], "#b8b2a4"));
}

export function empireState(kit: Kit) {
  const stone = "#c8bfae";
  const parts: [number, number, number, number][] = [[0, 24, 129, 57], [24, 88, 104, 50], [88, 112, 84, 46], [112, 300, 57, 41], [300, 320, 48, 34]];
  for (const [from, to, width, depth] of parts) {
    kit.block([width, to - from, depth], [0, from, 0], stone);
    const columns = Math.round(width / 5.5);
    for (let i = 1; i < columns; i++) for (const z of [-1, 1]) kit.box([1.7, to - from - 3, 0.3], [(i / columns - 0.5) * width, (from + to) / 2, z * (depth / 2 + 0.05)], "#77797a");
    const rows = Math.round(depth / 5.5);
    for (let i = 1; i < rows; i++) for (const x of [-1, 1]) kit.box([0.3, to - from - 3, 1.7], [x * (width / 2 + 0.05), (from + to) / 2, (i / rows - 0.5) * depth], "#77797a");
    facades(kit, [0, from, 0], width, depth, to - from, columns, Math.max(3, Math.round((to - from) / 6)), 0.3);
  }
  kit.block([26, 11, 26], [0, 320, 0], stone);
  kit.loft([[331, polygon(8, 10, 0.5)], [368, polygon(8, 7, 0.5)]], "#b9bfc0", { finish: "metal" });
  kit.around(4, () => kit.box([3, 34, 1.6], [8.6, 348, 0], "#dfe2e2", { finish: "metal" }));
  windowRing(kit, [0, 350, 0], 8.9, 26, 16, 0.5, "#ffe9b8");
  kit.turned([[7, 368], [6.4, 374], [3, 380], [1.6, 381]], [0, 0, 0], "#dfe2e2", { finish: "metal", sides: 20 });
  kit.tube([0, 381, 0], [0, 443, 0], 1.5, "#a9b0b2", { end: 0.35 });
  kit.ball(1.4, [0, 443, 0], "#ff4a38", { finish: "lights", sides: 8 });
}

/** One Petronas tower: an eight-pointed star with rounded corners, in steps. */
export function petronas(kit: Kit) {
  const steel = "#b9c3c7";
  const star = (r: number): V2[] => Array.from({ length: 32 }, (_, i): V2 => {
    const wave = [1, 0.86, 0.93, 0.86][i % 4]!;
    const angle = (i / 32) * Math.PI * 2;
    return [Math.cos(angle) * r * wave, Math.sin(angle) * r * wave];
  });
  for (const side of [-1, 1]) {
    kit.place({ at: [side * 29, 0, 0] }, () => {
      for (const [from, to, r] of [[0, 235, 23], [235, 285, 20.6], [285, 326, 17.6], [326, 352, 13.4], [352, 372, 9]] as const) {
        kit.loft([[from, star(r)], [to, star(r * 0.985)]], steel, { finish: "metal" });
        for (let y = from + 6; y < to; y += 8) kit.loft([[y, star(r * 1.02)], [y + 1.1, star(r * 1.02)]], "#e3e9ea", { finish: "metal" });
        for (let y = from + 10; y < to; y += 16) windowRing(kit, [0, y, 0], r * 0.96, 2.4, 32, 0.45, "#fff0cf");
      }
      kit.turned([[8, 372], [5.6, 386], [2.6, 398], [1.6, 404]], [0, 0, 0], "#e3e9ea", { sides: 20, finish: "metal" });
      kit.tube([0, 404, 0], [0, 452, 0], 1.3, "#e3e9ea", { end: 0.3, finish: "metal" });
      for (const y of [410, 418, 426]) kit.ring(2.2, 0.3, [0, y, 0], "#e3e9ea", { sides: 16 });
      kit.ball(2, [0, 440, 0], "#fff0cf", { finish: "lights", sides: 12 });
      kit.tube([0, 0, -34], [0, 190, -34], 11.5, steel, { sides: 24, finish: "metal" });
    });
    kit.tube([side * 1, 148, 0], [side * 11, 116, 0], 0.9, "#e3e9ea", { sides: 8 });
  }
  // The bridge between them.
  kit.block([20, 8.6, 5.4], [0, 170, 0], "#8fa0a8", { finish: "metal" });
  for (const z of [-2.8, 2.8]) for (const y of [172, 176]) kit.box([19, 1.5, 0.1], [0, y, z], LAMP, { finish: "lights" });
  for (const side of [-1, 1]) kit.tube([0, 169.5, 0], [side * 9, 122, 0], 0.7, "#e3e9ea", { sides: 8 });
  kit.block([120, 18, 60], [0, 0, 12], "#a9b0b2");
  kit.windows(110, 13, 30, 3, [0, 9, 42.2], { share: 0.6 });
}

/** Kingdom Centre: a curved tower with an opening at the top, crossed by a bridge. */
export function kingdomCentre(kit: Kit) {
  const outline: V2[] = [];
  for (let i = 0; i <= 14; i++) outline.push([33 - 6 * (i / 14) ** 2, (i / 14) * 302]);
  // The rim of the opening, from one tip down and up to the other.
  for (let i = 0; i <= 20; i++) {
    const angle = (i / 20) * Math.PI;
    outline.push([Math.cos(angle) * 23, 300 - Math.sin(angle) ** 0.75 * 96]);
  }
  for (let i = 14; i >= 0; i--) outline.push([-33 + 6 * (i / 14) ** 2, (i / 14) * 302]);
  kit.plate(outline, 34, [0, 0, 0], "#8fa9b8", { finish: "metal", depthAt: (y) => 1 - 0.45 * (y / 302) ** 2 });
  for (let i = 0; i < 20; i++) {
    const at = (j: number): V3 => [Math.cos((j / 20) * Math.PI) * 23, 300 - Math.sin((j / 20) * Math.PI) ** 0.75 * 96, 0];
    for (const z of [-10.6, 10.6]) kit.tube([at(i)[0], at(i)[1], z], [at(i + 1)[0], at(i + 1)[1], z], 0.8, "#8fd0ff", { finish: "lights", sides: 5 });
  }
  kit.block([47, 4.5, 6], [0, 290, 0], "#dfe2e2", { finish: "metal" });
  kit.box([44, 1.6, 6.2], [0, 292.4, 0], LAMP, { finish: "lights" });
  for (const facing of [0, 180]) kit.windows(56, 176, 18, 30, [0, 106, facing ? -17.4 : 17.4], { facing, share: 0.3 });
  kit.block([150, 16, 60], [0, 0, 0], "#cbbfa6");
}

/** Flame Towers of Baku: three curved tongues of glass. */
export function flameTowers(kit: Kit) {
  for (const [x, z, height, turn] of [[0, -34, 182, 90], [-46, 26, 161, 205], [46, 26, 165, -25]] as const) {
    const cut = (t: number): V2[] => {
      const swell = 1 + 0.22 * Math.sin(Math.min(1, t * 1.7) * Math.PI * 0.62);
      const r = 21 * swell * Math.sqrt(Math.max(0.0006, 1 - t ** 1.7));
      // The tip leans to one side, like a flame in the wind.
      const lean = 15 * t ** 2.4;
      return Array.from({ length: 24 }, (_, i): V2 => {
        const angle = (i / 24) * Math.PI * 2;
        return [Math.cos(angle) * r * 1.15 + lean, Math.sin(angle) * r * 0.62];
      });
    };
    kit.place({ at: [x, 0, z], turn: [0, turn, 0] }, () => {
      const levels = Array.from({ length: 23 }, (_, i): [number, V2[]] => [(i / 22) * height, cut(i / 22)]);
      kit.loft(levels, "#4f8fb4", { finish: "metal" });
      for (let i = 1; i < 21; i++) {
        const y = (i / 22) * height;
        kit.loft([[y, cut(i / 22).map(([a, b]): V2 => [a * 1.012, b * 1.03])], [y + 0.7, cut(i / 22).map(([a, b]): V2 => [a * 1.012, b * 1.03])]], "#c6dbe6", { finish: "metal" });
        // Every night they show a fire.
        const line = cut((i + 0.5) / 22);
        const glow = ["#ff5a1f", "#ff7a26", "#ff9a33", "#ffb94a"][Math.min(3, Math.floor(i / 5))]!;
        for (let j = 0; j < 24; j += 1) {
          if ((i * 5 + j * 7) % 4 === 0) continue;
          const [a, b] = line[j]!;
          kit.box([0.9, 3, 0.9], [a, y + 4.1, b], glow, { finish: "lights" });
        }
      }
    });
  }
  kit.block([130, 7, 96], [0, 0, 0], "#b9b3a6");
}

export function taipei101(kit: Kit) {
  const glass = "#6fa396";
  const cut = (half: number): V2[] => {
    const c = half * 0.82;
    return [[half, c], [c, c], [c, half], [-c, half], [-c, c], [-half, c], [-half, -c], [-c, -c], [-c, -half], [c, -half], [c, -c], [half, -c]];
  };
  kit.loft([[0, cut(32)], [112, cut(25)]], glass, { finish: "metal" });
  facades(kit, [0, 4, 0], 55, 55, 100, 12, 16, 0.35);
  // Eight sections, each opening upwards like a cup.
  for (let i = 0; i < 8; i++) {
    const y = 112 + i * 34;
    kit.loft([[y, cut(21.5)], [y + 32.4, cut(26.5)]], glass, { finish: "metal" });
    kit.loft([[y + 32.4, cut(27.2)], [y + 34, cut(27.2)]], "#b9d2c4", { finish: "metal" });
    facades(kit, [0, y + 1, 0], 46.8, 46.8, 30, 12, 5, 0.4);
    kit.around(4, () => kit.box([1.4, 5, 5], [26.8, y + 31, 0], "#d6b25c", { finish: "metal" }));
  }
  kit.loft([[384, cut(17)], [392, cut(16)]], glass, { finish: "metal" });
  kit.loft([[392, cut(12)], [438, cut(8.5)]], glass, { finish: "metal" });
  kit.loft([[438, cut(10)], [441, cut(10)]], "#b9d2c4", { finish: "metal" });
  for (let i = 0; i < 6; i++) kit.tube([0, 441 + i * 5, 0], [0, 445 + i * 5, 0], 4.6 - i * 0.5, "#b9d2c4", { sides: 12, finish: "metal" });
  kit.tube([0, 471, 0], [0, 508, 0], 1.4, "#dfe2e2", { end: 0.3, finish: "metal" });
  kit.ball(1.8, [0, 508, 0], "#ff4a38", { finish: "lights", sides: 8 });
  kit.block([110, 28, 66], [62, 0, 0], "#8fb0a4", { finish: "metal" });
  kit.block([72, 14, 72], [0, 0, 0], "#a7b3ac");
}

/** Marina Bay Sands: three leaning towers that carry one ship-like garden. */
export function marinaBay(kit: Kit) {
  for (const [x, spread] of [[-88, 24], [0, 19], [88, 15]] as const) {
    kit.place({ at: [x, 0, 0] }, () => {
      const slab = (foot: number, top: number, color: string) => {
        const at = (y: number) => top + (foot - top) * Math.max(0, 1 - y / 130) ** 1.7;
        const levels = Array.from({ length: 12 }, (_, i): [number, V2[]] => {
          const y = (i / 11) * 191;
          return [y, rectangle(58, 11).map(([a, b]): V2 => [a, b + at(y)])];
        });
        kit.loft(levels, color, { finish: "metal" });
        for (let i = 1; i < 32; i++) {
          const y = i * 6;
          const face = at(y) + (foot > top ? 5.7 : -5.7);
          kit.box([58.4, 0.9, 0.5], [0, y, face], "#e3e6e4");
          for (let j = 0; j < 12; j++) if ((i * 5 + j * 11) % 7 < 2) kit.box([3.2, 2.6, 0.5], [(j - 5.5) * 4.7, y + 2.6, face], LAMP, { finish: "lights" });
        }
      };
      slab(spread, 6, "#8fa9b0");
      slab(-7, -6, "#9fb4b8");
    });
  }
  const hull = (half: number, wide: number): V2[] => Array.from({ length: 36 }, (_, i): V2 => {
    const angle = (i / 36) * Math.PI * 2;
    const c = Math.cos(angle);
    return [Math.sign(c) * Math.abs(c) ** 0.55 * half - 18, Math.sin(angle) * wide];
  });
  kit.loft([[191, hull(142, 8)], [196, hull(166, 18)], [201, hull(170, 19)]], "#e3e6e4", { finish: "metal" });
  kit.loft([[201, hull(168, 17.6)], [201.6, hull(168, 17.6)]], "#5f7d56");
  kit.block([140, 0.9, 5], [-20, 201.2, 13], "#4fb0c6", { finish: "lights" });
  for (let i = 0; i < 26; i++) kit.ball(2.3, [-170 + i * 12, 204, -8 + ((i * 7) % 9)], "#4f7a48", { sides: 8 });
  kit.tube([-150, 201, 0], [-150, 207, 0], 11, "#d9dcda", { sides: 24 });
  kit.block([290, 22, 40], [0, 0, 66], "#c9cdca");
  kit.windows(280, 14, 60, 3, [0, 11, 86.2], { share: 0.5 });
}
