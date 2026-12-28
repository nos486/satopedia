import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { COVERAGE } from "../../src/data/coverage";
import { auditLog, coverage, syncRuns } from "../../src/db/schema";
import { formatNetwork, isAtPosition, parseNetwork } from "../../src/lib/coverage";
import { countryName, ownerName } from "../../src/lib/country";
import { clearData, coverageGapsCsv, findUncovered } from "../../src/server/catalogue";
import { revertEntries } from "../../src/server/changes";
import { createCoverage, getCoverage, listCoverage, updateCoverage } from "../../src/server/coverage";
import { exportCoverage, planImport, runImport } from "../../src/server/csv";
import { createSatellite } from "../../src/server/satellites";
import { catchUpSources, dailySources, runScheduledSync, runSync } from "../../src/server/sync/run";
import { coverageFields, satelliteFields, slugSchema } from "../../src/server/validation";
import { setUpTestDb } from "./test-db";

const t = setUpTestDb();
const USER = "admin";
const satellite = (position: number) =>
  satelliteFields.parse({
    nameEn: `Sat ${position}`, operator: "Op", orbitalPosition: position, bands: [], status: "active",
    confidence: "secondary", sourceName: "Test",
  });

test("every bundled row is valid, has its own id and names a source", () => {
  expect(new Set(COVERAGE.map((row) => row.id)).size).toBe(COVERAGE.length);
  for (const { id, ...row } of COVERAGE) {
    expect(slugSchema.safeParse(id).success, id).toBe(true);
    expect(coverageFields.parse({ ...row, visible: true }), id).toEqual({ ...row, visible: true });
    expect(row.sourceUrl, id).toMatch(/^https:/);
    for (const code of [...row.countries, ...row.networks.flatMap((n) => n.country ?? [])]) {
      expect(countryName(code, "en"), `${id} ${code}`).not.toBe(code);
    }
  }
});

test("owners get a name in both languages from GCAT's codes", () => {
  expect(ownerName("UK", "en")).toBe("United Kingdom");
  expect(ownerName("TR", "fa")).toBe("ترکیه");
  expect(ownerName("I-ARAB", "fa")).toBe("Arabsat");
  expect(ownerName("???", "en")).toBe("???");
});

test("neighbouring positions are not mixed up, also across 180°", () => {
  expect(isAtPosition([52], 52.5)).toBe(false);
  expect(isAtPosition([19.2], 19.1)).toBe(true);
  expect(isAtPosition([180], -179.9)).toBe(true);
});

test("networks survive being written as text", () => {
  for (const text of ["TRT 1", "TRT 1 | TR", "TRT 1 |  | https://example.com/a"]) {
    expect(formatNetwork(parseNetwork(text))).toBe(text);
  }
});

test("a sync loads the rows once and keeps what an admin edited", async () => {
  expect(await runSync(t.db, USER, "published")).toMatchObject({ ok: true, counts: { created: COVERAGE.length } });
  const before = (await getCoverage(t.db, "42e"))!;
  const { id: _id, lockedFields: _locked, ...fields } = before;
  expect(await updateCoverage(t.db, USER, "42e", { ...fields, tvChannels: 1, visible: false })).toBe("saved");
  expect(await runSync(t.db, USER, "published")).toMatchObject({ ok: true, counts: { created: 0, updated: 0 } });
  expect(await getCoverage(t.db, "42e")).toMatchObject({ tvChannels: 1, visible: false, lockedFields: ["tvChannels", "visible"] });

  await updateCoverage(t.db, USER, "42e", { ...fields, tvChannels: 1, visible: false }, ["tvChannels"]);
  await runSync(t.db, USER, "published");
  expect(await getCoverage(t.db, "42e")).toMatchObject({ tvChannels: before.tvChannels, visible: false });
});

test("the daily run fills a new site and then only asks the sources that change", async () => {
  expect(await dailySources(t.db)).toEqual(["published", "gcat", "active", "celestrak", "starlink", "station", "visual", "satnogs", "gps", "gnss"]);
  await runScheduledSync(t.db, "published");
  expect(await dailySources(t.db)).toEqual(["gcat", "active", "celestrak", "starlink", "station", "visual", "satnogs", "gps", "gnss"]);
});

