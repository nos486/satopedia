import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { City } from "@/lib/cities";

/** A chosen city, or a point on the globe that no listed city is near. */
export type Place = Omit<City, "nameEn" | "country"> & { nameEn: string | null; country: string | null };

type Observer = {
  place: Place | null;
  /** Offset angle of the visitor's dish in degrees, when they know it. */
  dishOffset: number | null;
  setPlace: (place: Place) => void;
  setDishOffset: (degrees: number | null) => void;
};

/** Where the visitor is. It stays in this browser: nothing sends it to the server or puts it in an address. */
export const useObserver = create<Observer>()(
  persist(
    (set) => ({
      place: null,
      dishOffset: null,
      setPlace: (place) => set({ place }),
      setDishOffset: (dishOffset) => set({ dishOffset }),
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

export const useSavedDishOffset = () =>
  useSyncExternalStore(
    useObserver.subscribe,
    () => useObserver.getState().dishOffset,
    () => null,
  );
