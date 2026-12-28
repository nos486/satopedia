import { ClearForm } from "@/admin/clear-form";
import { text } from "@/admin/text";
import { PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { satellites, transponders } from "@/db/schema";
import { requireAdmin } from "@/server/session";

export default async function ClearPage() {
  await requireAdmin();
  const db = getDb();
  const [satelliteCount, transponderCount] = await Promise.all([db.$count(satellites), db.$count(transponders)]);
  return (
    <>
      <PageTitle>{text.clear.title}</PageTitle>
      <p className="max-w-xl text-muted">{text.clear.hint}</p>
      <p className="mt-2 mb-6">
        <a href="/api/admin/backup" download className="text-signal underline underline-offset-4">
          {text.clear.backup}
        </a>
      </p>
      <ClearForm satellites={satelliteCount} transponders={transponderCount} />
    </>
  );
}
