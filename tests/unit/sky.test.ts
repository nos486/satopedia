import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { angleBetween, azimuthOf, elevationOf, lengthOf, toward, type Vec } from "@/lib/sky/directions";
import { frameAt, heavensAt, starVector, turnToSky } from "@/lib/sky/heavens";
import { gpsPosition, placesAboveEarth, sight, stationAt, tracksFrom, visibilityOf, visiblePasses, type Track } from "@/lib/sky/passers";
import { atSpeed, isLive, startAt, timeOf } from "@/components/sky/clock";
import { compassError, heldPhone, pictureFov, pointedAt } from "@/lib/sky/phone";
import { isVisualFile, readGps, readSatnogs, readStation, readVisual } from "@/server/sync/sky";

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
  const iss = { isBright: true, standardMagnitude: -1.8 };
  const overhead: Vec = [0, 420, 0];

  it("sees a satellite in sunlight from a dark city, and loses it in the Earth's shadow", () => {
    const evening = toward(270, -12);
    const midnight = toward(0, -60);
    expect(visibilityOf(iss, sight(iss, overhead, evening), -12)).toBe("visible");
    expect(visibilityOf(iss, sight(iss, overhead, midnight), -60)).toBe("inShadow");
    expect(visibilityOf(iss, sight(iss, overhead, toward(180, 30)), 30)).toBe("brightSky");
    expect(visibilityOf(iss, sight(iss, [0, -10, -900], evening), -12)).toBe("below");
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
    const direction = pointedAt(heldPhone(alpha, beta, gamma));
    expect(elevationOf(direction)).toBeCloseTo(elevation, 6);
    expect(angleBetween(direction, toward(azimuth, elevation))).toBeLessThan(0.001);
  });

  it("looks at the ground when it lies on a table", () => expect(elevationOf(pointedAt(heldPhone(20, 0, 0)))).toBeCloseTo(-90, 5));

  it("keeps the picture upright when the phone and its screen turn together", () => {
    // Upright and facing north, then turned to the left onto its side.
    const [upright, onItsSide] = [heldPhone(0, 90, 0), heldPhone(90, 0, -90, 90)];
    for (const axis of ["right", "up", "back"] as const) expect(angleBetween(upright[axis], onItsSide[axis])).toBeLessThan(0.001);
    expect(angleBetween(upright.up, [0, 1, 0])).toBeLessThan(0.001);
    expect(angleBetween(upright.right, [1, 0, 0])).toBeLessThan(0.001);
  });

  it("knows how far the compass is from true north", async () => {
    const at = new Date("2026-12-28T12:00:00Z");
    expect(await compassError(TEHRAN, at)).toBeCloseTo(5, 0);
    expect(await compassError({ lat: 40.71, lon: -74.01 }, at)).toBeCloseTo(-12.5, 0);
  });

  it("sees the angle of a phone's camera, less where the picture is cut or enlarged", () => {
    const upright = { width: 1080, height: 1920 };
    expect(pictureFov(upright, { width: 400, height: 860 })).toBeCloseTo(67.3, 1);
    expect(pictureFov(upright, { width: 1080, height: 960 })).toBeLessThan(40);
    expect(pictureFov(upright, { width: 400, height: 860 }, 2)).toBeCloseTo(36.8, 1);
    expect(pictureFov({ width: 1920, height: 1080 }, { width: 860, height: 400 })).toBeCloseTo(34.4, 1);
  });
});

describe("the clock", () => {
  it("runs on from the moment it shows when its speed changes", () => {
    const fast = atSpeed(startAt(1000, 1, 0), 60, 500);
    expect(timeOf(fast, 500)).toBe(1500);
    expect(timeOf(fast, 1500)).toBe(61_500);
    expect(isLive(fast, 1500)).toBe(false);
  });
});

