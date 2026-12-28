import { getDb } from "@/db";
import { exportCoverage, exportSatellites, exportTransponders } from "@/server/csv";
import { denyApiAccess } from "@/server/session";

const exporters: Record<string, typeof exportSatellites> = {
  satellites: exportSatellites,
  transponders: exportTransponders,
  coverage: exportCoverage,
};

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const denied = await denyApiAccess();
  if (denied) return denied;
  const { kind } = await params;
  const exporter = Object.hasOwn(exporters, kind) ? exporters[kind] : undefined;
  if (!exporter) return Response.json({ error: "not_found" }, { status: 404 });
  return new Response(await exporter(getDb()), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
