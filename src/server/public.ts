import "server-only";
import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/db";
import { coverage, orbits, satellites } from "@/db/schema";
import { isAtPosition } from "@/lib/coverage";
import type { SatelliteSummary } from "@/lib/satellites";
import type { CoverageSummary } from "@/lib/suggest";
import type { Satellite } from "./changes";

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
