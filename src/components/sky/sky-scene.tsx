"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Stage } from "../scene/stage";
import { timeOf, type Clock } from "./clock";
import { createSkyView, disposeOf, type Look, type Settings, type SkyView } from "./view";
import { landmarkAt } from "./models";

type Props = {
  settings: Settings;
  clockRef: RefObject<Clock>;
  viewRef: RefObject<SkyView | null>;
  labelsRef: RefObject<HTMLDivElement | null>;
  /** The camera picture behind the scene, which grows with it. */
  videoRef: RefObject<HTMLVideoElement | null>;
  onReady: () => void;
  driveRef?: RefObject<Look | null>;
  lookRef?: RefObject<Look | null>;
};

/** Frames slower than this many seconds, on average, make the picture coarser. */
const SLOW = 1 / 33;
const MEASURED = 24;

export default function SkyScene(props: Props) {
  return (
    <Stage animated dpr={[1, 1.75]}>
      <Player {...props} />
    </Stage>
  );
}

function Player({ settings, clockRef, viewRef, labelsRef, videoRef, onReady, driveRef, lookRef }: Props) {
  const renderer = useThree((state) => state.gl);
  const setDpr = useThree((state) => state.setDpr);
  const [view, setView] = useState<SkyView | null>(null);
  const pace = useRef({ frames: 0, seconds: 0 });
  const drawnAt = useRef(0);
  const start = useRef({ settings, onReady });

  useEffect(() => {
    const made = createSkyView(labelsRef.current!, start.current.settings);
    let isGone = false;
    const begin = () => {
      if (isGone) return;
      made.rest(renderer);
      viewRef.current = made;
      setView(made);
      start.current.onReady();
    };
    // Without the stars the rest of the sky is still worth showing.
    void made.load().catch(() => {}).then(() => made.warmUp(renderer)).then(begin, begin);
    return () => {
      isGone = true;
      viewRef.current = null;
      made.dispose();
    };
  }, [renderer, labelsRef, viewRef]);

  useEffect(() => view?.set(settings), [view, settings]);

  const { lat, lon } = settings.place;
  useEffect(() => {
    if (!view) return;
    let isGone = false;
    view.setLandmark(null);
    void landmarkAt({ lat, lon }).then(
      (landmark) => {
        if (!landmark) return;
        if (isGone) disposeOf(landmark.model);
        else view.setLandmark(landmark.model, landmark.height, landmark.width);
      },
      () => {}, // a city without its landmark is still that city's sky
    );
    return () => {
      isGone = true;
    };
  }, [view, lat, lon]);

  useFrame((state, delta) => {
    if (!view) return;
    const now = performance.now();
    // Without movement the sky still goes on, one picture a second, and answers at once to the visitor.
    const drive = driveRef?.current ?? null;
    if (settings.still && !drive && !settings.picture && now - drawnAt.current < 120) return;
    drawnAt.current = now;
    const { current } = pace;
    if (delta < 0.5) {
      current.frames++;
      current.seconds += delta;
    }
    if (current.frames === MEASURED) {
      if (current.seconds / MEASURED > SLOW && state.viewport.dpr > 0.7) setDpr(Math.max(0.7, state.viewport.dpr * 0.8));
      pace.current = { frames: 0, seconds: 0 };
    }
    view.draw(renderer, timeOf(clockRef.current), clockRef.current.speed, now / 1000, Math.min(delta, 0.1), drive);
    if (videoRef.current) videoRef.current.style.transform = `scale(${view.closeness()})`;
    if (lookRef) lookRef.current = view.look();
  }, 1);

  return null;
}
