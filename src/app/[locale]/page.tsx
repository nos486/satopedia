import { useTranslations } from "next-intl";
import { OrbitDiagram } from "@/components/orbit-diagram";
import { sections } from "@/components/sections";
import { Link } from "@/i18n/navigation";

export default function HomePage() {
  const t = useTranslations();

  return (
    <>
      <div className="grid items-center gap-12 md:grid-cols-2">
        <div>
          <h1 className="text-4xl leading-snug font-bold sm:text-5xl sm:leading-snug">{t("home.title")}</h1>
          <p className="mt-6 max-w-prose text-lg text-muted">{t("home.intro")}</p>
        </div>
        <OrbitDiagram />
      </div>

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
