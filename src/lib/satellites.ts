import { formatPosition } from "./format";
import type { Kind, Layer } from "./kinds";
import { normalize } from "./search";
import type { coverage, satellites } from "@/db/schema";

type Row = typeof satellites.$inferSelect;

/** What the public pages need to know about each satellite in a list. */
export type SatelliteSummary = Pick<
  Row,
  "slug" | "nameEn" | "nameFa" | "operator" | "orbitalPosition" | "launchDate" | "bands" | "status" | "polSkewOffsetDeg" | "purpose"
> & {
  /** Empty when no source says what it is for. */
  kinds: Kind[];
  layer: Layer;
};

/** What the scene on the home page adds to the list once a satellite is chosen. */
export type SatelliteDetails = Pick<
  Row,
  "country" | "manufacturer" | "launchMassKg" | "descriptionEn" | "descriptionFa" | "sourceName" | "sourceUrl"
> & {
  /** What sources say about its position, or null when that could not be read. */
  coverage:
    | Pick<
        typeof coverage.$inferSelect,
        | "id"
        | "areaEn"
        | "areaFa"
        | "countries"
        | "tvChannels"
        | "hdChannels"
        | "radioStations"
        | "networks"
        | "sourceName"
        | "sourceUrl"
        | "asOf"
      >[]
    | null;
};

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
