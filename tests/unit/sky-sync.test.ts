import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { skyOrbits, spacecraft } from "@/db/schema";
import { heightsOf } from "@/server/sync/heights";
import { packed, type Fleet, type StationPath } from "@/lib/sky/passers";
import { skyData, skyFleets } from "@/server/sky";
import { catchUpSources, dailySources, runSync } from "@/server/sync/run";
import { SourceError } from "@/server/sync/source-error";
import { GPS_URL, readLines, readSatnogs, SATNOGS_URL, STARLINK_URL, STATION_URL, VISUAL_URL } from "@/server/sync/sky";
import { setUpTestDb } from "./test-db";

const ctx = setUpTestDb();
const oem = readFileSync("tests/fixtures/iss-oem.txt", "utf8");
const HEAD = "OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,NORAD_CAT_ID,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT";
const list = (count: number) =>
  [HEAD, ...Array.from({ length: count }, (_, i) => `SAT ${i},1990-001A,2026-12-18T00:00:00.000000,15.1,.001,82,10,20,30,${20000 + i},.00005,0,0`)].join("\n");
const saved = async (source: (typeof skyOrbits.$inferSelect)["source"]) => (await ctx.db.select().from(skyOrbits)).find((row) => row.source === source)?.data;

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T12:30:00Z") }));
afterEach(() => vi.useRealTimers());

test("the station's path is fetched from NASA and kept when the next download is broken", async () => {
  const asked: string[] = [];
  const result = await runSync(ctx.db, "user", "station", undefined, async (url) => (asked.push(url), oem));
  expect(result.ok).toBe(true);
  expect(asked).toEqual([STATION_URL]);
  const path = (await saved("station")) as StationPath;
  expect(new Date(path.start).toISOString()).toBe("2026-12-18T12:00:00.000Z");
  expect(path.points[0]).toHaveLength(7);

  expect(await runSync(ctx.db, "user", "station", undefined, async () => "<html>")).toEqual({ ok: false, error: "format:OEM" });
  expect(await saved("station")).toEqual(path);
});

test("a file that ends in the past is refused", async () => {
  vi.setSystemTime(new Date("2027-02-01T00:00:00Z"));
  expect((await runSync(ctx.db, "user", "station", undefined, async () => oem)).ok).toBe(false);
});

test("bright satellites come from CelesTrak or from an admin's file, and a short list is refused", async () => {
  const refuse = async (url: string) => {
    expect(url).toBe(VISUAL_URL);
    throw new SourceError("http", "522 celestrak.org");
  };
  expect(await runSync(ctx.db, "user", "visual", undefined, refuse)).toEqual({ ok: false, error: "http:522 celestrak.org" });
  // CelesTrak asks not to be asked again soon after an error.
  expect(await runSync(ctx.db, "user", "visual", undefined, refuse)).toEqual({ ok: false, error: "tooSoon" });
  expect(await runSync(ctx.db, "user", "visual", list(5))).toEqual({ ok: false, error: "tooFew:5" });
  expect((await runSync(ctx.db, "user", "visual", list(120))).ok).toBe(true);
  expect(await saved("visual")).toHaveLength(120);
});

test("a fresh deploy asks for both, and a failure waits for the daily run", async () => {
  expect(await catchUpSources(ctx.db)).toEqual(expect.arrayContaining(["station", "visual"]));
  await runSync(ctx.db, "user", "station", undefined, async () => "broken");
  expect(await catchUpSources(ctx.db)).not.toContain("station");
  expect(await dailySources(ctx.db)).toEqual(expect.arrayContaining(["station", "visual", "satnogs", "gps"]));
});

test("a short answer from SatNOGS or the Coast Guard does not replace anything", async () => {
  const asked: string[] = [];
  const short = readFileSync("tests/fixtures/satnogs.json", "utf8");
  expect(await runSync(ctx.db, "user", "satnogs", undefined, async (url) => (asked.push(url), short))).toEqual({ ok: false, error: "tooFew:3" });
  expect(await runSync(ctx.db, "user", "gps", undefined, async (url) => (asked.push(url), "maintenance"))).toEqual({ ok: false, error: "tooFew:0" });
  expect(asked).toEqual([SATNOGS_URL, GPS_URL]);
  expect(await saved("satnogs")).toBeUndefined();
});

