"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatAngle, formatPosition, localName, windOf } from "@/lib/format";
import { lnbRotation, look, LOW_ELEVATION } from "@/lib/look";
import { groupByPosition, isForCommunications, wrapLongitude, type SatelliteSummary } from "@/lib/satellites";
import { useObserver, useSavedPlace } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { CityPicker, placeAt, usePlaceName } from "../city-picker";
import { SatellitePicker } from "../satellite-picker";
import { SceneFrame } from "../scene/scene-frame";
import { Suggestions } from "../suggestions";
import { Ltr, styles } from "../ui";
import { FlatBelt } from "./flat-belt";

const Scene = lazy(() => import("./globe-scene"));
const NONE: SatelliteSummary[] = [];

export function GlobeExplorer() {
  const t = useTranslations("globe");
  const tLook = useTranslations("look");
  const tSuggestions = useTranslations("suggestions");
  const locale = useLocale();
  const list = useSatellites();
  const place = useSavedPlace();
  const placeName = usePlaceName();
  const setPlace = useObserver((state) => state.setPlace);
  const [slug, setSlug] = useState(useSearchParams().get("sat"));
  const cameForSatellite = useRef(slug !== null);
  const [onlyUp, setOnlyUp] = useState(false);
  const [everyPurpose, setEveryPurpose] = useState(false);

  // Someone who follows a link to a satellite wants the globe, not the film above it.
  useEffect(() => {
    if (cameForSatellite.current) document.getElementById("globe")?.scrollIntoView();
  }, []);

  const satellites = list.state === "ready" ? list.satellites : NONE;
  const hasOtherPurposes = satellites.some((s) => !isForCommunications(s));
  const allGroups = useMemo(
    () =>
      groupByPosition(
        satellites.filter(
          (s) => s.slug === slug || (s.status !== "retired" && (everyPurpose || isForCommunications(s))),
        ),
      ).map((group) => {
        const direction = place && look(place.lat, place.lon, group.position);
        return { ...group, direction, isUp: !direction || direction.elevation > 0 };
      }),
    [satellites, place, slug, everyPurpose],
  );
  const groups = useMemo(
    () => (onlyUp ? allGroups.filter((group) => group.isUp) : allGroups),
    [allGroups, onlyUp],
  );
  const selected = satellites.find((s) => s.slug === slug) ?? null;
  const selectedGroup = selected && allGroups.find((group) => group.position === selected.orbitalPosition);

  const select = useCallback((next: string) => {
    setSlug(next);
    window.history.replaceState(null, "", `?sat=${encodeURIComponent(next)}`);
  }, []);
  const pickPosition = useCallback(
    (position: number) => {
      const group = groups.find((g) => g.position === position);
      if (group) select(group.satellites[0]!.slug);
    },
    [groups, select],
  );
  const pickPoint = useCallback(
    ({ lat, lon }: { lat: number; lon: number }) => void placeAt(lat, lon, 120).then(setPlace),
    [setPlace],
  );

  const visible = place ? allGroups.filter((group) => group.isUp) : [];
  const label = place ? placeName(place) : "";

  return (
    <>
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[20rem_1fr] lg:grid-rows-[auto_1fr]">
        <div className="space-y-4">
          <CityPicker />
          <SatellitePicker chosen={selected} onChoose={(satellite) => select(satellite.slug)} />
        </div>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <SceneFrame
            label={t("sceneLabel")}
            fallback={<FlatBelt groups={groups} place={place} selected={selected?.orbitalPosition ?? null} />}
            className="-mx-4 h-[26rem] overflow-hidden sm:mx-0 lg:h-[36rem] [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]"
          >
            <Scene
              groups={groups}
              place={place && { lat: place.lat, lon: place.lon, label }}
              selected={
                selected && selectedGroup
                  ? {
                      position: selected.orbitalPosition,
                      label: localName(selected, locale),
                      isUp: selectedGroup.isUp,
                    }
                  : null
              }
              onPickPosition={pickPosition}
              onPickPoint={pickPoint}
            />
          </SceneFrame>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-sm text-muted">
            <p className="max-w-prose">{t("scaleNote")}</p>
            <div className="flex flex-wrap gap-x-6">
              {place && <Checkbox label={t("onlyUp")} checked={onlyUp} onChange={setOnlyUp} />}
              {hasOtherPurposes && (
                <Checkbox label={t("everyPurpose")} checked={everyPurpose} onChange={setEveryPurpose} />
              )}
            </div>
          </div>
        </div>

        <div aria-live="polite">
          {selected && selectedGroup ? (
            <div className="border-t-2 border-signal pt-4">
              <p className="text-2xl font-bold">
                <Link href={`/satellites/${selected.slug}`} className="hover:text-signal">
                  <bdi>{localName(selected, locale)}</bdi>
                </Link>
              </p>
              <p className="text-muted">
                <Ltr>{formatPosition(wrapLongitude(selected.orbitalPosition))}</Ltr>
                {selectedGroup.satellites.length > 1 && (
                  <span className="ms-3">
                    {t("sharedWith", { count: String(selectedGroup.satellites.length - 1) })}
                  </span>
                )}
              </p>
              {!selectedGroup.direction ? (
                <p className="mt-3">{t("chooseCityFirst")}</p>
              ) : selectedGroup.isUp ? (
                <>
                  <dl className="mt-3 grid grid-cols-3 gap-3">
                    {[
                      [tLook("azimuth"), selectedGroup.direction.azimuth],
                      [tLook("elevation"), selectedGroup.direction.elevation],
                      [tLook("skew"), lnbRotation(selectedGroup.direction.skew, selected.polSkewOffsetDeg ?? 0)],
                    ].map(([name, value]) => (
                      <div key={name}>
                        <dt className="text-sm text-muted">{name}</dt>
                        <dd className="text-xl font-bold">
                          <Ltr>{formatAngle(Number(value))}</Ltr>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {selectedGroup.direction.elevation < LOW_ELEVATION && (
                    <p className="mt-3 text-sm text-alert">{tLook("low")}</p>
                  )}
                </>
              ) : (
                <p className="mt-3 text-alert">{t("notUp", { place: label })}</p>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href={`/align?sat=${selected.slug}`} className={styles.primary}>
                  {t("align")}
                </Link>
                <Link href={`/satellites/${selected.slug}`} className={styles.secondary}>
                  {t("details")}
                </Link>
              </div>
            </div>
          ) : (
            <p className="max-w-prose text-muted">
              {place && (
                <a href="#suggestions" className={`mb-2 block ${styles.link}`}>
                  {tSuggestions("jump", { place: label })}
                </a>
              )}
              {list.state === "failed"
                ? t("listFailed")
                : list.state === "ready" && satellites.length === 0
                  ? t("listEmpty")
                  : t("tapHint")}
            </p>
          )}
        </div>
      </div>

      {place && (
        <div className="mt-14">
          <Suggestions
            place={place}
            actions={({ positions, satellites: [satellite] }) => (
              <>
                <Link
                  href={satellite ? `/align?sat=${satellite.slug}` : `/align?pos=${wrapLongitude(positions[0]!)}`}
                  className={styles.primary}
                >
                  {tSuggestions("align")}
                </Link>
                {satellite && (
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => {
                      select(satellite.slug);
                      document.getElementById("globe")?.scrollIntoView();
                    }}
                  >
                    {tSuggestions("onGlobe")}
                  </button>
                )}
              </>
            )}
          />
        </div>
      )}

      {place && visible.length > 0 && (
        <section className="mt-14" aria-labelledby="visible-title">
          <h2 id="visible-title" className="text-2xl font-bold">
            {t("visibleTitle", { place: label })}
          </h2>
          <p className="mt-2 text-muted">
            {t("visibleCount", { visible: String(visible.length), all: String(allGroups.length) })}
          </p>
          <div
            className="mt-4 max-h-[28rem] overflow-y-auto border-y border-line"
            tabIndex={0}
            role="region"
            aria-labelledby="visible-title"
          >
            <table className="w-full text-start">
              <thead className="sticky top-0 bg-night text-sm text-muted">
                <tr>
                  {[t("position"), t("satellites"), tLook("azimuth"), tLook("elevation")].map((head) => (
                    <th key={head} scope="col" className="py-3 pe-4 text-start font-normal">
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map(({ position, satellites: here, direction }) => (
                  <tr key={position} className="border-t border-line align-top">
                    <th scope="row" className="py-3 pe-4 text-start font-bold">
                      <Ltr>{formatPosition(wrapLongitude(position))}</Ltr>
                    </th>
                    <td className="py-3 pe-4">
                      <ul className="flex flex-wrap gap-x-4">
                        {here.map((satellite) => (
                          <li key={satellite.slug}>
                            <Link href={`/satellites/${satellite.slug}`} prefetch={false} className="hover:text-signal">
                              <bdi>{localName(satellite, locale)}</bdi>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="py-3 pe-4 whitespace-nowrap">
                      <Ltr>{formatAngle(direction!.azimuth)}</Ltr>
                      <span className="ms-2 text-sm text-muted max-sm:hidden">
                        {tLook(`winds.${windOf(direction!.azimuth)}`)}
                      </span>
                    </td>
                    <td className="py-3 pe-4 whitespace-nowrap">
                      <Ltr>{formatAngle(direction!.elevation)}</Ltr>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-2 text-ink">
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
