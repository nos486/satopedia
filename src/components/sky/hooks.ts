import { useCallback, useEffect, useRef, useState } from "react";
import { elevationOf } from "@/lib/sky/directions";
import { frameAt, sunDirection } from "@/lib/sky/heavens";
import { famousName } from "@/lib/sky/names";
import { sight, visibilityOf, visiblePasses, type Pass, type Sighting, type Track, type Visibility } from "@/lib/sky/passers";
import { compassError, heldPhone } from "@/lib/sky/phone";
import { above, STEP_MS, type Swarm } from "@/lib/sky/swarm";
import type { Place } from "@/state/observer";
import { isLive, liveClock, startAt, timeOf, type Clock } from "./clock";
import type { SkyView } from "./view";

const PASS_HOURS = 72;

type Seen = Sighting & { track: Track; visibility: Visibility };

/** Every satellite over a place at one moment, those the eye can see first. */
export function satellitesOver(tracks: readonly Track[], place: Place, at: number): { sunHeight: number; seen: Seen[] } {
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

/** Low satellites climb about 2 degrees in the half minute between two looks, and the clock can run fast. */
const SOON_UP = -8;

type Over = { swarm: Swarm; place: Place; /** The swarm's indexes of what is up or about to rise. */ near: readonly number[]; /** The highest first. */ up: readonly number[] };

/** Which of thousands of satellites are over a place, looked up again every half minute of the time shown. */
export function useOver(swarm: Swarm | null, place: Place, now: number | null): Over | null {
  const [over, setOver] = useState<Over | null>(null);
  const moment = now === null ? null : Math.floor(now / STEP_MS) * STEP_MS;
  useEffect(() => {
    if (!swarm || moment === null) return;
    let isGone = false;
    void swarm.step(moment).then(({ from }) => {
      if (isGone) return;
      const found = above(from, place, SOON_UP);
      setOver({ swarm, place, near: found.map(({ index }) => index), up: found.filter(({ elevation }) => elevation > 0).map(({ index }) => index) });
    });
    return () => {
      isGone = true;
    };
  }, [swarm, place, moment]);
  return over && over.swarm === swarm && over.place === place ? over : null;
}

const HOUR = 3_600_000;
/** The moment shown, and how many hours it is ahead of the real time, for a slider of one day. */
function read(clock: Clock) {
  const now = timeOf(clock);
  return { now, ahead: Math.min(24, Math.max(0, (now - Date.now()) / HOUR)), live: isLive(clock) };
}

/** The time that the sky shows. The page follows it once a second or faster; the scene reads `clockRef` itself. */
export function useSkyClock() {
  const clockRef = useRef<Clock>({ shown: 0, since: 0, speed: 1 });
  const [shown, setShown] = useState<{ now: number; ahead: number; live: boolean } | null>(null);
  const [speed, setSpeed] = useState(1);
  const setClock = useCallback((clock: Clock) => {
    clockRef.current = clock;
    setSpeed(clock.speed);
    setShown(read(clock));
  }, []);
  // The time is only known in the browser.
  useEffect(() => {
    if (clockRef.current.since === 0) clockRef.current = liveClock();
    const tick = () => setShown(read(clockRef.current));
    const first = setTimeout(tick);
    const timer = setInterval(tick, speed === 1 ? 1000 : 250);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [speed]);
  return { clockRef, now: shown?.now ?? null, ahead: shown?.ahead ?? 0, live: shown?.live ?? false, speed, setClock };
}

/** The next time at which the stars are out over a place, or null where the night stays bright. */
export function nextNight(place: Place, from: number): Clock | null {
  for (let at = Math.ceil(from / 600_000) * 600_000, k = 0; k < 144; k++, at += 600_000) {
    if (elevationOf(sunDirection(frameAt(place, new Date(at)))) < -14) return startAt(at);
  }
  return null;
}

/** The visible passes of the best-known satellites. One satellite at a time, so that the page never stops. */
export function usePasses(tracks: readonly Track[], place: Place): Pass[] | null {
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
export function usePhone(isOn: boolean, { lat, lon }: Place, viewRef: React.RefObject<SkyView | null>, onFail: () => void) {
  const fail = useRef(onFail);
  useEffect(() => void (fail.current = onFail));
  useEffect(() => {
    if (!isOn) return;
    let hasAngles = false;
    // Phones count from the north of the compass, which is 5 degrees off in Tehran and 13 in New York.
    let error = 0;
    void compassError({ lat, lon }, new Date()).then(
      (found) => (error = found),
      () => {},
    );
    const follow = (event: DeviceOrientationEvent) => {
      const heading = (event as { webkitCompassHeading?: number }).webkitCompassHeading;
      const { beta, gamma } = event;
      const alpha = heading === undefined ? (event.absolute ? event.alpha : null) : 360 - heading;
      if (alpha === null || beta === null || gamma === null) return;
      hasAngles = true;
      viewRef.current?.hold(heldPhone(alpha - error, beta, gamma, window.screen.orientation?.angle ?? 0));
    };
    const name = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(name as "deviceorientation", follow);
    const timer = setTimeout(() => !hasAngles && fail.current(), 2500);
    const release = () => viewRef.current?.hold(null);
    return () => {
      release();
      window.removeEventListener(name as "deviceorientation", follow);
      clearTimeout(timer);
    };
  }, [isOn, lat, lon, viewRef]);
}

/** Asks for the phone's sensors, its compass among them, where the visitor has to agree first. */
export async function mayFollowPhone(): Promise<boolean> {
  const event = window.DeviceOrientationEvent as unknown as { requestPermission?: (absolute: boolean) => Promise<string> } | undefined;
  if (!event) return false;
  return !event.requestPermission || (await event.requestPermission(true).catch(() => "denied")) === "granted";
}
