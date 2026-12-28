"use client";

import { useLocale, useTranslations } from "next-intl";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Locale } from "@/i18n/routing";
import { formatAngle, formatPosition, isolate, localName, windOf } from "@/lib/format";
import type { Kind, Layer as OrbitLayer } from "@/lib/kinds";
import { look } from "@/lib/look";
import { groupByPosition } from "@/lib/satellites";
import { azimuthOf, elevationOf, lengthOf } from "@/lib/sky/directions";
import { frameAt, heavensAt, sunDirection } from "@/lib/sky/heavens";
import { famousName } from "@/lib/sky/names";
import { sight, visibilityOf, type Pass, type Track } from "@/lib/sky/passers";
import type { modelFor } from "@/models/catalog";
import type { Place } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { useSkyData } from "@/state/sky";
import { useSwarm } from "@/state/swarm";
import { SceneErrorBoundary, useWebGl } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { Slider } from "../ui";
import { CameraPicture, useCamera } from "./camera";
import { atSpeed, liveClock, startAt, timeOf } from "./clock";
import { Eyelids } from "./eyelids";
import { mayFollowPhone, nextNight, satellitesOver, useOver, usePasses, usePhone, useSkyClock } from "./hooks";
import { EyeIcon, Icon } from "./icons";
import { SkyMap } from "./sky-map";
import { SceneSurface } from "./surface";
import type { Look, Settings, SkyView as Engine, Target } from "./view";

/** The models come with three.js, which only a visitor with 3D downloads. */
const craftModel = (craft: Parameters<typeof modelFor>[0]) => import("./models").then((module) => module.craftModel(craft));
const Scene = lazy(() => import("./sky-scene"));

const HOUR = 3_600_000;
const FAST = 60;
const WATCHING = 8;
/** Systems that tell a receiver where it is, by their ids in `lib/groups`. */
const SYSTEMS = new Set(["gps", "galileo", "glonass", "beidou", "navic", "qzss"]);
const DOT = " · ";

const isOf = (one: { kinds: readonly Kind[]; layer: OrbitLayer | null; group: string | null }, kind: Kind | null, layer: OrbitLayer | null, group: string | null) =>
  (group === null || one.group === group) && (kind === null || one.kinds.includes(kind)) && (layer === null || one.layer === layer);

export type SkyViewProps = {
  place: Place;
  /** The slug of the chosen satellite, or of its fleet. */
  selected: string | null;
  /** Which member of a fleet is chosen, by catalogue number. */
  member?: number | null;
  onSelect: (slug: string | null, member?: number | null) => void;
  /** Show only satellites of this kind or in this layer. Null shows all. */
  kind: Kind | null;
  layer: OrbitLayer | null;
  /** The system or brand to show, by its id in `lib/groups`. */
  group?: string | null;
  /** While it holds a direction, the view looks exactly there, for another camera that hands over to this one. */
  drive?: RefObject<Look | null>;
  /** Is kept at where the view looks. */
  lookRef?: RefObject<Look | null>;
  /** Called with the first picture. */
  onReady?: () => void;
  /** The panels of the page that lie over the view on a wide screen. */
  panels?: { left: boolean; right: boolean };
  /** Where the part that they leave free has its middle, from -1 to 1. */
  middle?: number;
  /** Opens like an eye. Leave it out where something else leads into the view. */
  intro?: boolean;
};

/**
 * The sky as the visitor sees it from the roofs of their city, to be mounted inside another scene's page. It fills its
 * parent. Its controls stand in the bottom left corner, and what it says about the chosen satellite under the top bar.
 */
