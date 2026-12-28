import { packSpacecraft } from "@/lib/spacecraft";
import { readSpacecraftSummaries } from "@/server/public";

export const dynamic = "force-dynamic";

/** Every satellite outside the geostationary ring, for the layers of the globe. `unpackSpacecraft` reads a row. */
export async function GET() {
  const spacecraft = await readSpacecraftSummaries();
  if (!spacecraft) return Response.json({ error: "unavailable" }, { status: 503 });
  // The list changes once a week.
  return Response.json(spacecraft.map(packSpacecraft), { headers: { "Cache-Control": "public, max-age=600" } });
}
