import { STATION_PARTS } from "@/data/corrections";
import { IN_RING } from "@/data/ring";
import type { spacecraft } from "@/db/schema";
import { slugFor } from "./plan";
import { gcatDate, operatorNames, organizationNames, PURPOSE_OF, readTable, type GcatFiles } from "./gcat";

export type Spacecraft = typeof spacecraft.$inferSelect;
type Member = Omit<Spacecraft, "slug" | "members" | "lastLaunchDate" | "inclinations">;

/** Families this large get one page. A page for each of ten thousand Starlinks would tell nobody anything. */
const FLEET_SIZE = 100;
/** Names that many different kinds of satellite share. */
const NOT_A_FLEET = new Set(["Kosmos", "Yaogan", "USA"]);
/** Better-known names of families that GCAT writes in its own way. */
const FLEET_NAMES: Record<string, string> = { "OneWeb SL": "OneWeb", "Qianfan Xingzuo": "Qianfan", WHDW: "Guowang" };
/** Raise this after a change to what is made of GCAT's files, so that the site reads them again. */
export const CATALOGUE_VERSION = 6;
/** GCAT lists a station under the name of its first module. */
const STATIONS: Record<number, string> = {
  25544: "International Space Station",
  48274: "Tiangong space station",
};
/** Around the Sun or another body, a height above the Earth means nothing. */
const AWAY_FROM_EARTH = /^(DSO|CLO|EEO|HCO|PCO|SSE)/;

const number = (value: string) => {
  const parsed = Number(value.replace(/[?*]/g, ""));
  return value && Number.isFinite(parsed) ? parsed : null;
};

/** "Starlink-1007" and "Lemur-2-JOHN" belong to Starlink and Lemur. */
export const familyOf = (name: string) => /^[^\d(]*?(?=[\s-]*(\d|\(|$))/.exec(name)?.[0] ?? "";

const middle = (values: (number | null)[]): number | null => {
  const known = values.filter((value) => value !== null).sort((a, b) => a - b);
  return known[Math.floor(known.length / 2)] ?? null;
};
function mostCommon<T>(values: T[]): T {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]![0];
}

/** The inclinations that at least one in a hundred members uses, the most common first. */
function inclinationsOf(members: Member[]): Spacecraft["inclinations"] {
  const known = members.flatMap((row) => (row.inclination === null ? [] : [Math.round(row.inclination)]));
  return [...Map.groupBy(known, (degrees) => degrees)]
    .map(([degrees, same]): [number, number] => [degrees, same.length])
    .filter(([, count]) => count >= members.length / 100)
    .sort((a, b) => b[1] - a[1]);
}

/** Every working satellite outside the geostationary ring, with large fleets as one entry each. */
export function readSpacecraft(files: GcatFiles, saved: Pick<Spacecraft, "slug" | "noradId">[], taken: Set<string>): Spacecraft[] {
  const nameOf = organizationNames(files.orgs);
  const operatorOf = operatorNames(files.orgs);
  const found: Member[] = [];
  for (const row of readTable("active", files.active)) {
    const norad = Number(/^S(\d+)$/.exec(row.JCAT)?.[1]);
    if (!norad || !row.Name || !row.OpOrbit || row.OpOrbit.startsWith("GEO") || STATION_PARTS.has(norad)) continue;
    const ring = IN_RING[norad];
    if (ring && ring.position !== null) continue; // in the list of the ring
    const orbit = ring ? "GEO" : row.OpOrbit;
    // The orbit of a satellite on its way up is not the one it has now.
    const isUnknown = ring !== undefined || AWAY_FROM_EARTH.test(orbit);
    found.push({
      noradId: norad,
      name: STATIONS[norad] ?? row.Name,
      operator: operatorOf(row.Owner),
      country: row.OwnState || null,
      manufacturer: nameOf(row.Manu),
      launchDate: gcatDate(row.LaunchDate),
      cosparId: /^\d{4}-\d{3}[A-Z]{1,3}$/.test(row.Piece) ? row.Piece : null,
      purpose: PURPOSE_OF[row.Category.split("/")[0]!.replace("*", "")] ?? null,
      launchMassKg: Number(row.LaunchMass) || null,
      orbit,
      perigeeKm: isUnknown ? null : number(row.Perigee),
      apogeeKm: isUnknown ? null : number(row.Apogee),
      inclination: isUnknown ? null : number(row.Inc),
      orbitFrom: null,
    });
  }

  // An address stays the same, unless a geostationary satellite has taken it since.
  const slugs = new Map(
    saved.flatMap((row) => (row.noradId && !taken.has(row.slug) ? [[row.noradId, row.slug] as const] : [])),
  );
  for (const slug of slugs.values()) taken.add(slug);
  const families = Map.groupBy(found, (row) => {
    const family = familyOf(row.name);
    return FLEET_NAMES[family] ?? family;
  });
  return [...families].flatMap(([family, members]): Spacecraft[] => {
    if (!family || members.length < FLEET_SIZE || NOT_A_FLEET.has(family)) {
      return members.map((row) => ({
        ...row,
        slug: slugs.get(row.noradId!) ?? slugFor({ name: row.name, noradId: row.noradId! }, taken),
        members: null,
        lastLaunchDate: null,
        inclinations: null,
      }));
    }
    const launches = members.flatMap((row) => row.launchDate ?? []).sort();
    return [
      {
        slug: slugFor({ name: `${family} fleet`, noradId: 0 }, taken),
        noradId: null,
        name: family,
        members: members.length,
        operator: mostCommon(members.map((row) => row.operator)),
        country: mostCommon(members.map((row) => row.country)),
        manufacturer: mostCommon(members.map((row) => row.manufacturer)),
        purpose: mostCommon(members.map((row) => row.purpose)),
        launchDate: launches[0] ?? null,
        lastLaunchDate: launches.at(-1) ?? null,
        cosparId: null,
        launchMassKg: null,
        orbit: mostCommon(members.map((row) => row.orbit)),
        // The usual height: some members are always on their way up or down.
        perigeeKm: middle(members.map((row) => row.perigeeKm)),
        apogeeKm: middle(members.map((row) => row.apogeeKm)),
        inclination: null, // a fleet flies at several
        inclinations: inclinationsOf(members),
        orbitFrom: null,
      },
    ];
  });
}
