import type { Kit } from "../kit";

/* Weather satellites in geostationary orbit, in metres. */

/** GOES-R series (GOES-16 to 19): one wing, a long boom, and the instruments on the face toward the Earth. */
export function goesR(kit: Kit) {
  kit.box([3.8, 2.6, 2.6], [0.6, 0, 0], "#d6d2c4", { finish: "foil" });
  kit.box([0.2, 2.9, 2.9], [-1.4, 0, 0], "#c2c5c4", { finish: "metal" });
  // The imager and the lightning mapper.
  kit.box([1.5, 1.35, 1.3], [-2.2, 0.55, 0.55], "#c79d4a", { finish: "foil" });
  kit.tube([-2.9, 0.55, 0.55], [-3.35, 0.55, 0.55], 0.5, "#23262a", { end: 0.58, sides: 24, open: true });
  kit.tube([-1.5, -0.65, -0.55], [-3.1, -0.65, -0.55], 0.36, "#e6e2d4", { sides: 24, end: 0.42 });
  kit.tube([-3.1, -0.65, -0.55], [-3.12, -0.65, -0.55], 0.36, "#1a1c20", { sides: 24 });
  for (const [y, z] of [[1, -0.8], [-0.9, 0.8], [0.2, -0.2]] as const) kit.tube([-1.5, y, z], [-2.2, y, z], 0.09, "#d9d5c6", { end: 0.2, open: true });
  kit.dish([0, 0, -2.5], [-1, 0, 0.25], 1.05, "#ece8dc", { feed: 0.8 });
  kit.tube([1, 0, -1.3], [0.05, 0, -2.45], 0.06, "#9aa3a7");
  kit.tube([0.6, 1.3, 0], [0.6, 3, 0], 0.12, "#c3c8ca", { finish: "metal" });
  for (let i = 0; i < 5; i++) kit.panel(1.36, 4, [0.6, 3.75 + i * 1.44, 0]);
  // The Sun's own instruments ride on the arm of the wing.
  kit.box([0.9, 0.7, 0.9], [0.1, 2.3, 0], "#c79d4a", { finish: "foil" });
  // The boom that holds the magnetometer far from the body.
  kit.tube([2.4, -0.8, 0.9], [4, -8.2, 3.4], 0.07, "#e4e2da", { sides: 5 });
  kit.box([0.25, 0.3, 0.25], [4, -8.3, 3.4], "#c3c8ca");
  kit.tube([2.5, 0, 0], [2.95, 0, 0], 0.2, "#53565a", { end: 0.36, open: true, finish: "metal" });
}

/** Himawari-8 and 9: gold body, one wing of two panels. */
export function himawari(kit: Kit) {
  kit.box([3.6, 2.3, 2.4], [0.3, 0, 0], "#d8a23c", { finish: "foil" });
  kit.box([0.08, 2.1, 2.2], [-1.55, 0, 0], "#26282d");
  kit.box([1.5, 1.4, 1.4], [-2.2, 0.3, 0.3], "#2f3137", { finish: "foil" });
  kit.tube([-2.9, 0.3, 0.3], [-3.5, 0.3, 0.3], 0.5, "#3a3d43", { end: 0.62, sides: 24, open: true });
  kit.dish([-1.9, -0.75, -0.8], [-1, 0, 0], 0.5, "#ece8dc", { feed: 0.7 });
  kit.tube([-1.6, 0.8, -0.8], [-2.4, 0.8, -0.8], 0.1, "#d9d5c6", { end: 0.2, open: true });
  kit.tube([0.3, 1.1, 0], [0.3, 2.3, 0], 0.12, "#c3c8ca");
  for (let i = 0; i < 2; i++) kit.panel(2.55, 2.5, [0.3, 3.6 + i * 2.65, 0]);
  kit.box([2.9, 0.08, 2], [0.3, -1.2, 0], "#dfe5e8", { finish: "metal" });
}

/** A drum covered in solar cells that turns a hundred times a minute, its axis from north to south. */
function drum(kit: Kit, radius: number, height: number) {
  const sides = 32;
  for (let i = 0; i < sides; i++) {
    kit.place({ turn: [0, (i * 360) / sides, 0] }, () => kit.panel(height, (2 * Math.PI * radius) / sides - 0.015, [-radius, 0, 0], { cell: 0.13, thick: 0.02 }));
  }
  kit.tube([0, -height / 2, 0], [0, height / 2, 0], radius * 0.98, "#16315e", { sides: 40 });
  for (const end of [-1, 1]) {
    kit.tube([0, end * (height / 2 - 0.02), 0], [0, end * (height / 2 + 0.03), 0], radius * 1.005, "#caa04a", { sides: 40, finish: "foil" });
    kit.ring(radius, 0.03, [0, (end * height) / 2, 0], "#d6d9da");
  }
}