test("after a deploy each source is asked once, whether it answers or not", async () => {
  expect(await catchUpSources(t.db)).toEqual(["published", "gcat", "active", "celestrak", "station", "visual", "satnogs", "gps", "starlink", "gnss"]);
  await runScheduledSync(t.db, "published");
  await runScheduledSync(t.db, "gcat", () => Promise.reject(new Error("offline")));
  expect(await catchUpSources(t.db)).toEqual(["active", "celestrak", "station", "visual", "satnogs", "gps", "starlink", "gnss"]);
});

test("rows from an older version of the site are loaded again", async () => {
  await runScheduledSync(t.db, "published");
  await t.db.update(syncRuns).set({ counts: { version: 1 } });
  expect(await catchUpSources(t.db)).toContain("published");
});

test("clearing removes the rows and undo brings them back", async () => {
  await runSync(t.db, USER, "published");
  const saved = await listCoverage(t.db);
  await clearData(t.db, USER, "transponders");
  expect(await t.db.$count(coverage)).toBe(COVERAGE.length);
  await clearData(t.db, USER, "everything");
  expect(await t.db.$count(coverage)).toBe(0);
  await revertEntries(t.db, USER, eq(auditLog.action, "clear"));
  expect(await listCoverage(t.db)).toEqual(saved);
});

test("an exported file imports back without changes, and respects locks", async () => {
  await runSync(t.db, USER, "published");
  const file = await exportCoverage(t.db);
  const same = await planImport(t.db, "coverage", file);
  expect(same.ok && [...new Set(same.plan.rows.map((row) => row.kind))]).toEqual(["same"]);
  expect(same.ok && same.plan.ignoredColumns).toEqual([]);

  const { id: _id, lockedFields: _locked, ...fields } = (await getCoverage(t.db, "42e"))!;
  await updateCoverage(t.db, USER, "42e", { ...fields, tvChannels: 5 });
  const edited = await planImport(t.db, "coverage", "id,positions,area_en,tv_channels,networks\n42e,42,Turkey,9,X | TR\n?,1,Y,,\n");
  expect(edited.ok && edited.plan.rows).toMatchObject([
    { kind: "changed", lockedFields: ["tvChannels"], changes: [{ field: "networks" }] },
    { kind: "bad", problem: { type: "invalid", fields: ["id"] } },
  ]);
});

test("positions without a source are listed in a file that can be filled in", async () => {
  await createSatellite(t.db, USER, "a", satellite(42));
  await createSatellite(t.db, USER, "b", satellite(-12.5));
  await runSync(t.db, USER, "published");
  expect(await findUncovered(t.db)).toEqual([{ position: -12.5, satellites: ["Sat -12.5"] }]);
  const filled = (await coverageGapsCsv(t.db)).trim().replace(/Sat -12\.5,.*/, "Sat -12.5,Somewhere,,BR,,7,,,,,Mine,,2026");
  const plan = await planImport(t.db, "coverage", filled);
  if (!plan.ok) throw new Error(plan.reason);
  expect(plan.plan).toMatchObject({ rows: [{ kind: "new" }], ignoredColumns: [] });
  await runImport(t.db, USER, "coverage", filled, plan.plan.digest);
  expect(await getCoverage(t.db, "position-12-5w")).toMatchObject({ positions: [-12.5], countries: ["BR"], tvChannels: 7 });
  expect(await findUncovered(t.db)).toEqual([]);
});

test("a row an admin adds is not created twice", async () => {
  const fields = coverageFields.parse({ positions: "10; -10", areaEn: "A", sourceName: "S", countries: "tr; TR", regions: ["middle-east", "middle-east"], visible: "on" });
  expect(fields).toMatchObject({ positions: [10, -10], countries: ["TR"], regions: ["middle-east"] });
  expect(await createCoverage(t.db, USER, "x", fields)).toBe("created");
  expect(await createCoverage(t.db, USER, "x", fields)).toBe("exists");
  expect(coverageFields.safeParse({ positions: "", areaEn: "A", sourceName: "S" }).success).toBe(false);
});
