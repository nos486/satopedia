"use client";

import { useEffect } from "react";
import { above, type Above, type Swarm } from "@/lib/sky/swarm";
import { useSwarm } from "@/state/swarm";

const EVERY = 10_000;
/** Known at every moment, and who is over the visitor's city at the last one. */
export type Watched = { swarm: Swarm; above: readonly Above[] | null };

/** Draws nothing. It brings the real orbits, with the code for them, only after the first picture. */
export default function SwarmWatcher({ place, onChange }: { place: { lat: number; lon: number } | null; onChange: (watched: Watched) => void }) {
  const swarm = useSwarm();
  useEffect(() => {
    if (!swarm) return;
    if (!place) return onChange({ swarm, above: null });
    let isGone = false;
    const look = () =>
      void swarm.step(Date.now()).then(({ from }) => {
        if (!isGone) onChange({ swarm, above: above(from, place) });
      });
    look();
    const timer = setInterval(look, EVERY);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [swarm, place, onChange]);
  return null;
}
