"use client";

import { useLocale, useTranslations } from "next-intl";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type RefObject } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { formatAltitude, formatPosition, localName } from "@/lib/format";
import { look } from "@/lib/look";
import { groupByPosition, isForCommunications, satelliteKeys, wrapLongitude } from "@/lib/satellites";
import { searchItems } from "@/lib/search";
import { landmarkFor } from "@/models/landmarks";
import { modelFor } from "@/models/catalog";
import { useObserver, useSavedPlace } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { CityPicker, placeAt, usePlaceName } from "../city-picker";
import { FlatBelt } from "../globe/flat-belt";
import { SceneErrorBoundary, useWebGl } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { styles } from "../ui";
import { CHAPTER_START, chapterAt, CHAPTERS, TIMES, type Chapter } from "./chapters";
import { ExplorePanel, type Filter, type Group } from "./explore-panel";
import type { Labels, Picked } from "./film";
import type { Command, SceneHandle } from "./film-scene";
import type { Berth } from "./space";
import { useDetails } from "./use-details";

const Scene = lazy(() => import("./film-scene"));
const ORBIT_ALTITUDE_KM = 35786;
/** How long the film waits for the list of satellites before it starts without them. */
const PATIENCE = 2500;

/** Milliseconds: the way down to the roof, of which the last part is already dark. */
const LANDING = 3300;
const DARKENING = 700;

const never = () => () => {};
const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
const useSavesData = () => useSyncExternalStore(never, savesData, () => true);

/** The satellite in the address the page was opened with. The server does not see it, so the page is the same for everyone. */
const linkedSlug = () => new URLSearchParams(window.location.search).get("sat");
const useLinkedSlug = () => useSyncExternalStore(never, linkedSlug, () => null);

const chapterEnd: Record<Chapter, number> = { home: TIMES.zoomOut, orbit: TIMES.dive, signal: TIMES.end };
const START: Command = { view: "film", chapter: "home" };
const EXPLORE: Command = { view: "explore" };
const CENTRED = { x: 0, y: 0 };

/** The positions to show. The chosen one always stays, and with `isAlone` only that one. */
function berthsOf(shown: readonly Group[], all: readonly Group[], chosen: number | null, isAlone: boolean): Berth[] {
  const here = all.filter((group) => group.position === chosen);
  const others = isAlone && chosen !== null ? [] : shown.filter((group) => group.position !== chosen);
  return [...others, ...here].map(({ position, satellites, isUp }) => ({ position, count: satellites.length, isUp }));
}

/** Puts a label at a point of the scene, or hides it. */
function follow(label: RefObject<HTMLElement | null>, point: { x: number; y: number } | null, below = false) {
  if (!label.current) return;
  label.current.style.opacity = point ? "1" : "0";
  if (point) {
    label.current.style.transform = `translate(${point.x}px, ${point.y + (below ? 10 : 0)}px) translate(-50%, ${below ? "0" : "-100%"})`;
  }
}

/** The height in pixels that the choice of the city takes at the top. */
const CITY_BAR = 64;

/** Where the free part of the scene has its middle, while the panel lies over the rest. */
function middleBeside(panel: DOMRect, whole: DOMRect) {
  if (panel.width > whole.width * 0.8) return { x: 0, y: 1 - (CITY_BAR + panel.top - whole.top) / whole.height };
  const isAtRight = panel.left + panel.right > whole.left + whole.right;
  const covered = isAtRight ? whole.right - panel.left : panel.right - whole.left;
  return { x: ((isAtRight ? -1 : 1) * covered) / whole.width, y: 0.04 };
}

/**
 * The top of the home page, where one scene shows everything: a film from a rooftop to the satellites and
 * into the signal, and the globe on which visitors choose their city and a satellite. Those who prefer
 * less motion, save data or have no WebGL get still pictures instead of the film.
 */
