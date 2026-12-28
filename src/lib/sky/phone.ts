import { scaled, type Vec } from "./directions";

/** How a phone is held: where the right and the top of its picture point in the sky, and its screen. */
export type Hold = { right: Vec; up: Vec; back: Vec };

/**
 * From the angles of a deviceorientation event whose alpha counts from north. The angles turn the phone from lying
 * flat, screen up, with its top to the north. `turned` is the angle by which the picture is turned on the screen.
 */
export function heldPhone(alpha: number, beta: number, gamma: number, turned = 0): Hold {
  const angles = [alpha, beta, gamma, turned].map((degrees) => (degrees * Math.PI) / 180) as [number, number, number, number];
  const [ca, cb, cg, ct] = angles.map(Math.cos) as typeof angles;
  const [sa, sb, sg, st] = angles.map(Math.sin) as typeof angles;
  const inSky = (east: number, north: number, up: number): Vec => [east, up, -north];
  const right = inSky(ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg);
  const top = inSky(-sa * cb, ca * cb, sb);
  const mix = (a: Vec, by: number, b: Vec, and: number): Vec => [a[0] * by + b[0] * and, a[1] * by + b[1] * and, a[2] * by + b[2] * and];
  return {
    right: mix(right, ct, top, -st),
    up: mix(right, st, top, ct),
    back: inSky(ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg),
  };
}

/** Where the camera on the back of the phone points. */
export const pointedAt = (hold: Hold): Vec => scaled(hold.back, -1);

/** How far compasses point east of true north at a place, in degrees, by the World Magnetic Model. */
export async function compassError(place: { lat: number; lon: number }, at: Date): Promise<number> {
  const { default: geomagnetism } = await import("geomagnetism");
  return geomagnetism.model(at, { allowOutOfBoundsModel: true }).point([place.lat, place.lon]).decl;
}

type Size = { width: number; height: number };
/**
 * Half the long side of a picture, for a distance of 1. Browsers do not tell a camera's angle; nearly all phones have
 * a main camera like a 26 mm lens on 35 mm film, which sees 67 degrees along the long side of a 4:3 picture.
 */
const LONG_HALF = 0.666;

/** The angle in degrees between the top and the foot of `screen` when a camera's picture fills it, cut at the sides. */
export function pictureFov(picture: Size, screen: Size, closeness = 1): number {
  const scale = Math.max(screen.width / picture.width, screen.height / picture.height) * closeness;
  const half = (LONG_HALF * screen.height) / (Math.max(picture.width, picture.height) * scale);
  return (Math.atan(half) * 360) / Math.PI;
}
