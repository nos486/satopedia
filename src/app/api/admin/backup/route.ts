import { getDb } from "@/db";
import { dumpDatabase } from "@/server/backup";
import { denyApiAccess } from "@/server/session";

export async function GET() {
  const denied = await denyApiAccess();
  if (denied) return denied;
  const chunks = dumpDatabase(getDb());
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await chunks.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/sql; charset=utf-8",
      "Content-Disposition": `attachment; filename="satopedia-${new Date().toISOString().slice(0, 10)}.sql"`,
      "Cache-Control": "no-store",
    },
  });
}
