import type { Kit, V3 } from "../kit";

/* Communications satellites by the platform they are built on, in metres. The Earth is towards -x. */

const GOLD = "#d39a3a";
const BLACK = "#2c2d31";
const SILVER = "#c3c8ca";

type Reflector = { side: 1 | -1; radius: number; /** Along the body, from north to south. */ y?: number; x?: number; color?: string };

type Bus = {
  /** Depth away from the Earth, height from north to south, width from east to west. */
  body: V3;
  skin: string;
  panels: { count: number; height: number; width: number; gap?: number; color?: string; /** A wider last panel turned across. */ wings?: boolean };
  reflectors: Reflector[];
  /** Antennas on the face toward the Earth: place across it, radius. */
  deck: { y: number; z: number; radius: number; kind: "dish" | "horn" | "tower" }[];
  oneSided?: boolean;
};

function bus(kit: Kit, { body: [depth, height, width], skin, panels, reflectors, deck, oneSided }: Bus) {
  kit.box([depth, height, width], [0, 0, 0], skin, { finish: "foil" });
  // Radiators of small mirrors cover the north and south faces.
  for (const side of [-1, 1]) {
    kit.box([depth * 0.9, 0.05, width * 1.04], [0, side * (height / 2 + 0.02), 0], "#dfe5e8", { finish: "metal" });
    for (const line of [-0.25, 0, 0.25]) kit.box([0.03, 0.07, width * 1.04], [depth * line, side * (height / 2 + 0.02), 0], "#8f999e");
  }
  const front = -depth / 2;
  kit.box([0.06, height * 0.96, width * 0.96], [front - 0.03, 0, 0], skin === BLACK ? "#3b3c42" : "#c9c6bb", { finish: "foil" });
  kit.tube([depth / 2, 0, 0], [depth / 2 + 0.35, 0, 0], 0.16, "#53565a", { end: 0.32, sides: 20, open: true, finish: "metal" });

  for (const { y, z, radius, kind } of deck) {
    if (kind === "dish") {
      kit.tube([front, y, z], [front - radius * 0.5, y, z], radius * 0.14, SILVER);
      kit.dish([front - radius * 0.5, y, z], [-1, 0, 0], radius, "#ece8dc", { feed: 0.62 });
    } else if (kind === "horn") {
      kit.tube([front, y, z], [front - radius * 2.4, y, z], radius * 0.45, "#d9d5c6", { end: radius, sides: 20, open: true, finish: "metal" });
    } else {
      kit.tube([front, y, z], [front - 1.3, y, z], 0.13, GOLD, { finish: "foil", end: 0.09 });
      kit.box([0.12, 0.5, 0.5], [front - 1.35, y, z], SILVER, { finish: "metal" });
    }
  }

  for (const { side, radius, y = 0, x = depth * 0.12, color = "#ece8dc" } of reflectors) {
    const z = side * (width / 2 + radius * 1.06 + 0.12);
    const toward: V3 = [-1, 0, -side * 0.3];
    kit.dish([x, y, z], toward, radius, color, { depth: 0.16 });
    for (const rib of [-0.35, 0.35]) kit.tube([depth * 0.42, y + rib * 0.5, side * (width / 2)], [x + 0.03, y + rib * radius, z], 0.035, "#9aa3a7", { sides: 6 });
    // Its feeds sit at the edge of the body and look out at it.
    for (const shift of [-0.24, 0, 0.24]) {
      kit.tube([front + 0.12, y + shift, side * (width / 2 - 0.08)], [front + 0.02, y + shift, side * (width / 2 + 0.3)], 0.05, "#cfc9b4", { end: 0.11, open: true, finish: "metal" });
    }
  }

  const { count, height: tall, width: wide, gap = 0.09, color = "#ffffff", wings } = panels;
  for (const side of oneSided ? [1] : [-1, 1]) {
    const root = height / 2 + Math.min(1.7, tall * 0.55);
    kit.tube([0, side * (height / 2), 0], [0, side * (height / 2 + 0.35), 0], 0.13, SILVER, { finish: "metal" });
    for (const arm of [-1, 1]) kit.tube([0, side * (height / 2 + 0.3), 0], [0, side * root, arm * wide * 0.38], 0.035, SILVER, { sides: 6 });
    for (let i = 0; i < count; i++) {
      const y = side * (root + tall / 2 + i * (tall + gap));
      kit.panel(tall, wide, [0, y, 0], { color });
      if (wings && i === count - 1) for (const arm of [-1, 1]) kit.panel(tall, wide * 0.92, [0, y, arm * (wide * 0.98)], { color });
      if (i > 0) for (const arm of [-0.3, 0.3]) kit.box([0.08, gap * 1.6, 0.14], [0, y - side * (tall / 2 + gap / 2), arm * wide], "#d6d9da");
    }
  }
}

