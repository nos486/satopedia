import type { Vec } from "@/lib/sky/directions";

/** Radians a second, against the stars. */
export const EARTH_SPIN = 7.2921159e-5;
/** km³/s² */
const GRAVITY = 398_600.44;

/** Where a satellite is, in km on axes that turn with the Earth and have z to the north pole, or null if unknown. */
export type PlaceAt = (moment: number) => Vec | null;

/** Turns a place around the axis of the Earth, eastwards. */
function turned([x, y, z]: Vec, angle: number): Vec {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos - y * sin, x * sin + y * cos, z];
}

export type Motion = {
  at: Vec;
  /** Speed around the Earth in km/s, as it is usually given: against the stars, not against the turning ground. */
  speed: number;
  /** Seconds for one time around. */
  period: number;
  /** A short step ahead over the ground. */
  next: Vec;
};

/** How a satellite moves at a moment, from two places close together. */
export function motionAt(placeAt: PlaceAt, moment: number): Motion | null {
  const [at, next] = [placeAt(moment), placeAt(moment + 1000)];
  if (!at || !next) return null;
  const still = turned(next, EARTH_SPIN);
  const speed = Math.hypot(still[0] - at[0], still[1] - at[1], still[2] - at[2]);
  const size = 1 / (2 / Math.hypot(...at) - speed ** 2 / GRAVITY);
  // One that leaves the Earth never comes around.
  if (!(size > 0)) return null;
  return { at, next, speed, period: 2 * Math.PI * Math.sqrt(size ** 3 / GRAVITY) };
}

/**
 * One time around, as the orbit lies at this moment: a closed line that stands still against the stars, so the
 * Earth turns under it by `EARTH_SPIN`. Null where a part of it is unknown.
 */
export function orbitOf(placeAt: PlaceAt, moment: number, steps: number): Vec[] | null {
  const motion = motionAt(placeAt, moment);
  if (!motion) return null;
  const line = Array.from({ length: steps }, (_, step) => {
    const after = (step / steps) * motion.period;
    const place = placeAt(moment + after * 1000);
    return place && turned(place, EARTH_SPIN * after);
  });
  return line.every((place) => place !== null) ? [...line, line[0]!] : null;
}

/** The ground it flies over in the next turn, `radius` from the centre of the Earth. */
export function groundTrack(placeAt: PlaceAt, moment: number, seconds: number, steps: number, radius: number): Vec[] {
  return Array.from({ length: steps + 1 }, (_, step) => placeAt(moment + (step / steps) * seconds * 1000)).flatMap((place) => {
    if (!place) return [];
    const scale = radius / Math.hypot(...place);
    return [[place[0] * scale, place[1] * scale, place[2] * scale] as Vec];
  });
}

/** Degrees of the point right below, on a round Earth. */
export function below([x, y, z]: Vec): { lat: number; lon: number } {
  return { lat: (Math.asin(z / Math.hypot(x, y, z)) * 180) / Math.PI, lon: (Math.atan2(y, x) * 180) / Math.PI };
}
