import { readSky } from "@/server/public";

export const dynamic = "force-dynamic";

/** Orbits for the sky page. It answers everyone alike: where the visitor is stays in their browser. */
export async function GET() {
  const sky = await readSky();
  if (!sky) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json(sky, { headers: { "Cache-Control": "public, max-age=600" } });
}
