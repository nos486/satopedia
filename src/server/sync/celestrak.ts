import { parse } from "csv-parse/sync";
import type { orbits } from "@/db/schema";
import { SourceError } from "./source-error";

export const CELESTRAK_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=geo&FORMAT=csv";

const COLUMNS = [
  "OBJECT_NAME",
  "EPOCH",
  "MEAN_MOTION",
  "INCLINATION",
  "RA_OF_ASC_NODE",
  "ARG_OF_PERICENTER",
  "MEAN_ANOMALY",
  "NORAD_CAT_ID",
] as const;

export type Orbit = typeof orbits.$inferSelect;

const EARTH_TURNS_PER_DAY = 1.00273790935;

/** Degrees that the Earth has turned from the vernal equinox (GMST), good to far better than 0.01°. */
export function earthAngle(date: Date): number {
  const daysSinceJ2000 = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86_400_000;
  return 280.46061837 + 360.98564736629 * daysSinceJ2000;
}

/** East longitude below the satellite, averaged over the daily figure-of-eight of an inclined orbit. */
export function longitudeAt(
  epoch: Date,
  orbit: { node: number; pericenter: number; meanAnomaly: number },
): number {
  const angle = orbit.node + orbit.pericenter + orbit.meanAnomaly - earthAngle(epoch);
  const wrapped = ((((angle + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 ? 180 : wrapped;
}

export function readCelestrak(text: string): Orbit[] {
  let rows: Record<string, string>[];
  try {
    rows = parse(text, { bom: true, columns: true, skip_empty_lines: true, trim: true });
  } catch {
    throw new SourceError("format", "CSV");
  }
  const first = rows[0];
  if (!first || !COLUMNS.every((column) => column in first)) throw new SourceError("format", "CSV");

  return rows.flatMap((row) => {
    const epoch = new Date(`${row.EPOCH!.replace(/Z$/, "").replace(/(\.\d{3})\d+$/, "$1")}Z`);
    const number = (column: (typeof COLUMNS)[number]) => (row[column] ? Number(row[column]) : NaN);
    const orbit = {
      noradId: number("NORAD_CAT_ID"),
      name: row.OBJECT_NAME!,
      epoch: Number.isNaN(epoch.getTime()) ? "" : epoch.toISOString(),
      longitude: longitudeAt(epoch, {
        node: number("RA_OF_ASC_NODE"),
        pericenter: number("ARG_OF_PERICENTER"),
        meanAnomaly: number("MEAN_ANOMALY"),
      }),
      inclination: number("INCLINATION"),
      driftDegPerDay: (number("MEAN_MOTION") - EARTH_TURNS_PER_DAY) * 360,
    };
    const { name, epoch: at, ...numbers } = orbit;
    return name && at && Object.values(numbers).every(Number.isFinite) ? [orbit] : [];
  });
}