export default function SkyView({ place, selected, member = null, onSelect, kind, layer, group = null, drive, lookRef, onReady, panels, middle = 0, intro = false }: SkyViewProps) {
  const t = useTranslations("sky");
  const tWind = useTranslations("look.winds");
  const tScene = useTranslations("scene");
  const locale = useLocale() as Locale;
  const placeName = localName({ nameEn: place.nameEn ?? "", nameFa: place.nameFa ?? null }, locale);
  const isFiltered = kind !== null || layer !== null || group !== null;
  const list = useSatellites();
  const sky = useSkyData();
  const webGl = useWebGl();
  const still = useReducedMotion();
  const [hasFailed, setHasFailed] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [onlyEyes, setOnlyEyes] = useState(false);
  const [open, setOpen] = useState<"time" | "passes" | null>(null);
  const [phone, setPhone] = useState<"off" | "on" | "failed">("off");
  const [pictureSize, setPictureSize] = useState<Settings["picture"]>(null);
  const [isCameraRefused, setIsCameraRefused] = useState(false);
  const [isWide, setIsWide] = useState(true);
  /** What the visitor tapped. A page can stand for many satellites, and the Moon has none. */
  const [picked, setPicked] = useState<{ target: Target; slug: string | null; member: number | null } | null>(null);
  const viewRef = useRef<Engine | null>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCamera(() => setPhone("off"));
  const picture = camera.stream ? pictureSize : null;
  const { clockRef, now, ahead, live, speed, setClock } = useSkyClock();

  useEffect(() => {
    const media = window.matchMedia("(min-width: 48rem)");
    const follow = () => setIsWide(media.matches);
    follow();
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  const swarm = useSwarm();
  const over = useOver(swarm, place, now);
  const groups = useMemo(
    () => (list.state === "ready" ? groupByPosition(list.satellites.filter((s) => s.status !== "retired")) : []),
    [list],
  );

  const allPositions = useMemo(() => groups.map(({ position }) => position), [groups]);
  const target = useMemo<Target | null>(() => {
    if (picked && camera.stream) return picked.target;
    if (picked && picked.slug === selected && (member === null || picked.member === member)) return picked.target;
    if (member !== null) return { kind: "passer", id: member };
    if (!selected) return null;
    const position = groups.find(({ satellites }) => satellites.some(({ slug }) => slug === selected))?.position;
    if (position !== undefined) return { kind: "belt", position };
    // Of a fleet no single one is meant.
    const index = swarm?.slugs.indexOf(selected) ?? -1;
    return swarm && index >= 0 && swarm.slugs.indexOf(selected, index + 1) < 0 ? { kind: "passer", id: swarm.ids[index]! } : null;
  }, [picked, camera.stream, selected, member, groups, swarm]);

  const shownGroups = useMemo(
    () =>
      groups.flatMap(({ position, satellites }) => {
        const fitting = satellites.filter((s) => isOf(s, kind, layer, group));
        if (target?.kind === "belt" && target.position === position) return [{ position, satellites: fitting.length > 0 ? fitting : satellites }];
        return fitting.length > 0 ? [{ position, satellites: fitting }] : [];
      }),
    [groups, kind, layer, group, target],
  );
  const positions = useMemo(() => shownGroups.map(({ position, satellites }) => ({ position, count: satellites.length })), [shownGroups]);
  /** A chosen fleet, such as Starlink, stands alone in the sky. */
  const fleet = selected && !target && swarm?.slugs.includes(selected) ? selected : null;
  const fits = useCallback(
    (index: number) => {
      const { slugs, kinds, layers, groups } = swarm!;
      if (fleet) return slugs[index] === fleet;
      return isOf({ kinds: kinds[index]!, layer: layers[index]!, group: groups[index]! }, kind, layer, group);
    },
    [swarm, fleet, kind, layer, group],
  );
  const chosenIndex = useMemo(() => (target?.kind === "passer" && swarm ? swarm.indexOf(target.id) : -1), [target, swarm]);
  // The same satellites as half a minute ago are the same list, so that the scene keeps what it knows of them.
  const nearby = over ? [...new Set([...over.near.filter(fits), ...(chosenIndex < 0 ? [] : [chosenIndex])])].sort((a, b) => a - b).join() : "";
  const shownTracks = useMemo(() => (nearby && swarm ? nearby.split(",").map((index) => swarm.orbit(Number(index))) : []), [nearby, swarm]);
  const chosenTrack = useMemo(() => (chosenIndex < 0 || !swarm ? null : swarm.orbit(chosenIndex)), [chosenIndex, swarm]);
  const famous = useMemo(() => (swarm ? swarm.ids.flatMap((id, index) => (famousName(id) ? [swarm.orbit(index)] : [])) : []), [swarm]);
  const up = useMemo(() => over?.up.filter(fits) ?? [], [over, fits]);
  const upCount = up.length;
  const allCount = useMemo(() => (swarm ? swarm.ids.filter((_, index) => fits(index)).length : 0), [swarm, fits]);

  /** The satellites that a phone finds its place with. What it hears is drawn. */
  const isNavigating = (kind === "navigation" || (group !== null && SYSTEMS.has(group))) && !onlyEyes;
  const passerName = useCallback(
    (track: Pick<Track, "id" | "name">) => {
      const famous = famousName(track.id);
      return famous ? t(`famous.${famous}`) : track.name;
    },
    [t],
  );

  const settings = useMemo<Settings>(
    () => ({
      place,
      positions,
      tracks: shownTracks,
      drawn: !onlyEyes,
      layers: { belt: positions.length > 0 || !isFiltered, passers: true, stars: true, names: true },
      target,
      allPositions,
      hasSignals: isNavigating,
      picture,
      still,
      card: isWide ? "top" : "bottom",
      middle,
      loadModel: (chosen) => {
        if (chosen.kind === "world") return null;
        if (chosen.kind === "belt") {
          const here = groups.find(({ position }) => position === chosen.position)?.satellites;
          const one = here?.find(({ slug }) => slug === selected) ?? here?.[0];
          return one ? craftModel({ nameEn: one.nameEn, purpose: one.purpose }) : null;
        }
        const index = swarm?.indexOf(chosen.id) ?? -1;
        return swarm && index >= 0 ? craftModel({ nameEn: swarm.names[index]!, noradId: chosen.id, purpose: swarm.purposes[index]! }) : null;
      },
      text: {
        wind: (azimuth) => tWind(windOf(azimuth)),
        sun: t("sun"),
        star: (name) => t(`stars.${name}`),
        figure: (name) => t(`figures.${name}`),
        world: (name) => t(`planets.${name}`),
        passer: passerName,
        position: (position) => {
          const here = shownGroups.find((group) => group.position === position)?.satellites ?? [];
          const name = here[0] ? localName(here[0], locale) : formatPosition(position);
          return here.length > 1 ? `${name} +${here.length - 1}` : name;
        },
      },
    }),
    [place, positions, shownTracks, onlyEyes, isFiltered, isNavigating, allPositions, target, picture, still, isWide, middle, groups, shownGroups, swarm, selected, t, tWind, passerName, locale],
  );

  // What is said in words changes slowly, so it is worked out every few seconds of the time shown.
  const pace = speed === 1 ? 5000 : 30_000;
  const moment = now === null ? null : Math.floor(now / pace) * pace;
  const seen = useMemo(() => (moment === null || !onlyEyes ? null : satellitesOver(shownTracks, place, moment)), [shownTracks, place, moment, onlyEyes]);
  const passes = usePasses(famous, place);

  function choose(next: Target | null) {
    if (phone === "on" && !camera.stream) setPhone("off");
    setOpen(null);
    let slug: string | null = null;
    if (next?.kind === "belt") slug = shownGroups.find(({ position }) => position === next.position)?.satellites[0]?.slug ?? null;
    let number: number | null = null;
    if (next?.kind === "passer" && swarm) {
      slug = swarm.slugs[swarm.indexOf(next.id)] ?? null;
      if (slug && swarm.slugs.indexOf(slug) !== swarm.slugs.lastIndexOf(slug)) number = next.id;
    }
    setPicked(next && { target: next, slug, member: number });
    // The page about it would cover the camera's picture.
    if (camera.stream && next) return;
    if (slug !== selected || number !== member) onSelect(slug, number);
  }

  /** The next one that is up, from the highest down and round again. */
  function step(by: 1 | -1) {
    const next = up[(up.indexOf(chosenIndex) + by + up.length) % up.length];
    if (next !== undefined && swarm) choose({ kind: "passer", id: swarm.ids[next]! });
  }

  function watch(pass: Pass) {
    setClock(startAt(pass.start - 20_000, WATCHING));
    choose({ kind: "passer", id: pass.id });
  }

  usePhone(phone === "on", place, viewRef, () => {
    camera.stop();
    setPhone("failed");
  });
  async function togglePhone() {
    if (phone === "on") return setPhone("off");
    const isAllowed = await mayFollowPhone();
    choose(null);
    setPhone(isAllowed ? "on" : "failed");
  }

  /** The camera shows the real sky, so the marks on it have to be those of this moment and of this direction. */
  async function toggleCamera(find: Target | null = null) {
    setIsCameraRefused(false);
    if (camera.stream) {
      camera.stop();
      return setPhone("off");
    }
    if (!(await mayFollowPhone())) return setPhone("failed");
    if (!(await camera.start())) return setIsCameraRefused(true);
    setOpen(null);
    setClock(liveClock());
    setPhone("on");
    if (!find) return;
    // From here on the camera leads to it, without the page about it.
    setPicked({ target: find, slug: null, member: null });
    onSelect(null);
  }

  const clockText = useMemo(
    () => new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-nu-latn" : "en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" }),
    [locale],
  );
  const sunHeight = useMemo(() => (moment === null ? null : elevationOf(sunDirection(frameAt(place, new Date(moment))))), [place, moment]);
  const visibleCount = seen?.seen.filter(({ visibility }) => visibility === "visible").length ?? 0;
  const canDraw = webGl === true && !hasFailed;
  const showReady = () => {
    setIsReady(true);
    onReady?.();
  };
  const fail = () => {
    setHasFailed(true);
    // The flat map takes its place, which is as good as a picture for who waits for one.
    onReady?.();
  };
  const isEmpty = isFiltered && sky.state !== "loading" && positions.length === 0 && over !== null && allCount === 0;

  return (
    <div role="region" aria-label={t("title")} className="absolute inset-0 overflow-hidden bg-night">
      {canDraw ? (
        <SceneSurface viewRef={viewRef} label={t("sceneLabel", { place: placeName })} onPick={choose} onTurn={() => {}} onDrag={() => phone === "on" && !camera.stream && setPhone("off")}>
          {camera.stream && <CameraPicture stream={camera.stream} videoRef={videoRef} onSize={setPictureSize} />}
          <SceneErrorBoundary fallback={null} onFail={fail}>
            <Suspense fallback={null}>
              {now !== null && <Scene settings={settings} clockRef={clockRef} viewRef={viewRef} labelsRef={labelsRef} videoRef={videoRef} driveRef={drive} lookRef={lookRef} onReady={showReady} />}
            </Suspense>
          </SceneErrorBoundary>
          <div ref={labelsRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
          {intro && <Eyelids isOpen={isReady} still={still} />}
        </SceneSurface>
      ) : (
        webGl !== null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 pt-20 pb-24">
            <p className="text-sm text-muted">{tScene("noWebGl")}</p>
            {now !== null && <SkyMap place={place} at={now} tracks={shownTracks} positions={positions} layers={settings.layers} drawn={!onlyEyes} />}
          </div>
        )
      )}

      <div className={`pointer-events-none absolute inset-x-3 top-18 z-10 flex justify-center max-md:top-34 ${panels?.left ? "lg:left-95" : ""} ${panels?.right ? "lg:right-108" : ""}`}>
        {target ? (
          <Seen
            target={target}
            place={place}
            at={now}
            track={chosenTrack}
            passes={passes}
            name={camera.stream && target.kind === "belt" ? settings.text.position(target.position) : chosenTrack && (camera.stream !== null || !selected || (picked?.member ?? member) !== null) ? passerName(chosenTrack) : null}
            onClose={selected && !chosenTrack && !camera.stream ? null : () => choose(null)}
            onFind={canDraw && !camera.stream ? () => toggleCamera(target) : null}
            onStep={isNavigating && up.length > 1 && chosenTrack ? step : null}
          />
        ) : (
          <div className="flex max-w-lg flex-col items-center gap-1 rounded-sm bg-night/75 px-3 py-1 text-center text-sm has-[>p:only-child:empty]:hidden">
          {camera.stream && !isNavigating && <p>{t("camera.hint")}</p>}
          <p role="status" className="empty:hidden">
            {isEmpty
              ? t("filterEmpty")
              : onlyEyes && sunHeight !== null
                ? `${t(`eyeNote.${sunHeight > -1 ? "day" : sunHeight > -12 ? "twilight" : "night"}`)} ${sky.state === "ready" ? t("eyeNote.satellites", { count: visibleCount, shown: String(visibleCount) }) : ""}`
                : fleet || isFiltered
                  ? over && allCount > 0 ? t("overNow", { shown: upCount.toLocaleString("en"), all: allCount.toLocaleString("en") }) : null
                : selected && list.state !== "loading" && sky.state !== "loading"
                  ? t("noPlace")
                  : null}
          </p>
          {isNavigating && up.length > 0 && (
            <>
              <p>{t(up.length < 4 ? "signals.few" : "signals.how")}</p>
              <button type="button" onClick={() => choose({ kind: "passer", id: swarm!.ids[up[0]!]! })} className={`${button} pointer-events-auto my-1`}>
                {t("signals.start")}
              </button>
            </>
          )}
          </div>
        )}
      </div>

      <div className={`absolute bottom-4 left-3 z-20 flex max-w-[calc(100%-1.500rem)] flex-col items-start gap-2 sm:left-4 rtl:items-end ${panels?.left ? "lg:left-96" : ""}`}>
        {open === "time" && (
          <Panel title={t("time.label")} onClose={() => setOpen(null)}>
            <Slider
              label={t("time.slider")}
              shown={now === null ? "" : clockText.format(now)}
              min={0}
              max={24}
              step={1 / 60}
              value={ahead}
              onChange={(event) => {
                const hours = Number(event.target.value);
                setClock(hours === 0 ? liveClock() : startAt(Date.now() + hours * HOUR));
              }}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" disabled={live} onClick={() => setClock(liveClock())} className={button}>
                {t("time.live")}
              </button>
              <button type="button" onClick={() => setClock(atSpeed(clockRef.current, speed === 1 ? FAST : 1))} className={button}>
                {speed === 1 ? t("time.fast") : t("time.normal")}
              </button>
              {sunHeight !== null && sunHeight > -8 && (
                <button
                  type="button"
                  onClick={() => {
                    const night = nextNight(place, timeOf(clockRef.current));
                    if (night) setClock(night);
                  }}
                  className={button}
                >
                  {t("time.tonight")}
                </button>
              )}
            </div>
            <p className="mt-2 text-sm text-muted">{t("time.deviceClock")}</p>
          </Panel>
        )}
        {open === "passes" && (
          <Panel title={t("passesTitle")} onClose={() => setOpen(null)}>
            {sky.state === "loading" || (sky.state === "ready" && passes === null) ? (
              <p className="text-muted">{t("passesLoading")}</p>
            ) : sky.state === "failed" || famous.length === 0 ? (
              <p className="text-muted">{t("failed")}</p>
            ) : passes!.length === 0 ? (
              <p>{t("passesNone")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {passes!.slice(0, 6).map((pass) => (
                  <li key={`${pass.id} ${pass.start}`} className="flex items-center justify-between gap-3 py-2">
                    <div>
                      <p className="font-bold">
                        <bdi>{clockText.format(pass.start)}</bdi>
                      </p>
                      <p className="text-sm">
                        {passerName(pass)}
                        {DOT}
                        {t("minutes", { count: Math.max(1, Math.round((pass.end - pass.start) / 60_000)) })}
                      </p>
                      <p className="text-sm text-muted">
                        {t("passFromTo", { from: tWind(windOf(azimuthOf(pass.startDirection))), to: tWind(windOf(azimuthOf(pass.endDirection))) })}
                      </p>
                    </div>
                    {canDraw && (
                      <button type="button" onClick={() => watch(pass)} className={button}>
                        {t("watch")}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
        {isCameraRefused && (
          <p role="status" className="w-64 rounded-sm bg-night/90 p-2 text-sm text-muted">
            {t("camera.failed")}
          </p>
        )}
        {phone === "failed" && (
          <p role="status" className="w-64 rounded-sm bg-night/90 p-2 text-sm text-muted">
            {t("phone.failed")}
          </p>
        )}
        {canDraw && (
          <Tool className="hidden pointer-coarse:inline-flex" label={camera.stream ? t("camera.stop") : t("camera.start")} pressed={camera.stream !== null} onClick={() => toggleCamera()}>
            <Icon name="camera" />
          </Tool>
        )}
        {canDraw && !camera.stream && (
          <Tool className="hidden pointer-coarse:inline-flex" label={phone === "on" ? t("phone.stop") : t("phone.start")} pressed={phone === "on"} onClick={togglePhone}>
            <Icon name="phone" />
          </Tool>
        )}
        <Tool label={t("passesTitle")} expanded={open === "passes"} onClick={() => setOpen(open === "passes" ? null : "passes")}>
          <Icon name="passes" />
        </Tool>
        <Tool
          label={t("modes.eye")}
          pressed={onlyEyes}
          onClick={() => {
            if (!onlyEyes) choose(null);
            setOnlyEyes(!onlyEyes);
          }}
        >
          <EyeIcon isOpen />
        </Tool>
        <button
          type="button"
          aria-expanded={open === "time"}
          onClick={() => setOpen(open === "time" ? null : "time")}
          className={`${button} min-h-11 gap-2 font-bold aria-expanded:border-signal`}
        >
          <Icon name="time" />
          <span className="sr-only">{t("time.label")} </span>
          {now !== null && <bdi className="tabular-nums">{clockText.format(now)}</bdi>}
        </button>
      </div>
    </div>
  );
}

const button =
  "inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-sm border border-muted bg-night/80 px-3 text-sm hover:border-ink disabled:cursor-default disabled:border-line disabled:text-muted";

/** A round-the-corner control: only a picture on a phone, with its name beside it where there is room. */
function Tool({ label, pressed, expanded, onClick, className = "inline-flex", children }: { label: string; pressed?: boolean; expanded?: boolean; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-expanded={expanded}
      onClick={onClick}
      className={`${className} min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-sm border border-muted bg-night/80 px-3 text-sm hover:border-ink aria-expanded:border-signal aria-pressed:border-signal aria-pressed:bg-signal aria-pressed:text-night`}
    >
      {children}
      <span className="max-md:sr-only">{label}</span>
    </button>
  );
}

function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useTranslations("sky");
  return (
    <section aria-label={title} className="max-h-[50svh] w-80 max-w-full overflow-y-auto rounded-sm border border-line bg-night/95 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t("close")} className="-m-2 grid size-11 cursor-pointer place-items-center hover:text-signal">
          <Icon name="close" />
        </button>
      </div>
      {children}
    </section>
  );
}

/** Whether the visitor can see the chosen thing with their own eyes, and where to look. `name` is for what has no page. */
function Seen({ target, place, at, track, passes, name, onClose, onFind, onStep }: { target: Target; place: Place; at: number | null; track: Track | null; passes: Pass[] | null; name: string | null; onClose: (() => void) | null; onFind: (() => void) | null; onStep: ((by: 1 | -1) => void) | null }) {
  const t = useTranslations("sky");
  const tWind = useTranslations("look.winds");
  const locale = useLocale();
  if (at === null) return null;
  const when = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-nu-latn" : "en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" });
  const frame = frameAt(place, new Date(at));
  let title = name;
  let status = "";
  let where: { azimuth: number; elevation: number } | null = null;
  let next: Pass | undefined;
  /** How far the signal comes, and how long it takes at the speed of light. */
  let signal: { km: number; ms: number } | null = null;
  if (target.kind === "belt") {
    where = look(place.lat, place.lon, target.position);
    status = where.elevation > 0 ? t("status.belt") : t("status.below");
  } else if (target.kind === "passer") {
    const position = track?.seenAt(frame, place);
    if (!track || !position) status = t("noPlace");
    else {
      const sun = sunDirection(frame);
      const visibility = visibilityOf(track, sight(track, position, sun), elevationOf(sun));
      where = { azimuth: azimuthOf(position), elevation: elevationOf(position) };
      const km = lengthOf(position);
      if (onStep) signal = { km, ms: km / 299.792458 };
      // Nobody looks for these with the eye; what counts is what the phone hears.
      status = onStep ? "" : t(`status.${visibility}`);
      if (visibility !== "visible") next = passes?.find((pass) => pass.id === track.id && pass.start > at);
    }
  } else {
    const heavens = heavensAt(frame);
    const planet = heavens.planets.find((one) => one.name === target.name);
    const direction = planet?.direction ?? heavens.moon.direction;
    const sunHeight = elevationOf(heavens.sun);
    title = t(`planets.${target.name}`);
    where = { azimuth: azimuthOf(direction), elevation: elevationOf(direction) };
    const isOut = !planet || sunHeight < (planet.magnitude < -1.5 ? -3 : -9);
    status = t(where.elevation <= 0 ? "status.worldBelow" : isOut ? "status.worldVisible" : "status.worldDay");
  }
  return (
    <aside aria-label={title ?? t("title")} className="pointer-events-auto flex max-w-lg items-start gap-3 rounded-sm border border-line bg-night/88 px-4 py-2 text-sm">
      <div>
        {title && (
          <h2 className="text-base font-bold">
            <bdi>{title}</bdi>
          </h2>
        )}
        {status && <p>{status}</p>}
        {next && <p className="text-signal">{t("nextPass", { time: isolate(when.format(next.start)) })}</p>}
        {where && where.elevation > 0 && (
          <p className="text-muted">
            {tWind(windOf(where.azimuth))}
            {DOT}
            {t("aboveHorizon", { height: isolate(formatAngle(where.elevation, 0)) })}
          </p>
        )}
        {onFind && where && where.elevation > 0 && (
          <button type="button" onClick={onFind} className={`${button} mt-2 hidden gap-2 pointer-coarse:inline-flex`}>
            <Icon name="camera" />
            {t("camera.find")}
          </button>
        )}
        {onStep && signal && (
          <>
            <p className="text-muted">{t("signals.one", { km: isolate(Math.round(signal.km).toLocaleString("en")), ms: isolate(signal.ms.toFixed(0)) })}</p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => onStep(-1)} className={button}>
                {t("signals.previous")}
              </button>
              <button type="button" onClick={() => onStep(1)} className={button}>
                {t("signals.next")}
              </button>
            </div>
          </>
        )}
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label={t("close")} className="-me-3 -my-1 grid size-11 shrink-0 cursor-pointer place-items-center hover:text-signal">
          <Icon name="close" />
        </button>
      )}
    </aside>
  );
}
