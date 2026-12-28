import "server-only";
import { and, asc, eq, isNull, like, or, sql } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/db";
import { articles, content, coverage, orbits, photos, satellites, skyOrbits, spacecraft } from "@/db/schema";
import { isAtPosition } from "@/lib/coverage";
import { ORBIT_GROUPS, orbitGroupOf, orbitGroups, type OrbitGroup } from "@/lib/spacecraft";
import type { SatelliteSummary } from "@/lib/satellites";
import { gpsId, STATION_ID, type GpsOrbit, type Listed, type SkyData, type StationPath } from "@/lib/sky/passers";
import type { CoverageSummary } from "@/lib/suggest";
import { isOneOf, type Satellite } from "./changes";
import { likePattern } from "./satellites";

/**
 * Reads for the public pages. They go to the database on every request, so a change in the admin panel
 * shows at once. `null` means that the database could not be read, for example before its first migration.
 */
async function read<T>(query: () => Promise<T>): Promise<T | null> {
  await connection();
  try {
    return await query();
  } catch (error) {
    console.error("The public pages could not read the database", error);
    return null;
  }
}

export const readSatellites = cache(() =>
  read<SatelliteSummary[]>(() =>
    getDb()
      .select({
        slug: satellites.slug,
        nameEn: satellites.nameEn,
        nameFa: satellites.nameFa,
        operator: satellites.operator,
        orbitalPosition: satellites.orbitalPosition,
        launchDate: satellites.launchDate,
        bands: satellites.bands,
        status: satellites.status,
        polSkewOffsetDeg: satellites.polSkewOffsetDeg,
        purpose: satellites.purpose,
      })
      .from(satellites)
      .orderBy(asc(satellites.orbitalPosition), asc(satellites.nameEn)),
  ),
);

/** The satellite, "missing" when there is none, or null when the database could not be read. */
export const readSatellite = cache((slug: string) =>
  read<Satellite | "missing">(
    async () => (await getDb().select().from(satellites).where(eq(satellites.slug, slug)))[0] ?? "missing",
  ),
);

/** The satellite's latest measured orbit, if CelesTrak has one. */
export const readOrbit = cache((noradId: number) =>
  read(async () => (await getDb().select().from(orbits).where(eq(orbits.noradId, noradId)))[0] ?? null),
);

/** What sources publish about a position's channels and viewers, the richest first. */
export const readCoverage = cache((position: number) =>
  read(async () => {
    const rows = await getDb().select().from(coverage).where(eq(coverage.visible, true));
    return rows
      .filter((row) => isAtPosition(row.positions, position))
      .sort((a, b) => (b.tvChannels ?? 0) - (a.tvChannels ?? 0) || b.networks.length - a.networks.length);
  }),
);

/** Every visible row, for the suggestions, which the browser picks by itself. */
export const readCoverageSummaries = cache(() =>
  read<CoverageSummary[]>(() =>
    getDb()
      .select({
        id: coverage.id,
        positions: coverage.positions,
        areaEn: coverage.areaEn,
        areaFa: coverage.areaFa,
        countries: coverage.countries,
        regions: coverage.regions,
        tvChannels: coverage.tvChannels,
        networks: coverage.networks,
        platforms: coverage.platforms,
        sourceName: coverage.sourceName,
        sourceUrl: coverage.sourceUrl,
        asOf: coverage.asOf,
      })
      .from(coverage)
      .where(eq(coverage.visible, true))
      .orderBy(asc(coverage.id)),
  ),
);

/** Every distinct source, for the credits. */
export const readSources = cache(() =>
  read(() => {
    const db = getDb();
    return db
      .select({ name: satellites.sourceName, url: satellites.sourceUrl })
      .from(satellites)
      .union(db.select({ name: coverage.sourceName, url: coverage.sourceUrl }).from(coverage).where(eq(coverage.visible, true)))
      .orderBy(asc(satellites.sourceName));
  }),
);

export type Spacecraft = typeof spacecraft.$inferSelect;
export type Article = typeof articles.$inferSelect;

/** A satellite outside the geostationary ring, or a fleet. */
export const readSpacecraft = cache((slug: string) =>
  read<Spacecraft | "missing">(
    async () => (await getDb().select().from(spacecraft).where(eq(spacecraft.slug, slug)))[0] ?? "missing",
  ),
);

