import type { Kit, V3 } from "../kit";

/* Space stations in metres. The Earth is towards -x, they fly towards +z, and the truss runs along y. */

const WHITE = "#dfe0da";
const GREY = "#a9aeb0";

/** A pressurised module with its cones, seams and handrails. */
function module(kit: Kit, from: V3, to: V3, radius: number, color = WHITE, cone = 0.55) {
  const along = to.map((v, i) => v - from[i]!) as V3;
  const length = Math.hypot(...along);
  const step = along.map((v) => v / length) as V3;
  const at = (distance: number) => from.map((v, i) => v + step[i]! * distance) as V3;
  kit.turned([[radius * 0.55, 0], [radius, cone], [radius, length - cone], [radius * 0.55, length]], from, color, { toward: step, sides: 28 });
  const seams = Math.max(2, Math.round(length / 1.8));
  for (let i = 0; i <= seams; i++) {
    const distance = cone + ((length - cone * 2) * i) / seams;
    kit.tube(at(distance - 0.05), at(distance + 0.05), radius * 1.018, GREY, { sides: 28 });
  }
  for (const end of [0, length]) kit.tube(at(end - 0.12), at(end + 0.12), radius * 0.56, "#8c9194", { sides: 20, finish: "metal" });
}

/** One wing of the station's old gold arrays: two blankets and the mast between them, going toward `side` along z. */
function goldWing(kit: Kit, y: number, side: number, x: number, rollOut: boolean) {
  const [start, length] = [2.4, 32.5];
  const middle = side * (start + length / 2);
  for (const half of [-1, 1]) {
    kit.place({ at: [x, y + half * 3.15, middle], turn: [90, 0, 0] }, () => kit.panel(length, 4.6, [0, 0, 0], { cell: 0.9, back: "#c47f3e", thick: 0.12, gold: true }));
    // The newer, smaller arrays that roll out in front of the old ones.
    if (rollOut) {
      kit.place({ at: [x - 1.1, y + half * 1.75, side * (start + 9.6)], turn: [90, 0, 0] }, () => kit.panel(18.4, 2.8, [0, 0, 0], { cell: 0.7, back: "#4a4d55", thick: 0.12 }));
    }
  }
  kit.tube([x, y, side * 1], [x, y, side * (start + length)], 0.32, "#b9b39d", { sides: 4 });
  for (const end of [start, start + length]) kit.box([0.35, 11.4, 0.4], [x, y, side * end], "#c9c6ba");
}

