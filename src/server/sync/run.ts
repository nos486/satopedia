import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { SYNC_SOURCES } from "@/db/options";
import { orbits, reviewItems, satellites, syncRuns, transponders } from "@/db/schema";
import { COVERAGE_VERSION } from "@/data/coverage";
import { syncCoverage } from "../coverage";
import { applyChanges, insertStatements, isOneOf } from "../changes";
import { CELESTRAK_URL, readCelestrak } from "./celestrak";
import { GCAT_URLS, readGcat, type GcatFiles } from "./gcat";
import { planCatalogue } from "./plan";
import { SourceError } from "./source-error";

export type SyncSource = (typeof SYNC_SOURCES)[number];
export type SyncRun = typeof syncRuns.$inferSelect;
export type SourceFiles = { gcat: GcatFiles; celestrak: string; published: undefined };
export type SyncResult = { ok: true; counts: Record<string, number> } | { ok: false; error: string };

/** The author of changes that a scheduled sync makes. */
export const SCHEDULE_USER = "schedule";

const MINUTE = 60_000;
const STUCK_AFTER = 5 * MINUTE;
/** CelesTrak's data changes every two hours, and its policy allows one download per change. */
const CELESTRAK_PAUSE = 120 * MINUTE;
/** After an error CelesTrak asks for at least 15 minutes without requests. */
const ERROR_PAUSE = 15 * MINUTE;
/** A real list is far longer. A shorter one is a broken download. */
const MIN_SATELLITES = 100;

export type Fetcher = (url: string) => Promise<string>;

export const fetchText: Fetcher = async (url) => {
  let response: Response;
  try {
    // A redirect means that the address is out of date, which a person has to look at.
    response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new SourceError("network", new URL(url).hostname);
  }
  if (response.status !== 200) throw new SourceError("http", `${response.status} ${new URL(url).hostname}`);
  try {
    return await response.text();
  } catch {
    throw new SourceError("network", new URL(url).hostname);
  }
};

export async function lastRuns(db: Db, source: SyncSource, limit: number): Promise<SyncRun[]> {
  return db.select().from(syncRuns).where(eq(syncRuns.source, source)).orderBy(desc(syncRuns.startedAt)).limit(limit);
}

/** When the source may be asked again, or null when it may be asked now. */
export function nextFetchAt(source: SyncSource, runs: SyncRun[]): number | null {
  if (source !== "celestrak") return null;
  const last = runs.find((run) => run.fetched && run.status !== "running");
  if (!last) return null;
  const at = last.startedAt + (last.status === "ok" ? CELESTRAK_PAUSE : ERROR_PAUSE);
  return at > Date.now() ? at : null;
}

/** Reads a source, or the files an admin uploaded in its place, and saves what changed. */
export async function runSync<S extends SyncSource>(
  db: Db,
  userId: string,
  source: S,
  files?: SourceFiles[S],
  fetcher: Fetcher = fetchText,
): Promise<SyncResult> {
  if (!files && nextFetchAt(source, await lastRuns(db, source, 5))) return { ok: false, error: "tooSoon" };

  const id = randomUUID();
  const startedAt = Date.now();
  // One statement, so that two clicks cannot both start.
  const running = and(
    eq(syncRuns.source, source),
    eq(syncRuns.status, "running"),
    gt(syncRuns.startedAt, startedAt - STUCK_AFTER),
  );
  await db.run(sql`
    INSERT INTO ${syncRuns} (id, source, started_at, status, fetched)
    SELECT ${id}, ${source}, ${startedAt}, 'running', ${files ? 0 : 1}
    WHERE NOT EXISTS (SELECT 1 FROM ${syncRuns} WHERE ${running})`);
  if ((await db.$count(syncRuns, eq(syncRuns.id, id))) === 0) return { ok: false, error: "running" };

  const finish = (values: Partial<SyncRun>) =>
    db.update(syncRuns).set({ finishedAt: Date.now(), ...values }).where(eq(syncRuns.id, id));
  try {
    const counts =
      source === "published"
        ? await syncCoverage(db, userId)
        : source === "gcat"
        ? await syncGcat(db, userId, (files as GcatFiles | undefined) ?? (await fetchGcat(fetcher)))
        : await syncCelestrak(db, (files as string | undefined) ?? (await fetcher(CELESTRAK_URL)));
    await finish({ status: "ok", counts });
    return { ok: true, counts };
  } catch (cause) {
    const error = cause instanceof SourceError ? `${cause.problem}:${cause.detail}` : "internal";
    if (error === "internal") console.error(`${source} sync failed`, cause);
    await finish({ status: "failed", error });
    return { ok: false, error };
  }
}

