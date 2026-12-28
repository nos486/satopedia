import { expect, test } from "vitest";
import { groupOf, GROUPS } from "@/lib/groups";
import { kindsOf, layerOf } from "@/lib/kinds";

const group = (name: string, orbit: string, purpose: "navigation" | "communications" | "surveillance" | "earth" | null) =>
  groupOf({ name, kinds: kindsOf({ name, purpose }), layer: layerOf(orbit) });

test("navigation satellites belong to their system", () => {
  const names = ["GPS III SV09", "NAVSTAR 56 (USA 180)", "GalileoSat-27", "Beidou DW 12", "IRNSS-R1I", "NVS-01", "Michibiki-6"];
  expect(names.map((name) => group(name, "MEO", "navigation"))).toEqual([
    "gps", "gps", "galileo", "beidou", "navic", "navic", "qzss",
  ]);
});

test("only the Kosmos satellites for navigation high up are GLONASS", () => {
  expect(group("Kosmos-2569", "MEO", "navigation")).toBe("glonass");
  expect(group("Kosmos-2463", "LEO/I", "navigation")).toBeNull();
  expect(group("Kosmos-2541", "HEO/M", "surveillance")).toBeNull();
});

test("telecom satellites belong to their brand, whoever owns them now", () => {
  const names = ["Thuraya 3", "Thuraya 4-NGS", "STARLINK-1234", "Türksat 5B", "EUTELSAT HOT BIRD 13F", "Eutelsat 7C", "Badr-8", "INMARSAT 4 F1", "SES-17"];
  expect(names.map((name) => group(name, "GEO/S", "communications"))).toEqual([
    "thuraya", "thuraya", "starlink", "turksat", "hotbird", "eutelsat", "arabsat", "inmarsat", "ses",
  ]);
});

test("similar names are not mixed up", () => {
  expect(group("Turksat-3USat", "LEO/S", "communications")).toBeNull();
  expect(group("Global-12", "LEO/I", "earth")).toBe("blacksky");
  expect(group("Globalstar M069", "LEO/I", "communications")).toBe("globalstar");
  expect(group("Unheard-of 1", "GEO/S", null)).toBeNull();
});

test("every group has its own address", () => {
  expect(new Set(GROUPS.map(({ id }) => id)).size).toBe(GROUPS.length);
});
