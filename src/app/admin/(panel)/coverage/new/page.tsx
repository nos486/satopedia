import { CoverageForm } from "@/admin/coverage-form";
import { text } from "@/admin/text";
import { PageTitle } from "@/admin/ui";
import { requireAdmin } from "@/server/session";

export default async function NewCoveragePage() {
  await requireAdmin();
  return (
    <>
      <PageTitle>{text.coverage.add}</PageTitle>
      <CoverageForm row={null} />
    </>
  );
}
