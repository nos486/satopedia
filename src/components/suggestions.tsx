"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { countryName } from "@/lib/country";
import { formatAngle, formatPosition, isolate, localName, windOf } from "@/lib/format";
import { LOW_ELEVATION } from "@/lib/look";
import { isOld, suggest, type CoverageSummary, type Suggestion } from "@/lib/suggest";
import { wrapLongitude } from "@/lib/satellites";
import { useCoverage } from "@/state/coverage";
import { useSavedPlace, type Place } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { usePlaceName } from "./city-picker";
import { Ltr, styles } from "./ui";

const NETWORKS_SHOWN = 12;

type OnChoose = (position: number) => void;

/**
 * The positions worth receiving at the visitor's city, each with its well-known networks and the source that
 * says so. It shows nothing before a city is chosen, and fits a narrow column as well as a page. `onChoose`
 * gets the exact position of a satellite there, or the position that the source names when none is listed.
 * `compact` is for a side panel: smaller headings and fewer suggestions at first.
 */
export function Suggestions({ onChoose, compact = false }: { onChoose: OnChoose; compact?: boolean }) {
  const place = useSavedPlace();
  return place && <Found place={place} onChoose={onChoose} compact={compact} />;
}

function Found({ place, onChoose, compact }: { place: Place; onChoose: OnChoose; compact: boolean }) {
  const t = useTranslations("suggestions");
  const locale = useLocale();
  const placeName = usePlaceName();
  const coverage = useCoverage();
  const satellites = useSatellites();
  const [today] = useState(() => new Date());
  const [showsAll, setShowsAll] = useState(false);
  const shownFirst = compact ? 3 : 4;
  const { lat, lon, country } = place;

  const found = useMemo(
    () =>
      coverage.state === "ready" && country
        ? suggest(coverage.rows, satellites.state === "ready" ? satellites.satellites : [], { lat, lon, country }, today)
        : [],
    [coverage, satellites, lat, lon, country, today],
  );

  function status(): string | null {
    if (!country) return t("noCountry");
    if (coverage.state !== "ready") return t(coverage.state);
    if (coverage.rows.length === 0) return t("empty");
    return found.length === 0 ? t("none", { country: countryName(country, locale) }) : null;
  }
  const message = status();

  return (
    <section id="suggestions" aria-labelledby="suggestions-title" className="@container scroll-mt-6">
      <h2 id="suggestions-title" className={`font-bold ${compact ? "text-lg" : "text-2xl"}`}>
        {t("title", { place: placeName(place) })}
      </h2>
      <p role="status" className="mt-2 max-w-prose text-muted">
        {message ?? t("note", { country: countryName(country!, locale) })}
      </p>
      {found.length > 0 && (
        <ol className="mt-5 border-b border-line">
          {(showsAll ? found : found.slice(0, shownFirst)).map((suggestion) => (
            <Item key={suggestion.positions[0]} suggestion={suggestion} country={country!} today={today} onChoose={onChoose} compact={compact} />
          ))}
        </ol>
      )}
      {found.length > shownFirst && (
        <button
          type="button"
          aria-expanded={showsAll}
          onClick={() => setShowsAll(!showsAll)}
          className={`mt-2 cursor-pointer py-2 ${styles.link}`}
        >
          {showsAll ? t("less") : t("more", { count: String(found.length - shownFirst) })}
        </button>
      )}
    </section>
  );
}