const pair = (radius: number, y = 0, color?: string): Reflector[] => [
  { side: 1, radius, y, color },
  { side: -1, radius, y, color },
];

export const comsats = {
  /** Boeing 702: long wings of five panels, dark body. */
  boeing702: (kit: Kit) =>
    bus(kit, {
      body: [3.2, 4.4, 2.4],
      skin: BLACK,
      panels: { count: 5, height: 3.1, width: 3.1 },
      reflectors: [{ side: 1, radius: 1.35, y: 1 }, { side: 1, radius: 1.05, y: -1.4 }, { side: -1, radius: 1.35, y: 1 }, { side: -1, radius: 1.05, y: -1.4 }],
      deck: [{ y: 1.1, z: 0, radius: 0.5, kind: "dish" }, { y: -0.4, z: 0.6, radius: 0.16, kind: "horn" }, { y: -0.4, z: -0.6, radius: 0.16, kind: "horn" }, { y: -1.5, z: 0, radius: 0.36, kind: "dish" }],
    }),
  /** Boeing (Hughes) 601: a cube with three or four panels on each side. */
  boeing601: (kit: Kit) =>
    bus(kit, {
      body: [2.6, 2.8, 2.4],
      skin: "#3a3633",
      panels: { count: 4, height: 2.4, width: 2.3 },
      reflectors: pair(1.12),
      deck: [{ y: 0.7, z: 0, radius: 0.45, kind: "dish" }, { y: -0.7, z: 0.5, radius: 0.16, kind: "horn" }, { y: -0.7, z: -0.5, radius: 0.16, kind: "horn" }],
    }),
  /** SSL/Maxar 1300: gold body, four dishes at the sides and cross-shaped panels at the ends. */
  ssl1300: (kit: Kit) =>
    bus(kit, {
      body: [3.4, 3.6, 2.4],
      skin: GOLD,
      panels: { count: 4, height: 2.5, width: 2.7, wings: true },
      reflectors: [...pair(1.15, 1.1), ...pair(1.15, -1.25)],
      deck: [{ y: 0.9, z: 0, radius: 0.55, kind: "dish" }, { y: -0.9, z: 0, radius: 0.1, kind: "tower" }, { y: -1.3, z: 0.7, radius: 0.15, kind: "horn" }],
    }),
  /** Thales Alenia Spacebus 4000. */
  spacebus: (kit: Kit) =>
    bus(kit, {
      body: [3.8, 2.9, 2.2],
      skin: "#c58a35",
      panels: { count: 4, height: 2.9, width: 2.6 },
      reflectors: pair(1.4),
      deck: [{ y: 0.55, z: 0.35, radius: 0.55, kind: "dish" }, { y: -0.9, z: -0.45, radius: 0.32, kind: "dish" }, { y: -0.9, z: 0.6, radius: 0.13, kind: "horn" }],
    }),
  /** Airbus Eurostar 3000: tall gold body and five panels. */
  eurostar: (kit: Kit) =>
    bus(kit, {
      body: [4.2, 2.6, 2.4],
      skin: "#e0a748",
      panels: { count: 5, height: 2.7, width: 2.4 },
      reflectors: [{ side: 1, radius: 1.3, y: 0, x: 0.7 }, { side: -1, radius: 1.3, y: 0, x: 0.7 }],
      deck: [{ y: 0.6, z: -0.4, radius: 0.5, kind: "dish" }, { y: -0.7, z: 0.45, radius: 0.42, kind: "dish" }, { y: 0.9, z: 0.8, radius: 0.12, kind: "horn" }],
    }),
  /** Lockheed Martin A2100: two wide panels on each side and a tall body. */
  a2100: (kit: Kit) =>
    bus(kit, {
      body: [3.6, 1.9, 1.9],
      skin: "#d8d2c2",
      panels: { count: 2, height: 4.4, width: 2.5 },
      reflectors: pair(1.15),
      deck: [{ y: 0.35, z: 0, radius: 0.42, kind: "dish" }, { y: -0.6, z: 0.4, radius: 0.14, kind: "horn" }, { y: -0.6, z: -0.4, radius: 0.14, kind: "horn" }],
    }),
  /** Northrop Grumman (Orbital) GEOStar-2: the small one. */
  geostar: (kit: Kit) =>
    bus(kit, {
      body: [2.2, 1.9, 1.8],
      skin: "#d9a94f",
      panels: { count: 3, height: 1.9, width: 1.9 },
      reflectors: pair(1.12),
      deck: [{ y: 0, z: 0, radius: 0.4, kind: "dish" }, { y: 0.7, z: 0.5, radius: 0.1, kind: "horn" }],
    }),
  /** China's DFH-4: three panels on each side. */
  dfh4: (kit: Kit) =>
    bus(kit, {
      body: [3.6, 2.1, 2.36],
      skin: "#b9862f",
      panels: { count: 3, height: 3, width: 2.6 },
      reflectors: [{ side: 1, radius: 1.35 }, { side: -1, radius: 1.1 }],
      deck: [{ y: 0.3, z: 0.3, radius: 0.55, kind: "dish" }, { y: -0.65, z: -0.7, radius: 0.14, kind: "horn" }, { y: 0, z: -0.6, radius: 0.1, kind: "tower" }],
    }),
  /** Reshetnev Express: a light, open body with many small horns. */
  express: (kit: Kit) =>
    bus(kit, {
      body: [3.4, 2.2, 2],
      skin: "#8f9498",
      panels: { count: 4, height: 2.6, width: 2.3, color: "#c7d0ff" },
      reflectors: [...pair(0.95, 0.4)],
      deck: [{ y: 0.55, z: 0.45, radius: 0.38, kind: "dish" }, { y: 0.55, z: -0.5, radius: 0.28, kind: "dish" }, { y: -0.35, z: 0, radius: 0.45, kind: "dish" }, { y: -0.85, z: 0.6, radius: 0.13, kind: "horn" }, { y: -0.85, z: -0.6, radius: 0.13, kind: "horn" }],
    }),
  /** India's I-2K and I-3K: gold, with two or three panels. */
  isro: (kit: Kit) =>
    bus(kit, {
      body: [2.8, 1.8, 2],
      skin: "#e2a02c",
      panels: { count: 3, height: 2.2, width: 1.9 },
      reflectors: [{ side: 1, radius: 1.15 }, { side: -1, radius: 1.15 }],
      deck: [{ y: 0.35, z: 0, radius: 0.36, kind: "dish" }, { y: -0.55, z: 0.5, radius: 0.12, kind: "horn" }, { y: -0.55, z: -0.5, radius: 0.12, kind: "horn" }],
    }),
  /** Mitsubishi Electric DS2000. */
  ds2000: (kit: Kit) =>
    bus(kit, {
      body: [3.3, 2.4, 2.2],
      skin: "#d6b25c",
      panels: { count: 3, height: 2.7, width: 2.4 },
      reflectors: pair(1.25),
      deck: [{ y: 0.6, z: 0, radius: 0.45, kind: "dish" }, { y: -0.65, z: 0.5, radius: 0.3, kind: "dish" }, { y: -0.65, z: -0.6, radius: 0.13, kind: "horn" }],
    }),
  /** A communications satellite in general. */
  comsat: (kit: Kit) =>
    bus(kit, {
      body: [3, 2.5, 2.2],
      skin: GOLD,
      panels: { count: 3, height: 2.6, width: 2.4 },
      reflectors: pair(1.2),
      deck: [{ y: 0.5, z: 0, radius: 0.42, kind: "dish" }, { y: -0.65, z: 0.4, radius: 0.14, kind: "horn" }, { y: -0.65, z: -0.4, radius: 0.14, kind: "horn" }],
    }),
};

