import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { skyOrbits } from "@/db/schema";
import type { StationPath } from "@/lib/sky/passers";
import { catchUpSources, dailySources, runSync } from "@/server/sync/run";
import { SourceError } from "@/server/sync/source-error";
import { GPS_URL, SATNOGS_URL, STATION_URL, VISUAL_URL } from "@/server/sync/sky";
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
