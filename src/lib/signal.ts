import type { Look } from "./look";

const rad = Math.PI / 180;

/** Share of a linear wave's power that a linear probe takes in when it is turned `error` degrees away. */
export const wantedShare = (error: number) => Math.cos(error * rad) ** 2;
/** Share of the opposite polarization that leaks in at the same time. */
export const oppositeShare = (error: number) => Math.sin(error * rad) ** 2;

export type Pose = Pick<Look, "azimuth" | "elevation" | "skew">;

/** Angle in degrees between two directions in the sky. */
export function pointingError(a: Omit<Pose, "skew">, b: Omit<Pose, "skew">): number {
  const cosine =
    Math.sin(a.elevation * rad) * Math.sin(b.elevation * rad) +
    Math.cos(a.elevation * rad) * Math.cos(b.elevation * rad) * Math.cos((a.azimuth - b.azimuth) * rad);
  return Math.acos(Math.min(1, Math.max(-1, cosine))) / rad;
}

/** Half-power width of the simulated dish. A real one is far narrower, about 2 degrees, and too hard to find by mouse. */
const BEAM_WIDTH = 8;

/** Signal from 0 to 1 for the practice mode. It teaches the idea; it does not predict a real reading. */
export function simulatedSignal(pose: Pose, target: Pose): number {
  const beam = Math.exp(-4 * Math.LN2 * (pointingError(pose, target) / BEAM_WIDTH) ** 2);
  return beam * wantedShare(pose.skew - target.skew);
}
