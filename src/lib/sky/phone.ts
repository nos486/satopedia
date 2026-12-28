import type { Vec } from "./directions";

/**
 * Where the back of a phone points, from the angles of a deviceorientation event whose alpha counts from
 * north. The angles turn the phone from lying flat, screen up, with its top to the north.
 */
export function phoneDirection(alpha: number, beta: number, gamma: number): Vec {
  const [a, b, g] = [alpha, beta, gamma].map((degrees) => (degrees * Math.PI) / 180) as [number, number, number];
  const east = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g));
  const north = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
  const up = -Math.cos(b) * Math.cos(g);
  return [east, up, -north];
}
