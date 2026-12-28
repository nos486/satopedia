import { useEffect } from "react";
import { create } from "zustand";
import type { SatelliteSummary } from "@/lib/satellites";

type List = { state: "loading" } | { state: "failed" } | { state: "ready"; satellites: SatelliteSummary[] };

const useStore = create<List>(() => ({ state: "loading" }));
let requested = false;

async function load() {
  useStore.setState({ state: "loading" }, true);
  try {
    const response = await fetch("/api/satellites");
    if (!response.ok) throw new Error(String(response.status));
    useStore.setState({ state: "ready", satellites: (await response.json()) as SatelliteSummary[] }, true);
  } catch {
    requested = false;
    useStore.setState({ state: "failed" }, true);
  }
}

export function useSatellites(): List {
  useEffect(() => {
    if (requested) return;
    requested = true;
    void load();
  }, []);
  return useStore();
}
