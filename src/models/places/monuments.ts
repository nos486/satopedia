import { polygon, rectangle, type Kit, type V2, type V3 } from "../kit";
import { alcove, arch, bulb, LAMP, minaret, windowRing } from "./shapes";

/* Older buildings and monuments, in metres. */

export function bigBen(kit: Kit) {
  const stone = "#c9ab74";
  kit.block([14, 55, 14], [0, 0, 0], stone, { foot: 0.85 });
  for (const facing of [0, 90, 180, 270]) kit.place({ turn: [0, facing, 0] }, () => {
    for (let i = -3; i <= 3; i++) kit.box([0.7, 53, 0.7], [i * 2, 27, 7.1], "#b3935e");
    for (let y = 8; y < 54; y += 9) kit.box([13.6, 0.7, 0.9], [0, y, 7.1], "#dcc290");
    for (let i = -3; i < 3; i++) for (const y of [16, 34, 43]) if ((i + y) % 3) kit.box([0.6, 3.4, 0.2], [i * 2 + 1, y, 7.05], LAMP, { finish: "lights" });
    // The clock.
    kit.box([13.4, 11.4, 1], [0, 61.4, 7.7], "#d8b45c");
    kit.tube([0, 61.4, 8.1], [0, 61.4, 8.5], 4.6, "#33404a", { sides: 40 });
    kit.tube([0, 61.4, 8.4], [0, 61.4, 8.62], 4.2, "#fff3d0", { sides: 40, finish: "lights" });
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      kit.tube([Math.sin(angle) * 3.3, 61.4 + Math.cos(angle) * 3.3, 8.66], [Math.sin(angle) * 4, 61.4 + Math.cos(angle) * 4, 8.66], 0.13, "#26303a", { sides: 4 });
    }
    kit.tube([0, 61.4, 8.72], [-1.7, 63.3, 8.72], 0.24, "#26303a", { sides: 4 });
    kit.tube([0, 61.4, 8.72], [2.6, 63.9, 8.72], 0.17, "#26303a", { sides: 4 });
    for (let i = -2; i <= 2; i++) alcove(kit, 1.7, 5, [i * 2.5, 69.6, 6.6], { frame: stone, inside: "#4b3f30", light: 0.8 });
  });
  kit.block([15.6, 14.6, 15.6], [0, 54.6, 0], stone);
  kit.block([13, 6.4, 13], [0, 69, 0], stone);
  kit.loft([[75.4, rectangle(14.4, 14.4)], [83, rectangle(8, 8)]], "#5d6a70");
  kit.block([7.4, 3.4, 7.4], [0, 83, 0], "#d8b45c");
  kit.loft([[86.4, rectangle(8.2, 8.2)], [94, rectangle(0.6, 0.6)]], "#5d6a70");
  kit.tube([0, 94, 0], [0, 97, 0], 0.2, "#d8b45c");
  kit.around(4, () => kit.tube([7.4, 69, 0], [7.4, 79, 0], 0.7, stone, { end: 0.05, sides: 6 }), 45);
  // The end of the palace beside it.
  kit.block([60, 22, 18], [-38, 0, -4], stone, { foot: 0.85 });
  kit.loft([[22, rectangle(60, 18)], [29, rectangle(56, 1)]], "#5d6a70", { at: [-38, 0, -4] });
  for (let i = 0; i < 14; i++) {
    kit.block([0.9, 25, 0.9], [-66 + i * 4.2, 0, 5.4], "#b3935e");
    for (const y of [4, 12]) kit.box([1.9, 5, 0.2], [-63.9 + i * 4.2, y + 2, 5.15], (i + y) % 3 ? LAMP : "#4b4438", { finish: (i + y) % 3 ? "lights" : "matte" });
  }
}

