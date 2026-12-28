import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ownerName } from "@/lib/country";
import { formatAngle, formatPosition, isolate, localName, withUnit } from "@/lib/format";
import { isForCommunications, wrapLongitude, type Photo, type SatelliteDetails } from "@/lib/satellites";
import { Broadcasts } from "./broadcasts";
import { Ltr, styles } from "./ui";

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

/** The groups of messages that `SatelliteFile` needs in the browser. */
export const FILE_MESSAGES = ["satellite", "spacecraft", "article", "kind", "layer", "layerNote", "satelliteStatus"] as const;

/**
 * Everything about a satellite or fleet below its name, in one narrow column. It has no state and reads
 * nothing itself, so that a page can render it on the server and the scene in the browser.
 */
export function SatelliteFile({ details }: { details: SatelliteDetails }) {
  const locale = useLocale();
  const name = localName(details, locale);
  return (
    <div>
      {details.photo && <Picture photo={details.photo} name={name} />}
      <About details={details} name={name} />
      {details.orbitalPosition !== null && isForCommunications(details) && details.coverage && (
        <Broadcasts rows={details.coverage} position={formatPosition(wrapLongitude(details.orbitalPosition))} />
      )}
      <Facts details={details} />
    </div>
  );
}

function Picture({ photo, name }: { photo: Photo; name: string }) {
  const t = useTranslations("article");
  return (
    <figure className="mb-6">
      {/* eslint-disable-next-line @next/next/no-img-element -- the site's own copy, already at the size that is shown */}
      <img src={photo.url} alt={t("photo", { name })} className="max-h-[32rem] w-full bg-panel object-contain" />
      <figcaption className="mt-2 flex flex-wrap gap-x-2 text-sm text-muted">
        {photo.credit && <bdi>{t("photoBy", { author: photo.credit })}</bdi>}
        {photo.page && (
          <a href={photo.page} rel="noreferrer" className={styles.link}>
            {t(photo.isUpload ? "photoSource" : "photoFrom")}
          </a>
        )}
        {photo.licenceUrl ? (
          <a href={photo.licenceUrl} rel="noreferrer" className={styles.link}>
            <bdi>{photo.licence}</bdi>
          </a>
        ) : (
          <bdi>{photo.licence}</bdi>
        )}
      </figcaption>
    </figure>
  );
}

