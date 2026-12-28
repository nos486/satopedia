import "server-only";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { getDb, type Db } from "@/db";
import { articles, content, coverage, orbits, photos, satellites, spacecraft } from "@/db/schema";
import { serviceOf } from "@/data/corrections";
import { isAtPosition } from "@/lib/coverage";
import { groupOf } from "@/lib/groups";
import { kindsOf, layerOf, type Kind, type Layer } from "@/lib/kinds";
import { isForCommunications, photoAddress, type Photo, type SatelliteDetails, type SatelliteSummary } from "@/lib/satellites";
import { subjectOf, type SpacecraftSummary } from "@/lib/spacecraft";
import type { SkyData } from "@/lib/sky/passers";
import { orbitTrust, ringTrust } from "@/lib/trust";
import type { CoverageSummary } from "@/lib/suggest";
import { isOneOf, type Content, type Satellite } from "./changes";
import { likePattern } from "./satellites";
import { GCAT_NAME, GCAT_PAGE } from "./sync/plan";
import { skyData, skyFleets } from "./sky";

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

/** Where television is broadcast from: every row of `coverage` is about that. */
const tvPositions = (db: Db) => db.select({ positions: coverage.positions }).from(coverage).where(eq(coverage.visible, true));

const ringKinds = (
  row: { nameEn: string; operator: string; purpose: Satellite["purpose"]; orbitalPosition: number },
  covered: { positions: number[] }[],
) => kindsOf({ ...row, name: row.nameEn }, covered.some(({ positions }) => isAtPosition(positions, row.orbitalPosition)));

