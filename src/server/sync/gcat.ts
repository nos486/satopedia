import type { PURPOSES } from "@/db/options";
import { SourceError } from "./source-error";

export const GCAT_URLS = {
  active: "https://planet4589.org/space/gcat/tsv/derived/active.tsv",
  geotab: "https://planet4589.org/space/gcat/tsv/derived/geotab.tsv",
  orgs: "https://planet4589.org/space/gcat/tsv/tables/orgs.tsv",
} as const;
export type GcatFiles = Record<keyof typeof GCAT_URLS, string>;

const COLUMNS = {
  active: [
    "JCAT",
    "Piece",
    "Name",
    "LaunchDate",
    "Owner",
    "OwnState",
    "Manu",
    "LaunchMass",
    "Category",
    "Perigee",
    "Apogee",
    "Inc",
    "GeoLong",
    "OpOrbit",
  ],
  geotab: ["JCAT", "ODate", "Longitude", "DriftRate", "TDate", "TF"],
  orgs: ["Code", "ShortName", "ShortEName"],
} as const;

export type GcatSatellite = {
  noradId: number;
  name: string;
  operator: string;
  launchDate: string | null;
  cosparId: string | null;
  purpose: (typeof PURPOSES)[number] | null;
  manufacturer: string | null;
  launchMassKg: number | null;
  country: string | null;
  position: number;
  driftDegPerDay: number | null;
  measuredAt: string | null; // date of the orbit
};

/** Which GCAT file a text is, going by its header. */
export function gcatFileKind(text: string): keyof GcatFiles | null {
  const header = text.slice(0, text.indexOf("\n")).replace(/^\uFEFF?#/, "").split("\t").map((name) => name.trim());
  const kinds = Object.keys(COLUMNS) as (keyof GcatFiles)[];
  return kinds.find((kind) => COLUMNS[kind].every((column) => header.includes(column))) ?? null;
}

/** GCAT tables are tab-separated. The first line names the columns, and other lines starting with # are comments. */
export function* readTable<K extends keyof GcatFiles>(kind: K, text: string) {
  if (gcatFileKind(text) !== kind) throw new SourceError("format", `${kind}.tsv`);
  const lines = text.split(/\r?\n/);
  const header = lines[0]!.replace(/^\uFEFF?#/, "").split("\t").map((name) => name.trim());
  const places = COLUMNS[kind].map((column) => [column, header.indexOf(column)] as const);
  for (const line of lines.slice(1)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const cells = line.split("\t");
    yield Object.fromEntries(
      places.map(([column, place]) => {
        const value = cells[place]?.trim() ?? "";
        return [column, value === "-" ? "" : value];
      }),
    ) as Record<(typeof COLUMNS)[K][number], string>;
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2014 Oct 16 2143:52" becomes 2014-10-16, and the vague "2016 Nov?" becomes 2016-11. */
export function gcatDate(value: string): string | null {
  const match = /^(\d{4})(?:\s+([A-Z][a-z]{2})(?:\s+(\d{1,2})(?!\d))?)?/.exec(value);
  if (!match) return null;
  const month = MONTHS.indexOf(match[2] ?? "") + 1;
  if (month === 0) return match[1]!;
  const yearAndMonth = `${match[1]}-${String(month).padStart(2, "0")}`;
  return match[3] ? `${yearAndMonth}-${match[3].padStart(2, "0")}` : yearAndMonth;
}

/** "95.0W" becomes -95, and the drift "+0.014W" becomes -0.014. */
export function eastPositive(value: string): number | null {
  const match = /^\+?(\d+(?:\.\d+)?)([EW])$/.exec(value);
  if (!match) return null;
  return match[2] === "W" ? -Number(match[1]) + 0 : Number(match[1]);
}

export const PURPOSE_OF: Record<string, GcatSatellite["purpose"]> = {
  COM: "communications",
  MET: "weather",
  "MET-RO": "weather",
  NAV: "navigation",
  IMG: "earth",
  "IMG-R": "earth",
  EOSCI: "earth",
  SIG: "surveillance",
  EW: "surveillance",
  AST: "science",
  SCI: "science",
  GEOD: "science",
  BIO: "science",
  MGRAV: "science",
  TECH: "technology",
  CAL: "technology",
  SS: "crewed",
  PLAN: "probe",
  EDU: "education",
};

/** Names of organisations by their code. Two partners are written as "A/B"; the first one leads. */
export function organizationNames(orgs: string): (codes: string) => string | null {
  const names = new Map(
    [...readTable("orgs", orgs)].map((row) => [row.Code, row.ShortEName || row.ShortName || row.Code]),
  );
  return (codes) => {
    const code = codes.split("/")[0]!;
    return names.get(code) || code || null;
  };
}

type Row<K extends keyof GcatFiles> = Record<(typeof COLUMNS)[K][number], string>;

/** A satellite that moves faster than this along the ring has no position of its own. */
export const DRIFTING_DEG_PER_DAY = 0.25;

/**
 * Whether a satellite belongs to the geostationary ring. The active list can still give the orbit of its first
 * weeks, on the way up, so a satellite that geotab has at a steady longitude counts as well.
 */
export function isInRing(row: Row<"active">, orbit: Row<"geotab"> | undefined): boolean {
  // "*" means that the object has not left the geosynchronous region.
  if (orbit && (orbit.TF !== "P" || orbit.TDate !== "*")) return false;
  if (row.OpOrbit.startsWith("GEO")) return true;
  const drift = eastPositive(orbit?.DriftRate ?? "");
  return drift !== null && Math.abs(drift) <= DRIFTING_DEG_PER_DAY;
}

/** The working payloads in geosynchronous orbit. */
export function readGcat(files: GcatFiles): GcatSatellite[] {
  const orbits = new Map([...readTable("geotab", files.geotab)].map((row) => [row.JCAT, row]));
  const organization = organizationNames(files.orgs);
  const found: GcatSatellite[] = [];
  for (const row of readTable("active", files.active)) {
    // S is the US catalogue, whose number is the NORAD ID. Other letters have no NORAD ID.
    const number = /^S(\d+)$/.exec(row.JCAT)?.[1];
    if (!number || !row.Name) continue;
    const orbit = orbits.get(row.JCAT);
    if (!isInRing(row, orbit)) continue;
    const position = eastPositive(orbit?.Longitude ?? "") ?? eastPositive(row.GeoLong);
    if (position === null) continue;
    const measuredAt = gcatDate(orbit?.ODate ?? "");
    found.push({
      noradId: Number(number),
      name: row.Name,
      operator: organization(row.Owner) ?? "?",
      launchDate: gcatDate(row.LaunchDate),
      cosparId: /^\d{4}-\d{3}[A-Z]{1,3}$/.test(row.Piece) ? row.Piece : null,
      purpose: PURPOSE_OF[row.Category.split("/")[0]!.replace("*", "")] ?? null,
      manufacturer: organization(row.Manu),
      launchMassKg: Number(row.LaunchMass) || null, // 0 or a mark means that it is not known
      country: row.OwnState || null,
      position,
      driftDegPerDay: eastPositive(orbit?.DriftRate ?? ""),
      measuredAt: measuredAt?.length === 10 ? measuredAt : null,
    });
  }
  return found;
}