/** The site's own words, or else Wikipedia's, in English when there are no Persian ones. */
function About({ details, name }: { details: SatelliteDetails; name: string }) {
  const t = useTranslations("article");
  const locale = useLocale();
  const own = locale === "fa" ? details.descriptionFa : details.descriptionEn;
  if (own) return <p className="max-w-prose whitespace-pre-line">{own}</p>;

  const language = locale === "fa" && details.articleFa ? "fa" : "en";
  const article = language === "fa" ? details.articleFa : details.articleEn;
  if (!article) return <p className="text-muted">{t("none")}</p>;
  return (
    <section>
      <h2 className="text-xl font-bold">{t("title", { name })}</h2>
      {locale !== language && <p className="mt-2 text-sm text-muted">{t("englishOnly")}</p>}
      <div lang={language} dir={language === "fa" ? "rtl" : "ltr"} className="mt-3 max-w-prose space-y-3">
        {article.text.split("\n").map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">
        {t("source")}{" "}
        <a
          href={`https://${language}.wikipedia.org/wiki/${encodeURIComponent(article.title.replaceAll(" ", "_"))}`}
          rel="noreferrer"
          className={styles.link}
        >
          <bdi>{article.title}</bdi>
        </a>{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer" className={styles.link}>
          {t("licence")}
        </a>
      </p>
    </section>
  );
}

function Facts({ details: s }: { details: SatelliteDetails }) {
  const t = useTranslations("satellite");
  const other = useTranslations("spacecraft");
  const kindName = useTranslations("kind");
  const layerName = useTranslations("layer");
  const layerNote = useTranslations("layerNote");
  const statusName = useTranslations("satelliteStatus");
  const locale = useLocale();
  const isFleet = s.members !== null;
  const km = (value: number) => isolate(withUnit(number.format(value), "km"));
  const unknown = <span className="text-muted">{t("unknown")}</span>;
  const latin = (value: string | number | null) => (value === null || value === "" ? unknown : <Ltr>{value}</Ltr>);

  const rows: [string, ReactNode][] = [
    [
      t("facts.kind"),
      s.kinds.length > 0 ? (
        s.kinds.map((kind) => kindName(kind)).join(t("broadcasts.separator"))
      ) : (
        <span className="text-muted">{kindName("none")}</span>
      ),
    ],
    [
      t("facts.layer"),
      s.layer ? (
        <>
          {layerName(s.layer)}
          <span className="block text-sm text-muted">{layerNote(s.layer)}</span>
        </>
      ) : (
        unknown
      ),
    ],
  ];
  const { trust } = s;
  const withNote = (value: ReactNode, note: ReactNode) => (
    <>
      {value}
      {note && <span className="block text-sm text-muted">{note}</span>}
    </>
  );
  if (s.orbitalPosition !== null) {
    const date = s.verifiedAt ? isolate(s.verifiedAt.slice(0, 10)) : "";
    rows.push([
      t("facts.position"),
      withNote(latin(formatPosition(wrapLongitude(s.orbitalPosition))), trust.position && t(`positionNote.${trust.position}`, { date })),
    ]);
  }
  if (s.measured) {
    const { longitude, inclination, date } = s.measured;
    rows.push([
      t("facts.measured"),
      <>
        <Ltr>{formatPosition(wrapLongitude(longitude))}</Ltr>
        <span className="block text-sm text-muted">
          {t("measuredNote", { inclination: isolate(formatAngle(inclination, 2)), date: isolate(date) })}
        </span>
      </>,
    ]);
  }
  if (s.perigeeKm !== null && s.apogeeKm !== null) {
    rows.push([
      other(isFleet ? "facts.usualHeight" : "facts.height"),
      withNote(other("heightRange", { low: km(s.perigeeKm), high: km(s.apogeeKm) }), trust.orbit && other(`orbitNote.${trust.orbit}`)),
    ]);
  }
  if (s.inclination !== null) rows.push([other("facts.inclination"), latin(formatAngle(s.inclination))]);
  if (s.inclinations?.length) {
    rows.push([
      other("facts.inclination"),
      <ul key="v">
        {s.inclinations.map(([degrees, count]) => (
          <li key={degrees}>
            {other("atInclination", { count: isolate(number.format(count)), degrees: isolate(formatAngle(degrees, 0)) })}
          </li>
        ))}
      </ul>,
    ]);
  }
  rows.push(
    [t("facts.operator"), <bdi key="v">{s.operator}</bdi>],
    [t("facts.country"), s.country ? <bdi key="v">{ownerName(s.country, locale)}</bdi> : unknown],
  );
  if (s.status) {
    const said = s.service && (
      <>
        <bdi>{locale === "fa" ? s.service.fa : s.service.en}</bdi>{" "}
        <bdi>{t("serviceSource", { source: isolate(s.service.source) })}</bdi>
      </>
    );
    rows.push([t("facts.status"), withNote(statusName(s.status), said ?? (trust.service !== "known" && t(`serviceNote.${trust.service}`)))]);
  }
  rows.push([isFleet ? other("facts.firstLaunch") : t("facts.launch"), latin(s.launchDate)]);
  if (isFleet) rows.push([other("facts.lastLaunch"), latin(s.lastLaunchDate)]);
  // The catalogues say nothing about these for many satellites, so they are left out where unknown.
  if (s.manufacturer) rows.push([t("facts.manufacturer"), <bdi key="v">{s.manufacturer}</bdi>]);
  if (s.launchMassKg) rows.push([t("facts.mass"), latin(withUnit(number.format(s.launchMassKg), "kg"))]);
  if (s.orbitalPosition !== null) {
    rows.push(
      [t("facts.bands"), latin(s.bands.join(", "))],
      [t("facts.skewOffset"), latin(s.polSkewOffsetDeg === null ? null : formatAngle(s.polSkewOffsetDeg, 2))],
    );
  }
  if (s.noradId) rows.push([t("facts.norad"), latin(s.noradId)]);
  if (s.cosparId) rows.push([t("facts.cospar"), latin(s.cosparId)]);
  rows.push([
    t("facts.source"),
    <>
      {s.sourceUrl ? (
        <a href={s.sourceUrl} rel="noreferrer" className={styles.link}>
          <bdi>{s.sourceName}</bdi>
        </a>
      ) : (
        <bdi>{s.sourceName}</bdi>
      )}
      {s.confidence && (
        <span className={`mt-1 block text-sm ${s.confidence === "conflict" ? "text-alert" : "text-muted"}`}>
          {t(`confidence.${s.confidence}`)}
          <span className="block text-muted">
            {s.verifiedAt ? t("verifiedAt", { date: isolate(s.verifiedAt.slice(0, 10)) }) : t("notVerified")}
          </span>
        </span>
      )}
    </>,
  ]);

  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold">{t("factsTitle")}</h2>
      <dl className="mt-3 border-t border-line">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[8.5rem_1fr] gap-3 border-b border-line py-2.5">
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {s.note && (
        <p className="mt-3 text-sm text-muted">
          <bdi>{s.note}</bdi>
        </p>
      )}
    </section>
  );
}