describe("satellites that the eye cannot see", () => {
  const text = readFileSync("tests/fixtures/satnogs.json", "utf8");
  const at = Date.parse("2026-12-28T12:00:00Z");

  it("puts SatNOGS's satellites where Skyfield puts them", () => {
    const tracks = tracksFrom({ station: null, others: [], faint: readSatnogs(text) });
    expect(tracks.map(({ name }) => name)).toEqual(["VIGORIDE 5", "COSMOS 2484", "NOAA 20"]);
    const expected: Vec[] = [[2256.6, 311.9, 6180.4], [7708.9, 755.9, -1509.3], [-5501.3, -2958.3, 3587.3]];
    placesAboveEarth(tracks, at).forEach((place, i) => {
      expect(Math.hypot(...expected[i]!.map((value, k) => value - place![k]!))).toBeLessThan(2);
    });
  });

  it("leaves out damaged rows, and orbits that are too old", () => {
    const rows = JSON.parse(text) as Record<string, unknown>[];
    rows[0]!.tle1 = String(rows[0]!.tle1).replace("97", "79").replace("55056", "55065");
    expect(readSatnogs(JSON.stringify([...rows, null, { norad_cat_id: 5 }]))).toHaveLength(2);
    expect(() => readSatnogs("<html>")).toThrow();
    const tracks = tracksFrom({ station: null, others: [], faint: readSatnogs(text) });
    expect(placesAboveEarth(tracks, at + 20 * 86_400_000)).toEqual([null, null, null]);
  });

  it("never says that the eye can see one of them", () => {
    const track = tracksFrom({ station: null, others: [], faint: readSatnogs(text) })[2]!;
    expect(visibilityOf(track, { elevation: 60, isLit: true, position: [0, 1, 0], rangeKm: 900, magnitude: null }, -20)).toBe("faint");
  });

  // The layout of a YUMA almanac as the Coast Guard documents it, with round numbers.
  const block = (prn: number, health = "000", anomaly = 0) => `******** Week 403 almanac for PRN-${prn} ********
ID:                         ${prn}
Health:                     ${health}
Eccentricity:               0.0000000000E+000
Time of Applicability(s):  405504.0000
Orbital Inclination(rad):   0.9599310886
Rate of Right Ascen(r/s):   0.0000000000E+000
SQRT(A)  (m 1/2):           5153.636230
Right Ascen at Week(rad):   0.1000000000E+001
Argument of Perigee(rad):   0.000000000
Mean Anom(rad):             ${anomaly.toFixed(10)}
Af0(s):                     0.0000000000E+000
Af1(s/s):                   0.0000000000E+000
week:                        403

`;

  it("reads the GPS almanac, without the satellites that are switched off", () => {
    const orbits = readGps(block(1) + block(2, "063") + block(3, "000", Math.PI / 2), at);
    expect(orbits.map(({ prn }) => prn)).toEqual([1, 3]);
    // Week 403 counted from 2019 on, less the 18 leap seconds.
    expect(new Date(orbits[0]!.at).toISOString()).toBe("2026-12-31T16:38:06.000Z");

    // At its node a satellite is over the equator; a quarter of a turn later it is as far north as its orbit leans.
    const [first, third] = orbits.map((orbit) => gpsPosition(orbit, orbit.at));
    expect(Math.hypot(first!.x, first!.y, first!.z)).toBeCloseTo(26_559.97, 1);
    expect(first!.z).toBeCloseTo(0, 6);
    const longitude = 1 - 7.2921151467e-5 * 405_504;
    expect(Math.cos(Math.atan2(first!.y, first!.x) - longitude)).toBeCloseTo(1, 9);
    expect((Math.asin(third!.z / 26_559.97) * 180) / Math.PI).toBeCloseTo(55, 3);

    // GPS satellites come back over the same place after a sidereal day.
    const later = gpsPosition(orbits[0]!, orbits[0]!.at + 86_164_090);
    expect(Math.hypot(later.x - first!.x, later.y - first!.y, later.z - first!.z)).toBeLessThan(60);
  });

  it("puts GPS satellites where the elements of the US Space Force put them", () => {
    // USA 180 sends signal 2 and USA 192 signal 12. Both sources as the site read them on 28 December 2026.
    const faint = [
      { id: 28474, name: "USA 180", line1: "1 28474U 04045A   26361.49817686 -.00000078  00000-0  00000+0 0  9990", line2: "2 28474  55.0105 317.0873 0176099 322.5664 212.9595  2.00563933162308" },
      { id: 29601, name: "USA 192", line1: "1 29601U 06052A   26361.35826282  .00000056  00000-0  00000+0 0  9995", line2: "2 29601  54.9058 206.3541 0088643  91.6324 269.4397  2.00553142147280" },
    ];
    const made = { at: 1798649070000, weekSeconds: 319488 };
    const gps = [
      { ...made, prn: 2, eccentricity: 0.01750612259, inclination: 0.9601605199, nodeRate: -8.011762293e-9, rootOfAxis: 5153.619629, node: -2.416891219, perigee: -0.640473681, anomaly: 0.04138190311 },
      { ...made, prn: 12, eccentricity: 0.009100914001, inclination: 0.9578955014, nodeRate: -7.828897534e-9, rootOfAxis: 5153.70752, node: 1.934018335, perigee: 1.598376522, anomaly: 2.801154904 },
    ];
    const [a, b, c, d] = placesAboveEarth(tracksFrom({ station: null, others: [], faint, gps }), Date.parse("2026-12-28T13:00:00Z"));
    for (const [one, other] of [[a!, c!], [b!, d!]] as const) {
      expect(Math.hypot(...one.map((value, i) => value - other[i]!))).toBeLessThan(5);
    }
  });
});
