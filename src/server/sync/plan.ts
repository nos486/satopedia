import { changedFields, type Change, type Satellite } from "../changes";
import { OUT_OF_SERVICE } from "@/data/ring";
import type { GcatSatellite } from "./gcat";
import { compare, distance, identityOf, type Identity } from "./identity";

export const GCAT_NAME = "GCAT (J. McDowell, planet4589.org/space/gcat)";
export const GCAT_PAGE = "https://planet4589.org/space/gcat/";

/** Smaller differences are normal: satellites wander around the position they are assigned. */
const MOVED_DEG = 0.3;
/** Satellites at nearly the same place are shown as one position. */
const SAME_POSITION_DEG = 0.15;
/** Faster than this, a satellite is on its way and has no position of its own yet. */
const DRIFTING_DEG_PER_DAY = 0.25;

export type MatchReview = { id: string; kind: "match"; data: { source: GcatSatellite; candidates: string[] } };
export type InactiveReview = { id: string; kind: "inactive"; data: { slug: string } };
export type Review = MatchReview | InactiveReview;

export type CataloguePlan = {
  changes: Change[];
  reviews: Review[];
  counts: { read: number; created: number; updated: number; review: number; drifting: number };
};

const isDrifting = (s: GcatSatellite) => Math.abs(s.driftDegPerDay ?? 0) > DRIFTING_DEG_PER_DAY;

const identityOfSource = (s: GcatSatellite): Identity => s;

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
    status: "unknown",
    confidence: "secondary",
    note: OUT_OF_SERVICE[source.noradId] ?? (source.positionSource && `Position: ${source.positionSource}`),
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
    // An older note stays, because it may be an admin's.
    note: before.note ? null : (OUT_OF_SERVICE[source.noradId] ?? null),
  };
  // Rows from elsewhere keep their own spelling of the name and operator.
  if (before.sourceName === GCAT_NAME) Object.assign(wanted, { nameEn: source.name, operator: source.operator });

  // A position that was not measured is only for satellites that have none here yet.
  const moved = !source.positionSource && !isDrifting(source) && distance(before.orbitalPosition, source.position) > MOVED_DEG;
  if (moved && !before.lockedFields.includes("orbitalPosition")) {
    wanted.orbitalPosition = settle(source.position, positions);
    wanted.verifiedAt = source.measuredAt;
    if (before.confidence === "conflict") wanted.confidence = "secondary";
  }

  const after = { ...before };
  for (const [field, value] of Object.entries(wanted)) {
    if (value !== null && !before.lockedFields.includes(field)) Object.assign(after, { [field]: value });
  }
  const credited = before.sourceName.includes("GCAT") || before.lockedFields.includes("sourceName");
  if (!credited && changedFields(before, after).length > 0) after.sourceName = `${before.sourceName}; ${GCAT_NAME}`;
  return after;
}

/**
 * Works out what GCAT's list changes. Only certain matches are saved. Where a saved satellite might be the same one,
 * the choice goes to an admin instead of making a second copy.
 */
export function planCatalogue(
  saved: Satellite[],
  sources: GcatSatellite[],
  otherPositions: number[] = [],
  dismissed: Set<string> = new Set(),
): CataloguePlan {
  const positions = new Set([...saved.map((s) => s.orbitalPosition), ...otherPositions]);
  const slugs = new Set(saved.map((s) => s.slug));
  const partners = new Map<number, Satellite>(); // NORAD number to saved satellite

  // A pair is certain only when neither side has a second certain partner.
  const certain = (a: Satellite, b: GcatSatellite) => compare(identityOf(a), identityOfSource(b)) === "same";
  const taken = new Set<string>();
  for (const source of sources) {
    const same = saved.filter((s) => certain(s, source));
    const byNumber = same.find((s) => s.noradId === source.noradId);
    const only = byNumber ?? (same.length === 1 ? same[0] : undefined);
    if (!only || taken.has(only.slug)) continue;
    if (!byNumber && sources.some((other) => other !== source && certain(only, other))) continue;
    partners.set(source.noradId, only);
    taken.add(only.slug);
  }

  const plan: CataloguePlan = {
    changes: [],
    reviews: [],
    counts: { read: sources.length, created: 0, updated: 0, review: 0, drifting: 0 },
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
      (s) => !taken.has(s.slug) && compare(identityOf(s), identityOfSource(source)) !== "different",
    );
    const id = `match:${source.noradId}`;
    if (candidates.length > 0 || dismissed.has(id)) {
      review({ id, kind: "match", data: { source, candidates: candidates.map((s) => s.slug) } });
    } else if (isDrifting(source)) plan.counts.drifting++;
    else change(null, satelliteFrom(source, slugFor(source, slugs), positions));
  }

  const active = new Set(sources.map((s) => s.noradId));
  for (const s of saved) {
    if (s.noradId && !active.has(s.noradId) && s.status !== "retired") {
      review({ id: `inactive:${s.slug}`, kind: "inactive", data: { slug: s.slug } });
    }
  }
  return plan;
}
