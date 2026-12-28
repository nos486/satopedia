import { useEffect } from "react";
import { create } from "zustand";
import type { CoverageSummary } from "@/lib/suggest";

type Rows = { state: "loading" } | { state: "failed" } | { state: "ready"; rows: CoverageSummary[] };

const useStore = create<Rows>(() => ({ state: "loading" }));
let requested = false;

async function load() {
  useStore.setState({ state: "loading" }, true);
  try {
    const response = await fetch("/api/coverage");
    if (!response.ok) throw new Error(String(response.status));
    useStore.setState({ state: "ready", rows: (await response.json()) as CoverageSummary[] }, true);
  } catch {
    requested = false;
    useStore.setState({ state: "failed" }, true);
  }
}

/** What sources publish about each position, loaded once when something on the page first needs it. */
export function useCoverage(): Rows {
  useEffect(() => {
    if (requested) return;
    requested = true;
    void load();
  }, []);
  return useStore();
}
