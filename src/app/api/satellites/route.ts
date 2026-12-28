import { readSatellites } from "@/server/public";

export const dynamic = "force-dynamic";

/** The satellite list for the globe and the dish tool, whose pages are the same for everyone. */
export async function GET() {
  const satellites = await readSatellites();
  if (!satellites) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json(satellites, { headers: { "Cache-Control": "no-cache" } });
}
