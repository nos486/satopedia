import { notFound } from "next/navigation";
import type { SearchParams } from "@/admin/pagination";
import { DeleteSatelliteForm, SatelliteForm } from "@/admin/satellite-form";
import { Ltr, PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { getSatellite } from "@/server/satellites";
import { requireAdmin } from "@/server/session";

export default async function EditSatellitePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const satellite = await getSatellite(getDb(), (await params).slug);
  if (!satellite) notFound();
  return (
    <>
      <PageTitle>
        <Ltr>{satellite.nameEn}</Ltr>
      </PageTitle>
      <SatelliteForm satellite={satellite} saved={(await searchParams).saved === "1"} />
      <DeleteSatelliteForm slug={satellite.slug} />
    </>
  );
}
