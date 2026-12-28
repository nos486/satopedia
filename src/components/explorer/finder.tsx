"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";
import { formatPosition, localName } from "@/lib/format";
import { wrapLongitude, type SatelliteSummary } from "@/lib/satellites";
import type { SpacecraftSummary } from "@/lib/spacecraft";
import { useSavedPlace } from "@/state/observer";
import { GroupChoice, KindChoice, LayerChoice } from "../kind-layer-filter";
import { LAYER_COLORS } from "../layer-colors";
import { Suggestions } from "../suggestions";
import { styles } from "../ui";
import { availableKinds, groupsIn, NO_FILTER, type Filter, type Found } from "./find";

/** Rows shown at first, so that thousands of satellites do not slow down a phone. */
const FIRST = 40;

type Props = {
  tab: "filter" | "suggestions";
  onTab: (tab: "filter" | "suggestions") => void;
  filter: Filter;
  onFilter: (change: Partial<Filter>) => void;
  found: Found;
  satellites: readonly SatelliteSummary[];
  spacecraft: readonly SpacecraftSummary[];
  /** Said in place of a list that is still loading or could not be loaded. */
  message: string | null;
  /** Who is above the visitor now. */
  overhead: ReactNode;
  onSelect: (slug: string) => void;
  /** Shows a position, on which no satellite needs to be listed. */
  onPosition: (position: number) => void;
};

/** The kinds, the layers and the list of satellites, in a corner of the scene. */
export default function Finder(props: Props) {
  const t = useTranslations("explorer");
  const place = useSavedPlace();
  const tab = place ? props.tab : "filter";
  return (
    <>
      {place && (
        <div role="group" aria-label={t("views")} className="mb-5 grid grid-cols-2 border border-line">
          {(["filter", "suggestions"] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={tab === name}
              onClick={() => props.onTab(name)}
              className="min-h-11 cursor-pointer px-2 text-muted hover:text-ink aria-pressed:bg-panel aria-pressed:font-bold aria-pressed:text-signal"
            >
              {t(name)}
            </button>
          ))}
        </div>
      )}
      {tab === "suggestions" ? <Suggestions compact onChoose={props.onPosition} /> : <Filters {...props} />}
    </>
  );
}

function Filters({ filter, onFilter, found, satellites, spacecraft, message, overhead, onSelect }: Props) {
  const t = useTranslations("explorer");
  const tPicker = useTranslations("satellitePicker");
  const statusName = useTranslations("satelliteStatus");
  const locale = useLocale();
  const place = useSavedPlace();
  const available = useMemo(() => availableKinds(satellites, spacecraft), [satellites, spacecraft]);
  const groups = useMemo(() => groupsIn(satellites, spacecraft, filter.kind), [satellites, spacecraft, filter.kind]);
  // Another filter starts with a short list again.
  const [more, setMore] = useState<{ filter: Filter; rows: number }>({ filter, rows: FIRST });
  const rows = more.filter === filter ? more.rows : FIRST;
  const total = found.others.length + found.retired.length + found.groups.reduce((sum, group) => sum + group.satellites.length, 0);

  const others = found.others.map((s) => ({
    slug: s.slug,
    name: (locale === "fa" && s.nameFa) || s.name,
    layer: s.layer,
    aside: s.members && t("members", { count: s.members.toLocaleString("en") }),
    isDim: false,
  }));
  // Fleets first, then the belt, then the thousands of others.
  const items = [
    ...others.filter((s) => s.aside),
    ...found.groups.flatMap((group) =>
      group.satellites.map((s) => ({
        slug: s.slug,
        name: localName(s, locale),
        layer: s.layer,
        aside: formatPosition(wrapLongitude(s.orbitalPosition)),
        isDim: !group.isUp,
      })),
    ),
    ...others.filter((s) => !s.aside),
    ...found.retired.map((s) => ({ slug: s.slug, name: localName(s, locale), layer: s.layer, aside: statusName("retired"), isDim: true })),
  ];

  return (
    <>
      <input
        type="search"
        value={filter.query}
        onChange={(event) => onFilter({ query: event.target.value })}
        aria-label={t("search")}
        placeholder={t("search")}
        className={`mb-5 ${styles.field}`}
      />
      <KindChoice value={filter.kind} onChange={(kind) => onFilter({ kind })} available={available} />
      <div className="mt-5 empty:hidden">
        <GroupChoice value={filter.group} onChange={(group) => onFilter({ group })} offered={groups} />
      </div>
      <div className="mt-5 empty:hidden">{overhead}</div>
      <div className="mt-5">
        <LayerChoice value={filter.layer} onChange={(layer) => onFilter({ layer })} counts={message ? null : found.counts} />
      </div>
      {place && (
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={filter.onlyUp} onChange={(event) => onFilter({ onlyUp: event.target.checked })} className="size-5 accent-signal" />
          {t("onlyUp")}
        </label>
      )}

      <div className="mt-4 flex items-baseline justify-between gap-4">
        <h2 className="font-bold">{t("list")}</h2>
        {(filter.kind || filter.layer || filter.group || filter.query || filter.onlyUp) && (
          <button type="button" onClick={() => onFilter(NO_FILTER)} className={`min-h-11 cursor-pointer ${styles.link}`}>
            {t("clear")}
          </button>
        )}
      </div>
      <p role="status" className="text-sm text-muted">
        {message ?? (total === 0 ? tPicker("none") : t("entries", { count: total.toLocaleString("en") }))}
      </p>
      <ul aria-label={t("list")} className="mt-2 divide-y divide-line">
        {items.slice(0, rows).map(({ slug, name, layer, aside, isDim }) => (
          <li key={slug}>
            <button
              type="button"
              onClick={() => onSelect(slug)}
              className={`flex min-h-11 w-full cursor-pointer items-center gap-3 py-1.5 text-start hover:text-signal ${isDim ? "text-muted" : ""}`}
            >
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: LAYER_COLORS[layer ?? "beyond"] }} />
              <bdi className="min-w-0 grow">{name}</bdi>
              {aside && <bdi className="shrink-0 text-sm text-muted">{aside}</bdi>}
            </button>
          </li>
        ))}
      </ul>
      {items.length > rows && (
        <button type="button" onClick={() => setMore({ filter, rows: rows + 100 })} className={`mt-3 w-full ${styles.secondary}`}>
          {t("more")}
        </button>
      )}
    </>
  );
}
