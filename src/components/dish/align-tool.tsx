"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { declination } from "@/lib/declination";
import { formatAngle, formatPosition, isolate, localName, windOf } from "@/lib/format";
import { compassAzimuth, lnbRotation, look, LOW_ELEVATION, plateAngle } from "@/lib/look";
import { wrapLongitude, type SatelliteSummary } from "@/lib/satellites";
import { useObserver, useSavedDishOffset, useSavedPlace } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { CityPicker, usePlaceName } from "../city-picker";
import { SatellitePicker } from "../satellite-picker";
import { Suggestions } from "../suggestions";
import { Choice, Ltr, Notice, styles } from "../ui";
import { diagrams } from "./dish-diagrams";
import { DishTrainer } from "./dish-trainer";

export function AlignTool() {
  const t = useTranslations("align");
  const tLook = useTranslations("look");
  const tSuggestions = useTranslations("suggestions");
  const locale = useLocale();
  const params = useSearchParams();
  const list = useSatellites();
  const place = useSavedPlace();
  const placeName = usePlaceName();
  const [slug, setSlug] = useState(params.get("sat"));
  const [typed, setTyped] = useState(() => {
    const position = params.get("pos");
    const degrees = position ? Number(position) : NaN;
    return Number.isFinite(degrees)
      ? { degrees: String(Math.abs(degrees)), side: degrees < 0 ? ("W" as const) : ("E" as const) }
      : { degrees: "", side: "E" as const };
  });
  const [isTyping, setIsTyping] = useState(typed.degrees !== "");
  const [today] = useState(() => new Date());

  const satellite = (list.state === "ready" && slug && list.satellites.find((s) => s.slug === slug)) || null;
  const typedDegrees = typed.degrees.trim() ? Number(typed.degrees.replace(",", ".")) : NaN;
  const typedPosition =
    typedDegrees >= 0 && typedDegrees <= 180 ? typedDegrees * (typed.side === "W" ? -1 : 1) : null;
  const position = satellite?.orbitalPosition ?? typedPosition;

  function remember(search: string) {
    window.history.replaceState(null, "", search || window.location.pathname);
  }
  function chooseSatellite(next: SatelliteSummary) {
    setSlug(next.slug);
    setTyped({ degrees: "", side: "E" });
    remember(`?sat=${encodeURIComponent(next.slug)}`);
  }
  function typePosition(next: typeof typed) {
    setSlug(null);
    setTyped(next);
    const degrees = Number(next.degrees);
    remember(next.degrees.trim() && Number.isFinite(degrees) ? `?pos=${next.side === "W" ? -degrees : degrees}` : "");
  }

  function switchField() {
    setIsTyping(!isTyping);
    if (isTyping) typePosition({ degrees: "", side: "E" });
    else if (satellite) {
      const degrees = wrapLongitude(satellite.orbitalPosition);
      typePosition({ degrees: String(Math.abs(degrees)), side: degrees < 0 ? "W" : "E" });
    }
  }

  return (
    <>
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2 print:hidden">
        <CityPicker />
        <div>
          {isTyping ? (
            <div className="flex gap-3">
              <label className="block min-w-0 grow">
                <span className={styles.label}>{t("position")}</span>
                <input
                  inputMode="decimal"
                  dir="ltr"
                  value={typed.degrees}
                  onChange={(event) => typePosition({ ...typed, degrees: event.target.value })}
                  className={styles.field}
                  aria-invalid={typed.degrees.trim() !== "" && typedPosition === null}
                />
              </label>
              <Choice
                legend={t("side")}
                name="side"
                className="shrink-0"
                value={typed.side}
                options={[
                  { value: "E", label: t("east") },
                  { value: "W", label: t("west") },
                ]}
                onChange={(side) => typePosition({ ...typed, side })}
              />
            </div>
          ) : (
            <SatellitePicker chosen={satellite} onChoose={chooseSatellite} />
          )}
          <button type="button" onClick={switchField} className={`mt-2 cursor-pointer py-2 text-sm ${styles.link}`}>
            {isTyping ? t("chooseFromList") : t("typePosition")}
          </button>
        </div>
      </div>

      <div className="mt-8">
        {!place || position === null ? (
          <>
            <Notice>{!place ? t("needPlace") : t("needSatellite")}</Notice>
            {place && (
              <div className="mt-10">
                <Suggestions
                  place={place}
                  actions={({ positions, satellites: [nearest] }) => (
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={() => {
                        if (nearest) return chooseSatellite(nearest);
                        const degrees = wrapLongitude(positions[0]!);
                        setIsTyping(true);
                        typePosition({ degrees: String(Math.abs(degrees)), side: degrees < 0 ? "W" : "E" });
                      }}
                    >
                      {tSuggestions("choose")}
                    </button>
                  )}
                />
              </div>
            )}
          </>
        ) : (
          <Result
            // A new target starts from the beginning.
            key={`${place.lat} ${place.lon} ${position}`}
            place={{ ...place, label: placeName(place) }}
            position={position}
            title={satellite ? localName(satellite, locale) : null}
            skewOffset={satellite?.polSkewOffsetDeg ?? null}
            date={today}
            t={t}
            tLook={tLook}
          />
        )}
      </div>
    </>
  );
}

