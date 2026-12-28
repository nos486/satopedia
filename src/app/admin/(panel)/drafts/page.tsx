import type { SearchParams } from "@/admin/pagination";
import { text } from "@/admin/text";
import { TransponderList } from "@/admin/transponder-list";
import { PageTitle } from "@/admin/ui";
import { requireAdmin } from "@/server/session";

export default async function DraftsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  return (
    <>
      <PageTitle>{text.transponders.draftsTitle}</PageTitle>
      <p className="mb-6 text-muted">{text.transponders.draftsHint}</p>
      <TransponderList path="/admin/drafts" params={await searchParams} fixedStatus="draft" />
    </>
  );
}
