import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Broadcasts } from "@/components/broadcasts";
import { ClientMessages } from "@/components/client-messages";
import { LookFromHere } from "@/components/look-from-here";
import { SatelliteModel } from "@/components/globe/satellite-model";
import { Ltr, Notice, PageIntro, styles } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { ownerName } from "@/lib/country";
import { formatAngle, formatPosition, isolate, localName, withUnit } from "@/lib/format";
import { isForCommunications, wrapLongitude } from "@/lib/satellites";
import { readCoverage, readOrbit, readSatellite, readSatellites } from "@/server/public";

export const dynamic = "force-dynamic";

type Props = PageProps<"/[locale]/satellites/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ slug }, locale, t] = await Promise.all([params, getLocale(), getTranslations("satellite")]);
  const satellite = await readSatellite(slug);
  if (!satellite || satellite === "missing") return {};
  const name = localName(satellite, locale);
  const position = formatPosition(wrapLongitude(satellite.orbitalPosition));
  return {
    title: `${name} ${position}`,
    description: t("metaDescription", { name, position: isolate(position), operator: satellite.operator }),
  };
}

export default async function SatellitePage({ params }: Props) {
  const { slug } = await params;
  const [t, statusName, purposeName, locale, satellite, all] = await Promise.all([
    getTranslations("satellite"),
    getTranslations("satelliteStatus"),
    getTranslations("purpose"),
    getLocale(),
    readSatellite(slug),
    readSatellites(),
  ]);
  if (satellite === "missing") notFound();
  if (!satellite) {
    return (
      <>
        <PageIntro title={t("unavailableTitle")} />
        <Notice tone="alert">{t("unavailable")}</Notice>
      </>
    );
  }

  const [orbit, coverage] = await Promise.all([
    satellite.noradId ? readOrbit(satellite.noradId) : null,
    isForCommunications(satellite) ? readCoverage(satellite.orbitalPosition) : null,
  ]);
  const name = localName(satellite, locale);
  const position = formatPosition(wrapLongitude(satellite.orbitalPosition));
  const description = locale === "fa" ? satellite.descriptionFa : satellite.descriptionEn;
  const neighbours = (all ?? []).filter(
    (other) => other.orbitalPosition === satellite.orbitalPosition && other.slug !== satellite.slug,
  );
  const unknown = <span className="text-muted">{t("unknown")}</span>;
  const facts: [string, ReactNode][] = [
    [t("facts.position"), <Ltr key="v">{position}</Ltr>],
    [t("facts.operator"), <bdi key="v">{satellite.operator}</bdi>],
    [t("facts.country"), satellite.country ? <bdi key="v">{ownerName(satellite.country, locale)}</bdi> : unknown],
    [t("facts.status"), statusName(satellite.status)],
    [t("facts.launch"), satellite.launchDate ? <Ltr key="v">{satellite.launchDate}</Ltr> : unknown],
    [t("facts.bands"), satellite.bands.length > 0 ? <Ltr key="v">{satellite.bands.join(", ")}</Ltr> : unknown],
    [t("facts.norad"), satellite.noradId ? <Ltr key="v">{satellite.noradId}</Ltr> : unknown],
    [
      t("facts.skewOffset"),
      satellite.polSkewOffsetDeg === null ? unknown : <Ltr key="v">{formatAngle(satellite.polSkewOffsetDeg, 2)}</Ltr>,
    ],
  ];
  // These come from the open catalogues and are left out where those say nothing.
  if (satellite.purpose) facts.splice(3, 0, [t("facts.purpose"), purposeName(satellite.purpose)]);
  if (satellite.manufacturer) facts.push([t("facts.manufacturer"), <bdi key="v">{satellite.manufacturer}</bdi>]);
  if (satellite.launchMassKg) {
    facts.push([t("facts.mass"), <Ltr key="v">{withUnit(Math.round(satellite.launchMassKg), "kg")}</Ltr>]);
  }
  if (satellite.cosparId) facts.push([t("facts.cospar"), <Ltr key="v">{satellite.cosparId}</Ltr>]);
  if (orbit) {
    facts.push([
      t("facts.measured"),
      <span key="v">
        <Ltr>{formatPosition(wrapLongitude(orbit.longitude))}</Ltr>
        <span className="block text-sm text-muted">
          {t("measuredNote", { inclination: isolate(formatAngle(orbit.inclination, 2)), date: isolate(orbit.epoch.slice(0, 10)) })}
        </span>
      </span>,
    ]);
  }

  return (
    <>
      <p className="mb-6">
        <Link href="/satellites" className={styles.link}>
          {t("backToList")}
        </Link>
      </p>
      <header className="mb-8">
        <h1 className="text-4xl leading-snug font-bold sm:text-5xl sm:leading-snug">
          <bdi>{name}</bdi>
        </h1>
        {name !== satellite.nameEn && (
          <p className="mt-1 text-lg text-muted">
            <Ltr>{satellite.nameEn}</Ltr>
          </p>
        )}
      </header>
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_24rem]">
        <div>
          {description && <p className="max-w-prose text-lg">{description}</p>}

          {coverage && <Broadcasts rows={coverage} position={position} />}

          <h2 className="mt-12 text-2xl font-bold">{t("factsTitle")}</h2>
          <dl className="mt-4 border-t border-line">
            {facts.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[10rem_1fr] gap-4 border-b border-line py-3">
                <dt className="text-muted">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            <div className="grid grid-cols-[10rem_1fr] gap-4 border-b border-line py-3">
              <dt className="text-muted">{t("facts.source")}</dt>
              <dd>
                <p>
                  {satellite.sourceUrl ? (
                    <a href={satellite.sourceUrl} rel="noreferrer" className={styles.link}>
                      <bdi>{satellite.sourceName}</bdi>
                    </a>
                  ) : (
                    <bdi>{satellite.sourceName}</bdi>
                  )}
                </p>
                <p className={`mt-1 text-sm ${satellite.confidence === "conflict" ? "text-alert" : "text-muted"}`}>
                  {t(`confidence.${satellite.confidence}`)}
                </p>
                <p className="text-sm text-muted">
                  {satellite.verifiedAt ? t("verifiedAt", { date: isolate(satellite.verifiedAt.slice(0, 10)) }) : t("notVerified")}
                </p>
              </dd>
            </div>
          </dl>
          {satellite.note && (
            <p className="mt-4 max-w-prose text-sm text-muted">
              <bdi>{satellite.note}</bdi>
            </p>
          )}
        </div>

        <div className="space-y-8 max-lg:order-first">
          <ClientMessages of={["look", "scene"]}>
            <SatelliteModel label={t("modelAlt")} caption={t("modelCaption")} />
            <LookFromHere position={satellite.orbitalPosition} />
          </ClientMessages>
          <div className="flex flex-wrap gap-3">
            <Link href={`/align?sat=${satellite.slug}`} className={`${styles.primary} grow`}>
              {t("align")}
            </Link>
            <Link href={`/?sat=${satellite.slug}`} className={`${styles.secondary} grow`}>
              {t("onGlobe")}
            </Link>
          </div>
        </div>
      </div>

      {neighbours.length > 0 && (
        <section className="mt-12">
          <h2 className="text-2xl font-bold">{t("neighbours", { position: isolate(position) })}</h2>
          <p className="mt-2 max-w-prose text-muted">{t("neighboursNote")}</p>
          <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-1">
            {neighbours.map((other) => (
              <li key={other.slug}>
                <Link href={`/satellites/${other.slug}`} className={`inline-block py-2 ${styles.link}`}>
                  <bdi>{localName(other, locale)}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