export function iss(kit: Kit) {
  // The Russian half, aft.
  module(kit, [0, 0, -31.5], [0, 0, -18.4], 2.05);
  module(kit, [0, 0, -18.4], [0, 0, -5.8], 2.05, "#d3d4cc");
  module(kit, [-2, 0, -20.2], [-14.6, 0, -20.2], 2.1); // Nauka
  kit.ball(1.65, [-16.2, 0, -20.2], WHITE);
  module(kit, [2, 0, -20.2], [6, 0, -20.2], 1.27); // Poisk
  module(kit, [-2, 0, -8], [-8, 0, -8], 1.17, "#cfd0c8"); // Rassvet
  for (const side of [-1, 1]) {
    kit.panel(9.6, 3.2, [0, side * 7.4, -27.2], { cell: 0.8 });
    kit.panel(9.6, 3.2, [-11, side * 7.4, -21.5], { cell: 0.8 });
  }
  // The other half, forward.
  module(kit, [0, 0, -5.4], [0, 0, 0.1], 2.28);
  module(kit, [0, 0, 0.5], [0, 0, 9], 2.15);
  module(kit, [0, 0, 9.4], [0, 0, 16.6], 2.2);
  module(kit, [0, 2.4, 13], [0, 9.3, 13], 2.24); // Columbus
  module(kit, [0, -2.4, 13], [0, -13.6, 13], 2.2, "#e6e5dd"); // Kibo
  module(kit, [2.2, -10.6, 13], [6.4, -10.6, 13], 2.2, "#e6e5dd");
  kit.box([3.8, 5.6, 5], [-0.2, -17, 13], "#cfd3d2");
  kit.box([1.6, 1.8, 1], [1.6, -16.2, 14.6], "#b98f3f", { finish: "foil" });
  kit.box([1.6, 1.4, 1], [1.4, -18.2, 11.4], "#e4e4de");
  module(kit, [0, 2.4, -2.6], [0, 8, -2.6], 1.9); // Quest
  module(kit, [0, -2.4, -2.6], [0, -9.1, -2.6], 2.24); // Tranquility
  kit.turned([[1.45, 0], [1.45, 0.5], [0.5, 1.4]], [-2.1, -5.6, -2.6], "#3c4448", { toward: [-1, 0, 0], sides: 6, finish: "metal" }); // Cupola
  module(kit, [0, -9.4, -2.6], [0, -13.2, -2.6], 1.5, "#e9e7df"); // BEAM
  module(kit, [-2.4, -5.6, 0.2], [-2.4, -5.6, 6.6], 2.1); // Leonardo
  kit.tube([0, 0, 16.6], [0, 0, 18.4], 1.1, "#4a4e52", { end: 0.8, sides: 20 });

  // Visitors: a capsule in front and two behind and below.
  kit.turned([[1.9, 0], [1.9, 3.4], [2, 3.5], [0.9, 7.2], [0.7, 7.4]].map(([r, h]) => [r!, h!]), [0, 0, 26], "#f0efe9", { toward: [0, 0, -1] });
  kit.turned([[1.36, 0], [1.36, 2.6], [1.1, 2.7], [1.1, 4.8], [0.9, 5], [1.1, 6], [0.4, 7.1]], [-15.2, 0, -8], "#76806f", { toward: [1, 0, 0] });
  kit.panel(3.9, 1.3, [-14, 3.4, -8]);
  kit.panel(3.9, 1.3, [-14, -3.4, -8]);

  // The truss, over the laboratory.
  const x = 4.6;
  kit.box([3.2, 13.4, 3.6], [x, 0, 4.8], "#b7b9b4");
  const half = 47;
  for (const [dx, dz] of [[-1.5, -1.6], [-1.5, 1.6], [1.5, -1.6], [1.5, 1.6]] as const) {
    kit.tube([x + dx, -half, 4.8 + dz], [x + dx, half, 4.8 + dz], 0.17, "#c6c8c2", { sides: 6 });
  }
  for (let y = -half; y < half; y += 3.6) {
    for (const dz of [-1.6, 1.6]) {
      kit.tube([x - 1.5, y, 4.8 + dz], [x + 1.5, y + 3.6, 4.8 + dz], 0.1, "#aeb1ac", { sides: 5 });
      kit.tube([x - 1.5, y, 4.8 + dz], [x + 1.5, y, 4.8 + dz], 0.1, "#aeb1ac", { sides: 5 });
    }
    for (const dx of [-1.5, 1.5]) kit.tube([x + dx, y, 3.2], [x + dx, y + 3.6, 6.4], 0.1, "#aeb1ac", { sides: 5 });
  }
  for (const y of [-26, -19.5, -11, 11, 19.5, 26]) kit.box([2.5, 4.4, 2.8], [x, y, 4.8], "#d2d1c8", { finish: "foil" });
  for (const side of [-1, 1]) {
    kit.tube([x, side * 27.8, 4.8], [x, side * 29, 4.8], 1.75, "#9da2a3", { sides: 28, finish: "metal" });
    kit.place({ at: [0, 0, 4.8] }, () => {
      goldWing(kit, side * 34, 1, x, true);
      goldWing(kit, side * 34, -1, x, side > 0);
      goldWing(kit, side * 47.5, 1, x, true);
      goldWing(kit, side * 47.5, -1, x, side < 0);
    });
    // White radiators, folded like a screen, behind the truss.
    for (const row of [-1, 0, 1]) {
      kit.place({ at: [x + 1, side * 14.5 + row * 3.7, 2.6], turn: [-90, 0, 0] }, () => {
        kit.place({ turn: [0, 0, 26] }, () => {
          for (let i = 0; i < 8; i++) kit.box([0.12, 2.75, 3.4], [i % 2 ? 0.15 : -0.15, -2.5 - i * 2.85, 0], "#f1f1ec", { finish: "metal" });
        });
      });
    }
    for (const y of [38.5, 43]) kit.box([0.12, 3.1, 12.5], [x + 1.9, side * y, -3.4], "#eceae2", { finish: "metal" });
  }
  // The robot arm.
  kit.tube([3.4, 2, 7.2], [10, 4.4, 9.5], 0.19, "#ecebe4");
  kit.tube([10, 4.4, 9.5], [9.4, 9.6, 14], 0.19, "#ecebe4");
  kit.ball(0.4, [10, 4.4, 9.5], "#c9ccc6");
}

