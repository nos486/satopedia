import { polygon, type Kit, type V2 } from "../kit";

/** Hubble: a silver tube of 13.2 m with its lid open, looking away from the Earth. */
export function hubble(kit: Kit) {
  const silver = "#d2d6d8";
  kit.turned([[0, -6.6], [2.13, -6.6], [2.13, -2.8], [1.55, -2.6], [1.55, 6.2], [1.46, 6.2], [1.46, 0]], [0, 0, 0], silver, { toward: [1, 0, 0], sides: 40, finish: "foil" });
  for (const x of [-6.5, -5.2, -4, -2.9]) kit.ring(2.14, 0.045, [x, 0, 0], "#8f979b", { toward: [1, 0, 0] });
  for (const x of [-1.4, 0.2, 1.8, 3.4, 5, 6.2]) kit.ring(1.56, 0.04, [x, 0, 0], "#9aa2a6", { toward: [1, 0, 0] });
  kit.tube([1, 0, 0], [1.1, 0, 0], 1.45, "#0d1013", { sides: 32 });
  // Doors of the bays where astronauts changed the instruments.
  for (let i = 0; i < 10; i++) {
    const [y, z] = [Math.cos((i / 10) * Math.PI * 2), Math.sin((i / 10) * Math.PI * 2)];
    for (const x of [-5.8, -4.6, -3.4]) kit.tube([x, y * 2.1, z * 2.1], [x, y * 2.17, z * 2.17], 0.42, "#bfc5c8", { sides: 4 });
  }
  // The lid, hinged at the edge.
  kit.place({ at: [6.2, 0, 1.55], turn: [0, 22, 0] }, () => kit.tube([1.5, 0, -0.03], [1.5, 0, 0.05], 1.55, "#c4c9cb", { sides: 36, finish: "metal" }));
  for (const side of [-1, 1]) {
    kit.tube([0.6, side * 1.5, 0], [0.6, side * 2.7, 0], 0.09, "#a7aeb1");
    kit.place({ at: [0.6, side * 4, 0], turn: [0, 18, 0] }, () => {
      kit.panel(2.55, 7.1, [0, 0, 0], { cell: 0.45, color: "#b7c3e8" });
      kit.box([0.1, 2.7, 0.1], [0, 0, 0], "#c9ccc6");
    });
    kit.tube([-1.6, 0, side * 1.6], [-0.4, 0, side * 4.4], 0.05, "#a7aeb1", { sides: 6 });
    kit.dish([-0.4, 0, side * 4.4], [-0.5, 0, side], 0.65, "#e6e3d6", { feed: 0.6 });
  }
}

/** James Webb: 18 gold mirrors over five layers of sunshield. The mirror looks along +z. */
export function webb(kit: Kit) {
  const kite: V2[] = [[10.6, 0], [6.2, 5.2], [-5.8, 7.1], [-10.6, 2.6], [-10.6, -2.6], [-5.8, -7.1], [6.2, -5.2]];
  // The sunshield lies across x, toward the Sun and the Earth.
  for (let layer = 0; layer < 5; layer++) {
    const size = 1 - layer * 0.035;
    kit.loft(
      [0, 0.03].map((height) => [height, kite.map(([u, v]): V2 => [u * size, v * size])]),
      ["#b98fa6", "#c3a5b8", "#c9b4c4", "#cfc3d0", "#cfcad8"][layer]!,
      { at: [0, layer * 0.42, 0], finish: "metal" },
    );
  }
  for (const [u, v] of kite) kit.tube([0, -0.15, 0], [u, 0.1, v], 0.05, "#7d8589", { sides: 5 });
  kit.block([2.4, 1.3, 2.4], [0, -1.5, 0], "#c6a052", { finish: "foil" });
  kit.place({ at: [-4.6, -1.3, 0], turn: [0, 0, 80] }, () => kit.panel(5.6, 2, [0, 0, 0]));
  kit.dish([0.6, -1.6, 0], [0, -1, 0], 0.4);
  kit.block([0.7, 3.6, 0.7], [0.3, 1.6, 0], "#3a3d42");
  const middle = 5.6;
  kit.place({ at: [0.9, middle, 0], turn: [90, -90, 0] }, () => {
    const segment = 0.76;
    const spots: V2[] = [];
    for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
      if (Math.abs(q + r) > 2 || (q === 0 && r === 0)) continue;
      spots.push([segment * Math.sqrt(3) * (q + r / 2), segment * 1.5 * r]);
    }
    for (const [u, v] of spots) {
      const away = u * u + v * v;
      const hex = polygon(6, segment * 0.975, 0.5).map(([a, b]): V2 => [a + u, b + v]);
      kit.loft([[away * 0.016, hex], [away * 0.016 + 0.07, hex]], "#f0b93a", { finish: "metal" });
      kit.loft([[away * 0.016 - 0.22, hex.map(([a, b]): V2 => [u + (a - u) * 0.75, v + (b - v) * 0.75])], [away * 0.016 - 0.01, hex]], "#33363b");
    }
    kit.tube([0, 0, 0], [0, 1.4, 0], 0.42, "#1b1d21", { end: 0.26, sides: 6 });
    for (const [u, v] of [[0, 3.2], [-2.8, -1.6], [2.8, -1.6]] as const) kit.tube([u, 0.2, v], [u * 0.08, 7, v * 0.08], 0.06, "#26282c", { sides: 6 });
    kit.tube([0, 7, 0], [0, 7.12, 0], 0.4, "#f0b93a", { sides: 24, finish: "metal" });
  });
}
