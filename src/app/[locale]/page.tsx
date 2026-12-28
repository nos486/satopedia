import { useTranslations } from "next-intl";
import { ClientMessages } from "@/components/client-messages";
import { FilmHero } from "@/components/film/film-hero";
import { sections } from "@/components/sections";
import { Link } from "@/i18n/navigation";

export default function HomePage() {
  const t = useTranslations();

  return (
    <>
      <ClientMessages of={["film", "globe", "place", "satellitePicker", "satellite", "satelliteStatus", "suggestions"]}>
        <FilmHero title={t("home.title")} />
      </ClientMessages>

      <section className="mt-12" aria-labelledby="sections-title">
        <h2 id="sections-title" className="text-2xl font-bold">
          {t("home.sectionsTitle")}
        </h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {sections.map(({ key, href, isLarge }) => (
            <li key={key}>
              <Link
                href={href}
                prefetch={isLarge ? false : undefined}
                className="group grid gap-1 py-5 sm:grid-cols-[14rem_1fr] sm:gap-6"
              >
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