/** China's station: a core with a laboratory on each side, whose long wings turn with the Sun. */
export function tiangong(kit: Kit) {
  module(kit, [0, 0, -10], [0, 0, 0.4], 2.1, "#e8e7e1", 0.8);
  module(kit, [0, 0, 0.4], [0, 0, 5], 1.4, "#e8e7e1", 0.4);
  kit.ball(1.5, [0, 0, 6], "#e2e1da");
  for (const side of [-1, 1]) {
    module(kit, [0, side * 1.5, 6], [0, side * 13, 6], 2.1, "#e8e7e1", 0.8);
    module(kit, [0, side * 13, 6], [0, side * 17.6, 6], 1.4, "#dcdcd4", 0.4);
    kit.tube([0, side * 17.6, 6], [0, side * 21, 6], 0.55, "#b8bcbb", { sides: 8 });
    // The laboratories' wings reach out fore and aft.
    for (const way of [-1, 1]) {
      kit.tube([0, side * 20.4, 6], [0, side * 20.4, 6 + way * 29], 0.12, "#b9b39d", { sides: 5 });
      for (const half of [-1, 1]) {
        kit.place({ at: [0, side * 20.4 + half * 1.25, 6 + way * 15.6], turn: [90, 0, 0] }, () => kit.panel(25.4, 2, [0, 0, 0], { cell: 0.7, color: "#f6cdb8", back: "#b06d3a", thick: 0.12, gold: true }));
      }
    }
    kit.panel(12, 3.2, [0, side * 9.4, -3.4], { cell: 0.7, color: "#f6cdb8", back: "#b06d3a", thick: 0.12, gold: true });
    kit.tube([0, side * 1.4, -3.4], [0, side * 3.5, -3.4], 0.2, "#b8bcbb");
    kit.dish([1.9, side * 1.4, -7.6], [1, side * 0.5, 0], 0.7, "#ece8dc", { feed: 0.7 });
  }
  // A cargo ship behind, and crewed ships in front and below.
  kit.turned([[1.4, 0], [1.4, 2.4], [1.68, 3], [1.68, 9], [0.8, 9.9]], [0, 0, -20.6], "#d9d8d0", { toward: [0, 0, 1] });
  for (const side of [-1, 1]) kit.panel(6, 1.7, [0, side * 5, -19.2]);
  shenzhou(kit, [0, 0, 7.4], [0, 0, 1], [0, 1, 0]);
  shenzhou(kit, [-1.4, 0, 6], [-1, 0, 0], [0, 1, 0]);
  kit.tube([1.6, 0.6, 3.4], [5, 2, 4.6], 0.16, "#ecebe4");
  kit.tube([5, 2, 4.6], [4.4, 6, 6], 0.16, "#ecebe4");
}

function shenzhou(kit: Kit, dock: V3, away: V3, wing: V3) {
  kit.turned([[0.5, 0], [1.12, 0.5], [1.12, 2.5], [0.7, 2.8], [1.26, 5.2], [1.4, 5.4], [1.4, 8], [1, 8.4]], dock, "#8b948c", { toward: away });
  for (const side of [-1, 1]) {
    const at = dock.map((v, i) => v + away[i]! * 6.6 + wing[i]! * side * 5) as V3;
    kit.panel(7, 1.9, at);
  }
}
