import { getLocale, getTranslations } from "next-intl/server";
import { countryName } from "@/lib/country";
import { isolate } from "@/lib/format";
import type { Coverage } from "@/server/changes";
import { Ltr, styles } from "./ui";

const FIGURES = ["tvChannels", "hdChannels", "radioStations", "homesMillions", "viewersMillions"] as const;

/** Channels, countries and audience of a satellite's position, each group with the source that published it. */
export async function Broadcasts({ rows, position }: { rows: Coverage[]; position: string }) {
  const [t, locale] = await Promise.all([getTranslations("satellite.broadcasts"), getLocale()]);
  const number = new Intl.NumberFormat("en");
  const list = new Intl.ListFormat(locale, { type: "conjunction" });

  return (
    <section className="mt-10 first:mt-0">
      <h2 className="text-2xl font-bold">{t("title", { position: isolate(position) })}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 max-w-prose text-muted">{t("none")}</p>
      ) : (
        <p className="mt-2 max-w-prose text-muted">{t("note")}</p>
      )}
      {rows.map((row) => {
        const figures = FIGURES.filter((figure) => row[figure] !== null);
        return (
          <article key={row.id} className="mt-6 border-t border-line pt-5">
            <h3 className="text-lg font-bold">
              <bdi>{(locale === "fa" && row.areaFa) || row.areaEn}</bdi>
            </h3>
            {row.countries.length > 0 && (
              <p className="mt-1">
                <span className="text-muted">{t("countries")}</span>{" "}
                {list.format(row.countries.map((code) => countryName(code, locale)))}
              </p>
            )}
            {figures.length > 0 && (
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
                {figures.map((figure) => (
                  <div key={figure} className="flex flex-col-reverse">
                    <dt className="text-sm text-muted">{t(figure)}</dt>
                    <dd className="text-2xl font-bold">
                      <Ltr>{number.format(row[figure]!)}</Ltr>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {row.networks.length > 0 && (
              <>
                <h4 className="mt-4 text-sm text-muted">{t("networks")}</h4>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {row.networks.map(({ name, country, sourceUrl }) => (
                    <li key={name} className="border border-line bg-panel px-3 py-1">
                      {sourceUrl ? (
                        <a href={sourceUrl} rel="noreferrer" className={styles.link}>
                          <bdi>{name}</bdi>
                        </a>
                      ) : (
                        <bdi>{name}</bdi>
                      )}
                      {country && <span className="ms-2 text-sm text-muted">{countryName(country, locale)}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {row.platforms.length > 0 && (
              <p className="mt-4">
                <span className="text-muted">{t("platforms")}</span>{" "}
                {row.platforms.map((name, index) => (
                  <span key={name}>
                    {index > 0 && t("separator")}
                    <bdi>{name}</bdi>
                  </span>
                ))}
              </p>
            )}
            <p className="mt-3 text-sm text-muted">
              {t("source")}{" "}
              {row.sourceUrl ? (
                <a href={row.sourceUrl} rel="noreferrer" className={styles.link}>
                  <bdi>{row.sourceName}</bdi>
                </a>
              ) : (
                <bdi>{row.sourceName}</bdi>
              )}
              {t("separator")}
              {row.asOf ? t("asOf", { date: isolate(row.asOf) }) : t("undated")}
            </p>
          </article>
        );
      })}
    </section>
  );
}
