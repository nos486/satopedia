"use client";

import { useLocale, useTranslations } from "next-intl";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Vector3 } from "three";
import { getPathname, Link } from "@/i18n/navigation";
import { formatAltitude, formatPosition, isolate, localName } from "@/lib/format";
import { groupOf, GROUPS } from "@/lib/groups";
import { KINDS, LAYER_KM, LAYERS, type Layer } from "@/lib/kinds";
import { look } from "@/lib/look";
import { groupByPosition, wrapLongitude, type SatelliteDetails } from "@/lib/satellites";
import { modelFor } from "@/models/catalog";
import { useObserver, useSavedPlace } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { useSpacecraft } from "@/state/spacecraft";
import { CityPicker, placeAt, usePlaceName } from "../city-picker";
import { LANDING, TIMES } from "../film/chapters";
import type { Director } from "../film/director";
import type { Labels, Picked } from "../film/film";
import type { Command, SceneHandle } from "../film/film-scene";
import { faint, onRing, outermost, ringsOf } from "../film/rings";
import type { Berth } from "../film/space";
import { FlatBelt } from "../globe/flat-belt";
import { nameOfGroup } from "../kind-layer-filter";
import { LAYER_COLORS } from "../layer-colors";
import { SceneErrorBoundary, useWebGl } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { corner, Icon, Menu } from "./corner";
import { find, NO_FILTER, passes, refined, type Filter } from "./find";
import { Hint, type HintItem } from "./hint";
import type { Watched } from "./swarm-watcher";
import { useDetails } from "./use-details";

const Scene = lazy(() => import("../film/film-scene"));
const Finder = lazy(() => import("./finder"));
const Dossier = lazy(() => import("./dossier"));
const SwarmWatcher = lazy(() => import("./swarm-watcher"));
const Overhead = lazy(() => import("./live").then(({ Overhead }) => ({ default: Overhead })));
const Flight = lazy(() => import("./live").then(({ Flight }) => ({ default: Flight })));
const SkyView = lazy(() => import("../sky/sky-view"));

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
/** Where the camera looks when it lands, until the view from the roof knows better. */
const FIRST_LOOK = { azimuth: 180, elevation: 25.8, fov: 76 };
const FIRST_LOOK_UPRIGHT = { azimuth: 180, elevation: 31.5, fov: 84 };
/** Milliseconds in which the mouse can get from a satellite to the words beside it. */
const REACHABLE = 350;

const INTRO: Command = { view: "film", chapter: "home" };
const SPACE: Command = { view: "explore" };
const ROOF: Command = { view: "eye" };
const SIGNAL: Command = { view: "film", chapter: "signal" };
/** How many times faster the satellites can move, so that a turn around the Earth takes a minute and a half. */
const FAST = 60;
const NONE = new Uint8Array();
const CENTRED = { x: 0, y: 0 };

type Landing = Director["landing"];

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

type Props = {
  title: string;
  /** What the menu in the corner holds. */
  menu: ReactNode;
  /** What the address asks for: the film and the orbits, the list beside them, or the sky from the visitor's roof. */
  start?: "space" | "list" | "eye";
  /** The satellite that the address names. */
  opened?: SatelliteDetails | null;
};

type Hinted = {
  slugs: readonly string[];
  /** In place of `slugs`, for a satellite that is only one of a page, or has none. */
  only: HintItem | null;
  at: Vector3;
  /** Its number in the swarm, for one that moves. */
  dot: number | null;
  isPinned: boolean;
};

/**
 * The whole site in one picture: the Earth with every orbit around it, the city with its sky, and everything
 * known about a satellite beside it. The bar at the top says where the visitor is, and the rest stays in the
 * corners. Browsers without WebGL get the same lists beside a flat drawing.
 */
