import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { skyOrbits, spacecraft } from "@/db/schema";
import { epochOf, unpacked, type Listed } from "@/lib/sky/passers";

/*
 * GCAT gives the first orbit after launch, and many satellites have climbed or sunk since. Where the elements of a
 * satellite are known, they tell its height of today.
 */

const EARTH_KM = 6378.137;
const MU = 398_600.4418; // km³/s²
const DAY = 86_400_000;
const OLDEST = 30 * DAY;
/** GCAT's classes LLEO and LEO meet here. */
const LOW_FROM = 600;
const LOW_UNTIL = 2000;

/** Where fleets work, in km above the ground, by their operators or, for the Chinese ones, by observation. */
const WORKING_HEIGHTS: Record<string, readonly [number, number]> = {
  OneWeb: [1200, 1200], // oneweb.net
  Kuiper: [590, 630], // aboutamazon.com, "Project Kuiper space safety"
  Guowang: [1156, 1175], // Wikipedia, "Guowang", from the orbits of its groups
  Qianfan: [1070, 1070], // Mallama et al., arXiv:2505.07194
};

/** Lowest and highest point in km above the equator's radius. */
export function heightsOf(line2: string): [perigee: number, apogee: number] {
  const perSecond = (Number(line2.slice(52, 63)) * 2 * Math.PI) / 86_400;
  const eccentricity = Number(`0.${line2.slice(26, 33)}`);
  const axis = Math.cbrt(MU / perSecond ** 2);
  return [Math.round(axis * (1 - eccentricity) - EARTH_KM), Math.round(axis * (1 + eccentricity) - EARTH_KM)];
}

/** The class of a low orbit follows its height; "/S" and the like, which tell its tilt, stay. */
export function classOf(orbit: string, [perigee, apogee]: readonly [number, number]): string {
  const [name, ...tilt] = orbit.split("/");
  const middle = (perigee + apogee) / 2;
  if (!/^L?LEO$/.test(name!) || middle > LOW_UNTIL) return orbit;
  return [middle < LOW_FROM ? "LLEO" : "LEO", ...tilt].join("/");
}

/** CelesTrak names the members of some fleets in another way than GCAT names the fleet. */
const ALIASES: Record<string, RegExp> = { Guowang: /^(guowang|hulianwang|whdw)/i, Kuiper: /^(kuiper|amazon leo)/i };
export const isMember = (fleet: string, name: string) => ALIASES[fleet]?.test(name) ?? name.toLowerCase().startsWith(fleet.toLowerCase());
/** Fewer members than this do not speak for their fleet. */
const ENOUGH = 20;

const middleOf = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

/** Writes the heights of today over those of the catalogue. Runs after every sync that changes either. */
export async function measureHeights(db: Db): Promise<number> {
  const [rows, saved] = await db.batch([
    db.select({ slug: spacecraft.slug, noradId: spacecraft.noradId, name: spacecraft.name, orbit: spacecraft.orbit }).from(spacecraft),
    db.select().from(skyOrbits),
  ]);
  const list = <T>(source: (typeof saved)[number]["source"]) => (saved.find((row) => row.source === source)?.data as T[] | undefined) ?? [];
  const isFresh = ({ line1 }: Listed) => Math.abs(Date.now() - epochOf(line1)) < OLDEST;
  const packedOnes = [...list<string>("starlink"), ...list<string>("active")].map(unpacked);
  const elements = [...list<Listed>("satnogs"), ...packedOnes].filter(isFresh).map(({ id, name, line2 }) => ({ id, name, heights: heightsOf(line2) }));
  const single = new Map(elements.map(({ id, heights }) => [id, heights]));

  const measured = rows.flatMap(({ slug, noradId, name, orbit }) => {
    let heights: readonly [number, number] | undefined = noradId === null ? undefined : single.get(noradId);
    if (noradId === null) {
      const members = elements.filter((one) => isMember(name, one.name)).map((one) => one.heights);
      if (members.length >= ENOUGH) heights = [middleOf(members.map(([low]) => low)), middleOf(members.map(([, high]) => high))];
    }
    const from = heights ? "measured" : "published";
    heights ??= noradId === null ? WORKING_HEIGHTS[name] : undefined;
    return heights ? [{ slug, low: heights[0], high: heights[1], orbit: classOf(orbit, heights), from }] : [];
  });
  if (measured.length === 0) return 0;
  const field = (name: string) => sql`json_extract(new.value, ${`$.${name}`})`;
  await db.run(sql`
    UPDATE ${spacecraft} SET perigee_km = ${field("low")}, apogee_km = ${field("high")}, orbit = ${field("orbit")}, orbit_from = ${field("from")}
    FROM json_each(${JSON.stringify(measured)}) AS new WHERE ${eq(spacecraft.slug, field("slug"))}`);
  return measured.length;
}
