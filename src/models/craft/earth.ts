import type { Kit } from "../kit";

/* Satellites that watch the Earth from low orbits, in metres. The Earth is towards -x and they fly towards +z. */

/** Landsat 8 and 9: one long wing and two instruments. */
export function landsat(kit: Kit) {
  kit.box([2.2, 2, 3.2], [0, 0, 0], "#d6d2c4", { finish: "foil" });
  kit.box([1.7, 1.5, 1.5], [-0.7, 0.1, 2.3], "#c79d4a", { finish: "foil" });
  kit.tube([-1.4, 0.1, 2.4], [-2.1, 0.1, 2.4], 0.5, "#26292d", { end: 0.56, sides: 24, open: true });
  kit.box([1.3, 1.1, 0.9], [-0.9, 0.2, -1.95], "#e6e3da", { finish: "foil" });
  kit.tube([-1.1, 0.2, 0.2], [-1.6, 0.2, 0.2], 0.2, "#d9d5c6", { end: 0.3 });
  kit.tube([0, 1, -0.6], [0, 1.9, -0.6], 0.1, "#c3c8ca");
  for (let i = 0; i < 4; i++) kit.panel(2, 2.7, [0, 2.95 + i * 2.06, -0.6]);
  for (const z of [-1, 0, 1]) kit.box([1.7, 0.06, 0.85], [0, -1.03, z], "#e8ebec", { finish: "metal" });
}

/** Sentinel-1: a radar antenna 12.3 m long. */
export function sentinel1(kit: Kit) {
  kit.box([2.6, 1.3, 1.9], [0.9, 0, 0], "#d59b34", { finish: "foil" });
  // The antenna lies along the flight and looks down to one side.
  kit.place({ at: [-0.75, 0, 0], turn: [0, 0, 28] }, () => {
    kit.box([0.16, 0.94, 12.3], [0, 0, 0], "#e4e2da", { finish: "metal" });
    for (let i = -6; i <= 6; i++) kit.box([0.19, 0.95, 0.04], [0, 0, i * 0.92], "#7f888c");
    for (const side of [-1, 1]) for (const z of [2, 4.4]) kit.tube([0.6, 0, side * 0.9], [0.08, 0, side * z], 0.03, "#33363b", { sides: 5 });
  });
  for (const side of [-1, 1]) {
    kit.tube([1.2, side * 0.65, 0], [1.2, side * 1.2, 0], 0.07, "#c3c8ca");
    for (let i = 0; i < 5; i++) kit.panel(1.6, 2.3, [1.2, side * (2.05 + i * 1.66), 0]);
  }
}

/** Sentinel-2: a gold box with one wing and a camera of 13 colours. */
export function sentinel2(kit: Kit) {
  kit.box([2.2, 1.7, 3.1], [0, 0, 0], "#d9a13b", { finish: "foil" });
  kit.box([0.7, 1.2, 1.4], [-1.35, 0, 0.5], "#2a2c31", { finish: "foil" });
  kit.box([0.1, 0.8, 0.9], [-1.72, 0, 0.5], "#0f1216");
  kit.box([1.7, 0.05, 2.4], [0, -0.88, 0], "#e8ebec", { finish: "metal" });
  kit.tube([-1.1, 0.4, -1], [-1.7, 0.4, -1], 0.07, "#d9d5c6", { end: 0.17 });
  kit.tube([0.3, 0.85, -0.8], [0.3, 1.8, -0.8], 0.08, "#c3c8ca");
  for (let i = 0; i < 3; i++) kit.panel(1.75, 2.1, [0.3, 2.75 + i * 1.82, -0.8]);
}

/** Terra: a long truss-like body full of instruments. */
export function terra(kit: Kit) {
  kit.tube([0, 0, -3.3], [0, 0, 3.3], 1.35, "#d6d2c4", { sides: 6, finish: "foil" });
  for (const [z, size, color] of [[-2.4, 1, "#c79d4a"], [-1, 1.2, "#e6e3da"], [0.6, 1.1, "#2f3137"], [2.2, 1.25, "#c79d4a"]] as const) {
    kit.box([0.9, size, 1.1], [-1.5, 0, z], color, { finish: "foil" });
    kit.tube([-1.95, 0, z], [-2.2, 0, z], 0.28, "#17191c", { sides: 20 });
  }
  for (const z of [-2.2, -0.4, 1.4]) kit.box([1, 0.07, 1.4], [0.2, -1.2, z], "#e8ebec", { finish: "metal" });
  kit.tube([1.1, 0, -1.6], [3.2, 0, -1.6], 0.06, "#9aa3a7");
  kit.dish([3.2, 0, -1.6], [1, 0, 0], 0.65, "#ece8dc", { feed: 0.7 });
  kit.tube([0, 1.2, 2.4], [0, 2.6, 2.4], 0.1, "#c3c8ca");
  for (let i = 0; i < 4; i++) kit.panel(1.75, 4.6, [0, 3.55 + i * 1.8, 2.4]);
}

/** An Earth observation satellite in general: a body, one camera and two short wings. */
export function observer(kit: Kit) {
  kit.tube([1.4, 0, 0], [-0.8, 0, 0], 0.95, "#c9973b", { sides: 6, finish: "foil" });
  kit.tube([-0.8, 0, 0], [-2.4, 0, 0], 0.62, "#2a2c31", { sides: 28 });
  kit.tube([-2.4, 0, 0], [-2.8, 0, 0], 0.62, "#d6d9da", { end: 0.7, sides: 28, open: true, finish: "metal" });
  kit.tube([-2.36, 0, 0], [-2.42, 0, 0], 0.6, "#0b0d10", { sides: 28 });
  for (const side of [-1, 1]) {
    kit.tube([0.6, side * 0.9, 0], [0.6, side * 1.3, 0], 0.06, "#c3c8ca");
    for (let i = 0; i < 2; i++) kit.panel(1.5, 1.7, [0.6, side * (2.1 + i * 1.56), 0]);
  }
  kit.dish([-0.9, 0, 0.95], [-1, 0, 0.3], 0.3, "#ece8dc", { feed: 0.7 });
}
