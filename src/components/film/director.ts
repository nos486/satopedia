import { MathUtils } from "three";
import { LANDING, TIMES, type Chapter } from "./chapters";
import type { Frame } from "./film";
import { blendViews, exploreView, isOverGround, landingAt, overview, reachOfZoom, setStage, turnTo, viewAt, type Goal, type Look, type Spot, type Stage, type Turned, type View } from "./shots";
import type { Ring } from "./rings";
import { SWING, type Show } from "./space";

const between = (value: number, low: number, high: number) => MathUtils.smoothstep(value, low, high);
const mix = MathUtils.lerp;
/** Farther than the way from any satellite to the ground, in Earth radii. */
const ARRIVED = 8;

function filmShow(time: number): Show {
  const closing = between(time, TIMES.dive + 1.2, TIMES.signal);
  return {
    layers: 0,
    orbits: 0,
    trail: 0,
    belt: between(time, TIMES.orbit - 1.6, TIMES.orbit) * (1 - 0.6 * closing),
    scale: 0,
    rays: 0,
    fleet: mix(0.4, 0.13, closing),
    hero: 1,
    swing: SWING * between(time, TIMES.dive + 1.4, TIMES.signal + 0.4),
    vertical: MathUtils.clamp((time - TIMES.orbit + 0.6) * 5, 0, ARRIVED),
    horizontal: MathUtils.clamp((time - TIMES.signal - 0.6) * 3.2, 0, ARRIVED),
    width: 2.6 + 2.6 * closing,
    ground: 0,
    dusk: 1,
  };
}

/** A moment of the film as a picture. On a narrow screen the caption needs more room. */
export const filmFrame = (stage: Stage, aspect: number, time: number): Frame => ({
  view: viewAt(stage, aspect, time),
  show: filmShow(time),
  offset: { x: 0, y: aspect < 0.85 ? 0.3 : 0.24 },
});

function exploreShow({ place, satellite, isClose, reach, isBeltShown }: Exploring, isUp: boolean): Show {
  return {
    layers: isClose ? 0.25 : reach === null ? 0.62 : 0.9,
    orbits: 0.9,
    trail: satellite?.heading ? 1 : 0,
    belt: isBeltShown ? 0.9 : 0,
    scale: isClose ? 0.35 : isBeltShown ? 1 : 0,
    rays: place ? (satellite === null ? 1 : 0.45) : 0,
    fleet: isClose ? 0.16 : 0.42,
    hero: satellite === null ? 0 : isClose ? 0.95 : 0.75,
    swing: isClose && isUp ? 0.12 : 0,
    vertical: place && satellite !== null && isUp ? ARRIVED : 0,
    horizontal: 0,
    width: 2.8,
    ground: 1,
    dusk: 0,
  };
}

/** On the way down the orbits stay behind, and only the satellite on the line to the home remains until space ends. */
const landingShow = (from: Show): Show => ({ ...from, ground: 1, dusk: 1, layers: 0, orbits: 0, trail: 0, belt: 0, scale: 0, rays: 0, hero: 0, vertical: 0, swing: 0 });
/** Seconds in which the camera gets onto the way down, or leaves the way up for what the visitor looked at. */
const JOINING = 2.4;
/** The moment of the landing from which the camera only has to look up. */
const ON_ROOF = LANDING.seconds * 0.8;

function blendFrames(from: Frame, to: Frame, amount: number): Frame {
  const show = { ...to.show };
  for (const key of Object.keys(show) as (keyof Show)[]) show[key] = mix(from.show[key], to.show[key], amount);
  // The real ground stays in sight on the whole way down to the city.
  show.ground = Math.max(from.show.ground, to.show.ground);
  return {
    view: blendViews(from.view, to.view, amount),
    show,
    offset: { x: mix(from.offset.x, to.offset.x, amount), y: mix(from.offset.y, to.offset.y, amount) },
  };
}

const moved = (view: View, by: Stage["toGlobe"], turn: Stage["turn"]): View => ({
  eye: by(view.eye),
  focus: by(view.focus),
  up: view.up.clone().applyMatrix4(turn),
  fov: view.fov,
});

const CHAPTER_ENTRY: Record<Chapter, number> = { home: 0, orbit: TIMES.orbit, signal: TIMES.signal };
/** Seconds for each half of the way from one city to another. */
const JOURNEY = 2.6;
const STILL: Turned = { yaw: 0, pitch: 0, zoom: 1 };

export type Exploring = Goal & {
  /** Whether the satellite stands above the horizon of the place. */
  isUp: boolean;
  /** Whether the geostationary layer is one of those that the visitor wants to see. */
  isBeltShown: boolean;
  /** The orbits in the scene. They fade in when others take their place. */
  rings: readonly Ring[];
  offset: Frame["offset"];
};

/**
 * Decides what the camera shows: a moment of the film, the visitor's own look around, or the flight from
 * one to the other. Every change of mind starts from the picture on the screen, so nothing ever cuts.
 */
