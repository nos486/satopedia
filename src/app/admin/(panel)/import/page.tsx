import { ImportForm } from "@/admin/import-form";
import { text } from "@/admin/text";
import { PageTitle } from "@/admin/ui";
import { requireAdmin } from "@/server/session";

export default async function ImportPage() {
  await requireAdmin();
  return (
    <>
      <PageTitle>{text.import.title}</PageTitle>
      <ImportForm />
    </>
  );
}
