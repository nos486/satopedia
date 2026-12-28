import type { NavOrbit, NavSystem } from "@/lib/sky/passers";

/*
 * The orbits that Galileo, BeiDou and GLONASS satellites send to receivers, collected by stations around the world
 * for the International GNSS Service. One file holds one day of all systems, in the RINEX 3 format.
 */

const DAY = 86_400_000;

/** Yesterday's file, which is whole. The German mapping agency BKG hands it out without a login. */
export function gnssUrl(now = Date.now()): string {
  const day = new Date(now - DAY);
  const year = day.getUTCFullYear();
  const count = String(Math.floor((day.getTime() - Date.UTC(year, 0, 1)) / DAY) + 1).padStart(3, "0");
  return `https://igs.bkg.bund.de/root_ftp/IGS/BRDC/${year}/${count}/BRDC00WRD_S_${year}${count}0000_01D_MN.rnx.gz`;
}

const MU = 398_600.4418; // km³/s²
const EARTH_RATE = 7.292115e-5; // rad/s
const EARTH_KM = 6378.137;
const FLATTENING = 1.0826e-3; // J2

type Triple = [number, number, number];
const crossed = ([a, b, c]: Triple, [x, y, z]: Triple): Triple => [b * z - c * y, c * x - a * z, a * y - b * x];
const size = (v: Triple) => Math.hypot(...v);

/** The ellipse that goes through a place at a speed. Both are in km on axes that turn with the Earth. */
export function orbitThrough(prn: number, at: number, place: Triple, speed: Triple): NavOrbit {
  // The speed that someone among the stars would see.
  const free: Triple = [speed[0] - EARTH_RATE * place[1], speed[1] + EARTH_RATE * place[0], speed[2]];
  const r = size(place);
  const spin = crossed(place, free);
  const axis = 1 / (2 / r - size(free) ** 2 / MU);
  const inclination = Math.acos(spin[2] / size(spin));
  const node = Math.atan2(spin[0], -spin[1]);
  const turned = crossed(free, spin);
  const lean = turned.map((v, i) => v / MU - place[i]! / r) as Triple;
  const eccentricity = size(lean);
  // Both angles are counted along the orbit from where it crosses the equator northward.
  const along = ([x, y, z]: Triple) => Math.atan2(z / Math.sin(inclination), x * Math.cos(node) + y * Math.sin(node));
  const perigee = along(lean);
  const angle = along(place) - perigee;
  const E = 2 * Math.atan2(Math.sqrt(1 - eccentricity) * Math.sin(angle / 2), Math.sqrt(1 + eccentricity) * Math.cos(angle / 2));
  const motion = Math.sqrt(MU / axis ** 3);
  return {
    system: "glonass",
    prn,
    at,
    weekSeconds: 0, // the node is counted from this very moment
    eccentricity,
    inclination,
    nodeRate: -1.5 * motion * FLATTENING * (EARTH_KM / axis) ** 2 * Math.cos(inclination),
    rootOfAxis: Math.sqrt(axis * 1000),
    node,
    perigee,
    anomaly: E - eccentricity * Math.sin(E),
  };
}

const SYSTEM_OF: Record<string, NavSystem> = { R: "glonass", E: "galileo", C: "beidou" };
/** These BeiDou satellites stand still over the equator. Their orbits are counted from other axes, and the ring has them. */
const isFixed = (prn: number) => prn <= 5 || prn >= 59;
/** How far each system's clock is ahead of UTC, in ms. */
const AHEAD: Record<NavSystem, number> = { glonass: 0, galileo: 18_000, beidou: 4_000 };

/** The newest orbit of every satellite of these systems that is in service. */
export function readGnss(text: string): NavOrbit[] {
  const lines = text.slice(text.indexOf("END OF HEADER")).split("\n");
  const newest = new Map<string, NavOrbit>();
  for (let i = 1; i < lines.length; i++) {
    const head = /^([REC])([ \d]\d) (\d{4}) ([ \d]\d) ([ \d]\d) ([ \d]\d) ([ \d]\d) ([ \d]\d)/.exec(lines[i]!);
    if (!head) continue;
    const system = SYSTEM_OF[head[1]!]!;
    const [prn, year, month, day, hour, minute, second] = head.slice(2).map(Number) as [number, number, number, number, number, number, number];
    if (system === "beidou" && isFixed(prn)) continue;
    const value = (row: number, column: number) => {
      const field = (lines[i + row] ?? "").slice(4 + column * 19, 23 + column * 19).trim();
      return field ? Number(field.replace(/[dD]/, "e")) : NaN;
    };
    const at = Date.UTC(year, month - 1, day, hour, minute, second) - AHEAD[system];
    const known = newest.get(`${system} ${prn}`);
    if (known && known.at >= at) continue;
    if (value(system === "glonass" ? 1 : 6, system === "glonass" ? 3 : 1) !== 0) continue; // out of service
    const orbit: NavOrbit =
      system === "glonass"
        ? orbitThrough(prn, at, [value(1, 0), value(2, 0), value(3, 0)], [value(1, 1), value(2, 1), value(3, 1)])
        : {
            system,
            prn,
            at,
            weekSeconds: value(3, 0),
            eccentricity: value(2, 1),
            inclination: value(4, 0),
            nodeRate: value(4, 3),
            rootOfAxis: value(2, 3),
            node: value(3, 2),
            perigee: value(4, 2),
            anomaly: value(1, 3),
          };
    if (Object.values(orbit).every((one) => typeof one === "string" || Number.isFinite(one))) newest.set(`${system} ${prn}`, orbit);
  }
  return [...newest.values()];
}