export function hagiaSophia(kit: Kit) {
  const wall = "#cf9d82";
  const lead = "#8b989c";
  kit.block([74, 22, 70], [0, 0, 0], wall, { foot: 0.86 });
  kit.block([42, 38, 42], [0, 0, 0], wall);
  for (const side of [-1, 1]) {
    // Half domes in front and behind, and the great buttresses at the sides.
    kit.turned([[17, 0], [16.2, 5], [12.6, 10.4], [7, 13.6], [0, 15]], [0, 24, side * 20], lead, { sides: 36 });
    kit.tube([0, 18, side * 20], [0, 25, side * 20], 17.6, wall, { sides: 36 });
    windowRing(kit, [0, 22.5, side * 20], 17.7, 2.6, 24, 0.8);
    for (const x of [-15, 15]) kit.turned([[8, 0], [6.4, 4.6], [0, 8]], [x, 20, side * 31], lead, { sides: 24 });
    for (const z of [-14, 14]) {
      kit.block([15, 34, 7.5], [side * 27.5, 0, z], wall);
      kit.loft([[34, rectangle(15, 7.5)], [37, rectangle(15, 0.4)]], lead, { at: [side * 27.5, 0, z] });
    }
    kit.plate(arch(26, 14, 0), 1, [0, 23, side * 21.2], "#d9b19a");
    kit.place({ at: [side * 21.2, 22, 0], turn: [0, 90, 0] }, () => {
      kit.plate(arch(28, 15, 0), 1, [0, 0, 0], "#d9b19a");
      for (let i = -3; i <= 3; i++) for (const y of [3, 7]) kit.box([1.5, 2.6, 1.3], [i * 3.2, y, 0], LAMP, { finish: "lights" });
    });
  }
  kit.tube([0, 38, 0], [0, 43, 0], 17.2, wall, { sides: 40 });
  kit.around(40, () => kit.block([1.4, 5.4, 1.1], [17.3, 38, 0], "#b98b74"));
  windowRing(kit, [0, 40.8, 0], 17.35, 2.8, 40, 1);
  kit.turned([[17.4, 0], [16.6, 4], [13.6, 8.4], [8, 11.8], [0, 13.2]], [0, 43, 0], lead, { sides: 48 });
  kit.around(40, () => kit.tube([17.2, 43.6, 0], [13.6, 51.4, 0], 0.18, "#a3afb2", { sides: 4 }));
  kit.tube([0, 56, 0], [0, 60, 0], 0.3, "#e3ac35", { finish: "metal" });
  for (const [x, z, color] of [[-41, 39, "#e3dccb"], [41, 39, "#e3dccb"], [-41, -39, "#e3dccb"], [41, -39, "#b9755c"]] as const) {
    minaret(kit, [x, 0, z], 60, 2.7, color, lead, { pointed: true, band: "#d3cab6" });
  }
  for (let i = -5; i <= 5; i++) alcove(kit, 3.4, 8, [i * 6.2, 1, 35.1], { frame: "#e0bda9", inside: "#6b4a3c", light: i % 2 ? 0.6 : 0 });
}

export function pyramids(kit: Kit) {
  const stone = "#d3b27c";
  const pyramid = (x: number, z: number, half: number, height: number, cap = false) => {
    const levels = Math.round(height / 3.4);
    for (let i = 0; i < levels; i++) {
      const wide = 2 * half * (1 - i / levels);
      const smooth = cap && i > levels * 0.78;
      kit.block([wide, height / levels + 0.02, wide], [x, (i * height) / levels, z], smooth ? "#e6d6b2" : i % 2 ? stone : "#c9a66e");
    }
  };
  pyramid(0, 0, 115, 138.5);
  pyramid(-245, -190, 107, 136.4, true);
  pyramid(-440, -400, 52, 61);
  for (let i = 0; i < 3; i++) pyramid(128 + 20, -60 + i * 56, 23, 26);
  // The Sphinx looks out in front of them.
  kit.place({ at: [-60, 0, 250], turn: [0, 50, 0] }, () => {
    kit.block([19, 11, 46], [0, 0, 0], "#c9a66e");
    for (const x of [-6, 6]) kit.block([4, 4, 22], [x, 0, 32], "#c9a66e");
    kit.block([9, 10, 9], [0, 10, 20], "#d3b27c");
    kit.loft([[9, rectangle(15, 7)], [15, rectangle(16, 8)], [21, rectangle(8, 8)]], "#bd9a63", { at: [0, 0, 18] });
  });
  for (const x of [-110, 110]) kit.ball(1.6, [x, 1.5, 122], LAMP, { finish: "lights", sides: 8 });
}

