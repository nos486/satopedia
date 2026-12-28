import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ClientMessages } from "@/components/client-messages";
import { LookFromHere } from "@/components/look-from-here";
import { SatelliteModel } from "@/components/models/satellite-model";
import { SatelliteFile } from "@/components/satellite-file";
import { Ltr, Notice, PageIntro, styles } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { formatPosition, isolate, localName } from "@/lib/format";
import { wrapLongitude } from "@/lib/satellites";
import { readDetails, readSatellites } from "@/server/public";

export const dynamic = "force-dynamic";

type Props = PageProps<"/[locale]/satellites/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ slug }, locale, t, other] = await Promise.all([
    params,
    getLocale(),
    getTranslations("satellite"),
    getTranslations("spacecraft"),
  ]);
  const details = await readDetails(slug);
  if (!details || details === "missing") return {};
  const { operator, orbitalPosition } = details;
  const name = localName(details, locale);
  if (orbitalPosition === null) return { title: name, description: other("metaDescription", { name, operator }) };
  const position = formatPosition(wrapLongitude(orbitalPosition));
  return {
    title: `${name} ${position}`,
    description: t("metaDescription", { name, position: isolate(position), operator }),
  };
}

export default async function SatellitePage({ params }: Props) {
  const { slug } = await params;
  const [t, other, locale, details, all] = await Promise.all([
    getTranslations("satellite"),
    getTranslations("spacecraft"),
    getLocale(),
    readDetails(slug),
    readSatellites(),
  ]);
  if (details === "missing") notFound();
  if (!details) {
    return (
      <>
        <PageIntro title={t("unavailableTitle")} />
        <Notice tone="alert">{t("unavailable")}</Notice>
      </>
    );
  }

  const { orbitalPosition, members } = details;
  const name = localName(details, locale);
  const neighbours = (all ?? []).filter((s) => s.orbitalPosition === orbitalPosition && s.slug !== slug);

  return (
    <>
      <p className="mb-6">
        <Link href={orbitalPosition === null ? "/satellites/all" : "/satellites"} className={styles.link}>
          {t("backToList")}
        </Link>
      </p>
      <header className="mb-8">
        <h1 className="text-4xl leading-snug font-bold sm:text-5xl sm:leading-snug">
          <bdi>{name}</bdi>
        </h1>
        {name !== details.nameEn && (
          <p className="mt-1 text-lg text-muted">
            <Ltr>{details.nameEn}</Ltr>
          </p>
        )}
        {members !== null && (
          <p className="mt-1 text-lg text-muted">{other("fleet", { count: members.toLocaleString("en") })}</p>
        )}
      </header>
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_24rem]">
        <SatelliteFile details={details} />
        <div className="space-y-8 max-lg:order-first">
          <SatelliteModel satellite={details} />
          {orbitalPosition !== null && (
            <>
              <ClientMessages of={["look"]}>
                <LookFromHere position={orbitalPosition} />
              </ClientMessages>
              <Link href={`/?sat=${slug}`} className={`w-full ${styles.primary}`}>
                {t("onGlobe")}
              </Link>
            </>
          )}
        </div>
      </div>

      {neighbours.length > 0 && orbitalPosition !== null && (
        <section className="mt-12">
          <h2 className="text-2xl font-bold">
            {t("neighbours", { position: isolate(formatPosition(wrapLongitude(orbitalPosition))) })}
          </h2>
          <p className="mt-2 max-w-prose text-muted">{t("neighboursNote")}</p>
          <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-1">
            {neighbours.map((s) => (
              <li key={s.slug}>
                <Link href={`/satellites/${s.slug}`} className={`inline-block py-2 ${styles.link}`}>
                  <bdi>{localName(s, locale)}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
