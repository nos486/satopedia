import { expect, it } from "vitest";
import { gpsPosition, type NavOrbit } from "@/lib/sky/passers";
import { gnssUrl, orbitThrough, readGnss } from "@/server/sync/gnss";

const AT = Date.UTC(2026, 11, 27, 12);
const made: NavOrbit = { system: "galileo", prn: 7, at: AT, weekSeconds: 43_218, eccentricity: 0.0004, inclination: 0.98, nodeRate: -5.6e-9, rootOfAxis: 5440.6, node: 1.2, perigee: 0.7, anomaly: -2.1 };
const placeOf = (orbit: NavOrbit, at: number) => Object.values(gpsPosition(orbit, at)) as [number, number, number];

const field = (value: number) => value.toExponential(12).replace("e", "D").padStart(19);
const rows = (values: number[][]) => values.map((row) => `    ${row.map(field).join("")}`).join("\n");
const kepler = (head: string, health: number) =>
  [
    head + [0, 0, 0].map(field).join(""),
    rows([[1, 0, 0, made.anomaly], [0, made.eccentricity, 0, made.rootOfAxis], [made.weekSeconds, 0, made.node, 0], [made.inclination, 0, made.perigee, made.nodeRate], [0, 0, 0, 0], [0, health, 0, 0], [0, 0, 0, 0]]),
  ].join("\n");

it("asks for the whole file of yesterday, also on New Year's Day", () => {
  expect(gnssUrl(Date.UTC(2026, 11, 28, 5))).toMatch(/2026\/361\/BRDC00WRD_S_20263610000_01D_MN\.rnx\.gz$/);
  expect(gnssUrl(Date.UTC(2027, 0, 1, 5))).toMatch(/2026\/365\//);
});

it("reads the newest orbit of each working satellite, and leaves the fixed ones to the ring", () => {
  const file = [
    "     3.04           N: GNSS NAV DATA    M: MIXED            RINEX VERSION / TYPE",
    "                                                            END OF HEADER",
    kepler("E07 2026 12 27 11 50 18", 0),
    kepler("E07 2026 12 27 12 00 18", 0),
    kepler("E08 2026 12 27 12 00 18", 5),
    kepler("G09 2026 12 27 12 00 00", 0),
    kepler("C03 2026 12 27 12 00 04", 0),
    kepler("C23 2026 12 27 12 00 04", 0),
  ].join("\n");
  const orbits = readGnss(file);
  expect(orbits.map(({ system, prn }) => `${system} ${prn}`)).toEqual(["galileo 7", "beidou 23"]);
  expect(orbits[0]).toEqual(made);
});

it("turns a place and a speed into an orbit that goes on through the right places", () => {
  // The speed of GLONASS comes from where the made-up satellite is half a second before and after.
  const [before, after] = [placeOf(made, AT - 500), placeOf(made, AT + 500)];
  const speed = after.map((v, i) => v - before[i]!) as [number, number, number];
  const text = [
    "END OF HEADER",
    `R07 2026 12 27 12 00 00${[0, 0, 0].map(field).join("")}`,
    rows(placeOf(made, AT).map((v, i) => [v, speed[i]!, 0, 0])),
  ].join("\n");
  const [orbit] = readGnss(text);
  expect(orbit).toMatchObject({ system: "glonass", prn: 7, at: AT });
  expect(orbitThrough(7, AT, placeOf(made, AT), speed)).toBeDefined();
  for (const hours of [0, 1, 6]) {
    const [a, b] = [placeOf(orbit!, AT + hours * 3_600_000), placeOf(made, AT + hours * 3_600_000)];
    // The made-up orbit turns without the pull that turns a real one, which alone makes a few km.
    expect(Math.hypot(...a.map((v, i) => v - b[i]!))).toBeLessThan(8);
  }
});
