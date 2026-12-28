import { polygon, type Kit } from "../kit";

/** Solar Dynamics Observatory: its telescopes look at the Sun, away from the Earth. */
export function sdo(kit: Kit) {
  kit.box([2.4, 2.2, 2.2], [-0.6, 0, 0], "#d6d2c4", { finish: "foil" });
  for (const [y, z] of [[0.62, 0.55], [0.62, -0.55], [-0.62, 0.55], [-0.62, -0.55]] as const) {
    kit.tube([0.6, y, z], [2.6, y, z], 0.3, "#c79d4a", { sides: 20, finish: "foil" });
    kit.tube([2.6, y, z], [2.63, y, z], 0.24, "#17191c", { sides: 20 });
  }
  kit.box([1.3, 0.7, 1.5], [1.2, 0, 0], "#e8ebec", { finish: "metal" });
  for (const side of [-1, 1]) {
    kit.panel(2.2, 1.5, [0, side * 2.4, 0], { cell: 0.3 });
    kit.panel(0.9, 2.6, [0, side * 3.1, 0], { cell: 0.3 });
    kit.tube([-0.9, 0, side * 1.1], [-2.2, 0, side * 2.6], 0.05, "#9aa3a7");
    kit.dish([-2.2, 0, side * 2.6], [-1, 0, side * 0.3], 0.42, "#ece8dc", { feed: 0.7 });
  }
}

/** One of the four MMS satellites: a turning eight-sided drum with very long booms, drawn short here. */
export function mms(kit: Kit) {
  kit.loft([[-0.6, polygon(8, 1.7, 0.5)], [0.6, polygon(8, 1.7, 0.5)]], "#2f3137");
  for (let i = 0; i < 8; i++) {
    kit.place({ turn: [0, i * 45, 0] }, () => {
      kit.panel(0.62, 1.2, [-1.6, 0.18, 0], { cell: 0.16, thick: 0.03 });
      kit.box([0.1, 0.34, 1.1], [-1.55, -0.38, 0], "#c79d4a", { finish: "foil" });
    });
  }
  for (const y of [-0.62, 0.62]) kit.loft([[y - 0.02, polygon(8, 1.76, 0.5)], [y + 0.02, polygon(8, 1.76, 0.5)]], "#d6d9da", { finish: "metal" });
  for (const side of [-1, 1]) {
    kit.tube([0, side * 0.6, 0], [0, side * 4.6, 0], 0.035, "#d6d9da", { sides: 6 });
    kit.tube([side * 1.6, 0, 0], [side * 6.2, 0, 0], 0.03, "#d6d9da", { sides: 6 });
    kit.box([0.25, 0.2, 0.2], [side * 6.2, 0, 0], "#c3c8ca");
  }
  kit.around(4, () => kit.tube([1.5, 0, 0], [5, 0, 0], 0.012, "#caa04a", { sides: 4 }), 45);
}

/** Voyager: a wide dish, a radioactive power source on one arm and the cameras on the other. */
export function voyager(kit: Kit) {
  kit.dish([-0.5, 0, 0], [-1, 0, 0], 1.83, "#f1f0ea", { feed: 0.7, depth: 0.28 });
  kit.place({ turn: [0, 0, 90] }, () => kit.loft([[-0.55, polygon(10, 0.9)], [-0.05, polygon(10, 0.9)]], "#33363b"));
  kit.tube([0.02, 0.35, 0.93], [0.02, 0.36, 0.95], 0.16, "#e8b93a", { sides: 24, finish: "metal" }); // the golden record
  for (let i = 0; i < 3; i++) kit.tube([0.5, -1.5 - i * 0.6, 0], [0.5, -2 - i * 0.6, 0], 0.2, "#4b4e53", { sides: 16 });
  kit.tube([0.4, -0.8, 0], [0.5, -3.4, 0], 0.04, "#9aa3a7", { sides: 6 });
  kit.tube([0.4, 0.8, 0], [0.5, 2.5, 0], 0.05, "#9aa3a7", { sides: 6 });
  kit.box([0.5, 0.35, 0.6], [0.5, 1.7, 0.2], "#c79d4a", { finish: "foil" });
  kit.box([0.6, 0.4, 0.5], [0.5, 2.6, 0], "#d6d2c4", { finish: "foil" });
  for (const z of [-0.18, 0.18]) kit.tube([0.4, 2.7, z], [-0.3, 2.8, z], 0.12, "#e4e2da", { sides: 16 });
  kit.tube([0.4, 0, -0.9], [1.4, 0.4, -9], 0.03, "#d6d9da", { sides: 5 });
  for (const y of [-1, 1]) kit.tube([0.5, y * 0.4, 0.8], [2, y * 4.4, 4], 0.014, "#d6d9da", { sides: 4 });
}

/** A research satellite in general: six sides, cells on the body and an instrument boom. */
export function explorer(kit: Kit) {
  kit.loft([[-0.9, polygon(6, 0.95)], [0.9, polygon(6, 0.95)]], "#c79d4a", { finish: "foil" });
  for (let i = 0; i < 6; i++) kit.place({ turn: [0, 30 + i * 60, 0] }, () => kit.panel(1.4, 0.82, [-0.85, 0, 0], { cell: 0.16, thick: 0.03 }));
  kit.tube([0, 0.9, 0], [0, 1.5, 0], 0.42, "#2a2c31", { end: 0.5, sides: 24, open: true });
  kit.tube([0, -0.9, 0], [0, -3.2, 0], 0.03, "#d6d9da", { sides: 6 });
  kit.box([0.25, 0.25, 0.25], [0, -3.3, 0], "#d6d9da");
  kit.around(4, () => {
    kit.tube([0.8, 0.8, 0], [1.1, 0.8, 0], 0.04, "#c3c8ca", { sides: 6 });
    kit.place({ at: [1.9, 0.8, 0], turn: [0, 0, -90] }, () => kit.panel(1.5, 0.8, [0, 0, 0], { cell: 0.16, thick: 0.03 }));
  }, 45);
}
