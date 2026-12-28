import type { Kind, Layer } from "@/lib/kinds";
import { azimuthOf, elevationOf, type Vec } from "./directions";
import { placesAboveEarth, toSky, tracksFrom, unpacked, type Fleet, type SkyData, type Track } from "./passers";
import type { Point } from "./heavens";

/** Two moments between which every satellite can be moved evenly: in half a minute the lowest strays 1 km from it. */
export const STEP_MS = 30_000;

/** Places of all satellites at two moments: x, y and z in km on axes that turn with the Earth, NaN where unknown. */
export type Step = { at: number; until: number; from: Float32Array; to: Float32Array };

/** Every satellite whose real orbit this site has. All lists are in the same order. */
export type Swarm = {
  count: number;
  /** Catalogue numbers. Those of the GPS almanac are below zero, by the number of their signal. */
  ids: readonly number[];
  names: readonly string[];
  /** The page of the satellite, or of its fleet. */
  slugs: readonly (string | null)[];
  purposes: readonly (string | null)[];
  kinds: readonly (readonly Kind[])[];
  layers: readonly (Layer | null)[];
  /** The system or brand, by its id in `lib/groups`. */
  groups: readonly (string | null)[];
  /** Whether whole constellations are in it. They arrive after the first picture. */
  isWhole: boolean;
  indexOf: (id: number) => number;
  /** Where all of them are now and half a minute later, worked out beside the page. */
  step: (at: number) => Promise<Step>;
  /** Where one of them is, in the same km. */
  at: (index: number, moment: number) => Vec | null;
  /** The way of one of them between two moments, as `count` points. */
  track: (index: number, from: number, to: number, count: number) => Vec[];
  orbit: (index: number) => Track;
};

export type SwarmData = { sky: SkyData; fleets: readonly Fleet[] };

/** One list of tracks from both answers of the server, in the order of a swarm. */
export const allTracks = ({ sky, fleets }: SwarmData): Track[] =>
  tracksFrom({ ...sky, faint: [...sky.faint, ...fleets.flatMap(({ members }) => members.map(unpacked))] });

function placesAt(tracks: readonly Track[], at: number): Float32Array {
  const places = new Float32Array(tracks.length * 3).fill(NaN);
  placesAboveEarth(tracks, at).forEach((place, i) => place && places.set(place, i * 3));
  return places;
}

export const stepOf = (tracks: readonly Track[], at: number): Step => ({
  at,
  until: at + STEP_MS,
  from: placesAt(tracks, at),
  to: placesAt(tracks, at + STEP_MS),
});

export function swarmOf(data: SwarmData, step: (at: number, tracks: readonly Track[]) => Promise<Step>): Swarm {
  const tracks = allTracks(data);
  const fleetOf = new Map(data.fleets.flatMap((fleet) => fleet.members.map((text) => [parseInt(text), fleet] as const)));
  const pages = tracks.map(({ id }) => data.sky.pages[id] ?? fleetOf.get(id));
  const indexes = new Map(tracks.map(({ id }, index) => [id, index]));
  const at = (index: number, moment: number) => (tracks[index] ? placesAboveEarth([tracks[index]], moment)[0]! : null);
  return {
    count: tracks.length,
    ids: tracks.map(({ id }) => id),
    names: tracks.map(({ name }) => name),
    slugs: pages.map((page) => page?.slug ?? null),
    purposes: pages.map((page) => (page ? ("purpose" in page ? page.purpose : "communications") : null)),
    kinds: pages.map((page) => page?.kinds ?? []),
    layers: pages.map((page) => page?.layer ?? null),
    groups: pages.map((page) => page?.group ?? null),
    isWhole: data.fleets.length > 0,
    indexOf: (id) => indexes.get(id) ?? -1,
    step: (moment) => step(moment, tracks),
    at,
    track: (index, from, to, count) =>
      Array.from({ length: count }, (_, i) => at(index, from + ((to - from) * i) / (count - 1))).filter((place) => place !== null),
    orbit: (index) => tracks[index]!,
  };
}

export type Above = { index: number; azimuth: number; elevation: number };

/** The satellites over a place, the highest first. `lowest` is the height in degrees from which they count. */
export function above(places: Float32Array, place: Point, lowest = 0): Above[] {
  const found: Above[] = [];
  for (let index = 0; index * 3 < places.length; index++) {
    const x = places[index * 3]!;
    if (Number.isNaN(x)) continue;
    const seen = toSky(place, 0, { x, y: places[index * 3 + 1]!, z: places[index * 3 + 2]! });
    const elevation = elevationOf(seen);
    if (elevation > lowest) found.push({ index, azimuth: azimuthOf(seen), elevation });
  }
  return found.sort((a, b) => b.elevation - a.elevation);
}
