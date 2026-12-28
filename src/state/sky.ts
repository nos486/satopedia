import { useEffect } from "react";
import { create } from "zustand";
import type { SkyData } from "@/lib/sky/passers";

type Loaded = { state: "loading" } | { state: "failed" } | { state: "ready"; data: SkyData };

const useStore = create<Loaded>(() => ({ state: "loading" }));
let requested = false;

async function load() {
  try {
    const response = await fetch("/api/sky");
    if (!response.ok) throw new Error(String(response.status));
    useStore.setState({ state: "ready", data: (await response.json()) as SkyData }, true);
  } catch {
    requested = false;
    useStore.setState({ state: "failed" }, true);
  }
}

/** The orbits of satellites that cross the sky. The same for everyone: the visitor's city is not in the request. */
export function useSkyData(): Loaded {
  useEffect(() => {
    if (requested) return;
    requested = true;
    void load();
  }, []);
  return useStore();
}
