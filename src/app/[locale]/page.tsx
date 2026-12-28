import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { ClientMessages } from "@/components/client-messages";
import { FilmHero } from "@/components/film/film-hero";
import { GlobeExplorer } from "@/components/globe/globe-explorer";
import { sections } from "@/components/sections";
import { Link } from "@/i18n/navigation";

export default function HomePage() {
  const t = useTranslations();

  return (
    <>
      <ClientMessages of={["film"]}>
        <FilmHero title={t("home.title")} />
      </ClientMessages>

      <h2 id="globe" className="mt-10 scroll-mt-6 text-2xl leading-snug font-bold sm:text-3xl sm:leading-snug">
        {t("home.globeTitle")}
      </h2>
      <p className="mt-3 mb-8 max-w-prose text-lg text-muted">{t("home.intro")}</p>

      <ClientMessages of={["globe", "look", "place", "satellitePicker", "scene", "suggestions"]}>
        {/* Reading ?sat= needs the browser, so the page itself stays the same for everyone. */}
        <Suspense fallback={<div className="min-h-[40rem]" />}>
          <GlobeExplorer />
        </Suspense>
      </ClientMessages>

      <section className="mt-16" aria-labelledby="sections-title">
        <h2 id="sections-title" className="text-2xl font-bold">
          {t("home.sectionsTitle")}
        </h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {sections.map(({ key, href }) => (
            <li key={key}>
              <Link href={href} className="group grid gap-1 py-5 sm:grid-cols-[14rem_1fr] sm:gap-6">
                <span className="text-lg font-bold group-hover:text-signal">{t(`sections.${key}.title`)}</span>
                <span className="text-muted">{t(`sections.${key}.description`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
