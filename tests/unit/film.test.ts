import { describe, expect, it } from "vitest";
import { CHAPTER_START, chapterAt, CHAPTERS, LANDING, TIMES } from "@/components/film/chapters";
import { createDirector, type Exploring } from "@/components/film/director";
import { altitudeKm, filmSatellite, landingAt, METRE, placeLandmark, setStage, spotOnBelt, toward, viewAt, type View } from "@/components/film/shots";
import { formatAltitude } from "@/lib/format";
import { look, ORBIT_RADIUS } from "@/lib/look";

const places = {
  Tehran: { lat: 35.6892, lon: 51.389 },
  Sydney: { lat: -33.8688, lon: 151.2093 },
  "Los Angeles": { lat: 34.05, lon: -118.24 },
  Quito: { lat: -0.18, lon: -78.47 },
  Fiji: { lat: -17.7, lon: 178 },
};
const positions = [-119, -61, 13, 42, 105, 156, 177];

describe.each(Object.entries(places))("the film from %s", (_, place) => {
  const stage = setStage(place, positions);

  it("points at a satellite that can be seen", () => {
    expect(look(place.lat, place.lon, stage.satellite).elevation).toBeGreaterThan(15);
    // In the film the satellite stands where the dish of that city would look.
    const direction = stage.target.clone().normalize();
    const { elevation, azimuth } = look(place.lat, place.lon, stage.satellite);
    expect((Math.asin(direction.y) * 180) / Math.PI).toBeCloseTo(elevation, 4);
    expect((((Math.atan2(direction.x, -direction.z) * 180) / Math.PI) + 360) % 360).toBeCloseTo(azimuth, 4);
  });

  it.each([0.5, 1, 1.8, 2.4])("never goes under the ground or jumps, on a screen of shape %s", (aspect) => {
    let before = viewAt(stage, aspect, 0);
    for (let time = 0; time <= TIMES.end + 40; time += 1 / 60) {
      const view = viewAt(stage, aspect, time);
      expect(altitudeKm(view.eye)).toBeGreaterThan(0.004);
      const distance = view.eye.distanceTo(view.focus);
      expect(view.eye.distanceTo(before.eye) / distance).toBeLessThan(0.25);
      expect(view.up.angleTo(before.up)).toBeLessThan(0.1);
      before = view;
    }
  });
});

it("climbs from the roofs to far beyond the satellites", () => {
  const stage = setStage(places.Tehran, positions);
  expect(stage.satellite).toBe(42);
  expect(altitudeKm(viewAt(stage, 1.8, 0).eye)).toBeLessThan(0.03);
  expect(viewAt(stage, 1.8, TIMES.orbit).eye.length()).toBeGreaterThan(ORBIT_RADIUS);
});

it("falls back to the visitor's own longitude without a list of satellites", () => {
  expect(filmSatellite(places["Los Angeles"], [])).toBe(places["Los Angeles"].lon);
});

it("measures small heights exactly", () => {
  const { eye } = viewAt(setStage(null), 1, 0);
  expect(altitudeKm(eye.set(0, 12 * METRE, 0)) * 1000).toBeCloseTo(12, 6);
});

it("shows the chapters in order", () => {
  const seen = Array.from({ length: 200 }, (_, i) => chapterAt(i / 10));
  expect([...new Set(seen)]).toEqual([...CHAPTERS]);
  expect(CHAPTER_START.home).toBe(0);
});

it("writes heights with the digits that matter", () => {
  expect([0.0117, 0.4567, 8.43, 35786].map(formatAltitude)).toEqual(["12 m", "457 m", "8.4 km", "35,800 km"]);
});

