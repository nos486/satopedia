import { json2satrec, propagate, twoline2satrec, type OMMJsonObject, type SatRec } from "satellite.js";
import type { Kind, Layer } from "@/lib/kinds";
import { angleBetween, dot, elevationOf, lengthOf, minus, scaled, type Vec } from "./directions";
import { frameAt, sunDirection, turnToSky, type Frame, type Point } from "./heavens";

/** The space station's path as NASA publishes it: seconds after `start`, then km and km/s, J2000. */
export type StationPath = { start: number; points: number[][] };
export type SkyData = {
  station: StationPath | null;
  /** Orbital elements with the names of the CCSDS message that CelesTrak sends. */
  others: OMMJsonObject[];
  /** Satellites that few people could see, such as those for weather and internet, as two-line elements. */
  faint: Listed[];
  /** GPS and the systems like it. */
  gps: NavOrbit[];
  /** What this site knows about these satellites, by catalogue number. Single GPS satellites have no page here. */
  pages: Record<string, { slug: string | null; purpose: string | null; kinds: Kind[]; layer: Layer | null; group: string | null }>;
};

/** One satellite's two-line elements, as SatNOGS passes them on. */
export type Listed = { id: number; name: string; line1: string; line2: string };

/** A whole constellation. Its members come as `packed` lines, since there are thousands of them. */
export type Fleet = { slug: string | null; kinds: Kind[]; layer: Layer | null; group: string | null; members: string[] };

/** The parts of two-line elements that tell where a satellite is, in about half the letters. */
export function packed({ id, name, line1, line2 }: Listed): string {
  return [id, line1.slice(18, 32).trim(), line1.slice(53, 61).trim(), line2.slice(8, 16).trim(), line2.slice(17, 25).trim(), line2.slice(26, 33), line2.slice(34, 42).trim(), line2.slice(43, 51).trim(), line2.slice(52, 63).trim(), name].join(" ");
}

/** Back to two lines. What `packed` left out, such as the check digits, stays empty. */
export function unpacked(text: string): Listed {
  const [id = "", epoch = "", drag = "", tilt = "", node = "", eccentricity = "", perigee = "", anomaly = "", motion = "", ...name] = text.split(" ");
  const number = id.padStart(5, "0");
  return {
    id: Number(id),
    name: name.join(" "),
    line1: `1 ${number}U          ${epoch.padEnd(14)}  .00000000  00000+0 ${drag.padStart(8)} 0    00`,
    line2: `2 ${number} ${tilt.padStart(8)} ${node.padStart(8)} ${eccentricity} ${perigee.padStart(8)} ${anomaly.padStart(8)} ${motion.padStart(11)}    00`,
  };
}

/** The other systems like GPS. Their satellites are counted from another hundred, so that no two share a number. */
const SYSTEMS = { glonass: [100, "GLONASS R"], galileo: [200, "Galileo E"], beidou: [300, "BeiDou C"] } as const;
export type NavSystem = keyof typeof SYSTEMS;

/** One satellite of the almanac that navigation satellites send themselves. Angles in radians. */
export type NavOrbit = {
  /** Left out for GPS. */
  system?: NavSystem;
  prn: number;
  /** Epoch ms for which the almanac was made. */
  at: number;
  /** The same moment in seconds of the GPS week, from which the node is counted. */
  weekSeconds: number;
  eccentricity: number;
  inclination: number;
  nodeRate: number;
  /** √m */
  rootOfAxis: number;
  node: number;
  perigee: number;
  anomaly: number;
};

export const STATION_ID = 25544;
/** The almanac numbers satellites by their signal. Below zero, so that no catalogue number is the same. */
export const navigationId = ({ system, prn }: Pick<NavOrbit, "system" | "prn">) => -(prn + (system ? SYSTEMS[system][0] : 0));
export const isNavigation = (id: number) => id < 0;
const nameOf = ({ system, prn }: NavOrbit) => (system ? `${SYSTEMS[system][1]}${String(prn).padStart(2, "0")}` : `GPS PRN ${prn}`);

/** Values in common use among observers. The others in the list are only known to be bright enough. */
const STANDARD_MAGNITUDES: Record<number, number> = { [STATION_ID]: -1.8 };

const EARTH_RADIUS_KM = 6378.137;
const SUN_KM = 149_597_870.7;
/** Elements describe a low orbit well for a few days; after this many the place in the sky is a guess. */
export const FRESH_DAYS = 10;
/** High up, where no air slows them, the almanac stays right to within a degree or so for longer. */
const FRESH_GPS_DAYS = 30;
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

/**
 * Into the visitor's sky, in km. `turned` is how many degrees the Earth has turned from the x axis of the position:
 * 0 for axes that turn with the Earth, and `earthAngle` for those of the elements, which follow the equinox.
 */
export function toSky(place: Point, turned: number, { x, y, z }: { x: number; y: number; z: number }): Vec {
  const [lat, local] = [(place.lat * Math.PI) / 180, ((turned + place.lon) * Math.PI) / 180];
  // The visitor stands on the flattened Earth.
  const flat = 0.00669437999;
  const normal = EARTH_RADIUS_KM / Math.sqrt(1 - flat * Math.sin(lat) ** 2);
  const outward = Math.cos(local) * x + Math.sin(local) * y - normal * Math.cos(lat);
  const east = -Math.sin(local) * x + Math.cos(local) * y;
  const polar = z - normal * (1 - flat) * Math.sin(lat);
  return [east, Math.cos(lat) * outward + Math.sin(lat) * polar, Math.sin(lat) * outward - Math.cos(lat) * polar];
}

