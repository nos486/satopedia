import { getDb } from "@/db";
import { coverageGapsCsv, gapsCsv } from "@/server/catalogue";
import { denyApiAccess } from "@/server/session";

export async function GET(request: Request) {
  const denied = await denyApiAccess();
  if (denied) return denied;
  const forCoverage = new URL(request.url).searchParams.get("kind") === "coverage";
  return new Response(await (forCoverage ? coverageGapsCsv : gapsCsv)(getDb()), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${forCoverage ? "coverage" : "satellites"}-to-complete-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
