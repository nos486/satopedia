import "server-only";
import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/db";
import { orbits, satellites } from "@/db/schema";
import type { SatelliteSummary } from "@/lib/satellites";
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

/** Every distinct source, for the credits. */
export const readSources = cache(() =>
  read(() =>
    getDb()
      .selectDistinct({ name: satellites.sourceName, url: satellites.sourceUrl })
      .from(satellites)
      .orderBy(asc(satellites.sourceName)),
  ),
);
