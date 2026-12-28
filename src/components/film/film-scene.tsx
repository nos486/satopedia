"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Stage } from "../scene/stage";
import { createFilm, type Film, type Labels } from "./film";

type Props = {
  home: { lat: number; lon: number } | null;
  positions: readonly number[];
  /** The time of the film in seconds. It lives outside, so that the buttons can set it. */
  clockRef: RefObject<number>;
  isPlaying: boolean;
  onReady: () => void;
  /** Called after every picture, with what the labels on it need. */
  onTick: (time: number, labels: Labels) => void;
};

export default function FilmScene(props: Props) {
  return (
    <Stage animated={props.isPlaying} dpr={[1, 1.5]}>
      <Player {...props} />
    </Stage>
  );
}

/** Frames slower than this many seconds, on average, make the picture coarser. */
const SLOW = 1 / 33;
const MEASURED = 24;

function Player({ home, positions, clockRef, isPlaying, onReady, onTick }: Props) {
  const renderer = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const setDpr = useThree((state) => state.setDpr);
  const [film, setFilm] = useState<Film | null>(null);
  const pace = useRef({ frames: 0, seconds: 0 });

  // The home and the satellites are those known at the start; a new city gets its film on the next visit.
  const start = useRef({ home, positions, onReady });
  useEffect(() => {
    const made = createFilm(start.current.home, start.current.positions);
    let isGone = false;
    void made.warmUp(renderer).then(() => {
      if (isGone) return;
      setFilm(made);
      start.current.onReady();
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

  useFrame((state, delta) => {
    if (!film) return;
    if (isPlaying) {
      clockRef.current += Math.min(delta, 0.06);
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
    // Drawing here instead of by the canvas itself, because the film is several scenes on top of each other.
    onTick(clockRef.current, film.draw(renderer, clockRef.current));
  }, 1);

  return null;
}
