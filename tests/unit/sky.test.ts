import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { angleBetween, azimuthOf, elevationOf, lengthOf, toward, type Vec } from "@/lib/sky/directions";
import { frameAt, heavensAt, starVector, turnToSky } from "@/lib/sky/heavens";
import { sight, stationAt, tracksFrom, visibilityOf, visiblePasses, type Track } from "@/lib/sky/passers";
import { atSpeed, isLive, startAt, timeOf } from "@/components/sky/clock";
import { phoneDirection } from "@/lib/sky/phone";
import { isVisualFile, readStation, readVisual } from "@/server/sync/sky";

const TEHRAN = { lat: 35.6892, lon: 51.389 };
const oem = readFileSync("tests/fixtures/iss-oem.txt", "utf8");
const station = readStation(oem);

const CSV = `OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT
ISS (ZARYA),1998-067A,2020-07-12T21:16:01.000427,15.49507896,.0001413,51.6461,221.2784,89.1723,280.4612,0,U,25544,999,23600,-.31515E-4,-.2218E-4,0
BROKEN,1998-067B,2020-07-12T21:16:01.000427,,.0001413,51.6461,221.2784,89.1723,280.4612,0,U,25545,999,23600,-.31515E-4,-.2218E-4,0
`;

describe("the stars and the Sun", () => {
  it("keeps the pole star above the north, as high as the city's latitude", () => {
    const polaris = turnToSky(frameAt(TEHRAN, new Date("2026-12-28T18:00:00Z")), starVector(37.9545, 89.2641));
    expect(Math.abs(elevationOf(polaris) - TEHRAN.lat)).toBeLessThan(0.8);
  });

  it("puts the Sun in the south at noon and below the horizon at night", () => {
    // Solar noon in Tehran on this day is at 08:36 UTC; the Sun stands 23.3 degrees south of the equator.
    const noon = heavensAt(frameAt(TEHRAN, new Date("2026-12-28T08:36:00Z"))).sun;
    expect(azimuthOf(noon)).toBeCloseTo(180, 0);
    expect(Math.abs(elevationOf(noon) - (90 - 35.69 - 23.26))).toBeLessThan(0.2);
    expect(elevationOf(heavensAt(frameAt(TEHRAN, new Date("2026-12-28T20:00:00Z"))).sun)).toBeLessThan(-50);
  });
});

describe("the space station from NASA's file", () => {
  // NASA states in the same file where and when the station first crosses the equator.
  it("crosses the equator where NASA says it does", () => {
    const below = { lat: 0, lon: -176.01277 };
    const frame = frameAt(below, new Date("2026-12-18T13:05:57.696Z"));
    const position = tracksFrom({ station, others: [] })[0]!.seenAt(frame, below)!;
    expect(elevationOf(position)).toBeGreaterThan(89);
  });

  // Worked out with Skyfield from the same file.
  it.each([
    ["2026-12-28T04:16:00Z", 169.031, 26.957, 825.8],
    ["2026-12-30T02:39:00Z", 92.137, 30.424, 759.7],
  ])("stands over Tehran at %s where Skyfield puts it", (at, azimuth, elevation, range) => {
    const position = tracksFrom({ station, others: [] })[0]!.seenAt(frameAt(TEHRAN, new Date(at)), TEHRAN)!;
    expect(Math.abs(azimuthOf(position) - azimuth)).toBeLessThan(0.05);
    expect(Math.abs(elevationOf(position) - elevation)).toBeLessThan(0.05);
    expect(Math.abs(lengthOf(position) - range)).toBeLessThan(1);
  });

  it("fits the published points between which it was not told", () => {
    const at = station.start + 8 * 60_000;
    const thinned = { ...station, points: station.points.filter((_, i) => i !== 2) };
    const [a, b] = [stationAt(station, at)!, stationAt(thinned, at)!];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(5);
  });

  it("says nothing outside the file and across gaps in it", () => {
    expect(stationAt(station, station.start - 1000)).toBeNull();
    expect(stationAt(station, Date.parse("2026-12-22T00:00:00Z"))).toBeNull();
    expect(stationAt(station, Date.parse("2027-02-01T00:00:00Z"))).toBeNull();
  });

  it("refuses a file about something else", () => {
    expect(() => readStation(oem.replace("1998-067-A", "2021-035-A"))).toThrow();
    expect(() => readStation(oem.replace("EME2000", "ITRF"))).toThrow();
    expect(() => readStation("<html>")).toThrow();
  });
});

