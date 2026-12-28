"use client";

import { useTranslations } from "next-intl";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "@/i18n/navigation";
import { formatAltitude } from "@/lib/format";
import { groupByPosition, isForCommunications } from "@/lib/satellites";
import { useSavedPlace } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { SceneErrorBoundary, useWebGl } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { styles } from "../ui";
import { CHAPTER_START, chapterAt, CHAPTERS, TIMES, type Chapter } from "./chapters";
import type { Labels } from "./film";

const Scene = lazy(() => import("./film-scene"));
const ORBIT_ALTITUDE_KM = 35786;
/** How long the film waits for the list of satellites before it starts without them. */
const PATIENCE = 2500;

const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
const useSavesData = () => useSyncExternalStore(() => () => {}, savesData, () => true);

const chapterEnd: Record<Chapter, number> = { home: TIMES.zoomOut, orbit: TIMES.dive, signal: TIMES.end };

/**
 * The top of the home page: a film from a rooftop to the satellites and into the signal. Visitors who
 * prefer less motion, save data or have no WebGL get a still picture of each part instead.
 */
export function FilmHero({ title }: { title: string }) {
  const t = useTranslations("film");
  const webGl = useWebGl();
  const reducedMotion = useReducedMotion();
  const saves = useSavesData();
  const [wantsFilm, setWantsFilm] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const canPlay = webGl === true && !hasFailed;
  const isLive = canPlay && (wantsFilm || (!reducedMotion && !saves));

  const place = useSavedPlace();
  const list = useSatellites();
  const [isPatient, setIsPatient] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setIsPatient(false), PATIENCE);
    return () => clearTimeout(timer);
  }, []);
  const hasList = list.state !== "loading" || !isPatient;

  const [chapter, setChapter] = useState<Chapter>("home");
  const [isPlaying, setIsPlaying] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const clockRef = useRef(0);
  const cut = useRef<HTMLDivElement>(null);
  const bars = useRef<Partial<Record<Chapter, HTMLElement | null>>>({});
  const altitude = useRef<HTMLParagraphElement>(null);
  const vertical = useRef<HTMLParagraphElement>(null);
  const horizontal = useRef<HTMLParagraphElement>(null);

  // Runs for every picture of the film, so it writes to the page directly instead of rendering again.
  const tick = useCallback((time: number, labels: Labels) => {
    setChapter(chapterAt(time));
    for (const [element, point] of [[vertical.current, labels.vertical], [horizontal.current, labels.horizontal]] as const) {
      if (!element) continue;
      element.style.opacity = point ? "1" : "0";
      if (point) element.style.transform = `translate(${point.x}px, ${point.y}px) translate(-50%, -100%)`;
    }
    if (altitude.current) {
      const isClimbing = time > TIMES.zoomOut && labels.altitudeKm < ORBIT_ALTITUDE_KM;
      altitude.current.style.opacity = isClimbing ? "1" : "0";
      if (isClimbing) altitude.current.lastElementChild!.textContent = formatAltitude(labels.altitudeKm);
    }
    for (const name of CHAPTERS) {
      const share = (time - CHAPTER_START[name]) / (chapterEnd[name] - CHAPTER_START[name]);
      bars.current[name]?.style.setProperty("transform", `scaleX(${Math.min(1, Math.max(0, share))})`);
    }
  }, []);

  function open(next: Chapter) {
    if (!isLive) return setChapter(next);
    clockRef.current = CHAPTER_START[next];
    setIsPlaying(true);
    cut.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: "ease-out" });
  }

  function watch() {
    clockRef.current = 0;
    setWantsFilm(true);
    setIsPlaying(true);
  }

  const captions: [Chapter, string, string][] = [
    ["home", title, t("homeText")],
    ["orbit", t("orbitTitle"), t("orbitText")],
    ["signal", t("signalTitle"), t("signalText")],
  ];
  const still = isLive ? "home" : chapter;
  const label = "pointer-events-none absolute top-0 left-0 rounded-sm bg-night/80 px-2 text-sm font-bold opacity-0";

  return (
    <section
      aria-label={t("label")}
      className="relative ms-[calc(50%-50vw)] -mt-8 h-[calc(100svh-9.5rem)] max-h-[58rem] min-h-[32rem] w-screen overflow-hidden sm:-mt-12 md:h-[calc(100svh-8rem)] print:hidden"
    >
      <picture key={still}>
        <source media="(max-aspect-ratio: 17/20)" srcSet={`/film/${still}-tall.webp`} />
        <img src={`/film/${still}-wide.webp`} alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover" />
      </picture>

      {isLive && hasList && (
        <div className={`absolute inset-0 transition-opacity duration-700 ${isReady ? "" : "opacity-0"}`} aria-hidden>
          <SceneErrorBoundary fallback={null} onFail={() => setHasFailed(true)}>
            <Suspense fallback={null}>
              <Scene
                home={place}
                positions={
                  list.state === "ready"
                    ? groupByPosition(
                        list.satellites.filter((s) => s.status !== "retired" && isForCommunications(s)),
                      ).map((group) => group.position)
                    : []
                }
                clockRef={clockRef}
                isPlaying={isPlaying}
                onReady={() => setIsReady(true)}
                onTick={tick}
              />
            </Suspense>
          </SceneErrorBoundary>
          <div ref={cut} className="absolute inset-0 bg-night opacity-0" />
          <p ref={vertical} className={`${label} text-signal`}>
            {t("vertical")}
          </p>
          <p ref={horizontal} className={`${label} text-[#7cc7e4]`}>
            {t("horizontal")}
          </p>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-night via-night/70 via-40% to-transparent md:h-3/5" />

      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-4 pb-4 sm:px-6 sm:pb-6">
        <p ref={altitude} aria-hidden className="mb-2 text-sm text-ink opacity-0 transition-opacity duration-300">
          <span>{t("altitude")}</span>{" "}
          <bdi dir="ltr" className="ms-1 font-bold text-signal tabular-nums" />
        </p>
        <div className="grid items-end">
          {captions.map(([name, heading, text]) => {
            const Heading = name === "home" ? "h1" : "p";
            return (
              <div
                key={name}
                className={`col-start-1 row-start-1 transition motion-reduce:transition-none ${
                  name === chapter ? "delay-200 duration-700" : "pointer-events-none translate-y-3 opacity-0 duration-200"
                }`}
              >
                <Heading className="text-3xl leading-snug font-bold text-balance sm:text-5xl sm:leading-snug">{heading}</Heading>
                <p className="mt-2 max-w-prose sm:text-lg">{text}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div className="flex flex-wrap gap-3">
            <a href="#globe" className={styles.primary}>
              {t("chooseCity")}
            </a>
            <Link href="/lab/polarization" className={styles.secondary}>
              {t("toLab")}
            </Link>
          </div>
          <div role="group" aria-label={t("chaptersLabel")} className="flex grow items-center gap-3 sm:max-w-md">
            {CHAPTERS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => open(name)}
                aria-current={name === chapter ? "step" : undefined}
                className="min-h-12 grow basis-0 cursor-pointer text-start text-sm text-muted hover:text-ink aria-[current]:font-bold aria-[current]:text-ink"
              >
                <span className="mb-2 block h-0.5 overflow-hidden bg-ink/30">
                  <span
                    ref={(bar) => void (bars.current[name] = bar)}
                    className={`block h-full origin-left bg-signal rtl:origin-right ${isLive ? "" : name === chapter ? "" : "scale-x-0"}`}
                    style={isLive ? { transform: "scaleX(0)" } : undefined}
                  />
                </span>
                {t(`chapters.${name}`)}
              </button>
            ))}
            {canPlay && (
              <button
                type="button"
                onClick={isLive ? () => setIsPlaying(!isPlaying) : watch}
                aria-label={isLive ? (isPlaying ? t("pause") : t("resume")) : t("watch")}
                className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-sm border border-muted bg-night/60 hover:border-ink hover:bg-panel"
              >
                <svg viewBox="0 0 16 16" aria-hidden className="size-4 fill-ink">
                  <path d={isLive && isPlaying ? "M3 2h3.5v12H3zM9.5 2H13v12H9.5z" : "M4 2l10 6-10 6z"} />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
