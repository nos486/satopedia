import type { Kit } from "../kit";

/* The members of large fleets, and the smallest satellites of all. */

/** Starlink V2 Mini: a flat plate and two long wings. */
export function starlink(kit: Kit) {
  kit.box([0.22, 2.7, 4.1], [0, 0, 0], "#c9cdcf", { finish: "metal" });
  kit.box([0.1, 2.5, 3.9], [-0.13, 0, 0], "#3a3d43");
  for (const z of [-1.35, -0.45, 0.45, 1.35]) kit.box([0.05, 1.1, 0.8], [-0.2, 0.55, z], "#e9e8e2", { finish: "metal" });
  for (const z of [-1.2, 1.2]) kit.dish([-0.2, -0.75, z], [-1, 0, 0], 0.3, "#e4e2da", { feed: 0.6 });
  for (const side of [-1, 1]) {
    kit.tube([0.1, side * 1.3, 0], [0.1, side * 1.9, 0], 0.08, "#8f979b");
    for (let i = 0; i < 8; i++) kit.panel(1.5, 4, [0.1, side * (2.7 + i * 1.53), 0], { cell: 0.32, thick: 0.03 });
  }
}

/** OneWeb: a small box with two panels and two gold antennas. */
export function oneweb(kit: Kit) {
  kit.box([1, 0.9, 1], [0.1, 0, 0], "#c3c8ca", { finish: "foil" });
  kit.box([0.08, 1, 1.25], [-0.45, 0, 0], "#d7d9d6", { finish: "metal" });
  for (let i = -3; i <= 3; i++) kit.box([0.07, 0.9, 0.09], [-0.51, 0, i * 0.17], "#6d757a");
  for (const side of [-1, 1]) {
    kit.dish([-0.3, 0, side * 0.95], [-1, 0, 0], 0.3, "#d9b45a", { feed: 0.7 });
    kit.tube([0, 0, side * 0.5], [-0.28, 0, side * 0.92], 0.03, "#9aa3a7", { sides: 5 });
    kit.tube([0.2, side * 0.45, 0], [0.2, side * 0.95, 0], 0.035, "#c3c8ca", { sides: 6 });
    kit.panel(1.5, 0.95, [0.2, side * 1.72, 0], { cell: 0.2 });
  }
}

/** Iridium NEXT: a deep body behind one flat antenna. */
export function iridium(kit: Kit) {
  kit.box([1.3, 1.5, 2.4], [0, 0, 0], "#c98f36", { finish: "foil" });
  kit.box([0.12, 1.6, 2.6], [-0.75, 0, 0], "#e4e2da", { finish: "metal" });
  for (let i = -4; i <= 4; i++) kit.box([0.15, 1.5, 0.02], [-0.75, 0, i * 0.28], "#8f979b");
  for (const z of [-1, -0.35, 0.35, 1]) {
    kit.tube([-0.8, 0.95, z], [-1.05, 0.95, z], 0.13, "#d6d9da", { sides: 16 });
  }
  for (const side of [-1, 1]) {
    kit.tube([0.2, side * 0.75, 0], [0.2, side * 1.6, 0], 0.05, "#c3c8ca");
    for (let i = 0; i < 2; i++) kit.panel(1.7, 1.55, [0.2, side * (2.5 + i * 1.76), 0], { cell: 0.25 });
  }
}

/** A CubeSat of three units, thirty centimetres long. */
export function cubesat(kit: Kit) {
  kit.box([0.34, 0.1, 0.1], [0, 0, 0], "#22252a");
  for (const y of [-1, 1]) for (const z of [-1, 1]) kit.box([0.345, 0.009, 0.009], [0, y * 0.05, z * 0.05], "#c3c8ca", { finish: "metal" });
  for (const x of [-0.057, 0.057]) for (const side of [-1, 1]) kit.box([0.007, 0.104, 0.104], [x * side, 0, 0], "#c3c8ca", { finish: "metal" });
  kit.tube([-0.17, 0, 0], [-0.185, 0, 0], 0.036, "#17191c", { sides: 24 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) kit.panel(0.098, 0.3, [0.17, side * (0.103 + i * 0.102), 0], { cell: 0.05, thick: 0.004 });
    kit.box([0.004, 0.012, 0.3], [0.175, side * 0.05, 0], "#d6d9da");
    kit.tube([-0.16, side * 0.05, 0.05], [-0.2, side * 0.3, 0.1], 0.0015, "#d9b45a", { sides: 4 });
  }
}