describe("the flights between the film and the globe", () => {
  const { Tehran, Sydney } = places;
  const centred = { x: 0, y: 0 };
  const rings: Exploring["rings"] = [];
  const goal = (place: Exploring["place"], satellite: number | null): Exploring => ({
    place,
    satellite: satellite === null ? null : spotOnBelt(satellite),
    isClose: satellite !== null,
    isUp: satellite !== null,
    reach: null,
    isBeltShown: true,
    rings,
    offset: centred,
  });

  /** Plays a visit and checks every picture of it. */
  function visit(aspect: number) {
    const director = createDirector();
    let before: View | null = null;
    const watch = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        const { view } = director.advance(1 / 60, true, aspect).frame;
        expect(altitudeKm(view.eye)).toBeGreaterThan(0.004);
        if (before) {
          const distance = Math.min(view.eye.distanceTo(view.focus), before.eye.distanceTo(before.focus));
          expect(view.eye.distanceTo(before.eye) / distance).toBeLessThan(0.3);
          const [now, then] = [view, before].map(({ eye, focus }) => focus.clone().sub(eye));
          expect(now!.angleTo(then!)).toBeLessThan(0.15);
          expect(view.up.angleTo(before.up)).toBeLessThan(0.15);
        }
        before = view;
      }
      return before!;
    };
    const explore = (place: Exploring["place"], satellite: number | null) => {
      director.explore(goal(place, satellite));
      director.restage(setStage(place, positions, satellite));
      // The picture stays where it was on the Earth, though the axes of the film have turned.
      before = null;
    };
    return { director, watch, explore };
  }

  it.each([0.5, 1, 1.8])("never go through the Earth or jump, on a screen of shape %s", (aspect) => {
    const { director, watch, explore } = visit(aspect);
    watch(1);
    explore(Tehran, null);
    watch(4);
    explore(Tehran, 42);
    watch(4);
    explore(Tehran, -61);
    watch(4);
    explore(Sydney, 156);
    watch(4);
    explore(Sydney, null);
    watch(1);
    director.open("signal");
    watch(4);
    director.open("home");
    watch(5);
    explore(Sydney, 156);
    watch(5);
    director.open("orbit");
    watch(4);
  });

  it("start from the picture on the screen, also when the city changes", () => {
    const { director, watch, explore } = visit(1.5);
    explore(Tehran, null);
    const before = director.stage.toGlobe(watch(5).eye);
    explore(Sydney, null);
    const after = director.stage.toGlobe(director.advance(1e-6, true, 1.5).frame.view.eye);
    expect(after.distanceTo(before)).toBeLessThan(1e-3);
  });

  it.each([
    [Tehran, Sydney],
    [Tehran, { lat: -Tehran.lat, lon: Tehran.lon - 180 }],
    [{ lat: 70, lon: 0 }, { lat: 70, lon: 170 }],
  ])("carry the film from the roofs of one city to those of another", (from, to) => {
    const { director, watch } = visit(1.5);
    director.restage(setStage(from));
    watch(1);
    let hasArrived = false;
    let highest = 0;
    director.travel(setStage(to), () => (hasArrived = true));
    while (!hasArrived) highest = Math.max(highest, altitudeKm(watch(1 / 60).eye));
    expect(highest).toBeGreaterThan(5000);
    expect(director.stage.place).toEqual(to);
    // It arrived over the Earth, and comes down from there.
    const { eye } = director.advance(1 / 60, true, 1.5).frame.view;
    expect(altitudeKm(eye)).toBeGreaterThan(5000);
    const { eye: end } = director.advance(5, true, 1.5).frame.view;
    expect(altitudeKm(end)).toBeLessThan(0.1);
  });

  it("happen at once for those who prefer no motion", () => {
    const director = createDirector();
    director.advance(0, false, 1.5, true);
    director.explore(goal(Tehran, 42), true);
    director.restage(setStage(Tehran, positions, 42));
    const { frame, isMoving } = director.advance(0, false, 1.5, true);
    expect(isMoving).toBe(false);
    const satellite = director.stage.target;
    expect(frame.view.eye.distanceTo(satellite)).toBeLessThan(3);
  });

  it("let the visitor turn and come closer, but not into the ground", () => {
    const { director, watch, explore } = visit(1.5);
    explore(null, null);
    const start = watch(5).eye.length();
    for (let i = 0; i < 40; i++) director.zoom(0.8);
    director.turn(2, 5);
    for (let i = 0; i < 180; i++) {
      const { eye } = director.advance(1 / 60, true, 1.5).frame.view;
      expect(altitudeKm(eye)).toBeGreaterThan(10);
      if (i === 179) expect(eye.length()).toBeLessThan(start);
    }
  });
});

