"use client";

import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

type Props = { languages: { locale: Locale; name: string }[]; label: string };

export function LanguageLinks({ languages, label, query = "" }: Props & { query?: string }) {
  const current = useLocale();
  const pathname = usePathname();

  return (
    <ul aria-label={label} className="flex gap-1">
      {languages.map(({ locale, name }) => (
        <li key={locale}>
          <Link
            href={query ? `${pathname}?${query}` : pathname}
            locale={locale}
            lang={locale}
            hrefLang={locale}
            aria-current={locale === current ? "true" : undefined}
            className="block px-3 py-3 text-muted hover:text-ink aria-[current=true]:font-bold aria-[current=true]:text-ink"
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Keeps the page's filters, which live in the query string, when the language changes. */
export function LanguageLinksWithQuery(props: Props) {
  return <LanguageLinks {...props} query={useSearchParams().toString()} />;
}
