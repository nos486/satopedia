import { isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { skyOrbits, spacecraft } from "@/db/schema";
import { groupOf } from "@/lib/groups";
import { kindsOf, layerOf } from "@/lib/kinds";
import { epochOf, FRESH_DAYS, gpsId, STATION_ID, type GpsOrbit, type Listed, type SkyData, type StationPath } from "@/lib/sky/passers";
import { isOneOf } from "./changes";

/** A phone can move a few hundred satellites at once, so every sort is represented by this many at most. */
const EACH_SORT = 30;
/** Takes them evenly from the whole list of their sort, not only the oldest. */
function spreadOut<T extends { group: string }>(all: T[]): T[] {
  return [...Map.groupBy(all, ({ group }) => group).values()].flatMap((group) => {
    const count = Math.min(EACH_SORT, group.length);
    return Array.from({ length: count }, (_, i) => group[Math.floor((i * group.length) / count)]!);
  });
}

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

  const page = (row: (typeof rows)[number]) => {
    const about = { kinds: kindsOf(row), layer: layerOf(row.orbit) };
    return { slug: row.slug, purpose: row.purpose, ...about, group: groupOf({ name: row.name, ...about }) };
  };
  const faint = spreadOut(
    listed.flatMap((one) => {
      const row = rowOf(one);
      if (!row) return [];
      const { kinds, layer, group } = page(row);
      // Visitors compare the navigation systems with each other, so each of them gets its share.
      const sort = `${kinds.join(" ")} ${layer} ${kinds.includes("navigation") ? group : ""}`;
      return [{ group: sort, row, one: row.noradId === null ? one : { ...one, name: row.name } }];
    }),
  );
  const gps = list<GpsOrbit>("gps");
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
