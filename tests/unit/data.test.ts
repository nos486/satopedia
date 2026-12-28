import { eq, sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { auditLog, channels, satellites } from "@/db/schema";
import { dumpDatabase } from "@/server/backup";
import { loadTransponders, revertEntries } from "@/server/changes";
import { exportSatellites, planImport, runImport } from "@/server/csv";
import { listBatches } from "@/server/history";
import { createSatellite, getSatellite, updateSatellite } from "@/server/satellites";
import { satelliteFields } from "@/server/validation";
import { addTransponder, setUpTestDb } from "./test-db";

const ctx = setUpTestDb();
const user = "user-1";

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
const HEADER = "slug,name_en,operator,orbital_position,norad_id\n";
const add = (slug = "s1", values: Partial<typeof satellite> = {}) =>
  createSatellite(ctx.db, user, slug, { ...satellite, ...values });
const edit = (values: Partial<typeof satellite>) => updateSatellite(ctx.db, user, "s1", { ...satellite, ...values });
const get = async (slug = "s1") => (await getSatellite(ctx.db, slug))!;
const lastBatch = async () => (await listBatches(ctx.db)).batches[0]!;
const undoLast = async () => revertEntries(ctx.db, user, eq(auditLog.batchId, (await lastBatch()).batchId));

async function importText(text: string, skip: number[] = []) {
  const result = await planImport(ctx.db, "satellites", text);
  if (!result.ok) throw new Error(result.reason);
  return { plan: result.plan, saved: await runImport(ctx.db, user, "satellites", text, result.plan.digest, skip) };
}

test("undo leaves a field alone once it was edited again", async () => {
  await add();
  await edit({ operator: "East" });
  const first = await lastBatch();
  await edit({ operator: "West", country: "TR" });
  expect(await revertEntries(ctx.db, user, eq(auditLog.batchId, first.batchId))).toEqual({ reverted: 0, skipped: 1 });
  expect((await get()).operator).toBe("West");
});

test("undoing a creation removes the row with what belongs to it, and that can be undone too", async () => {
  const transponder = await addTransponder(ctx.db);
  const saved = () => loadTransponders(ctx.db, sql`1`);
  await undoLast();
  expect([await saved(), await ctx.db.$count(channels)]).toEqual([[], 0]);
  await undoLast();
  expect(await saved()).toEqual([transponder]);
});

test("editing a satellite locks only the changed fields, and undo unlocks them", async () => {
  await importText("slug,name_en,operator,orbital_position\ns1,One,Op,42\n");
  await updateSatellite(ctx.db, user, "s1", { ...satellite, nameEn: "One", operator: "Op", sourceName: "CSV", bands: [], status: "unknown", confidence: "secondary", noradId: 7 });
  expect(await getSatellite(ctx.db, "s1")).toMatchObject({ noradId: 7, lockedFields: ["noradId"] });
  await undoLast();
  expect(await getSatellite(ctx.db, "s1")).toMatchObject({ noradId: null, lockedFields: [] });
});

test("a satellite in use is not removed by undoing its creation", async () => {
  await createSatellite(ctx.db, user, "s1", satellite);
  const { batchId } = await lastBatch();
  await addTransponder(ctx.db, { satelliteSlug: "s1" });
  expect(await revertEntries(ctx.db, user, eq(auditLog.batchId, batchId))).toEqual({ reverted: 0, skipped: 1 });
});

test("an import sorts rows into new, changed, unchanged and broken", async () => {
  await add();
  await add("s2", { nameEn: "Second", orbitalPosition: 10 });
  const { plan, saved } = await importText(
    HEADER +
      "s1,Test Sat,Test,42,123\n" + // changed
      "s2,Second,Test,10,\n" + // same: an empty cell clears nothing
      "s3,Third,Test,20,5\n" + // new
      "s3,Third,Test,20,5\n" + // repeated
      "s4,Fourth,,abc,\n" + // invalid
      "s5,Fifth,Test,30,123\n", // the number of another satellite
  );
  expect(plan.rows.map((row) => row.kind)).toEqual(["changed", "same", "new", "bad", "bad", "bad"]);
  expect(plan.rows.slice(3).map((row) => row.problem)).toEqual([
    { type: "repeated", line: 4 },
    { type: "invalid", fields: ["orbitalPosition", "operator"] },
    { type: "noradTaken", satellite: "s1" },
  ]);
  expect(saved).toEqual({ ok: true, count: 2 });
  expect([(await get()).noradId, (await get("s3")).noradId]).toEqual([123, 5]);
});

test("rows the admin unticked are left out, and a stale preview is refused", async () => {
  const text = HEADER + "s1,One,Test,42,\ns2,Two,Test,10,\n";
  const preview = await planImport(ctx.db, "satellites", text);
  if (!preview.ok) throw new Error();
  await add();
  expect((await runImport(ctx.db, user, "satellites", text, preview.plan.digest)).ok).toBe(false);
  expect((await importText(text, [3])).saved).toEqual({ ok: true, count: 0 });
  expect(await ctx.db.$count(satellites)).toBe(1);
});

test("an import does not touch fields an admin edited", async () => {
  await add();
  const { plan } = await importText(HEADER + "s1,Other,Test,42,123\n");
  expect(plan.rows[0]).toMatchObject({ kind: "changed", lockedFields: ["nameEn"] });
  expect(await get()).toMatchObject({ nameEn: "Test Sat", noradId: 123 });
});

test("a large import and its undo work in one step", async () => {
  const lines = Array.from({ length: 1300 }, (_, i) => `s${i},Sat ${i},Test,42,${i + 1}`);
  expect((await importText(`${HEADER}${lines.join("\n")}\n`)).saved).toEqual({ ok: true, count: 1300 });
  expect(await undoLast()).toEqual({ reverted: 1300, skipped: 0 });
  expect(await ctx.db.$count(satellites)).toBe(0);
});

test("an exported file imports back without changes", async () => {
  await add("s1", { note: 'East, "wide"', sourceUrl: "https://example.com/a", polSkewOffsetDeg: 7 });
  const result = await planImport(ctx.db, "satellites", await exportSatellites(ctx.db));
  expect(result.ok && result.plan.ignoredColumns).toEqual([]);
  expect(result.ok && result.plan.rows.map((row) => row.kind)).toEqual(["same"]);
});

test("a backup restores into an empty database", async () => {
  await add("s1", { note: "it's\nmultiline; --> \"quoted\"" });
  await addTransponder(ctx.db, { satelliteSlug: "s1" });
  const dump = async () => (await Array.fromAsync(dumpDatabase(ctx.db))).join("");
  const before = await dump();
  await ctx.run(["channels", "transponders", "satellites", "audit_log"].map((table) => `DELETE FROM ${table}`));
  await ctx.run(before.split(/;\n(?=INSERT|$)/).filter(Boolean));
  expect(await dump()).toBe(before);
});

test("values that cannot be right are refused", () => {
  const read = (values: object) => satelliteFields.safeParse({ ...satellite, ...values });
  expect(read({ orbitalPosition: "181" }).success).toBe(false);
  expect(read({ orbitalPosition: "" }).success).toBe(false);
  expect(read({ sourceUrl: "javascript:alert(1)" }).success).toBe(false);
  expect(read({ orbitalPosition: "-180" }).data?.orbitalPosition).toBe(180);
  expect(read({ launchDate: "2026-13" }).success).toBe(false);
  expect(read({ launchDate: "2026-12" }).success).toBe(true);
});
