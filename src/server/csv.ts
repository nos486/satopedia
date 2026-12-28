import { randomUUID, createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import type { Db } from "@/db";
import { coverage, satellites, transponders } from "@/db/schema";
import { formatNetwork } from "@/lib/coverage";
import {
  applyChanges,
  changedFields,
  isOneOf,
  loadTransponders,
  type Change,
  type Coverage,
  type Satellite,
  type Transponder,
} from "./changes";
import { compare, identityOf } from "./sync/identity";
import { DUPLICATE_RANGE_MHZ } from "./transponders";
import { coverageFields, invalidFields, satelliteFields, slugSchema, transponderFields } from "./validation";

export type ImportKind = "satellites" | "transponders" | "coverage";

const TRANSPONDER_COLUMNS = {
  orbital_position: "orbitalPosition",
  frequency_mhz: "frequencyMHz",
  polarization: "polarization",
  symbol_rate_ks: "symbolRateKs",
  fec: "fec",
  system: "system",
  modulation: "modulation",
  beam: "beam",
  satellite_slug: "satelliteSlug",
  origin: "origin",
  source: "sourceName",
  source_url: "sourceUrl",
  verified_at: "verifiedAt",
} as const;

const SATELLITE_COLUMNS = {
  name_en: "nameEn",
  name_fa: "nameFa",
  operator: "operator",
  orbital_position: "orbitalPosition",
  launch_date: "launchDate",
  bands: "bands",
  norad_id: "noradId",
  cospar_id: "cosparId",
  purpose: "purpose",
  manufacturer: "manufacturer",
  launch_mass_kg: "launchMassKg",
  country: "country",
  pol_skew_offset_deg: "polSkewOffsetDeg",
  status: "status",
  confidence: "confidence",
  description_en: "descriptionEn",
  description_fa: "descriptionFa",
  note: "note",
  source: "sourceName",
  source_url: "sourceUrl",
  verified_at: "verifiedAt",
} as const;

const COVERAGE_COLUMNS = {
  positions: "positions",
  area_en: "areaEn",
  area_fa: "areaFa",
  countries: "countries",
  regions: "regions",
  tv_channels: "tvChannels",
  hd_channels: "hdChannels",
  radio_stations: "radioStations",
  homes_millions: "homesMillions",
  viewers_millions: "viewersMillions",
  networks: "networks",
  platforms: "platforms",
  visible: "visible",
  source: "sourceName",
  source_url: "sourceUrl",
  as_of: "asOf",
} as const;

const COLUMNS: Record<ImportKind, Record<string, string>> = {
  satellites: SATELLITE_COLUMNS,
  transponders: TRANSPONDER_COLUMNS,
  coverage: COVERAGE_COLUMNS,
};

const REQUIRED: Record<ImportKind, string[]> = {
  satellites: ["slug", "name_en", "operator", "orbital_position"],
  transponders: ["orbital_position", "frequency_mhz", "polarization", "symbol_rate_ks", "system"],
  coverage: ["id", "positions", "area_en"],
};
// Known columns that an import reads but does not take over. New rows are always drafts.
const INFORMATIONAL: Record<ImportKind, string[]> = {
  satellites: ["locked_fields"],
  transponders: ["band", "status"],
  coverage: ["locked_fields", "satellites"],
};

export type Problem =
  | { type: "invalid"; fields: string[] }
  | { type: "repeated"; line: number }
  | { type: "ambiguous" }
  | { type: "unknownSatellite" }
  | { type: "noradTaken"; satellite: string };

export type PlannedRow = {
  line: number;
  kind: "new" | "changed" | "same" | "bad";
  label: string;
  changes: { field: string; from: unknown; to: unknown }[];
  problem?: Problem;
  similar: string[]; // labels of probable duplicates
  lockedFields: string[]; // differences ignored because an admin edited the field
};

export type ImportPlan = { rows: PlannedRow[]; ignoredColumns: string[]; digest: string };
export type PlanResult =
  | { ok: true; plan: ImportPlan; changes: Map<number, Change> }
  | { ok: false; reason: "unreadable" | "empty" }
  | { ok: false; reason: "columns"; missing: string[] };

type Row = { line: number; cells: Record<string, string> };

const transponderLabel = (t: Pick<Transponder, "orbitalPosition" | "frequencyMHz" | "polarization" | "symbolRateKs">) =>
  `${t.orbitalPosition}° ${t.frequencyMHz} ${t.polarization} ${t.symbolRateKs}`;
const tuningKey = (t: Pick<Transponder, "orbitalPosition" | "frequencyMHz" | "polarization" | "symbolRateKs">) =>
  [t.orbitalPosition, t.frequencyMHz, t.polarization, t.symbolRateKs].join("|");

function readRows(text: string): { columns: string[]; rows: Row[] } | null {
  let columns: string[] = [];
  try {
    const records = parse(text, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      info: true,
      columns: (header: string[]) => (columns = header.map((name) => name.trim().toLowerCase())),
    }) as unknown as { record: Record<string, string>; info: { lines: number } }[];
    return { columns, rows: records.map(({ record, info }) => ({ line: info.lines, cells: record })) };
  } catch {
    return null;
  }
}

