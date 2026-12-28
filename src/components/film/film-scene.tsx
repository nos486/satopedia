"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref, type RefObject } from "react";
import { MathUtils, Vector3 } from "three";
import type { ModelId } from "@/models/catalog";
import type { Swarm } from "@/lib/sky/swarm";
import { LAYER_COLORS } from "../layer-colors";
import { landmarkAzimuth } from "../sky/town";
import { Stage } from "../scene/stage";
import type { Chapter } from "./chapters";
import { createDirector, type Director } from "./director";
import { createFilm, type Film, type Labels, type Picked } from "./film";
import type { Ring } from "./rings";
import { setStage, spotAt, spotOnBelt, type Look } from "./shots";
import { toGlobe } from "./dots";
import type { Line } from "./layers";
import { groundTrack, motionAt, orbitOf, type Motion } from "./paths";
import type { Berth } from "./space";

/** What the visitor asked for. Every new object is carried out once, even if it asks for the same again. */
export type Command =
  | {
      view: "film";
      chapter: Chapter;
    }
  | { view: "explore" }
  /** On the roof of the visitor, with the eyes on the sky. */
  | { view: "eye" };
export type SceneHandle = {
  zoom: (factor: number) => void;
  /** Follows a point of the scene, for the short information beside it. */
  mark: (at: Vector3 | null, dot?: number | null) => void;
  /** The moment that the scene shows. */
  moment: () => number;
};

type Props = {
  ref: Ref<SceneHandle>;
  place: { lat: number; lon: number } | null;
  berths: readonly Berth[];
  /** Where the chosen satellite stands, and whether it is above the horizon of the place. */
  spot: {
    position: number | null;
    /** An example of a place on its orbit, for one that is not on the belt. */
    at: readonly [number, number, number];
    /** Its number in the swarm, when its real place is known. Then the camera flies with it. */
    member: number | null;
  } | null;
  /** The satellites whose real place is known, and which of them to show: 1 for each that is. */
  swarm: Swarm | null;
  shown: Uint8Array<ArrayBuffer>;
  /** Draws the real orbits of those that are shown, or of as many as can still be told apart. */
  hasOrbits: boolean;
  /** How many times faster than in reality the satellites move. */
  speed: number;
  isUp: boolean;
  /** The orbits of the other layers. */
  rings: readonly Ring[];
  isBeltShown: boolean;
  /** See Goal. */
  reach: number | null;
  /** The model that looks most like it. */
  craft: ModelId | null;
  command: Command;
  /** Where the middle of the globe goes while the panel covers a part of the scene. */
  offset: { x: number; y: number };
  isPlaying: boolean;
  /** Whether changes happen at once instead of in motion. */
  isInstant: boolean;
  onReady: () => void;
  /** Where the view from the roof looks: the camera ends there, and starts from there on the way back. */
  look: RefObject<Look>;
  /** The way onto the roof and back, after every picture of it, and once null after its end. */
  onLanding: (landing: Director["landing"]) => void;
  /** Called after every picture, with what the labels on it need. */
  onTick: (time: number, labels: Labels) => void;
  onPick: (picked: Picked) => void;
  /** The mouse rests on something, or on nothing any more. */
  onHover: (picked: Picked) => void;
  /** A double click on what was picked before. */
  onOpen: () => void;
  /** The visitor starts to turn the globe during the film. */
  onGrab: () => void;
};

export default function FilmScene({ ref, ...props }: Props) {
  return (
    <Stage animated={props.isPlaying && !props.isInstant} dpr={[1, 1.5]}>
      <Player handle={ref} {...props} />
    </Stage>
  );
}

/** Real orbits drawn at once, and how many pieces each has. */
const MOST_ORBITS = 40;
const PIECES = 90;
/** Milliseconds after which the lines are worked out again. */
const LINES_LAST = 60_000;
/** Milliseconds between two pictures for those who prefer no motion. */
const STILL = 10_000;

/** As many of the shown satellites as may have a line, evenly picked. */
function pickedOf(shown: Uint8Array): number[] {
  const all = [...shown.keys()].filter((index) => shown[index]);
  const count = Math.min(all.length, MOST_ORBITS);
  return Array.from({ length: count }, (_, i) => all[Math.floor((i * all.length) / count)]!);
}