/** The Hall of Prayer for Good Harvests: three round blue roofs on three terraces. */
export function templeOfHeaven(kit: Kit) {
  const marble = "#e9e5da";
  for (let i = 0; i < 3; i++) {
    const r = 45 - i * 9;
    kit.tube([0, i * 2, 0], [0, i * 2 + 2, 0], r, marble, { sides: 56 });
    kit.ring(r - 0.6, 0.22, [0, i * 2 + 3, 0], marble, { sides: 56 });
    kit.around(44 - i * 8, () => kit.block([0.4, 1.2, 0.4], [r - 0.6, i * 2 + 2, 0], marble));
    kit.block([8, 0.4 + i * 2, 5], [0, 0, r + 1], marble);
  }
  for (const [y, r, h, roof] of [[6, 13, 6.6, 18], [15.2, 10.4, 3.6, 14.4], [22.6, 7.6, 3.4, 11]] as const) {
    kit.tube([0, y, 0], [0, y + h, 0], r, "#a5342a", { sides: 36 });
    windowRing(kit, [0, y + h * 0.45, 0], r + 0.05, h * 0.5, 24, 0.7);
    kit.around(12, () => kit.tube([r + 1.2, y, 0], [r + 1.2, y + h, 0], 0.45, "#b8392b", { sides: 10 }));
    kit.tube([0, y + h - 1, 0], [0, y + h, 0], r + 1.7, "#2f7a6a", { sides: 36 });
    kit.tube([0, y + h - 0.35, 0], [0, y + h, 0], r + 1.9, "#d8a93c", { sides: 36 });
    // The roof curves in, and ribs of tiles run down it.
    const top = roof === 11 ? 0.9 : r * 0.72;
    const rise = roof === 11 ? 7.4 : 3.3;
    const line = Array.from({ length: 7 }, (_, i): V2 => [roof + (top - roof) * (i / 6), y + h + rise * (i / 6) ** 1.45]);
    kit.turned(line, [0, 0, 0], "#24508f", { sides: 56, finish: "metal" });
    kit.around(48, () => {
      for (let i = 0; i < 6; i++) kit.tube([line[i]![0], line[i]![1] + 0.1, 0], [line[i + 1]![0], line[i + 1]![1] + 0.1, 0], 0.14, "#3568ab", { sides: 4 });
    });
    kit.ring(roof, 0.25, [0, y + h, 0], "#d8a93c", { sides: 56 });
  }
  kit.turned([[1.1, 0], [1.4, 0.8], [0.9, 1.6], [1.2, 2.6], [0, 4]], [0, 33, 0], "#e3ac35", { sides: 20, finish: "metal" });
}

