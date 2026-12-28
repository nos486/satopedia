/** A direction or a distance in the visitor's sky: x is east, y is up, z is south. */
export type Vec = readonly [x: number, y: number, z: number];

const rad = Math.PI / 180;

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const lengthOf = (a: Vec) => Math.hypot(...a);
export const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scaled = (a: Vec, by: number): Vec => [a[0] * by, a[1] * by, a[2] * by];
export const unit = (a: Vec): Vec => scaled(a, 1 / lengthOf(a));

/** The unit vector for an azimuth from true north and a height above the horizon, in degrees. */
export function toward(azimuth: number, elevation: number): Vec {
  const [a, e] = [azimuth * rad, elevation * rad];
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

export const elevationOf = (v: Vec) => Math.asin(Math.min(1, Math.max(-1, v[1] / lengthOf(v)))) / rad;
export const azimuthOf = (v: Vec) => (Math.atan2(v[0], -v[2]) / rad + 360) % 360;

/** The angle between two directions, in degrees. */
export const angleBetween = (a: Vec, b: Vec) =>
  Math.acos(Math.min(1, Math.max(-1, dot(a, b) / lengthOf(a) / lengthOf(b)))) / rad;
