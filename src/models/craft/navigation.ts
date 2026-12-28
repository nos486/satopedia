import type { Kit, V3 } from "../kit";

/* Navigation satellites, in metres: antennas toward the Earth at -x, wings along y. */

type Nav = { body: V3; skin: string; panels: number; tall: number; wide: number; arm: number };

function frame(kit: Kit, { body: [depth, height, width], skin, panels, tall, wide, arm }: Nav) {
  kit.box([depth, height, width], [0, 0, 0], skin, { finish: "foil" });
  for (const side of [-1, 1]) {
    kit.box([depth * 0.85, 0.04, width * 0.9], [0, side * (height / 2 + 0.02), 0], "#dfe5e8", { finish: "metal" });
    kit.tube([0, side * (height / 2), 0], [0, side * (height / 2 + arm), 0], 0.06, "#c3c8ca", { finish: "metal" });
    for (let i = 0; i < panels; i++) kit.panel(tall, wide, [0, side * (height / 2 + arm + tall / 2 + i * (tall + 0.06)), 0], { cell: 0.3 });
  }
}

/** A field of spiral antennas: a ring around a few in the middle. */
function helices(kit: Kit, x: number, outer: number, inner: number, count: number, length: number, radius: number) {
  const at = (r: number, i: number, n: number): [number, number] => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r];
  const spots = [...Array.from({ length: count }, (_, i) => at(outer, i, count)), ...Array.from({ length: 4 }, (_, i) => at(inner, i + 0.5, 4))];
  for (const [y, z] of spots) {
    kit.tube([x, y, z], [x - length, y, z], radius, "#e9e6da", { end: radius * 0.62, sides: 14 });
    kit.ball(radius * 0.62, [x - length, y, z], "#e9e6da", { sides: 10 });
  }
}

/** GPS block III. */
export function gps(kit: Kit) {
  frame(kit, { body: [2.6, 1.9, 2.3], skin: "#b9bdbd", panels: 2, tall: 2.3, wide: 2.1, arm: 0.9 });
  kit.box([0.12, 2.1, 2.5], [-1.36, 0, 0], "#c79d4a", { finish: "foil" });
  helices(kit, -1.4, 0.78, 0.26, 8, 0.75, 0.13);
  for (const [y, z] of [[0.95, 1.05], [-0.95, -1.05], [0.95, -1.05]] as const) kit.tube([-1.4, y, z], [-1.9, y, z], 0.05, "#d9d5c6", { end: 0.1 });
}

/** Galileo: a small gold box with a broad, flat antenna. */
export function galileo(kit: Kit) {
  frame(kit, { body: [2.4, 1.1, 1.25], skin: "#dca23a", panels: 2, tall: 2.7, wide: 1.1, arm: 0.95 });
  kit.tube([-1.2, 0, 0], [-1.34, 0, 0], 0.72, "#f0eee6", { sides: 8, finish: "metal" });
  kit.tube([-1.34, 0, 0], [-1.36, 0, 0], 0.6, "#d7d9d6", { sides: 8 });
  kit.tube([-1.2, 0.1, 0.66], [-1.5, 0.1, 0.72], 0.16, "#f0eee6", { sides: 20 });
  for (const side of [-1, 1]) kit.box([0.2, 0.2, 0.2], [-1.25, side * 0.45, -0.6], "#33363b");
}

/** GLONASS-M: a pressurised drum, as the older Russian ones are built. */
export function glonass(kit: Kit) {
  kit.turned([[0, 0], [0.55, 0.05], [0.68, 0.4], [0.68, 2.1], [0.5, 2.5], [0, 2.6]], [1.3, 0, 0], "#8d9397", { toward: [-1, 0, 0], finish: "foil" });
  for (const side of [-1, 1]) {
    kit.tube([0.2, side * 0.65, 0], [0.2, side * 1.3, 0], 0.07, "#c3c8ca");
    kit.panel(2.9, 2.3, [0.2, side * 2.8, 0], { color: "#c7d0ff", cell: 0.3 });
    kit.box([1.5, 0.05, 0.9], [0.1, 0, side * 0.72], "#e8ebec", { finish: "metal" });
  }
  kit.tube([-1.3, 0, 0], [-1.4, 0, 0], 0.72, "#caa04a", { sides: 28, finish: "foil" });
  helices(kit, -1.4, 0.56, 0.2, 8, 0.6, 0.075);
  kit.tube([1.3, 0, 0], [4.4, 0, 0], 0.03, "#d6d9da", { sides: 5 });
}

/** Beidou-3 in its medium orbit. */
export function beidou(kit: Kit) {
  frame(kit, { body: [2.2, 1.2, 1.3], skin: "#c8902f", panels: 2, tall: 2.5, wide: 1.6, arm: 0.9 });
  kit.tube([-1.1, 0, 0], [-1.2, 0, 0], 0.68, "#e9e6da", { sides: 6, finish: "metal" });
  helices(kit, -1.2, 0.46, 0.17, 8, 0.4, 0.09);
  kit.dish([-1.1, 0.1, 0.95], [-1, 0, 0], 0.26, "#ece8dc", { feed: 0.7 });
}
