import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { orbits, skyOrbits, spacecraft } from "@/db/schema";
import { skyData, skyFleets } from "@/server/sky";
import { ACTIVE_URL } from "@/server/sync/active";
import { dailySources, runSync } from "@/server/sync/run";
import { isLinesFile, isVisualFile } from "@/server/sync/sky";
import { setUpTestDb } from "./test-db";

const ctx = setUpTestDb();
const [, one = "", two = ""] = readFileSync("tests/fixtures/starlink.tle", "utf8").split("\n");
const whole = (line: string) => line.slice(0, 68) + ([...line.slice(0, 68)].reduce((sum, c) => sum + (c === "-" ? 1 : Number(c) || 0), 0) % 10);
/** Three lines for a satellite that goes round this often a day. */
const lines = (id: number, name: string, motion: string, tilt = " 53.0000", epoch = "26361.50000000") => [
  name,
  whole(`${one.slice(0, 2)}${id}${one.slice(7, 18)}${epoch}${one.slice(32)}`),
  whole(`2 ${id} ${tilt} 100.0000 0001000 200.0000 100.0000 ${motion}${two.slice(63)}`),
];
const fill = (from: number, count: number, name: string, motion: string, tilt?: string, epoch?: string) =>
  Array.from({ length: count }, (_, i) => lines(from + i, `${name}${i}`, motion, tilt, epoch)).flat();
const file = (epoch?: string) =>
  [
    ...fill(10_000, 7000, "STARLINK-", "15.30000000", undefined, epoch),
    ...fill(20_000, 120, "RING ", " 1.00270000", "  0.0500", epoch),
    ...fill(30_000, 600, "ONEWEB-", "13.15000000", " 87.9000", epoch),
    ...fill(40_000, 3000, "OBJECT ", "14.80000000", undefined, epoch),
  ].join("\r\n");

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-28T12:00:00Z") }));
afterEach(() => vi.useRealTimers());

test("the list of all active satellites fills the ring, the Starlinks and all others", async () => {
  const low = { operator: "Op", orbit: "LLEO/P", purpose: "communications" as const, perigeeKm: 447, apogeeKm: 470 };
  await ctx.db.insert(spacecraft).values([
    { ...low, slug: "oneweb-fleet", noradId: null, name: "OneWeb", members: 684 },
    { ...low, slug: "kuiper-fleet", noradId: null, name: "Kuiper", members: 452 },
    { ...low, slug: "alone", noradId: 40_005, name: "Alone" },
    { ...low, slug: "unseen", noradId: 5, name: "Unseen" },
  ]);
  const asked: string[] = [];
  const result = await runSync(ctx.db, "user", "active", undefined, async (url) => (asked.push(url), file()));
  expect(result).toEqual({ ok: true, counts: { read: 10_720, ring: 120, starlinks: 7000 } });
  expect(asked).toEqual([ACTIVE_URL]);

  const ring = await ctx.db.select().from(orbits);
  expect(ring).toHaveLength(120);
  expect(Math.abs(ring[0]!.driftDegPerDay)).toBeLessThan(0.02);
  expect(JSON.parse(await skyFleets(ctx.db))[0].members).toHaveLength(7000);

  // Every OneWeb leads to the page of its fleet, and what the site has no page for stays away.
  const sky = await skyData(ctx.db);
  expect(sky.faint).toHaveLength(601);
  expect(sky.pages[30_000]).toMatchObject({ slug: "oneweb-fleet", group: "oneweb", layer: "low" });

  const rows = new Map((await ctx.db.select().from(spacecraft)).map((row) => [row.slug, row]));
  expect(rows.get("oneweb-fleet")).toMatchObject({ orbit: "LEO/P", orbitFrom: "measured" });
  expect(rows.get("oneweb-fleet")!.perigeeKm).toBeGreaterThan(1150);
  expect(rows.get("kuiper-fleet")).toMatchObject({ perigeeKm: 590, orbitFrom: "published" });
  expect(rows.get("alone")).toMatchObject({ orbitFrom: "measured" });
  expect(rows.get("unseen")).toMatchObject({ perigeeKm: 447, orbitFrom: null });

  // From now on the lists that hold only a part of it are left alone.
  const daily = await dailySources(ctx.db);
  expect(daily).toContain("active");
  expect(daily).not.toContain("starlink");
  expect(daily).not.toContain("celestrak");
});

test("a copy that nobody renews any more is refused", async () => {
  expect(await runSync(ctx.db, "user", "active", undefined, async () => file("26340.50000000"))).toEqual({ ok: false, error: "tooFew:0" });
  expect(await ctx.db.select().from(skyOrbits)).toEqual([]);
});

test("a file of lines is told from the lists with columns", () => {
  expect(isLinesFile(file())).toBe(true);
  const list = "OBJECT_NAME,MEAN_MOTION\nA,15.1";
  expect([isLinesFile(list), isVisualFile(list)]).toEqual([false, true]);
});
