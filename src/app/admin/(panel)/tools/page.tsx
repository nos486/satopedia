import Link from "next/link";
import type { ReactNode } from "react";
import { ClearForm } from "@/admin/clear-form";
import { ImportForm } from "@/admin/import-form";
import { text } from "@/admin/text";
import { buttonClass, PageTitle } from "@/admin/ui";
import { getDb } from "@/db";
import { satellites } from "@/db/schema";
import { requireAdmin } from "@/server/session";

const downloads = [
  { href: "/api/admin/export/satellites", label: text.tools.exportSatellites },
  { href: "/api/admin/export/coverage", label: text.tools.exportCoverage },
  { href: "/api/admin/backup", label: text.tools.backup },
];

/** What is needed now and then: files in and out, the password, and starting over. */
export default async function ToolsPage() {
  await requireAdmin();
  const count = await getDb().$count(satellites);
  return (
    <>
      <PageTitle>{text.nav.tools}</PageTitle>
      <Section title={text.tools.downloads}>
        <ul className="grid gap-2">
          {downloads.map(({ href, label }) => (
            <li key={href}>
              <a href={href} download className="text-signal underline underline-offset-4">
                {label}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-muted">{text.tools.backupHint}</p>
      </Section>
      <Section title={text.import.title}>
        <ImportForm />
      </Section>
      <Section title={text.password.title}>
        <Link href="/admin/password" className={buttonClass.secondary}>
          {text.tools.password}
        </Link>
      </Section>
      <Section title={text.clear.title}>
        <p className="mb-6 max-w-xl text-muted">{text.clear.hint}</p>
        <ClearForm satellites={count} />
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-12">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
