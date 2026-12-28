import type { Region } from "@/db/options";
import type { coverage } from "@/db/schema";
import { isAtPosition } from "./coverage";
import { look, LOW_ELEVATION, type Look } from "./look";
import { COUNTRIES_OF } from "./regions";
import { isForCommunications, wrapLongitude, type SatelliteSummary } from "./satellites";

/** What the browser needs to know about each coverage row to make suggestions. */
export type CoverageSummary = Pick<
  typeof coverage.$inferSelect,
  | "id" | "positions" | "areaEn" | "areaFa" | "countries" | "regions" | "tvChannels" | "networks" | "platforms"
  | "sourceName" | "sourceUrl" | "asOf"
>;

/** A row that names the visitor's country, or only a region that the country is in. */
export type Reason = { row: CoverageSummary; region: Region | null };

export type Suggestion = {
  /** The main position, then others that the same source treats as one with it. */
  positions: number[];
  /** Working satellites there, the nearest to the main position first. The list may have none. */
  satellites: SatelliteSummary[];
  /** Rows that name the country come first. */
  reasons: Reason[];
  /** Rows about the same position that name no country or region, so they are no reason by themselves. */
  unplaced: CoverageSummary[];
  namesCountry: boolean;
  direction: Look;
};

/** Figures older than this say little about what is on the air now. */
const OLD_YEARS = 3;
/** Positions that one source lists together, such as 7°W and 8°W, are received as one within this distance. */
const NEIGHBOUR_DEG = 1;

export const isOld = (asOf: string | null, today: Date) =>
  asOf !== null && today.getUTCFullYear() - Number(asOf.slice(0, 4)) > OLD_YEARS;

const gap = (a: number, b: number) => Math.abs(wrapLongitude(a - b));

function reasonFor(row: CoverageSummary, country: string): Reason | null {
  if (row.countries.includes(country)) return { row, region: null };
  const region = row.regions.find((name) => COUNTRIES_OF[name].includes(country));
  return region ? { row, region } : null;
}

/**
 * Positions worth receiving at a place: a source says that they serve its country or region, and they are above
 * its horizon. Being above the horizon is never a reason by itself, because a beam may point elsewhere.
 */
export function suggest(
  rows: readonly CoverageSummary[],
  satellites: readonly SatelliteSummary[],
  place: { lat: number; lon: number; country: string },
  today: Date,
): Suggestion[] {
  const reasons = rows
    .flatMap((row) => reasonFor(row, place.country) ?? [])
    .sort((a, b) => Number(a.region !== null) - Number(b.region !== null) || channels(b) - channels(a));
  const working = satellites.filter((s) => s.status !== "retired" && isForCommunications(s));

  const groups: number[][] = [];
  for (const { row } of reasons) {
    for (const position of row.positions) {
      const group = groups.find(
        (g) =>
          isAtPosition(g, position) ||
          g.some((other) => row.positions.includes(other) && gap(other, position) <= NEIGHBOUR_DEG),
      );
      if (!group) groups.push([position]);
      else if (!group.includes(position)) group.push(position);
    }
  }

  return groups
    .map((positions): Suggestion => {
      const main = positions[0]!;
      const here = reasons.filter(({ row }) => row.positions.some((p) => positions.includes(p)));
      return {
        positions: positions.filter((p, index) => !isAtPosition(positions.slice(0, index), p)),
        satellites: working
          .filter((s) => isAtPosition(positions, s.orbitalPosition))
          .sort((a, b) => gap(a.orbitalPosition, main) - gap(b.orbitalPosition, main)),
        reasons: here,
        unplaced: rows.filter(
          (row) =>
            row.countries.length === 0 &&
            row.regions.length === 0 &&
            row.positions.some((p) => isAtPosition(positions, p)),
        ),
        namesCountry: here.some(({ region }) => region === null),
        direction: look(place.lat, place.lon, main),
      };
    })
    .filter(({ direction }) => direction.elevation > 0)
    .sort((a, b) => {
      const [x, y] = [rank(a, today), rank(b, today)];
      const first = x.findIndex((value, index) => value !== y[index]);
      return first < 0 ? 0 : x[first]! - y[first]!;
    });
}

const channels = ({ row }: Reason) => row.tvChannels ?? 0;

/** Lower is better: named country, clear view, recent source, then the number of channels. */
function rank({ reasons, namesCountry, direction }: Suggestion, today: Date): number[] {
  const best = reasons.filter(({ region }) => !namesCountry || region === null);
  return [
    namesCountry ? 0 : 1,
    direction.elevation < LOW_ELEVATION ? 1 : 0,
    best.every(({ row }) => isOld(row.asOf, today)) ? 1 : 0,
    -Math.max(...best.map(channels)),
  ];
}