async function fetchGcat(fetcher: Fetcher): Promise<GcatFiles> {
  // One after the other: the site is run by one person.
  const active = await fetcher(GCAT_URLS.active);
  const geotab = await fetcher(GCAT_URLS.geotab);
  const orgs = await fetcher(GCAT_URLS.orgs);
  return { active, geotab, orgs };
}

async function syncGcat(db: Db, userId: string, files: GcatFiles) {
  const sources = readGcat(files);
  if (sources.length < MIN_SATELLITES) throw new SourceError("tooFew", String(sources.length));
  const [saved, positions, items] = await db.batch([
    db.select().from(satellites),
    db.selectDistinct({ position: transponders.orbitalPosition }).from(transponders),
    db.select({ id: reviewItems.id, dismissed: reviewItems.dismissed }).from(reviewItems),
  ]);
  const dismissed = new Set(items.filter((item) => item.dismissed).map((item) => item.id));
  const { changes, reviews, counts } = planCatalogue(saved, sources, positions.map((row) => row.position), dismissed);
  await applyChanges(db, userId, "sync", changes);

  const updatedAt = new Date().toISOString();
  const open = items.filter((item) => !item.dismissed).map((item) => item.id);
  await db.batch([
    db.delete(reviewItems).where(isOneOf(reviewItems.id, open)),
    ...insertStatements(db, reviewItems, reviews.map((item) => ({ ...item, dismissed: false, updatedAt }))),
  ]);
  return counts;
}

async function syncCelestrak(db: Db, text: string) {
  const rows = [...new Map(readCelestrak(text).map((orbit) => [orbit.noradId, orbit])).values()];
  if (rows.length < MIN_SATELLITES) throw new SourceError("tooFew", String(rows.length));
  await db.batch([db.delete(orbits), ...insertStatements(db, orbits, rows)]);
  return { read: rows.length };
}

const isLoaded = (run: SyncRun) => run.counts?.version === COVERAGE_VERSION;

/** What the daily cron run has to do. A first list that failed to load is tried again, up to three times. */
export async function dailySources(db: Db): Promise<SyncSource[]> {
  const [published, gcat] = await Promise.all([lastRuns(db, "published", 5), lastRuns(db, "gcat", 5)]);
  return [
    ...(published.some(isLoaded) ? [] : (["published"] as const)),
    ...(gcat.some((run) => run.status === "ok") ? [] : (["gcat"] as const)),
    "celestrak",
  ];
}

/** What a fresh deploy still lacks: the rows that come with it, and sources that were never asked. */
export async function catchUpSources(db: Db): Promise<SyncSource[]> {
  const runs = await Promise.all(SYNC_SOURCES.map(async (source) => ({ source, runs: await lastRuns(db, source, 5) })));
  return runs
    .filter(({ source, runs }) => (source === "published" ? !runs.some(isLoaded) : runs.length === 0))
    .map(({ source }) => source);
}

/** For the cron trigger. After three failures in a row it waits for an admin to look. */
export async function runScheduledSync(db: Db, source: SyncSource, fetcher?: Fetcher): Promise<SyncResult | null> {
  const recent = await lastRuns(db, source, 3);
  if (recent.length === 3 && recent.every((run) => run.status === "failed")) return null;
  return runSync(db, SCHEDULE_USER, source, undefined, fetcher);
}