const asPoint = (place: Parameters<typeof toGlobe>[0]) => toGlobe(place).toArray();

/** Frames slower than this many seconds, on average, make the picture coarser. */
const SLOW = 1 / 33;
const MEASURED = 24;

/** Where a satellite of the swarm flies at a moment, and which way. */
function flownSpot(swarm: Swarm | null, member: number | null, moment: number) {
  const motion: Motion | null = swarm && member !== null ? motionAt((at) => swarm.at(member, at), moment) : null;
  if (!motion) return null;
  const at = toGlobe(motion.at);
  return spotAt(at, `member:${swarm!.ids[member!]}`, toGlobe(motion.next).sub(at).normalize());
}

type PlayerProps = Omit<Props, "ref"> & { handle: Ref<SceneHandle> };

function Player(props: PlayerProps) {
  const { handle, place, berths, spot, swarm, shown, hasOrbits, speed, isUp, rings, isBeltShown, reach, craft, command, offset, isPlaying, isInstant } = props;
  const { look, onLanding, onReady, onTick, onPick, onHover, onOpen, onGrab } = props;
  const renderer = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const setDpr = useThree((state) => state.setDpr);
  const [film, setFilm] = useState<Film | null>(null);
  const [director] = useState(createDirector);
  const pace = useRef({ frames: 0, seconds: 0 });
  const motion = useRef(0);
  const carriedOut = useRef<Command | null>(null);

  const ready = useRef(onReady);
  useEffect(() => {
    const made = createFilm(invalidate);
    let isGone = false;
    void made.warmUp(renderer).then(() => {
      if (isGone) return;
      setFilm(made);
      ready.current();
    });
    const isLarge = renderer.domElement.width > 1500;
    made.load(isLarge, renderer.capabilities.getMaxAnisotropy()).then(() => invalidate(), () => {
      // Without the picture the Earth stays dark, and the film goes on.
    });
    return () => {
      isGone = true;
      made.dispose();
    };
  }, [renderer, invalidate]);

  /** The moment that is shown. It is now, unless the visitor lets time run faster. */
  const clock = useRef(0);
  const asked = useRef(-Infinity);
  const drawnFor = useRef({ from: Infinity, to: 0 });
  const linesAt = useRef(-Infinity);
  const isLanding = useRef(false);
  const member = spot?.member ?? null;

  useLayoutEffect(() => {
    if (!film || !swarm) return;
    film.dots.setMembers(swarm.layers, shown);
    linesAt.current = -Infinity;
    invalidate();
  }, [film, swarm, shown, hasOrbits, member, invalidate]);
  useEffect(() => {
    // Another set of satellites needs places of its own.
    asked.current = -Infinity;
    drawnFor.current = { from: Infinity, to: 0 };
    invalidate();
  }, [film, swarm, invalidate]);
  useEffect(() => {
    if (!isInstant || !swarm) return;
    const timer = setInterval(invalidate, STILL);
    return () => clearInterval(timer);
  }, [isInstant, swarm, invalidate]);

  /** Asks for the places of the next half minute before they are needed. */
  function askAhead(film: Film, swarm: Swarm, moment: number) {
    const { from, to } = drawnFor.current;
    const isInside = moment >= from && moment <= to;
    // At a higher speed the answer has to be asked for earlier.
    if ((isInside && to - moment > 2000 * speed) || performance.now() - asked.current < 200) return;
    asked.current = performance.now();
    const start = isInside ? Math.max(from, moment) : moment;
    void swarm.step(start).then((places) => {
      // Something else may have been asked for since.
      if (latestSwarm.current !== swarm) return;
      drawnFor.current = { from: places.at, to: places.until };
      film.dots.setPlaces(places);
      invalidate();
    });
  }
  const latestSwarm = useRef(swarm);
  useLayoutEffect(() => void (latestSwarm.current = swarm), [swarm]);

  /** The lines of real orbits: of the chosen satellite, or of those that are shown. */
  function drawLines(film: Film, swarm: Swarm, moment: number) {
    linesAt.current = moment;
    const lines = (member !== null ? [member] : hasOrbits ? pickedOf(shown) : []).flatMap((index): Line[] => {
      const points = orbitOf((at) => swarm.at(index, at), moment, PIECES * (member === null ? 1 : 5));
      const color = LAYER_COLORS[swarm.layers[index] ?? "beyond"];
      return points ? [{ points: points.map(asPoint), color, strength: member === null ? 0.9 : 2.2, pace: 0, start: 0 }] : [];
    });
    film.setOrbits(lines, moment);
    const motion = member === null ? null : motionAt((at) => swarm.at(member, at), moment);
    const track = motion && groundTrack((at) => swarm.at(member!, at), moment, Math.min(motion.period, 86_400), 2 * PIECES, 6400);
    film.setGround(track && track.length > 1 ? { points: track.map(asPoint), color: "#ffffff", strength: 1, pace: 0, start: 0 } : null);
  }

  // Before the camera sets off to them.
  useLayoutEffect(() => film?.setRings(rings), [film, rings]);

  useLayoutEffect(() => {
    if (!film) return;
    const isFirst = carriedOut.current === null;
    const target = spot && (spot.position === null ? (flownSpot(swarm, spot.member, clock.current || Date.now()) ?? spotAt(new Vector3(...spot.at), `example:${spot.at.join()}`)) : spotOnBelt(spot.position));
    const stage = setStage(
      place,
      berths.map((berth) => berth.position),
      spot?.position ?? null,
    );
    const setUp = () => {
      film.setFleet(berths);
      film.aim(stage, command.view !== "film" ? target : null, place !== null);
      invalidate();
    };
    const isOtherCity = director.stage.place.lat !== stage.place.lat || director.stage.place.lon !== stage.place.lon;
    if (command.view === "film" && carriedOut.current === command && isOtherCity && !isInstant) {
      director.travel(stage, setUp);
      invalidate();
      return;
    }
    if (command.view === "eye") {
      if (carriedOut.current !== command) {
        // While the city is still too far away to be seen.
        film.face(landmarkAzimuth(stage.place.lat < 0 ? 0 : 180, renderer.domElement.width < renderer.domElement.height));
        void import("@/lib/sky/heavens").then(({ frameAt, sunDirection }) => {
          if (carriedOut.current === command) film.setSun(new Vector3(...sunDirection(frameAt(stage.place, new Date()))));
        });
        director.land(look.current, isInstant || isFirst);
      }
    } else if (command.view === "explore") {
      if (carriedOut.current?.view === "eye") director.leave(look.current);
      director.explore({ place, satellite: target, isClose: spot !== null, reach, isUp, isBeltShown, rings, offset }, isInstant || isFirst);
    } else if (carriedOut.current !== command && !(isFirst && command.chapter === "home")) {
      director.open(command.chapter, isInstant || isFirst);
    }
    carriedOut.current = command;
    director.restage(stage);
    setUp();
  }, [film, director, place, berths, spot, swarm, isUp, rings, isBeltShown, reach, command, look, offset, isInstant, renderer, invalidate]);

  // In the film the large satellite is a general one.
  const model = command.view === "explore" ? craft : null;
  useEffect(() => void film?.setCraft(model), [film, model]);

  useImperativeHandle(handle, () => ({
    zoom(factor) {
      director.zoom(factor);
      invalidate();
    },
    mark(at, dot) {
      film?.mark(at, dot);
      invalidate();
    },
    moment: () => clock.current || Date.now(),
  }));

  useGestures(film, director, { isExploring: command.view === "explore", onPick, onHover, onOpen, onGrab });

  useFrame((state, delta) => {
    if (!film) return;
    const seconds = Math.min(delta, 0.06);
    if (isPlaying && !isInstant) {
      motion.current += seconds;
      const { current } = pace;
      if (delta < 0.5) {
        current.frames++;
        current.seconds += delta;
      }
      if (current.frames === MEASURED) {
        if (current.seconds / MEASURED > SLOW && state.viewport.dpr > 0.7) setDpr(Math.max(0.7, state.viewport.dpr * 0.8));
        pace.current = { frames: 0, seconds: 0 };
      }
    }
    if (speed === 1 || isInstant || clock.current === 0) {
      if (isPlaying || clock.current === 0) clock.current = Date.now();
    } else if (isPlaying) clock.current += Math.min(delta, 0.25) * 1000 * speed;
    const moment = clock.current;
    if (swarm && command.view !== "film") {
      askAhead(film, swarm, moment);
      if (Math.abs(moment - linesAt.current) > LINES_LAST * Math.min(speed, 10)) drawLines(film, swarm, moment);
      const flown = flownSpot(swarm, member, moment);
      if (flown) {
        director.follow(flown);
        film.follow(flown);
      }
    }
    const { frame, isMoving } = director.advance(
      seconds,
      isPlaying && !isInstant,
      state.size.width / state.size.height,
      isInstant,
    );
    // Drawing here instead of by the canvas itself, because the film is several scenes on top of each other.
    onTick(director.time, film.draw(renderer, frame, motion.current, moment));
    const { landing } = director;
    if (landing || isLanding.current) onLanding(landing);
    if (!landing && isLanding.current) {
      film.face(null);
      film.setSun(null);
    }
    isLanding.current = landing !== null;
    if (isMoving) invalidate();
  }, 1);

  return null;
}

