import type { Layer } from "@/lib/kinds";
import { ORBIT_RADIUS, ORBIT_RADIUS_KM } from "@/lib/look";

const EARTH_RADIUS_KM = ORBIT_RADIUS_KM / ORBIT_RADIUS;
/** Seconds that a light needs once around the lowest orbits. The real ones take an hour and a half. */
const FASTEST = 14;
/** What goes farther out than this many Earth radii does not fit in the picture. */
const FARTHEST = 14;
/** From this eccentricity on, the ends of an orbit are clearly at different heights. */
const ELONGATED = 0.05;

/** Below this many degrees, orbits of the same height lie on top of each other. */
const FLAT = 2;

/** Those that can be drawn. The belt has a line of its own, and what left the Earth has no height. */
export type RingLayer = Exclude<Layer, "geostationary" | "beyond">;
/** Lines for each layer. More would only become a grey ball, and slow down a phone. */
const BUDGET: Record<RingLayer, number> = { lowest: 44, low: 40, medium: 30, high: 14 };
const isDrawn = (layer: Layer): layer is RingLayer => layer in BUDGET;

/** What is known of the orbit of a satellite, or of the satellites of a fleet. */
export type Orbiter = {
  slug: string;
  layer: Layer | null;
  members: number | null;
  perigeeKm: number | null;
  apogeeKm: number | null;
  inclination: number | null;
  /** For a fleet: degrees, and how many of its satellites fly at them. */
  inclinations?: readonly (readonly [number, number])[] | null;
};

/** One orbit to draw, in Earth radii from the centre of the Earth, and degrees. */
export type Ring = {
  layer: RingLayer;
  perigee: number;
  apogee: number;
  inclination: number;
  /** Where it crosses the equator to the north. Our sources do not say, so the rings are spread evenly. */
  node: number;
  /** Times around in a second of the picture. */
  pace: number;
  /** Whom the line stands for, the largest fleets first. */
  slugs: readonly string[];
  /** Lines that are not the subject of the picture are fainter. */
  isFaint: boolean;
};

/**
 * Orbits that stand for all of these satellites: at their real heights and inclinations, with more lines
 * where more satellites fly. Similar ones share a line.
 */
export function ringsOf(orbiters: readonly Orbiter[]): Ring[] {
  type Bundle = { layer: RingLayer; count: number; perigee: number; apogee: number; inclination: number; lines: number; members: Map<string, number> };
  const bundles = new Map<string, Bundle>();
  for (const { slug, layer, members, perigeeKm, apogeeKm, inclination, inclinations } of orbiters) {
    if (!layer || !isDrawn(layer) || perigeeKm === null || apogeeKm === null) continue;
    if (1 + apogeeKm / EARTH_RADIUS_KM > FARTHEST) continue;
    const tilts = inclinations?.length ? inclinations : inclination === null ? [] : [[inclination, members ?? 1] as const];
    const step = layer === "lowest" || layer === "low" ? 100 : 1000;
    for (const [tilt, count] of tilts) {
      const key = [layer, Math.round(perigeeKm / step), Math.round(apogeeKm / step), Math.round(tilt / 4)].join();
      const bundle = bundles.get(key) ?? { layer, count: 0, perigee: 0, apogee: 0, inclination: 0, lines: 0, members: new Map() };
      const share = count / (bundle.count + count);
      bundle.perigee += (perigeeKm - bundle.perigee) * share;
      bundle.apogee += (apogeeKm - bundle.apogee) * share;
      bundle.inclination += (tilt - bundle.inclination) * share;
      bundle.count += count;
      bundle.members.set(slug, (bundle.members.get(slug) ?? 0) + count);
      bundles.set(key, bundle);
    }
  }

  return Object.entries(BUDGET).flatMap(([layer, budget]) => {
    const here = [...bundles.values()].filter((bundle) => bundle.layer === layer);
    const total = here.reduce((sum, bundle) => sum + bundle.count, 0);
    // By the root of their number, or ten thousand Starlinks would leave no line for anything else.
    for (let line = 0; line < Math.min(budget, total); line++) {
      const open = here.filter((bundle) => bundle.lines < (bundle.inclination < FLAT ? 1 : bundle.count));
      if (open.length === 0) break;
      const next = open.reduce((best, bundle) =>
        Math.sqrt(bundle.count) / (bundle.lines + 1) > Math.sqrt(best.count) / (best.lines + 1) ? bundle : best,
      );
      next.lines++;
    }
    return here.flatMap((bundle, which) => {
      const slugs = [...bundle.members].sort((a, b) => b[1] - a[1]).map(([slug]) => slug);
      return Array.from({ length: bundle.lines }, (_, line): Ring => {
        const [perigee, apogee] = [1 + bundle.perigee / EARTH_RADIUS_KM, 1 + bundle.apogee / EARTH_RADIUS_KM];
        return {
          layer: bundle.layer,
          perigee,
          apogee,
          inclination: bundle.inclination,
          node: ((line / bundle.lines) * 360 + which * 137.5) % 360,
          // Kepler's third law, so that the light runs as much slower higher up as the satellites do.
          pace: 1 / (FASTEST * ((perigee + apogee) / 2) ** 1.5),
          slugs,
          isFaint: false,
        };
      });
    });
  });
}

