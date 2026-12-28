import { randomUUID } from "node:crypto";
import { and, desc, eq, getTableColumns, gt, isNotNull, notExists, sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import type { Db } from "@/db";
import type { SYNC_SOURCES } from "@/db/options";
import { articles, content, orbits, photos, reviewItems, satellites, skyOrbits, spacecraft, syncRuns, transponders } from "@/db/schema";
import { epochOf, packed } from "@/lib/sky/passers";
import { subjectOf } from "@/lib/spacecraft";
import { COVERAGE_VERSION } from "@/data/coverage";
import { syncCoverage } from "../coverage";
import { applyChanges, insertStatements, isOneOf } from "../changes";
import { ACTIVE_URL, sorted } from "./active";
import { CELESTRAK_URL, readCelestrak } from "./celestrak";
import { GCAT_URLS, readGcat, type GcatFiles } from "./gcat";
import { gnssUrl, readGnss } from "./gnss";
import { measureHeights } from "./heights";
import { planCatalogue } from "./plan";
import { GPS_URL, readGps, readLines, readSatnogs, readStation, readVisual, SATNOGS_URL, STARLINK_URL, STATION_URL, VISUAL_URL } from "./sky";
import { CATALOGUE_VERSION, readSpacecraft } from "./spacecraft";
import { SourceError } from "./source-error";
import { fillArticles, planArticles, readItems, WIKIDATA_URL } from "./wikimedia";

export type SyncSource = (typeof SYNC_SOURCES)[number];
export type SyncRun = typeof syncRuns.$inferSelect;
export type SourceFiles = { gcat: GcatFiles; celestrak: string; published: undefined; wikimedia: undefined; station: undefined; visual: string; satnogs: undefined; gps: undefined; starlink: undefined; gnss: undefined; active: string };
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
const JSON_ROWS = 150;
/** CelesTrak lists about 150 bright satellites. */
const MIN_VISUAL = 30;
/** SatNOGS lists many hundreds, and there are about 30 GPS satellites. */
const MIN_SATNOGS = 100;
const MIN_GPS = 20;
/** More than ten thousand Starlink satellites are in orbit. */
const MIN_STARLINK = 5000;
/** Galileo, GLONASS and BeiDou have about 80 working satellites that move. */
const MIN_GNSS = 40;
/** Far more than ten thousand satellites are active. */
const MIN_ACTIVE = 10_000;
/** An hour of the space station's path. NASA publishes two weeks. */
const MIN_POINTS = 15;

export type Fetcher = (url: string) => Promise<string>;

/** Wikimedia allows more requests to clients that give a contact. Other sources get only a general name. */
export const userAgent = (url: string) =>
  /\.(wikipedia|wikimedia|wikidata)\.org$/.test(new URL(url).hostname)
    ? "Satopedia/1.0 (https://github.com/nos486/satopedia)"
    : "satellite-encyclopedia/1.0 (scheduled update)";

export const fetchText: Fetcher = async (url) => {
  let response: Response;
  try {
    // A redirect means that the address is out of date, which a person has to look at. Hugging Face always sends one.
    const redirect = new URL(url).hostname === "huggingface.co" ? "follow" : "manual";
    response = await fetch(url, { redirect, headers: { "User-Agent": userAgent(url) }, signal: AbortSignal.timeout(90_000) });
  } catch {
    throw new SourceError("network", new URL(url).hostname);
  }
  if (response.status !== 200) throw new SourceError("http", `${response.status} ${new URL(url).hostname}`);
  try {
    if (!new URL(url).pathname.endsWith(".gz")) return await response.text();
    return await new Response(response.body!.pipeThrough(new DecompressionStream("gzip"))).text();
  } catch {
    throw new SourceError("network", new URL(url).hostname);
  }
};

export async function lastRuns(db: Db, source: SyncSource, limit: number): Promise<SyncRun[]> {
  return db.select().from(syncRuns).where(eq(syncRuns.source, source)).orderBy(desc(syncRuns.startedAt)).limit(limit);
}

/** When the source may be asked again, or null when it may be asked now. */
export function nextFetchAt(source: SyncSource, runs: SyncRun[]): number | null {
  if (source !== "celestrak" && source !== "visual") return null;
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
        : source === "wikimedia"
        ? await syncWikimedia(db, fetcher)
        : source === "station"
        ? await syncStation(db, await fetcher(STATION_URL))
        : source === "visual"
        ? await syncList(db, "visual", readVisual((files as string | undefined) ?? (await fetcher(VISUAL_URL))), MIN_VISUAL)
        : source === "satnogs"
        ? await syncList(db, "satnogs", readSatnogs(await fetcher(SATNOGS_URL)), MIN_SATNOGS)
        : source === "gps"
        ? await syncList(db, "gps", readGps(await fetcher(GPS_URL)), MIN_GPS)
        : source === "active"
        ? await syncActive(db, (files as string | undefined) ?? (await fetcher(ACTIVE_URL)))
        : source === "gnss"
        ? await syncList(db, "gnss", readGnss(await fetcher(gnssUrl())), MIN_GNSS)
        : source === "starlink"
        ? await syncList(db, "starlink", readLines(await fetcher(STARLINK_URL)).map(packed), MIN_STARLINK)
        : await syncCelestrak(db, (files as string | undefined) ?? (await fetcher(CELESTRAK_URL)));
    if (source === "gcat" || source === "satnogs" || source === "starlink" || source === "active") await measureHeights(db);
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
  const [saved, positions, items, tuned, written] = await db.batch([
    db.select().from(satellites),
    db.selectDistinct({ position: transponders.orbitalPosition }).from(transponders),
    db.select({ id: reviewItems.id, dismissed: reviewItems.dismissed }).from(reviewItems),
    db.selectDistinct({ slug: transponders.satelliteSlug }).from(transponders),
    db.select({ slug: content.slug }).from(content),
  ]);
  const dismissed = new Set(items.filter((item) => item.dismissed).map((item) => item.id));
  const { changes, reviews, counts } = planCatalogue(
    saved,
    sources,
    positions.map((row) => row.position),
    dismissed,
    new Set([...tuned, ...written].flatMap((row) => row.slug ?? [])),
  );
  await applyChanges(db, userId, "sync", changes);

  const updatedAt = new Date().toISOString();
  const open = items.filter((item) => !item.dismissed).map((item) => item.id);
  await db.batch([
    db.delete(reviewItems).where(isOneOf(reviewItems.id, open)),
    ...insertStatements(db, reviewItems, reviews.map((item) => ({ ...item, dismissed: false, updatedAt }))),
  ]);
  return { ...counts, others: await syncSpacecraft(db, files), version: CATALOGUE_VERSION };
}

/** Inserts many rows in few statements: D1 allows 100 parameters each, and JSON is one. */
function insertAsJson<T extends SQLiteTable>(db: Db, table: T, rows: T["$inferInsert"][]) {
  const keys = Object.keys(getTableColumns(table));
  const values = sql.join(keys.map((key) => sql.raw(`json_extract(value, '$.${key}')`)), sql`, `);
  return Array.from({ length: Math.ceil(rows.length / JSON_ROWS) }, (_, i) => {
    const part = JSON.stringify(rows.slice(i * JSON_ROWS, (i + 1) * JSON_ROWS));
    return db.insert(table).select(sql`SELECT ${values} FROM json_each(${part})`);
  });
}

async function syncSpacecraft(db: Db, files: GcatFiles): Promise<number> {
  const [saved, listed] = await db.batch([
    db.select({ slug: spacecraft.slug, noradId: spacecraft.noradId }).from(spacecraft),
    db.select({ slug: satellites.slug }).from(satellites),
  ]);
  const rows = readSpacecraft(files, saved, new Set(listed.map((row) => row.slug)));
  if (rows.length === 0) return 0; // files without other orbits leave the saved list alone
  await db.batch([db.delete(spacecraft), ...insertAsJson(db, spacecraft, rows)]);
  return rows.length;
}

async function syncWikimedia(db: Db, fetcher: Fetcher) {
  const [geostationary, others] = await db.batch([
    db.select({ name: satellites.nameEn, noradId: satellites.noradId, cosparId: satellites.cosparId }).from(satellites),
    db.select({ name: spacecraft.name, noradId: spacecraft.noradId, cosparId: spacecraft.cosparId }).from(spacecraft),
  ]);
  const subjects = [...geostationary.filter((row) => row.noradId !== null), ...others].map((row) => ({
    ...row,
    subject: subjectOf(row),
  }));
  const items = readItems(await fetcher(WIKIDATA_URL));
  if (items.length === 0) throw new SourceError("tooFew", "0");
  const rows = planArticles(items, subjects, await db.select().from(articles));
  await db.batch([db.delete(articles), ...insertAsJson(db, articles, rows)]);
  return { read: items.length, articles: rows.length, photos: rows.filter((row) => row.photo).length };
}

/** Well within the 200 requests a minute that Wikimedia allows to clients that give a contact. */
const WIKIMEDIA_PACE = { requests: 100, pauseMs: 1_000 };

/** Reads more of the articles that Wikidata pointed to. A refusal ends it until the next run, ten minutes later. */
export async function continueArticles(db: Db, fetcher: Fetcher = fetchText, pace = WIKIMEDIA_PACE): Promise<void> {
  try {
    console.log("articles", await fillArticles(db, fetcher, pace));
  } catch (cause) {
    if (!(cause instanceof SourceError)) throw cause;
    console.warn("articles stopped", cause.message);
  }
}

const PHOTOS_PER_RUN = 40;
/** Originals and scaled pictures of Wikimedia Commons. */
const PHOTO_HOSTS = ["upload.wikimedia.org", "thumb.wikimedia.org"];
const PHOTO_BYTES = 1_500_000; // D1 keeps at most 2 MB in a row

export type PhotoFetcher = (url: string) => Promise<{ type: string; data: Uint8Array } | "refused">;

const fetchPhoto: PhotoFetcher = async (url) => {
  const response = await fetch(url, { headers: { "User-Agent": userAgent(url) }, signal: AbortSignal.timeout(30_000) });
  if (response.status === 404 || response.status === 410) return "refused";
  if (response.status !== 200) throw new SourceError("http", `${response.status} ${new URL(url).hostname}`);
  return { type: response.headers.get("Content-Type")?.split(";")[0] ?? "", data: new Uint8Array(await response.arrayBuffer()) };
};

/** Copies some of the pictures that are still missing. Many short runs spare Wikimedia's servers. */
export async function copyPhotos(db: Db, fetcher: PhotoFetcher = fetchPhoto, pauseMs = 1_500): Promise<number> {
  const missing = await db
    .selectDistinct({ name: articles.photo, url: articles.photoUrl })
    .from(articles)
    .where(and(isNotNull(articles.photoUrl), notExists(db.select().from(photos).where(eq(photos.name, articles.photo)))))
    .orderBy(sql`random()`) // so that one that keeps failing does not hold up the others
    .limit(PHOTOS_PER_RUN);
  let copied = 0;
  for (const { name, url } of missing) {
    if (!name || !url) continue;
    const isCommons = PHOTO_HOSTS.includes(new URL(url).hostname);
    const photo = await (isCommons ? fetcher(url) : Promise.resolve("refused" as const)).catch((cause: unknown) => {
      console.warn("photos stopped", cause instanceof Error ? cause.message : cause);
      return null;
    });
    if (!photo) break; // the next run goes on from here
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    const usable = photo !== "refused" && /^image\/(jpeg|png|webp)$/.test(photo.type) && photo.data.length <= PHOTO_BYTES;
    await db
      .insert(photos)
      .values({ name, type: usable ? photo.type : null, data: usable ? Buffer.from(photo.data) : null })
      .onConflictDoNothing();
    if (usable) copied++;
  }
  return copied;
}

async function syncCelestrak(db: Db, text: string) {
  const rows = [...new Map(readCelestrak(text).map((orbit) => [orbit.noradId, orbit])).values()];
  if (rows.length < MIN_SATELLITES) throw new SourceError("tooFew", String(rows.length));
  await db.batch([db.delete(orbits), ...insertStatements(db, orbits, rows)]);
  return { read: rows.length };
}

/** The one list that has nearly everything: the ring's positions, the Starlinks, and all others that move. */
async function syncActive(db: Db, text: string) {
  const listed = readLines(text);
  // When the job that copies the list stops, its last copy would look like news for ever.
  const old = Date.now() - 3 * 24 * 60 * MINUTE;
  const fresh = listed.filter(({ line1 }) => epochOf(line1) > old).length;
  if (fresh < MIN_ACTIVE) throw new SourceError("tooFew", String(fresh));
  const { ring, starlinks, others } = sorted(listed);
  if (ring.length < MIN_SATELLITES || starlinks.length < MIN_STARLINK) throw new SourceError("tooFew", `${ring.length}/${starlinks.length}`);
  await db.batch([db.delete(orbits), ...insertStatements(db, orbits, ring)]);
  await saveSky(db, "starlink", starlinks.map(packed));
  await saveSky(db, "active", others.map(packed));
  return { read: listed.length, ring: ring.length, starlinks: starlinks.length };
}

type SkySource = (typeof skyOrbits.$inferSelect)["source"];
const saveSky = (db: Db, source: SkySource, data: unknown) =>
  db.insert(skyOrbits).values({ source, data }).onConflictDoUpdate({ target: skyOrbits.source, set: { data } });

async function syncStation(db: Db, text: string) {
  const path = readStation(text, Date.now() - 60 * MINUTE);
  if (path.points.length < MIN_POINTS) throw new SourceError("tooFew", String(path.points.length));
  await saveSky(db, "station", path);
  return { read: path.points.length };
}

/** Replaces a list of orbits, unless the new one is so short that something must be wrong with it. */
async function syncList(db: Db, source: SkySource, rows: unknown[], least: number) {
  if (rows.length < least) throw new SourceError("tooFew", String(rows.length));
  await saveSky(db, source, rows);
  return { read: rows.length };
}

const isLoaded = (run: SyncRun) => run.counts?.version === COVERAGE_VERSION;
/** Whether a run made the list of every orbit the way this version of the site does. */
const hasEveryOrbit = (run: SyncRun) => run.counts?.version === CATALOGUE_VERSION;
const RETRY_PAUSE = 60 * MINUTE;
/** Wikimedia is often busy for a while, so it is tried every hour for longer than the others. */
const WIKIMEDIA_TRIES = 8;
/** More tries an hour after each failure. After the last one the daily run takes over. */
function mayRetry(runs: SyncRun[], tries = 2) {
  const works = runs.findIndex((run) => run.status !== "failed");
  const failures = works === -1 ? runs.length : works;
  return failures === 0 || (failures < tries && runs[0]!.startedAt < Date.now() - RETRY_PAUSE);
}

/** Articles are looked up for the satellites that GCAT listed, so its list comes first. */
const lacksArticles = (gcat: SyncRun[], wikimedia: SyncRun[]) =>
  gcat.some(hasEveryOrbit) && !wikimedia.some((run) => run.status === "ok");

/** What the daily cron run has to do. A first list that failed to load is tried again, up to three times. */
export async function dailySources(db: Db): Promise<SyncSource[]> {
  const [published, gcat, wikimedia, active] = await Promise.all([
    lastRuns(db, "published", 5),
    lastRuns(db, "gcat", 5),
    lastRuns(db, "wikimedia", 5),
    lastRuns(db, "active", 1),
  ]);
  // The list of all active satellites is newer than these two, and holds what they hold.
  const parts = active[0]?.status === "ok" ? [] : (["celestrak", "starlink"] as const);
  return [
    ...(published.some(isLoaded) ? [] : (["published"] as const)),
    ...(gcat.some(hasEveryOrbit) ? [] : (["gcat"] as const)),
    ...(lacksArticles(gcat, wikimedia) ? (["wikimedia"] as const) : []),
    "active",
    ...parts,
    "station",
    "visual",
    "satnogs",
    "gps",
    "gnss",
  ];
}

/** What a fresh deploy still lacks. A source that failed is not asked again every ten minutes. */
export async function catchUpSources(db: Db): Promise<SyncSource[]> {
  const [published, gcat, celestrak, wikimedia, station, visual, satnogs, gps, starlink, gnss, active] = await Promise.all([
    lastRuns(db, "published", 5),
    lastRuns(db, "gcat", 5),
    lastRuns(db, "celestrak", 1),
    lastRuns(db, "wikimedia", WIKIMEDIA_TRIES),
    lastRuns(db, "station", 1),
    lastRuns(db, "visual", 1),
    lastRuns(db, "satnogs", 1),
    lastRuns(db, "gps", 1),
    lastRuns(db, "starlink", 1),
    lastRuns(db, "gnss", 1),
    lastRuns(db, "active", 1),
  ]);
  return [
    ...(published.some(isLoaded) ? [] : (["published"] as const)),
    ...(gcat.some(hasEveryOrbit) || !mayRetry(gcat) ? [] : (["gcat"] as const)),
    ...(active.length > 0 ? [] : (["active"] as const)),
    ...(celestrak.length > 0 ? [] : (["celestrak"] as const)),
    ...(station.length > 0 ? [] : (["station"] as const)),
    ...(visual.length > 0 ? [] : (["visual"] as const)),
    ...(satnogs.length > 0 ? [] : (["satnogs"] as const)),
    ...(gps.length > 0 ? [] : (["gps"] as const)),
    ...(starlink.length > 0 ? [] : (["starlink"] as const)),
    ...(gnss.length > 0 ? [] : (["gnss"] as const)),
    ...(lacksArticles(gcat, wikimedia) && mayRetry(wikimedia, WIKIMEDIA_TRIES) ? (["wikimedia"] as const) : []),
  ];
}

/** For the cron trigger. After three failures in a row, or eight of Wikimedia, it waits for an admin to look. */
export async function runScheduledSync(db: Db, source: SyncSource, fetcher?: Fetcher): Promise<SyncResult | null> {
  const tries = source === "wikimedia" ? WIKIMEDIA_TRIES : 3;
  const recent = await lastRuns(db, source, tries);
  if (recent.length === tries && recent.every((run) => run.status === "failed")) return null;
  return runSync(db, SCHEDULE_USER, source, undefined, fetcher);
}
