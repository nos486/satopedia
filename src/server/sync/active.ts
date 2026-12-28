import type { Listed } from "@/lib/sky/passers";
import { epochOf } from "@/lib/sky/passers";
import { longitudeAt, type Orbit } from "./celestrak";

/** CelesTrak's list of all active satellites. .github/workflows/orbits.yml puts it here twice a day. */
export const ACTIVE_URL = "https://raw.githubusercontent.com/nos486/satopedia/orbits/active.tle";

const EARTH_TURNS_PER_DAY = 1.00273790935;

/** Whether an orbit is the ring's: once a day, nearly round, and not far from the equator. */
const isInRing = ({ line2 }: Listed) =>
  Math.abs(Number(line2.slice(52, 63)) - EARTH_TURNS_PER_DAY) < 0.02 && Number(`0.${line2.slice(26, 33)}`) < 0.02 && Number(line2.slice(8, 16)) < 20;

/** Where a satellite of the ring stands, as the list of the ring would say it. */
const standing = ({ id, name, line1, line2 }: Listed): Orbit => {
  const epoch = new Date(epochOf(line1));
  return {
    noradId: id,
    name,
    epoch: epoch.toISOString(),
    longitude: longitudeAt(epoch, { node: Number(line2.slice(17, 25)), pericenter: Number(line2.slice(34, 42)), meanAnomaly: Number(line2.slice(43, 51)) }),
    inclination: Number(line2.slice(8, 16)),
    driftDegPerDay: (Number(line2.slice(52, 63)) - EARTH_TURNS_PER_DAY) * 360,
  };
};

/** Starlink has a place of its own, since a row of the database holds two megabytes at most. */
export function sorted(listed: readonly Listed[]): { ring: Orbit[]; starlinks: Listed[]; others: Listed[] } {
  const isStarlink = ({ name }: Listed) => /^starlink/i.test(name);
  return {
    ring: listed.filter(isInRing).map(standing),
    starlinks: listed.filter(isStarlink),
    others: listed.filter((one) => !isInRing(one) && !isStarlink(one)),
  };
}