export function tajMahal(kit: Kit) {
  const marble = "#f1ece2";
  const shade = "#c9c2b4";
  kit.block([95, 6.5, 95], [0, 0, 0], marble);
  for (const facing of [0, 90, 180, 270]) kit.place({ turn: [0, facing, 0] }, () => {
    for (let i = -8; i <= 8; i++) if (i) alcove(kit, 3.2, 4.6, [i * 5.3, 0.6, 47.55], { frame: marble, inside: shade, light: 0 });
    // The gate in the middle and two floors of niches beside it.
    kit.block([20, 33, 3], [0, 6.5, 28], marble);
    alcove(kit, 12.4, 23.5, [0, 6.5, 29.6], { frame: "#8a7f73", inside: "#b9b1a2", light: 0.38 });
    for (const x of [-15.4, 15.4]) for (const y of [7.4, 18.6]) alcove(kit, 6.2, 9.4, [x, y, 28.1], { frame: "#a79c8e", inside: shade, light: 0.4 });
    for (const x of [-10.4, 10.4]) {
      kit.tube([x, 6.5, 29.2], [x, 41, 29.2], 0.6, marble, { sides: 8 });
      kit.ball(0.9, [x, 41.5, 29.2], marble, { sides: 10 });
    }
  });
  const base = rectangle(56, 56).flatMap(([x, z]): V2[] => {
    const cut = 8;
    return x * z > 0 ? [[x, z - Math.sign(z) * cut], [x - Math.sign(x) * cut, z]] : [[x - Math.sign(x) * cut, z], [x, z - Math.sign(z) * cut]];
  });
  kit.loft([[6.5, base], [31, base]], marble);
  kit.tube([0, 31, 0], [0, 42, 0], 9.6, marble, { sides: 40 });
  kit.ring(9.8, 0.3, [0, 41.5, 0], "#a79c8e");
  kit.turned(bulb(9.4, 24, 0.2), [0, 42, 0], marble, { sides: 48 });
  kit.turned([[1.8, 0], [0.7, 1], [0.9, 3], [0.2, 4.4], [0.1, 7.4]], [0, 65.6, 0], "#d8a93c", { sides: 14, finish: "metal" });
  kit.around(4, () => {
    // A small pavilion at each corner of the roof, and a minaret at each corner of the terrace.
    kit.place({ at: [23, 31, 0] }, () => {
      kit.around(8, () => kit.tube([3.4, 0, 0], [3.4, 5, 0], 0.4, marble, { sides: 6 }));
      kit.tube([0, 5, 0], [0, 5.6, 0], 4.9, marble, { sides: 24 });
      kit.turned(bulb(3.9, 6, 0.14), [0, 5.6, 0], marble, { sides: 28 });
      kit.tube([0, 11.4, 0], [0, 13, 0], 0.15, "#d8a93c");
    });
    minaret(kit, [62.5, 6.5, 0], 41, 2.6, marble, marble, { gallery: 0.86, band: "#ddd6c8" });
  }, 45);
  kit.block([10, 0.4, 130], [0, 0, 118], "#4f8398", { finish: "metal" });
  for (const x of [-13, 13]) for (let z = 60; z < 180; z += 11) kit.tube([x, 0, z], [x, 7, z], 1.5, "#4f7a48", { end: 0.2, sides: 8 });
}

export function indiaGate(kit: Kit) {
  const stone = "#d9b77e";
  // The arch goes through as part of the outline.
  const outline: V2[] = [[14, 0], [14, 31], [-14, 31], [-14, 0], ...arch(9.1, 22.8, 0).toReversed()];
  kit.plate(outline, 11, [0, 0, 0], stone, { foot: 0.9 });
  for (const z of [-1, 1]) {
    for (const x of [-9.4, 9.4]) {
      kit.box([5.4, 10, 0.3], [x, 12, z * 5.6], "#c7a366");
      alcove(kit, 2.2, 4.6, [x, 0.6, z * 5.7], { facing: z > 0 ? 0 : 180, frame: "#e9cf9d", inside: "#7a5c38", light: 0.5 });
    }
    kit.box([15, 2.6, 0.3], [0, 28.4, z * 5.6], "#c7a366");
  }
  for (const [y, w, d, h] of [[21, 29.4, 12.4, 1.2], [31, 30, 13, 1.4], [32.4, 27, 10.4, 3.2], [35.6, 22, 8.6, 2.4], [38, 16, 6.6, 1.8]] as const) {
    if (y === 21) for (const z of [-1, 1]) kit.box([w, h, 0.8], [0, y + 4, z * 5.7], "#e9cf9d");
    else kit.block([w, h, d], [0, y, 0], y === 31 ? "#e9cf9d" : stone);
  }
  kit.tube([0, 39.8, 0], [0, 41, 0], 4, stone, { sides: 24, end: 3.2 });
  kit.block([44, 0.8, 30], [0, -0.3, 0], "#b9a27a");
  for (const x of [-18, 18]) kit.ball(0.5, [x, 1.4, 10], LAMP, { finish: "lights", sides: 8 });
}

