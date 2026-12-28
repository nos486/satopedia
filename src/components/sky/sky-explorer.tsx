"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { direction as directionOfLocale, type Locale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { formatAngle, formatPercent, formatPosition, isolate, localName, windOf } from "@/lib/format";
import { look } from "@/lib/look";
import { groupByPosition } from "@/lib/satellites";
import { azimuthOf, elevationOf } from "@/lib/sky/directions";
import { frameAt, heavensAt, sunDirection } from "@/lib/sky/heavens";
import { famousName, isRocketStage } from "@/lib/sky/names";
import { sight, tracksFrom, visibilityOf, visiblePasses, type Pass, type Sighting, type Track, type Visibility } from "@/lib/sky/passers";
import { phoneDirection } from "@/lib/sky/phone";
import { modelFor } from "@/models/catalog";
import { useSavedPlace, type Place } from "@/state/observer";
import { useSatellites } from "@/state/satellites";
import { useSkyData } from "@/state/sky";
import { CityPicker, usePlaceName } from "../city-picker";
import { SceneErrorBoundary, useWebGl } from "../scene/scene-frame";
import { useReducedMotion } from "../scene/use-reduced-motion";
import { Choice, Ltr, Slider, styles } from "../ui";
import { atSpeed, isLive, liveClock, startAt, timeOf, type Clock } from "./clock";
import { Eyelids } from "./eyelids";
import { SkyMap } from "./sky-map";
import { type Layer, type Settings, type SkyView, type Target } from "./view";

/** The models come with three.js, which only a visitor with 3D downloads. */
const craftModel = (craft: Parameters<typeof modelFor>[0]) => import("./models").then((module) => module.craftModel(craft));
const Scene = lazy(() => import("./sky-scene"));

const TEHRAN: Place = { nameEn: "Tehran", nameFa: "تهران", country: "IR", lat: 35.6892, lon: 51.389 };
const LAYERS: readonly Layer[] = ["belt", "passers", "stars", "names"];
const HOUR = 3_600_000;
const DOT = " · ";
const PASS_HOURS = 72;
/** How fast the time goes when the visitor lets it run. */
const FAST = 60;
const WATCHING = 8;

type Seen = Sighting & { track: Track; visibility: Visibility };

/** Every satellite over a place at one moment, those the eye can see first. */
function satellitesOver(tracks: readonly Track[], place: Place, at: number): { sunHeight: number; seen: Seen[] } {
  const frame = frameAt(place, new Date(at));
  const sun = sunDirection(frame);
  const sunHeight = elevationOf(sun);
  const order: Visibility[] = ["visible", "low", "inShadow", "brightSky", "faint", "below"];
  const seen = tracks
    .flatMap((track) => {
      const position = track.seenAt(frame, place);
      if (!position || position[1] <= 0) return [];
      const one = sight(track, position, sun);
      return [{ ...one, track, visibility: visibilityOf(track, one, sunHeight) }];
    })
    .sort((a, b) => order.indexOf(a.visibility) - order.indexOf(b.visibility) || b.elevation - a.elevation);
  return { sunHeight, seen };
}

