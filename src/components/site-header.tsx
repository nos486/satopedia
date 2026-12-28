import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { LanguageLinks, LanguageLinksWithQuery } from "./language-switcher";
import { NavLink } from "./nav-link";
import { sections } from "./sections";

export function SiteHeader() {
  const t = useTranslations();
  const languages = routing.locales.map((locale) => ({ locale, name: t(`language.${locale}`) }));
  const label = t("language.label");

  return (
    <header className="border-b border-line print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4 sm:px-6">
        <Link href="/" className="py-4 text-xl font-bold">
          {t("site.name")}
        </Link>
        <div className="ms-auto -me-3 md:order-last">
          {/* Reading the query string needs the browser; the fallback keeps the links in the static HTML. */}
          <Suspense fallback={<LanguageLinks languages={languages} label={label} />}>
            <LanguageLinksWithQuery languages={languages} label={label} />
          </Suspense>
        </div>
        <nav aria-label={t("nav.label")} className="w-full md:w-auto">
          <ul className="flex justify-between gap-x-4 overflow-x-auto max-[30rem]:text-[0.9375rem] min-[30rem]:justify-start min-[30rem]:gap-x-6">
            {sections.map(({ key, href, isLarge }) => (
              <li key={key}>
                <NavLink href={href} prefetch={isLarge ? false : undefined}>
                  {t(`nav.${key}`)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
