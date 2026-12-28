import { wrapLongitude } from "./satellites";

/** A well-known channel or broadcaster. Its own source is named when the row's source does not mention it. */
export type Network = { name: string; country: string | null; sourceUrl: string | null };

/** Items of a list typed in a form, one per line, or in a CSV cell, separated by semicolons. */
export const splitList = (text: string) =>
  text
    .split(/[;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

/** "TRT 1 | TR | https://…", where only the name is required. */
export function parseNetwork(text: string): Network {
  const [name = "", country, sourceUrl] = text.split("|").map((part) => part.trim());
  return { name, country: country?.toUpperCase() || null, sourceUrl: sourceUrl || null };
}

export const formatNetwork = ({ name, country, sourceUrl }: Network) =>
  sourceUrl ? `${name} | ${country ?? ""} | ${sourceUrl}` : country ? `${name} | ${country}` : name;

/** Satellites that serve one position are kept within a few tenths of a degree of it. */
const SAME_POSITION_DEG = 0.3;

export const isAtPosition = (positions: readonly number[], position: number) =>
  positions.some((p) => Math.abs(wrapLongitude(p - position)) <= SAME_POSITION_DEG + 1e-6);
