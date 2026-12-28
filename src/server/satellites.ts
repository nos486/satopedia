import { and, asc, eq, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { satellites, transponders } from "@/db/schema";
import { applyChanges, changedFields, loadSatellites, type Satellite } from "./changes";
import type { SatelliteFields } from "./validation";

export function likePattern(search: string): string {
  return `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
}

export function listSatellites(db: Db, search = ""): Promise<Satellite[]> {
  const pattern = likePattern(search);
  const matches = (column: typeof satellites.nameEn | typeof satellites.nameFa | typeof satellites.operator) =>
    sql`${column} LIKE ${pattern} ESCAPE '\\'`;
  return db
    .select()
    .from(satellites)
    .where(
      search.trim()
        ? or(
            matches(satellites.nameEn),
            matches(satellites.nameFa),
            matches(satellites.operator),
            Number.isFinite(Number(search)) ? eq(satellites.orbitalPosition, Number(search)) : undefined,
          )
        : undefined,
    )
    .orderBy(asc(satellites.orbitalPosition), asc(satellites.nameEn));
}

export async function getSatellite(db: Db, slug: string): Promise<Satellite | null> {
  return (await loadSatellites(db, [slug])).get(slug) ?? null;
}

/** One NORAD number belongs to one satellite. */
async function noradTaken(db: Db, noradId: number | null, slug: string): Promise<boolean> {
  if (noradId === null) return false;
  return (await db.$count(satellites, and(eq(satellites.noradId, noradId), ne(satellites.slug, slug)))) > 0;
}

/** Fields that an admin typed something into; sync must not overwrite these. */
export const filledFields = (fields: object) =>
  Object.entries(fields)
    .filter(([, value]) => value !== null && !(Array.isArray(value) && value.length === 0))
    .map(([key]) => key)
    .sort();

/** The fields that stay locked once an admin saves `fields`. */
export function editedFields(before: { lockedFields: string[] }, fields: object, unlock: string[]): string[] {
  const kept = before.lockedFields.filter((field) => !unlock.includes(field));
  return [...new Set([...kept, ...changedFields(before, { ...before, ...fields })])].sort();
}

export async function createSatellite(
  db: Db,
  userId: string,
  slug: string,
  fields: SatelliteFields,
): Promise<"created" | "exists" | "noradTaken"> {
  if (await getSatellite(db, slug)) return "exists";
  if (await noradTaken(db, fields.noradId, slug)) return "noradTaken";
  await applyChanges(db, userId, "create", [
    { entity: "satellite", before: null, after: { slug, ...fields, lockedFields: filledFields(fields) } },
  ]);
  return "created";
}

/** Saves an admin's edit and locks what it changed. `unlock` names fields to hand back to sync. */
export async function updateSatellite(
  db: Db,
  userId: string,
  slug: string,
  fields: SatelliteFields,
  unlock: string[] = [],
): Promise<"saved" | "unchanged" | "missing" | "noradTaken"> {
  const before = await getSatellite(db, slug);
  if (!before) return "missing";
  if (fields.noradId !== before.noradId && (await noradTaken(db, fields.noradId, slug))) return "noradTaken";
  const lockedFields = editedFields(before, fields, unlock);
  const { count } = await applyChanges(db, userId, "update", [
    { entity: "satellite", before, after: { ...before, ...fields, lockedFields } },
  ]);
  return count > 0 ? "saved" : "unchanged";
}

/** Deletes a satellite that no transponder belongs to. History can bring it back. */
export async function deleteSatellite(db: Db, userId: string, slug: string): Promise<"deleted" | "missing" | "inUse"> {
  const before = await getSatellite(db, slug);
  if (!before) return "missing";
  if ((await db.$count(transponders, eq(transponders.satelliteSlug, slug))) > 0) return "inUse";
  await applyChanges(db, userId, "delete", [{ entity: "satellite", before, after: null }]);
  return "deleted";
}