export function operaHouse(kit: Kit) {
  const tile = "#f3efe4";
  kit.block([112, 9, 178], [0, 0, 0], "#b59a80", { foot: 0.8 });
  kit.block([84, 5, 150], [0, 9, 0], "#c4aa8e");
  for (let i = 0; i < 9; i++) kit.block([80, 1, 3], [0, i, -89 - 24 + i * 3], "#c4aa8e");
  /** One pair of shells, cut from a sphere: a ridge that rises and leans forward over an open mouth. */
  const shell = (z: number, length: number, height: number, half: number, way: 1 | -1) => {
    kit.place({ at: [0, 14, z], turn: [0, way > 0 ? 0 : 180, 0] }, () => {
      const steps = 12;
      const ribs = 9;
      const at = (i: number, j: number, side: number): V3 => {
        const t = i / steps; // from the foot at the back to the tip of the mouth
        const s = j / ribs; // from the ridge down to the side
        const top = height * Math.sin(t * Math.PI * 0.5) ** 0.85;
        const wide = half * Math.sin(Math.min(1, 0.12 + t) * Math.PI * 0.5);
        const down = 1 - (1 - s) ** 1.7;
        return [side * wide * Math.sin(s * Math.PI * 0.5), top * (1 - down) + 0.1, -length / 2 + length * t - (length * 0.62 * t) * s ** 1.4];
      };
      for (const side of [-1, 1]) {
        for (let i = 0; i < steps; i++) for (let j = 0; j < ribs; j++) quad(kit, [at(i, j, side), at(i + 1, j, side), at(i + 1, j + 1, side), at(i, j + 1, side)], (i + j) % 2 ? tile : "#e9e3d4");
        for (let j = 0; j < ribs; j++) kit.tube(at(steps, j, side), at(steps, j + 1, side), 0.55, "#d9d2c0", { sides: 5 });
        // Glass closes the mouth.
        for (let j = 1; j < ribs; j++) {
          const [a, b] = [at(steps, j, side), at(steps, j + 1, side)];
          quad(kit, [[0, a[1], a[2] - 3], [a[0], a[1], a[2] - 1], [b[0], b[1], b[2] - 1], [0, b[1], b[2] - 3]], j % 2 ? "#7f6a4e" : "#5a5f5e");
          if (j % 2) quad(kit, [[a[0] * 0.2, a[1] - 0.6, a[2] - 1.6], [a[0] * 0.75, a[1] - 0.6, a[2] - 0.8], [b[0] * 0.75, b[1] + 0.4, b[2] - 0.8], [b[0] * 0.2, b[1] + 0.4, b[2] - 1.6]], LAMP, true);
        }
      }
    });
  };
  for (const [x, turn, size] of [[-24, 4, 1], [24, -4, 0.84]] as const) {
    kit.place({ at: [x, 0, 6], turn: [0, turn, 0], scale: [size, size, size] }, () => {
      shell(44, 48, 32, 17, 1);
      shell(12, 56, 50, 22, 1);
      shell(-22, 46, 38, 18, 1);
      shell(-52, 38, 24, 15, -1);
    });
  }
  for (const turn of [0, 180]) kit.place({ at: [-44, 9, -62] }, () => shell(turn ? 8 : -8, 18, 11, 8, turn ? 1 : -1));
}

/** A flat piece between four points. */
function quad(kit: Kit, [a, b, c, d]: [V3, V3, V3, V3], color: string, isLit = false) {
  kit.sheet([a, b, c, a, c, d], color, { finish: isLit ? "lights" : "matte" });
}

