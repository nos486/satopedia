import { describe, expect, it } from "vitest";
import { CHAPTER_START, chapterAt, CHAPTERS, TIMES } from "@/components/film/chapters";
import { altitudeKm, filmSatellite, METRE, setStage, viewAt } from "@/components/film/shots";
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
