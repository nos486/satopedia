import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { skyOrbits, spacecraft } from "@/db/schema";
import { groupOf } from "@/lib/groups";
import { kindsOf, layerOf } from "@/lib/kinds";
import { epochOf, FRESH_DAYS, gpsId, STATION_ID, type Fleet, type GpsOrbit, type Listed, type SkyData, type StationPath } from "@/lib/sky/passers";
import { isOneOf } from "./changes";

/** The orbits that the browser works out the sky from, with what this site knows about each satellite. */
export async function skyData(db: Db): Promise<SkyData> {
  const saved = new Map((await db.select().from(skyOrbits)).map(({ source, data }) => [source, data]));
  const list = <T>(source: (typeof skyOrbits.$inferSelect)["source"]) => (saved.get(source) as T[] | undefined) ?? [];
  const others = list<SkyData["others"][number]>("visual");
  const known = new Set([STATION_ID, ...others.map((elements) => Number(elements.NORAD_CAT_ID))]);
  const listed = list<Listed>("satnogs").filter(({ id, line1 }) => !known.has(id) && Math.abs(Date.now() - epochOf(line1)) < FRESH_DAYS * 86_400_000);

  const columns = { noradId: spacecraft.noradId, slug: spacecraft.slug, name: spacecraft.name, purpose: spacecraft.purpose, orbit: spacecraft.orbit };
  const [rows, fleets] = await db.batch([
    db.select(columns).from(spacecraft).where(isOneOf(spacecraft.noradId, [...known, ...listed.map(({ id }) => id)])),
    db.select(columns).from(spacecraft).where(isNull(spacecraft.noradId)),
  ]);
  const byId = new Map(rows.map((row) => [row.noradId!, row]));
  // The members of a fleet, such as Starlink-1234, share its page.
  const rowOf = ({ id, name }: Listed) =>
    byId.get(id) ?? fleets.find((fleet) => name.toLowerCase().startsWith(fleet.name.toLowerCase()));

  const gps = list<GpsOrbit>("gps");
  const faint = listed.flatMap((one) => {
    const row = rowOf(one);
    if (!row) return [];
    const layer = layerOf(row.orbit);
    // The almanac already has every working GPS satellite, under another number.
    if (gps.length > 0 && row.purpose === "navigation" && layer === "medium" && /^(usa|gps|navstar)\b/i.test(row.name)) return [];
    return [{ row, one: row.noradId === null ? one : { ...one, name: row.name } }];
  });
  const page = (row: (typeof rows)[number]) => {
    const about = { kinds: kindsOf(row), layer: layerOf(row.orbit) };
    return { slug: row.slug, purpose: row.purpose, ...about, group: groupOf({ name: row.name, ...about }) };
  };
  const gpsPage: SkyData["pages"][string] = { slug: null, purpose: "navigation", kinds: ["navigation"], layer: "medium", group: "gps" };
  return {
    station: (saved.get("station") as StationPath | undefined) ?? null,
    others,
    faint: faint.map(({ one }) => one),
    gps,
    pages: Object.fromEntries([
      ...rows.filter((row) => known.has(row.noradId!)).map((row) => [row.noradId, page(row)]),
      ...faint.map(({ one, row }) => [one.id, page(row)]),
      ...gps.map(({ prn }) => [gpsId(prn), gpsPage]),
    ]),
  };
}

/** Every member of the constellations that have a list of their own. */
export async function skyFleets(db: Db): Promise<string> {
  const [saved, rows] = await db.batch([
    db.select({ data: sql<string>`${skyOrbits.data}` }).from(skyOrbits).where(eq(skyOrbits.source, "starlink")),
    db.select({ slug: spacecraft.slug, orbit: spacecraft.orbit }).from(spacecraft).where(and(isNull(spacecraft.noradId), eq(spacecraft.name, "Starlink"))),
  ]);
  if (!saved[0]) return "[]";
  const fleet: Omit<Fleet, "members"> = {
    slug: rows[0]?.slug ?? null,
    kinds: kindsOf({ name: "Starlink", purpose: "communications" }),
    layer: rows[0] ? layerOf(rows[0].orbit) : "lowest",
  };
  // The list is saved as JSON already. Reading and writing a megabyte of it again would only take time.
  return `[${JSON.stringify(fleet).slice(0, -1)},"members":${saved[0].data}}]`;
}
