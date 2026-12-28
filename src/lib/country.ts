import type { Locale } from "@/i18n/routing";

/** GCAT's state codes that differ from ISO 3166. */
const ISO_OF_GCAT: Record<string, string> = {
  B: "BE", D: "DE", DX: "DE", E: "ES", F: "FR", I: "IT", J: "JP", L: "LU", N: "NO", P: "PT", S: "SE", T: "TH",
  UK: "GB", UAE: "AE", PAR: "PA", MYM: "MM", GRD: "GD", GUF: "GF",
};
const ORGANISATIONS: Record<string, string> = {
  "I-ARAB": "Arabsat",
  "I-EUT": "Eutelsat",
  "I-INT": "Intelsat",
  "I-INM": "Inmarsat",
  "I-ESA": "ESA",
  "I-EUM": "EUMETSAT",
  "I-RASC": "RASCOM",
};

/** The name of an ISO 3166 code, or the code itself when it has none. */
export function countryName(code: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames(locale, { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The owner's country or organisation, from the code that GCAT gives it. */
export function ownerName(code: string, locale: Locale): string {
  if (code === "I-EU") return countryName("EU", locale);
  return ORGANISATIONS[code] ?? countryName(ISO_OF_GCAT[code] ?? code, locale);
}
