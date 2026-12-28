import { readDetails } from "@/server/public";

export const dynamic = "force-dynamic";

/** Everything about one satellite or fleet, for the scene. */
export async function GET(_request: Request, { params }: RouteContext<"/api/satellites/[slug]">) {
  const details = await readDetails((await params).slug);
  if (details === "missing") return Response.json({ error: "not found" }, { status: 404 });
  if (!details) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json(details, { headers: { "Cache-Control": "no-cache" } });
}