export function Explorer({ title, menu, start = "space", opened = null }: Props) {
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
  const slug = chosen === undefined ? (opened?.slug ?? asked.get("sat")) : chosen;
  /** One satellite by its catalogue number, such as a single Starlink, whose page is that of the fleet. */
  const askedId = asked.get("n") === null ? NaN : Number(asked.get("n"));
  const [chosenId, setChosenId] = useState<number | null | undefined>(undefined);
  const id = chosenId === undefined ? (Number.isInteger(askedId) ? askedId : null) : chosenId;
  const [changed, setChanged] = useState<Filter | null>(null);
  const askedKind = KINDS.find((kind) => kind === asked.get("kind")) ?? null;
  const askedLayer = LAYERS.find((layer) => layer === asked.get("layer")) ?? null;
  const askedGroup = GROUPS.find(({ id }) => id === asked.get("group"))?.id ?? null;
  const askedQuery = asked.get("q") ?? "";
  const filter = useMemo<Filter>(() => changed ?? { ...NO_FILTER, query: askedQuery, kind: askedKind, layer: askedLayer, group: askedGroup }, [changed, askedQuery, askedKind, askedLayer, askedGroup]);

  const [command, setCommand] = useState<Command | null>(null);
  const place = useSavedPlace();
  const skipsIntro = reducedMotion || start !== "space" || slug !== null || id !== null || askedKind !== null || askedLayer !== null || askedGroup !== null;
  const now = command ?? (start === "eye" && place ? ROOF : skipsIntro ? SPACE : INTRO);
  const isInSpace = now.view === "explore";
  const isOnRoof = now === ROOF;
  const wants3d = !saves || command !== null || start === "eye";
  const isLive = canDraw && wants3d;

  const placeName = usePlaceName();
  const setPlace = useObserver((state) => state.setPlace);
  const list = useSatellites();
  const others = useSpacecraft(!saves || command !== null || start === "list");
  const satellites = useMemo(() => (list.state === "ready" ? list.satellites : []), [list]);
  const spacecraft = useMemo(() => (others.state === "ready" ? others.spacecraft : []), [others]);
  const [watched, setWatched] = useState<Watched | null>(null);
  const swarm = watched?.swarm ?? null;
  // Asked for every few seconds. The list and the lines in the scene only change when someone else is above.
  const pagesAbove = filter.onlyUp && watched?.above ? [...new Set(watched.above.flatMap(({ index }) => watched.swarm.slugs[index] ?? []))].sort().join() : "";
  const overhead = useMemo(() => new Set(pagesAbove.split(",")), [pagesAbove]);
  const found = useMemo(() => find(satellites, spacecraft, filter, place, overhead), [satellites, spacecraft, filter, place, overhead]);
  const satellite = satellites.find((s) => s.slug === slug) ?? null;
  const details = useDetails(slug, opened);
  const full = typeof details === "object" ? details : null;
  // An address can name a satellite before the lists are here.
  const craft = useMemo(
    () => spacecraft.find((s) => s.slug === slug) ?? (full && full.orbitalPosition === null ? { ...full, name: full.nameEn } : null),
    [spacecraft, slug, full],
  );
  /** A position the visitor looks at although no satellite is listed there. */
  const [emptyPosition, setEmptyPosition] = useState<number | null>(null);
  const position = satellite?.orbitalPosition ?? full?.orbitalPosition ?? emptyPosition;

  const member = useMemo(() => {
    if (!swarm) return null;
    const index = id !== null ? swarm.indexOf(id) : craft?.members === null ? swarm.slugs.indexOf(craft.slug) : -1;
    return index < 0 ? null : index;
  }, [swarm, id, craft]);
  /** With the page of a fleet open, the scene is about that fleet alone. */
  const fleet = craft && craft.members !== null && member === null ? craft : null;
  const isFiltered = filter.kind !== null || filter.layer !== null || filter.group !== null || filter.query.trim() !== "";
  const isWhole = filter.group !== null || fleet !== null;
  /** What the scene shows of the other orbits. */
  const subjects = useMemo(() => (fleet ? [fleet] : found.others), [fleet, found.others]);
  const total = subjects.reduce((sum, { members }) => sum + (members ?? 1), 0);
  const slugs = useMemo(() => new Set(subjects.map((one) => one.slug)), [subjects]);
  const hasQuery = filter.query.trim() !== "" || filter.onlyUp;
  const shown = useMemo(() => {
    if (!swarm) return NONE;
    return Uint8Array.from({ length: swarm.count }, (_, index) => {
      const [name, own] = [swarm.names[index]!, swarm.slugs[index]!];
      if (fleet || hasQuery) return Number(own !== null && slugs.has(own));
      const about = { name, kinds: swarm.kinds[index]!, layer: swarm.layers[index]! };
      return Number(passes({ ...about, group: filter.group && groupOf(about) }, filter));
    });
  }, [swarm, fleet, hasQuery, slugs, filter]);
  const known = useMemo(() => shown.reduce((sum, one) => sum + one, 0), [shown]);

  const rings = useMemo(() => {
    // Real orbits take the place of the lines that only stand for them.
    const everyone = isWhole && known * 2 >= total ? [] : ringsOf(subjects);
    if (!craft || fleet) return everyone;
    return member === null ? [...faint(everyone), ...ringsOf([craft])] : faint(everyone);
  }, [subjects, isWhole, known, total, craft, fleet, member]);
  const [isPatient, setIsPatient] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setIsPatient(false), PATIENCE);
    return () => clearTimeout(timer);
  }, []);
  const hasList = list.state !== "loading" || !isPatient;

  const berths = useMemo<Berth[]>(() => {
    const shown = fleet && isInSpace ? [] : isInSpace ? found.groups : groupByPosition(satellites).map((group) => ({ ...group, isUp: true }));
    const all = shown.map((group) => ({ position: group.position, count: group.satellites.length, isUp: group.isUp }));
    // The chosen one stays, whatever the filter says.
    if (position !== null && !all.some((berth) => berth.position === position)) all.push({ position, count: 1, isUp: true });
    return all;
  }, [found.groups, satellites, position, isInSpace, fleet]);
  const spot = useMemo<{ position: number | null; at: [number, number, number]; member: number | null } | null>(() => {
    if (position !== null) return { position, at: [0, 0, 0], member: null };
    if (member !== null) return { position: null, at: [0, 2, 0], member };
    const own = craft && !fleet && ringsOf([craft])[0];
    return own ? { position: null, at: onRing(own, 0.1), member: null } : null;
  }, [position, craft, fleet, member]);
  const isUp = place !== null && position !== null && look(place.lat, place.lon, position).elevation > 0;
  const model = useMemo(() => {
    if (full) return modelFor(full);
    // Until the details are here, the name often says enough.
    const nameEn = satellite?.nameEn ?? craft?.name;
    return nameEn ? modelFor({ nameEn, purpose: satellite?.purpose ?? null, manufacturer: null }) : null;
  }, [full, satellite, craft]);
  const isBeltShown = !fleet && (found.groups.length > 0 || !isFiltered);
  // Without the belt the camera comes as close as the orbits that are left allow.
  const reach = useMemo(() => (isBeltShown ? null : outermost(subjects)), [isBeltShown, subjects]);

  const [isFast, setIsFast] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isFinderOpen, setIsFinderOpen] = useState(start === "list");
  const [tab, setTab] = useState<"filter" | "suggestions">("filter");
  const [hinted, setHinted] = useState<Hinted | null>(null);
  const [needsCity, setNeedsCity] = useState(start === "eye");
  /** The view from the roof covers the scene while the camera looks up, and is alone once it has landed. */
  const [skyIs, setSkyIs] = useState<"away" | "landing" | "shown" | "leaving" | null>(null);
  const skyNow = skyIs ?? (isOnRoof ? "shown" : "away");
  /** Where the view from the roof looks now, and where it has to look while the scene leads the camera. */
  const gaze = useRef(FIRST_LOOK);
  const drive = useRef<typeof FIRST_LOOK | null>(null);
  const cover = useRef<HTMLDivElement>(null);
  /** Whether the view from the roof has drawn its first picture. Before that, there is nothing to cover the scene with. */
  const isSkyDrawn = useRef(false);

  const scene = useRef<SceneHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const finder = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLDivElement>(null);
  const altitude = useRef<HTMLParagraphElement>(null);
  const names = useRef<Partial<Record<keyof Labels["layers"] | "home" | "landmark" | "vertical" | "horizontal", HTMLElement | null>>>({});
  const hintBox = useRef<HTMLDivElement>(null);
  const makers = useRef<HTMLParagraphElement>(null);
  const isFileOpen = member !== null || (slug !== null && (satellite !== null || craft !== null || full !== null));

  const [offset, setOffset] = useState(CENTRED);
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const next = isInSpace || isOnRoof ? middleOf(root.current!.getBoundingClientRect(), [finder.current, file.current]) : CENTRED;
      setOffset((before) => (Math.abs(before.x - next.x) + Math.abs(before.y - next.y) < 0.01 ? before : next));
    });
    for (const element of [root.current, finder.current, file.current]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [isInSpace, isOnRoof, isFinderOpen, isFileOpen]);

  // The address follows what is open, so that a link or the other language shows the same.
  const write = useCallback(
    (nextSlug: string | null, { kind, layer, group }: Filter, nextId: number | null = null) => {
      const query = new URLSearchParams({ ...(kind && { kind }), ...(group && { group }), ...(layer && { layer }), ...(nextId !== null && { n: `${nextId}` }) });
      const path = getPathname({ locale, href: nextSlug ? `/satellites/${nextSlug}` : "/" });
      window.history.replaceState(null, "", query.size > 0 ? `${path}?${query}` : path);
    },
    [locale],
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
      if (makers.current) makers.current.style.display = labels.hasPictures ? "" : "none";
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

  const momentOf = useCallback(() => scene.current?.moment() ?? Date.now(), []);
  const hiding = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(hiding.current), []);
  const hint = useCallback((next: Hinted | null) => {
    clearTimeout(hiding.current);
    setHinted(next);
    scene.current?.mark(next?.at ?? null, next?.dot);
  }, []);
  const hideSoon = () => {
    clearTimeout(hiding.current);
    if (!hinted?.isPinned) hiding.current = setTimeout(() => hint(null), REACHABLE);
  };

  function select(next: string | null, nextId: number | null = null) {
    // A satellite with a page of its own needs no number in the address.
    const isMember = nextId !== null && (next === null || spacecraft.find((s) => s.slug === next)?.members != null);
    hint(null);
    setChosen(next);
    setChosenId(isMember ? nextId : null);
    setEmptyPosition(null);
    if (next === null && nextId === null) setIsFast(false);
    if (now.view === "film") setCommand(SPACE);
    if ((next !== null || nextId !== null) && isNarrow()) setIsFinderOpen(false);
    write(next, filter, isMember ? nextId : null);
  }

  function changeFilter(change: Partial<Filter>) {
    const next = refined(filter, change, satellites, spacecraft);
    setChanged(next);
    if (isIntro) setCommand(SPACE);
    hint(null);
    // What was chosen before does not stay among what it is no part of.
    const flown = member === null ? null : { name: swarm!.names[member]!, kinds: swarm!.kinds[member]!, layer: swarm!.layers[member]! };
    const one = flown ? { ...flown, group: groupOf(flown) } : (craft ?? satellite);
    const isLeft = one !== null && passes(one, next);
    if (!isLeft) {
      setChosen(null);
      setChosenId(null);
      setEmptyPosition(null);
    }
    write(isLeft ? slug : null, next, isLeft ? id : null);
  }

  function showLayer(layer: Layer) {
    if (isFileOpen) select(null);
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
    if ("dot" in picked) return [];
    return found.groups.find((group) => group.position === picked.position)?.satellites.map((s) => s.slug) ?? (slug ? [slug] : []);
  };
  const onlyAt = (picked: Picked): HintItem | null => {
    if (!picked || !("dot" in picked) || !swarm) return null;
    const [name, page, kinds] = [swarm.names[picked.dot]!, swarm.slugs[picked.dot]!, swarm.kinds[picked.dot]!];
    return { slug: page, id: swarm.ids[picked.dot]!, name, about: [...kinds.map((kind) => kindName(kind)), t("rightNow")].join(" · ") };
  };
  const dotAt = (picked: Picked) => (picked && "dot" in picked ? picked.dot : null);
  function pick(picked: Picked) {
    const slugs = slugsAt(picked);
    if (slugs && picked && "at" in picked) hint({ slugs, only: onlyAt(picked), at: picked.at, dot: dotAt(picked), isPinned: true });
    else if (hinted) hint(null);
    else if (picked && "lat" in picked && isInSpace && !isFileOpen) void placeAt(picked.lat, picked.lon, 120).then(setPlace);
  }
  function hover(picked: Picked) {
    if (hinted?.isPinned) return;
    const slugs = slugsAt(picked);
    if (slugs && picked && "at" in picked) hint({ slugs, only: onlyAt(picked), at: picked.at, dot: dotAt(picked), isPinned: false });
    else if (hinted) hideSoon();
  }

  const about = (one: string): HintItem[] => {
    const onBelt = satellites.find((s) => s.slug === one);
    if (onBelt) {
      return [{ slug: one, id: null, name: localName(onBelt, locale), about: [isolate(formatPosition(wrapLongitude(onBelt.orbitalPosition))), ...onBelt.kinds.map((kind) => kindName(kind))].join(" · ") }];
    }
    const other = spacecraft.find((s) => s.slug === one);
    if (!other) return [];
    const height = other.perigeeKm === null ? [] : [isolate(formatAltitude(other.perigeeKm))];
    const members = other.members === null ? [] : [t("members", { count: other.members.toLocaleString("en") })];
    return [{ slug: one, id: null, name: (locale === "fa" && other.nameFa) || other.name, about: [...members, ...height, ...other.kinds.map((kind) => kindName(kind))].join(" · ") }];
  };

  const canFly = isLive && isReady && !reducedMotion;
  function goToRoof() {
    if (!place) {
      setNeedsCity(true);
      root.current?.querySelector<HTMLInputElement>("header input")?.focus();
      return;
    }
    hint(null);
    setNeedsCity(false);
    setIsFast(false);
    if (isNarrow()) setIsFinderOpen(false);
    // In the south, the ring of the TV satellites is in the north.
    const { width, height } = root.current!.getBoundingClientRect();
    gaze.current = { ...(width < height ? FIRST_LOOK_UPRIGHT : FIRST_LOOK), azimuth: place.lat < 0 ? 0 : 180 };
    setCommand(ROOF);
    if (canFly) drive.current = { ...gaze.current };
    setSkyIs(canFly ? "landing" : "shown");
    window.history.replaceState(null, "", getPathname({ locale, href: "/sky" }));
  }
  function goUp() {
    // The camera of the scene takes over where the visitor looks now.
    if (canFly) drive.current = { ...gaze.current };
    if (!canFly) isSkyDrawn.current = false;
    setSkyIs(canFly ? "leaving" : "away");
    setCommand(SPACE);
    write(slug, filter, id);
  }
  /** While the camera is under way, the view from the roof looks where it looks, and covers it bit by bit. */
  const onLanding = useCallback((landing: Landing) => {
    if (!landing) {
      drive.current = null;
      isSkyDrawn.current = false;
      return setSkyIs("away");
    }
    const { passed, isLeaving } = landing;
    const hasLanded = !isLeaving && passed >= LANDING.seconds;
    drive.current = hasLanded ? null : landing.look;
    const share = Math.min(1, Math.max(0, (passed - LANDING.fadeFrom) / (LANDING.fadeTo - LANDING.fadeFrom)));
    if (cover.current) cover.current.style.opacity = String(isSkyDrawn.current ? share : 0);
    if (hasLanded && isSkyDrawn.current) setSkyIs("shown");
  }, []);
  /** Where the network is slow, the camera is on the roof before the sky is ready, and waits there for it. */
  const onSkyDrawn = useCallback(() => {
    isSkyDrawn.current = true;
    if (command === ROOF && drive.current === null) setSkyIs((before) => (before === "landing" ? "shown" : before));
  }, [command]);

  const message = list.state === "loading" || others.state === "loading" ? t("loading") : list.state === "failed" || others.state === "failed" ? t("failed") : null;
  const isMember = member !== null && (id !== null || !slug);
  const active = [filter.group ? nameOfGroup(filter.group, locale) : filter.kind && kindName(filter.kind), filter.layer && layerName(filter.layer)].filter(Boolean).join("، ");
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
                isBeltShown={isBeltShown}
                reach={reach}
                craft={model?.id ?? null}
                command={now}
                offset={offset}
                isPlaying={!isPaused && skyNow !== "shown"}
                isInstant={reducedMotion}
                onReady={() => setIsReady(true)}
                look={gaze}
                onLanding={onLanding}
                onTick={tick}
                swarm={swarm}
                shown={shown}
                hasOrbits={isWhole}
                speed={isFast ? FAST : 1}
                onPick={pick}
                onHover={hover}
                onOpen={() => {
                  if (hinted?.only) select(hinted.only.slug, hinted.only.id);
                  else if (hinted?.slugs[0]) select(hinted.slugs[0]);
                }}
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
      {place && skyNow !== "away" && (
        <div ref={cover} className={`absolute inset-0 ${skyNow === "shown" ? "opacity-100! transition-opacity duration-500" : skyNow === "landing" ? "opacity-0" : ""}`} inert={skyNow !== "shown"}>
          <Suspense fallback={null}>
            <SkyView
              place={place}
              selected={slug}
              member={id}
              onSelect={select}
              kind={filter.kind}
              layer={filter.layer}
              group={filter.group}
              drive={drive}
              lookRef={gaze}
              onReady={onSkyDrawn}
              panels={{ left: isFinderOpen, right: isFileOpen }}
              middle={offset.x}
            />
          </Suspense>
        </div>
      )}
      {hinted && isInSpace && (
        <Hint
          ref={hintBox}
          items={hinted.only ? [hinted.only] : hinted.slugs.slice(0, HINTED).flatMap(about)}
          rest={hinted.only ? 0 : hinted.slugs.length - HINTED}
          onOpen={select}
          onEnter={() => clearTimeout(hiding.current)}
          onLeave={hideSoon}
        />
      )}

      <Suspense fallback={null}>
        {(isInSpace || isOnRoof) && wants3d && <SwarmWatcher place={place} onChange={setWatched} />}
      </Suspense>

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
            if (isIntro) setCommand(SPACE);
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
              overhead={
                (isFiltered || fleet) && (
                  <Suspense fallback={null}>
                    <Overhead watched={watched} shown={shown} total={Math.max(total, known)} onSelect={select} />
                  </Suspense>
                )
              }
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
            <bdi>{isMember ? swarm!.names[member!] : full ? localName(full, locale) : satellite ? localName(satellite, locale) : (locale === "fa" && craft?.nameFa) || craft?.name}</bdi>
          </h2>
          <p className="mt-1 text-muted">
            {isMember && slug && `${locale === "fa" && craft?.nameFa ? craft.nameFa : (craft?.name ?? "")} · `}
            {slug ? about(slug)[0]?.about : swarm!.kinds[member!]!.map((kind) => kindName(kind)).join(" · ")}
          </p>
          {member !== null && swarm && (
            <Suspense fallback={null}>
              <Flight swarm={swarm} index={member} above={watched?.above ?? null} moment={momentOf} isFast={isFast} onFast={isLive && !reducedMotion ? setIsFast : null} />
            </Suspense>
          )}
          {fleet && (
            <div className="mt-4">
              <Suspense fallback={null}>
                <Overhead watched={watched} shown={shown} total={total} onSelect={select} />
              </Suspense>
            </div>
          )}
          {craft && full && !fleet && member === null && isLive && isInSpace && (
            <p className="mt-3 border-s-2 border-line ps-3 text-sm text-muted">{t(full.trust.orbit === "measured" || full.trust.orbit === "published" ? "notHere" : "notHereNow")}</p>
          )}
          <div className="mt-5">
            {!slug ? null : full ? (
              <Suspense fallback={<p className="text-muted">{t("loading")}</p>}>
                <Dossier
                  details={full}
                  neighbours={position === null ? [] : satellites.filter((s) => s.orbitalPosition === position && s.slug !== slug && s.status !== "retired")}
                  onSelect={select}
                  onSignal={isLive && isUp ? () => setCommand(SIGNAL) : null}
                  hasModel={isLive}
                />
              </Suspense>
            ) : (
              <p role="status" className="text-muted">
                {t(details === "failed" ? "detailsFailed" : "detailsLoading")}
              </p>
            )}
          </div>
        </div>
      )}

      <p ref={altitude} aria-hidden className="absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full bg-night/75 px-4 py-1 opacity-0 transition-opacity duration-300">
        <span className="text-sm">{t("altitude")}</span> <bdi dir="ltr" className="ms-1 font-bold text-signal tabular-nums" />
      </p>

      <div
        className={`pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center ${isFinderOpen || isFileOpen ? "max-lg:hidden" : ""} ${isOnRoof ? "max-sm:justify-end max-sm:pe-3 max-sm:rtl:justify-start max-sm:rtl:ps-3 max-sm:rtl:pe-0" : ""}`}
        style={{ translate: `${offset.x * 50}% 0` }}
      >
        <button type="button" onClick={isInSpace ? goToRoof : goUp} className={`${corner.button} min-h-13 border-signal bg-night/85 px-6 font-bold`}>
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
          {!reducedMotion && (
            <button type="button" onClick={() => setIsPaused(!isPaused)} aria-label={t(isPaused ? "resume" : "pause")} className={corner.round}>
              <Icon path={isPaused ? "M8 5v14l11-7z" : "M9 6v12M15 6v12"} />
            </button>
          )}
        </div>
      )}
      {isLive && (
        <p
          ref={makers}
          dir="ltr"
          style={{ display: "none" }}
          className={`absolute right-0 bottom-0 z-10 rounded-s-sm bg-night/80 px-2 py-0.5 text-[0.6875rem] text-muted max-lg:top-32 max-lg:bottom-auto ${isFileOpen ? "lg:right-105" : ""}`}
        >
          <a href="https://s2maps.eu" rel="noreferrer" className="underline">{t("pictures")}</a>{" "}
          <Link href="/sources" className="ms-2 underline">{t("heights")}</Link>
        </p>
      )}
      {isInSpace && !isFileOpen && (
        <p className={`pointer-events-none absolute right-3 bottom-7 max-w-56 rounded-sm bg-night/60 px-2 py-1 text-xs text-muted sm:right-4 max-lg:hidden`}>{known > 0 && t("dots")} {t("note")}</p>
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
