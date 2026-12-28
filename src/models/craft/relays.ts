import { polygon, type Kit } from "../kit";

/* Special geostationary satellites, in metres. */

/** NASA's data relays (TDRS): two large antennas that follow other satellites. */
export function tdrs(kit: Kit) {
  kit.tube([1.2, 0, 0], [-1, 0, 0], 1.25, "#c98f36", { sides: 6, finish: "foil" });
  kit.tube([-1, 0, 0], [-1.12, 0, 0], 1.32, "#d6d9da", { sides: 6, finish: "metal" });
  for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) {
    if (Math.abs(y) + Math.abs(z) < 4) kit.tube([-1.12, y * 0.36, z * 0.36], [-1.75, y * 0.36, z * 0.36], 0.075, "#e4e2da", { end: 0.05, sides: 8 });
  }
  for (const side of [-1, 1]) {
    kit.tube([0, 0, side * 1.1], [-0.4, 0, side * 3.9], 0.1, "#8d969a", { finish: "metal" });
    kit.dish([-0.5, 0, side * 4.1], [-1, 0, side * 0.12], 2.45, "#d9b45a", { finish: "mesh", feed: 0.72, depth: 0.24 });
    kit.ring(2.45, 0.035, [-1.08, 0, side * 4.17], "#d6d9da", { toward: [-1, 0, side * 0.12] });
    kit.tube([0, side * 1.1, 0], [0, side * 3.4, 0], 0.09, "#c3c8ca");
    for (let i = 0; i < 2; i++) kit.panel(1.9, 3.8, [0, side * (4.4 + i * 1.97), 0]);
  }
  kit.dish([-0.7, 1.9, 0.5], [-1, 0, 0], 0.95, "#ece8dc", { feed: 0.7 });
  kit.tube([0, 1.1, 0.3], [-0.65, 1.85, 0.5], 0.06, "#9aa3a7");
}

/** SBIRS: watches for the heat of rockets, with a telescope under a sunshade. */
export function sbirs(kit: Kit) {
  kit.box([3.4, 2, 2], [0.8, 0, 0], "#d6d2c4", { finish: "foil" });
  kit.box([1.4, 1.7, 1.9], [-1.6, 0, 0], "#2a2c31", { finish: "foil" });
  kit.tube([-2.3, 0, 0.5], [-3.4, 0, 0.9], 0.42, "#caa04a", { end: 0.55, sides: 24, open: true });
  kit.tube([-2.3, 0, -0.5], [-3.4, 0, -0.9], 0.42, "#d6d9da", { end: 0.55, sides: 24, open: true });
  for (const side of [-1, 1]) {
    kit.box([0.06, 1.9, 1.5], [-0.8, 0, side * 1.9], "#e8ebec", { finish: "metal" });
    kit.tube([0.9, side, 0], [0.9, side * 2, 0], 0.1, "#c3c8ca");
    for (let i = 0; i < 3; i++) kit.panel(1.7, 2.3, [0.9, side * (2.9 + i * 1.77), 0]);
    kit.dish([-0.3, side * 1.4, 1.3], [-1, 0, 0], 0.38, "#ece8dc", { feed: 0.7 });
  }
}

/** AEHF and Milstar: a wide wing-like body carrying many antennas. */
export function aehf(kit: Kit) {
  kit.box([3.2, 2, 2], [0.6, 0, 0], "#d6d2c4", { finish: "foil" });
  kit.box([0.5, 1.7, 9.6], [-1, 0, 0], "#c79d4a", { finish: "foil" });
  for (const [z, radius] of [[-4.2, 0.62], [-2.6, 0.75], [-0.9, 0.5], [0.7, 0.66], [2.4, 0.75], [4.1, 0.62]] as const) {
    kit.tube([-1.2, 0, z], [-1.6, 0, z], 0.12, "#9aa3a7");
    kit.dish([-1.6, 0, z], [-1, 0, 0], radius, "#ece8dc", { feed: 0.65 });
  }
  for (const z of [-3.4, -1.7, 1.6, 3.3]) kit.tube([-1.25, 0.6, z], [-1.75, 0.6, z], 0.1, "#33363b", { end: 0.2 });
  for (const side of [-1, 1]) {
    kit.tube([0.6, side, 0], [0.6, side * 3, 0], 0.1, "#c3c8ca");
    for (let i = 0; i < 5; i++) kit.panel(1.9, 2.6, [0.6, side * (4 + i * 1.97), 0]);
  }
}

/** MEV: takes hold of an old satellite and steers it for years. */
export function mev(kit: Kit) {
  kit.loft([[-1.3, polygon(8, 1.05, 0.5)], [1.3, polygon(8, 1.05, 0.5)]], "#d9a94f", { finish: "foil" });
  kit.tube([1, 0, 0], [2.6, 0, 0], 0.06, "#c3c8ca", { sides: 8 });
  kit.tube([0.95, 0, 0], [1.2, 0, 0], 0.55, "#33363b", { sides: 24, end: 0.42 });
  for (const angle of [0, 120, 240]) {
    kit.place({ turn: [angle, 0, 0] }, () => {
      kit.tube([1, 0.7, 0], [1.7, 0.8, 0], 0.05, "#d6d9da", { sides: 6 });
      kit.box([0.08, 0.2, 0.2], [1.72, 0.8, 0], "#8f979b");
    });
  }
  for (const side of [-1, 1]) {
    kit.tube([0, side * 1.3, 0], [0, side * 2.1, 0], 0.07, "#c3c8ca");
    for (let i = 0; i < 3; i++) kit.panel(1.5, 1.9, [0, side * (2.9 + i * 1.56), 0]);
    kit.tube([-0.6, side * 0.9, 1], [0.6, side * 1.3, 2.1], 0.05, "#9aa3a7", { sides: 6 });
    kit.tube([0.5, side * 1.3, 2.1], [0.8, side * 1.3, 2.25], 0.14, "#53565a", { end: 0.2, open: true });
  }
}
