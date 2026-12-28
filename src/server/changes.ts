import { randomUUID } from "node:crypto";
import { getTableColumns, inArray, sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { AnySQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import type { Db } from "@/db";
import { auditLog, channels, content, coverage, satellites, transponders } from "@/db/schema";

export type Satellite = typeof satellites.$inferSelect;
export type Coverage = typeof coverage.$inferSelect;
export type Content = typeof content.$inferSelect;
export type Channel = Omit<typeof channels.$inferSelect, "transponderId">;
export type Transponder = typeof transponders.$inferSelect & { channels: Channel[] };
export type AuditEntry = typeof auditLog.$inferSelect;
export type AuditAction = AuditEntry["action"];

export type Change =
  | { entity: "satellite"; before: Satellite | null; after: Satellite | null }
  | { entity: "transponder"; before: Transponder | null; after: Transponder | null }
  | { entity: "coverage"; before: Coverage | null; after: Coverage | null }
  | { entity: "content"; before: Content | null; after: Content | null };

type Snapshot = Record<string, unknown>;

export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function changedFields(before: object | null, after: object | null): string[] {
  const a = (before ?? {}) as Snapshot;
  const b = (after ?? {}) as Snapshot;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => !sameValue(a[key], b[key]));
}

/** `column IN (values)` without D1's limit of 100 parameters. */
export const isOneOf = (column: AnySQLiteColumn, values: readonly (string | number)[]): SQL =>
  sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(values)}))`;

const MAX_PARAMETERS = 100; // per D1 statement

export function insertStatements<T extends SQLiteTable>(
  db: Db,
  table: T,
  rows: T["$inferInsert"][],
  replaceOn?: AnySQLiteColumn,
): BatchItem<"sqlite">[] {
  const columns = getTableColumns(table);
  const perStatement = Math.floor(MAX_PARAMETERS / Object.keys(columns).length);
  const statements: BatchItem<"sqlite">[] = [];
  for (let i = 0; i < rows.length; i += perStatement) {
    const insert = db.insert(table).values(rows.slice(i, i + perStatement));
    if (!replaceOn) {
      statements.push(insert);
      continue;
    }
    const set = Object.fromEntries(
      Object.entries(columns)
        .filter(([, column]) => column !== replaceOn)
        .map(([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`]),
    );
    statements.push(insert.onConflictDoUpdate({ target: replaceOn, set: set as never }));
  }
  return statements;
}

/** Saves the changes and their history together: either all of it is written or none. */
export async function applyChanges(
  db: Db,
  userId: string,
  action: AuditAction,
  requested: Change[],
): Promise<{ batchId: string; count: number }> {
  const changes = requested.filter((c) => changedFields(c.before, c.after).length > 0);
  const batchId = randomUUID();
  if (changes.length === 0) return { batchId, count: 0 };

  const at = new Date().toISOString();
  const statements: BatchItem<"sqlite">[] = [];

  const savedSatellites = changes.flatMap((c) => (c.entity === "satellite" && c.after ? [c.after] : []));
  statements.push(...insertStatements(db, satellites, savedSatellites, satellites.slug));

  const savedCoverage = changes.flatMap((c) => (c.entity === "coverage" && c.after ? [c.after] : []));
  statements.push(...insertStatements(db, coverage, savedCoverage, coverage.id));

  const savedContent = changes.flatMap((c) => (c.entity === "content" && c.after ? [c.after] : []));
  statements.push(...insertStatements(db, content, savedContent, content.slug));

  const transponderChanges = changes.filter((c) => c.entity === "transponder");
  const savedTransponders = transponderChanges.flatMap((c) => (c.after ? [c.after] : []));
  const transponderRows = savedTransponders.map(({ channels: _channels, ...row }) => row);
  statements.push(...insertStatements(db, transponders, transponderRows, transponders.id));

  const withNewChannels = transponderChanges.flatMap((c) =>
    c.after && !sameValue(c.before?.channels ?? [], c.after.channels) ? [c.after] : [],
  );
  if (withNewChannels.length > 0) {
    statements.push(
      db.delete(channels).where(isOneOf(channels.transponderId, withNewChannels.map((t) => t.id))),
      ...insertStatements(
        db,
        channels,
        withNewChannels.flatMap((t) => t.channels.map((channel) => ({ ...channel, transponderId: t.id }))),
      ),
    );
  }

  const deleted = (entity: Change["entity"]) =>
    changes.flatMap((c) => (c.entity === entity && c.before && !c.after ? [entityId(c)] : []));
  const deletedTransponders = deleted("transponder");
  if (deletedTransponders.length > 0) {
    statements.push(db.delete(transponders).where(isOneOf(transponders.id, deletedTransponders)));
  }
  const deletedSatellites = deleted("satellite");
  if (deletedSatellites.length > 0) {
    statements.push(db.delete(satellites).where(isOneOf(satellites.slug, deletedSatellites)));
  }

  const deletedCoverage = deleted("coverage");
  if (deletedCoverage.length > 0) {
    statements.push(db.delete(coverage).where(isOneOf(coverage.id, deletedCoverage)));
  }
  const deletedContent = deleted("content");
  if (deletedContent.length > 0) {
    statements.push(db.delete(content).where(isOneOf(content.slug, deletedContent)));
  }

  statements.push(
    ...insertStatements(
      db,
      auditLog,
      changes.map((c) => ({
        id: randomUUID(),
        batchId,
        userId,
        at,
        action,
        entity: c.entity,
        entityId: entityId(c),
        before: c.before,
        after: c.after,
      })),
    ),
  );

  await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
  return { batchId, count: changes.length };
}

