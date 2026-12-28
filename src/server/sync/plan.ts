import { changedFields, type Change, type Satellite } from "../changes";
import { NAMES, serviceOf } from "@/data/corrections";
import type { GcatSatellite } from "./gcat";
import { compare, distance, identityOf, nameKey, type Identity } from "./identity";

export const GCAT_NAME = "GCAT (J. McDowell, planet4589.org/space/gcat)";
export const GCAT_PAGE = "https://planet4589.org/space/gcat/";

/** Smaller differences are normal: satellites wander around the position they are assigned. */
const MOVED_DEG = 0.3;
/** Satellites at nearly the same place are shown as one position. */
const SAME_POSITION_DEG = 0.15;
/** Faster than this, a satellite is on its way and has no position of its own yet. */
const DRIFTING_DEG_PER_DAY = 0.25;
/** A measurement that agrees with the saved position is noted this often, and not in every daily run. */
const CONFIRM_DAYS = 30;

export type MatchReview = { id: string; kind: "match"; data: { source: GcatSatellite; candidates: string[] } };
export type InactiveReview = { id: string; kind: "inactive"; data: { slug: string } };
export type Review = MatchReview | InactiveReview;

export type CataloguePlan = {
  changes: Change[];
  reviews: Review[];
  counts: { read: number; created: number; updated: number; merged: number; review: number; drifting: number };
};

const isDrifting = (s: GcatSatellite) => Math.abs(s.driftDegPerDay ?? 0) > DRIFTING_DEG_PER_DAY;

/** The satellite under each of its names. */
const identitiesOfSource = (s: GcatSatellite): Identity[] =>
  [s.name, ...(NAMES[s.noradId]?.also ?? [])].map((name) => ({ ...s, name }));

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** The position already in use next to a measured one, or the measured one with a single decimal. */
function settle(measured: number, positions: Set<number>): number {
  const nearest = [...positions].sort((a, b) => distance(a, measured) - distance(b, measured))[0];
  if (nearest !== undefined && distance(nearest, measured) <= SAME_POSITION_DEG) return nearest;
  const rounded = Math.round(measured * 10) / 10 + 0;
  const position = rounded === -180 ? 180 : rounded;
  positions.add(position);
  return position;
}

export function slugFor(source: Pick<GcatSatellite, "name" | "noradId">, taken: Set<string>): string {
  const plain = source.name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
    .replace(/-$/, "");
  const slug = plain && !taken.has(plain) ? plain : [plain, source.noradId].filter(Boolean).join("-");
  taken.add(slug);
  return slug;
}

export function satelliteFrom(source: GcatSatellite, slug: string, positions: Set<number>): Satellite {
  return {
    slug,
    nameEn: source.name,
    nameFa: null,
    descriptionEn: null,
    descriptionFa: null,
    noradId: source.noradId,
    orbitalPosition: settle(source.position, positions),
    operator: source.operator,
    launchDate: source.launchDate,
    bands: [],
    cosparId: source.cosparId,
    purpose: source.purpose,
    manufacturer: source.manufacturer,
    launchMassKg: source.launchMassKg,
    country: source.country,
    polSkewOffsetDeg: null,
    status: serviceOf({ noradId: source.noradId, slug })?.status ?? "unknown",
    confidence: "secondary",
    note: source.positionSource && `Position: ${source.positionSource}`,
    lockedFields: [],
    sourceName: GCAT_NAME,
    sourceUrl: GCAT_PAGE,
    verifiedAt: source.measuredAt,
  };
}

/** GCAT's values over a saved satellite. What an admin edited stays, and so does what GCAT does not know. */
export function updateFrom(before: Satellite, source: GcatSatellite, positions: Set<number>): Satellite {
  const wanted: Partial<Satellite> = {
    noradId: source.noradId,
    launchDate: source.launchDate,
    cosparId: source.cosparId,
    purpose: source.purpose,
    manufacturer: source.manufacturer,
    launchMassKg: source.launchMassKg,
    country: source.country,
  };
  // Rows from elsewhere keep their own spelling of the name and operator.
  if (before.sourceName === GCAT_NAME) Object.assign(wanted, { nameEn: source.name, operator: source.operator });
  // One that is known by two names shows both, and whose it is.
  else if (NAMES[source.noradId]?.also) Object.assign(wanted, { nameEn: source.name, operator: source.operator });

  // A position that was not measured is only for satellites that have none here yet.
  const moved = !source.positionSource && !isDrifting(source) && distance(before.orbitalPosition, source.position) > MOVED_DEG;
  if (moved && !before.lockedFields.includes("orbitalPosition")) {
    wanted.orbitalPosition = settle(source.position, positions);
    wanted.verifiedAt = source.measuredAt;
    if (before.confidence === "conflict") wanted.confidence = "secondary";
  }
  const isConfirmed = !moved && !source.positionSource && !isDrifting(source) && source.measuredAt !== null;
  if (isConfirmed && (!before.verifiedAt || daysBetween(before.verifiedAt, source.measuredAt!) > CONFIRM_DAYS)) {
    wanted.verifiedAt = source.measuredAt;
  }

  if (before.status === "unknown") wanted.status = serviceOf({ noradId: source.noradId, slug: before.slug })?.status;

  const after = { ...before };
  for (const [field, value] of Object.entries(wanted)) {
    if (value != null && !before.lockedFields.includes(field)) Object.assign(after, { [field]: value });
  }
  const credited = before.sourceName.includes("GCAT") || before.lockedFields.includes("sourceName");
  if (!credited && changedFields(before, after).length > 0) after.sourceName = `${before.sourceName}; ${GCAT_NAME}`;
  return after;
}

