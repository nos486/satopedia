import Link from "next/link";
import type { ReactNode } from "react";
import { logoutAction } from "@/admin/actions";
import { text } from "@/admin/text";
import { requireAdmin } from "@/server/session";

const links = [
  { href: "/admin", label: text.nav.home },
  { href: "/admin/satellites", label: text.nav.satellites },
  { href: "/admin/encyclopedia", label: text.nav.content },
  { href: "/admin/coverage", label: text.nav.coverage },
  { href: "/admin/transponders", label: text.nav.transponders },
  { href: "/admin/drafts", label: text.nav.drafts },
  { href: "/admin/sync", label: text.nav.sync },
  { href: "/admin/import", label: text.nav.import },
  { href: "/admin/history", label: text.nav.history },
  { href: "/admin/clear", label: text.nav.clear },
  { href: "/admin/password", label: text.nav.password },
];

export default async function PanelLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return (
    <>
      <header className="border-b border-line">
        <nav aria-label={text.nav.label} className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="font-bold">{text.site}</span>
          {links.map(({ href, label }) => (
            <Link key={href} href={href} className="py-1 text-muted hover:text-ink">
              {label}
            </Link>
          ))}
          <form action={logoutAction} className="ms-auto">
            <button className="py-1 text-muted hover:text-ink">{text.nav.logout}</button>
          </form>
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
    </>
  );
}