test("the browser gets every satellite whose orbit is fresh, with its page and kinds", async () => {
  vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
  const [noaa] = readSatnogs(readFileSync("tests/fixtures/satnogs.json", "utf8")).filter(({ id }) => id === 43013);
  const row = { operator: "Op", orbit: "LLEO/S" };
  await ctx.db.insert(spacecraft).values([
    { ...row, slug: "noaa-20", noradId: 43013, name: "JPSS-1", purpose: "weather" },
    { ...row, slug: "starlink", noradId: null, name: "Starlink", purpose: "communications", members: 9000 },
    { operator: "Op", orbit: "MEO", slug: "usa-251", noradId: 62_000, name: "USA 251", purpose: "navigation" },
  ]);
  const members = Array.from({ length: 90 }, (_, i) => ({ ...noaa!, id: 50_000 + i, name: `STARLINK-${i}` }));
  const old = { ...members[0]!, id: 60_000, line1: noaa!.line1.replace("26361", "26261") };
  const orbit = { prn: 7, at: Date.now(), weekSeconds: 0, eccentricity: 0, inclination: 1, nodeRate: 0, rootOfAxis: 5153, node: 0, perigee: 0, anomaly: 0 };
  await ctx.db.insert(skyOrbits).values([
    { source: "satnogs", data: [noaa, ...members, old, { ...noaa!, id: 61_000, name: "OBJECT F" }, { ...noaa!, id: 62_000, name: "NAVSTAR 70" }] },
    { source: "gps", data: [orbit] },
  ]);

  const sky = await skyData(ctx.db);
  expect(sky.faint).toHaveLength(91);
  expect(sky.faint[0]!.name).toBe("JPSS-1");
  expect(sky.faint.at(-1)!.id).toBe(50_089);
  expect(sky.pages[43013]).toEqual({ slug: "noaa-20", purpose: "weather", kinds: ["weather"], layer: "lowest", group: null });
  expect(sky.pages[50_000]).toMatchObject({ slug: "starlink", kinds: ["telecom", "internet"] });
  expect(sky.pages[-7]).toMatchObject({ slug: null, kinds: ["navigation"], layer: "medium" });
  expect(sky.pages[60_000] ?? sky.pages[61_000]).toBeUndefined();
  expect(sky.pages[62_000]).toBeUndefined(); // the almanac has it already
});

test("every Starlink satellite is saved in short form and handed to the browser with its page", async () => {
  vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
  const [first] = readLines(readFileSync("tests/fixtures/starlink.tle", "utf8"));
  const sum = (line: string) => line.slice(0, 68) + ([...line.slice(0, 68)].reduce((n, c) => n + (c === "-" ? 1 : Number(c) || 0), 0) % 10);
  const file = Array.from({ length: 6000 }, (_, i) => {
    const id = String(70_000 + i);
    return [`STARLINK-${i}`, sum(`1 ${id}${first!.line1.slice(7)}`), sum(`2 ${id}${first!.line2.slice(7)}`)].join("\n");
  }).join("\n");
  const asked: string[] = [];
  expect(await skyFleets(ctx.db)).toBe("[]");
  expect(await runSync(ctx.db, "user", "starlink", undefined, async (url) => (asked.push(url), file))).toEqual({ ok: true, counts: { read: 6000 } });
  expect(await runSync(ctx.db, "user", "starlink", undefined, async () => file.slice(0, 9000))).toMatchObject({ ok: false });
  expect(asked).toEqual([STARLINK_URL]);
  await ctx.db.insert(spacecraft).values({ slug: "starlink", noradId: null, name: "Starlink", operator: "SpaceX", orbit: "LLEO/I", purpose: "communications", members: 6000 });

  // A later sync of the same source puts the height of today in place of the one after launch.
  await ctx.db.insert(spacecraft).values([
    { slug: "oneweb", noradId: null, name: "OneWeb", operator: "OneWeb", orbit: "LLEO/P", perigeeKm: 447, apogeeKm: 470, members: 684 },
    { slug: "other", noradId: 5, name: "Other", operator: "Op", orbit: "HEO", perigeeKm: 650, apogeeKm: 3800 },
  ]);
  await runSync(ctx.db, "user", "starlink", undefined, async () => file);
  const heights = Object.fromEntries((await ctx.db.select().from(spacecraft)).map((row) => [row.slug, [row.orbit, row.perigeeKm, row.apogeeKm]]));
  expect(heights).toEqual({ starlink: ["LLEO/I", ...heightsOf(first!.line2)], oneweb: ["LEO/P", 1200, 1200], other: ["HEO", 650, 3800] });

  const [fleet] = JSON.parse(await skyFleets(ctx.db)) as Fleet[];
  expect(fleet).toMatchObject({ slug: "starlink", kinds: ["telecom", "internet"], layer: "lowest" });
  expect(fleet!.members).toHaveLength(6000);
  expect(fleet!.members[0]).toBe(packed({ ...first!, id: 70_000, name: "STARLINK-0" }));
});

test("the height comes from how fast a satellite goes round", () => {
  // 15.5 times a day is about 420 km up, and once in half a sidereal day is the height of GPS.
  expect(heightsOf("2 25544  51.6000 100.0000 0000000 100.0000 100.0000 15.50000000    00")).toEqual([417, 417]);
  expect(heightsOf("2 25544  51.6000 100.0000 0000000 100.0000 100.0000  2.00560000    00")[0]).toBeCloseTo(20_180, -2);
});
