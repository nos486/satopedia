import type { Locale } from "@/i18n/routing";

// Numbers use Latin digits in both languages, so that they can be copied into a receiver as they are.
const trimmed = (value: number, digits: number) => String(Number(value.toFixed(digits)));

/** 42 → 42°E, -7 → 7°W */
export function formatPosition(degrees: number): string {
  const size = trimmed(Math.abs(degrees), 2);
  if (Number(size) === 0) return "0°";
  return `${size}°${degrees > 0 ? "E" : "W"}`;
}

export function formatAngle(degrees: number, digits = 1): string {
  const text = Math.abs(degrees).toFixed(digits);
  return `${degrees < 0 && Number(text) !== 0 ? "−" : ""}${text}°`;
}

export function formatCoordinates(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}°${lat < 0 ? "S" : "N"} ${Math.abs(lon).toFixed(2)}°${lon < 0 ? "W" : "E"}`;
}

/** A satellite or city name, in English when there is no Persian one. */
export const localName = (item: { nameEn: string; nameFa: string | null }, locale: Locale) =>
  (locale === "fa" && item.nameFa) || item.nameEn;

/** Keeps a number and its unit in order when it is put into a Persian sentence. */
export const isolate = (text: string) => `\u2066${text}\u2069`;

export const formatPercent = (share: number) => `${Math.round(share * 100)}%`;
export const withUnit = (value: number | string, unit: string) => `${value} ${unit}`;

const WINDS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;
export const windOf = (azimuth: number) => WINDS[Math.round(azimuth / 45) % 8]!;

/** A height with two or three digits that matter, in metres below one kilometre. */
export function formatAltitude(km: number): string {
  const [value, unit] = km < 1 ? [km * 1000, "m"] : [km, "km"];
  return `${Number(value.toPrecision(value < 100 ? 2 : 3)).toLocaleString("en-US")} ${unit}`;
}