describe("the building behind the roofs", () => {
  const Mashhad = { lat: 36.3, lon: 59.6 };

  it("is that of the city, and nowhere else", () => {
    expect(setStage(places.Tehran).landmark?.id).toBe("milad");
    expect(setStage(Mashhad).landmark?.id).toBe("razavi");
    expect(setStage(places.Quito).landmark).toBeNull();
  });

  it("keeps the true size of a tower, and lets low ones stand out", () => {
    const tower = placeLandmark(setStage(places.Tehran), { height: 435, width: 120 });
    expect(tower.scale).toBe(1);
    expect(tower.at.length()).toBeGreaterThan(1500);
    const low = placeLandmark(setStage(Mashhad), { height: 41, width: 150 });
    expect(low.scale).toBeGreaterThan(1);
    expect(low.at.length()).toBeGreaterThan(500);
  });

  it("stands in front of the camera", () => {
    for (const place of [places.Tehran, places.Sydney]) {
      const stage = setStage(place);
      const { eye, focus } = viewAt(stage, 1.8, 0);
      const { at } = placeLandmark(stage, { height: 100, width: 100 });
      expect(focus.clone().sub(eye).setY(0).angleTo(at.clone().setY(0))).toBeLessThan(0.15);
    }
  });
});

describe("the way onto the roof", () => {
  const look = { azimuth: 180, elevation: 26, fov: 76 };
  const goal: Exploring = { place: places.Tehran, satellite: null, isClose: false, isUp: false, reach: null, isBeltShown: true, rings: [], offset: { x: 0, y: 0 } };

  it("ends where someone on the roof looks", () => {
    const { view, height } = landingAt(LANDING.seconds, look);
    expect(height * 1000).toBeCloseTo(7.85, 6);
    expect(view.fov).toBeCloseTo(76, 6);
    expect(view.focus.clone().sub(view.eye).angleTo(toward(180, 26))).toBeLessThan(1e-3);
  });

  it.each([0.5, 1.8])("is one shot down and back up, on a screen of shape %s", (aspect) => {
    const director = createDirector();
    let before: View | null = null;
    const watch = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        const { view } = director.advance(1 / 60, true, aspect).frame;
        expect(altitudeKm(view.eye) * 1000).toBeGreaterThan(7.8);
        if (before) {
          const distance = Math.min(view.eye.distanceTo(view.focus), before.eye.distanceTo(before.focus));
          expect(view.eye.distanceTo(before.eye) / distance).toBeLessThan(0.3);
          const [now, then] = [view, before].map(({ eye, focus }) => focus.clone().sub(eye));
          expect(now!.angleTo(then!)).toBeLessThan(0.06);
          expect(view.up.angleTo(before.up)).toBeLessThan(0.08);
        }
        before = view;
      }
    };
    director.explore(goal, true);
    director.restage(setStage(places.Tehran, positions));
    watch(1);
    director.land(look);
    watch(LANDING.seconds + 1);
    expect(director.landing).toMatchObject({ passed: LANDING.seconds, look });
    // The visitor has turned around on the roof.
    before = null;
    director.leave({ azimuth: 60, elevation: 70, fov: 40 });
    director.explore({ ...goal, offset: { x: 0.1, y: 0 } });
    watch(LANDING.seconds + 1);
    expect(director.landing).toBeNull();
    expect(altitudeKm(before!.eye)).toBeGreaterThan(20_000);
  });

  it("happens at once for those who prefer no motion", () => {
    const director = createDirector();
    director.explore(goal, true);
    director.restage(setStage(places.Tehran, positions));
    director.land(look, true);
    const { frame, isMoving } = director.advance(0, false, 1.5, true);
    expect(altitudeKm(frame.view.eye) * 1000).toBeCloseTo(7.85, 6);
    expect(isMoving).toBe(false);
  });
});
