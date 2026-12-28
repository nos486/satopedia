import { randomUUID } from "node:crypto";
import { and, asc, count, eq, gte, lte, ne, type SQL } from "drizzle-orm";
import type { Db } from "@/db";
import { ORIGINS, POLARIZATIONS, TRANSPONDER_STATUSES } from "@/db/options";
import { satellites, transponders } from "@/db/schema";
import { applyChanges, isOneOf, loadTransponders, type AuditAction, type Channel, type Transponder } from "./changes";
import type { TransponderFields } from "./validation";

export const DUPLICATE_RANGE_MHZ = 2;
export const PAGE_SIZE = 100;

export type TransponderFilter = {
  position?: number;
  polarization?: Transponder["polarization"];
  status?: Transponder["status"];
  origin?: Transponder["origin"];
  satellite?: string;
  frequency?: number;
};

const oneOf = <T extends string>(options: readonly T[], value: string | undefined): T | undefined =>
  options.find((option) => option === value);
const number = (value: string | undefined) =>
  value?.trim() && Number.isFinite(Number(value)) ? Number(value) : undefined;

export function parseFilter(params: Record<string, string | string[] | undefined>): TransponderFilter {
  const get = (key: string) => (typeof params[key] === "string" ? params[key] : undefined);
  return {
    position: number(get("position")),
    polarization: oneOf(POLARIZATIONS, get("polarization")),
    status: oneOf(TRANSPONDER_STATUSES, get("status")),
    origin: oneOf(ORIGINS, get("origin")),
    satellite: get("satellite")?.trim() || undefined,
    frequency: number(get("frequency")),
  };
}

function filterToSql(filter: TransponderFilter): SQL | undefined {
  return and(
    filter.position === undefined ? undefined : eq(transponders.orbitalPosition, filter.position),
    filter.polarization && eq(transponders.polarization, filter.polarization),
    filter.status && eq(transponders.status, filter.status),
    filter.origin && eq(transponders.origin, filter.origin),
    filter.satellite ? eq(transponders.satelliteSlug, filter.satellite) : undefined,
    // Receivers and lists round differently, so a search finds the neighbours too.
    filter.frequency === undefined ? undefined : gte(transponders.frequencyMHz, filter.frequency - DUPLICATE_RANGE_MHZ),
    filter.frequency === undefined ? undefined : lte(transponders.frequencyMHz, filter.frequency + DUPLICATE_RANGE_MHZ),
  );
}

export async function listTransponders(db: Db, filter: TransponderFilter, page = 1) {
  const where = filterToSql(filter);
  const [rows, totals] = await db.batch([
    db
      .select()
      .from(transponders)
      .where(where)
      .orderBy(asc(transponders.orbitalPosition), asc(transponders.frequencyMHz), asc(transponders.id))
      .limit(PAGE_SIZE)
      .offset((Math.max(1, page) - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(transponders).where(where),
  ]);
  return { rows, total: totals[0]!.total };
}

export async function listPositions(db: Db): Promise<number[]> {
  const rows = await db
    .selectDistinct({ position: transponders.orbitalPosition })
    .from(transponders)
    .orderBy(asc(transponders.orbitalPosition));
  return rows.map((row) => row.position);
}

export async function getTransponder(db: Db, id: string): Promise<Transponder | null> {
  return (await loadTransponders(db, eq(transponders.id, id)))[0] ?? null;
}

/** Transponders that are probably the same one. They are reported, never merged. */
export function findNearDuplicates(
  db: Db,
  t: Pick<Transponder, "orbitalPosition" | "polarization" | "frequencyMHz">,
  exceptId?: string,
) {
  return db
    .select()
    .from(transponders)
    .where(
      and(
        eq(transponders.orbitalPosition, t.orbitalPosition),
        eq(transponders.polarization, t.polarization),
        gte(transponders.frequencyMHz, t.frequencyMHz - DUPLICATE_RANGE_MHZ),
        lte(transponders.frequencyMHz, t.frequencyMHz + DUPLICATE_RANGE_MHZ),
        ne(transponders.status, "archived"),
        exceptId ? ne(transponders.id, exceptId) : undefined,
      ),
    );
}

const today = () => new Date().toISOString().slice(0, 10);

/** Publishing is the moment an admin vouches for a row, so it sets the verification date. */
function stampPublication<T extends Pick<Transponder, "status" | "verifiedAt">>(before: Transponder | null, after: T): T {
  const isNewlyPublished = after.status === "published" && before?.status !== "published";
  const dateWasChosen = after.verifiedAt !== null && after.verifiedAt !== (before?.verifiedAt ?? null);
  return isNewlyPublished && !dateWasChosen ? { ...after, verifiedAt: today() } : after;
}

export type SaveResult = { ok: true; id: string; changed: boolean } | { ok: false; reason: "missing" | "satellite" };

export async function saveTransponder(
  db: Db,
  userId: string,
  id: string | null,
  fields: TransponderFields,
  channels: Channel[],
): Promise<SaveResult> {
  const before = id ? await getTransponder(db, id) : null;
  if (id && !before) return { ok: false, reason: "missing" };
  if (fields.satelliteSlug && !(await satelliteExists(db, fields.satelliteSlug))) {
    return { ok: false, reason: "satellite" };
  }
  // Channel IDs from the form are only trusted when they already belong to this transponder.
  const known = new Set(before?.channels.map((channel) => channel.id));
  const after = stampPublication(before, {
    id: before?.id ?? randomUUID(),
    ...fields,
    channels: channels.map((channel) => ({ ...channel, id: known.has(channel.id) ? channel.id : randomUUID() })),
  });
  const { count: changed } = await applyChanges(db, userId, before ? "update" : "create", [
    { entity: "transponder", before, after },
  ]);
  return { ok: true, id: after.id, changed: changed > 0 };
}

async function satelliteExists(db: Db, slug: string): Promise<boolean> {
  return (await db.$count(satellites, eq(satellites.slug, slug))) > 0;
}

export type BulkPatch = Partial<
  Pick<Transponder, "status" | "satelliteSlug" | "beam" | "sourceName" | "sourceUrl" | "verifiedAt">
>;
export type Selection = { ids: string[] } | { filter: TransponderFilter };

export async function patchTransponders(
  db: Db,
  userId: string,
  selection: Selection,
  patch: BulkPatch,
): Promise<{ ok: true; count: number } | { ok: false; reason: "satellite" }> {
  if (patch.satelliteSlug && !(await satelliteExists(db, patch.satelliteSlug))) {
    return { ok: false, reason: "satellite" };
  }
  const where = "ids" in selection ? isOneOf(transponders.id, selection.ids) : filterToSql(selection.filter);
  const rows = await loadTransponders(db, where);
  const onlyStatus = Object.keys(patch).length === 1 ? patch.status : undefined;
  const action: AuditAction = onlyStatus === "published" ? "publish" : onlyStatus === "archived" ? "archive" : "bulk";
  const { count } = await applyChanges(
    db,
    userId,
    action,
    rows.map((before) => ({
      entity: "transponder",
      before,
      after: stampPublication(before, { ...before, ...patch }),
    })),
  );
  return { ok: true, count };
}