/** Meteosat second generation (Meteosat-8 to 11). */
export function meteosat(kit: Kit) {
  drum(kit, 1.61, 2.4);
  kit.box([0.12, 1.1, 1], [-1.6, 0.1, 0], "#0f1216"); // the telescope's window
  kit.box([0.1, 1.25, 0.08], [-1.62, 0.1, 0.54], "#d6d9da");
  kit.box([0.1, 1.25, 0.08], [-1.62, 0.1, -0.54], "#d6d9da");
  kit.tube([0, 1.2, 0], [0, 1.65, 0], 0.72, "#e4e2da", { sides: 32 });
  kit.around(16, () => kit.box([0.03, 0.34, 0.12], [-0.73, 1.44, 0], "#8f979b"));
  kit.tube([0, 1.65, 0], [0, 2.2, 0], 0.36, "#d9d5c6", { sides: 24 });
  kit.tube([0, 2.2, 0], [0, 2.45, 0], 0.12, "#c3c8ca");
  kit.tube([0, -1.2, 0], [0, -1.6, 0], 0.5, "#53565a", { end: 0.3, sides: 24, finish: "metal" });
  for (const side of [-1, 1]) kit.ball(0.32, [side * 0.8, -1.3, 0], "#c79d4a", { finish: "foil" });
}

/** China's first geostationary weather satellites, Fengyun-2: a drum with its antenna held still. */
export function fengyun2(kit: Kit) {
  drum(kit, 1.05, 1.6);
  kit.box([0.1, 0.8, 0.55], [-1.03, 0, 0], "#0f1216");
  kit.tube([0, 0.8, 0], [0, 1.5, 0], 0.3, "#d6d9da", { sides: 20 });
  kit.box([0.12, 1.05, 1.2], [-0.35, 2, 0], "#ece8dc", { finish: "metal" });
  kit.tube([0, 1.4, 0], [0, 2.8, 0], 0.09, "#c3c8ca");
  kit.tube([0, -0.8, 0], [0, -1.5, 0], 0.42, "#9aa2a6", { end: 0.2, sides: 24, finish: "metal" });
}

/** Meteosat third generation (Meteosat-12 and later). */
export function meteosat3(kit: Kit) {
  kit.box([3.2, 2.2, 2.2], [0.8, 0, 0], "#c98f36", { finish: "foil" });
  kit.box([2, 2, 1.8], [-1.6, 0, 0.1], "#1f2125", { finish: "foil" });
  kit.tube([-2.6, 0.35, 0.3], [-3.3, 0.35, 0.3], 0.52, "#2a2d33", { end: 0.66, sides: 28, open: true });
  kit.tube([-2.6, -0.6, -0.4], [-2.95, -0.6, -0.4], 0.24, "#caa04a", { sides: 20, open: true });
  for (const side of [-1, 1]) {
    kit.tube([0.8, side * 1.1, 0], [0.8, side * 2, 0], 0.1, "#c3c8ca");
    for (let i = 0; i < 2; i++) kit.panel(2, 2.4, [0.8, side * (3.05 + i * 2.08), 0]);
  }
  kit.dish([0.6, 0, -2], [-1, 0, 0.2], 0.75, "#ece8dc", { feed: 0.8 });
  kit.tube([1.4, 0, -1.1], [0.65, 0, -1.95], 0.05, "#9aa3a7");
}

/** Fengyun-4: a six-sided body with one wing. */
export function fengyun4(kit: Kit) {
  kit.tube([1.7, 0, 0], [-1, 0, 0], 1.5, "#d0973a", { sides: 6, finish: "foil" });
  kit.tube([-1, 0, 0], [-1.12, 0, 0], 1.6, "#c3c8ca", { sides: 6, finish: "metal" });
  kit.box([1.3, 1.1, 1], [-1.8, 0.45, 0.45], "#d7d2c2", { finish: "foil" });
  kit.box([1.2, 0.9, 0.9], [-1.7, -0.55, -0.55], "#2e3036", { finish: "foil" });
  kit.tube([-2.4, 0.45, 0.45], [-2.9, 0.45, 0.45], 0.38, "#23262a", { end: 0.48, sides: 20, open: true });
  kit.tube([0.2, 1.3, 0], [0.2, 2.4, 0], 0.1, "#c3c8ca");
  for (let i = 0; i < 2; i++) kit.panel(2.2, 2.6, [0.2, 3.5 + i * 2.28, 0]);
  kit.tube([1, -1.2, 0], [2.6, -7, 0], 0.05, "#e4e2da", { sides: 5 });
  kit.dish([-0.6, 0, -2.1], [-1, 0, 0.2], 0.6, "#ece8dc", { feed: 0.8 });
  kit.tube([0.6, 0, -1.3], [-0.55, 0, -2.05], 0.05, "#9aa3a7");
}

/** Elektro-L: the Russian weather satellite with its two wings. */
export function elektro(kit: Kit) {
  kit.tube([1.6, 0, 0], [-0.4, 0, 0], 1.15, "#8f9498", { sides: 8, finish: "foil" });
  kit.box([1.2, 1.9, 1.9], [-1, 0, 0], "#4a4c50", { finish: "foil" });
  kit.tube([-1.6, 0.35, 0.3], [-2.5, 0.35, 0.3], 0.42, "#d6d9da", { end: 0.5, sides: 24, open: true });
  kit.tube([-1.6, -0.5, -0.4], [-2.2, -0.5, -0.4], 0.28, "#d6d9da", { sides: 20, open: true });
  kit.dish([-1.7, -0.6, 0.75], [-1, 0, 0], 0.4, "#ece8dc", { feed: 0.7 });
  for (const side of [-1, 1]) {
    kit.tube([0.4, side * 1.1, 0], [0.4, side * 2.2, 0], 0.09, "#c3c8ca");
    for (let i = 0; i < 3; i++) kit.panel(1.5, 2.1, [0.4, side * (3 + i * 1.57), 0], { color: "#c7d0ff" });
  }
}