describe("satellites from orbital elements", () => {
  const others = readVisual(CSV);

  it("leaves out damaged rows", () => expect(others.map((row) => row.OBJECT_NAME)).toEqual(["ISS (ZARYA)"]));

  it("tells its own file from the list of geosynchronous satellites", () => {
    expect(isVisualFile(CSV)).toBe(true);
    expect(isVisualFile(CSV.replace("15.49507896", "1.00271"))).toBe(false);
  });

  // Worked out with Skyfield from the same elements.
  it.each([
    ["2020-07-13T00:52:00Z", 50.024, 31.983, 739.4],
    ["2020-07-13T17:32:00Z", 167.752, 47.167, 557.6],
    ["2020-07-13T19:08:00Z", 299.514, 14.023, 1271.4],
  ])("stands over Tehran at %s where Skyfield puts it", (at, azimuth, elevation, range) => {
    const position = tracksFrom({ station: null, others })[0]!.seenAt(frameAt(TEHRAN, new Date(at)), TEHRAN)!;
    expect(Math.abs(azimuthOf(position) - azimuth)).toBeLessThan(0.05);
    expect(Math.abs(elevationOf(position) - elevation)).toBeLessThan(0.05);
    expect(Math.abs(lengthOf(position) - range)).toBeLessThan(1);
  });

  it("does not guess from old elements", () => {
    const track = tracksFrom({ station: null, others })[0]!;
    expect(track.seenAt(frameAt(TEHRAN, new Date("2020-07-24T00:00:00Z")), TEHRAN)).toBeNull();
  });

  it("prefers NASA's path for the station", () => {
    expect(tracksFrom({ station, others }).map((track) => track.name)).toEqual(["ISS"]);
  });
});

describe("what the eye can see", () => {
  const iss = { standardMagnitude: -1.8 };
  const overhead: Vec = [0, 420, 0];

  it("sees a satellite in sunlight from a dark city, and loses it in the Earth's shadow", () => {
    const evening = toward(270, -12);
    const midnight = toward(0, -60);
    expect(visibilityOf(sight(iss, overhead, evening), -12)).toBe("visible");
    expect(visibilityOf(sight(iss, overhead, midnight), -60)).toBe("inShadow");
    expect(visibilityOf(sight(iss, overhead, toward(180, 30)), 30)).toBe("brightSky");
    expect(visibilityOf(sight(iss, [0, -10, -900], evening), -12)).toBe("below");
  });

  it("makes the station about as bright as observers see it", () => {
    const { magnitude } = sight(iss, overhead, toward(270, -12));
    expect(magnitude).toBeGreaterThan(-4.5);
    expect(magnitude).toBeLessThan(-3);
  });

  it("finds the passes and nothing outside them", () => {
    const track: Track = tracksFrom({ station: null, others: readVisual(CSV) })[0]!;
    const from = Date.parse("2020-07-13T00:00:00Z");
    const passes = visiblePasses(track, TEHRAN, from, 48);
    expect(passes.length).toBeGreaterThan(0);
    for (const pass of passes) {
      expect(pass.end - pass.start).toBeLessThan(8 * 60_000);
      for (const at of [pass.start, pass.highest, pass.end]) {
        const frame = frameAt(TEHRAN, new Date(at));
        const { sun } = heavensAt(frame);
        expect(elevationOf(sun)).toBeLessThan(-6);
        expect(sight(track, track.seenAt(frame, TEHRAN)!, sun).isLit).toBe(true);
      }
      expect(angleBetween(pass.startDirection, pass.endDirection)).toBeGreaterThan(1);
    }
  });
});

describe("a phone held up to the sky", () => {
  it.each([
    ["upright, facing north", 0, 90, 0, 0, 0],
    ["upright, facing west", 90, 90, 0, 270, 0],
    ["tilted back by 45 degrees, facing south", 180, 135, 0, 180, 45],
    ["on its side, facing east", 0, 0, -90, 90, 0],
  ])("%s", (_name, alpha, beta, gamma, azimuth, elevation) => {
    const direction = phoneDirection(alpha, beta, gamma);
    expect(elevationOf(direction)).toBeCloseTo(elevation, 6);
    expect(angleBetween(direction, toward(azimuth, elevation))).toBeLessThan(0.001);
  });

  it("looks at the ground when it lies on a table", () => expect(elevationOf(phoneDirection(20, 0, 0))).toBeCloseTo(-90, 5));
});

describe("the clock", () => {
  it("runs on from the moment it shows when its speed changes", () => {
    const fast = atSpeed(startAt(1000, 1, 0), 60, 500);
    expect(timeOf(fast, 500)).toBe(1500);
    expect(timeOf(fast, 1500)).toBe(61_500);
    expect(isLive(fast, 1500)).toBe(false);
  });
});
