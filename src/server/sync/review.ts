import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { reviewItems, satellites, transponders } from "@/db/schema";
import { applyChanges, changedFields, loadSatellites } from "../changes";
import { satelliteFrom, slugFor, updateFrom, type Review } from "./plan";

export async function listReviews(db: Db): Promise<Review[]> {
  const rows = await db.select().from(reviewItems).where(eq(reviewItems.dismissed, false)).orderBy(asc(reviewItems.id));
  return rows.map(({ id, kind, data }) => ({ id, kind, data }) as Review);
}

export type Decision = { type: "same"; slug: string } | { type: "new" } | { type: "retired" } | { type: "dismiss" };

/** Carries out an admin's answer to one item. "stale" means that the item or its satellite has changed since. */
export async function decide(db: Db, userId: string, id: string, decision: Decision): Promise<"done" | "stale"> {
  const where = and(eq(reviewItems.id, id), eq(reviewItems.dismissed, false));
  const row = (await db.select().from(reviewItems).where(where))[0];
  if (!row) return "stale";
  const item = { id: row.id, kind: row.kind, data: row.data } as Review;

  if (decision.type === "dismiss") {
    await db.update(reviewItems).set({ dismissed: true }).where(where);
    return "done";
  }

  if (item.kind === "inactive") {
    const before = (await loadSatellites(db, [item.data.slug])).get(item.data.slug);
    if (!before || decision.type !== "retired") return "stale";
    const lockedFields = [...new Set([...before.lockedFields, "status"])].sort();
    await applyChanges(db, userId, "sync", [
      { entity: "satellite", before, after: { ...before, status: "retired", lockedFields } },
    ]);
  } else {
    const { source, candidates } = item.data;
    const [saved, used] = await db.batch([
      db.select().from(satellites),
      db.selectDistinct({ position: transponders.orbitalPosition }).from(transponders),
    ]);
    const positions = new Set([...saved.map((s) => s.orbitalPosition), ...used.map((t) => t.position)]);
    if (saved.some((s) => s.noradId === source.noradId)) return "stale";
    if (decision.type === "same" && candidates.includes(decision.slug)) {
      const before = saved.find((s) => s.slug === decision.slug);
      if (!before || before.noradId !== null) return "stale";
      // The admin has decided what this satellite is, so its number is filled in even if the field is locked.
      const after = { ...updateFrom(before, source, positions), noradId: source.noradId };
      if (changedFields(before, after).length > 0) {
        await applyChanges(db, userId, "sync", [{ entity: "satellite", before, after }]);
      }
    } else if (decision.type === "new") {
      const slug = slugFor(source, new Set(saved.map((s) => s.slug)));
      await applyChanges(db, userId, "sync", [
        { entity: "satellite", before: null, after: satelliteFrom(source, slug, positions) },
      ]);
    } else return "stale";
  }
  await db.delete(reviewItems).where(eq(reviewItems.id, id));
  return "done";
}