function Result({
  place,
  position,
  title,
  skewOffset,
  date,
  t,
  tLook,
}: {
  place: { lat: number; lon: number; label: string };
  position: number;
  title: string | null;
  skewOffset: number | null;
  date: Date;
  t: ReturnType<typeof useTranslations<"align">>;
  tLook: ReturnType<typeof useTranslations<"look">>;
}) {
  const dishOffset = useSavedDishOffset();
  const setDishOffset = useObserver((state) => state.setDishOffset);
  const [offsetText, setOffsetText] = useState(dishOffset === null ? "" : String(dishOffset));
  const direction = look(place.lat, place.lon, position);
  const target = {
    azimuth: direction.azimuth,
    elevation: direction.elevation,
    skew: lnbRotation(direction.skew, skewOffset ?? 0),
  };
  const magnetic = declination(place.lat, place.lon, date);
  const compass = compassAzimuth(target.azimuth, magnetic);
  const where = formatPosition(wrapLongitude(position));

  const heading = (
    <h2 id="result-title" className="text-2xl leading-snug font-bold">
      {t.rich("resultTitle", {
        satellite: () => (
          <>
            {title && <bdi>{title}</bdi>} <Ltr>{where}</Ltr>
          </>
        ),
        place: () => <bdi>{place.label}</bdi>,
      })}
    </h2>
  );

  if (target.elevation < 0) {
    return (
      <>
        {heading}
        <div className="mt-6">
          <Notice tone="alert">{t("belowHorizon", { elevation: isolate(formatAngle(target.elevation)) })}</Notice>
        </div>
      </>
    );
  }

  return (
    <>
      <section aria-labelledby="result-title">
        {heading}
        <div className="mt-6 grid gap-4 md:grid-cols-3 print:grid-cols-3">
          <Setting of="azimuth" target={target.azimuth}>
            <Reading
              label={t("numbers.compass")}
              value={formatAngle(compass)}
              note={t("compassNote", { declination: isolate(formatAngle(magnetic)) })}
            />
            <Reading
              label={t("numbers.azimuth")}
              value={formatAngle(target.azimuth)}
              note={`${t("trueNorth")} · ${tLook(`winds.${windOf(target.azimuth)}`)}`}
            />
          </Setting>
          <Setting of="elevation" target={target.elevation}>
            <Reading label={t("numbers.elevation")} value={formatAngle(target.elevation)} note={t("elevationNote")} />
          </Setting>
          <Setting of="skew" target={target.skew}>
            <Reading
              label={t("numbers.skew")}
              value={formatAngle(Math.abs(target.skew))}
              note={
                Math.abs(target.skew) < 0.05 ? t("skewNone") : target.skew > 0 ? t("clockwise") : t("counterclockwise")
              }
            />
          </Setting>
        </div>
      </section>

      {target.elevation < LOW_ELEVATION && (
        <div className="mt-6">
          <Notice tone="alert">{tLook("low")}</Notice>
        </div>
      )}

      <div className="mt-12 print:hidden">
        <DishTrainer target={target} />
      </div>

      <div className="mt-14 grid items-start gap-x-12 gap-y-10 print:mt-8 print:gap-y-6 lg:grid-cols-[1fr_24rem]">
        <section aria-labelledby="steps-title" className="break-inside-avoid">
          <h2 id="steps-title" className="text-2xl font-bold">{t("stepsTitle")}</h2>
          <ol className="mt-4 max-w-prose list-decimal space-y-4 ps-6 marker:font-bold marker:text-signal">
            <li>{t("steps.mount")}</li>
            <li>{t("steps.azimuth", { compass: isolate(formatAngle(compass)), azimuth: isolate(formatAngle(target.azimuth)) })}</li>
            <li>
              {dishOffset === null
                ? t("steps.elevation", { elevation: isolate(formatAngle(target.elevation)) })
                : t("steps.elevationPlate", {
                    elevation: isolate(formatAngle(target.elevation)),
                    plate: isolate(formatAngle(plateAngle(target.elevation, dishOffset))),
                  })}
            </li>
            <li>
              {t("steps.skew", {
                skew: isolate(formatAngle(Math.abs(target.skew))),
                direction: target.skew >= 0 ? t("clockwise") : t("counterclockwise"),
              })}
            </li>
            <li>{t("steps.fine")}</li>
          </ol>
          <button type="button" onClick={() => window.print()} className={`mt-6 ${styles.secondary} print:hidden`}>
            {t("print")}
          </button>
        </section>
        <section aria-labelledby="accuracy-title" className="bg-panel p-5 sm:p-6 print:p-0">
          <h2 id="accuracy-title" className="mb-4 text-lg font-bold">
            {t("accuracy")}
          </h2>
          <div>
            <label className="block print:hidden">
              <span className={styles.label}>{t("dishOffset")}</span>
              <input
                inputMode="decimal"
                dir="ltr"
                value={offsetText}
                onChange={(event) => {
                  setOffsetText(event.target.value);
                  const degrees = Number(event.target.value.replace(",", "."));
                  const isValid = event.target.value.trim() !== "" && degrees >= 0 && degrees <= 60;
                  setDishOffset(isValid ? degrees : null);
                }}
                className={styles.field}
              />
            </label>
            <p className="mt-2 text-sm text-muted">
              {dishOffset === null
                ? t("dishOffsetHint")
                : t("plateAngle", { angle: isolate(formatAngle(plateAngle(target.elevation, dishOffset))) })}
            </p>
          </div>
          <ul className="mt-6 list-disc space-y-2 border-t border-line pt-5 ps-5 text-sm text-muted">
            <li>{t("circularNote")}</li>
            <li>{skewOffset === null ? t("skewOffsetUnknown") : t("skewOffsetKnown", { angle: isolate(formatAngle(skewOffset, 2)) })}</li>
          </ul>
        </section>
      </div>
    </>
  );
}

/** One thing to set on the dish: its drawing with its numbers. */
function Setting({ of, target, children }: { of: keyof typeof diagrams; target: number; children: ReactNode }) {
  const Diagram = diagrams[of];
  return (
    <div className="flex items-center gap-5 bg-panel p-5 md:flex-col md:items-stretch print:p-0">
      <div className="w-32 shrink-0 md:mx-auto md:w-44">
        <Diagram angle={target} target={target} />
      </div>
      <dl className="grid min-w-0 grow gap-x-4 gap-y-4 lg:auto-cols-fr lg:grid-flow-col print:auto-cols-fr print:grid-flow-col">{children}</dl>
    </div>
  );
}

function Reading({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd>
        <Ltr className="text-3xl font-bold text-signal">{value}</Ltr>
        <span className="mt-1 block text-sm text-muted">{note}</span>
      </dd>
    </div>
  );
}
