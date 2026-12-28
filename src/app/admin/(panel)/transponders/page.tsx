import Link from "next/link";
import type { SearchParams } from "@/admin/pagination";
import { text } from "@/admin/text";
import { TransponderList } from "@/admin/transponder-list";
import { buttonClass, PageTitle } from "@/admin/ui";
import { requireAdmin } from "@/server/session";

export default async function TranspondersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  return (
    <>
      <PageTitle
        action={
          <Link href="/admin/transponders/new" className={buttonClass.primary}>
            {text.transponders.add}
          </Link>
        }
      >
        {text.transponders.title}
      </PageTitle>
      <TransponderList path="/admin/transponders" params={await searchParams} />
    </>
  );
}
