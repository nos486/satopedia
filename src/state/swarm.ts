import { useEffect } from "react";
import { create } from "zustand";
import type { Fleet } from "@/lib/sky/passers";
import { stepOf, swarmOf, type Step, type Swarm, type SwarmData } from "@/lib/sky/swarm";
import { useSkyData } from "./sky";

/** Asks a worker for the places, or works them out here where there is none. */
function stepper(data: SwarmData): { step: Parameters<typeof swarmOf>[1]; stop: () => void } {
  let worker: Worker | null = null;
  const waiting = new Map<number, { answer: Promise<Step>; resolve: (step: Step) => void; here: () => Step }>();
  const giveUp = () => {
    worker?.terminate();
    worker = null;
    for (const { resolve, here } of waiting.values()) resolve(here());
    waiting.clear();
  };
  try {
    worker = new Worker(new URL("../lib/sky/swarm-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: step }: MessageEvent<Step>) => {
      waiting.get(step.at)?.resolve(step);
      waiting.delete(step.at);
    };
    worker.onerror = giveUp;
    worker.postMessage(data);
  } catch {
    worker = null;
  }
  return {
    stop: giveUp,
    step: (at, tracks) => {
      if (!worker) return Promise.resolve(stepOf(tracks, at));
      const asked = waiting.get(at);
      if (asked) return asked.answer;
      let resolve!: (step: Step) => void;
      const answer = new Promise<Step>((done) => (resolve = done));
      waiting.set(at, { answer, resolve, here: () => stepOf(tracks, at) });
      worker.postMessage(at);
      return answer;
    },
  };
}

const useStore = create<{ swarm: Swarm | null }>(() => ({ swarm: null }));
let stop: (() => void) | null = null;
let isStarted = false;

function show(data: SwarmData) {
  stop?.();
  const { step, stop: next } = stepper(data);
  stop = next;
  useStore.setState({ swarm: swarmOf(data, step) });
}

/** The big lists can wait until the page has settled. */
const quiet = () => new Promise<void>((resolve) => ("requestIdleCallback" in window ? requestIdleCallback(() => resolve(), { timeout: 3000 }) : setTimeout(resolve, 1500)));

/**
 * Every satellite with a real orbit, or null until the first answer. It comes twice: first with the single satellites
 * and then, as a new object in a new order, with whole constellations too.
 */
export function useSwarm(): Swarm | null {
  const sky = useSkyData();
  useEffect(() => {
    if (isStarted || sky.state !== "ready") return;
    isStarted = true;
    show({ sky: sky.data, fleets: [] });
    void quiet()
      .then(() => fetch("/api/sky/fleets"))
      .then(async (response) => {
        const fleets = response.ok ? ((await response.json()) as Fleet[]) : [];
        if (fleets.length > 0) show({ sky: sky.data, fleets });
      })
      .catch(() => {}); // the single satellites stay
  }, [sky]);
  return useStore(({ swarm }) => swarm);
}
