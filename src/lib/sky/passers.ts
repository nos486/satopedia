import { json2satrec, propagate, type OMMJsonObject, type SatRec } from "satellite.js";
import { angleBetween, dot, elevationOf, lengthOf, minus, scaled, type Vec } from "./directions";
import { frameAt, sunDirection, turnToSky, type Frame, type Point } from "./heavens";

/** The space station's path as NASA publishes it: seconds after `start`, then km and km/s, J2000. */
export type StationPath = { start: number; points: number[][] };
export type SkyData = {
  station: StationPath | null;
  /** Orbital elements with the names of the CCSDS message that CelesTrak sends. */
  others: OMMJsonObject[];
  /** The pages of these satellites on this site, by catalogue number. */
  pages: Record<string, { slug: string; purpose: string | null }>;
};

export const STATION_ID = 25544;

/** Values in common use among observers. The others in the list are only known to be bright enough. */
const STANDARD_MAGNITUDES: Record<number, number> = { [STATION_ID]: -1.8 };

const EARTH_RADIUS_KM = 6378.137;
const SUN_KM = 149_597_870.7;
/** Elements describe a low orbit well for a few days; after this many the place in the sky is a guess. */
export const FRESH_DAYS = 10;
const DAY = 86_400_000;

/** NASA gives a point every four minutes. Across a longer gap the curve would be made up. */
const LONGEST_GAP = 600;

/** Between two published points, the curve that fits both places and both speeds. */
export function stationAt({ start, points }: StationPath, at: number): Vec | null {
  const t = (at - start) / 1000;
  let [low, high] = [0, points.length - 1];
  if (high < 1 || t < points[0]![0]! || t > points[high]![0]!) return null;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (points[middle]![0]! <= t) low = middle;
    else high = middle;
  }
  const [a, b] = [points[low]!, points[high]!];
  const h = b[0]! - a[0]!;
  if (h > LONGEST_GAP) return null;
  const s = (t - a[0]!) / h;
  const axis = (i: number) =>
    (1 + 2 * s) * (1 - s) ** 2 * a[i]! +
    s * (1 - s) ** 2 * h * a[i + 3]! +
    s * s * (3 - 2 * s) * b[i]! +
    s * s * (s - 1) * h * b[i + 3]!;
  return [axis(1), axis(2), axis(3)];
}

/** Degrees that the Earth has turned from the equinox of the date, as the elements count it. */
function earthAngle(at: number): number {
  const days = (at - Date.UTC(2000, 0, 1, 12)) / DAY;
  const centuries = days / 36_525;
  return 280.46061837 + 360.98564736629 * days + 0.000387933 * centuries ** 2;
}

/** From the axes of the elements, which turn slowly with the equinox, into the visitor's sky, in km. */
function elementsToSky(place: Point, at: number, { x, y, z }: { x: number; y: number; z: number }): Vec {
  const [lat, local] = [(place.lat * Math.PI) / 180, ((earthAngle(at) + place.lon) * Math.PI) / 180];
  // The visitor stands on the flattened Earth.
  const flat = 0.00669437999;
  const normal = EARTH_RADIUS_KM / Math.sqrt(1 - flat * Math.sin(lat) ** 2);
  const outward = Math.cos(local) * x + Math.sin(local) * y - normal * Math.cos(lat);
  const east = -Math.sin(local) * x + Math.cos(local) * y;
  const polar = z - normal * (1 - flat) * Math.sin(lat);
  return [east, Math.cos(lat) * outward + Math.sin(lat) * polar, Math.sin(lat) * outward - Math.cos(lat) * polar];
}

/** A satellite that crosses the sky. */
export type Track = {
  id: number;
  name: string;
  /** Brightness at 1000 km when half lit, where it is known. */
  standardMagnitude: number | null;
  /** From the visitor, in km, or null when the data does not reach that moment. */
  seenAt: (frame: Frame, place: Point) => Vec | null;
};

export function tracksFrom({ station, others }: Pick<SkyData, "station" | "others">): Track[] {
  const tracks: Track[] = [];
  if (station) {
    tracks.push({
      id: STATION_ID,
      name: "ISS",
      standardMagnitude: STANDARD_MAGNITUDES[STATION_ID]!,
      seenAt: (frame) => {
        const at = stationAt(station, frame.time.date.getTime());
        return at && turnToSky(frame, minus(at, frame.observer));
      },
    });
  }
  for (const elements of others) {
    const id = Number(elements.NORAD_CAT_ID);
    if (station && id === STATION_ID) continue;
    let orbit: SatRec;
    try {
      orbit = json2satrec(elements);
    } catch {
      continue; // one damaged row must not empty the sky
    }
    const epoch = Date.parse(`${elements.EPOCH.replace(/Z$/, "").slice(0, 23)}Z`);
    tracks.push({
      id,
      name: elements.OBJECT_NAME,
      standardMagnitude: STANDARD_MAGNITUDES[id] ?? null,
      seenAt: (frame, place) => {
        const { date } = frame.time;
        if (Math.abs(date.getTime() - epoch) > FRESH_DAYS * DAY) return null;
        const result = propagate(orbit, date);
        return result ? elementsToSky(place, date.getTime(), result.position) : null;
      },
    });
  }
  return tracks;
}