/** Works out what a file would do, without saving anything. */
export async function planImport(db: Db, kind: ImportKind, text: string): Promise<PlanResult> {
  const file = readRows(text);
  if (!file) return { ok: false, reason: "unreadable" };
  const missing = REQUIRED[kind].filter((column) => !file.columns.includes(column));
  if (missing.length > 0) return { ok: false, reason: "columns", missing };
  if (file.rows.length === 0) return { ok: false, reason: "empty" };

  const changes = new Map<number, Change>();
  const plan = { satellites: planSatellites, transponders: planTransponders, coverage: planCoverage }[kind];
  const rows = await plan(db, file.rows, changes);

  const known = [
    kind === "satellites" ? "slug" : "id",
    ...Object.keys(COLUMNS[kind]),
    ...INFORMATIONAL[kind],
  ];
  return {
    ok: true,
    changes,
    plan: {
      rows,
      ignoredColumns: file.columns.filter((column) => !known.includes(column)),
      digest: createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
    },
  };
}

const badRow = (line: number, label: string, problem: Problem): PlannedRow => ({
  line,
  kind: "bad",
  label,
  problem,
  changes: [],
  similar: [],
  lockedFields: [],
});

/** The file's non-empty cells under their field names. An empty cell never clears a saved value. */
function filledCells(cells: Record<string, string>, columns: Record<string, string>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(columns).flatMap(([column, field]) => {
      const value = cells[column];
      if (!value) return [];
      return [[field, field === "bands" ? value.split(/[;,\s]+/).filter(Boolean) : value]];
    }),
  );
}

const describe = (before: object, after: object) =>
  changedFields(before, after).map((field) => ({
    field,
    from: (before as Record<string, unknown>)[field],
    to: (after as Record<string, unknown>)[field],
  }));

async function planSatellites(db: Db, rows: Row[], changes: Map<number, Change>): Promise<PlannedRow[]> {
  const saved = await db.select().from(satellites);
  const bySlug = new Map(saved.map((row) => [row.slug, row]));
  const named = new Set(rows.map((row) => row.cells.slug));
  const seen = new Map<string, number>();
  const numbers = new Map(saved.flatMap((row) => (row.noradId ? [[row.noradId, row.slug] as const] : [])));

  return rows.map(({ line, cells }) => {
    const slug = slugSchema.safeParse(cells.slug);
    const label = cells.name_en || cells.slug || "";
    if (!slug.success) return badRow(line, label, { type: "invalid", fields: ["slug"] });

    const given = filledCells(cells, SATELLITE_COLUMNS);
    const parsedFor = (before: Satellite | null) =>
      satelliteFields.safeParse({
        ...(before ?? { bands: [], status: "unknown", confidence: "secondary", sourceName: "CSV" }),
        ...given,
      });
    const alone = parsedFor(null);

    // A satellite that a sync added may have another slug than the file gives it.
    let before = bySlug.get(slug.data) ?? null;
    let similar: Satellite[] = [];
    if (!before && alone.success) {
      const incoming = identityOf({ slug: slug.data, ...alone.data, lockedFields: [] });
      const others = saved.filter((row) => !named.has(row.slug));
      const same = others.filter((row) => compare(incoming, identityOf(row)) === "same");
      if (same.length === 1) before = same[0]!;
      else similar = same.length > 1 ? same : others.filter((row) => compare(incoming, identityOf(row)) === "maybe");
    }

    const key = before?.slug ?? slug.data;
    const firstLine = seen.get(key);
    if (firstLine !== undefined) return badRow(line, label, { type: "repeated", line: firstLine });
    seen.set(key, line);

    const parsed = before ? parsedFor(before) : alone;
    if (!parsed.success) return badRow(line, label, { type: "invalid", fields: invalidFields(parsed.error) });
    const { noradId } = parsed.data;
    const owner = noradId === null ? undefined : numbers.get(noradId);
    if (owner !== undefined && owner !== key) return badRow(line, label, { type: "noradTaken", satellite: owner });
    if (noradId !== null) numbers.set(noradId, key);

    if (!before) {
      changes.set(line, { entity: "satellite", before, after: { slug: key, ...parsed.data, lockedFields: [] } });
      return { line, kind: "new", label, changes: [], similar: similar.map((row) => row.nameEn), lockedFields: [] };
    }
    const { after, locked } = keepLocked<Satellite>(before, { ...before, ...parsed.data });
    const differences = describe(before, after);
    if (differences.length > 0) changes.set(line, { entity: "satellite", before, after });
    return {
      line,
      kind: differences.length > 0 ? "changed" : "same",
      label,
      changes: differences,
      similar: [],
      lockedFields: locked,
    };
  });
}

