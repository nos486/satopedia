import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { LanguageLinks, LanguageLinksWithQuery } from "../language-switcher";
import { sections } from "../sections";

/** What is not a part of the scene: the pages to read, the language, and what happens to the visitor's city. */
export function SceneMenu() {
  const t = useTranslations();
  const languages = routing.locales.map((locale) => ({ locale, name: t(`language.${locale}`) }));
  const label = t("language.label");
  return (
    <>
      <nav aria-label={t("nav.label")}>
        <ul>
          {sections.map(({ key, href }) => (
            <li key={key}>
              <Link href={href} prefetch={false} className="block rounded-sm px-3 py-2.5 font-bold hover:bg-panel hover:text-signal">
                {t(`sections.${key}.title`)}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/sources" prefetch={false} className="block rounded-sm px-3 py-2.5 hover:bg-panel hover:text-signal">
              {t("footer.sources")}
            </Link>
          </li>
        </ul>
      </nav>
      <div className="mt-2 border-t border-line pt-2">
        <Suspense fallback={<LanguageLinks languages={languages} label={label} />}>
          <LanguageLinksWithQuery languages={languages} label={label} />
        </Suspense>
      </div>
      <p className="mt-2 border-t border-line px-3 pt-3 text-sm text-muted">{t("footer.privacy")}</p>
    </>
  );
}
