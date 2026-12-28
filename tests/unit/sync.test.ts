import { eq, sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { auditLog, orbits, reviewItems, satellites, spacecraft, syncRuns } from "@/db/schema";
import { clearData, findDuplicates, findMisplaced, gapsCsv } from "@/server/catalogue";
import { loadTransponders, revertEntries } from "@/server/changes";
import { planImport, runImport } from "@/server/csv";
import { listBatches } from "@/server/history";
import { createSatellite, deleteSatellite, getSatellite, updateSatellite } from "@/server/satellites";
import { earthAngle, longitudeAt, readCelestrak } from "@/server/sync/celestrak";
import { eastPositive, gcatDate, gcatFileKind, readGcat } from "@/server/sync/gcat";
import { compare, distance, nameKey } from "@/server/sync/identity";
import { decide, listReviews } from "@/server/sync/review";
import { runScheduledSync, runSync } from "@/server/sync/run";
import { ACTIVE_HEADER, celestrakCsv, gcatFiles, GEOTAB_HEADER, ORGS } from "../fixtures/sources";
import { addTransponder, setUpTestDb } from "./test-db";

const ctx = setUpTestDb();
const user = "user-1";
const never = () => Promise.reject(new Error("must not fetch"));

const sync = (rows: Parameters<typeof gcatFiles>[0] = []) => runSync(ctx.db, user, "gcat", gcatFiles(rows), never);
const count = () => ctx.db.$count(satellites);
async function importSatellites(text: string) {
  const plan = await planImport(ctx.db, "satellites", text);
  if (!plan.ok) throw new Error(plan.reason);
  await runImport(ctx.db, user, "satellites", text, plan.plan.digest);
  return plan.plan;
}
const header = "slug,name_en,operator,orbital_position,launch_date\n";
const saved = async (slug: string) => (await getSatellite(ctx.db, slug))!;

test("GCAT dates, longitudes and names are read", () => {
  expect(gcatDate("2014 Oct 16 2143:52")).toBe("2014-10-16");
  expect(gcatDate("2015 Sep  2")).toBe("2015-09-02");
  expect(gcatDate("2016 Nov?")).toBe("2016-11");
  expect(gcatDate("2007?")).toBe("2007");
  expect(gcatDate("*")).toBeNull();
  expect(eastPositive("95.0W")).toBe(-95);
  expect(eastPositive("+0.014W")).toBe(-0.014);
  expect(eastPositive("-")).toBeNull();
  expect(gcatFileKind(ACTIVE_HEADER + "\n")).toBe("active");
  expect(gcatFileKind(GEOTAB_HEADER + "\n")).toBe("geotab");
  expect(gcatFileKind(ORGS)).toBe("orgs");
  expect(nameKey("Türksat 4B")).toBe(nameKey("TURKSAT-4B"));
  expect(nameKey("Ekspress AM-8")).toBe(nameKey("Express-AM8"));
  expect(nameKey("Intelsat IS-30")).toBe(nameKey("Intelsat 30"));
});

test("only working payloads in geosynchronous orbit are kept", () => {
  const files = gcatFiles([
    { norad: 40271, name: "Intelsat IS-30", launch: "2014 Oct 16 2143:52", lon: "95.05W", category: "COM", owner: "INTELU" },
    { norad: 50001, name: "Low One", orbit: "LEO/S" },
    { norad: 50002, name: "Gone One", tdate: "2020 Jan 1" },
    { norad: 50003, name: "Spy One", category: "SIG*" },
  ]);
  const read = readGcat(files);
  const names = read.map((s) => s.name);
  expect(names).toContain("Spy One");
  expect(names).not.toContain("Low One");
  expect(names).not.toContain("Gone One");
  expect(read.find((s) => s.name === "Spy One")!.purpose).toBe("surveillance");
  expect(read.find((s) => s.noradId === 40271)).toEqual({
    noradId: 40271,
    name: "Intelsat IS-30",
    operator: "Intelsat US",
    launchDate: "2014-10-16",
    cosparId: "2014-062A",
    purpose: "communications",
    manufacturer: "SSL",
    launchMassKg: 6320,
    country: "US",
    position: -95.05,
    driftDegPerDay: -0.01,
    measuredAt: "2026-12-27",
    positionSource: null,
  });
});

test("a sync fills the list, and a second one changes nothing", async () => {
  expect(await sync()).toMatchObject({ ok: true, counts: { read: 120, created: 120, updated: 0, review: 0 } });
  expect(await saved("filler-1")).toMatchObject({ noradId: 60001, status: "unknown", bands: [], lockedFields: [] });
  expect(await sync()).toMatchObject({ ok: true, counts: { created: 0, updated: 0, review: 0 } });
  expect(await count()).toBe(120);
  expect((await listBatches(ctx.db)).total).toBe(1);
});

test("GCAT corrects the imported file but not what an admin edited", async () => {
  await importSatellites(
    header +
      "turksat-4b,Türksat 4B,Türksat,49,2015-10-17\n" + // wrong position
      "badr-7,Badr-7,Arabsat,26,2015-11-10\n",
  );
  const { slug: _slug, lockedFields: _locked, ...fields } = await saved("badr-7");
  await updateSatellite(ctx.db, user, "badr-7", { ...fields, orbitalPosition: 25, operator: "Mine" });
  const rows = [
    { norad: 40984, name: "Turksat 4B", launch: "2015 Oct 16 2040", lon: "50.02E" },
    { norad: 41029, name: "Badr 7", launch: "2015 Nov 10 2134", lon: "26.01E" },
  ];
  expect(await sync(rows)).toMatchObject({ counts: { created: 120, updated: 2, review: 0 } });
  expect(await saved("turksat-4b")).toMatchObject({
    nameEn: "Türksat 4B",
    operator: "Türksat",
    orbitalPosition: 50,
    noradId: 40984,
    launchDate: "2015-10-16",
    sourceName: "CSV; GCAT (J. McDowell, planet4589.org/space/gcat)",
  });
  expect(await saved("badr-7")).toMatchObject({ orbitalPosition: 25, operator: "Mine", noradId: 41029 });
  expect(await sync(rows)).toMatchObject({ counts: { created: 0, updated: 0 } });
});

test("satellites next to each other share one position", async () => {
  await sync([
    { norad: 1001, name: "Pair A", lon: "41.96E" },
    { norad: 1002, name: "Pair B", lon: "42.07E" },
    { norad: 1003, name: "Edge", lon: "179.98W" },
  ]);
  expect((await saved("pair-a")).orbitalPosition).toBe((await saved("pair-b")).orbitalPosition);
  expect((await saved("edge")).orbitalPosition).toBe(180);
});

test("a possible match waits for the admin instead of making a duplicate", async () => {
  await importSatellites(header + "satmex-8,Satmex 8,Eutelsat,-117,2013-03-26\nother,Other,Op,-60,2013-03-26\n");
  const rows = [{ norad: 39122, name: "Eutelsat 117 West A", launch: "2013 Mar 26 1907", lon: "116.8W" }];
  expect(await sync(rows)).toMatchObject({ counts: { created: 120, updated: 0, review: 1 } });
  expect((await listReviews(ctx.db)).map((item) => item.data)).toMatchObject([{ candidates: ["satmex-8"] }]);
  await sync(rows);
  expect(await listReviews(ctx.db)).toHaveLength(1); // asked once

  expect(await decide(ctx.db, user, "match:39122", { type: "same", slug: "other" })).toBe("stale");
  expect(await decide(ctx.db, user, "match:39122", { type: "same", slug: "satmex-8" })).toBe("done");
  expect(await saved("satmex-8")).toMatchObject({ noradId: 39122, orbitalPosition: -117 });
  expect(await sync(rows)).toMatchObject({ counts: { created: 0, updated: 0, review: 0 } });
});

test("an admin can say that a satellite is new, or not be asked again", async () => {
  await importSatellites(header + "a,Alpha,Op,-117,2013-03-26\nb,Beta,Op,60,2014-03-26\n");
  const rows = [
    { norad: 1, name: "Gamma", launch: "2013 Mar 26", lon: "117.0W" },
    { norad: 2, name: "Delta", launch: "2014 Mar 26", lon: "60.0E" },
  ];
  await sync(rows);
  expect(await decide(ctx.db, user, "match:1", { type: "new" })).toBe("done");
  expect(await decide(ctx.db, user, "match:2", { type: "dismiss" })).toBe("done");
  expect((await saved("gamma")).noradId).toBe(1);
  await sync(rows);
  expect(await listReviews(ctx.db)).toEqual([]);
  expect(await getSatellite(ctx.db, "delta")).toBeNull();
});

test("a satellite that an admin set aside comes in once nothing saved can be the same", async () => {
  await importSatellites(header + "es-hail-1,Es'hail-1,Es'hailSat,25.5,2013-07-25\n");
  const alphasat = { norad: 39215, name: "Inmarsat 4A F4", launch: "2013 Jul 25", lon: "25.0E" };
  await sync([alphasat]);
  expect(await decide(ctx.db, user, "match:39215", { type: "dismiss" })).toBe("done");
  await sync([alphasat]);
  expect(await count()).toBe(121);
  await sync([alphasat, { norad: 39233, name: "Es'hail-1", launch: "2013 Aug 29", lon: "25.5E" }]);
  await updateSatellite(ctx.db, user, "es-hail-1", { ...(await saved("es-hail-1")), noradId: 39233 });
  await sync([alphasat]);
  const found = (await ctx.db.select().from(satellites).where(eq(satellites.noradId, 39215)))[0];
  expect(found).toMatchObject({ nameEn: "Inmarsat 4A F4 (Alphasat)" });
});

test("a satellite that leaves the active list is reported, not changed", async () => {
  await sync([{ norad: 7, name: "Old One" }]);
  await sync();
  expect(await listReviews(ctx.db)).toMatchObject([{ kind: "inactive", data: { slug: "old-one" } }]);
  expect((await saved("old-one")).status).toBe("unknown");
  await decide(ctx.db, user, "inactive:old-one", { type: "retired" });
  expect(await saved("old-one")).toMatchObject({ status: "retired", lockedFields: ["status"] });
  expect(await sync()).toMatchObject({ counts: { review: 0 } });
});

test("a satellite in the ring is found there although GCAT still lists its way up", async () => {
  await importSatellites(
    header +
      "turksat-5b,Türksat 5B,Türksat,42,\n" +
      "eutelsat-5-west-b,Eutelsat 5 West B,Eutelsat,-5,2019-10-09\n" +
      "hellas-sat-4,Hellas Sat 4,Hellas Sat,38.9,2019-02-05\n",
  );
  const rows = [
    { norad: 50212, name: "Turksat 5B", orbit: "HEO", launch: "2021 Dec 19" },
    { norad: 44624, name: "EUTELSAT 5WB", orbit: "VHEO", launch: "2019 Oct 9" },
    { norad: 44034, name: "SGS-1", orbit: "MEO", launch: "2019 Feb 5" },
    { norad: 49332, name: "SES-17", orbit: "HEO", launch: "2021 Oct 24" },
    { norad: 58698, name: "Ovzon 3", orbit: "HEO", launch: "2024 Jan 3" },
  ];
  expect(await sync(rows)).toMatchObject({ counts: { created: 121, updated: 3, review: 0, others: 1 } });
  expect(await saved("turksat-5b")).toMatchObject({ noradId: 50212, orbitalPosition: 42, purpose: "communications" });
  expect(await saved("eutelsat-5-west-b")).toMatchObject({ noradId: 44624 });
  expect(await saved("hellas-sat-4")).toMatchObject({ noradId: 44034, orbitalPosition: 38.9 });
  expect(await saved("ses-17")).toMatchObject({ orbitalPosition: -67.1, note: "Position: Wikipedia: SES-17", verifiedAt: null });
  const [ovzon] = await ctx.db.select().from(spacecraft);
  expect(ovzon).toMatchObject({ slug: "ovzon-3", orbit: "GEO", perigeeKm: null, inclination: null });
  expect(await sync(rows)).toMatchObject({ counts: { created: 0, updated: 0, review: 0 } });
});

test("a satellite whose service has ended is not shown as working, unless an admin says so", async () => {
  await importSatellites(header + "badr-6,Badr-6,Arabsat,26,2008-07-07\nintelsat-25,Intelsat 25,Intelsat,-31.5,2008-07-07\n");
  const rows = [
    { norad: 32404, name: "Thuraya 3", lon: "63.80E" },
    { norad: 43226, name: "GOES 17", lon: "89.5W" },
  ];
  await sync(rows);
  expect(await saved("thuraya-3")).toMatchObject({ status: "retired" });
  expect(await saved("goes-17")).toMatchObject({ status: "backup" });
  expect(await saved("badr-6")).toMatchObject({ status: "retired" }); // GCAT does not list it at all
  expect(await saved("intelsat-25")).toMatchObject({ status: "unknown" }); // no source says so
  await ctx.db.update(satellites).set({ status: "active" }).where(eq(satellites.slug, "thuraya-3"));
  expect(await sync(rows)).toMatchObject({ counts: { updated: 0 } });
  expect((await saved("thuraya-3")).status).toBe("active");
});

test("a satellite saved under its old name and its new one becomes one", async () => {
  const old = [
    { norad: 39163, name: "EUTELSAT 3D", launch: "2013 May 14", lon: "16.0E" },
    { norad: 28526, name: "AMC 12", launch: "2005 Feb 3", lon: "37.5W" },
    { norad: 43632, name: "Azerspace-2", launch: "2018 Sep 25", lon: "45.1E" },
  ];
  await sync(old);
  // As the site had it before it knew the new names.
  for (const [slug, nameEn] of [["eutelsat-7b", "EUTELSAT 3D"], ["nss-10", "AMC 12"]] as const) {
    await ctx.db.update(satellites).set({ slug: `old-${slug}`, nameEn }).where(eq(satellites.slug, slug));
  }
  const slug = (await ctx.db.select().from(satellites).where(eq(satellites.noradId, 43632)))[0]!.slug;
  await importSatellites(
    header +
      "eutelsat-7b,Eutelsat 7B,Eutelsat,7,2013-05-14\n" +
      "nss-10,NSS-10,SES,-37.5,\n" +
      "intelsat-38,Intelsat 38,Intelsat,45,2018-09-18\n",
  );

  expect(await sync(old)).toMatchObject({ counts: { merged: 3, created: 0, review: 0 } });
  expect(await saved("eutelsat-7b")).toMatchObject({ noradId: 39163, orbitalPosition: 16, operator: "Eutelsat" });
  expect(await saved("nss-10")).toMatchObject({ noradId: 28526, launchDate: "2005-02-03" });
  expect(await saved(slug)).toMatchObject({ nameEn: "Azerspace-2 (Intelsat 38)" });
  for (const gone of ["old-eutelsat-7b", "old-nss-10", "intelsat-38"]) expect(await getSatellite(ctx.db, gone)).toBeNull();
  expect(await sync(old)).toMatchObject({ counts: { merged: 0, created: 0, updated: 0 } });
});

test("a second row that an admin edited stays", async () => {
  await sync([{ norad: 43632, name: "Azerspace-2", launch: "2018 Sep 25", lon: "45.1E" }]);
  await importSatellites(header + "intelsat-38,Intelsat 38,Intelsat,45,2018-09-25\n");
  const { slug: _slug, lockedFields: _locked, ...fields } = await saved("intelsat-38");
  await updateSatellite(ctx.db, user, "intelsat-38", { ...fields, operator: "Mine" });
  expect(await sync([{ norad: 43632, name: "Azerspace-2", launch: "2018 Sep 25", lon: "45.1E" }])).toMatchObject({ counts: { merged: 0 } });
  expect((await saved("intelsat-38")).operator).toBe("Mine");
});

test("a satellite on its way to another position is not added yet", async () => {
  expect(await sync([{ norad: 8, name: "Mover", drift: "+2.4E" }])).toMatchObject({ counts: { drifting: 1 } });
  expect(await getSatellite(ctx.db, "mover")).toBeNull();
});

test("fleet members at one position are different satellites", () => {
  const at = (name: string, launchDate: string | null = null) => ({ name, noradId: null, launchDate, position: 28.2 });
  expect(compare(at("Astra 2E"), at("Astra 2F"))).toBe("different");
  expect(compare(at("Astra"), at("Astra 2F"))).toBe("maybe");
  expect(compare(at("Astra 2E"), at("ASTRA 2E", "2013-09-29"))).toBe("same");
  expect(compare(at("Astra 2E", "2012-09-28"), at("ASTRA 2E", "2013-09-29"))).toBe("maybe");
  expect(distance(-179.9, 179.9)).toBeCloseTo(0.2);
});

test("a file imported after the sync updates the same satellites", async () => {
  await sync([{ norad: 40895, name: "Ekspress AM-8", launch: "2015 Sep 14", lon: "14.0W" }]);
  const file = header + "express-am8,Express-AM8,RSCC,-14,2015-09-14\n";
  const plan = await importSatellites(file);
  expect(plan.rows[0]!.kind).toBe("changed");
  expect(await getSatellite(ctx.db, "express-am8")).toBeNull();
  expect(await saved("ekspress-am-8")).toMatchObject({ nameEn: "Express-AM8", operator: "RSCC", noradId: 40895 });
  expect((await importSatellites(file)).rows[0]!.kind).toBe("same");
  expect(findDuplicates(await ctx.db.select().from(satellites))).toEqual([]);
});

test("one NORAD number cannot belong to two satellites", async () => {
  await sync();
  const { slug: _slug, lockedFields: _locked, ...fields } = await saved("filler-1");
  expect(await createSatellite(ctx.db, user, "copy", fields)).toBe("noradTaken");
  expect(await updateSatellite(ctx.db, user, "filler-2", fields)).toBe("noradTaken");
  const plan = await importSatellites("slug,name_en,operator,orbital_position,norad_id\nfiller-2,Filler 2,Op,10,60001\n");
  expect(plan.rows[0]!.problem).toEqual({ type: "noradTaken", satellite: "filler-1" });
});

test("a broken source leaves the saved data alone", async () => {
  await sync();
  const { SourceError } = await import("@/server/sync/source-error");
  const failing = async () => Promise.reject(new SourceError("http", "403 example.org"));
  expect(await runSync(ctx.db, user, "gcat", undefined, failing)).toEqual({ ok: false, error: "http:403 example.org" });
  const short = gcatFiles([]);
  short.active = short.active.split("\n").slice(0, 5).join("\n");
  expect(await runSync(ctx.db, user, "gcat", short)).toEqual({ ok: false, error: "tooFew:3" });
  expect(await runSync(ctx.db, user, "gcat", { ...short, active: "<html>" })).toMatchObject({ error: "format:active.tsv" });
  expect(await count()).toBe(120);
});

test("CelesTrak is asked at most every two hours, and not at all after three failures", async () => {
  let fetched = 0;
  const good = async () => (fetched++, celestrakCsv());
  expect(await runSync(ctx.db, user, "celestrak", undefined, good)).toEqual({ ok: true, counts: { read: 120 } });
  expect(await runSync(ctx.db, user, "celestrak", undefined, good)).toEqual({ ok: false, error: "tooSoon" });
  expect(await runSync(ctx.db, user, "celestrak", celestrakCsv(), never)).toMatchObject({ ok: true });
  expect(fetched).toBe(1);
  await ctx.db.delete(syncRuns);
  await ctx.db.insert(syncRuns).values(
    [1, 2, 3].map((day) => ({ id: `${day}`, source: "celestrak" as const, startedAt: day, status: "failed" as const, fetched: true })),
  );
  expect(await runScheduledSync(ctx.db, "celestrak", good)).toBeNull();
  expect(fetched).toBe(1);
});

test("two runs of one source do not overlap", async () => {
  await ctx.db.insert(syncRuns).values({ id: "x", source: "gcat", startedAt: Date.now(), status: "running", fetched: true });
  expect(await sync()).toEqual({ ok: false, error: "running" });
  await ctx.db.update(syncRuns).set({ startedAt: Date.now() - 6 * 60_000 });
  expect(await sync()).toMatchObject({ ok: true });
});

test("longitude follows from the orbital elements", () => {
  const epoch = new Date("2000-01-01T12:00:00Z");
  expect(earthAngle(epoch)).toBeCloseTo(280.4606, 3);
  expect(longitudeAt(epoch, { node: 280.46061837, pericenter: 20, meanAnomaly: 22 })).toBeCloseTo(42, 5);
  expect(longitudeAt(epoch, { node: 280.46061837, pericenter: 0, meanAnomaly: 180 })).toBeCloseTo(180, 5);
  const [orbit] = readCelestrak(celestrakCsv([{ norad: 100001, lon: -7 }]));
  expect(orbit).toMatchObject({ noradId: 100001, name: "SAT 100001" });
  expect(orbit!.longitude).toBeCloseTo(-7, 3);
  expect(orbit!.driftDegPerDay).toBeCloseTo(0, 3);
});

test("a saved position far from the measured one is reported", async () => {
  await sync([{ norad: 9, name: "Placed", lon: "26.0E" }]);
  const rows = [{ norad: 9, lon: 30.5 }, { norad: 60001, lon: (await saved("filler-1")).orbitalPosition + 0.05 }];
  await runSync(ctx.db, user, "celestrak", celestrakCsv(rows));
  expect((await findMisplaced(ctx.db)).map((row) => row.satellite.slug)).toEqual(["placed"]);
  expect(await ctx.db.$count(orbits)).toBe(122);
});

test("clearing everything can be undone, links included", async () => {
  await sync();
  const transponder = await addTransponder(ctx.db, { satelliteSlug: "filler-1" });
  const transponders = () => loadTransponders(ctx.db, sql`1`);
  expect(await deleteSatellite(ctx.db, user, "filler-1")).toBe("inUse");
  expect(await deleteSatellite(ctx.db, user, "filler-2")).toBe("deleted");

  expect(await clearData(ctx.db, user)).toBe(120);
  expect([await count(), (await transponders()).length, await ctx.db.$count(reviewItems)]).toEqual([0, 0, 0]);
  const { batchId } = (await listBatches(ctx.db)).batches[0]!;
  expect(await revertEntries(ctx.db, user, eq(auditLog.batchId, batchId))).toEqual({ reverted: 120, skipped: 0 });
  expect(await transponders()).toEqual([transponder]);
  expect(await count()).toBe(119);
});

test("after clearing, a sync builds the list again", async () => {
  await sync();
  await clearData(ctx.db, user);
  expect(await sync()).toMatchObject({ counts: { created: 120 } });
});

test("the file of missing details imports back and fills only what was filled in", async () => {
  await sync();
  const csv = await gapsCsv(ctx.db);
  expect((await importSatellites(csv)).rows.every((row) => row.kind === "same")).toBe(true);
  const filled = csv.replace(/^(filler-1,[^,]*,[^,]*,[^,]*),,/m, "$1,ماهواره,C;Ku");
  await importSatellites(filled);
  expect(await saved("filler-1")).toMatchObject({ nameFa: "ماهواره", bands: ["C", "Ku"] });
  await sync();
  expect(await saved("filler-1")).toMatchObject({ nameFa: "ماهواره", bands: ["C", "Ku"] });
});
