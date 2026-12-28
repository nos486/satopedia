import Link from "next/link";
import { notFound } from "next/navigation";
import type { SearchParams } from "@/admin/pagination";
import { text } from "@/admin/text";
import { TransponderForm } from "@/admin/transponder-form";
import { satelliteOptions } from "@/admin/transponder-list";
import { buttonClass, PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { requireAdmin } from "@/server/session";
import { getTransponder } from "@/server/transponders";

export default async function EditTransponderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const { id } = await params;
  const transponder = await getTransponder(getDb(), id);
  if (!transponder) notFound();
  return (
    <>
      <PageTitle
        action={
          <Link href={`/admin/transponders/new?copy=${id}`} className={buttonClass.secondary}>
            {text.transponders.copy}
          </Link>
        }
      >
        {text.transponders.editTitle}
      </PageTitle>
      <TransponderForm
        initial={transponder}
        id={id}
        satellites={await satelliteOptions()}
        saved={(await searchParams).saved === "1"}
      />
    </>
  );
}
