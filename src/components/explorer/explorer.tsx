"use client";

import { useLocale, useTranslations } from "next-intl";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Vector3 } from "three";
import { Link, usePathname } from "@/i18n/navigation";
import { formatAltitude, formatPosition, isolate, localName } from "@/lib/format";
import { KINDS, LAYER_KM, LAYERS, type Layer } from "@/lib/kinds";
import { look } from "@/lib/look";
import { groupByPosition, wrapLongitude } from "@/lib/satellites";
import { modelFor } from "@/models/catalog";
import { useObserver, useSavedPlace } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { useSpacecraft } from "@/state/spacecraft";
import { CityPicker, placeAt, usePlaceName } from "../city-picker";
import { TIMES } from "../film/chapters";
import type { Labels, Picked } from "../film/film";
import type { Command, SceneHandle } from "../film/film-scene";
import { faint, layerReach, onRing, ringsOf } from "../film/rings";
import type { Berth } from "../film/space";
import { FlatBelt } from "../globe/flat-belt";
import { LAYER_COLORS } from "../layer-colors";
import { SceneErrorBoundary, useWebGl } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { corner, Icon, Menu } from "./corner";
import { find, NO_FILTER, type Filter } from "./find";
import { Hint, type HintItem } from "./hint";

const Scene = lazy(() => import("../film/film-scene"));
const Finder = lazy(() => import("./finder"));

const kilometres = (km: number) => km.toLocaleString("en");
/** The heights of the layers that lie between two of them, or at one. */
const HEIGHTS = Object.fromEntries(
  LAYERS.map((layer) => {
    const [low, high] = LAYER_KM[layer] ?? [0, 0];
    return [layer, high === 0 ? null : `${low === high ? "" : `${kilometres(low)} – `}${kilometres(high)} km`];
  }),
);
const NAMED_LAYERS = ["lowest", "low", "medium", "geostationary", "high"] as const;
/** How long the film waits for the list of satellites before it starts without them. */
const PATIENCE = 2500;
/** The height in pixels of the bar at the top. */
const BAR = 64;
const HINTED = 3;
/** Milliseconds in which the mouse can get from a satellite to the words beside it. */
const REACHABLE = 350;

const INTRO: Command = { view: "film", chapter: "home" };
const SPACE: Command = { view: "explore" };
const ROOF: Command = { view: "film", chapter: "home", isHeld: true };
const SIGNAL: Command = { view: "film", chapter: "signal", isHeld: false };
const CENTRED = { x: 0, y: 0 };

const never = () => () => {};
const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
const useSavesData = () => useSyncExternalStore(never, savesData, () => true);
const useQuery = () => useSyncExternalStore(never, () => window.location.search, () => "");
const isNarrow = () => window.matchMedia("(max-width: 63.99rem)").matches;

/** Puts something at a point of the scene, or hides it. */
function follow(label: HTMLElement | null, point: { x: number; y: number } | null, below = false) {
  if (!label) return;
  label.style.opacity = point ? "1" : "0";
  label.style.visibility = point ? "visible" : "hidden";
  if (point) label.style.transform = `translate(${point.x}px, ${point.y + (below ? 10 : 0)}px) translate(-50%, ${below ? "0" : "-100%"})`;
}

/** Where the part of the scene that no panel covers has its middle, from -1 to 1. */
function middleOf(whole: DOMRect, panels: (HTMLElement | null)[]) {
  let [left, right, bottom] = [0, 0, 0];
  for (const panel of panels) {
    const box = panel?.getBoundingClientRect();
    if (!box || box.width === 0) continue;
    if (box.width > whole.width * 0.8) bottom = Math.max(bottom, whole.bottom - box.top);
    else if (box.left + box.right > whole.left + whole.right) right = whole.right - box.left;
    else left = box.right - whole.left;
  }
  return { x: (left - right) / whole.width, y: bottom > 0 ? (bottom - BAR) / whole.height : 0 };
}

