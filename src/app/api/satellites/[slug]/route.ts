import { isForCommunications, type SatelliteDetails } from "@/lib/satellites";
import { readCoverage, readSatellite } from "@/server/public";

export const dynamic = "force-dynamic";

/** One satellite with what is known about its position, for the scene on the home page. */
export async function GET(_request: Request, { params }: RouteContext<"/api/satellites/[slug]">) {
  const satellite = await readSatellite((await params).slug);
  if (satellite === "missing") return Response.json({ error: "not found" }, { status: 404 });
  if (!satellite) return Response.json({ error: "unavailable" }, { status: 503 });
  const coverage = isForCommunications(satellite) ? await readCoverage(satellite.orbitalPosition) : [];
  const { country, manufacturer, launchMassKg, descriptionEn, descriptionFa, sourceName, sourceUrl } = satellite;
  const details = {
    country,
    manufacturer,
    launchMassKg,
    descriptionEn,
    descriptionFa,
    sourceName,
    sourceUrl,
    coverage: coverage?.map(({ id, areaEn, areaFa, countries, tvChannels, hdChannels, radioStations, networks, ...row }) => ({
      id,
      areaEn,
      areaFa,
      countries,
      tvChannels,
      hdChannels,
      radioStations,
      networks,
      sourceName: row.sourceName,
      sourceUrl: row.sourceUrl,
      asOf: row.asOf,
    })) ?? null,
  };
  return Response.json(details satisfies SatelliteDetails, { headers: { "Cache-Control": "no-cache" } });
}
