/*
 * What a satellite is for and how high it flies, in the words that visitors filter by. The browser loads this
 * file on the home page, so it stays small and imports nothing that runs.
 */
import type { PURPOSES } from "@/db/options";

export const KINDS = [
  "tv",
  "telecom",
  "internet",
  "weather",
  "navigation",
  "earth",
  "surveillance",
  "science",
  "technology",
  "crewed",
  "probe",
  "education",
] as const;
export type Kind = (typeof KINDS)[number];

/** From the ground up. */
export const LAYERS = ["lowest", "low", "medium", "geostationary", "high", "beyond"] as const;
export type Layer = (typeof LAYERS)[number];

export const RING_KM = 35_786;
/** Heights in km between which each layer lies. Orbits of the last two are not at one height. */
export const LAYER_KM: Record<Layer, readonly [number, number] | null> = {
  lowest: [160, 600],
  low: [600, 2000],
  medium: [2000, RING_KM],
  geostationary: [RING_KM, RING_KM],
  high: null,
  beyond: null,
};

/** GCAT's orbit classes. */
const LAYER_OF: Record<string, Layer> = {
  LLEO: "lowest",
  LEO: "low",
  MEO: "medium",
  GEO: "geostationary",
  HEO: "high",
  GTO: "high",
  VHEO: "high",
  DSO: "beyond",
  CLO: "beyond",
  EEO: "beyond",
  HCO: "beyond",
  PCO: "beyond",
  SSE: "beyond",
};
/** The layer of an orbit class such as "LLEO/I", or null for one that is in no layer. */
export const layerOf = (orbit: string): Layer | null => LAYER_OF[orbit.split("/")[0]!] ?? null;

/**
 * Satellites built to give internet access, by name. GCAT calls them all communications. Sources: Wikipedia
 * ("Satellite Internet access", "KA-SAT", "Eutelsat Konnect", "Sky Muster", "O3b mPOWER"), hughes.com (Jupiter
 * fleet, Al Yah 3), viasat.com, inmarsat.com (GX), and Aviation Week on Rassvet.
 */
const INTERNET =
  /^(starlink|oneweb|kuiper|amazon leo|qianfan|guowang|rassvet-1 no|o3b|viasat-\d|ka-?sat|(eutelsat )?konnect|echostar (17|19|xvii|xix)$|jupiter 3$|spaceway 3$|al yah 3$|sky muster|inmarsat (5f\d|gx))/i;
/** Companies whose satellites carry their own TV service. */
const TV_COMPANY = /^(directv|dish network)/i;
/** Military and relay satellites can share a position with TV satellites. */
const NOT_TV = /^(nro|us[as]f|us space force|pla|vvko|kvr|paradigm|hisdesat|it-amtbw|cnes|nasa|spawar)\b/i;

const KIND_OF: Record<(typeof PURPOSES)[number], Kind> = {
  communications: "telecom",
  weather: "weather",
  navigation: "navigation",
  earth: "earth",
  surveillance: "surveillance",
  science: "science",
  technology: "technology",
  crewed: "crewed",
  probe: "probe",
  education: "education",
};

type Described = { name: string; operator?: string; purpose: (typeof PURPOSES)[number] | null };

/**
 * Every kind a satellite is, in the order of `KINDS`; none when no source says. The name alone is enough for a
 * member of an internet fleet, such as "STARLINK-1234". `atTvPosition` says that TV is broadcast from its position.
 */
export function kindsOf({ name, operator = "", purpose }: Described, atTvPosition = false): Kind[] {
  const isInternet = INTERNET.test(name);
  const mayBeTv = (purpose === null || purpose === "communications") && !isInternet && !NOT_TV.test(operator);
  const isTv = mayBeTv && (atTvPosition || TV_COMPANY.test(operator));
  const kinds = new Set<Kind | null>([
    isTv ? "tv" : null,
    isTv || isInternet ? "telecom" : null,
    isInternet ? "internet" : null,
    purpose && KIND_OF[purpose],
  ]);
  return KINDS.filter((kind) => kinds.has(kind));
}