/** Where a navigation satellite is, in km on axes that turn with the Earth, by the steps of IS-GPS-200, table 20-IV. */
export function gpsPosition(orbit: NavOrbit, at: number): { x: number; y: number; z: number } {
  const MU = 398_600.5; // km³/s²
  const EARTH_RATE = 7.2921151467e-5; // rad/s
  const t = (at - orbit.at) / 1000;
  const axis = orbit.rootOfAxis ** 2 / 1000;
  const e = orbit.eccentricity;
  const mean = orbit.anomaly + Math.sqrt(MU / axis ** 3) * t;
  let E = mean;
  for (let i = 0; i < 6; i++) E = mean + e * Math.sin(E);
  const along = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e) + orbit.perigee;
  const r = axis * (1 - e * Math.cos(E));
  const [u, v] = [r * Math.cos(along), r * Math.sin(along)];
  const node = orbit.node + (orbit.nodeRate - EARTH_RATE) * t - EARTH_RATE * orbit.weekSeconds;
  const tilted = v * Math.cos(orbit.inclination);
  return {
    x: u * Math.cos(node) - tilted * Math.sin(node),
    y: u * Math.sin(node) + tilted * Math.cos(node),
    z: v * Math.sin(orbit.inclination),
  };
}

/** The moment that two-line elements are for: the year in two digits, then the day of the year with its fraction. */
export function epochOf(line1: string): number {
  const year = Number(line1.slice(18, 20));
  return Date.UTC(year < 57 ? 2000 + year : 1900 + year, 0, 1) + (Number(line1.slice(20, 32)) - 1) * DAY;
}

/** A satellite that crosses the sky. */
export type Track = {
  id: number;
  name: string;
  /** Whether it is known to be bright enough for the eye when sunlight falls on it. */
  isBright: boolean;
  /** Brightness at 1000 km when half lit, where it is known. */
  standardMagnitude: number | null;
  /** From the visitor, in km, or null when the data does not reach that moment. */
  seenAt: (frame: Frame, place: Point) => Vec | null;
};

export function tracksFrom({ station, others, faint = [], gps = [] }: Pick<SkyData, "station" | "others"> & Partial<SkyData>): Track[] {
  const tracks: Track[] = [];
  const known = new Set<number>();
  const add = (track: Track) => {
    if (known.has(track.id)) return;
    known.add(track.id);
    tracks.push(track);
  };
  const addElements = (id: number, name: string, isBright: boolean, epoch: number, read: () => SatRec) => {
    let orbit: SatRec;
    try {
      orbit = read();
    } catch {
      return; // one damaged row must not empty the sky
    }
    add({
      id,
      name,
      isBright,
      standardMagnitude: STANDARD_MAGNITUDES[id] ?? null,
      seenAt: (frame, place) => {
        const at = frame.time.date.getTime();
        if (!(Math.abs(at - epoch) <= FRESH_DAYS * DAY)) return null;
        const result = propagate(orbit, frame.time.date);
        return result ? toSky(place, earthAngle(at), result.position) : null;
      },
    });
  };
  if (station) {
    add({
      id: STATION_ID,
      name: "ISS",
      isBright: true,
      standardMagnitude: STANDARD_MAGNITUDES[STATION_ID]!,
      seenAt: (frame) => {
        const at = stationAt(station, frame.time.date.getTime());
        return at && turnToSky(frame, minus(at, frame.observer));
      },
    });
  }
  for (const elements of others) {
    const epoch = Date.parse(`${elements.EPOCH.replace(/Z$/, "").slice(0, 23)}Z`);
    addElements(Number(elements.NORAD_CAT_ID), elements.OBJECT_NAME, true, epoch, () => json2satrec(elements));
  }
  for (const { id, name, line1, line2 } of faint) {
    addElements(id, name, id in STANDARD_MAGNITUDES, epochOf(line1), () => twoline2satrec(line1, line2));
  }
  for (const orbit of gps) {
    add({
      id: navigationId(orbit),
      name: nameOf(orbit),
      isBright: false,
      standardMagnitude: null,
      seenAt: (frame, place) => {
        const at = frame.time.date.getTime();
        return Math.abs(at - orbit.at) > FRESH_GPS_DAYS * DAY ? null : toSky(place, 0, gpsPosition(orbit, at));
      },
    });
  }
  return tracks;
}

const CROSSING: Point = { lat: 0, lon: 0 };
/**
 * Where satellites are above the turning Earth, in km: x towards 0° of longitude on the equator, y towards 90° east
 * and z to the north pole. For drawing them around a globe. Those without data for that moment are null.
 */
export function placesAboveEarth(tracks: readonly Track[], at: number): (Vec | null)[] {
  const frame = frameAt(CROSSING, new Date(at));
  return tracks.map((track) => {
    // Someone at 0°, 0° has x overhead, y to the east and z to the north.
    const seen = track.seenAt(frame, CROSSING);
    return seen && [seen[1] + EARTH_RADIUS_KM, seen[0], -seen[2]];
  });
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

export type Visibility = "visible" | "low" | "inShadow" | "brightSky" | "faint" | "below";

export function visibilityOf({ isBright }: Pick<Track, "isBright">, { elevation, isLit }: Sighting, sunElevation: number): Visibility {
  if (elevation <= 0) return "below";
  if (!isBright) return "faint";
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
    if (position && sun && seen && visibilityOf(track, seen, elevationOf(sun)) === "visible") {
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
