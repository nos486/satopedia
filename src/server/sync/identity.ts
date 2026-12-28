import type { Satellite } from "../changes";

/** What is known about a satellite wherever it is listed. */
export type Identity = {
  name: string;
  noradId: number | null;
  launchDate: string | null; // YYYY, YYYY-MM or YYYY-MM-DD
  position: number;
};

export const identityOf = (s: Satellite): Identity => ({
  name: s.nameEn,
  noradId: s.noradId,
  launchDate: s.launchDate,
  position: s.orbitalPosition,
});

// The same satellite is spelled differently from list to list.
const SPELLINGS: [RegExp, string][] = [
  [/^ekspress/, "express"],
  [/^intelsatis(?=\d)/, "intelsat"],
  [/^zhongxing/, "chinasat"],
  [/^eutelsat(?=hotbird|konnect)/, ""],
  [/^(eutelsat\d+)wb$/, "$1westb"],
  [/^sgs1$/, "hellassat4"], // SaudiGeoSat-1 is the same satellite
];

/** "Türksat 4B" and "TURKSAT-4B" give the same key. */
export function nameKey(name: string): string {
  const plain = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[^a-z0-9]/g, "");
  return SPELLINGS.reduce((key, [pattern, spelling]) => key.replace(pattern, spelling), plain);
}

/** Degrees between two positions, the short way around. */
export function distance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

const DAY = 86_400_000;

/** Lists use UTC or local time, so two full dates may be a day or two apart. */
export function sameLaunch(a: string | null, b: string | null): boolean | null {
  if (!a || !b) return null;
  if (a.length === 10 && b.length === 10) return Math.abs(Date.parse(a) - Date.parse(b)) <= 2 * DAY;
  const known = Math.min(a.length, b.length);
  return a.slice(0, known) === b.slice(0, known);
}

const firstWord = (name: string) => nameKey(name.split(/[\s\d-]/)[0] ?? "");

/**
 * "same" is safe to act on. "maybe" needs a person: only the name, or only the launch and position, agree.
 */
export function compare(a: Identity, b: Identity): "same" | "maybe" | "different" {
  if (a.noradId && b.noradId) return a.noradId === b.noradId ? "same" : "different";
  const launch = sameLaunch(a.launchDate, b.launchDate);
  const apart = distance(a.position, b.position);
  if (nameKey(a.name) === nameKey(b.name)) return launch ?? apart <= 1 ? "same" : "maybe";
  if (launch) return apart <= 1 ? "maybe" : "different";
  if (launch === null && apart <= 0.3 && firstWord(a.name) === firstWord(b.name) && firstWord(a.name)) {
    // "Astra 1L" and "Astra 1M" at one position are two satellites, not two spellings.
    const model = (name: string) => /\d.*/.exec(nameKey(name))?.[0];
    return model(a.name) && model(b.name) && model(a.name) !== model(b.name) ? "different" : "maybe";
  }
  return "different";
}