/** `after` without the changes to fields that an admin locked, and the names of those fields. */
function keepLocked<T extends { lockedFields: string[] }>(before: T, after: T): { after: T; locked: string[] } {
  const locked = changedFields(before, after).filter((field) => before.lockedFields.includes(field));
  const kept = Object.fromEntries(locked.map((field) => [field, before[field as keyof T]]));
  return { after: { ...after, ...kept }, locked };
}

async function planCoverage(db: Db, rows: Row[], changes: Map<number, Change>): Promise<PlannedRow[]> {
  const saved = new Map((await db.select().from(coverage)).map((row) => [row.id, row]));
  const seen = new Map<string, number>();

  return rows.map(({ line, cells }) => {
    const label = `${cells.positions}° ${cells.area_en}`;
    const id = slugSchema.safeParse(cells.id);
    if (!id.success) return badRow(line, label, { type: "invalid", fields: ["id"] });
    const firstLine = seen.get(id.data);
    if (firstLine !== undefined) return badRow(line, label, { type: "repeated", line: firstLine });
    seen.set(id.data, line);

    const before = saved.get(id.data) ?? null;
    const parsed = coverageFields.safeParse({
      ...(before ?? { visible: true, sourceName: "CSV" }),
      ...filledCells(cells, COVERAGE_COLUMNS),
    });
    if (!parsed.success) return badRow(line, label, { type: "invalid", fields: invalidFields(parsed.error) });
    if (!before) {
      changes.set(line, { entity: "coverage", before, after: { id: id.data, ...parsed.data, lockedFields: [] } });
      return { line, kind: "new", label, changes: [], similar: [], lockedFields: [] };
    }
    const { after, locked } = keepLocked<Coverage>(before, { ...before, ...parsed.data });
    const differences = describe(before, after);
    if (differences.length > 0) changes.set(line, { entity: "coverage", before, after });
    return {
      line,
      kind: differences.length > 0 ? "changed" : "same",
      label,
      changes: differences,
      similar: [],
      lockedFields: locked,
    };
  });
}

async function planTransponders(db: Db, rows: Row[], changes: Map<number, Change>): Promise<PlannedRow[]> {
  const positions = new Set(rows.map((row) => Number(row.cells.orbital_position)).filter(Number.isFinite));
  const slugs = new Set(rows.map((row) => row.cells.satellite_slug).filter((slug) => slug !== undefined));
  const [atPositions, byGivenId, knownSatellites] = await Promise.all([
    loadTransponders(db, isOneOf(transponders.orbitalPosition, [...positions])),
    loadTransponders(db, isOneOf(transponders.id, rows.flatMap((row) => row.cells.id || []))),
    db.select({ slug: satellites.slug }).from(satellites).where(isOneOf(satellites.slug, [...slugs])),
  ]);
  const satelliteSlugs = new Set(knownSatellites.map((row) => row.slug));
  const byId = new Map([...atPositions, ...byGivenId].map((t) => [t.id, t]));
  const byTuning = Map.groupBy(byId.values(), tuningKey);
  const seen = new Map<string, number>();

  const planned = rows.map(({ line, cells }): PlannedRow => {
    const given = filledCells(cells, TRANSPONDER_COLUMNS);
    const label = [cells.orbital_position, cells.frequency_mhz, cells.polarization, cells.symbol_rate_ks].join(" ");
    const parsedFor = (before: Transponder | null) =>
      transponderFields.safeParse({ ...(before ?? { origin: "import", status: "draft", sourceName: "CSV" }), ...given });

    // Read the row by itself first: its tuning values are what finds the saved row.
    const alone = parsedFor(null);
    if (!alone.success) return badRow(line, label, { type: "invalid", fields: invalidFields(alone.error) });

    const sameTuning = byTuning.get(tuningKey(alone.data)) ?? [];
    const before = (cells.id && byId.get(cells.id)) || (sameTuning.length === 1 ? sameTuning[0]! : null);
    if (!before && sameTuning.length > 1) return badRow(line, label, { type: "ambiguous" });

    const key = before?.id ?? tuningKey(alone.data);
    const firstLine = seen.get(key);
    if (firstLine !== undefined) return badRow(line, label, { type: "repeated", line: firstLine });
    seen.set(key, line);

    if (alone.data.satelliteSlug && !satelliteSlugs.has(alone.data.satelliteSlug)) {
      return badRow(line, label, { type: "unknownSatellite" });
    }
    if (!before) {
      const after = { id: randomUUID(), ...alone.data, channels: [] };
      changes.set(line, { entity: "transponder", before, after });
      return { line, kind: "new", label: transponderLabel(after), changes: [], similar: [], lockedFields: [] };
    }

    const merged = parsedFor(before);
    if (!merged.success) return badRow(line, label, { type: "invalid", fields: invalidFields(merged.error) });
    // Where a saved row first came from does not change because a file repeats it.
    const after: Transponder = { ...before, ...merged.data, origin: before.origin };
    const differences = describe(before, after);
    if (differences.length > 0) changes.set(line, { entity: "transponder", before, after });
    return {
      line,
      kind: differences.length > 0 ? "changed" : "same",
      label: transponderLabel(after),
      changes: differences,
      similar: [],
      lockedFields: [],
    };
  });

  addSimilar(planned, changes, atPositions);
  return planned;
}

