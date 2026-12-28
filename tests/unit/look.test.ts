import { describe, expect, it } from "vitest";
import { compassAzimuth, lnbRotation, look, plateAngle } from "@/lib/look";
import { declination } from "@/lib/declination";

// The reference table of the build plan, with its tolerance of 0.05 degrees.
const REFERENCE = [
  ["Tehran, 42°E", 35.6892, 51.389, 42, 195.82, 47.38, 12.8],
  ["Tehran, 13°E", 35.6892, 51.389, 13, 233.63, 32.18, 40.85],
  ["Istanbul, 42°E", 41.0082, 28.9784, 42, 160.59, 40.74, -14.53],
  ["Berlin, 13°E", 52.52, 13.405, 13, 180.51, 29.95, 0.31],
  ["Sydney, 156°E", -33.8688, 151.2093, 156, 8.55, 50.29, -172.91],
] as const;

describe("look", () => {
  it.each(REFERENCE)("%s", (_name, lat, lon, satellite, azimuth, elevation, skew) => {
    const result = look(lat, lon, satellite);
    expect(Math.abs(result.azimuth - azimuth)).toBeLessThan(0.05);
    expect(Math.abs(result.elevation - elevation)).toBeLessThan(0.05);
    expect(Math.abs(result.skew - skew)).toBeLessThan(0.05);
  });

  it("puts a satellite on the other side of the Earth below the horizon", () => {
    expect(look(35.6892, 51.389, -100).elevation).toBeLessThan(0);
  });

  it("gives the same answer across the 180th meridian", () => {
    expect(look(-18, 178, -177).elevation).toBeCloseTo(look(-18, 178, 183).elevation, 9);
  });
});

describe("settings", () => {
  it("offers the smaller of two equal LNB rotations", () => {
    expect(lnbRotation(-172.91)).toBeCloseTo(7.09);
    expect(lnbRotation(12.8)).toBeCloseTo(12.8);
    expect(lnbRotation(-14.53)).toBeCloseTo(-14.53);
    expect(lnbRotation(88, 3.5)).toBeCloseTo(-88.5);
  });

  it("subtracts an eastern declination for the compass and wraps around north", () => {
    expect(compassAzimuth(195.8, 5)).toBeCloseTo(190.8);
    expect(compassAzimuth(2, 5)).toBeCloseTo(357);
  });

  it("subtracts the dish's offset for its plate", () => expect(plateAngle(47.4, 24.6)).toBeCloseTo(22.8));

  it("knows the declination from the World Magnetic Model", () => {
    // Between the values NOAA's model gives for 2025 and 2030: east of north in Tehran, west in New York.
    const date = new Date("2026-06-01");
    expect(declination(35.6892, 51.389, date)).toBeGreaterThan(4);
    expect(declination(35.6892, 51.389, date)).toBeLessThan(6);
    expect(declination(40.71, -74.01, date)).toBeLessThan(-11);
  });
});