export const readSatellites = cache(() =>
  read<SatelliteSummary[]>(async () => {
    const db = getDb();
    const [rows, covered] = await db.batch([
      db
        .select({
          slug: satellites.slug,
          nameEn: satellites.nameEn,
          nameFa: sql<string | null>`coalesce(${content.nameFa}, ${satellites.nameFa}, ${articles.titleFa})`,
          operator: satellites.operator,
          orbitalPosition: satellites.orbitalPosition,
          launchDate: satellites.launchDate,
          bands: satellites.bands,
          status: satellites.status,
          polSkewOffsetDeg: satellites.polSkewOffsetDeg,
          purpose: satellites.purpose,
        })
        .from(satellites)
        .leftJoin(content, eq(content.slug, satellites.slug))
        .leftJoin(articles, eq(articles.subject, sql`'norad:' || ${satellites.noradId}`))
        .orderBy(asc(satellites.orbitalPosition), asc(satellites.nameEn)),
      tvPositions(db),
    ]);
    return rows.map((row) => {
      const about = { kinds: ringKinds(row, covered), layer: "geostationary" as const };
      return { ...row, ...about, group: groupOf({ name: row.nameEn, ...about }) };
    });
  }),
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

export const readSpacecraftSummaries = () =>
  read<SpacecraftSummary[]>(async () => {
    const rows = await getDb()
      .select({
        slug: spacecraft.slug,
        name: spacecraft.name,
        members: spacecraft.members,
        operator: spacecraft.operator,
        purpose: spacecraft.purpose,
        orbit: spacecraft.orbit,
        perigeeKm: spacecraft.perigeeKm,
        apogeeKm: spacecraft.apogeeKm,
        inclination: spacecraft.inclination,
        inclinations: spacecraft.inclinations,
        // A fleet's article can be about its owner.
        nameFa: sql<string | null>`coalesce(${content.nameFa}, CASE WHEN ${spacecraft.members} IS NULL THEN ${articles.titleFa} END)`,
      })
      .from(spacecraft)
      .leftJoin(content, eq(content.slug, spacecraft.slug))
      .leftJoin(articles, eq(articles.subject, sql`'norad:' || ${spacecraft.noradId}`));
    return rows.map(({ purpose, orbit, ...row }) => {
      const about = { kinds: kindsOf({ ...row, purpose }), layer: layerOf(orbit) };
      return { ...row, ...about, group: groupOf({ name: row.name, ...about }) };
    });
  });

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

/** The admin's own picture, or else the one from Commons. */
function shownPhoto(article: Article | null, own: Content | null): Photo | null {
  if (own?.photo) {
    const { photo, photoCredit: credit, photoLicence: licence, photoPage: page } = own;
    return { url: photoAddress(photo), credit, licence, licenceUrl: null, page, isUpload: true };
  }
  if (!article?.photo || own?.hidePhoto) return null;
  const { photo, photoCredit: credit, photoLicence: licence, photoLicenceUrl: licenceUrl, photoPage: page } = article;
  return { url: photoAddress(photo), credit, licence, licenceUrl, page, isUpload: false };
}

/** What both lists say about a satellite, in one form. */
async function readFacts(slug: string) {
  const ring = await readSatellite(slug);
  if (!ring) return null;
  if (ring !== "missing") {
    const forViewers = isForCommunications(ring);
    const [orbit, rows, covered] = await Promise.all([
      ring.noradId ? readOrbit(ring.noradId) : null,
      forViewers ? readCoverage(ring.orbitalPosition) : [],
      read(async () => tvPositions(getDb())),
    ]);
    return {
      ...ring,
      trust: { ...ringTrust(ring, Date.now()), orbit: null },
      members: null,
      lastLaunchDate: null,
      perigeeKm: null,
      apogeeKm: null,
      inclination: null,
      inclinations: null,
      kinds: ringKinds(ring, covered ?? []),
      layer: "geostationary" as const,
      measured: orbit && { longitude: orbit.longitude, inclination: orbit.inclination, date: orbit.epoch.slice(0, 10) },
      coverage: rows,
    };
  }
  const other = await readSpacecraft(slug);
  if (!other || other === "missing") return other;
  const service = other.members === null ? serviceOf(other) : null;
  return {
    ...other,
    trust: { service: service ? ("known" as const) : ("guess" as const), position: null, orbit: orbitTrust(other) },
    nameEn: other.name,
    nameFa: null,
    descriptionEn: null,
    descriptionFa: null,
    bands: [],
    polSkewOffsetDeg: null,
    note: null,
    kinds: kindsOf(other),
    layer: layerOf(other.orbit),
    orbitalPosition: null,
    status: other.members === null ? (service?.status ?? ("unknown" as const)) : null,
    confidence: null,
    verifiedAt: null,
    sourceName: GCAT_NAME,
    sourceUrl: GCAT_PAGE,
    measured: null,
    coverage: [],
  };
}

/** Everything about one satellite or fleet; "missing" and null as for `readSatellite`. */
export const readDetails = cache(async (slug: string): Promise<SatelliteDetails | "missing" | null> => {
  const facts = await readFacts(slug);
  if (!facts || facts === "missing") return facts;
  const isFleet = facts.members !== null;
  const [article, own] = await Promise.all([
    isFleet || facts.noradId ? readArticle(subjectOf({ noradId: facts.noradId, name: facts.nameEn })) : null,
    readContent(slug),
  ]);
  // An admin who sets another status knows better.
  const service = isFleet ? null : serviceOf({ noradId: facts.noradId, slug });
  const text = (title: string | null | undefined, body: string | null | undefined) =>
    title && body ? { title, text: body } : null;
  return {
    slug,
    nameEn: facts.nameEn,
    // A fleet's article can be about its owner.
    nameFa: own?.nameFa ?? facts.nameFa ?? (isFleet ? null : (article?.titleFa ?? null)),
    members: facts.members,
    operator: facts.operator,
    country: facts.country,
    purpose: facts.purpose,
    kinds: facts.kinds,
    layer: facts.layer,
    group: groupOf({ name: facts.nameEn, kinds: facts.kinds, layer: facts.layer }),
    orbitalPosition: facts.orbitalPosition,
    measured: facts.measured,
    perigeeKm: facts.perigeeKm,
    apogeeKm: facts.apogeeKm,
    inclination: facts.inclination,
    inclinations: facts.inclinations,
    status: facts.status,
    trust: facts.trust,
    service: service && service.status === facts.status ? { en: service.en, fa: service.fa, source: service.source } : null,
    launchDate: facts.launchDate,
    lastLaunchDate: facts.lastLaunchDate,
    bands: facts.bands,
    noradId: facts.noradId,
    cosparId: facts.cosparId,
    manufacturer: facts.manufacturer,
    launchMassKg: facts.launchMassKg,
    polSkewOffsetDeg: facts.polSkewOffsetDeg,
    descriptionEn: own?.textEn ?? facts.descriptionEn,
    descriptionFa: own?.textFa ?? facts.descriptionFa,
    articleEn: text(article?.titleEn, article?.textEn),
    articleFa: text(article?.titleFa, article?.textFa),
    photo: shownPhoto(article, own),
    model: own?.model ?? null,
    coverage:
      facts.coverage?.map(({ positions: _positions, regions: _regions, visible: _visible, ...row }) => row) ?? null,
    confidence: facts.confidence,
    verifiedAt: facts.verifiedAt,
    note: facts.note,
    sourceName: facts.sourceName,
    sourceUrl: facts.sourceUrl,
  };
});

export const readPhoto = (name: string) =>
  read(async () => (await getDb().select().from(photos).where(eq(photos.name, name)))[0] ?? null);

export type EveryFilter = { q: string; kind: Kind | null; layer: Layer | null; country: string };
export const EVERY_PAGE_SIZE = 24;

/** The satellites of a kind and layer. Kinds follow from names and positions, which SQL cannot tell. */
async function slugsOf(db: Db, { kind, layer }: EveryFilter): Promise<string[]> {
  const [ring, others, covered] = await db.batch([
    db
      .select({
        slug: satellites.slug,
        nameEn: satellites.nameEn,
        operator: satellites.operator,
        purpose: satellites.purpose,
        orbitalPosition: satellites.orbitalPosition,
      })
      .from(satellites),
    db
      .select({
        slug: spacecraft.slug,
        name: spacecraft.name,
        operator: spacecraft.operator,
        purpose: spacecraft.purpose,
        orbit: spacecraft.orbit,
      })
      .from(spacecraft),
    tvPositions(db),
  ]);
  return [
    ...(layer && layer !== "geostationary"
      ? []
      : ring.filter((row) => !kind || ringKinds(row, covered).includes(kind))),
    ...others.filter((row) => (!layer || layerOf(row.orbit) === layer) && (!kind || kindsOf(row).includes(kind))),
  ].map((row) => row.slug);
}

/** Satellites of every orbit in one list. Computed columns have names of their own, because SQL sees them without a table. Those with a picture or an article come first, then by name. */
export const readEverySatellite = (filter: EveryFilter, page: number) =>
  read(async () => {
    const db = getDb();
    const matching = filter.kind || filter.layer ? await slugsOf(db, filter) : null;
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
        position: sql<number | null>`${satellites.orbitalPosition}`.as("listed_position"),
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
            position: sql<number | null>`NULL`.as("listed_position"),
            subject: sql<string>`CASE WHEN ${spacecraft.noradId} IS NULL THEN 'fleet:' || ${spacecraft.name} ELSE 'norad:' || ${spacecraft.noradId} END`.as("listed_subject"),
          })
          .from(spacecraft),
      )
      .as("listed");
    const shownPhoto = sql`coalesce(${content.photo}, CASE WHEN ${content.hidePhoto} THEN NULL ELSE ${articles.photo} END)`;
    const pattern = likePattern(filter.q);
    const has = (column: typeof listed.name | typeof listed.nameFa | typeof content.nameFa | typeof articles.titleFa | typeof articles.titleEn | typeof listed.operator) =>
      sql`${column} LIKE ${pattern} ESCAPE '\\'`;
    const where = and(
      filter.q.trim()
        ? or(has(listed.name), has(listed.nameFa), has(listed.operator), has(content.nameFa), has(articles.titleFa), has(articles.titleEn))
        : undefined,
      matching ? isOneOf(listed.slug, matching) : undefined,
      filter.country ? sql`${listed.country} = ${filter.country}` : undefined,
    );
    const [rows, totals, countries, others, covered] = await db.batch([
      db
        .select({
          slug: listed.slug,
          name: listed.name,
          nameFa: sql<string | null>`coalesce(${content.nameFa}, ${listed.nameFa}, CASE WHEN ${listed.members} IS NULL THEN ${articles.titleFa} END)`, // a fleet's article can be about its owner
          hasText: sql<number>`coalesce(${content.textFa}, ${content.textEn}, ${articles.textFa}, ${articles.textEn}) IS NOT NULL`,
          operator: listed.operator,
          purpose: listed.purpose,
          orbit: listed.orbit,
          position: listed.position,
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
      tvPositions(db),
    ]);
    return {
      rows: rows.map((row) => ({
        ...row,
        kinds:
          row.position === null
            ? kindsOf(row)
            : ringKinds({ ...row, nameEn: row.name, orbitalPosition: row.position }, covered),
        layer: layerOf(row.orbit),
      })),
      total: totals[0]!.total,
      countries: countries.map((row) => row.country!),
      hasOthers: others[0]!.count > 0,
    };
  });

/** The orbits of the satellites that cross the sky, with their pages on this site. */
export const readSky = () => read<SkyData>(() => skyData(getDb()));
/** The members of whole constellations, as JSON text. */
export const readFleets = () => read<string>(() => skyFleets(getDb()));
