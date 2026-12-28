"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { BANDS, PURPOSES, SATELLITE_STATUSES } from "@/db/options";
import { Link } from "@/i18n/navigation";
import { formatPosition, localName } from "@/lib/format";
import { groupByPosition, isForCommunications, wrapLongitude, type SatelliteSummary } from "@/lib/satellites";
import { normalize } from "@/lib/search";
import { OrbitStrip } from "./orbit-strip";
import { satelliteKeys } from "./satellite-picker";
import { Ltr, styles } from "./ui";

const FILTERS = ["q", "position", "band", "operator", "status", "purpose"] as const;
type Filters = Record<(typeof FILTERS)[number], string>;
const NO_FILTERS: Filters = { q: "", position: "", band: "", operator: "", status: "", purpose: "" };
/** The value of the purpose filter that hides nothing. */
const ANY = "all";

export function SatelliteBrowser({ satellites, initial }: { satellites: SatelliteSummary[]; initial: Filters }) {
  const t = useTranslations("satellites");
  const statusName = useTranslations("satelliteStatus");
  const purposeName = useTranslations("purpose");
  const locale = useLocale();
  const [filters, setFilters] = useState(initial);

  const searchable = useMemo(
    () => satellites.map((satellite) => ({ satellite, keys: satelliteKeys(satellite) })),
    [satellites],
  );
  const operators = useMemo(
    () => [...new Set(satellites.map((s) => s.operator))].sort((a, b) => a.localeCompare(b, "en")),
    [satellites],
  );
  const positions = useMemo(() => groupByPosition(satellites).map((group) => group.position), [satellites]);
  const usedBands = BANDS.filter((band) => satellites.some((s) => s.bands.includes(band)));
  const usedStatuses = SATELLITE_STATUSES.filter((status) => satellites.some((s) => s.status === status));

  const usedPurposes = PURPOSES.filter((p) => p !== "communications" && satellites.some((s) => s.purpose === p));

  const query = normalize(filters.q);
  const found = searchable
    .filter(
      ({ satellite: s, keys }) =>
        (!query || keys.some((key) => key.includes(query))) &&
        (!filters.position || s.orbitalPosition === Number(filters.position)) &&
        (!filters.band || s.bands.some((band) => band === filters.band)) &&
        (!filters.operator || s.operator === filters.operator) &&
        (filters.purpose === ANY || (filters.purpose ? s.purpose === filters.purpose : isForCommunications(s))) &&
        (!filters.status || s.status === filters.status),
    )
    .map(({ satellite }) => satellite);
  const groups = groupByPosition(found);

  function change(changes: Partial<Filters>) {
    const next = { ...filters, ...changes };
    setFilters(next);
    // The address follows the filters, so that a link or the other language shows the same list.
    const params = new URLSearchParams(FILTERS.filter((key) => next[key]).map((key) => [key, next[key]]));
    const search = params.toString();
    window.history.replaceState(null, "", search ? `?${search}` : window.location.pathname);
  }

  const select = (key: keyof Filters, options: { value: string; label: string }[], { ltr = false, none = t("filters.all") } = {}) => (
    <label className="block min-w-0 grow basis-36">
      <span className={styles.label}>{t(`filters.${key}`)}</span>
      <select value={filters[key]} onChange={(event) => change({ [key]: event.target.value })} className={styles.field}>
        <option value="">{none}</option>
        {options.map(({ value, label }) => (
          <option key={value} value={value} dir={ltr ? "ltr" : undefined}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  const plain = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

  return (
    <>
      <OrbitStrip
        label={t("stripLabel")}
        positions={positions}
        highlighted={new Set(groups.map((group) => group.position))}
        onChoose={(position) =>
          change({ position: filters.position === String(position) ? "" : String(position) })
        }
      />

      <div role="search" className="mt-8 flex flex-wrap gap-4">
        <label className="block min-w-0 grow-[2] basis-full lg:basis-56">
          <span className={styles.label}>{t("filters.q")}</span>
          <input
            type="search"
            dir="auto"
            value={filters.q}
            onChange={(event) => change({ q: event.target.value })}
            className={styles.field}
          />
        </label>
        {usedPurposes.length > 0 &&
          select(
            "purpose",
            [...usedPurposes.map((value) => ({ value, label: purposeName(value) })), { value: ANY, label: t("filters.all") }],
            { none: purposeName("communications") },
          )}
        {select(
          "position",
          positions.map((position) => ({ value: String(position), label: formatPosition(position) })),
          { ltr: true },
        )}
        {select("operator", plain(operators), { ltr: true })}
        {usedBands.length > 0 && select("band", plain(usedBands), { ltr: true })}
        {usedStatuses.length > 1 &&
          select("status", usedStatuses.map((status) => ({ value: status, label: statusName(status) })))}
      </div>

      <div className="mt-6 flex min-h-12 flex-wrap items-center gap-x-6">
        <p role="status" className="text-muted">
          {t("count", { satellites: String(found.length), positions: String(groups.length) })}
        </p>
        {FILTERS.some((key) => filters[key]) && (
          <button type="button" onClick={() => change(NO_FILTERS)} className={`cursor-pointer py-2 ${styles.link}`}>
            {t("clear")}
          </button>
        )}
      </div>

      {found.length === 0 ? (
        <p className="mt-4 text-lg">{t("noMatch")}</p>
      ) : (
        <ol className="mt-2 border-t border-line">
          {groups.map((group) => (
            <li
              key={group.position}
              className="grid grid-cols-[5rem_1fr] gap-x-4 border-b border-line py-3 [contain-intrinsic-size:auto_5rem] [content-visibility:auto] sm:grid-cols-[8rem_1fr] sm:gap-x-6"
            >
              <h2 className="py-2 text-lg leading-6 font-bold sm:text-xl sm:leading-6">
                <Ltr>{formatPosition(wrapLongitude(group.position))}</Ltr>
              </h2>
              <ul>
                {group.satellites.map((satellite) => (
                  <li key={satellite.slug}>
                    <Link
                      href={`/satellites/${satellite.slug}`}
                      prefetch={false}
                      className="group grid grid-cols-[1fr_auto] gap-x-4 py-2 sm:grid-cols-[1.4fr_1fr_8rem] sm:gap-x-6"
                    >
                      {/* A bdi that is a grid item itself would put Latin names at the far side of the column. */}
                      <span className="font-bold group-hover:text-signal">
                        <bdi>{localName(satellite, locale)}</bdi>
                      </span>
                      <span className="text-muted max-sm:order-last max-sm:col-span-2 max-sm:text-sm">
                        <bdi>{satellite.operator}</bdi>
                      </span>
                      <span className="text-end text-sm leading-6 text-muted">
                        <Details satellite={satellite} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function Details({ satellite }: { satellite: SatelliteSummary }) {
  const statusName = useTranslations("satelliteStatus");
  const facts = [satellite.launchDate?.slice(0, 4), satellite.bands.join(" ")].filter(Boolean).join(" · ");
  return (
    <>
      {facts && <Ltr>{facts}</Ltr>}
      {(satellite.status === "backup" || satellite.status === "retired") && (
        <span className="ms-2">{statusName(satellite.status)}</span>
      )}
    </>
  );
}