export function createDirector() {
  let stage = setStage(null);
  let time = 0;
  let exploring: Exploring | null = null;
  let last: Frame | null = null;
  /** The picture a flight starts from, on the axes of the globe, which stay when the home changes. */
  let flight: { from: Frame; passed: number; seconds: number } | null = null;
  /** The way up on a move from one city to another. The new one takes over when neither can be seen. */
  let journey: { from: View; to: View; passed: number; next: Stage; onArrive: () => void } | null = null;
  /** The way onto the roof: `passed` runs to its end, or back to its start when the visitor leaves. */
  let landing: { look: Look; passed: number; isLeaving: boolean; from: Frame | null; joined: number } | null = null;
  let turned = { ...STILL };
  let wanted = { ...STILL };
  let shape = 1;
  /** Whether the visitor chose what is in the middle. */
  let isTurned = false;
  const limits = () => (exploring ? reachOfZoom(shape, exploring) : null);

  function depart(seconds: number, changes: Partial<Show> = {}) {
    if (!last) return;
    flight = {
      from: { ...last, view: moved(last.view, stage.toGlobe, stage.back), show: { ...last.show, ...changes } },
      passed: 0,
      seconds,
    };
  }
  const isNearGround = () => last !== null && last.view.eye.length() < 0.2;

  return {
    get time() {
      return time;
    },
    get isExploring() {
      return exploring !== null;
    },
    get stage() {
      return stage;
    },

    /** Call after `explore` or `open`, so that a flight has noted where it starts. */
    restage(next: Stage) {
      stage = next;
      journey = null;
    },

    /** Moves the film to another city: from its roofs up over the Earth, and down to the other ones. */
    travel(next: Stage, onArrive: () => void) {
      if (!last || !isNearGround()) {
        depart(2.4);
        stage = next;
        journey = null;
        return onArrive();
      }
      journey = { from: last.view, to: overview(stage, next.place), passed: 0, next, onArrive };
    },

    /** Lands on the roof of the home and looks up to the sky from there. */
    land(look: Look, isInstant = false) {
      flight = null;
      journey = null;
      landing = {
        look,
        // Whoever turns around on the way up falls from where they are, and from a roof there is no way down.
        passed: isInstant ? LANDING.seconds : (landing?.passed ?? (isNearGround() ? ON_ROOF : 0)),
        isLeaving: false,
        joined: landing || !last || isInstant ? JOINING : 0,
        from: last && !landing && !isInstant ? { ...last, view: moved(last.view, stage.toGlobe, stage.back) } : null,
      };
      exploring = exploring ?? { place: stage.place, satellite: null, isClose: false, reach: null, isUp: false, isBeltShown: true, rings: [], offset: { x: 0, y: 0 } };
    },

    /** Leaves the roof the way the camera came, beginning with the look that the visitor ended with. */
    leave(look: Look) {
      if (!landing) return;
      // Who turns back on the way has not looked around yet.
      const hasLooked = landing.passed >= LANDING.seconds;
      landing = { ...landing, look: hasLooked ? look : landing.look, isLeaving: true };
    },
    /** Where the camera of the roof looks now, and how far the way to it has come, in seconds; null anywhere else. */
    get landing(): { look: Look; passed: number; isLeaving: boolean } | null {
      return landing && { ...landing, look: landingAt(landing.passed, landing.look).look };
    },

    /** Goes to a part of the film and plays on from there. */
    open(chapter: Chapter, isInstant = false) {
      landing = null;
      const wasFilm = exploring === null;
      // The way up from the roofs is the best part of the film; it is never skipped.
      const climbs = chapter === "orbit" && wasFilm && time < TIMES.orbit;
      if (climbs && !isInstant) {
        if (time < TIMES.zoomOut) {
          depart(0.6);
          time = TIMES.zoomOut;
        }
      } else {
        depart(chapter === "home" || isNearGround() ? 3.6 : 2.4, wasFilm ? {} : { vertical: 0 });
        time = CHAPTER_ENTRY[chapter];
      }
      exploring = null;
      if (isInstant) flight = null;
    },

    explore(next: Exploring, isInstant = false) {
      const before = exploring;
      const isOther = !before || before.satellite?.id !== next.satellite?.id;
      const isSamePlace = before?.place?.lat === next.place?.lat && before?.place?.lon === next.place?.lon;
      const fresh = before?.rings === next.rings ? {} : { layers: 0 };
      if (before && !isOther && isSamePlace && before.isClose === next.isClose && before.reach === next.reach) {
        // Only the room on the screen, the orbits, or what is known about the satellite changed.
        if (before.rings !== next.rings || before.isBeltShown !== next.isBeltShown) depart(0.9, fresh);
        else if (before.offset.x !== next.offset.x || before.offset.y !== next.offset.y) depart(0.5);
      } else {
        // The line to another satellite, or from another city, is drawn anew.
        const redraw = !isSamePlace || (isOther && next.satellite !== null);
        depart(isNearGround() ? 3.6 : 1.7, { ...fresh, ...(redraw && { vertical: 0, swing: 0 }), ...(redraw && isOther && { hero: 0 }) });
        turned = { ...STILL };
        wanted = { ...STILL };
        isTurned = false;
      }
      exploring = next;
      if (isInstant) flight = null;
    },

    /** The satellite has moved on, and the camera goes with it. */
    follow(satellite: Spot) {
      if (exploring?.satellite?.id === satellite.id) exploring = { ...exploring, satellite };
    },

    turn(yaw: number, pitch: number) {
      isTurned = true;
      const pace = limits()?.paceAt(wanted.zoom) ?? 1;
      wanted.yaw += yaw * pace;
      wanted.pitch = MathUtils.clamp(wanted.pitch + pitch * pace, -1.6, 1.6);
    },
    /**
     * Comes closer for a factor below 1. `toward` is the place that stays where it is on the screen. Without one
     * it is the city, as long as the visitor has not turned the globe to something else.
     */
    zoom(factor: number, toward: { lat: number; lon: number } | null = null) {
      const before = wanted.zoom;
      const { nearest, farthest } = limits() ?? { nearest: 0.18, farthest: 2.2 };
      wanted.zoom = MathUtils.clamp(before * factor, nearest, farthest);
      if (!exploring || !isOverGround(exploring) || wanted.zoom >= before) return;
      const goal = toward ?? (isTurned ? null : exploring.place);
      if (!goal) return;
      const there = turnTo(shape, exploring, goal);
      const step = 1 - wanted.zoom / before;
      wanted.yaw += (MathUtils.euclideanModulo(there.yaw - wanted.yaw + Math.PI, 2 * Math.PI) - Math.PI) * step;
      wanted.pitch += (there.pitch - wanted.pitch) * step;
      if (toward) isTurned = true;
    },

    /** The next picture, and whether more follow even if the film is paused. */
    advance(seconds: number, isPlaying: boolean, aspect: number, isInstant = false): { frame: Frame; isMoving: boolean } {
      if (journey && last) {
        journey.passed += seconds;
        const amount = Math.min(1, journey.passed / JOURNEY);
        const view = blendViews(journey.from, journey.to, MathUtils.smootherstep(amount, 0, 1));
        last = { ...last, view };
        if (amount === 1) {
          const { next, onArrive } = journey;
          journey = null;
          depart(JOURNEY);
          stage = next;
          time = 0;
          onArrive();
        }
        return { frame: last, isMoving: true };
      }

      if (landing) landing.passed = isInstant ? (landing.isLeaving ? 0 : LANDING.seconds) : MathUtils.clamp(landing.passed + (landing.isLeaving ? -seconds : seconds), 0, LANDING.seconds);
      if (landing) landing.joined += seconds;
      if (landing?.isLeaving && landing.passed === 0) landing = null;

      shape = aspect;
      const step = isInstant ? 1 : 1 - Math.exp(-9 * seconds);
      // Near the ground a small turn is a long way.
      const still = 1e-4 * (limits()?.paceAt(turned.zoom) ?? 1);
      // The zoom goes over many factors of ten, so it changes by factors.
      const closer = Math.log(wanted.zoom / turned.zoom);
      let isTurning = Math.abs(closer) > 1e-3;
      turned.zoom = isTurning ? turned.zoom * Math.exp(closer * step) : wanted.zoom;
      for (const key of ["yaw", "pitch"] as const) {
        const left = wanted[key] - turned[key];
        if (Math.abs(left) > still) isTurning = true;
        turned[key] += left * step;
      }

      if (flight) {
        flight.passed += seconds;
        if (flight.passed >= flight.seconds) flight = null;
      } else if (isPlaying && !exploring) time += seconds;

      let frame: Frame = exploring
        ? {
            view: exploreView(stage, aspect, exploring, { ...turned, zoom: turned.zoom * (1 - exploring.offset.y) ** -0.55 }),
            show: exploreShow(exploring, exploring.isUp),
            offset: exploring.offset,
          }
        : filmFrame(stage, aspect, time);
      if (flight) {
        const from = { ...flight.from, view: moved(flight.from.view, stage.fromGlobe, stage.turn) };
        frame = blendFrames(from, frame, MathUtils.smootherstep(flight.passed / flight.seconds, 0, 1));
      }
      if (landing) {
        const { passed, look, isLeaving, from, joined } = landing;
        const onWay = isLeaving ? passed : joined;
        const start = isLeaving || !from ? frame : { ...from, view: moved(from.view, stage.fromGlobe, stage.turn) };
        const way: Frame = { view: landingAt(passed, look).view, show: landingShow(frame.show), offset: { x: 0, y: 0 } };
        frame = onWay < JOINING ? blendFrames(start, way, MathUtils.smootherstep(onWay / JOINING, 0, 1)) : way;
        last = frame;
        return { frame, isMoving: !isInstant && (isLeaving || passed < LANDING.seconds) };
      }
      last = frame;
      return { frame, isMoving: flight !== null || (isTurning && !isInstant) };
    },
  };
}

export type Director = ReturnType<typeof createDirector>;