export function FilmHero({ title }: { title: string }) {
  const t = useTranslations("film");
  const tGlobe = useTranslations("globe");
  const locale = useLocale();
  const webGl = useWebGl();
  const reducedMotion = useReducedMotion();
  const saves = useSavesData();
  const [wantsFilm, setWantsFilm] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const linked = useLinkedSlug();
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const slug = picked === undefined ? linked : picked;
  const [asked, setAsked] = useState<Command | null>(null);
  const command = asked ?? (linked ? EXPLORE : START);
  const isExploring = command.view === "explore";

  const canPlay = webGl === true && !hasFailed;
  const isInstant = reducedMotion && !wantsFilm;
  const place = useSavedPlace();
  // The still pictures show no city in particular, so a chosen one is drawn also for those who prefer no motion.
  const isLive = canPlay && (wantsFilm || isExploring || (!saves && (!reducedMotion || place !== null)));

  const isMoving = isLive && !isInstant;
  const placeName = usePlaceName();
  const setPlace = useObserver((state) => state.setPlace);
  const list = useSatellites();
  const [filter, setFilter] = useState<Filter>({ query: "", onlyUp: true, everyPurpose: false, alone: false });
  const { query, onlyUp, everyPurpose, alone } = filter;
  const groups = useMemo<Group[]>(
    () =>
      groupByPosition(
        (list.state === "ready" ? list.satellites : []).filter(
          (s) => s.slug === slug || (s.status !== "retired" && (everyPurpose || isForCommunications(s))),
        ),
      ).map((group) => ({
        ...group,
        isUp: !place || look(place.lat, place.lon, group.position).elevation > 0,
      })),
    [list, place, slug, everyPurpose],
  );
  const shown = useMemo(() => {
    const items = groups.flatMap((group) => group.satellites.map((satellite) => ({ satellite, keys: satelliteKeys(satellite) })));
    const found = query.trim() ? new Set(searchItems(items, (item) => item.keys, query, items.length).map((item) => item.satellite)) : null;
    // A search looks everywhere, also below the horizon.
    return groups
      .filter((group) => found !== null || !place || !onlyUp || group.isUp)
      .map((group) => ({ ...group, satellites: group.satellites.filter((satellite) => !found || found.has(satellite)) }))
      .filter((group) => group.satellites.length > 0);
  }, [groups, place, query, onlyUp]);
  const selected = useMemo(
    () => groups.flatMap((group) => group.satellites).find((s) => s.slug === slug) ?? null,
    [groups, slug],
  );
  const details = useDetails(selected?.slug ?? null);
  // The maker is part of the details, and the name alone often says enough.
  const manufacturer = typeof details === "object" ? details.manufacturer : null;
  const model = useMemo(
    () => selected && modelFor({ nameEn: selected.nameEn, purpose: selected.purpose, manufacturer }),
    [selected, manufacturer],
  );
  /** A position the visitor looks at although no satellite is listed there. */
  const [emptyPosition, setEmptyPosition] = useState<number | null>(null);
  const position = selected?.orbitalPosition ?? emptyPosition;
  // The film shows them all; the globe only those that the visitor wants to see.
  const berths = useMemo(
    () => berthsOf(isExploring ? shown : groups, groups, position, isExploring && alone),
    [groups, shown, position, alone, isExploring],
  );
  const [isPatient, setIsPatient] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setIsPatient(false), PATIENCE);
    return () => clearTimeout(timer);
  }, []);
  const hasList = list.state !== "loading" || !isPatient;

  const [playedChapter, setPlayedChapter] = useState<Chapter>("home");
  const [isPlaying, setIsPlaying] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const chapter = isLive ? playedChapter : command.view === "film" ? command.chapter : "orbit";

  const scene = useRef<SceneHandle>(null);
  const bars = useRef<Partial<Record<Chapter, HTMLElement | null>>>({});
  const altitude = useRef<HTMLParagraphElement>(null);
  const vertical = useRef<HTMLParagraphElement>(null);
  const horizontal = useRef<HTMLParagraphElement>(null);
  const home = useRef<HTMLParagraphElement>(null);
  const satellite = useRef<HTMLParagraphElement>(null);
  const landmark = useRef<HTMLParagraphElement>(null);
  const building = place && landmarkFor(place);

  const section = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(CENTRED);
  useEffect(() => {
    if (!isExploring) return;
    const observer = new ResizeObserver(() => {
      const next = middleBeside(panel.current!.getBoundingClientRect(), section.current!.getBoundingClientRect());
      setOffset((now) => (Math.abs(now.x - next.x) + Math.abs(now.y - next.y) < 0.01 ? now : next));
    });
    observer.observe(section.current!);
    observer.observe(panel.current!);
    return () => observer.disconnect();
  }, [isExploring]);

  // Runs for every picture of the film, so it writes to the page directly instead of rendering again.
  const tick = useCallback(
    (time: number, labels: Labels) => {
      if (!isExploring) setPlayedChapter(chapterAt(time));
      follow(vertical, isExploring ? null : labels.vertical);
      follow(horizontal, isExploring ? null : labels.horizontal);
      follow(home, isExploring ? labels.home : null, true);
      // Under the choice of the city there is no room for the name, which the panel has too.
      follow(landmark, isExploring ? null : labels.landmark);
      follow(satellite, isExploring && labels.satellite && labels.satellite.y > CITY_BAR + 40 ? labels.satellite : null);
      if (altitude.current) {
        const isClimbing = !isExploring && time > TIMES.zoomOut && labels.altitudeKm < ORBIT_ALTITUDE_KM;
        altitude.current.style.opacity = isClimbing ? "1" : "0";
        if (isClimbing) altitude.current.lastElementChild!.textContent = formatAltitude(labels.altitudeKm);
      }
      for (const name of CHAPTERS) {
        const passed = (time - CHAPTER_START[name]) / (chapterEnd[name] - CHAPTER_START[name]);
        // Without motion there is nothing to wait for, and the bar marks the part that is shown.
        const share = isInstant ? Number(name === chapterAt(time)) : passed;
        bars.current[name]?.style.setProperty("transform", `scaleX(${isExploring ? 0 : Math.min(1, Math.max(0, share))})`);
      }
    },
    [isExploring, isInstant],
  );

  function open(next: Chapter) {
    // A new object each time, so that the same part can be played again.
    setAsked({ view: "film", chapter: next });
    setPlayedChapter(next);
    setIsPlaying(true);
  }

  const explore = useCallback(() => setAsked(EXPLORE), []);

  const select = useCallback((next: string | null) => {
    setPicked(next);
    setEmptyPosition(null);
    setAsked(EXPLORE);
    window.history.replaceState(null, "", next ? `?sat=${encodeURIComponent(next)}` : window.location.pathname);
  }, []);

  function showPosition(next: number) {
    const satellite = groups.find((group) => group.position === next)?.satellites[0];
    select(satellite?.slug ?? null);
    if (!satellite) setEmptyPosition(next);
  }

  const pick = (what: Picked) => {
    if (!what) return;
    if ("position" in what) {
      const here = groups.find((group) => group.position === what.position)?.satellites ?? [];
      // A second tap on the same position goes on to its next satellite.
      const next = here[(here.findIndex((s) => s.slug === slug) + 1) % here.length];
      if (next) select(next.slug);
    } else if (isExploring) void placeAt(what.lat, what.lon, 120).then(setPlace);
  };

  function watch() {
    setWantsFilm(true);
    open("home");
  }

  const router = useRouter();
  const [isLeaving, setIsLeaving] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** Lands on the roof and closes the eyes, which open on the page of the sky. Without motion the link just opens. */
  function goToSky(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (!isMoving || !isReady || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (isLeaving) return;
    setIsLeaving(true);
    router.prefetch(href);
    const isOnRoof = !isExploring && chapter === "home";
    if (!isOnRoof) open("home");
    const landing = isOnRoof ? 0 : LANDING - DARKENING;
    timers.current = [
      setTimeout(() => setIsDark(true), landing),
      setTimeout(() => router.push(href), landing + DARKENING),
    ];
  }

  const captions: [Chapter, string, string][] = [
    ["home", title, t("homeText")],
    ["orbit", t("orbitTitle"), t("orbitText")],
    ["signal", t("signalTitle"), t("signalText")],
  ];
  const still = isExploring ? "orbit" : isLive ? "home" : chapter;
  const label = "pointer-events-none absolute top-0 left-0 rounded-sm bg-night/80 px-2 text-sm font-bold whitespace-nowrap opacity-0";
  const tab =
    "min-h-12 grow basis-0 cursor-pointer text-start text-sm text-muted hover:text-ink aria-[current]:font-bold aria-[current]:text-ink";
  const square =
    "pointer-events-auto grid size-12 shrink-0 cursor-pointer place-items-center rounded-sm border border-muted bg-night/70 hover:border-ink hover:bg-panel";

  return (
    <section
      ref={section}
      aria-label={t("label")}
      className="relative ms-[calc(50%-50vw)] -mt-8 h-[calc(100svh-7rem)] max-h-[60rem] min-h-[36rem] w-screen overflow-hidden sm:-mt-12 print:hidden"
    >
      {isExploring && !canPlay && webGl !== null ? (
        <div className="absolute inset-x-0 top-0 grid h-[42%] place-items-center p-4 md:inset-y-0 md:start-[max(24rem,calc(50%-12rem))] md:end-0 md:h-auto [&_svg]:h-full [&_svg]:max-h-[34rem]">
          <FlatBelt groups={shown} place={place} selected={position} />
        </div>
      ) : (
        <picture key={still}>
          <source media="(max-aspect-ratio: 17/20)" srcSet={`/film/${still}-tall.webp`} />
          <img
            src={`/film/${still}-wide.webp`}
            alt=""
            fetchPriority="high"
            className={`absolute inset-0 size-full object-cover ${isExploring && isReady ? "opacity-0" : ""}`}
          />
        </picture>
      )}

      {isLive && hasList && (
        <div className={`absolute inset-0 transition-opacity duration-700 [&_canvas]:touch-pan-y ${isReady ? "" : "opacity-0"}`} aria-hidden>
          <SceneErrorBoundary fallback={null} onFail={() => setHasFailed(true)}>
            <Suspense fallback={null}>
              <Scene
                ref={scene}
                place={place}
                berths={berths}
                selected={position}
                craft={model?.id ?? null}
                command={command}
                offset={offset}
                isPlaying={isPlaying}
                isInstant={isInstant}
                onReady={() => setIsReady(true)}
                onTick={tick}
                onPick={pick}
                onGrab={explore}
              />
            </Suspense>
          </SceneErrorBoundary>
          <p ref={vertical} className={`${label} text-signal`}>
            {t("vertical")}
          </p>
          <p ref={horizontal} className={`${label} text-[#7cc7e4]`}>
            {t("horizontal")}
          </p>
          <p ref={home} className={label}>
            <bdi>{place && placeName(place)}</bdi>
          </p>
          <p ref={landmark} className={label}>
            {building && localName(building, locale)}
          </p>
          <p ref={satellite} className={label}>
            <bdi>{selected ? localName(selected, locale) : position !== null && formatPosition(wrapLongitude(position))}</bdi>
          </p>
        </div>
      )}

      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-night via-night/70 via-40% to-transparent transition-opacity duration-700 md:h-3/5 ${isExploring ? "opacity-0" : ""}`}
      />

      <div className="pointer-events-none absolute inset-0 mx-auto flex max-w-6xl flex-col justify-end px-4 pb-3 sm:px-6 sm:pb-5">
        <div className={`transition motion-reduce:transition-none ${isExploring ? "absolute translate-y-6 opacity-0" : "delay-200 duration-700"}`} inert={isExploring}>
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
                    name === chapter ? "delay-200 duration-700" : "translate-y-3 opacity-0 duration-200"
                  }`}
                >
                  <Heading className="text-3xl leading-snug font-bold text-balance sm:text-5xl sm:leading-snug">{heading}</Heading>
                  <p className="mt-2 max-w-prose sm:text-lg">{text}</p>
                </div>
              );
            })}
          </div>
          <div className="pointer-events-auto mt-5 mb-4 flex w-fit flex-wrap gap-3">
            <button type="button" onClick={explore} className={styles.primary}>
              {t("chooseCity")}
            </button>
            {chapter === "signal" ? (
              <Link href="/lab/polarization" className={styles.secondary}>
                {t("toLab")}
              </Link>
            ) : (
              <Link href="/sky" prefetch={false} onClick={(event) => goToSky(event, "/sky")} className={styles.secondary}>
                {t("toSky")}
              </Link>
            )}
          </div>
        </div>

        {isExploring && (
          <div
            ref={panel}
            role="region"
            aria-label={tGlobe("panelLabel")}
            className="pointer-events-auto -mx-4 mb-2 h-[58%] overflow-x-hidden overflow-y-auto border-t border-line bg-night/92 transition duration-700 ease-out sm:-mx-6 md:absolute md:inset-y-0 md:start-0 md:mx-0 md:mb-0 md:-ms-[max(0px,calc(50vw-36rem))] md:h-auto md:w-[calc(25rem+max(0px,calc(50vw-36rem)))] md:border-e md:border-t-0 md:ps-[max(0px,calc(50vw-36rem))] motion-safe:starting:translate-y-10 motion-safe:starting:opacity-0 md:motion-safe:starting:translate-y-0"
          >
            <ExplorePanel
              groups={groups}
              shown={shown}
              selected={selected}
              details={details}
              model={isLive ? model : null}
              onSelect={select}
              onPosition={showPosition}
              onSky={goToSky}
              filter={filter}
              onFilter={(change) => setFilter({ ...filter, ...change })}
            />
          </div>
        )}

        <div className="flex items-end gap-3 md:justify-end">
          <div
            role="group"
            aria-label={t("chaptersLabel")}
            className="pointer-events-auto flex grow items-center gap-2 sm:gap-3 md:max-w-lg"
          >
            {CHAPTERS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => open(name)}
                aria-current={!isExploring && name === chapter ? "step" : undefined}
                className={tab}
              >
                <span className="mb-2 block h-0.5 overflow-hidden bg-ink/30">
                  <span
                    ref={(bar) => void (bars.current[name] = bar)}
                    className={`block h-full origin-left bg-signal rtl:origin-right ${!isLive && name !== chapter ? "scale-x-0" : ""}`}
                    style={isLive ? { transform: "scaleX(0)" } : undefined}
                  />
                </span>
                {t(`chapters.${name}`)}
              </button>
            ))}
            <button type="button" onClick={explore} aria-current={isExploring ? "step" : undefined} className={tab}>
              <span className={`mb-2 block h-0.5 transition-colors duration-500 ${isExploring ? "bg-signal" : "bg-ink/30"}`} />
              {t("chapters.satellites")}
            </button>
          </div>
          {canPlay && !(isExploring && isInstant) && (
            <button
              type="button"
              onClick={isMoving ? () => setIsPlaying(!isPlaying) : watch}
              aria-label={isMoving ? (isPlaying ? t("pause") : t("resume")) : t("watch")}
              className={square}
            >
              <svg viewBox="0 0 16 16" aria-hidden className="size-4 fill-ink">
                <path d={isMoving && isPlaying ? "M3 2h3.5v12H3zM9.5 2H13v12H9.5z" : "M4 2l10 6-10 6z"} />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-4 mx-auto flex max-w-6xl px-4 sm:px-6 md:justify-end">
        <div className={`pointer-events-auto w-full md:w-80 ${isExploring && isLive ? "pe-14 md:pe-0" : ""}`}>
          <CityPicker compact />
        </div>
      </div>

      {isExploring && isLive && (
        <div className="absolute end-4 top-4 z-10 grid gap-2 sm:end-6 md:top-20 lg:end-[max(1.5rem,calc(50vw-34.5rem))]">
          {([["zoomIn", 0.7, "M7 2h2v5h5v2H9v5H7V9H2V7h5z"], ["zoomOut", 1.4, "M2 7h12v2H2z"]] as const).map(([name, factor, path]) => (
            <button key={name} type="button" onClick={() => scene.current?.zoom(factor)} aria-label={t(name)} className={square}>
              <svg viewBox="0 0 16 16" aria-hidden className="size-4 fill-ink">
                <path d={path} />
              </svg>
            </button>
          ))}
        </div>
      )}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 z-20 bg-night transition-opacity ease-in ${isDark ? "" : "opacity-0"}`}
        style={{ transitionDuration: `${DARKENING}ms` }}
      />
    </section>
  );
}
