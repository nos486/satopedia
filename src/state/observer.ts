import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { City } from "@/lib/cities";

/** A chosen city, or a point on the globe that no listed city is near. */
export type Place = Omit<City, "nameEn" | "country"> & { nameEn: string | null; country: string | null };

type Observer = {
  place: Place | null;
  setPlace: (place: Place) => void;
};

/** Where the visitor is. It stays in this browser: nothing sends it to the server or puts it in an address. */
export const useObserver = create<Observer>()(
  persist(
    (set) => ({
      place: null,
      setPlace: (place) => set({ place }),
    }),
    { name: "satopedia-observer", version: 1 },
  ),
);

/** The saved place, or null on the server and during hydration, where it cannot be known yet. */
export const useSavedPlace = () =>
  useSyncExternalStore(
    useObserver.subscribe,
    () => useObserver.getState().place,
    () => null,
  );