export function SkyExplorer() {
  const t = useTranslations("sky");
  const tWind = useTranslations("look.winds");
  const tScene = useTranslations("scene");
  const locale = useLocale() as Locale;
  const wantedSlug = useSearchParams().get("sat");
  const saved = useSavedPlace();
  const place = saved ?? TEHRAN;
  const placeName = usePlaceName()(place);
  const list = useSatellites();
  const sky = useSkyData();
  const webGl = useWebGl();
  const still = useReducedMotion();
  const [hasFailed, setHasFailed] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isChoosing, setIsChoosing] = useState(false);
  const [mode, setMode] = useState<"drawn" | "eye">("drawn");
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ belt: true, passers: true, stars: true, names: true });
  const [target, setTarget] = useState<Target | null>(null);
  const [isWide, setIsWide] = useState(true);
  const [phone, setPhone] = useState<"off" | "on" | "failed">("off");
  const [hasTurned, setHasTurned] = useState(false);

  const section = useRef<HTMLElement>(null);
  const viewRef = useRef<SkyView | null>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<Clock>({ shown: 0, since: 0, speed: 1 });
  const [now, setNow] = useState<number | null>(null);
  const [speed, setSpeed] = useState(1);
  const hasLoaded = now !== null;

  const setClock = useCallback((clock: Clock) => {
    clockRef.current = clock;
    setSpeed(clock.speed);
    setNow(timeOf(clock));
  }, []);
  // The time is only known in the browser. The page follows the clock once a second; the scene reads it itself.
  useEffect(() => {
    if (clockRef.current.since === 0) clockRef.current = liveClock();
    const tick = () => setNow(timeOf(clockRef.current));
    const first = setTimeout(tick);
    const timer = setInterval(tick, speed === 1 ? 1000 : 250);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [speed]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 48rem)");
    const follow = () => setIsWide(media.matches);
    follow();
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  const tracks = useMemo(() => (sky.state === "ready" ? tracksFrom(sky.data) : []), [sky]);
  const groups = useMemo(
    () => (list.state === "ready" ? groupByPosition(list.satellites.filter((s) => s.status !== "retired")) : []),
    [list],
  );
  const positions = useMemo(() => groups.map(({ position, satellites }) => ({ position, count: satellites.length })), [groups]);

  // Someone who comes from a satellite's page or from the globe starts at that satellite.
  const cameFor = useRef(wantedSlug);
  useEffect(() => {
    if (!cameFor.current || !isReady) return;
    const position = groups.find(({ satellites }) => satellites.some((s) => s.slug === cameFor.current))?.position;
    const id = sky.state === "ready" ? Object.entries(sky.data.pages).find(([, page]) => page.slug === cameFor.current)?.[0] : undefined;
    if (position === undefined && id === undefined) return;
    cameFor.current = null;
    // After the eye has opened, or the visitor would miss the way there.
    const timer = setTimeout(() => setTarget(position !== undefined ? { kind: "belt", position } : { kind: "passer", id: Number(id) }), still ? 0 : 2600);
    return () => clearTimeout(timer);
  }, [groups, sky, isReady, still]);

  const passerName = useCallback(
    (track: Pick<Track, "id" | "name">) => {
      const famous = famousName(track.id);
      return famous ? t(`famous.${famous}`) : track.name;
    },
    [t],
  );
  const drawn = mode === "drawn";
  const isRtl = directionOfLocale[locale] === "rtl";
  const pages = sky.state === "ready" ? sky.data.pages : null;

  const settings = useMemo<Settings>(
    () => ({
      place,
      positions,
      tracks,
      drawn,
      layers,
      target,
      still,
      card: !isWide ? "bottom" : isRtl ? "left" : "right",
      loadModel: (chosen) => {
        if (chosen.kind === "world") return null;
        if (chosen.kind === "belt") {
          const first = groups.find(({ position }) => position === chosen.position)?.satellites[0];
          return first ? craftModel({ nameEn: first.nameEn, purpose: first.purpose }) : null;
        }
        const track = tracks.find(({ id }) => id === chosen.id);
        return track ? craftModel({ nameEn: track.name, noradId: track.id, purpose: pages?.[track.id]?.purpose ?? null }) : null;
      },
      text: {
        wind: (azimuth) => tWind(windOf(azimuth)),
        star: (name) => t(`stars.${name}`),
        figure: (name) => t(`figures.${name}`),
        world: (name) => t(`planets.${name}`),
        passer: passerName,
        position: (position) => {
          const here = groups.find((group) => group.position === position)?.satellites ?? [];
          const name = here[0] ? localName(here[0], locale) : formatPosition(position);
          return here.length > 1 ? `${name} +${here.length - 1}` : name;
        },
      },
    }),
    [place, positions, tracks, drawn, layers, target, still, isWide, isRtl, groups, pages, t, tWind, passerName, locale],
  );

  // What the lists say changes slowly, so it is worked out every few seconds of the time shown.
  const moment = now === null ? null : Math.floor(now / (speed === 1 ? 5000 : 30_000)) * (speed === 1 ? 5000 : 30_000);
  const over = useMemo(() => (moment === null ? null : satellitesOver(tracks, place, moment)), [tracks, place, moment]);
  const passes = usePasses(tracks, place);

  function choose(next: Target | null) {
    setTarget(next);
    setHasTurned(true);
    if (phone === "on") setPhone("off");
  }

  function watch(pass: Pass) {
    setClock(startAt(pass.start - 20_000, WATCHING));
    choose({ kind: "passer", id: pass.id });
    section.current?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  }

  function goToTonight() {
    for (let at = Math.ceil(timeOf(clockRef.current) / 600_000) * 600_000, k = 0; k < 144; k++, at += 600_000) {
      if (elevationOf(sunDirection(frameAt(place, new Date(at)))) < -14) return setClock(startAt(at));
    }
  }

  usePhone(phone === "on", viewRef, () => setPhone("failed"));
  async function togglePhone() {
    if (phone === "on") return setPhone("off");
    // Phones by Apple ask the visitor first.
    const event = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    const answer = event?.requestPermission ? await event.requestPermission().catch(() => "denied") : "granted";
    setTarget(null);
    setHasTurned(true);
    setPhone(event && answer === "granted" ? "on" : "failed");
  }

  const canDraw = webGl === true && !hasFailed;
  const clockText = useMemo(
    () => new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-nu-latn" : "en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" }),
    [locale],
  );
  const sunHeight = over?.sunHeight ?? null;
  const visibleCount = over?.seen.filter(({ visibility }) => visibility === "visible").length ?? 0;
  const beltCount = groups.filter(({ position }) => look(place.lat, place.lon, position).elevation > 0).length;
  const live = now !== null && isLive(clockRef.current);
  // Hours ahead of the real time, for the slider.
  const ahead = now === null ? 0 : Math.min(24, Math.max(0, (now - Date.now()) / HOUR));

  const controls = (
    <>
      <div role="group" aria-label={t("layers.label")} className="flex gap-2 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none] md:flex-wrap">
        {LAYERS.map((layer) => (
          <button
            key={layer}
            type="button"
            aria-pressed={layers[layer]}
            onClick={() => setLayers({ ...layers, [layer]: !layers[layer] })}
            className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-sm border border-muted bg-night/70 px-3 text-sm text-muted hover:border-ink aria-pressed:border-signal aria-pressed:text-ink"
          >
            <EyeIcon isOpen={layers[layer]} />
            {t(`layers.${layer}`)}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <>
      <section
        ref={section}
        aria-labelledby="sky-title"
        className="relative ms-[calc(50%-50vw)] -mt-8 flex h-[calc(100svh-7.5rem)] min-h-[36rem] w-screen flex-col justify-between overflow-hidden bg-night sm:-mt-12 md:h-[calc(100svh-4.5rem)]"
      >
        {canDraw ? (
          <SceneSurface viewRef={viewRef} label={t("sceneLabel", { place: placeName })} onPick={choose} onTurn={() => setHasTurned(true)} onDrag={() => phone === "on" && setPhone("off")}>
            <SceneErrorBoundary fallback={null} onFail={() => setHasFailed(true)}>
              <Suspense fallback={null}>
                {hasLoaded && (
                  <Scene settings={settings} clockRef={clockRef} viewRef={viewRef} labelsRef={labelsRef} onReady={() => setIsReady(true)} />
                )}
              </Suspense>
            </SceneErrorBoundary>
            <div ref={labelsRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
            <Eyelids isOpen={isReady} still={still} />
          </SceneSurface>
        ) : (
          webGl === false || hasFailed ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 pt-28 pb-60 md:pt-20 md:pb-32">
              <p className="text-sm text-muted">{tScene("noWebGl")}</p>
              {now !== null && <SkyMap place={place} at={now} tracks={tracks} positions={positions} layers={layers} drawn={drawn} />}
            </div>
          ) : null
        )}

        <div className="pointer-events-none relative z-10 flex flex-wrap items-start justify-between gap-3 bg-linear-to-b from-night/85 to-transparent px-4 pt-4 pb-10 sm:px-6">
          <div className="pointer-events-auto max-w-full">
            <h1 id="sky-title" className="text-lg font-bold sm:text-2xl">
              {t("title")}
            </h1>
            <button
              type="button"
              aria-expanded={isChoosing}
              onClick={() => setIsChoosing(!isChoosing)}
              className="mt-1 inline-flex min-h-10 cursor-pointer items-center gap-2 text-signal underline underline-offset-4 hover:text-ink"
            >
              <bdi>{saved ? placeName : t("example")}</bdi>
              <span className="text-sm">{isChoosing ? t("done") : t("changeCity")}</span>
            </button>
            {mode === "eye" && sunHeight !== null && !target && !isChoosing && (
              <p role="status" className="mt-2 max-w-sm">
                {t(`eyeNote.${sunHeight > -1 ? "day" : sunHeight > -12 ? "twilight" : "night"}`)}{" "}
                {sky.state === "ready" && t("eyeNote.satellites", { count: visibleCount, shown: String(visibleCount) })}
              </p>
            )}
            {isChoosing && (
              <div className="mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-sm border border-line bg-night/95 p-4">
                <CityPicker />
              </div>
            )}
          </div>
          <Choice
            className="pointer-events-auto"
            legend={t("mode")}
            hideLegend
            name="sky-mode"
            value={mode}
            onChange={(next) => {
              setMode(next);
              if (next === "eye") setTarget(null);
            }}
            options={(["drawn", "eye"] as const).map((value) => ({ value, label: t(`modes.${value}`) }))}
          />
        </div>

        {target && (
          <TargetCard
            target={target}
            place={place}
            at={now}
            groups={groups}
            tracks={tracks}
            pages={pages}
            passes={passes}
            passerName={passerName}
            onClose={() => setTarget(null)}
          />
        )}

        <div className="pointer-events-none relative z-10 mt-auto bg-linear-to-t from-night/95 via-night/55 to-transparent px-4 pt-10 pb-4 sm:px-6">
          {canDraw && !hasTurned && !target && <p className="mb-3 text-muted">{t("hint")}</p>}
          <div className="pointer-events-auto flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className={target ? "max-md:hidden" : ""}>
              {drawn ? controls : null}
              {canDraw && <PhoneButton state={phone} onToggle={togglePhone} />}
            </div>
            <div className="w-full md:max-w-md">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <p className="text-lg font-bold">
                  <span className="sr-only">{t("time.label")} </span>
                  {now === null ? null : <bdi className="tabular-nums">{clockText.format(now)}</bdi>}
                </p>
                <span className="text-sm text-muted">{t("time.deviceClock")}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="grow [&_span]:sr-only">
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
                </div>
                <button type="button" disabled={live} onClick={() => setClock(liveClock())} className={small}>
                  {t("time.live")}
                </button>
                <button type="button" onClick={() => setClock(atSpeed(clockRef.current, speed === 1 ? FAST : 1))} className={small}>
                  {speed === 1 ? t("time.fast") : t("time.normal")}
                </button>
                {sunHeight !== null && sunHeight > -8 && (
                  <button type="button" onClick={goToTonight} className={small}>
                    {t("time.tonight")}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-12 grid gap-x-12 gap-y-14 lg:grid-cols-2">
        <section aria-labelledby="passes-title">
          <h2 id="passes-title" className="text-2xl font-bold">
            {t("passesTitle")}
          </h2>
          <p className="mt-2 max-w-prose text-muted">{t("passesIntro", { place: placeName })}</p>
          {sky.state === "loading" ? (
            <p className="mt-4 text-muted">{t("loading")}</p>
          ) : sky.state === "failed" || tracks.length === 0 ? (
            <p className="mt-4 text-muted">{t("failed")}</p>
          ) : passes === null ? (
            <p className="mt-4 text-muted">{t("passesLoading")}</p>
          ) : passes.length === 0 ? (
            <p className="mt-4">{t("passesNone")}</p>
          ) : (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {passes.slice(0, 8).map((pass) => (
                <li key={`${pass.id} ${pass.start}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                  <div>
                    <p className="text-lg font-bold">
                      <bdi>{clockText.format(pass.start)}</bdi>
                    </p>
                    <p>
                      {passerName(pass)}
                      {DOT}
                      {t("minutes", { count: Math.max(1, Math.round((pass.end - pass.start) / 60_000)) })}
                    </p>
                    <p className="text-sm text-muted">
                      {t("passFromTo", {
                        from: tWind(windOf(azimuthOf(pass.startDirection))),
                        to: tWind(windOf(azimuthOf(pass.endDirection))),
                      })}
                      {DOT}
                      {t("passHighest", { height: isolate(formatAngle(pass.elevation, 0)) })}
                    </p>
                  </div>
                  {canDraw && (
                    <button type="button" onClick={() => watch(pass)} className={styles.secondary}>
                      {t("watch")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="now-title">
          <h2 id="now-title" className="text-2xl font-bold">
            {t("nowTitle", { place: placeName })}
          </h2>
          <p className="mt-2 text-muted">
            {t("beltCount", { count: beltCount, shown: String(beltCount) })}
          </p>
          {sky.state === "ready" && over && (
            <>
              {over.seen.length === 0 ? (
                <p className="mt-4">{t("nowEmpty")}</p>
              ) : (
                <ul className="mt-4 divide-y divide-line border-y border-line">
                  {over.seen.slice(0, 8).map(({ track, visibility, elevation, position }) => (
                    <li key={track.id}>
                      <button
                        type="button"
                        onClick={() => {
                          choose({ kind: "passer", id: track.id });
                          section.current?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
                        }}
                        className="flex w-full cursor-pointer flex-wrap justify-between gap-x-6 py-3 text-start hover:text-signal"
                      >
                        <bdi className="font-bold">{passerName(track)}</bdi>
                        <span className="text-muted">
                          {t(`badge.${visibility}`)}
                          {DOT}
                          <Ltr>{formatAngle(elevation, 0)}</Ltr> {tWind(windOf(azimuthOf(position)))}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 max-w-prose text-sm text-muted">{t(tracks.length > 1 ? "nowNote" : "nowStationOnly")}</p>
            </>
          )}
        </section>

        <section aria-labelledby="truth-title" className="lg:col-span-2">
          <h2 id="truth-title" className="text-2xl font-bold">
            {t("truthTitle")}
          </h2>
          <ul className="mt-4 max-w-prose list-disc space-y-2 ps-5">
            {(["real", "drawn", "weather", "privacy"] as const).map((key) => (
              <li key={key}>{t(`truth.${key}`)}</li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

const small =
  "inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-sm border border-muted bg-night/70 px-3 text-sm hover:border-ink disabled:cursor-default disabled:border-line disabled:text-muted";

function EyeIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className="size-4 fill-none stroke-current" strokeWidth="1.6">
      <path d={isOpen ? "M1.5 10S4.500 4.500 10 4.500 18.500 10 18.500 10 15.500 15.500 10 15.500 1.500 10 1.500 10z" : "M1.500 9S4.500 13.500 10 13.500 18.500 9 18.500 9M4 12.500l-1.500 2M10 13.500V16M16 12.500l1.500 2"} />
      {isOpen && <circle cx="10" cy="10" r="2.500" className="fill-current" />}
    </svg>
  );
}

/** The visible passes of the best-known satellites. One satellite at a time, so that the page never stops. */
function usePasses(tracks: readonly Track[], place: Place): Pass[] | null {
  const [found, setFound] = useState<{ tracks: readonly Track[]; place: Place; passes: Pass[] } | null>(null);
  useEffect(() => {
    const known = tracks.filter(({ id }) => famousName(id));
    let passes: Pass[] = [];
    let timer: ReturnType<typeof setTimeout>;
    const next = (index: number) => {
      const track = known[index];
      if (!track) return setFound({ tracks, place, passes });
      passes = [...passes, ...visiblePasses(track, place, Date.now(), PASS_HOURS)].sort((a, b) => a.start - b.start);
      timer = setTimeout(() => next(index + 1), 30);
    };
    // The first pictures of the scene come first.
    timer = setTimeout(() => next(0), 600);
    return () => clearTimeout(timer);
  }, [tracks, place]);
  return found && found.tracks === tracks && found.place === place ? found.passes : null;
}

/** Turns the view with the phone while `isOn`. */
function usePhone(isOn: boolean, viewRef: React.RefObject<SkyView | null>, onFail: () => void) {
  const fail = useRef(onFail);
  useEffect(() => void (fail.current = onFail));
  useEffect(() => {
    if (!isOn) return;
    let hasAngles = false;
    const follow = (event: DeviceOrientationEvent) => {
      const heading = (event as { webkitCompassHeading?: number }).webkitCompassHeading;
      const { beta, gamma } = event;
      const alpha = heading === undefined ? (event.absolute ? event.alpha : null) : 360 - heading;
      if (alpha === null || beta === null || gamma === null) return;
      hasAngles = true;
      const direction = phoneDirection(alpha, beta, gamma);
      viewRef.current?.point(azimuthOf(direction), elevationOf(direction));
    };
    const name = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(name as "deviceorientation", follow);
    const timer = setTimeout(() => !hasAngles && fail.current(), 2500);
    return () => {
      window.removeEventListener(name as "deviceorientation", follow);
      clearTimeout(timer);
    };
  }, [isOn, viewRef]);
}

function PhoneButton({ state, onToggle }: { state: "off" | "on" | "failed"; onToggle: () => void }) {
  const t = useTranslations("sky.phone");
  return (
    <div className="mt-2 hidden pointer-coarse:block">
      <button type="button" aria-pressed={state === "on"} onClick={onToggle} className={`${small} aria-pressed:border-signal`}>
        {state === "on" ? t("stop") : t("start")}
      </button>
      {state !== "off" && (
        <p role="status" className="mt-1 text-sm text-muted">
          {state === "on" ? t("hint") : t("failed")}
        </p>
      )}
    </div>
  );
}

/** Takes the visitor's drags, taps, wheel and keys, and passes them on to the scene. */
function SceneSurface({
  viewRef,
  label,
  onPick,
  onTurn,
  onDrag,
  children,
}: {
  viewRef: React.RefObject<SkyView | null>;
  label: string;
  onPick: (target: Target | null) => void;
  onTurn: () => void;
  onDrag: () => void;
  children: React.ReactNode;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  useEffect(() => {
    // The wheel moves closer only with a modifier or a pinch, so that the page itself can still be scrolled.
    const element = surface.current!;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) return;
      event.preventDefault();
      viewRef.current?.zoom(Math.exp(event.deltaY * 0.004));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [viewRef]);

  const at = (event: PointerEvent) => {
    const box = surface.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  function onPointerMove(event: PointerEvent) {
    const before = pointers.current.get(event.pointerId);
    const here = at(event);
    if (!before) {
      if (event.pointerType === "mouse") surface.current!.style.cursor = viewRef.current?.pick(here.x, here.y) ? "pointer" : "grab";
      return;
    }
    if (pointers.current.size === 2) {
      const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)![1];
      const [was, is] = [before, here].map((p) => Math.hypot(p.x - other.x, p.y - other.y)) as [number, number];
      if (is > 0) viewRef.current?.zoom(was / is);
      moved.current += 10;
    } else {
      moved.current += Math.hypot(here.x - before.x, here.y - before.y);
      if (moved.current > 6) {
        onDrag();
        onTurn();
        viewRef.current?.drag(here.x - before.x, here.y - before.y);
      }
    }
    pointers.current.set(event.pointerId, here);
  }
  function onKeyDown(event: KeyboardEvent) {
    const view = viewRef.current;
    const turns: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] };
    const turn = turns[event.key];
    if (turn) view?.turn(...turn);
    else if (event.key === "+" || event.key === "=") view?.zoom(0.85);
    else if (event.key === "-") view?.zoom(1.18);
    else if (event.key === "Escape") onPick(null);
    else return;
    event.preventDefault();
    onTurn();
  }

  return (
    <div
      ref={surface}
      role="application"
      aria-label={label}
      tabIndex={0}
      className="absolute inset-0 cursor-grab touch-none select-none focus-visible:-outline-offset-4 active:cursor-grabbing"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pointers.current.set(event.pointerId, at(event));
        if (pointers.current.size === 1) moved.current = 0;
      }}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => {
        const here = at(event);
        pointers.current.delete(event.pointerId);
        if (moved.current > 6) return;
        const picked = viewRef.current?.pick(here.x, here.y);
        if (picked) onPick(picked);
      }}
      onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  );
}

function TargetCard({
  target,
  place,
  at,
  groups,
  tracks,
  pages,
  passes,
  passerName,
  onClose,
}: {
  target: Target;
  place: Place;
  at: number | null;
  groups: ReturnType<typeof groupByPosition<import("@/lib/satellites").SatelliteSummary>>;
  tracks: readonly Track[];
  pages: Record<string, { slug: string; purpose: string | null }> | null;
  passes: Pass[] | null;
  passerName: (track: Pick<Track, "id" | "name">) => string;
  onClose: () => void;
}) {
  const t = useTranslations("sky");
  const tWind = useTranslations("look.winds");
  const locale = useLocale();
  const when = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-nu-latn" : "en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" });
  if (at === null) return null;

  let name = "";
  let kind = "";
  let status = "";
  let slug: string | undefined;
  let azimuth = 0;
  let elevation = 0;
  let rangeKm: number | null = null;
  let magnitude: number | null = null;
  let others: { slug: string; name: string }[] = [];
  let next: Pass | undefined;
  let fit: ReturnType<typeof modelFor>["fit"] | null = null;

  const frame = frameAt(place, new Date(at));
  if (target.kind === "belt") {
    const here = groups.find(({ position }) => position === target.position)?.satellites ?? [];
    name = here[0] ? localName(here[0], locale) : formatPosition(target.position);
    slug = here[0]?.slug;
    others = here.slice(1).map((s) => ({ slug: s.slug, name: localName(s, locale) }));
    if (here[0]) ({ fit } = modelFor({ nameEn: here[0].nameEn, purpose: here[0].purpose }));
    kind = t("kinds.belt", { position: isolate(formatPosition(target.position)) });
    ({ azimuth, elevation, rangeKm } = look(place.lat, place.lon, target.position));
    status = elevation > 0 ? t("status.belt") : t("status.below");
  } else if (target.kind === "passer") {
    const track = tracks.find(({ id }) => id === target.id);
    if (!track) return null;
    name = passerName(track);
    slug = pages?.[track.id]?.slug;
    const famous = famousName(track.id);
    kind = t(`kinds.${famous === "hubble" ? "telescope" : famous ? "station" : isRocketStage(track.name) ? "rocket" : "satellite"}`);
    ({ fit } = modelFor({ nameEn: track.name, noradId: track.id, purpose: pages?.[track.id]?.purpose ?? null }));
    const position = track.seenAt(frame, place);
    if (position) {
      const sun = sunDirection(frame);
      const seen = sight(track, position, sun);
      const visibility = visibilityOf(track, seen, elevationOf(sun));
      status = t(`status.${visibility}`);
      ({ elevation, rangeKm, magnitude } = seen);
      azimuth = azimuthOf(position);
      if (visibility !== "visible") next = passes?.find((pass) => pass.id === track.id && pass.start > at);
    }
  } else {
    const heavens = heavensAt(frame);
    const planet = heavens.planets.find((one) => one.name === target.name);
    const direction = planet?.direction ?? heavens.moon.direction;
    name = t(`planets.${target.name}`);
    kind = planet ? t("kinds.planet") : t("kinds.moon", { lit: isolate(formatPercent(heavens.moon.lit)) });
    [azimuth, elevation, magnitude] = [azimuthOf(direction), elevationOf(direction), planet?.magnitude ?? null];
    const sunHeight = elevationOf(heavens.sun);
    // Venus and Jupiter come out soon after sunset; the Moon can be seen by day.
    const isOut = !planet || sunHeight < (planet.magnitude < -1.5 ? -3 : -9);
    status = t(elevation <= 0 ? "status.worldBelow" : isOut ? "status.worldVisible" : "status.worldDay");
  }

  const facts: [string, string, string?][] = [
    [t("direction"), formatAngle(azimuth, 0), tWind(windOf(azimuth))],
    [t("height"), formatAngle(elevation, 0)],
    ...(rangeKm === null ? [] : ([[t("distance"), `${Math.round(rangeKm).toLocaleString("en-US")} km`]] as [string, string][])),
    ...(magnitude === null ? [] : ([[t("brightness"), t("magnitude", { value: isolate(magnitude.toFixed(1).replace("-", "−")) })]] as [string, string][])),
  ];

  return (
    <aside
      aria-label={name}
      className="absolute inset-x-3 bottom-28 z-20 max-h-[40%] overflow-y-auto rounded-sm border border-line bg-night/88 p-4 md:inset-x-auto md:end-6 md:top-24 md:bottom-auto md:max-h-[calc(100%-15rem)] md:w-80"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl leading-snug font-bold">
            <bdi>{name}</bdi>
          </h2>
          <p className="text-sm text-muted">{kind}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t("close")} className="-m-2 grid size-11 shrink-0 cursor-pointer place-items-center hover:text-signal">
          <svg viewBox="0 0 16 16" aria-hidden className="size-4 stroke-current" strokeWidth="2">
            <path d="M2 2l12 12M14 2L2 14" />
          </svg>
        </button>
      </div>
      <p className="mt-3">{status}</p>
      {next && <p className="mt-2 text-signal">{t("nextPass", { time: isolate(when.format(next.start)) })}</p>}
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {facts.map(([label, value, more]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-bold">
              <bdi className="tabular-nums">{value}</bdi> {more && <span className="font-normal">{more}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {slug && (
        <Link href={`/satellites/${slug}`} className={`${styles.link} mt-3 inline-block py-1`}>
          {t("page")}
        </Link>
      )}
      {others.length > 0 && (
        <>
          <h3 className="mt-3 text-sm text-muted">{t("alsoHere")}</h3>
          <ul className="flex flex-wrap gap-x-4">
            {others.map((one) => (
              <li key={one.slug}>
                <Link href={`/satellites/${one.slug}`} className={`${styles.link} inline-block py-1`}>
                  <bdi>{one.name}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-3 text-sm text-muted">{fit && `${t(`fit.${fit}`)} `}{t("enlarged")}</p>
    </aside>
  );
}
