import { getDb } from "@/db";
import { gapsCsv } from "@/server/catalogue";
import { denyApiAccess } from "@/server/session";

export async function GET() {
  const denied = await denyApiAccess();
  if (denied) return denied;
  return new Response(await gapsCsv(getDb()), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="satellites-to-complete-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
