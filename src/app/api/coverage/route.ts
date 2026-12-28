import { readCoverageSummaries } from "@/server/public";

export const dynamic = "force-dynamic";

/** Every position's coverage. The browser picks from it, so that the visitor's place is never sent here. */
export async function GET() {
  const rows = await readCoverageSummaries();
  if (!rows) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json(rows, { headers: { "Cache-Control": "no-cache" } });
}
