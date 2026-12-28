"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { MathUtils, Vector3 } from "three";
import type { ModelId } from "@/models/catalog";
import { Stage } from "../scene/stage";
import type { Chapter } from "./chapters";
import { createDirector, type Director } from "./director";
import { createFilm, type Film, type Labels, type Picked } from "./film";
import type { Ring } from "./rings";
import { setStage, spotAt, spotOnBelt } from "./shots";
import type { Berth } from "./space";

/** What the visitor asked for. Every new object is carried out once, even if it asks for the same again. */
export type Command =
  | {
      view: "film";
      chapter: Chapter;
      /** Stays at the start of the chapter instead of playing on. */
      isHeld?: boolean;
    }
  | { view: "explore" };
export type SceneHandle = {
  zoom: (factor: number) => void;
  /** Follows a point of the scene, for the short information beside it. */
  mark: (at: Vector3 | null) => void;
};

type Props = {
  ref: Ref<SceneHandle>;
  place: { lat: number; lon: number } | null;
  berths: readonly Berth[];
  /** Where the chosen satellite stands, and whether it is above the horizon of the place. */
  spot: { position: number | null; at: readonly [number, number, number] } | null;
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

/** Frames slower than this many seconds, on average, make the picture coarser. */
const SLOW = 1 / 33;
const MEASURED = 24;

type PlayerProps = Omit<Props, "ref"> & { handle: Ref<SceneHandle> };

function Player(props: PlayerProps) {
  const { handle, place, berths, spot, isUp, rings, isBeltShown, reach, craft, command, offset, isPlaying, isInstant } = props;
  const { onReady, onTick, onPick, onHover, onOpen, onGrab } = props;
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

  // Before the camera sets off to them.
  useLayoutEffect(() => film?.setRings(rings), [film, rings]);

  useLayoutEffect(() => {
    if (!film) return;
    const isFirst = carriedOut.current === null;
    const target = spot && (spot.position === null ? spotAt(new Vector3(...spot.at)) : spotOnBelt(spot.position));
    const stage = setStage(
      place,
      berths.map((berth) => berth.position),
      spot?.position ?? null,
    );
    const setUp = () => {
      film.setFleet(berths);
      film.aim(stage, command.view === "explore" ? target : null, place !== null);
      invalidate();
    };
    const isOtherCity = director.stage.place.lat !== stage.place.lat || director.stage.place.lon !== stage.place.lon;
    if (command.view === "film" && carriedOut.current === command && isOtherCity && !isInstant) {
      director.travel(stage, setUp);
      invalidate();
      return;
    }
    if (command.view === "explore") {
      director.explore({ place, satellite: target, isClose: spot !== null, reach, isUp, isBeltShown, rings, offset }, isInstant || isFirst);
    } else if (carriedOut.current !== command && !(isFirst && command.chapter === "home")) {
      director.open(command.chapter, isInstant || isFirst);
    }
    carriedOut.current = command;
    director.restage(stage);
    setUp();
  }, [film, director, place, berths, spot, isUp, rings, isBeltShown, reach, command, offset, isInstant, invalidate]);

  // In the film the large satellite is a general one.
  const model = command.view === "explore" ? craft : null;
  useEffect(() => void film?.setCraft(model), [film, model]);

  useImperativeHandle(handle, () => ({
    zoom(factor) {
      director.zoom(factor);
      invalidate();
    },
    mark(at) {
      film?.mark(at);
      invalidate();
    },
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
    const { frame, isMoving } = director.advance(
      seconds,
      isPlaying && !isInstant && !(command.view === "film" && command.isHeld),
      state.size.width / state.size.height,
      isInstant,
    );
    // Drawing here instead of by the canvas itself, because the film is several scenes on top of each other.
    onTick(director.time, film.draw(renderer, frame, motion.current));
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
      if (fingers.size === 2) director.zoom(apart / Math.max(1, spread()));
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
      director.zoom(Math.exp(MathUtils.clamp(event.deltaY, -40, 40) * (event.ctrlKey ? 0.01 : 0.004)));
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