/** Marks incoming rows that are within 2 MHz of another row in the file or the database. */
function addSimilar(planned: PlannedRow[], changes: Map<number, Change>, saved: Transponder[]) {
  const incoming = planned.flatMap((row) => {
    const change = changes.get(row.line);
    return change?.entity === "transponder" && change.after ? [{ row, t: change.after }] : [];
  });
  const replaced = new Set(incoming.map(({ t }) => t.id));
  const all = [
    ...incoming.map(({ t }) => t),
    ...saved.filter((t) => !replaced.has(t.id) && t.status !== "archived"),
  ];
  const groups = Map.groupBy(all, (t) => `${t.orbitalPosition}|${t.polarization}`);
  for (const { row, t } of incoming) {
    const tuningIsNew = row.kind === "new" || row.changes.some(({ field }) => ["frequencyMHz", "polarization", "orbitalPosition"].includes(field));
    if (!tuningIsNew) continue;
    row.similar = (groups.get(`${t.orbitalPosition}|${t.polarization}`) ?? [])
      .filter((other) => other.id !== t.id && Math.abs(other.frequencyMHz - t.frequencyMHz) <= DUPLICATE_RANGE_MHZ)
      .map(transponderLabel);
  }
}

/** Saves a file the admin has previewed. `digest` proves the result is still what the preview showed. */
export async function runImport(
  db: Db,
  userId: string,
  kind: ImportKind,
  text: string,
  digest: string,
  skipLines: number[] = [],
): Promise<{ ok: true; count: number } | { ok: false; result: PlanResult }> {
  const result = await planImport(db, kind, text);
  if (!result.ok || result.plan.digest !== digest) return { ok: false, result };
  const skipped = new Set(skipLines);
  const chosen = [...result.changes].filter(([line]) => !skipped.has(line)).map(([, change]) => change);
  const { count } = await applyChanges(db, userId, "import", chosen);
  return { ok: true, count };
}

export async function exportSatellites(db: Db): Promise<string> {
  const rows = await db.select().from(satellites).orderBy(satellites.orbitalPosition, satellites.slug);
  const columns = Object.entries(SATELLITE_COLUMNS);
  return toCsv(
    ["slug", ...columns.map(([column]) => column), "locked_fields"],
    rows.map((row) => [
      row.slug,
      ...columns.map(([, field]) => (field === "bands" ? row.bands.join(";") : row[field])),
      row.lockedFields.join(";"),
    ]),
  );
}

export async function exportTransponders(db: Db): Promise<string> {
  const rows = await db.select().from(transponders).orderBy(transponders.orbitalPosition, transponders.frequencyMHz);
  const columns = Object.entries(TRANSPONDER_COLUMNS);
  return toCsv(
    ["id", ...columns.map(([column]) => column), "status"],
    rows.map((row) => [row.id, ...columns.map(([, field]) => row[field]), row.status]),
  );
}

export async function exportCoverage(db: Db): Promise<string> {
  const rows = await db.select().from(coverage).orderBy(coverage.id);
  const columns = Object.entries(COVERAGE_COLUMNS);
  return toCsv(
    ["id", ...columns.map(([column]) => column), "locked_fields"],
    rows.map((row) => [
      row.id,
      ...columns.map(([, field]) => {
        if (field === "networks") return row.networks.map(formatNetwork).join("; ");
        const value = row[field];
        return Array.isArray(value) ? value.join("; ") : typeof value === "boolean" ? String(value) : value;
      }),
      row.lockedFields.join(";"),
    ]),
  );
}

const toCsv = (header: string[], rows: unknown[][]) => stringify([header, ...rows], { bom: true });
