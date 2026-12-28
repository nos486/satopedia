import { asc } from "drizzle-orm";
import { COVERAGE, COVERAGE_VERSION } from "@/data/coverage";
import type { Db } from "@/db";
import { coverage } from "@/db/schema";
import { applyChanges, changedFields, loadCoverage, type Change, type Coverage } from "./changes";
import { editedFields, filledFields } from "./satellites";
import type { CoverageFields } from "./validation";

export async function listCoverage(db: Db): Promise<Coverage[]> {
  const rows = await db.select().from(coverage).orderBy(asc(coverage.id));
  return rows.sort((a, b) => a.positions[0]! - b.positions[0]!);
}

export async function getCoverage(db: Db, id: string): Promise<Coverage | null> {
  return (await loadCoverage(db, [id])).get(id) ?? null;
}

export async function createCoverage(
  db: Db,
  userId: string,
  id: string,
  fields: CoverageFields,
): Promise<"created" | "exists"> {
  if (await getCoverage(db, id)) return "exists";
  await applyChanges(db, userId, "create", [
    { entity: "coverage", before: null, after: { id, ...fields, lockedFields: filledFields(fields) } },
  ]);
  return "created";
}

/** Saves an admin's edit and locks what it changed. `unlock` names fields to hand back to sync. */
export async function updateCoverage(
  db: Db,
  userId: string,
  id: string,
  fields: CoverageFields,
  unlock: string[] = [],
): Promise<"saved" | "unchanged" | "missing"> {
  const before = await getCoverage(db, id);
  if (!before) return "missing";
  const after = { ...before, ...fields, lockedFields: editedFields(before, fields, unlock) };
  const { count } = await applyChanges(db, userId, "update", [{ entity: "coverage", before, after }]);
  return count > 0 ? "saved" : "unchanged";
}

/** Brings the rows that come with the site up to date, except for what an admin edited. */
export async function syncCoverage(db: Db, userId: string) {
  const saved = await loadCoverage(db, COVERAGE.map((row) => row.id));
  const changes = COVERAGE.flatMap((row): Change[] => {
    const before = saved.get(row.id) ?? null;
    if (!before) return [{ entity: "coverage", before, after: { ...row, visible: true, lockedFields: [] } }];
    const after: Coverage = { ...before, ...row };
    for (const field of before.lockedFields) Object.assign(after, { [field]: before[field as keyof Coverage] });
    return changedFields(before, after).length > 0 ? [{ entity: "coverage", before, after }] : [];
  });
  await applyChanges(db, userId, "sync", changes);
  const created = changes.filter((change) => !change.before).length;
  return { read: COVERAGE.length, created, updated: changes.length - created, version: COVERAGE_VERSION };
}