export function colosseum(kit: Kit) {
  const stone = "#cdb08a";
  const count = 80;
  // An oval, its outer wall standing on one side only.
  const at = (i: number, scale: number): V3 => {
    const angle = (i / count) * Math.PI * 2;
    return [Math.cos(angle) * 94 * scale, 0, Math.sin(angle) * 78 * scale];
  };
  const wall = (scale: number, from: number, to: number, floors: number, height: number) => {
    for (let i = from; i < to; i++) {
      const [p, q] = [at(i, scale), at(i + 1, scale)];
      const wide = Math.hypot(q[0] - p[0], q[2] - p[2]);
      const turn = (Math.atan2(-(q[2] - p[2]), q[0] - p[0]) * 180) / Math.PI + 180;
      kit.place({ at: [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2], turn: [0, turn, 0] }, () => {
        for (let floor = 0; floor < floors; floor++) {
          const y = floor * height;
          const solid = floor === 3;
          kit.box([wide + 0.1, 1.5, 4.4], [0, y + height - 0.75, 0], "#dcc4a2");
          kit.box([wide * 0.36, height, 4], [-wide / 2, y + height / 2, 0], stone);
          if (solid) {
            kit.box([wide, height, 3], [0, y + height / 2, 0], stone);
            if (i % 2) kit.box([1.4, 2, 3.2], [0, y + height / 2, 0], "#5d4a38");
          } else {
            kit.plate([[-wide * 0.32, height * 0.52], ...arch(wide * 0.64, height * 0.86, 0, 5).slice(2, -2).toReversed(), [wide * 0.32, height * 0.52], [wide * 0.5, height * 0.52], [wide * 0.5, height], [-wide * 0.5, height], [-wide * 0.5, height * 0.52]], 3.6, [0, y, 0], stone);
            if ((i * 3 + floor) % 4) kit.box([wide * 0.5, height * 0.6, 0.3], [0, y + height * 0.35, -2.4], floor % 2 ? "#ffb65c" : LAMP, { finish: "lights" });
          }
        }
      });
    }
  };
  wall(1, 42, 84, 4, 12);
  wall(0.86, 0, count, 2, 12.4);
  // The seats, in ruins, and the arena.
  const ring = (scale: number) => Array.from({ length: count }, (_, i): V2 => [at(i, scale)[0], at(i, scale)[2]]);
  for (let step = 0; step < 7; step++) {
    const [outer, inner] = [ring(0.82 - step * 0.055), ring(0.82 - (step + 1) * 0.055)];
    const y = 21 - step * 2.8;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      if ((i * 5 + step * 3) % 11 === 0) continue;
      quad(kit, [[outer[i]![0], y, outer[i]![1]], [outer[j]![0], y, outer[j]![1]], [inner[j]![0], y, inner[j]![1]], [inner[i]![0], y, inner[i]![1]]], step % 2 ? "#b99a74" : "#a88a66");
      quad(kit, [[inner[i]![0], y, inner[i]![1]], [inner[j]![0], y, inner[j]![1]], [inner[j]![0], y - 2.8, inner[j]![1]], [inner[i]![0], y - 2.8, inner[i]![1]]], "#94775a");
    }
  }
  kit.loft([[0, ring(0.44)], [1.4, ring(0.44)]], "#d6bd92");
  for (let i = -5; i <= 5; i++) kit.block([1.2, 1.4, 40 - Math.abs(i) * 4], [i * 6, 1.2, 0], "#a88a66");
}