export type Sighting = {
  /** From the visitor, in km. */
  position: Vec;
  elevation: number;
  rangeKm: number;
  isLit: boolean;
  /** Estimated brightness, for the few whose standard brightness is known. */
  magnitude: number | null;
};

/** What the visitor would see of a satellite, given the direction of the Sun. */
export function sight(track: Pick<Track, "standardMagnitude">, position: Vec, sun: Vec): Sighting {
  const rangeKm = lengthOf(position);
  // From the centre of the Earth. The few km of its flattening do not matter for its shadow.
  const fromCentre: Vec = [position[0], position[1] + EARTH_RADIUS_KM, position[2]];
  const alongSun = dot(fromCentre, sun);
  const beside = lengthOf(minus(fromCentre, scaled(sun, alongSun)));
  const isLit = alongSun > 0 || beside > EARTH_RADIUS_KM;
  let magnitude: number | null = null;
  if (track.standardMagnitude !== null && isLit) {
    // The angle at the satellite between the Sun and the visitor; a ball shines most with the Sun behind them.
    const phase = (angleBetween(minus(scaled(sun, SUN_KM), position), scaled(position, -1)) * Math.PI) / 180;
    const share = Math.sin(phase) + (Math.PI - phase) * Math.cos(phase);
    magnitude = track.standardMagnitude + 5 * Math.log10(rangeKm / 1000) - 2.5 * Math.log10(Math.max(share, 1e-4));
  }
  return { position, elevation: elevationOf(position), rangeKm, isLit, magnitude };
}

/** The Sun has to be this far below the horizon before satellites stand out from the sky. */
export const DARK_ENOUGH = -6;
/** Below this, buildings and haze hide a satellite. */
export const HIGH_ENOUGH = 10;

export type Visibility = "visible" | "low" | "inShadow" | "brightSky" | "below";

export function visibilityOf({ elevation, isLit }: Sighting, sunElevation: number): Visibility {
  if (elevation <= 0) return "below";
  if (sunElevation > DARK_ENOUGH) return "brightSky";
  if (!isLit) return "inShadow";
  return elevation < HIGH_ENOUGH ? "low" : "visible";
}

export type Pass = {
  id: number;
  name: string;
  /** Epoch ms of the part that can be seen with the eye. */
  start: number;
  highest: number;
  end: number;
  elevation: number;
  startDirection: Vec;
  highestDirection: Vec;
  endDirection: Vec;
  magnitude: number | null;
};

const STEP = 20_000;
const LEAP = 60_000;

/** The passes that can be seen with the eye: the satellite in sunlight while the city is dark. */
export function visiblePasses(track: Track, place: Point, from: number, hours: number): Pass[] {
  const passes: Pass[] = [];
  let current: Pass | null = null;
  const until = from + hours * 3_600_000;
  for (let at = from; at <= until; ) {
    const frame = frameAt(place, new Date(at));
    const position = track.seenAt(frame, place);
    const elevation = position ? elevationOf(position) : -90;
    const sun = position && elevation > 0 ? sunDirection(frame) : null;
    const seen = position && sun ? sight(track, position, sun) : null;
    if (position && sun && seen && visibilityOf(seen, elevationOf(sun)) === "visible") {
      if (!current) {
        current = {
          id: track.id,
          name: track.name,
          start: at,
          highest: at,
          end: at,
          elevation,
          startDirection: position,
          highestDirection: position,
          endDirection: position,
          magnitude: seen.magnitude,
        };
        passes.push(current);
      }
      current.end = at;
      current.endDirection = position;
      if (elevation > current.elevation) {
        Object.assign(current, { highest: at, elevation, highestDirection: position });
      }
      if (seen.magnitude !== null) current.magnitude = Math.min(current.magnitude ?? 99, seen.magnitude);
    } else current = null;
    // No satellite climbs from this deep to where it counts within a minute.
    at += elevation < -10 ? LEAP : STEP;
  }
  return passes.filter((pass) => pass.end > pass.start);
}
