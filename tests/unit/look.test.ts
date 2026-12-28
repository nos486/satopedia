import { describe, expect, it } from "vitest";
import { look } from "@/lib/look";

// The reference table of the build plan, with its tolerance of 0.05 degrees.
const REFERENCE = [
  ["Tehran, 42°E", 35.6892, 51.389, 42, 195.82, 47.38],
  ["Tehran, 13°E", 35.6892, 51.389, 13, 233.63, 32.18],
  ["Istanbul, 42°E", 41.0082, 28.9784, 42, 160.59, 40.74],
  ["Berlin, 13°E", 52.52, 13.405, 13, 180.51, 29.95],
  ["Sydney, 156°E", -33.8688, 151.2093, 156, 8.55, 50.29],
] as const;

describe("look", () => {
  it.each(REFERENCE)("%s", (_name, lat, lon, satellite, azimuth, elevation) => {
    const result = look(lat, lon, satellite);
    expect(Math.abs(result.azimuth - azimuth)).toBeLessThan(0.05);
    expect(Math.abs(result.elevation - elevation)).toBeLessThan(0.05);
  });

  it("puts a satellite on the other side of the Earth below the horizon", () => {
    expect(look(35.6892, 51.389, -100).elevation).toBeLessThan(0);
  });

  it("gives the same answer across the 180th meridian", () => {
    expect(look(-18, 178, -177).elevation).toBeCloseTo(look(-18, 178, 183).elevation, 9);
  });
});
