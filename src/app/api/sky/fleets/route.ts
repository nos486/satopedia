import { readFleets } from "@/server/public";

export const dynamic = "force-dynamic";

/** The orbits of whole constellations, about a megabyte, which the browser asks for after its first picture. */
export async function GET() {
  const fleets = await readFleets();
  if (fleets === null) return Response.json({ error: "unavailable" }, { status: 503 });
  return new Response(fleets, { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } });
}