function Item({
  suggestion,
  country,
  today,
  onChoose,
  compact,
}: {
  suggestion: Suggestion;
  country: string;
  today: Date;
  onChoose: OnChoose;
  compact: boolean;
}) {
  const t = useTranslations("suggestions");
  const tLook = useTranslations("look");
  const locale = useLocale();
  const { positions, satellites, reasons, unplaced, namesCountry, direction } = suggestion;
  const rows = [...reasons.map(({ row }) => row), ...unplaced];
  // The same network can be on several rows. Those of the visitor's country come first.
  const networks = [...new Map(rows.flatMap((row) => row.networks).map((n) => [n.name, n])).values()]
    .sort((a, b) => Number(b.country === country) - Number(a.country === country))
    .slice(0, NETWORKS_SHOWN);
  const platforms = [...new Set(rows.flatMap((row) => row.platforms))];
  const region = reasons[0]?.region;

  return (
    <li className="grid gap-x-10 gap-y-4 border-t border-line py-6 @3xl:grid-cols-[16rem_1fr]">
      <div>
        <h3 className={`flex flex-wrap gap-x-3 font-bold ${compact ? "text-lg" : "text-2xl"}`}>
          {positions.map((position) => (
            <Ltr key={position}>{formatPosition(wrapLongitude(position))}</Ltr>
          ))}
        </h3>
        {satellites.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-x-4 text-muted">
            {satellites.map((satellite) => (
              <li key={satellite.slug}>
                <Link href={`/satellites/${satellite.slug}`} prefetch={false} className="hover:text-signal">
                  <bdi>{localName(satellite, locale)}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3">
          {t("direction", {
            wind: tLook(`winds.${windOf(direction.azimuth)}`),
            elevation: isolate(formatAngle(direction.elevation)),
          })}
        </p>
        {direction.elevation < LOW_ELEVATION && <p className="mt-1 text-sm text-alert">{tLook("low")}</p>}
      </div>

      <div>
        <p className={namesCountry ? "font-bold" : ""}>
          {region
            ? t("namesRegion", { region: t(`regions.${region}`), country: countryName(country, locale) })
            : t("namesCountry", { country: countryName(country, locale) })}
        </p>
        {networks.length > 0 ? (
          <>
            <h4 className="mt-4 text-sm text-muted">{t("networks")}</h4>
            <ul className="mt-2 flex flex-wrap gap-2">
              {networks.map(({ name, sourceUrl }) => (
                <li key={name} className="border border-line bg-panel px-3 py-1">
                  {sourceUrl ? (
                    <a href={sourceUrl} rel="noreferrer" className={styles.link}>
                      <bdi>{name}</bdi>
                    </a>
                  ) : (
                    <bdi>{name}</bdi>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-4 text-sm text-muted">{t("noNetworks")}</p>
        )}
        {platforms.length > 0 && (
          <p className="mt-3">
            <span className="text-muted">{t("platforms")}</span>{" "}
            {platforms.map((name, index) => (
              <span key={name}>
                {index > 0 && t("separator")}
                <bdi>{name}</bdi>
              </span>
            ))}
          </p>
        )}
        <ul className="mt-4 space-y-1 text-sm text-muted">
          {rows.map((row) => (
            <Source key={row.id} row={row} today={today} />
          ))}
        </ul>
        <button
          type="button"
          className={`mt-4 ${styles.secondary}`}
          onClick={() => onChoose(satellites[0]?.orbitalPosition ?? positions[0]!)}
        >
          {t("choose", { position: isolate(formatPosition(wrapLongitude(positions[0]!))) })}
        </button>
      </div>
    </li>
  );
}

/** What one source says: for whom, how many channels, who says it and when. */
function Source({ row, today }: { row: CoverageSummary; today: Date }) {
  const t = useTranslations("suggestions");
  const locale = useLocale();
  return (
    <li>
      <bdi>{(locale === "fa" && row.areaFa) || row.areaEn}</bdi>
      {row.tvChannels !== null && (
        <>
          {t("separator")}
          {t("channels", { count: isolate(row.tvChannels.toLocaleString("en-US")) })}
        </>
      )}
      {t("separator")}
      {t("source")}{" "}
      {row.sourceUrl ? (
        <a href={row.sourceUrl} rel="noreferrer" className={styles.link}>
          <bdi>{row.sourceName}</bdi>
        </a>
      ) : (
        <bdi>{row.sourceName}</bdi>
      )}
      {t("separator")}
      {row.asOf ? (
        <span className={`whitespace-nowrap ${isOld(row.asOf, today) ? "text-alert" : ""}`}>
          {t(isOld(row.asOf, today) ? "oldDate" : "asOf", { date: isolate(row.asOf) })}
        </span>
      ) : (
        t("undated")
      )}
    </li>
  );
}