/** What an admin wrote or chose for a satellite or fleet. */
export const readContent = cache((slug: string) =>
  read(async () => (await getDb().select().from(content).where(eq(content.slug, slug)))[0] ?? null),
);

/** The article about a satellite, and its picture once the site has its own copy. */
export const readArticle = cache((subject: string) =>
  read(async () => {
    const [row] = await getDb()
      .select({ article: articles, copied: sql<number>`${photos.type} IS NOT NULL` })
      .from(articles)
      .leftJoin(photos, eq(photos.name, articles.photo))
      .where(eq(articles.subject, subject));
    return row ? { ...row.article, photo: row.copied ? row.article.photo : null } : null;
  }),
);

export const readPhoto = (name: string) =>
  read(async () => (await getDb().select().from(photos).where(eq(photos.name, name)))[0] ?? null);

export type EveryFilter = { q: string; purpose: string; orbit: string; country: string };
export const EVERY_PAGE_SIZE = 24;

/** Satellites of every orbit in one list. Computed columns have names of their own, because SQL sees them without a table. Those with a picture or an article come first, then by name. */
export const readEverySatellite = (filter: EveryFilter, page: number) =>
  read(async () => {
    const db = getDb();
    const listed = db
      .select({
        slug: satellites.slug,
        name: sql<string>`${satellites.nameEn}`.as("listed_name"),
        nameFa: sql<string | null>`${satellites.nameFa}`.as("listed_name_fa"),
        operator: satellites.operator,
        country: satellites.country,
        purpose: satellites.purpose,
        orbit: sql<string>`'GEO'`.as("listed_orbit"),
        members: sql<number | null>`NULL`.as("listed_members"),
        subject: sql<string>`'norad:' || ${satellites.noradId}`.as("listed_subject"),
      })
      .from(satellites)
      .unionAll(
        db
          .select({
            slug: spacecraft.slug,
            name: sql<string>`${spacecraft.name}`.as("listed_name"),
            nameFa: sql<string | null>`NULL`.as("listed_name_fa"),
            operator: spacecraft.operator,
            country: spacecraft.country,
            purpose: spacecraft.purpose,
            orbit: sql<string>`${spacecraft.orbit}`.as("listed_orbit"),
            members: sql<number | null>`${spacecraft.members}`.as("listed_members"),
            subject: sql<string>`CASE WHEN ${spacecraft.noradId} IS NULL THEN 'fleet:' || ${spacecraft.name} ELSE 'norad:' || ${spacecraft.noradId} END`.as("listed_subject"),
          })
          .from(spacecraft),
      )
      .as("listed");
    const shownPhoto = sql`coalesce(${content.photo}, CASE WHEN ${content.hidePhoto} THEN NULL ELSE ${articles.photo} END)`;
    const pattern = likePattern(filter.q);
    const has = (column: typeof listed.name | typeof listed.nameFa | typeof content.nameFa | typeof articles.titleFa | typeof articles.titleEn | typeof listed.operator) =>
      sql`${column} LIKE ${pattern} ESCAPE '\\'`;
    const group = orbitGroups.find((known) => known === filter.orbit) as OrbitGroup | undefined;
    const where = and(
      filter.q.trim()
        ? or(has(listed.name), has(listed.nameFa), has(listed.operator), has(content.nameFa), has(articles.titleFa), has(articles.titleEn))
        : undefined,
      filter.purpose ? sql`${listed.purpose} = ${filter.purpose}` : undefined,
      filter.country ? sql`${listed.country} = ${filter.country}` : undefined,
      group ? or(...ORBIT_GROUPS[group].map((code) => like(listed.orbit, `${code}%`))) : undefined,
    );
    const [rows, totals, countries, others] = await db.batch([
      db
        .select({
          slug: listed.slug,
          name: listed.name,
          nameFa: sql<string | null>`coalesce(${content.nameFa}, ${listed.nameFa}, CASE WHEN ${listed.members} IS NULL THEN ${articles.titleFa} END)`, // a fleet's article can be about its owner
          hasText: sql<number>`coalesce(${content.textFa}, ${content.textEn}, ${articles.textFa}, ${articles.textEn}) IS NOT NULL`,
          operator: listed.operator,
          purpose: listed.purpose,
          orbit: listed.orbit,
          members: listed.members,
          photo: sql<string | null>`CASE WHEN ${photos.type} IS NOT NULL THEN ${photos.name} END`,
        })
        .from(listed)
        .leftJoin(articles, eq(articles.subject, listed.subject))
        .leftJoin(content, eq(content.slug, listed.slug))
        .leftJoin(photos, eq(photos.name, shownPhoto))
        .where(where)
        .orderBy(
          sql`${listed.members} IS NULL`,
          sql`${photos.type} IS NULL`,
          sql`${articles.textFa} IS NULL`,
          sql`${articles.subject} IS NULL`,
          sql`${listed.name} COLLATE NOCASE`,
          listed.slug,
        )
        .limit(EVERY_PAGE_SIZE)
        .offset((page - 1) * EVERY_PAGE_SIZE),
      db
        .select({ total: sql<number>`count(*)` })
        .from(listed)
        .leftJoin(articles, eq(articles.subject, listed.subject))
        .leftJoin(content, eq(content.slug, listed.slug))
        .where(where),
      db.selectDistinct({ country: listed.country }).from(listed).where(sql`${listed.country} IS NOT NULL`),
      db.select({ count: sql<number>`count(*)` }).from(spacecraft),
    ]);
    return {
      rows,
      total: totals[0]!.total,
      countries: countries.map((row) => row.country!),
      hasOthers: others[0]!.count > 0,
    };
  });

