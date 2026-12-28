import { describe, expect, it } from "vitest";
import { loadCities, nearestCity } from "@/lib/cities";
import { formatAngle, formatCoordinates, formatPosition, windOf } from "@/lib/format";
import { groupByPosition, wrapLongitude } from "@/lib/satellites";
import { searchItems } from "@/lib/search";

const find = async (query: string) => searchItems(await loadCities(), (city) => city.keys, query, 5);

describe("city search", () => {
  it.each([
    ["تهران", "Tehran"],
    ["Tehran", "Tehran"],
    ["اصفهان", "Isfahan"],
    ["كرج", "Karaj"], // Arabic keyboard
    ["استانبول", "Istanbul"],
    ["zurich", "Zürich"],
    ["بندر عباس", "Bandar Abbas"],
  ])("finds %s", async (query, name) => {
    expect((await find(query))[0]?.nameEn).toBe(name);
  });

  it("names a point after a near city only", async () => {
    const cities = await loadCities();
    expect(nearestCity(cities, 35.7, 51.4, 50)?.nameEn).toBe("Tehran");
    expect(nearestCity(cities, -40, -120, 50)).toBeNull();
  });
});

describe("text", () => {
  it("writes positions and angles with Latin digits", () => {
    expect([42, -7, 0, 30.5, -0.8].map(formatPosition)).toEqual(["42°E", "7°W", "0°", "30.5°E", "0.8°W"]);
    expect(formatAngle(-14.53)).toBe("−14.5°");
    expect(formatAngle(-0.01)).toBe("0.0°");
    expect(formatCoordinates(-33.8688, 151.2093)).toBe("33.87°S 151.21°E");
  });
  it("names the eight winds", () => expect([0, 195.8, 233.6, 359].map(windOf)).toEqual(["n", "s", "sw", "n"]));
});

it("groups satellites that share a position, from west to east", () => {
  const groups = groupByPosition([{ orbitalPosition: 42 }, { orbitalPosition: -7 }, { orbitalPosition: 42 }]);
  expect(groups.map((g) => [g.position, g.satellites.length])).toEqual([[-7, 1], [42, 2]]);
  expect(wrapLongitude(200)).toBe(-160);
});
