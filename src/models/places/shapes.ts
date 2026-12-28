import type { Kit, V2, V3 } from "../kit";

/* Pieces that many buildings share. */

export const LAMP = "#ffd08a";

/** The outline of an arch that stands on y = 0. A `point` above 0 makes it pointed, as in Persian buildings. */
export function arch(width: number, height: number, point = 0.35, steps = 8): V2[] {
  const half = width / 2;
  const spring = Math.max(0, height - half * (1 + point));
  const side = Array.from({ length: steps + 1 }, (_, i): V2 => {
    const angle = (i / steps) * (Math.PI / 2);
    return [half * Math.cos(angle), spring + (height - spring) * Math.sin(angle) ** (1 - point * 0.35)];
  });
  return [[half, 0], ...side, ...side.slice(0, -1).reverse().map(([x, y]): V2 => [-x, y]), [-half, 0]];
}

/** The profile of a dome that swells over its foot before it closes in a point. */
export function bulb(radius: number, height: number, swell = 0.12): V2[] {
  return Array.from({ length: 19 }, (_, i): V2 => {
    const t = i / 18;
    const round = Math.max(0, 1 - t ** 2.4) ** 0.66;
    return [radius * round * (1 + swell * Math.sin(Math.min(1, t / 0.8) * Math.PI) ** 2), height * t];
  });
}

/** An alcove in a wall: a dark arch with a warm light in it and a pale frame. `at` is the middle of its foot. */
export function alcove(kit: Kit, width: number, height: number, [x, y, z]: V3, { facing = 0, frame = "#e8dcc0", inside = "#5d4a38", light = 0.5 }: { facing?: number; frame?: string; inside?: string; light?: number } = {}) {
  kit.place({ at: [x, y, z], turn: [0, facing, 0] }, () => {
    kit.plate(arch(width * 1.14, height * 1.07), width * 0.06, [0, 0, 0], frame);
    kit.plate(arch(width, height), width * 0.08, [0, 0, width * 0.02], inside);
    if (light > 0) kit.plate(arch(width * 0.72, height * light), width * 0.08, [0, 0, width * 0.03], LAMP, { finish: "lights" });
  });
}

/** A slim tower with a gallery near the top. */
export function minaret(kit: Kit, [x, y, z]: V3, height: number, radius: number, color: string, cap: string, { gallery = 0.8, pointed = false, band = cap }: { gallery?: number; pointed?: boolean; band?: string } = {}) {
  const top = y + height * (pointed ? 0.8 : 0.93);
  kit.tube([x, y, z], [x, top, z], radius, color, { end: radius * 0.8, sides: 18 });
  for (const share of [0.3, 0.55]) kit.tube([x, y + height * share, z], [x, y + height * (share + 0.03), z], radius * 0.99, band, { end: radius * 0.98, sides: 18 });
  const deck = y + height * gallery * (pointed ? 0.86 : 1);
  kit.turned([[radius * 0.8, -radius * 1.4], [radius * 1.7, 0], [radius * 1.7, radius * 0.9], [radius * 0.8, radius * 0.9]], [x, deck, z], band, { sides: 18 });
  kit.ring(radius * 1.72, radius * 0.1, [x, deck + radius * 0.35, z], LAMP, { finish: "lights", sides: 20 });
  if (pointed) kit.tube([x, top, z], [x, y + height, z], radius * 0.95, cap, { end: 0.02, sides: 18 });
  else kit.turned(bulb(radius * 0.9, height * 0.07), [x, top, z], cap, { sides: 18 });
}

/** A ring of lit windows around a round building. */
export function windowRing(kit: Kit, at: V3, radius: number, height: number, count: number, share = 0.7, color = LAMP) {
  const width = (2 * Math.PI * radius) / count;
  kit.place({ at }, () => kit.around(count, (i) => {
    if (((i * 7 + count) % 10) / 10 >= share) return;
    kit.box([0.02 * radius, height, width * 0.6], [radius, 0, 0], color, { finish: "lights" });
  }));
}
