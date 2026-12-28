import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { auditLog, channels } from "@/db/schema";
import { dumpDatabase } from "@/server/backup";
import { revertEntries } from "@/server/changes";
import { exportSatellites, exportTransponders, planImport, runImport, type ImportKind } from "@/server/csv";
import { listBatches } from "@/server/history";
import { createSatellite, getSatellite, updateSatellite } from "@/server/satellites";
import {
  findNearDuplicates,
  getTransponder,
  listTransponders,
  patchTransponders,
  saveTransponder,
} from "@/server/transponders";
import { satelliteFields, transponderFields } from "@/server/validation";
import { setUpTestDb } from "./test-db";

const ctx = setUpTestDb();
const user = "user-1";
const today = new Date().toISOString().slice(0, 10);

const satellite = satelliteFields.parse({
  nameEn: "Test Sat",
  nameFa: "",
  orbitalPosition: "42",
  operator: "Test",
  bands: ["Ku", "C"],
  status: "active",
  confidence: "official",
  sourceName: "Test",
});
const tuning = (values: object = {}) =>
  transponderFields.parse({
    orbitalPosition: "42.0",
    frequencyMHz: "11000",
    polarization: "V",
    symbolRateKs: "27500",
    system: "DVB-S2",
    status: "draft",
    origin: "admin",
    sourceName: "Test",
    ...values,
  });

async function add(values: object = {}, list: Parameters<typeof saveTransponder>[4] = []) {
  const result = await saveTransponder(ctx.db, user, null, tuning(values), list);
  if (!result.ok) throw new Error(result.reason);
  return result.id;
}
const lastBatch = async () => (await listBatches(ctx.db)).batches[0]!;
const undoLast = async () => revertEntries(ctx.db, user, eq(auditLog.batchId, (await lastBatch()).batchId));

async function importText(kind: ImportKind, text: string, skip: number[] = []) {
  const result = await planImport(ctx.db, kind, text);
  if (!result.ok) throw new Error(result.reason);
  return { plan: result.plan, saved: await runImport(ctx.db, user, kind, text, result.plan.digest, skip) };
}

test("publishing records the verification date, and undo brings the draft back", async () => {
  const id = await add();
  await patchTransponders(ctx.db, user, { ids: [id] }, { status: "published" });
  expect(await getTransponder(ctx.db, id)).toMatchObject({ status: "published", verifiedAt: today });
  expect(await undoLast()).toEqual({ reverted: 1, skipped: 0 });
  expect(await getTransponder(ctx.db, id)).toMatchObject({ status: "draft", verifiedAt: null });
});

test("a verification date the admin chose is kept", async () => {
  const id = await add();
  await saveTransponder(ctx.db, user, id, tuning({ status: "published", verifiedAt: "2026-01-02" }), []);
  expect((await getTransponder(ctx.db, id))!.verifiedAt).toBe("2026-01-02");
});

test("channels are saved, replaced and restored with their transponder", async () => {
  const id = await add({}, [{ id: "x", name: "One", encrypted: null, quality: "HD" }]);
  const saved = (await getTransponder(ctx.db, id))!;
  await saveTransponder(ctx.db, user, id, tuning(), []);
  expect((await getTransponder(ctx.db, id))!.channels).toEqual([]);
  await undoLast();
  expect((await getTransponder(ctx.db, id))!.channels).toEqual(saved.channels);
  expect(saved.channels[0]).toMatchObject({ name: "One", quality: "HD" });
});

test("undo leaves a field alone once it was edited again", async () => {
  const id = await add();
  await saveTransponder(ctx.db, user, id, tuning({ beam: "East" }), []);
  const first = await lastBatch();
  await saveTransponder(ctx.db, user, id, tuning({ beam: "West", fec: "3/4" }), []);
  expect(await revertEntries(ctx.db, user, eq(auditLog.batchId, first.batchId))).toEqual({ reverted: 0, skipped: 1 });
  expect((await getTransponder(ctx.db, id))!.beam).toBe("West");
});

test("undoing a creation removes the row, and that can be undone too", async () => {
  const id = await add({}, [{ id: "x", name: "One", encrypted: true, quality: null }]);
  await undoLast();
  expect(await getTransponder(ctx.db, id)).toBeNull();
  expect(await ctx.db.$count(channels)).toBe(0);
  await undoLast();
  expect((await getTransponder(ctx.db, id))!.channels).toHaveLength(1);
});

test("editing a satellite locks only the changed fields, and undo unlocks them", async () => {
  await importText("satellites", "slug,name_en,operator,orbital_position\ns1,One,Op,42\n");
  await updateSatellite(ctx.db, user, "s1", { ...satellite, nameEn: "One", operator: "Op", sourceName: "CSV", bands: [], status: "unknown", confidence: "secondary", noradId: 7 });
  expect(await getSatellite(ctx.db, "s1")).toMatchObject({ noradId: 7, lockedFields: ["noradId"] });
  await undoLast();
  expect(await getSatellite(ctx.db, "s1")).toMatchObject({ noradId: null, lockedFields: [] });
});

test("a satellite in use is not removed by undoing its creation", async () => {
  await createSatellite(ctx.db, user, "s1", satellite);
  const { batchId } = await lastBatch();
  await add({ satelliteSlug: "s1" });
  expect(await revertEntries(ctx.db, user, eq(auditLog.batchId, batchId))).toEqual({ reverted: 0, skipped: 1 });
});

test("near duplicates share position and polarization and differ by at most 2 MHz", async () => {
  await add({ frequencyMHz: "11002" });
  await add({ frequencyMHz: "11003" });
  await add({ frequencyMHz: "11001", polarization: "H" });
  await add({ frequencyMHz: "11001", status: "archived" });
  const found = await findNearDuplicates(ctx.db, tuning());
  expect(found.map((t) => t.frequencyMHz)).toEqual([11002]);
});

