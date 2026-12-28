import { useEffect } from "react";
import { create } from "zustand";
import { unpackSpacecraft, type PackedSpacecraft, type SpacecraftSummary } from "@/lib/spacecraft";

type List = { state: "loading" } | { state: "failed" } | { state: "ready"; spacecraft: SpacecraftSummary[] };

const useStore = create<List>(() => ({ state: "loading" }));
let requested = false;

async function load() {
  useStore.setState({ state: "loading" }, true);
  try {
    const response = await fetch("/api/spacecraft");
    if (!response.ok) throw new Error(String(response.status));
    useStore.setState({ state: "ready", spacecraft: ((await response.json()) as PackedSpacecraft[]).map(unpackSpacecraft) }, true);
  } catch {
    requested = false;
    useStore.setState({ state: "failed" }, true);
  }
}

/** The satellites outside the geostationary ring. The list is long, so it is only downloaded once it `isWanted`. */
export function useSpacecraft(isWanted: boolean): List {
  useEffect(() => {
    if (requested || !isWanted) return;
    requested = true;
    void load();
  }, [isWanted]);
  return useStore();
}