/** A net that unfolds like an umbrella, on a boom beside the body: for phones, radio and ships. */
export function bigMesh(kit: Kit) {
  bus(kit, {
    body: [4.2, 2.8, 2.4],
    skin: "#3a3633",
    panels: { count: 4, height: 2.7, width: 2.4 },
    reflectors: [],
    deck: [{ y: 0, z: 0.2, radius: 0.3, kind: "horn" }, { y: 0.9, z: -0.5, radius: 0.32, kind: "dish" }],
  });
  const radius = 5.6;
  const middle: V3 = [-1.6, 0, 8];
  kit.dish(middle, [-1, 0, -0.35], radius, "#d9b45a", { depth: 0.2, finish: "mesh" });
  kit.place({ at: middle, turn: [0, -19.3, 90] }, () => {
    kit.ring(radius, 0.05, [0, radius * 0.2, 0], "#c9ccc6", { sides: 48 });
    kit.around(12, () => {
      for (let i = 0; i < 4; i++) {
        const bowl = (step: number): V3 => [(step / 4) * radius, (step / 4) ** 2 * radius * 0.2, 0];
        kit.tube(bowl(i), bowl(i + 1), 0.025, "#c9ccc6", { sides: 5 });
      }
    });
  });
  kit.tube([1.4, 0, 1.2], [1.2, 0, 4.4], 0.09, "#8d969a", { finish: "metal" });
  kit.tube([1.2, 0, 4.4], [-1.5, 0, 7.9], 0.09, "#8d969a", { finish: "metal" });
  kit.tube([-2.1, 0, 0.6], [-3.4, 0, 1.4], 0.55, "#e4e0d2", { end: 0.62, sides: 6 });
}