/** The orbits of the satellites that cross the sky, with their pages on this site. */
export const readSky = () =>
  read<SkyData>(async () => {
    const db = getDb();
    const saved = new Map((await db.select().from(skyOrbits)).map(({ source, data }) => [source, data]));
    const list = <T>(source: (typeof skyOrbits.$inferSelect)["source"]) => (saved.get(source) as T[] | undefined) ?? [];
    const others = list<SkyData["others"][number]>("visual");
    const known = new Set([STATION_ID, ...others.map((elements) => Number(elements.NORAD_CAT_ID))]);
    const listed = list<Listed>("satnogs").filter(({ id }) => !known.has(id));

    const columns = { noradId: spacecraft.noradId, slug: spacecraft.slug, name: spacecraft.name, purpose: spacecraft.purpose, orbit: spacecraft.orbit };
    const [rows, fleets] = await db.batch([
      db.select(columns).from(spacecraft).where(isOneOf(spacecraft.noradId, [...known, ...listed.map(({ id }) => id)])),
      db.select(columns).from(spacecraft).where(isNull(spacecraft.noradId)),
    ]);
    const byId = new Map(rows.map((row) => [row.noradId!, row]));
    // The members of a fleet, such as Starlink-1234, share its page.
    const rowOf = ({ id, name }: Listed) =>
      byId.get(id) ?? fleets.find((fleet) => name.toLowerCase().startsWith(fleet.name.toLowerCase()));

    const faint = spreadOut(
      listed.flatMap((one) => {
        const row = rowOf(one);
        if (!row) return [];
        return [{ group: `${kindsOf(row).join(" ")} ${layerOf(row.orbit)}`, row, one: row.noradId === null ? one : { ...one, name: row.name } }];
      }),
    );
    const page = (row: (typeof rows)[number]) => ({ slug: row.slug, purpose: row.purpose, kinds: kindsOf(row), layer: layerOf(row.orbit) });
    const gps = list<GpsOrbit>("gps");
    const gpsPage: SkyData["pages"][string] = { slug: null, purpose: "navigation", kinds: ["navigation"], layer: "medium" };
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
  });

/** A phone can move a few hundred satellites at once, so every sort is represented by this many at most. */
const EACH_SORT = 30;
/** Takes them evenly from the whole list of their sort, not only the oldest. */
function spreadOut<T extends { group: string }>(all: T[]): T[] {
  return [...Map.groupBy(all, ({ group }) => group).values()].flatMap((group) => {
    const count = Math.min(EACH_SORT, group.length);
    return Array.from({ length: count }, (_, i) => group[Math.floor((i * group.length) / count)]!);
  });
}
