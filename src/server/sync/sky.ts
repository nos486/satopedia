import { parse } from "csv-parse/sync";
import type { OMMJsonObject } from "satellite.js";
import type { StationPath } from "@/lib/sky/passers";
import { SourceError } from "./source-error";

/** NASA's own path of the space station for the next two weeks. */
export const STATION_URL = "https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt";
/** CelesTrak's selection of the satellites that are bright enough for the naked eye. */
export const VISUAL_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=csv";

const round = (value: string, digits: number) => Number(Number(value).toFixed(digits));

/** Reads an orbit ephemeris message (CCSDS 502.0). Points older than `from` are left out. */
export function readStation(text: string, from = 0): StationPath {
  const header = (name: string) => new RegExp(`^${name}\\s*=\\s*(\\S+)`, "m").exec(text)?.[1];
  if (header("OBJECT_ID") !== "1998-067-A" || header("REF_FRAME") !== "EME2000" || header("TIME_SYSTEM") !== "UTC") {
    throw new SourceError("format", "OEM");
  }
  const rows = [...text.matchAll(/^(\d{4}-\d\d-\d\dT[\d:.]+)Z?((?:\s+-?[\d.]+(?:[eE][-+]?\d+)?){6})\s*$/gm)]
    .map(([, at, numbers]) => ({ at: Date.parse(`${at}Z`), numbers: numbers!.trim().split(/\s+/) }))
    .filter((row) => row.at >= from);
  const start = rows[0]?.at;
  if (start === undefined) throw new SourceError("tooFew", "0");
  const points: number[][] = [];
  for (const { at, numbers } of rows) {
    const seconds = (at - start) / 1000;
    // A new segment repeats the moment at which the one before it ended.
    if (points.length > 0 && seconds <= points.at(-1)![0]!) continue;
    points.push([seconds, ...numbers.map((value, i) => round(value, i < 3 ? 2 : 5))]);
  }
  return { start, points };
}

const NUMBERS = [
  "MEAN_MOTION",
  "ECCENTRICITY",
  "INCLINATION",
  "RA_OF_ASC_NODE",
  "ARG_OF_PERICENTER",
  "MEAN_ANOMALY",
  "NORAD_CAT_ID",
  "BSTAR",
  "MEAN_MOTION_DOT",
  "MEAN_MOTION_DDOT",
] as const;
const COLUMNS = ["OBJECT_NAME", "OBJECT_ID", "EPOCH", ...NUMBERS] as const;

/** Tells an uploaded file of low orbits from CelesTrak's list of geosynchronous ones, which turn once a day. */
export function isVisualFile(text: string): boolean {
  const [head = "", first = ""] = text.split(/\r?\n/, 2);
  return Number(first.split(",")[head.split(",").indexOf("MEAN_MOTION")]) > 1.5;
}

/** Reads CelesTrak's CSV and keeps only what the calculation of the orbit needs. */
export function readVisual(text: string): OMMJsonObject[] {
  let rows: Record<string, string>[];
  try {
    rows = parse(text, { bom: true, columns: true, skip_empty_lines: true, trim: true });
  } catch {
    throw new SourceError("format", "CSV");
  }
  if (!rows[0] || !COLUMNS.every((column) => column in rows[0]!)) throw new SourceError("format", "CSV");
  return rows
    .filter(
      (row) =>
        row.OBJECT_NAME &&
        !Number.isNaN(Date.parse(row.EPOCH!)) &&
        NUMBERS.every((column) => row[column] !== "" && Number.isFinite(Number(row[column]))),
    )
    .map((row) => Object.fromEntries(COLUMNS.map((column) => [column, row[column]!])) as unknown as OMMJsonObject);
}
