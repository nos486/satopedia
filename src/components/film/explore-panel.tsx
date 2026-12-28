"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { countryName, ownerName } from "@/lib/country";
import { formatPosition, isolate, localName } from "@/lib/format";
import { look } from "@/lib/look";
import {
  isForCommunications,
  wrapLongitude,
  type PositionGroup,
  type SatelliteDetails,
  type SatelliteSummary,
} from "@/lib/satellites";
import { useSavedPlace } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { usePlaceName } from "../city-picker";
import { Suggestions } from "../suggestions";
import { Ltr, styles } from "../ui";

export type Group = PositionGroup<SatelliteSummary> & { isUp: boolean };

type Props = {
  /** Every position, for the numbers. */
  groups: Group[];
  /** Those that the filter lets through. */
  shown: Group[];
  selected: SatelliteSummary | null;
  onSelect: (slug: string | null) => void;
  /** Shows a position, on which no satellite needs to be listed. */
  onPosition: (position: number) => void;
  filter: Filter;
  onFilter: (change: Partial<Filter>) => void;
};

/** Which satellites the list and the scene show. */
export type Filter = {
  query: string;
  /** Leaves out what is below the horizon of the city. */
  onlyUp: boolean;
  everyPurpose: boolean;
  /** Hides every satellite but the chosen one from the scene. */
  alone: boolean;
};

/** What the visitor chooses from and reads while the scene shows it: the city, the satellites, and one of them. */
export function ExplorePanel(props: Props) {
  const { selected } = props;
  const top = useRef<HTMLDivElement>(null);
  const isFirst = useRef(true);
  const [showsSuggestions, setShowsSuggestions] = useState(false);

  // The new content starts at its top, and the keyboard goes along with it.
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    top.current?.parentElement?.scrollTo({ top: 0 });
    top.current?.focus({ preventScroll: true });
  }, [selected?.slug]);

  return (
    <div key={selected?.slug ?? "list"} ref={top} tabIndex={-1} className="p-4 transition duration-500 ease-out outline-none sm:p-5 motion-safe:starting:-translate-x-6 motion-safe:starting:opacity-0 rtl:motion-safe:starting:translate-x-6">
      {selected ? <Details {...props} satellite={selected} /> : <Choices {...props} showsSuggestions={showsSuggestions} onSuggestions={setShowsSuggestions} />}
    </div>
  );
}

type ChoicesProps = Props & { showsSuggestions: boolean; onSuggestions: (on: boolean) => void };

function Choices(props: ChoicesProps) {
  const t = useTranslations("globe");
  const place = useSavedPlace();
  const showsSuggestions = place !== null && props.showsSuggestions;
  return (
    <>
      {place && (
        <div role="group" aria-label={t("viewsLabel")} className="mb-5 grid grid-cols-2 border border-line">
          {([false, true] as const).map((isSuggestions) => (
            <button
              key={String(isSuggestions)}
              type="button"
              aria-pressed={showsSuggestions === isSuggestions}
              onClick={() => props.onSuggestions(isSuggestions)}
              className="min-h-11 cursor-pointer px-2 text-muted hover:text-ink aria-pressed:bg-panel aria-pressed:font-bold aria-pressed:text-signal"
            >
              {t(isSuggestions ? "suggested" : "everySatellite")}
            </button>
          ))}
        </div>
      )}
      {showsSuggestions ? <Suggestions compact onChoose={props.onPosition} /> : <SatelliteList {...props} />}
    </>
  );
}

