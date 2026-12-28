import { notFound } from "next/navigation";
import { CoverageForm } from "@/admin/coverage-form";
import type { SearchParams } from "@/admin/pagination";
import { Ltr, PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { getCoverage } from "@/server/coverage";
import { requireAdmin } from "@/server/session";

export default async function EditCoveragePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const row = await getCoverage(getDb(), (await params).id);
  if (!row) notFound();
  return (
    <>
      <PageTitle>
        <Ltr>{row.positions.map((position) => `${position}°`).join(", ")}</Ltr> {row.areaFa ?? row.areaEn}
      </PageTitle>
      <CoverageForm row={row} saved={(await searchParams).saved === "1"} />
    </>
  );
}
