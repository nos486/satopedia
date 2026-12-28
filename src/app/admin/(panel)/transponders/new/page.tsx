import type { SearchParams } from "@/admin/pagination";
import { text } from "@/admin/text";
import { TransponderForm } from "@/admin/transponder-form";
import { satelliteOptions } from "@/admin/transponder-list";
import { PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { requireAdmin } from "@/server/session";
import { getTransponder } from "@/server/transponders";

export default async function NewTransponderPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const { copy } = await searchParams;
  const original = typeof copy === "string" ? await getTransponder(getDb(), copy) : null;
  // A copy has not been checked by anyone yet.
  const initial = original && { ...original, status: "draft" as const, origin: "admin" as const, verifiedAt: null };
  return (
    <>
      <PageTitle>{text.transponders.add}</PageTitle>
      <TransponderForm initial={initial} id={null} satellites={await satelliteOptions()} />
    </>
  );
}
