import { formatPosition } from "./format";
import type { Kind, Layer } from "./kinds";
import { normalize } from "./search";
import type { OrbitTrust, PositionTrust, ServiceTrust } from "./trust";
import type { coverage, satellites, spacecraft } from "@/db/schema";

type Row = typeof satellites.$inferSelect;

/** What the public pages need to know about each satellite in a list. */
export type SatelliteSummary = Pick<
  Row,
  "slug" | "nameEn" | "nameFa" | "operator" | "orbitalPosition" | "launchDate" | "bands" | "status" | "polSkewOffsetDeg" | "purpose"
> & {
  /** Empty when no source says what it is for. */
  kinds: Kind[];
  layer: Layer;
  /** The id of its system or brand in `GROUPS`. */
  group: string | null;
};

/** Everything the site knows about one satellite or fleet, of the ring or of another orbit. */
export type SatelliteDetails = Pick<
  Row,
  | "slug"
  | "nameEn"
  | "nameFa"
  | "operator"
  | "purpose"
  | "country"
  | "launchDate"
  | "bands"
  | "noradId"
  | "cosparId"
  | "manufacturer"
  | "launchMassKg"
  | "polSkewOffsetDeg"
  | "verifiedAt"
  | "note"
  | "sourceName"
  | "sourceUrl"
> &
  Pick<
    typeof spacecraft.$inferSelect,
    "members" | "lastLaunchDate" | "perigeeKm" | "apogeeKm" | "inclination" | "inclinations"
  > & {
    kinds: Kind[];
    layer: Layer | null;
    group: string | null;
    /** The position and confidence of a satellite of the ring; null for the others. A fleet has no status. */
    orbitalPosition: number | null;
    status: Row["status"] | null;
    /** How sure it is; see trust.ts. */
    trust: { service: ServiceTrust; position: PositionTrust | null; orbit: OrbitTrust | null };
    /** What a source says about whether it works. */
    service: { en: string; fa: string; source: string } | null;
    confidence: Row["confidence"] | null;
    /** Where it was last measured to be, if CelesTrak has it. */
    measured: { longitude: number; inclination: number; date: string } | null;
    /** The site's own words, which need no credit. */
    descriptionEn: string | null;
    descriptionFa: string | null;
    /** From Wikipedia, to be shown with a link to the article and its licence. */
    articleEn: WikipediaText | null;
    articleFa: WikipediaText | null;
    photo: Photo | null;
    /** The 3D model that an admin chose. */
    model: string | null;
    /** What sources say about its position, or null when that could not be read. */
    coverage: Omit<typeof coverage.$inferSelect, "positions" | "regions" | "visible">[] | null;
  };

export type WikipediaText = { title: string; text: string };
export type Photo = {
  url: string;
  credit: string | null;
  licence: string | null;
  licenceUrl: string | null;
  page: string | null;
  /** From an admin and not from Wikimedia Commons. */
  isUpload: boolean;
};
export const photoAddress = (name: string) => `/api/photos/${encodeURIComponent(name)}`;

/**
 * What the lists show at first. A satellite whose purpose is not known yet stays in, so that nobody misses
 * the one they are looking for.
 */
export const isForCommunications = (s: Pick<SatelliteSummary, "purpose">) =>
  s.purpose === null || s.purpose === "communications";

/** Longitude from -180 to 180, so that 200°E and 160°W are one place. */
export const wrapLongitude = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

export type PositionGroup<T> = { position: number; satellites: T[] };

/** Several satellites can share a position. Groups go from west to east. */
export function groupByPosition<T extends { orbitalPosition: number }>(satellites: readonly T[]): PositionGroup<T>[] {
  return [...Map.groupBy(satellites, (s) => s.orbitalPosition)]
    .map(([position, group]) => ({ position, satellites: group }))
    .sort((a, b) => a.position - b.position);
}

/** What a satellite is found by. */
export const satelliteKeys = (s: SatelliteSummary) =>
  [s.nameEn, s.nameFa ?? "", s.operator, formatPosition(s.orbitalPosition), String(s.orbitalPosition)]
    .filter(Boolean)
    .map(normalize);