export function parthenon(kit: Kit) {
  const marble = "#e6d6b4";
  for (let i = 0; i < 3; i++) kit.block([33.6 - i * 1.4, 0.55, 72.2 - i * 1.4], [0, i * 0.55, 0], "#d6c5a0");
  const column = (x: number, z: number, height = 10.4) => {
    kit.tube([x, 1.65, z], [x, 1.65 + height, z], 0.95, marble, { end: 0.74, sides: 14 });
    if (height < 10) return;
    kit.tube([x, 12, z], [x, 12.5, z], 0.76, marble, { end: 1.2, sides: 14 });
    kit.block([2.4, 0.45, 2.4], [x, 12.5, z], marble);
  };
  for (let i = 0; i < 8; i++) for (const z of [-1, 1]) column(-13.9 + i * 3.97, z * 33.2);
  for (let i = 1; i < 16; i++) for (const x of [-1, 1]) column(x * 13.9, -33.2 + i * 4.15, x > 0 && i > 8 && i < 12 ? 3 + ((i * 7) % 4) : 10.4);
  for (let i = 0; i < 6; i++) for (const z of [-1, 1]) column(-9.4 + i * 3.76, z * 27.4);
  for (const z of [-1, 1]) {
    kit.block([30.4, 2.9, 2.2], [0, 12.9, z * 33.2], marble);
    for (let i = 0; i < 15; i++) kit.box([0.85, 1.3, 0.3], [-14.6 + i * 2.085, 15, z * 34.4], "#cbb88f");
    kit.block([31.4, 0.6, 2.8], [0, 15.8, z * 33.4], marble);
  }
  // The gable is whole at the front and broken in the middle at the back.
  kit.plate([[-15.6, 0], [15.6, 0], [0, 4]], 1.6, [0, 16.4, 33.4], marble);
  kit.plate([[-14.4, 0.35], [14.4, 0.35], [0, 3.4]], 0.4, [0, 16.4, 34.2], "#c4b086");
  kit.plate([[-15.6, 0], [-3.4, 0], [-3.8, 2.4], [-5.4, 2.7]], 1.6, [0, 16.4, -33.4], marble);
  kit.block([2.2, 2.9, 66], [-13.9, 12.9, 0], marble);
  for (const [z, length] of [[19, 28], [-16, 34]] as const) kit.block([2.2, 2.9, length], [13.9, 12.9, z], marble);
  for (const [x, z, w, d, h] of [[-9.6, 2, 1.2, 42, 7], [9.6, -12, 1.2, 16, 5], [0, -19, 18, 1.2, 8]] as const) kit.block([w, h, d], [x, 1.65, z], "#d6c5a0");
  for (const x of [-7, 0, 7]) kit.ball(0.5, [x, 2.2, 29.8], LAMP, { finish: "lights", sides: 8 });
}

/** Al-Shaheed: a turquoise dome cut in two, its halves moved apart. */
export function shaheed(kit: Kit) {
  kit.tube([0, 0, 0], [0, 2, 0], 58, "#c9c0ab", { sides: 64 });
  const profile = bulb(19, 40, 0.24);
  for (const side of [-1, 1]) {
    kit.place({ at: [side * 11, 2, side * 13], turn: [0, side > 0 ? 0 : 180, 0] }, () => {
      const steps = 22;
      const point = (i: number, j: number, shrink: number): V3 => {
        const angle = -Math.PI / 2 + (j / steps) * Math.PI;
        const [r, y] = profile[i]!;
        return [Math.cos(angle) * r * shrink, y * (0.02 + 0.98 * (0.9 + 0.1 * shrink)), Math.sin(angle) * r * shrink];
      };
      for (let i = 0; i + 1 < profile.length; i++) for (let j = 0; j < steps; j++) {
        quad(kit, [point(i, j, 1), point(i + 1, j, 1), point(i + 1, j + 1, 1), point(i, j + 1, 1)], (i * 3 + j) % 5 ? "#2f9db0" : "#3aafbf");
        quad(kit, [point(i, j, 0.93), point(i + 1, j, 0.93), point(i + 1, j + 1, 0.93), point(i, j + 1, 0.93)], "#d9d2c0");
      }
      for (let i = 0; i + 1 < profile.length; i++) for (const j of [0, steps]) {
        quad(kit, [point(i, j, 1), point(i + 1, j, 1), point(i + 1, j, 0.93), point(i, j, 0.93)], "#f0eadc");
      }
    });
  }
  kit.tube([0, 2, 0], [0, 6, 0], 0.5, "#c3c8ca");
  kit.turned([[0.5, 0], [1.1, 1], [0, 3.4]], [0, 5.6, 0], "#ff9a33", { finish: "lights", sides: 10 });
  kit.around(24, () => kit.ball(0.7, [54, 2.7, 0], LAMP, { finish: "lights", sides: 6 }));
}

