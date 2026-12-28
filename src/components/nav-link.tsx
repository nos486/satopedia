"use client";

import type { ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";

export function NavLink({ href, prefetch, children }: { href: string; prefetch?: false; children: ReactNode }) {
  const pathname = usePathname();
  const isCurrent = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      prefetch={prefetch}
      aria-current={isCurrent ? "page" : undefined}
      className="block border-b-2 whitespace-nowrap border-transparent py-3 text-muted hover:text-ink aria-[current=page]:border-signal aria-[current=page]:text-ink md:py-5"
    >
      {children}
    </Link>
  );
}