/**
 * Dragging turns the globe, two fingers, the wheel or a pinch on the touchpad zoom, and a tap picks. The scene
 * fills the page, so there is nothing to scroll.
 */
function useGestures(
  film: Film | null,
  director: Director,
  now: { isExploring: boolean } & Pick<Props, "onPick" | "onHover" | "onOpen" | "onGrab">,
) {
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
  });

  useEffect(() => {
    if (!film) return;
    const fingers = new Map<number, { x: number; y: number }>();
    let travelled = 0;

    const spread = () => {
      const [a, b] = [...fingers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (fingers.size === 0) travelled = 0;
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };
    const move = (event: PointerEvent) => {
      const before = fingers.get(event.pointerId);
      if (!before) return;
      const now = { x: event.clientX, y: event.clientY };
      const apart = spread();
      fingers.set(event.pointerId, now);
      travelled += Math.hypot(now.x - before.x, now.y - before.y);
      if (travelled < 6 || !film.isInSpace()) return;
      if (!canvas.hasPointerCapture(event.pointerId)) canvas.setPointerCapture(event.pointerId);
      if (!latest.current.isExploring) latest.current.onGrab();
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()] as [typeof now, typeof now];
        director.zoom(apart / Math.max(1, spread()), groundAt((a.x + b.x) / 2, (a.y + b.y) / 2));
      }
      else {
        const perPixel = 4 / canvas.clientHeight;
        director.turn(-(now.x - before.x) * perPixel, (now.y - before.y) * perPixel);
      }
      invalidate();
    };
    const up = (event: PointerEvent) => {
      if (!fingers.delete(event.pointerId) || travelled >= 6 || event.type === "pointercancel") return;
      latest.current.onPick(point(event));
    };
    const groundAt = (x: number, y: number) => {
      const box = canvas.getBoundingClientRect();
      return film.groundAt(x - box.left, y - box.top);
    };
    const point = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect();
      return film.pick(event.clientX - box.left, event.clientY - box.top);
    };
    let resting: ReturnType<typeof setTimeout> | undefined;
    const hover = (event: PointerEvent) => {
      clearTimeout(resting);
      if (event.pointerType !== "mouse" || fingers.size > 0 || !latest.current.isExploring) return;
      // Looking through all the orbits takes a moment, so it waits until the mouse is still.
      resting = setTimeout(() => {
        const picked = point(event);
        const isSatellite = picked !== null && "at" in picked;
        canvas.style.cursor = isSatellite ? "pointer" : "";
        latest.current.onHover(isSatellite ? picked : null);
      }, 60);
    };
    const leave = () => {
      clearTimeout(resting);
      latest.current.onHover(null);
    };
    const open = () => latest.current.isExploring && latest.current.onOpen();
    const wheel = (event: WheelEvent) => {
      if (!latest.current.isExploring) return;
      event.preventDefault();
      const factor = Math.exp(MathUtils.clamp(event.deltaY, -40, 40) * (event.ctrlKey ? 0.01 : 0.004));
      director.zoom(factor, groundAt(event.clientX, event.clientY));
      invalidate();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointermove", hover);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("dblclick", open);
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      clearTimeout(resting);
      canvas.removeEventListener("pointermove", hover);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("dblclick", open);
      canvas.removeEventListener("wheel", wheel);
    };
  }, [film, director, canvas, invalidate]);
}