/** Golden Gate Bridge, its middle span and part of the sides. */
export function goldenGate(kit: Kit) {
  const red = "#c0432c";
  const [span, side] = [640, 170]; // half the main span, and as much of the side spans as is drawn
  kit.block([1700, 0.3, 420], [0, 0, 0], "#3f6f80", { finish: "metal" });
  for (const x of [-span, span]) {
    kit.block([30, 12, 56], [x, 0, 0], "#b9b3a6");
    for (const z of [-13.7, 13.7]) {
      for (const [from, to, w] of [[12, 67, 15], [67, 120, 13], [120, 168, 11], [168, 206, 9.4], [206, 227, 8]] as const) kit.block([w, to - from, w * 0.72], [x, from, z], red);
      kit.ball(1.8, [x, 229, z], "#ff4a38", { finish: "lights", sides: 8 });
    }
    for (const y of [24, 46]) for (const way of [-1, 1]) kit.tube([x, y - 11, way * 10], [x, y + 11, -way * 10], 2, red, { sides: 6 });
    for (const [y, h] of [[104, 11], [154, 10], [196, 9], [217, 9]] as const) kit.block([7, h, 22], [x, y, 0], red);
  }
  const deck = 67;
  kit.block([(span + side) * 2, 7.6, 27], [0, deck - 7.6, 0], red);
  kit.block([(span + side) * 2, 0.5, 23], [0, deck, 0], "#5b6166");
  const cable = (x: number) => {
    const away = Math.abs(x);
    return away <= span ? 78 + 146 * (away / span) ** 2 : 224 - (away - span) * 0.47;
  };
  for (const z of [-13.7, 13.7]) {
    const points = Array.from({ length: 65 }, (_, i) => -span - side + ((span + side) * 2 * i) / 64);
    points.forEach((x, i) => {
      if (i < 64) kit.tube([x, cable(x), z], [points[i + 1]!, cable(points[i + 1]!), z], 1.1, red, { sides: 6 });
      kit.tube([x, deck, z], [x, cable(x), z], 0.35, red, { sides: 4 });
      if (i % 2) kit.ball(1.2, [x, deck + 9, z * 0.86], LAMP, { finish: "lights", sides: 6 });
    });
  }
}

export function redeemer(kit: Kit) {
  const stone = "#d9d6c9";
  kit.loft([[0, polygon(9, 16)], [1, polygon(9, 13)]], "#5d6e52");
  kit.loft([[0, rectangle(9, 9)], [8, rectangle(6.4, 6.4)]], "#8d8a80");
  const robe = (rx: number, rz: number): V2[] => Array.from({ length: 28 }, (_, i): V2 => {
    const angle = (i / 28) * Math.PI * 2;
    const fold = 1 + (i % 2 ? 0.05 : -0.05);
    return [Math.cos(angle) * rx * fold, Math.sin(angle) * rz * fold];
  });
  kit.loft([[8, robe(3.1, 2.7)], [14, robe(2.7, 2.3)], [21, robe(2.6, 2.1)], [27, robe(3, 2)], [30.5, robe(3.3, 1.7)], [32.2, robe(2, 1.3)], [33.2, robe(0.9, 0.9)]], stone);
  for (const side of [-1, 1]) {
    // Wide sleeves that hang from the arms.
    kit.plate([[side * 2, 32], [side * 11.6, 31.2], [side * 11.4, 28.6], [side * 7, 26.4], [side * 2.4, 23.6]].map(([x, y]): V2 => [x!, y!]), 1.7, [0, 0, 0], stone);
    kit.tube([side * 2, 31, 0], [side * 12, 30.3, 0], 1.15, stone, { end: 0.85, sides: 12 });
    kit.tube([side * 11.8, 30.3, 0], [side * 14, 30.2, 0], 0.5, stone, { end: 0.32, sides: 8 });
    kit.ball(0.5, [side * 6, 1.4, 6], LAMP, { finish: "lights", sides: 8 });
  }
  kit.ball(1.5, [0, 35.4, 0.2], stone, { squash: [0.86, 1.22, 0.96], sides: 20 });
  kit.ball(1.6, [0, 35.5, -0.35], "#c9c6b9", { squash: [1, 1.2, 0.86], sides: 18 });
  kit.tube([0, 34.3, 1], [0, 33.4, 1], 0.7, "#c9c6b9", { end: 0.2, sides: 8 });
}
