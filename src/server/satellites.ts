import { asc, eq, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { satellites } from "@/db/schema";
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

/** Fields that an admin typed something into; sync must not overwrite these. */
const filledFields = (fields: SatelliteFields) =>
  Object.entries(fields)
    .filter(([, value]) => value !== null && !(Array.isArray(value) && value.length === 0))
    .map(([key]) => key)
    .sort();

export async function createSatellite(
  db: Db,
  userId: string,
  slug: string,
  fields: SatelliteFields,
): Promise<"created" | "exists"> {
  if (await getSatellite(db, slug)) return "exists";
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
): Promise<"saved" | "unchanged" | "missing"> {
  const before = await getSatellite(db, slug);
  if (!before) return "missing";
  const edited = changedFields(before, { ...before, ...fields });
  const kept = before.lockedFields.filter((field) => !unlock.includes(field));
  const lockedFields = [...new Set([...kept, ...edited])].sort();
  const { count } = await applyChanges(db, userId, "update", [
    { entity: "satellite", before, after: { ...before, ...fields, lockedFields } },
  ]);
  return count > 0 ? "saved" : "unchanged";
}
