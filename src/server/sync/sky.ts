import { parse } from "csv-parse/sync";
import type { OMMJsonObject } from "satellite.js";
import type { Listed, NavOrbit, StationPath } from "@/lib/sky/passers";
import { SourceError } from "./source-error";

/** NASA's own path of the space station for the next two weeks. */
export const STATION_URL = "https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt";
/** CelesTrak's selection of the satellites that are bright enough for the naked eye. */
export const VISUAL_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=csv";

/** Orbits of about a thousand working satellites, passed on by a network of amateur ground stations, CC BY-SA 4.0. */
export const SATNOGS_URL = "https://db.satnogs.org/api/tle/?format=json";
/** CelesTrak's list of every Starlink satellite, which J. Simon copies once a day, CC BY 4.0. */
export const STARLINK_URL = "https://huggingface.co/datasets/juliensimon/starlink-tle-latest/resolve/main/data/starlink.tle";
/** The almanac of the GPS satellites, from the US Coast Guard. */
export const GPS_URL = "https://navcen.uscg.gov/sites/default/files/gps/almanac/current_yuma.alm";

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

/** The last digit of a line of elements is the sum of the others, where a minus counts as one. */
const isWhole = (line: string) =>
  line.length === 69 && [...line.slice(0, 68)].reduce((sum, c) => sum + (c === "-" ? 1 : Number(c) || 0), 0) % 10 === Number(line[68]);

/** From here on SatNOGS gives numbers of its own to satellites that are not in the catalogue yet. */
const FIRST_OWN_NUMBER = 98_000;

/** Reads the elements that SatNOGS lists. Damaged rows are left out. */
export function readSatnogs(text: string): Listed[] {
  let rows: unknown;
  try {
    rows = JSON.parse(text);
  } catch {
    throw new SourceError("format", "JSON");
  }
  if (!Array.isArray(rows)) throw new SourceError("format", "JSON");
  const listed = new Map<number, Listed>();
  for (const row of rows as Record<string, unknown>[]) {
    const [name, line1, line2] = [row?.tle0, row?.tle1, row?.tle2].map((value) => (typeof value === "string" ? value.trimEnd() : ""));
    const id = Number(row?.norad_cat_id);
    if (!Number.isInteger(id) || id <= 0 || id >= FIRST_OWN_NUMBER || !isWhole(line1!) || !isWhole(line2!)) continue;
    if (Number(line1!.slice(2, 7)) !== id || Number(line2!.slice(2, 7)) !== id) continue;
    listed.set(id, { id, name: name!.replace(/^0 /, "").trim(), line1: line1!, line2: line2! });
  }
  return [...listed.values()];
}

/** Tells a file of two-line elements from the lists with columns. */
export const isLinesFile = (text: string) => /^1 \d{5}[A-Z] .*\r?\n2 \d{5} /m.test(text.slice(0, 2000));

/** Reads a file with three lines for each satellite: its name and its elements. Damaged ones are left out. */
export function readLines(text: string): Listed[] {
  const lines = text.split(/\r?\n/);
  const listed = new Map<number, Listed>();
  for (let i = 1; i + 1 < lines.length; i++) {
    const [name, line1, line2] = [lines[i - 1]!, lines[i]!, lines[i + 1]!];
    if (!line1.startsWith("1 ") || !line2.startsWith("2 ") || !isWhole(line1) || !isWhole(line2)) continue;
    const id = Number(line1.slice(2, 7));
    if (!(id > 0) || Number(line2.slice(2, 7)) !== id) continue;
    listed.set(id, { id, name: name.replace(/^0 /, "").trim(), line1, line2 });
  }
  return [...listed.values()];
}

const GPS_START = Date.UTC(1980, 0, 6);
/** GPS time has run ahead of UTC since 2017 by this much; no leap second has been added since. */
const GPS_AHEAD = 18_000;
const WEEK = 7 * 86_400_000;

/** Reads a YUMA almanac. Satellites that are switched off are left out. */
export function readGps(text: string, now = Date.now()): NavOrbit[] {
  return text.split(/^\*+.*\*+\s*$/m).flatMap((block) => {
    const value = (label: string) => {
      const found = new RegExp(`^${label}[^:\\n]*:\\s*([-+.\\dEe]+)\\s*$`, "mi").exec(block)?.[1];
      return found === undefined ? NaN : Number(found);
    };
    const [prn, health, week, weekSeconds] = [value("ID"), value("Health"), value("week"), value("Time of Applicability")];
    // The week is counted from zero again after 1024 of them.
    const first = GPS_START + week! * WEEK + weekSeconds! * 1000 - GPS_AHEAD;
    const orbit: NavOrbit = {
      prn: prn!,
      at: first + Math.round((now - first) / (1024 * WEEK)) * 1024 * WEEK,
      weekSeconds: weekSeconds!,
      eccentricity: value("Eccentricity"),
      inclination: value("Orbital Inclination"),
      nodeRate: value("Rate of Right Ascen"),
      rootOfAxis: value("SQRT\\(A\\)"),
      node: value("Right Ascen at Week"),
      perigee: value("Argument of Perigee"),
      anomaly: value("Mean Anom"),
    };
    return health === 0 && Object.values(orbit).every(Number.isFinite) ? [orbit] : [];
  });
}