/** The row to keep of a satellite that was saved more than once, and those to remove. */
function settleDoubles(partner: Satellite, source: GcatSatellite, saved: Satellite[], inUse: Set<string>) {
  const names = NAMES[source.noradId];
  if (!names) return { keep: partner, remove: [] };
  const keys = new Set([names.name, ...(names.also ?? [])].map(nameKey));
  const isFree = (row: Satellite) => row.lockedFields.length === 0 && !inUse.has(row.slug);
  // The names were looked up one by one, so they count for more than a launch date that a list got wrong.
  const others = saved.filter((row) => row.slug !== partner.slug && row.noradId === null && keys.has(nameKey(row.nameEn)));
  // The row that GCAT made under the old name gives way to the one that has the name of today.
  const isCurrent = (row: Satellite) => nameKey(row.nameEn) === nameKey(names.name);
  const named = isCurrent(partner) ? undefined : others.find(isCurrent);
  if (named && partner.sourceName === GCAT_NAME && isFree(partner)) {
    return { keep: named, remove: [partner, ...others.filter((row) => row !== named && isFree(row))] };
  }
  return { keep: partner, remove: others.filter(isFree) };
}

/**
 * Works out what GCAT's list changes. Only certain matches are saved. Where a saved satellite might be the same one,
 * the choice goes to an admin instead of making a second copy. A satellite that was saved twice, under its old name and
 * its new one, becomes one again, unless something hangs on the second row: `inUse` holds the slugs of those.
 */
export function planCatalogue(
  saved: Satellite[],
  sources: GcatSatellite[],
  otherPositions: number[] = [],
  dismissed: Set<string> = new Set(),
  inUse: Set<string> = new Set(),
): CataloguePlan {
  const positions = new Set([...saved.map((s) => s.orbitalPosition), ...otherPositions]);
  const slugs = new Set(saved.map((s) => s.slug));
  const partners = new Map<number, Satellite>(); // NORAD number to saved satellite

  // A pair is certain only when neither side has a second certain partner.
  const certain = (a: Satellite, b: GcatSatellite) => identitiesOfSource(b).some((identity) => compare(identityOf(a), identity) === "same");
  const taken = new Set<string>();
  const doubles: Satellite[] = [];
  for (const source of sources) {
    const same = saved.filter((s) => certain(s, source));
    const byNumber = same.find((s) => s.noradId === source.noradId);
    const only = byNumber ?? (same.length === 1 ? same[0] : undefined);
    if (!only || taken.has(only.slug)) continue;
    if (!byNumber && sources.some((other) => other !== source && certain(only, other))) continue;
    const { keep, remove } = settleDoubles(only, source, saved.filter((s) => !taken.has(s.slug)), inUse);
    partners.set(source.noradId, keep);
    taken.add(keep.slug);
    for (const row of remove) {
      taken.add(row.slug);
      doubles.push(row);
    }
  }

  const plan: CataloguePlan = {
    changes: [],
    reviews: [],
    counts: { read: sources.length, created: 0, updated: 0, merged: 0, review: 0, drifting: 0 },
  };
  const change = (before: Satellite | null, after: Satellite) => {
    if (before && changedFields(before, after).length === 0) return;
    plan.changes.push({ entity: "satellite", before, after });
    plan.counts[before ? "updated" : "created"]++;
  };
  const review = (item: Review) => {
    if (dismissed.has(item.id)) return;
    plan.reviews.push(item);
    plan.counts.review++;
  };

  for (const source of sources) {
    const partner = partners.get(source.noradId);
    if (partner) {
      change(partner, updateFrom(partner, source, positions));
      continue;
    }
    const candidates = saved.filter(
      (s) => !taken.has(s.slug) && identitiesOfSource(source).some((identity) => compare(identityOf(s), identity) !== "different"),
    );
    const id = `match:${source.noradId}`;
    // An answer not to ask again ends the question. Once no saved satellite can be the same one, there is none.
    if (candidates.length > 0) {
      review({ id, kind: "match", data: { source, candidates: candidates.map((s) => s.slug) } });
    } else if (isDrifting(source)) plan.counts.drifting++;
    else change(null, satelliteFrom(source, slugFor(source, slugs), positions));
  }

  for (const row of doubles) {
    plan.changes.push({ entity: "satellite", before: row, after: null });
    plan.counts.merged++;
  }

  const active = new Set(sources.map((s) => s.noradId));
  for (const s of saved) {
    if (taken.has(s.slug)) continue;
    // Those that GCAT does not list, because they no longer work.
    const service = serviceOf(s);
    if (service && s.status === "unknown" && !s.lockedFields.includes("status")) {
      change(s, { ...s, status: service.status });
      continue;
    }
    if (s.noradId && !active.has(s.noradId) && s.status !== "retired") {
      review({ id: `inactive:${s.slug}`, kind: "inactive", data: { slug: s.slug } });
    }
  }
  return plan;
}
