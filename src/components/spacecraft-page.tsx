import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { ownerName } from "@/lib/country";
import { formatAngle, isolate, withUnit } from "@/lib/format";
import { kindsOf, layerOf } from "@/lib/kinds";
import { subjectOf } from "@/lib/spacecraft";
import { readArticle, readContent, type Spacecraft } from "@/server/public";
import { ArticlePhoto, ArticleText, OwnText } from "./article";
import { SatelliteModel } from "./models/satellite-model";
import { Ltr, styles } from "./ui";

const GCAT_CREDIT = "GCAT (J. McDowell, planet4589.org/space/gcat)";

/** A satellite outside the geostationary ring, or a fleet of them. */
export async function SpacecraftPage({ spacecraft: s }: { spacecraft: Spacecraft }) {
  const [t, facts, kindName, layerName, about, locale, article, content] = await Promise.all([
    getTranslations("spacecraft"),
    getTranslations("satellite"),
    getTranslations("kind"),
    getTranslations("layer"),
    getTranslations("article"),
    getLocale(),
    readArticle(subjectOf(s)),
    readContent(s.slug),
  ]);
  const name = (locale === "fa" && (content?.nameFa ?? (s.members === null ? article?.titleFa : null))) || s.name;
  const number = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
  const km = (value: number) => withUnit(number.format(value), "km");
  const unknown = <span className="text-muted">{facts("unknown")}</span>;
  const layer = layerOf(s.orbit);
  const kinds = kindsOf(s);
  const date = (value: string | null) => (value ? <Ltr>{value}</Ltr> : unknown);
  const ownText = locale === "fa" ? content?.textFa : content?.textEn;
  const isFleet = s.members !== null;

  const rows: [string, ReactNode][] = [
    [facts("facts.kind"), kinds.length > 0 ? kinds.map((kind) => kindName(kind)).join(locale === "fa" ? "، " : ", ") : kindName("none")],
    [facts("facts.operator"), <bdi key="v">{s.operator}</bdi>],
    [facts("facts.country"), s.country ? <bdi key="v">{ownerName(s.country, locale)}</bdi> : unknown],
    [facts("facts.layer"), layer ? layerName(layer) : <Ltr key="v">{s.orbit}</Ltr>],
  ];
  if (s.perigeeKm !== null && s.apogeeKm !== null) {
    rows.push([
      t(isFleet ? "facts.usualHeight" : "facts.height"),
      t("heightRange", { low: isolate(km(s.perigeeKm)), high: isolate(km(s.apogeeKm)) }),
    ]);
  }
  if (s.inclination !== null) rows.push([t("facts.inclination"), <Ltr key="v">{formatAngle(s.inclination)}</Ltr>]);
  rows.push([isFleet ? t("facts.firstLaunch") : facts("facts.launch"), date(s.launchDate)]);
  if (isFleet) rows.push([t("facts.lastLaunch"), date(s.lastLaunchDate)]);
  if (s.manufacturer) rows.push([facts("facts.manufacturer"), <bdi key="v">{s.manufacturer}</bdi>]);
  if (s.launchMassKg) rows.push([facts("facts.mass"), <Ltr key="v">{km(s.launchMassKg).replace("km", "kg")}</Ltr>]);
  if (s.noradId) rows.push([facts("facts.norad"), <Ltr key="v">{s.noradId}</Ltr>]);
  if (s.cosparId) rows.push([facts("facts.cospar"), <Ltr key="v">{s.cosparId}</Ltr>]);

  return (
    <>
      <p className="mb-6">
        <Link href="/satellites/all" className={styles.link}>
          {facts("backToList")}
        </Link>
      </p>
      <header className="mb-8">
        <h1 className="text-4xl leading-snug font-bold sm:text-5xl sm:leading-snug">
          <bdi>{name}</bdi>
        </h1>
        {name !== s.name && (
          <p className="mt-1 text-lg text-muted">
            <Ltr>{s.name}</Ltr>
          </p>
        )}
        {s.members !== null && <p className="mt-1 text-lg text-muted">{t("fleet", { count: number.format(s.members) })}</p>}
      </header>
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_24rem]">
        <div>
          {ownText ? (
            <OwnText>{ownText}</OwnText>
          ) : article?.textEn || article?.textFa ? (
            <ArticleText article={article} name={name} />
          ) : (
            <p className="text-muted">{about("none")}</p>
          )}
          <h2 className="mt-12 text-2xl font-bold">{facts("factsTitle")}</h2>
          <dl className="mt-4 border-t border-line">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[10rem_1fr] gap-4 border-b border-line py-3">
                <dt className="text-muted">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-muted">
            {t("source")}{" "}
            <a href="https://planet4589.org/space/gcat/" rel="noreferrer" className={styles.link}>
              <Ltr>{GCAT_CREDIT}</Ltr>
            </a>
          </p>
        </div>
        <div className="space-y-6 max-lg:order-first">
          <ArticlePhoto article={article} content={content} name={name} />
          <SatelliteModel satellite={{ ...s, nameEn: s.name, model: content?.model }} />
        </div>
      </div>
    </>
  );
}
