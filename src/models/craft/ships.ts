import type { Kit } from "../kit";

/** Sputnik 1: 58 cm across, with four whip antennas. */
export function sputnik(kit: Kit) {
  kit.ball(0.29, [0, 0, 0], "#d3d8da", { sides: 48, finish: "metal" });
  kit.ring(0.291, 0.006, [0, 0, 0], "#8f979b", { toward: [0, 0, 1] });
  kit.around(12, () => kit.ball(0.008, [0, 0, 0.3], "#8f979b", { sides: 6 }));
  for (const y of [-1, 1]) for (const x of [-1, 1]) {
    kit.tube([x * 0.11, y * 0.13, 0.225], [x * 0.17, y * 0.2, 0.12], 0.026, "#b8bfc2", { finish: "metal" });
    kit.tube([x * 0.15, y * 0.17, 0.2], [x * 0.75, y * 0.95, -2.2], 0.009, "#c9ced0", { sides: 8, finish: "metal" });
  }
}

/** Soyuz: a round cabin, the bell that comes home, and the engine section with its wings. */
export function soyuz(kit: Kit) {
  const skin = "#6f7a68";
  kit.ball(1.1, [0, 0, 2.6], skin, { squash: [1, 1, 1.12], finish: "foil" });
  kit.tube([0, 0, 3.7], [0, 0, 4.3], 0.62, "#9aa2a6", { end: 0.4, sides: 24, finish: "metal" });
  kit.tube([0, 0, 4.3], [0, 0, 4.8], 0.12, "#c3c8ca");
  kit.turned([[1.08, 0], [1.02, 0.6], [0.72, 1.7], [0.6, 1.9]], [0, 0, -0.35], "#575f56", { toward: [0, 0, 1], finish: "foil" });
  kit.turned([[1.36, 0], [1.12, 0.6], [1.12, 1.9], [1.08, 2.4]], [0, 0, -2.75], skin, { toward: [0, 0, 1], finish: "foil" });
  kit.tube([0, 0, -2.3], [0, 0, -1.5], 1.17, "#e8ebec", { sides: 36, finish: "metal" });
  kit.tube([0, 0, -2.75], [0, 0, -3.1], 0.25, "#53565a", { end: 0.42, open: true, finish: "metal" });
  for (const side of [-1, 1]) {
    kit.tube([0, side * 1.1, -2], [0, side * 1.6, -2], 0.05, "#c3c8ca");
    for (let i = 0; i < 4; i++) kit.panel(0.9, 1.25, [0, side * (2.05 + i * 0.94), -2], { cell: 0.2 });
    kit.tube([-0.8, side * 0.7, 2.5], [-1.9, side * 0.9, 3], 0.03, "#d6d9da", { sides: 5 });
  }
  kit.dish([-1.9, 0.9, 3], [0, 0, 1], 0.28);
  kit.dish([-1.9, -0.9, 3], [0, 0, 1], 0.28);
}

/** Crew Dragon: a white capsule on its trunk. */
export function dragon(kit: Kit) {
  kit.turned([[2, 0], [1.98, 0.35], [1.22, 3.4], [1.05, 3.75], [0.7, 4]], [0, 0, 0], "#f1f0ea", { toward: [0, 0, 1], sides: 48 });
  kit.turned([[1.86, -3.7], [1.9, 0]], [0, 0, 0], "#e9e8e2", { toward: [0, 0, 1], sides: 48 });
  kit.tube([0, 0, -0.06], [0, 0, 0.04], 1.96, "#33363b", { sides: 48 });
  // Half of the trunk is covered in solar cells.
  for (let i = 0; i < 9; i++) {
    kit.place({ turn: [0, 0, -72 + i * 18] }, () => kit.panel(0.56, 3.3, [-1.9, 0, -1.85], { cell: 0.22, thick: 0.02 }));
  }
  for (const angle of [45, 135, 225, 315]) {
    kit.place({ turn: [0, 0, angle] }, () => {
      // The pods of the escape engines, leaning with the wall.
      for (const y of [-0.26, 0.26]) {
        kit.tube([1.86, y, 0.3], [1.5, y, 2], 0.3, "#e9e8e2", { end: 0.1, sides: 18 });
        kit.tube([1.98, y, 0.24], [1.95, y, 0.4], 0.22, "#26282c", { sides: 18 });
      }
      kit.box([0.9, 0.08, 1.3], [2.2, 0, -3], "#dcdbd4");
    });
  }
  for (const angle of [-28, 0, 28]) {
    kit.place({ turn: [0, 0, angle] }, () => kit.tube([-1.5, 0, 1.93], [-1.62, 0, 1.96], 0.25, "#17191c", { sides: 24 }));
  }
  kit.tube([0, 0, 4], [0, 0, 4.35], 0.7, "#5a5f63", { end: 0.62, sides: 28, finish: "metal" });
  kit.place({ at: [0, 1.15, 3.9], turn: [-105, 0, 0] }, () => kit.turned([[1.05, 0], [0.85, 0.35], [0.4, 0.62], [0, 0.7]], [0, 1.05, 0], "#f1f0ea"));
}

/** The upper stage of a rocket, left in orbit after its work: tank, joints and engine bell. */
export function rocketStage(kit: Kit) {
  kit.turned([[0, 0], [1.2, 0.15], [1.83, 0.7], [1.83, 9.2], [1.5, 9.7], [0.4, 9.9], [0, 9.9]], [0, -5, 0], "#e2e1da", { sides: 44, finish: "metal" });
  for (const y of [-4.1, -1.4, 1.4, 3.9]) kit.ring(1.84, 0.045, [0, y, 0], "#7f888c");
  kit.tube([0, -4.2, 0], [0, -3.2, 0], 1.845, "#33363b", { sides: 44 });
  kit.tube([0, -4.9, 0], [0, -5.5, 0], 0.35, "#6d757a", { finish: "metal" });
  kit.turned([[0.3, 0], [0.55, 0.5], [0.95, 1.4], [1.25, 2.6]], [0, -5.4, 0], "#4b4a4c", { toward: [0, -1, 0], sides: 36, finish: "metal" });
  kit.around(4, () => {
    kit.box([0.18, 7, 0.3], [1.88, 0, 0], "#bfc3c3");
    kit.ball(0.34, [1, -5.05, 0], "#caa04a", { finish: "foil", sides: 14 });
  }, 20);
  kit.tube([0, 4.7, 0], [0, 5.6, 0], 1.3, "#53565a", { end: 0.9, sides: 32, open: true });
}