type Hinted = { slugs: readonly string[]; at: Vector3; isPinned: boolean };

/**
 * The whole site in one picture: the Earth with every orbit around it, the city with its sky, and everything
 * known about a satellite beside it. The bar at the top says where the visitor is, and the rest stays in the
 * corners. Browsers without WebGL get the same lists beside a flat drawing.
 */
export function Explorer({ title, menu }: { title: string; menu: ReactNode }) {
  const t = useTranslations("explorer");
  const layerName = useTranslations("layer");
  const kindName = useTranslations("kind");
  const locale = useLocale();
  const webGl = useWebGl();
  const reducedMotion = useReducedMotion();
  const saves = useSavesData();
  const [hasFailed, setHasFailed] = useState(false);
  const canDraw = webGl === true && !hasFailed;

  const asked = new URLSearchParams(useQuery());
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const slug = chosen === undefined ? asked.get("sat") : chosen;
  const [changed, setChanged] = useState<Filter | null>(null);
  const askedKind = KINDS.find((kind) => kind === asked.get("kind")) ?? null;
  const askedLayer = LAYERS.find((layer) => layer === asked.get("layer")) ?? null;
  const filter = useMemo<Filter>(() => changed ?? { ...NO_FILTER, kind: askedKind, layer: askedLayer }, [changed, askedKind, askedLayer]);

  const [command, setCommand] = useState<Command | null>(null);
  const skipsIntro = reducedMotion || slug !== null || askedKind !== null || askedLayer !== null;
  const now = command ?? (skipsIntro ? SPACE : INTRO);
  const isInSpace = now.view === "explore";
  const isOnRoof = now === ROOF;
  const wants3d = !saves || command !== null;
  const isLive = canDraw && wants3d;

  const place = useSavedPlace();
  const placeName = usePlaceName();
  const setPlace = useObserver((state) => state.setPlace);
  const list = useSatellites();
  const others = useSpacecraft(!saves || command !== null);
  const satellites = useMemo(() => (list.state === "ready" ? list.satellites : []), [list]);
  const spacecraft = useMemo(() => (others.state === "ready" ? others.spacecraft : []), [others]);
  const found = useMemo(() => find(satellites, spacecraft, filter, place), [satellites, spacecraft, filter, place]);
  const satellite = satellites.find((s) => s.slug === slug) ?? null;
  const craft = spacecraft.find((s) => s.slug === slug) ?? null;
  /** A position the visitor looks at although no satellite is listed there. */
  const [emptyPosition, setEmptyPosition] = useState<number | null>(null);
  const position = satellite?.orbitalPosition ?? emptyPosition;

  const rings = useMemo(() => {
    const everyone = ringsOf(found.others);
    if (!craft) return everyone;
    return [...faint(everyone), ...ringsOf([craft])];
  }, [found.others, craft]);
  const [isPatient, setIsPatient] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setIsPatient(false), PATIENCE);
    return () => clearTimeout(timer);
  }, []);
  const hasList = list.state !== "loading" || !isPatient;

  const berths = useMemo<Berth[]>(() => {
    const shown = isInSpace ? found.groups : groupByPosition(satellites).map((group) => ({ ...group, isUp: true }));
    const all = shown.map((group) => ({ position: group.position, count: group.satellites.length, isUp: group.isUp }));
    // The chosen one stays, whatever the filter says.
    if (position !== null && !all.some((berth) => berth.position === position)) all.push({ position, count: 1, isUp: true });
    return all;
  }, [found.groups, satellites, position, isInSpace]);
  const spot = useMemo<{ position: number | null; at: [number, number, number] } | null>(() => {
    if (position !== null) return { position, at: [0, 0, 0] };
    const own = craft && ringsOf([craft])[0];
    return own ? { position: null, at: onRing(own, 0.1) } : null;
  }, [position, craft]);
  const isUp = place !== null && position !== null && look(place.lat, place.lon, position).elevation > 0;
  const model = useMemo(() => {
    const one = satellite ?? (craft && { nameEn: craft.name, purpose: null });
    return one && modelFor({ nameEn: one.nameEn, purpose: "purpose" in one ? one.purpose : null, manufacturer: null });
  }, [satellite, craft]);
  const reach = useMemo(() => (filter.layer && filter.layer !== "geostationary" ? layerReach(rings, filter.layer) : null), [rings, filter.layer]);

  const [isReady, setIsReady] = useState(false);
  const [isFinderOpen, setIsFinderOpen] = useState(false);
  const [tab, setTab] = useState<"filter" | "suggestions">("filter");
  const [hinted, setHinted] = useState<Hinted | null>(null);
  const [needsCity, setNeedsCity] = useState(false);

  const scene = useRef<SceneHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const finder = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLDivElement>(null);
  const altitude = useRef<HTMLParagraphElement>(null);
  const names = useRef<Partial<Record<keyof Labels["layers"] | "home" | "landmark" | "vertical" | "horizontal", HTMLElement | null>>>({});
  const hintBox = useRef<HTMLDivElement>(null);
  const isFileOpen = slug !== null && (satellite !== null || craft !== null);

  const [offset, setOffset] = useState(CENTRED);
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const next = isInSpace ? middleOf(root.current!.getBoundingClientRect(), [finder.current, file.current]) : CENTRED;
      setOffset((before) => (Math.abs(before.x - next.x) + Math.abs(before.y - next.y) < 0.01 ? before : next));
    });
    for (const element of [root.current, finder.current, file.current]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [isInSpace, isFinderOpen, isFileOpen]);

  // The address follows what is open, so that a link or the other language shows the same.
  const home = usePathname();
  const write = useCallback(
    (nextSlug: string | null, { kind, layer }: Filter) => {
      const query = new URLSearchParams(Object.entries({ sat: nextSlug, kind, layer }).filter((entry): entry is [string, string] => entry[1] !== null));
      window.history.replaceState(null, "", query.size > 0 ? `?${query}` : window.location.pathname);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new page starts anew
    [home],
  );

  // Runs for every picture, so it writes to the page directly instead of rendering again.
  const isIntro = now === INTRO;
  const tick = useCallback(
    (time: number, labels: Labels) => {
      for (const layer of NAMED_LAYERS) follow(names.current[layer] ?? null, isInSpace ? labels.layers[layer] : null, layer === "lowest");
      follow(names.current.home ?? null, isInSpace ? labels.home : null, true);
      follow(names.current.landmark ?? null, isInSpace ? null : labels.landmark);
      follow(names.current.vertical ?? null, isInSpace ? null : labels.vertical);
      follow(names.current.horizontal ?? null, isInSpace ? null : labels.horizontal);
      if (hintBox.current) {
        const { marked } = labels;
        // Beside the edge of the picture it would be cut off.
        const width = root.current!.clientWidth;
        const isLow = marked !== null && marked.y < hintBox.current.offsetHeight + BAR;
        follow(hintBox.current, marked && { x: Math.min(width - 128, Math.max(128, marked.x)), y: marked.y }, isLow);
      }
      if (altitude.current) {
        const isClimbing = !isInSpace && time > TIMES.zoomOut && time < TIMES.orbit;
        altitude.current.style.opacity = isClimbing ? "1" : "0";
        if (isClimbing) altitude.current.lastElementChild!.textContent = formatAltitude(labels.altitudeKm);
      }
      // The film ends where the visitor can look around.
      if (isIntro && time > TIMES.orbit) setCommand(SPACE);
    },
    [isInSpace, isIntro],
  );

  const hiding = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(hiding.current), []);
  const hint = useCallback((next: Hinted | null) => {
    clearTimeout(hiding.current);
    setHinted(next);
    scene.current?.mark(next?.at ?? null);
  }, []);
  const hideSoon = () => {
    clearTimeout(hiding.current);
    if (!hinted?.isPinned) hiding.current = setTimeout(() => hint(null), REACHABLE);
  };

  function select(next: string | null) {
      hint(null);
      setChosen(next);
      setEmptyPosition(null);
      setCommand(SPACE);
      if (next && isNarrow()) setIsFinderOpen(false);
      write(next, filter);
  }

  function changeFilter(change: Partial<Filter>) {
    const next = { ...filter, ...change };
    setChanged(next);
    setCommand(SPACE);
    hint(null);
    write(slug, next);
  }

  function showLayer(layer: Layer) {
    if (slug) select(null);
    changeFilter({ layer: filter.layer === layer ? null : layer });
  }

  function showPosition(next: number) {
    const here = satellites.find((s) => s.orbitalPosition === next && s.status !== "retired");
    select(here?.slug ?? null);
    if (!here) setEmptyPosition(next);
  }

  const slugsAt = (picked: Picked) => {
    if (!picked || !("at" in picked)) return null;
    if ("ring" in picked) return picked.ring.slugs;
    return found.groups.find((group) => group.position === picked.position)?.satellites.map((s) => s.slug) ?? (slug ? [slug] : []);
  };
  function pick(picked: Picked) {
    const slugs = slugsAt(picked);
    if (slugs && picked && "at" in picked) hint({ slugs, at: picked.at, isPinned: true });
    else if (hinted) hint(null);
    else if (picked && "lat" in picked && isInSpace && !isFileOpen) void placeAt(picked.lat, picked.lon, 120).then(setPlace);
  }
  function hover(picked: Picked) {
    if (hinted?.isPinned) return;
    const slugs = slugsAt(picked);
    if (slugs && picked && "at" in picked) hint({ slugs, at: picked.at, isPinned: false });
    else if (hinted) hideSoon();
  }

  const about = (one: string): HintItem[] => {
    const onBelt = satellites.find((s) => s.slug === one);
    if (onBelt) {
      return [{ slug: one, name: localName(onBelt, locale), about: [isolate(formatPosition(wrapLongitude(onBelt.orbitalPosition))), ...onBelt.kinds.map((kind) => kindName(kind))].join(" · ") }];
    }
    const other = spacecraft.find((s) => s.slug === one);
    if (!other) return [];
    const height = other.perigeeKm === null ? [] : [isolate(formatAltitude(other.perigeeKm))];
    const members = other.members === null ? [] : [t("members", { count: other.members.toLocaleString("en") })];
    return [{ slug: one, name: (locale === "fa" && other.nameFa) || other.name, about: [...members, ...height, ...other.kinds.map((kind) => kindName(kind))].join(" · ") }];
  };

  function goToRoof() {
    if (!place) {
      setNeedsCity(true);
      root.current?.querySelector<HTMLInputElement>("header input")?.focus();
      return;
    }
    hint(null);
    setIsFinderOpen(false);
    setCommand(ROOF);
  }

  const message = list.state === "loading" || others.state === "loading" ? t("loading") : list.state === "failed" || others.state === "failed" ? t("failed") : null;
  const active = [filter.kind && kindName(filter.kind), filter.layer && layerName(filter.layer)].filter(Boolean).join("، ");
  const label = "pointer-events-none absolute top-0 left-0 rounded-sm bg-night/80 px-2 text-sm font-bold whitespace-nowrap opacity-0";
  const still = isInSpace ? "orbit" : now.view === "film" && now.chapter === "signal" ? "signal" : "home";

  return (
    <div ref={root} className="fixed inset-0 overflow-hidden bg-night print:hidden">
      <h1 className="sr-only">{title}</h1>
      {!canDraw && webGl !== null ? (
        <div className="absolute inset-0 grid place-items-center p-6 pt-20 pb-24 [&_svg]:h-full [&_svg]:max-w-3xl">
          <FlatBelt groups={berths} place={place} selected={position} rings={rings} />
        </div>
      ) : (
        !isReady && (
          <picture>
            <source media="(max-aspect-ratio: 17/20)" srcSet={`/film/${still}-tall.webp`} />
            <img src={`/film/${still}-wide.webp`} alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover" />
          </picture>
        )
      )}

      {isLive && hasList && (
        <div className={`absolute inset-0 touch-none transition-opacity duration-700 [&_canvas]:touch-none ${isReady ? "" : "opacity-0"}`} aria-hidden>
          <SceneErrorBoundary fallback={null} onFail={() => setHasFailed(true)}>
            <Suspense fallback={null}>
              <Scene
                ref={scene}
                place={place}
                berths={berths}
                spot={spot}
                isUp={isUp}
                rings={rings}
                isBeltShown={filter.layer === null || filter.layer === "geostationary"}
                reach={reach}
                craft={model?.id ?? null}
                command={now}
                offset={offset}
                isPlaying
                isInstant={reducedMotion}
                onReady={() => setIsReady(true)}
                onTick={tick}
                onPick={pick}
                onHover={hover}
                onOpen={() => hinted?.slugs[0] && select(hinted.slugs[0])}
                onGrab={() => setCommand(SPACE)}
              />
            </Suspense>
          </SceneErrorBoundary>
          {NAMED_LAYERS.map((layer) => (
            <button
              key={layer}
              ref={(element) => void (names.current[layer] = element)}
              type="button"
              tabIndex={-1}
              onClick={() => showLayer(layer)}
              className={`${label} pointer-events-auto! cursor-pointer border-s-4 py-0.5 hover:bg-panel`}
              style={{ borderColor: LAYER_COLORS[layer] }}
            >
              {layerName(layer)}
              <span dir="ltr" className="block text-xs font-normal text-muted">{HEIGHTS[layer]}</span>
            </button>
          ))}
          <p ref={(element) => void (names.current.home = element)} className={label}>
            <bdi>{place && placeName(place)}</bdi>
          </p>
          <p ref={(element) => void (names.current.vertical = element)} className={`${label} text-signal`}>
            {t("vertical")}
          </p>
          <p ref={(element) => void (names.current.horizontal = element)} className={`${label} text-[#7cc7e4]`}>
            {t("horizontal")}
          </p>
        </div>
      )}
      {hinted && (
        <Hint
          ref={hintBox}
          items={hinted.slugs.slice(0, HINTED).flatMap(about)}
          rest={hinted.slugs.length - HINTED}
          onOpen={select}
          onEnter={() => clearTimeout(hiding.current)}
          onLeave={hideSoon}
        />
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 grid grid-cols-[1fr_minmax(0,22rem)_1fr] items-center gap-2 bg-linear-to-b from-night/85 to-transparent px-3 py-2 max-sm:grid-cols-[minmax(0,1fr)_auto] sm:px-4">
        <Link href="/" className="pointer-events-auto w-fit py-2 text-lg font-bold max-sm:hidden">
          {t("site")}
        </Link>
        <div className="pointer-events-auto">
          <CityPicker compact />
          {needsCity && !place && (
            <p role="status" className="mt-2 rounded-sm bg-night/90 px-3 py-2 text-sm text-signal">
              {t("needsCity")}
            </p>
          )}
        </div>
        <div className="flex justify-end">
          <Menu label={t("menu")}>{menu}</Menu>
        </div>
      </header>

      {!isFinderOpen && (
        <button
          type="button"
          aria-expanded={false}
          onClick={() => {
            setIsFinderOpen(true);
            if (!isInSpace) setCommand(SPACE);
          }}
          className={`absolute top-18 left-3 z-10 sm:left-4 ${corner.button} ${active ? "border-signal text-signal" : ""} ${isFileOpen ? "max-lg:hidden" : ""}`}
        >
          <Icon path="M4 6h16M7 12h10M10 18h4" />
          {active || t("open")}
        </button>
      )}
      {isFinderOpen && (
        <div
          ref={finder}
          role="region"
          aria-label={t("open")}
          className="absolute inset-x-0 bottom-0 z-20 h-[56%] overflow-y-auto overscroll-contain border-t border-line bg-night/92 p-4 transition duration-500 ease-out motion-safe:starting:translate-y-10 motion-safe:starting:opacity-0 lg:inset-y-0 lg:right-auto lg:left-0 lg:h-auto lg:w-92 lg:border-t-0 lg:border-r lg:pt-18"
        >
          <CloseButton label={t("close")} onClose={() => setIsFinderOpen(false)} />
          <Suspense fallback={<p className="text-muted">{t("loading")}</p>}>
            <Finder
              tab={tab}
              onTab={setTab}
              filter={filter}
              onFilter={changeFilter}
              found={found}
              satellites={satellites}
              spacecraft={spacecraft}
              message={message}
              onSelect={select}
              onPosition={showPosition}
            />
          </Suspense>
        </div>
      )}
      {isFileOpen && (
        <div
          ref={file}
          role="region"
          aria-label={t("file")}
          className="absolute inset-x-0 bottom-0 z-20 h-[52%] overflow-y-auto overscroll-contain border-t border-line bg-night/92 p-4 transition duration-500 ease-out motion-safe:starting:translate-y-10 motion-safe:starting:opacity-0 lg:inset-y-0 lg:right-0 lg:left-auto lg:h-auto lg:w-105 lg:border-t-0 lg:border-l lg:p-6 lg:pt-18"
        >
          <CloseButton label={t("close")} onClose={() => select(null)} />
          <h2 className="text-2xl leading-snug font-bold">
            <bdi>{satellite ? localName(satellite, locale) : (locale === "fa" && craft!.nameFa) || craft!.name}</bdi>
          </h2>
          <p className="mt-1 text-muted">{about(slug!)[0]?.about}</p>
          {craft && <p className="mt-3 border-s-2 border-line ps-3 text-sm text-muted">{t("notHere")}</p>}
          {satellite && (
            <button type="button" onClick={() => setCommand(SIGNAL)} className={`mt-4 ${corner.button}`}>
              {t("signal")}
            </button>
          )}
        </div>
      )}

      <p ref={altitude} aria-hidden className="absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full bg-night/75 px-4 py-1 opacity-0 transition-opacity duration-300">
        <span className="text-sm">{t("altitude")}</span> <bdi dir="ltr" className="ms-1 font-bold text-signal tabular-nums" />
      </p>

      <div
        className={`pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center ${isFinderOpen || isFileOpen ? "max-lg:hidden" : ""}`}
        style={{ translate: `${offset.x * 50}% 0` }}
      >
        <button type="button" onClick={isInSpace ? goToRoof : () => setCommand(SPACE)} className={`${corner.button} min-h-13 border-signal bg-night/85 px-6 font-bold`}>
          <Icon path={isInSpace ? "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" : "M12 20V5m-6 6 6-6 6 6"} />
          {isInSpace ? t("eye") : isOnRoof ? t("up") : t("skip")}
        </button>
      </div>

      {isInSpace && isLive && (
        <div className={`absolute bottom-4 left-3 z-10 grid gap-2 sm:left-4 ${isFinderOpen ? "max-lg:hidden lg:left-96" : ""} ${isFileOpen ? "max-lg:hidden" : ""}`}>
          {([["zoomIn", 0.7, "M12 5v14M5 12h14"], ["zoomOut", 1.4, "M5 12h14"]] as const).map(([name, factor, path]) => (
            <button key={name} type="button" onClick={() => scene.current?.zoom(factor)} aria-label={t(name)} className={corner.round}>
              <Icon path={path} />
            </button>
          ))}
        </div>
      )}
      {isInSpace && !isFileOpen && (
        <p className={`pointer-events-none absolute right-3 bottom-4 max-w-56 text-xs text-muted sm:right-4 max-lg:hidden`}>{t("note")}</p>
      )}
    </div>
  );
}

function CloseButton({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} aria-label={label} className={`float-end -mt-1 ms-3 mb-2 ${corner.round}`}>
      <Icon path="M6 6l12 12M18 6 6 18" />
    </button>
  );
}
