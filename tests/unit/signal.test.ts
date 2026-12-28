import { describe, expect, it } from "vitest";
import { bitRateMbps, diseqcCommand, lnbSetting } from "@/lib/lnb";
import { orbitPeriodHours, SIDEREAL_DAY_HOURS } from "@/lib/orbit";
import { oppositeShare, pointingError, simulatedSignal, wantedShare } from "@/lib/signal";

describe("LNB", () => {
  it("switches the universal LNB to its high band at 11700 MHz", () => {
    expect(lnbSetting(11699, "V")).toMatchObject({ localOscillatorMHz: 9750, cableMHz: 1949, volts: 13, tone: false });
    expect(lnbSetting(11700, "H")).toMatchObject({ localOscillatorMHz: 10600, cableMHz: 1100, volts: 18, tone: true });
  });
  it("subtracts the C band signal from its oscillator", () => {
    expect(lnbSetting(3800, "R")).toMatchObject({ type: "c", cableMHz: 1350, volts: 13, tone: false });
  });
  it("has no answer outside those bands", () => expect(lnbSetting(9000, "V")).toBeNull());
  it("builds DiSEqC 1.0 commands", () => {
    expect(diseqcCommand(0, false, false)).toBe("E0 10 38 F0");
    expect(diseqcCommand(3, true, true)).toBe("E0 10 38 FF");
    expect(diseqcCommand(1, true, false)).toBe("E0 10 38 F6");
  });
  it("matches the usual bit rate of a 27500 DVB-S transponder", () => {
    expect(bitRateMbps(27500, "DVB-S QPSK 3/4")).toBeCloseTo(38.01, 2);
  });
});

describe("signal", () => {
  it("splits a wave between the two polarizations", () => {
    expect(wantedShare(0)).toBe(1);
    expect(wantedShare(45)).toBeCloseTo(0.5);
    expect(wantedShare(30) + oppositeShare(30)).toBeCloseTo(1);
  });
  it("measures angles on the sky, not on the scales", () => {
    expect(pointingError({ azimuth: 350, elevation: 0 }, { azimuth: 10, elevation: 0 })).toBeCloseTo(20);
    expect(pointingError({ azimuth: 0, elevation: 60 }, { azimuth: 90, elevation: 60 })).toBeLessThan(45);
  });
  it("is full on target and falls away from it", () => {
    const target = { azimuth: 195.8, elevation: 47.4, skew: 12.8 };
    expect(simulatedSignal(target, target)).toBeCloseTo(1);
    expect(simulatedSignal({ ...target, azimuth: 215 }, target)).toBeLessThan(0.1);
    expect(simulatedSignal({ ...target, skew: 102.8 }, target)).toBeCloseTo(0);
  });
});

it("turns once a day at the geostationary altitude", () => {
  expect(orbitPeriodHours(35786)).toBeCloseTo(SIDEREAL_DAY_HOURS, 2);
});
