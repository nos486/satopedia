/*
 * How sure the site is of what it shows. GCAT calls its list "payloads which are or may be still transmitting", with a
 * status that "is often a guess", and gives low orbits as they were in the first weeks after launch.
 */
import type { satellites, spacecraft } from "@/db/schema";

/**
 * Where the word that a satellite works comes from: `known` from a source about its service or an admin, `operator` from
 * its operator's own list, `unlisted` when not even GCAT counts it any more, and `guess` when only GCAT does.
 */
export type ServiceTrust = "known" | "operator" | "unlisted" | "guess";
/** `old` is a measured position that has not been confirmed for long, which happens to secret satellites. */
export type PositionTrust = "measured" | "old" | "published";
/** `launch`: only the orbit of the first weeks is known. */
export type OrbitTrust = "measured" | "published" | "launch";

const OLD_DAYS = 180;

type RingRow = Pick<typeof satellites.$inferSelect, "status" | "confidence" | "noradId" | "verifiedAt">;

export function ringTrust(row: RingRow, now: number): { service: ServiceTrust; position: PositionTrust } {
  const age = row.verifiedAt ? (now - Date.parse(row.verifiedAt)) / 86_400_000 : null;
  return {
    service:
      row.status !== "unknown" ? "known" : row.noradId === null ? "unlisted" : row.confidence === "official" ? "operator" : "guess",
    position: age === null ? "published" : age > OLD_DAYS ? "old" : "measured",
  };
}

export const orbitTrust = (row: Pick<typeof spacecraft.$inferSelect, "orbitFrom" | "perigeeKm">): OrbitTrust | null =>
  row.perigeeKm === null ? null : (row.orbitFrom ?? "launch");