function SatelliteList({ groups, shown, onSelect, filter, onFilter }: Props) {
  const t = useTranslations("globe");
  const tPicker = useTranslations("satellitePicker");
  const locale = useLocale();
  const list = useSatellites();
  const place = useSavedPlace();
  const placeName = usePlaceName();
  const { query, onlyUp, everyPurpose } = filter;
  const hasOtherPurposes = list.state === "ready" && list.satellites.some((s) => !isForCommunications(s));
  const message =
    list.state === "loading"
      ? tPicker("loading")
      : list.state === "failed"
        ? t("listFailed")
        : list.satellites.length === 0
          ? t("listEmpty")
          : shown.length === 0
            ? tPicker("none")
            : null;

  return (
    <>
      <h2 className="text-lg font-bold">{t("listTitle")}</h2>
      {list.state === "ready" && groups.length > 0 && (
        <p className="text-sm text-muted">
          {place
            ? t("listVisible", {
                visible: String(groups.filter((group) => group.isUp).length),
                all: String(groups.length),
                place: placeName(place),
              })
            : t("listAll", { all: String(groups.length) })}
        </p>
      )}
      <input
        type="search"
        value={query}
        onChange={(event) => onFilter({ query: event.target.value })}
        aria-label={tPicker("label")}
        placeholder={tPicker("placeholder")}
        className={`mt-3 ${styles.field}`}
      />
      <div className="flex flex-wrap gap-x-6 text-sm">
        {place && <Checkbox label={t("onlyUp")} checked={onlyUp} onChange={(on) => onFilter({ onlyUp: on })} />}
        {hasOtherPurposes && <Checkbox label={t("everyPurpose")} checked={everyPurpose} onChange={(on) => onFilter({ everyPurpose: on })} />}
      </div>

      {message ? (
        <p role="status" className="mt-3 text-muted">
          {message}
        </p>
      ) : (
        <ul aria-label={t("listTitle")} className="mt-1 divide-y divide-line border-y border-line">
          {shown.map(({ position, satellites, isUp }) => (
            <li key={position} className="flex gap-3 py-2">
              <Ltr className="block w-20 shrink-0 pt-2 font-bold">{formatPosition(wrapLongitude(position))}</Ltr>
              <ul className="min-w-0 grow">
                {satellites.map((satellite) => (
                  <li key={satellite.slug}>
                    <button
                      type="button"
                      onClick={() => onSelect(satellite.slug)}
                      className={`min-h-10 w-full cursor-pointer rounded-sm px-2 py-1 text-start hover:bg-line hover:text-signal ${place && !isUp ? "text-muted" : ""}`}
                    >
                      <bdi>{localName(satellite, locale)}</bdi>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-muted">{t("scaleNote")}</p>
    </>
  );
}

const known = new Map<string, SatelliteDetails>();

/** The details of a satellite, downloaded when it is first chosen. */
function useDetails(slug: string): SatelliteDetails | "loading" | "failed" {
  const [answer, setAnswer] = useState<{ slug: string; details: SatelliteDetails | "failed" } | null>(null);
  useEffect(() => {
    if (known.has(slug)) return;
    const request = new AbortController();
    fetch(`/api/satellites/${encodeURIComponent(slug)}`, { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const details = (await response.json()) as SatelliteDetails;
        known.set(slug, details);
        setAnswer({ slug, details });
      })
      .catch(() => {
        if (!request.signal.aborted) setAnswer({ slug, details: "failed" });
      });
    return () => request.abort();
  }, [slug]);
  return known.get(slug) ?? (answer?.slug === slug ? answer.details : "loading");
}

function Details({ groups, satellite, onSelect, filter, onFilter }: Props & { satellite: SatelliteSummary }) {
  const t = useTranslations("globe");
  const tFacts = useTranslations("satellite");
  const tStatus = useTranslations("satelliteStatus");
  const locale = useLocale();
  const place = useSavedPlace();
  const placeName = usePlaceName();
  const details = useDetails(satellite.slug);
  const position = formatPosition(wrapLongitude(satellite.orbitalPosition));
  const isUp = place !== null && look(place.lat, place.lon, satellite.orbitalPosition).elevation > 0;
  const neighbours =
    groups.find((group) => group.position === satellite.orbitalPosition)?.satellites.filter((s) => s.slug !== satellite.slug) ?? [];
  const more = typeof details === "object" ? details : null;
  const description = more && (locale === "fa" ? more.descriptionFa : more.descriptionEn);

  const facts: [string, string, boolean?][] = [
    [tFacts("facts.operator"), satellite.operator],
    [tFacts("facts.status"), tStatus(satellite.status)],
  ];
  if (more?.country) facts.push([tFacts("facts.country"), ownerName(more.country, locale)]);
  facts.push([tFacts("facts.launch"), satellite.launchDate ?? tFacts("unknown"), satellite.launchDate !== null]);
  facts.push([tFacts("facts.bands"), satellite.bands.join(", ") || tFacts("unknown"), satellite.bands.length > 0]);
  if (more?.manufacturer) facts.push([tFacts("facts.manufacturer"), more.manufacturer]);

  return (
    <>
      <button type="button" onClick={() => onSelect(null)} className={`-mt-2 min-h-11 cursor-pointer ${styles.link}`}>
        {t("back")}
      </button>
      <h2 className="mt-1 text-2xl leading-snug font-bold">
        <bdi>{localName(satellite, locale)}</bdi>
      </h2>
      <p className="text-muted">
        <Ltr>{position}</Ltr>
      </p>

      {place ? (
        <p className={`mt-3 ${isUp ? "" : "text-alert"}`}>{t(isUp ? "up" : "notUp", { place: placeName(place) })}</p>
      ) : (
        <p className="mt-3 text-muted">{t("chooseCityFirst")}</p>
      )}

      <Link href={`/satellites/${satellite.slug}`} className={`mt-4 w-full ${styles.primary}`}>
        {t("fullPage")}
      </Link>
      <div className="mt-2">
        <Checkbox label={t("alone")} checked={filter.alone} onChange={(on) => onFilter({ alone: on })} />
      </div>

      {description && <p className="mt-5">{description}</p>}
      {more?.coverage && more.coverage.length > 0 && <Audience rows={more.coverage} position={position} />}

      <dl className="mt-5 border-t border-line text-sm">
        {facts.map(([name, value, isKnown = true]) => (
          <div key={name} className="grid grid-cols-[7.5rem_1fr] gap-3 border-b border-line py-2">
            <dt className="text-muted">{name}</dt>
            <dd className={isKnown ? "" : "text-muted"}>
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p role="status" className="mt-2 text-sm text-muted">
        {details === "loading" && t("detailsLoading")}
        {details === "failed" && t("detailsFailed")}
      </p>

      {neighbours.length > 0 && (
        <>
          <h3 className="mt-4 text-sm text-muted">{t("neighbours")}</h3>
          <ul className="mt-1 flex flex-wrap gap-2">
            {neighbours.map((other) => (
              <li key={other.slug}>
                <button
                  type="button"
                  onClick={() => onSelect(other.slug)}
                  className="min-h-10 cursor-pointer rounded-sm border border-line bg-panel px-3 hover:border-ink"
                >
                  <bdi>{localName(other, locale)}</bdi>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

const FIGURES = ["tvChannels", "hdChannels", "radioStations"] as const;

/** The channels and countries of a position in short. The satellite's own page has the whole of it. */
function Audience({ rows, position }: { rows: NonNullable<SatelliteDetails["coverage"]>; position: string }) {
  const t = useTranslations("satellite.broadcasts");
  const locale = useLocale();
  const number = new Intl.NumberFormat("en");
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  return (
    <section className="mt-5 border-t border-line pt-4">
      <h3 className="font-bold">{t("title", { position: isolate(position) })}</h3>
      {rows.slice(0, 2).map((row) => (
        <div key={row.id} className="mt-3 text-sm">
          <p className="text-base">
            <bdi>{(locale === "fa" && row.areaFa) || row.areaEn}</bdi>
          </p>
          {row.countries.length > 0 && (
            <p className="mt-1">
              <span className="text-muted">{t("countries")}</span>{" "}
              {list.format(row.countries.map((code) => countryName(code, locale)))}
            </p>
          )}
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
            {FIGURES.filter((figure) => row[figure] !== null).map((figure) => (
              <div key={figure} className="flex flex-col-reverse">
                <dt className="text-muted">{t(figure)}</dt>
                <dd className="text-lg font-bold">
                  <Ltr>{number.format(row[figure]!)}</Ltr>
                </dd>
              </div>
            ))}
          </dl>
          {row.networks.length > 0 && (
            <ul aria-label={t("networks")} className="mt-2 flex flex-wrap gap-1.5">
              {row.networks.slice(0, 10).map(({ name }) => (
                <li key={name} className="border border-line bg-panel px-2 py-0.5">
                  <bdi>{name}</bdi>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-muted">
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
        </div>
      ))}
    </section>
  );
}

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 accent-signal"
      />
      {label}
    </label>
  );
}