/** The height that half of the rings of each layer stay below at their farthest, for the labels. */
export function reachOf(rings: readonly Ring[]): Partial<Record<RingLayer, number>> {
  return Object.fromEntries(
    [...Map.groupBy(rings, (ring) => ring.layer)].map(([layer, here]) => {
      const heights = here.map((ring) => ring.apogee).sort((a, b) => a - b);
      return [layer, heights[Math.floor(heights.length / 2)]!];
    }),
  );
}

/**
 * Where a satellite is after a share of its time around, on the axes of the globe. It hurries near the
 * Earth and lingers far from it. An elongated orbit is drawn with its far end in the north, where most
 * of them have it.
 */
export function onRing({ perigee, apogee, inclination, node }: Ring, share: number): [number, number, number] {
  const size = (perigee + apogee) / 2;
  const eccentricity = (apogee - perigee) / (apogee + perigee);
  const mean = share * 2 * Math.PI;
  let anomaly = eccentricity > 0.6 ? Math.PI : mean;
  for (let i = 0; i < 12; i++) {
    anomaly -= (anomaly - eccentricity * Math.sin(anomaly) - mean) / (1 - eccentricity * Math.cos(anomaly));
  }
  // In the plane of the orbit, with the nearest point towards x.
  const x = size * (Math.cos(anomaly) - eccentricity);
  const y = size * Math.sqrt(1 - eccentricity ** 2) * Math.sin(anomaly);
  const [ahead, up] = eccentricity > ELONGATED ? [y, -x] : [x, y];
  const [tilt, turn] = [(inclination * Math.PI) / 180, (node * Math.PI) / 180];
  const level = up * Math.cos(tilt);
  return [
    ahead * Math.cos(turn) - level * Math.sin(turn),
    up * Math.sin(tilt),
    -(ahead * Math.sin(turn) + level * Math.cos(turn)),
  ];
}

/** The same lines for the background, while another one is the subject. */
export const faint = (rings: readonly Ring[]): Ring[] => rings.map((ring) => ({ ...ring, isFaint: true }));

/** How far out nearly all of these satellites fly, in Earth radii, or null when nothing is known of them. */
export function outermost(orbiters: readonly Orbiter[]): number | null {
  const heights = orbiters.flatMap(({ apogeeKm, members }) => (apogeeKm === null ? [] : [{ apogeeKm, count: members ?? 1 }])).sort((a, b) => a.apogeeKm - b.apogeeKm);
  let left = heights.reduce((sum, { count }) => sum + count, 0) * 0.95;
  const last = heights.find(({ count }) => (left -= count) <= 0);
  return last ? Math.min(FARTHEST, 1 + last.apogeeKm / EARTH_RADIUS_KM) : null;
}
