import { expect, test } from "vitest";
import { COVERAGE } from "../../src/data/coverage";
import { REGIONS } from "../../src/db/options";
import { countryName } from "../../src/lib/country";
import { COUNTRIES_OF } from "../../src/lib/regions";
import type { SatelliteSummary } from "../../src/lib/satellites";
import { isOld, suggest, type CoverageSummary } from "../../src/lib/suggest";

const TEHRAN = { lat: 35.69, lon: 51.42, country: "IR" };
const TODAY = new Date("2026-12-28");

const row = (id: string, positions: number[], more: Partial<CoverageSummary> = {}): CoverageSummary => ({
  id, positions, areaEn: id, areaFa: null, countries: [], regions: [], tvChannels: null, networks: [],
  platforms: [], sourceName: "Test", sourceUrl: null, asOf: null, ...more,
});
const satellite = (slug: string, orbitalPosition: number, more: Partial<SatelliteSummary> = {}): SatelliteSummary => ({
  slug, nameEn: slug, nameFa: null, operator: "Op", orbitalPosition, launchDate: null, bands: [],
  status: "active", polSkewOffsetDeg: null, purpose: "communications", kinds: ["telecom"], layer: "geostationary", group: null, ...more,
});
const positions = (rows: CoverageSummary[], place = TEHRAN) =>
  suggest(rows, [], place, TODAY).map((suggestion) => suggestion.positions);

test("a satellite above the horizon is not suggested without a source", () => {
  expect(suggest([row("turkey", [42], { countries: ["TR"] })], [satellite("a", 42)], TEHRAN, TODAY)).toEqual([]);
});

test("a source for the country is no use below the horizon", () => {
  expect(positions([row("far", [-100], { countries: ["IR"] })])).toEqual([]);
});

test("the named country comes first, then a clear view, a recent source and more channels", () => {
  const iran = { countries: ["IR"] };
  const region = { regions: ["middle-east" as const] };
  expect(
    positions([
      row("region", [26], { ...region, tvChannels: 900 }),
      row("old", [52.5], { ...iran, tvChannels: 125, asOf: "2018-08" }),
      row("few", [13], { ...iran, tvChannels: 50, asOf: "2026-03" }),
      row("many", [42], { ...iran, tvChannels: 500 }),
      row("low", [-20], { ...iran, tvChannels: 999 }),
    ]),
  ).toEqual([[42], [13], [52.5], [-20], [26]]);
});

test("rows of one position are put together, and only those that match", () => {
  const [only, ...others] = suggest(
    [
      row("wide", [13], { regions: ["middle-east"], tvChannels: 950 }),
      row("named", [13], { countries: ["IQ", "IR"], tvChannels: 50 }),
      row("italy", [13], { countries: ["IT"] }),
      row("speakers", [13], { tvChannels: 999 }),
    ],
    [],
    TEHRAN,
    TODAY,
  );
  expect(others).toEqual([]);
  expect(only!.namesCountry).toBe(true);
  expect(only!.reasons.map(({ row, region }) => [row.id, region])).toEqual([["named", null], ["wide", "middle-east"]]);
  expect(only!.unplaced.map(({ id }) => id)).toEqual(["speakers"]);
});

test("positions that a source treats as one are one suggestion, others stay apart", () => {
  const more = { regions: ["middle-east" as const] };
  expect(positions([row("7w", [-7, -8], more)])).toEqual([[-7, -8]]);
  expect(positions([row("paksat", [38, 38.2], more)])).toEqual([[38]]);
  expect(positions([row("saudi", [26, 30.5], more)])).toHaveLength(2);
  expect(positions([row("a", [52], more), row("b", [52.5], more)])).toHaveLength(2);
});

test("only working communications satellites are listed, the nearest first", () => {
  const all = [
    satellite("near", 13.2), satellite("exact", 13), satellite("away", 14),
    satellite("retired", 13, { status: "retired" }), satellite("weather", 13, { purpose: "weather" }),
  ];
  const [found] = suggest([row("13e", [13], { countries: ["IR"] })], all, TEHRAN, TODAY);
  expect(found!.satellites.map((s) => s.slug)).toEqual(["exact", "near"]);
});

test("the bundled data has suggestions for Tehran, those that name Iran first", () => {
  const found = suggest(COVERAGE, [], TEHRAN, TODAY);
  expect(found.slice(0, 2).map((s) => s.positions[0])).toEqual([13, 52]);
  expect(found.slice(0, 2).every((s) => s.namesCountry)).toBe(true);
  expect(found.slice(2).some((s) => s.namesCountry)).toBe(false);
});

test("figures are old after three years, and unknown dates are not called old", () => {
  expect(isOld("2018-08", TODAY)).toBe(true);
  expect(isOld("2023-09", TODAY)).toBe(false);
  expect(isOld(null, TODAY)).toBe(false);
});

test("every region has real countries, each once", () => {
  expect(Object.keys(COUNTRIES_OF).sort()).toEqual([...REGIONS].sort());
  for (const [region, codes] of Object.entries(COUNTRIES_OF)) {
    expect(new Set(codes).size, region).toBe(codes.length);
    for (const code of codes) expect(countryName(code, "en"), `${region} ${code}`).not.toBe(code);
  }
});