function entityId(change: Change): string {
  if (change.entity === "satellite" || change.entity === "content") return (change.after ?? change.before)!.slug;
  return (change.after ?? change.before)!.id;
}

export async function loadSatellites(db: Db, slugs: string[]): Promise<Map<string, Satellite>> {
  const rows = await db.select().from(satellites).where(isOneOf(satellites.slug, slugs));
  return new Map(rows.map((row) => [row.slug, row]));
}

export async function loadCoverage(db: Db, ids: string[]): Promise<Map<string, Coverage>> {
  const rows = await db.select().from(coverage).where(isOneOf(coverage.id, ids));
  return new Map(rows.map((row) => [row.id, row]));
}

export async function loadContent(db: Db, slugs: string[]): Promise<Map<string, Content>> {
  const rows = await db.select().from(content).where(isOneOf(content.slug, slugs));
  return new Map(rows.map((row) => [row.slug, row]));
}

export async function loadTransponders(db: Db, where: SQL | undefined): Promise<Transponder[]> {
  const [rows, channelRows] = await db.batch([
    db.select().from(transponders).where(where),
    db
      .select()
      .from(channels)
      .where(inArray(channels.transponderId, db.select({ id: transponders.id }).from(transponders).where(where)))
      .orderBy(sql`${channels}.rowid`),
  ]);
  const byTransponder = Map.groupBy(channelRows, (c) => c.transponderId);
  return rows.map((row) => ({
    ...row,
    channels: (byTransponder.get(row.id) ?? []).map(({ transponderId: _id, ...channel }) => channel),
  }));
}

/** What the row should become when one history entry is undone, or null when later edits are in the way. */
function planRevert(entry: AuditEntry, current: Snapshot | null): { after: Snapshot | null } | null {
  const before = entry.before as Snapshot | null;
  const after = entry.after as Snapshot | null;
  if (!before) return current && changedFields(current, after).length === 0 ? { after: null } : null;
  if (!after) return current ? null : { after: before };
  if (!current) return null;

  const fields = changedFields(before, after).filter((field) => field !== "lockedFields");
  if (!fields.every((field) => sameValue(current[field], after[field]))) return null;
  const restored: Snapshot = { ...current };
  for (const field of fields) restored[field] = before[field];

  if (entry.entity === "satellite" || entry.entity === "coverage") {
    const [was, became, now] = [before, after, current].map((s) => s.lockedFields as string[]) as [
      string[],
      string[],
      string[],
    ];
    const added = became.filter((f) => !was.includes(f));
    const removed = was.filter((f) => !became.includes(f));
    restored.lockedFields = [...new Set([...now.filter((f) => !added.includes(f)), ...removed])];
  }
  return { after: restored };
}

/** Undoes history entries. Rows that were edited again since then are left alone and counted as skipped. */
export async function revertEntries(
  db: Db,
  userId: string,
  where: SQL,
): Promise<{ reverted: number; skipped: number }> {
  const entries = await db.select().from(auditLog).where(where);
  const idsOf = (entity: Change["entity"]) => entries.filter((e) => e.entity === entity).map((e) => e.entityId);

  const currentTransponders = new Map(
    (await loadTransponders(db, isOneOf(transponders.id, idsOf("transponder")))).map((t) => [t.id, t]),
  );
  const wantedSlugs = entries.flatMap((e) => {
    const slug = (e.before as Partial<Transponder> | null)?.satelliteSlug;
    return e.entity === "transponder" && slug ? [slug] : [];
  });
  const currentSatellites = await loadSatellites(db, [...idsOf("satellite"), ...wantedSlugs]);
  const currentCoverage = await loadCoverage(db, idsOf("coverage"));
  const currentContent = await loadContent(db, idsOf("content"));
  const slugsInUse = new Set(
    (
      await db
        .selectDistinct({ slug: transponders.satelliteSlug })
        .from(transponders)
        .where(isOneOf(transponders.satelliteSlug, idsOf("satellite")))
    ).map((row) => row.slug),
  );

  const changes: Change[] = [];
  const restoredSlugs = new Set<string>();
  // Satellites first: a transponder can come back once its satellite does.
  for (const entry of entries.sort((a, b) => a.entity.localeCompare(b.entity))) {
    const current =
      { satellite: currentSatellites, transponder: currentTransponders, coverage: currentCoverage, content: currentContent }[
        entry.entity
      ].get(entry.entityId) ?? null;
    const plan = planRevert(entry, current);
    if (!plan) continue;
    if (entry.entity === "coverage") {
      changes.push({ entity: "coverage", before: current as Coverage | null, after: plan.after as Coverage | null });
    } else if (entry.entity === "content") {
      changes.push({ entity: "content", before: current as Content | null, after: plan.after as Content | null });
    } else if (entry.entity === "satellite") {
      if (!plan.after && slugsInUse.has(entry.entityId)) continue;
      if (plan.after) restoredSlugs.add(entry.entityId);
      changes.push({ entity: "satellite", before: current as Satellite | null, after: plan.after as Satellite | null });
    } else {
      const after = plan.after as Transponder | null;
      if (after?.satelliteSlug && !currentSatellites.has(after.satelliteSlug) && !restoredSlugs.has(after.satelliteSlug)) {
        // The satellite is only looked up when this entry changes it.
        const unchanged = after.satelliteSlug === (current as Transponder | null)?.satelliteSlug;
        if (!unchanged) continue;
      }
      changes.push({ entity: "transponder", before: current as Transponder | null, after });
    }
  }

  const { count } = await applyChanges(db, userId, "revert", changes);
  return { reverted: count, skipped: entries.length - count };
}
