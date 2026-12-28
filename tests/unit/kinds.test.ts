import { expect, test } from "vitest";
import { kindsOf, layerOf } from "@/lib/kinds";
import { packSpacecraft, unpackSpacecraft, type SpacecraftSummary } from "@/lib/spacecraft";
import { isInRing } from "@/server/sync/gcat";

const com = (name: string, operator = "Op") => ({ name, operator, purpose: "communications" as const });

test("a satellite can be of several kinds", () => {
  expect(kindsOf(com("Hot Bird 13F"), true)).toEqual(["tv", "telecom"]);
  expect(kindsOf(com("DIRECTV 15", "DirecTV"))).toEqual(["tv", "telecom"]);
  expect(kindsOf(com("Inmarsat 4F1"))).toEqual(["telecom"]);
  expect(kindsOf({ name: "GOES 19", purpose: "weather" }, true)).toEqual(["weather"]);
});

test("the name alone tells a member of an internet fleet", () => {
  expect(kindsOf({ name: "STARLINK-1234", purpose: null })).toEqual(["telecom", "internet"]);
  expect(kindsOf(com("KA-SAT"), true)).toEqual(["telecom", "internet"]);
  expect(kindsOf(com("Echostar 19"))).toContain("internet");
  expect(kindsOf(com("Echostar 11"))).not.toContain("internet");
});

test("no kind is made up", () => {
  expect(kindsOf({ name: "USA 326", operator: "NRO", purpose: null }, true)).toEqual([]);
  expect(kindsOf({ name: "Unheard-of 1", purpose: null })).toEqual([]);
});

test("orbit classes are in layers", () => {
  expect(["LLEO/I", "LEO/S", "MEO", "GEO/S", "HEO/M", "HCO", "SO", "?"].map(layerOf)).toEqual([
    "lowest", "low", "medium", "geostationary", "high", "beyond", null, null,
  ]);
});

test("a packed row can be read back", () => {
  const starlink: SpacecraftSummary = {
    slug: "starlink-fleet", name: "Starlink", nameFa: null, members: 9000, operator: "SpaceX", kinds: ["telecom", "internet"],
    layer: "lowest", perigeeKm: 540, apogeeKm: 550, inclination: null, inclinations: [[53, 6200], [43, 2100]],
  };
  for (const row of [starlink, { ...starlink, kinds: [], layer: null, inclinations: null }]) {
    expect(unpackSpacecraft(packSpacecraft(row))).toEqual(row);
  }
});

test("a satellite whose listed orbit is from its way up is in the ring once geotab has it at rest", () => {
  const active = (OpOrbit: string) => ({ OpOrbit }) as Parameters<typeof isInRing>[0];
  const geotab = (DriftRate: string, TDate = "*", TF = "P") => ({ DriftRate, TDate, TF }) as Parameters<typeof isInRing>[1];
  expect(isInRing(active("HEO"), geotab("0.01E"))).toBe(true);
  expect(isInRing(active("GEO/S"), undefined)).toBe(true);
  expect(isInRing(active("HEO"), undefined)).toBe(false);
  expect(isInRing(active("HEO"), geotab("4.50W"))).toBe(false);
  expect(isInRing(active("GEO/S"), geotab("0.01E", "2024 Jan 1"))).toBe(false);
});
