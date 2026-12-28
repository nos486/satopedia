import { and, asc, eq, isNotNull, ne, notLike, sql } from "drizzle-orm";
import { stringify } from "csv-stringify/sync";
import type { Db } from "@/db";
import { articles, content, coverage, orbits, photos, reviewItems, satellites, spacecraft } from "@/db/schema";
import { applyChanges, loadTransponders, type Change, type Satellite } from "./changes";
import { isAtPosition } from "@/lib/coverage";
import { isForCommunications } from "@/lib/satellites";
import { UPLOAD_PREFIX } from "./content";
import { compare, distance, identityOf } from "./sync/identity";

/** Details that no openly licensed source gives for every satellite. */
export const GAP_FIELDS = ["nameFa", "bands", "launchDate", "noradId", "purpose", "manufacturer", "launchMassKg"] as const;
export type GapField = (typeof GAP_FIELDS)[number];

const COVERAGE_GAP_COLUMNS = ["area_en", "area_fa", "countries", "regions", "tv_channels", "hd_channels", "homes_millions", "networks", "platforms", "source", "source_url", "as_of"];

const isEmpty = (value: unknown) => value === null || (Array.isArray(value) && value.length === 0);

export function countGaps(rows: Satellite[]): Record<GapField, number> {
  return Object.fromEntries(
    GAP_FIELDS.map((field) => [field, rows.filter((row) => isEmpty(row[field])).length]),
  ) as Record<GapField, number>;
}

const GAP_COLUMNS = {
  name_fa: "nameFa",
  bands: "bands",
  launch_date: "launchDate",
  norad_id: "noradId",
  purpose: "purpose",
  manufacturer: "manufacturer",
  launch_mass_kg: "launchMassKg",
} as const satisfies Record<string, GapField>;

/** A CSV of the satellites that lack something, ready to fill in and import. */
export async function gapsCsv(db: Db): Promise<string> {
  const rows = await db.select().from(satellites).orderBy(asc(satellites.orbitalPosition), asc(satellites.slug));
  const fields = Object.values(GAP_COLUMNS);
  return stringify(
    [
      ["slug", "name_en", "operator", "orbital_position", ...Object.keys(GAP_COLUMNS)],
      ...rows
        .filter((row) => row.status !== "retired" && fields.some((field) => isEmpty(row[field])))
        .map((row) => [
          row.slug,
          row.nameEn,
          row.operator,
          row.orbitalPosition,
          ...fields.map((field) => (field === "bands" ? row.bands.join(";") : row[field])),
        ]),
    ],
    { bom: true },
  );
}

/** Positions of communications satellites for which no source of channels and viewers is saved. */
export async function findUncovered(db: Db): Promise<{ position: number; satellites: string[] }[]> {
  const [rows, covered] = await db.batch([
    db.select().from(satellites).where(ne(satellites.status, "retired")).orderBy(asc(satellites.orbitalPosition)),
    db.select({ positions: coverage.positions }).from(coverage),
  ]);
  const uncovered = rows.filter(
    (row) => isForCommunications(row) && !covered.some(({ positions }) => isAtPosition(positions, row.orbitalPosition)),
  );
  return [...Map.groupBy(uncovered, (row) => row.orbitalPosition)].map(([position, group]) => ({
    position,
    satellites: group.map((row) => row.nameEn),
  }));
}

/** A CSV of those positions, ready to fill in and import. */
export async function coverageGapsCsv(db: Db): Promise<string> {
  const rows = await findUncovered(db);
  return stringify(
    [
      ["id", "positions", "satellites", ...COVERAGE_GAP_COLUMNS],
      ...rows.map(({ position, satellites: names }) => [
        `position-${String(Math.abs(position)).replace(".", "-")}${position < 0 ? "w" : "e"}`,
        position,
        names.join("; "),
        ...COVERAGE_GAP_COLUMNS.map(() => ""),
      ]),
    ],
    { bom: true },
  );
}

/** Pairs of saved satellites that are, or may be, the same one. */
export function findDuplicates(rows: Satellite[]): [Satellite, Satellite][] {
  const known = rows.map((row) => ({ row, identity: identityOf(row) }));
  return known.flatMap((a, i) =>
    known
      .slice(i + 1)
      .filter((b) => compare(a.identity, b.identity) !== "different")
      .map((b): [Satellite, Satellite] => [a.row, b.row]),
  );
}

const DISAGREES_DEG = 0.5;

/** Satellites whose saved position is not where CelesTrak measures them. */
export async function findMisplaced(db: Db) {
  const rows = await db
    .select({ satellite: satellites, longitude: orbits.longitude, drift: orbits.driftDegPerDay, epoch: orbits.epoch })
    .from(satellites)
    .innerJoin(orbits, eq(orbits.noradId, satellites.noradId))
    .where(and(isNotNull(satellites.noradId), ne(satellites.status, "retired")))
    .orderBy(asc(satellites.orbitalPosition));
  return rows.filter((row) => distance(row.satellite.orbitalPosition, row.longitude) > DISAGREES_DEG);
}

export type ClearScope = "transponders" | "everything";

/** Removes data so that an admin can start again. History keeps every row and can bring it back. */
export async function clearData(db: Db, userId: string, scope: ClearScope): Promise<number> {
  const changes: Change[] = (await loadTransponders(db, sql`1`)).map((before) => ({
    entity: "transponder",
    before,
    after: null,
  }));
  if (scope === "everything") {
    const rows = await db.select().from(satellites);
    changes.push(...rows.map((before): Change => ({ entity: "satellite", before, after: null })));
    const covered = await db.select().from(coverage);
    changes.push(...covered.map((before): Change => ({ entity: "coverage", before, after: null })));
    const written = await db.select().from(content);
    changes.push(...written.map((before): Change => ({ entity: "content", before, after: null })));
  }
  const { count } = await applyChanges(db, userId, "clear", changes);
  if (scope === "everything") {
    // These are copies of outside sources, which the next update brings back. Uploads stay for undo.
    await db.batch([
      db.delete(reviewItems),
      db.delete(spacecraft),
      db.delete(articles),
      db.delete(photos).where(notLike(photos.name, `${UPLOAD_PREFIX}%`)),
    ]);
  }
  return count;
}