test("an import sorts rows into new, changed, unchanged and broken", async () => {
  await add({ fec: "3/4" });
  await add({ frequencyMHz: "11100", status: "published" });
  const header = "orbital_position,frequency_mhz,polarization,symbol_rate_ks,system,fec,status,origin\n";
  const text =
    header +
    "42,11000,V,27500,DVB-S2,5/6,draft,tv_scan\n" + // changed
    "42,11100,V,27500,DVB-S2,,draft,tv_scan\n" + // same: no draft again, no origin change
    "42,11001,V,30000,DVB-S2,,published,tv_scan\n" + // new, similar to 11000
    "42,11001,V,30000,DVB-S2,,draft,tv_scan\n" + // repeated
    "42,abc,X,27500,DVB-S2,,draft,tv_scan\n"; // invalid
  const { plan, saved } = await importText("transponders", text);
  expect(plan.rows.map((row) => row.kind)).toEqual(["changed", "same", "new", "bad", "bad"]);
  expect(plan.rows[2]!.similar).toEqual(["42° 11000 V 27500"]);
  expect(plan.rows[3]!.problem).toEqual({ type: "repeated", line: 4 });
  expect(plan.rows[4]!.problem).toEqual({ type: "invalid", fields: ["frequencyMHz", "polarization"] });
  expect(saved).toEqual({ ok: true, count: 2 });
  const { rows } = await listTransponders(ctx.db, {});
  expect(rows.map((t) => [t.frequencyMHz, t.fec, t.status, t.origin])).toEqual([
    [11000, "5/6", "draft", "admin"],
    [11001, null, "draft", "tv_scan"],
    [11100, null, "published", "admin"],
  ]);
});

test("rows the admin unticked are left out, and a stale preview is refused", async () => {
  const text = "orbital_position,frequency_mhz,polarization,symbol_rate_ks,system\n42,11000,V,27500,DVB-S\n42,11001,V,27500,DVB-S\n";
  const preview = await planImport(ctx.db, "transponders", text);
  if (!preview.ok) throw new Error();
  await add();
  expect((await runImport(ctx.db, user, "transponders", text, preview.plan.digest)).ok).toBe(false);
  const { saved } = await importText("transponders", text, [3]);
  expect(saved).toEqual({ ok: true, count: 1 });
});

test("a satellite import does not touch fields an admin edited", async () => {
  await createSatellite(ctx.db, user, "s1", satellite);
  const { plan } = await importText("satellites", "slug,name_en,operator,orbital_position,norad_id\ns1,Other,Test,42,123\n");
  expect(plan.rows[0]).toMatchObject({ kind: "changed", lockedFields: ["nameEn"] });
  expect(await getSatellite(ctx.db, "s1")).toMatchObject({ nameEn: "Test Sat", noradId: 123 });
});

test("a large import and its undo work in one step", async () => {
  const lines = Array.from({ length: 1300 }, (_, i) => `42,${10700 + i},V,27500,DVB-S`);
  const text = `orbital_position,frequency_mhz,polarization,symbol_rate_ks,system\n${lines.join("\n")}\n`;
  const { saved } = await importText("transponders", text);
  expect(saved).toEqual({ ok: true, count: 1300 });
  expect(await patchTransponders(ctx.db, user, { filter: { position: 42 } }, { status: "published" })).toEqual({ ok: true, count: 1300 });
  expect(await undoLast()).toEqual({ reverted: 1300, skipped: 0 });
  expect((await listTransponders(ctx.db, { status: "draft" })).total).toBe(1300);
});

test("an exported file imports back without changes", async () => {
  await createSatellite(ctx.db, user, "s1", satellite);
  await add({ satelliteSlug: "s1", beam: 'East, "wide"', sourceUrl: "https://example.com/a" });
  for (const [kind, text] of [
    ["satellites", await exportSatellites(ctx.db)],
    ["transponders", await exportTransponders(ctx.db)],
  ] as const) {
    const result = await planImport(ctx.db, kind, text);
    expect(result.ok && result.plan.ignoredColumns).toEqual([]);
    expect(result.ok && result.plan.rows.map((row) => row.kind)).toEqual(["same"]);
  }
});

test("a backup restores into an empty database", async () => {
  await createSatellite(ctx.db, user, "s1", { ...satellite, note: "it's\nmultiline; --> \"quoted\"" });
  await add({ satelliteSlug: "s1" }, [{ id: "x", name: "شبکه", encrypted: false, quality: null }]);
  const dump = async () => (await Array.fromAsync(dumpDatabase(ctx.db))).join("");
  const before = await dump();
  await ctx.run(["channels", "transponders", "satellites", "audit_log"].map((table) => `DELETE FROM ${table}`));
  await ctx.run(before.split(/;\n(?=INSERT|$)/).filter(Boolean));
  expect(await dump()).toBe(before);
});

test("values that cannot be right are refused", () => {
  const bad = (values: object) => !transponderFields.safeParse({ ...tuning(), ...values }).success;
  expect(bad({ orbitalPosition: "181" })).toBe(true);
  expect(bad({ frequencyMHz: "" })).toBe(true);
  expect(bad({ fec: "auto" })).toBe(true);
  expect(bad({ sourceUrl: "javascript:alert(1)" })).toBe(true);
  expect(tuning({ orbitalPosition: "-180" }).orbitalPosition).toBe(180);
  expect(satelliteFields.safeParse({ ...satellite, launchDate: "2026-13" }).success).toBe(false);
  expect(satelliteFields.safeParse({ ...satellite, launchDate: "2026-12" }).success).toBe(true);
});
