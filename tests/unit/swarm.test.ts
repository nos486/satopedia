import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { lengthOf, minus, type Vec } from "@/lib/sky/directions";
import { packed, placesAboveEarth, tracksFrom, unpacked, type SkyData } from "@/lib/sky/passers";
import { above, stepOf, swarmOf } from "@/lib/sky/swarm";
import { readLines, readSatnogs } from "@/server/sync/sky";

const AT = Date.UTC(2026, 11, 28, 13, 0);
const starlinks = readLines(readFileSync("tests/fixtures/starlink.tle", "utf8"));
const others = readSatnogs(readFileSync("tests/fixtures/satnogs.json", "utf8"));
const sky: SkyData = { station: null, others: [], faint: others, gps: [], pages: { [others[0]!.id]: { slug: "one", purpose: "weather", kinds: ["weather"], layer: "low", group: null } } };
const fleet = { slug: "starlink", kinds: ["telecom" as const, "internet" as const], layer: "lowest" as const, group: "starlink", members: starlinks.map(packed) };
const swarm = swarmOf({ sky, fleets: [fleet] }, async (at, tracks) => stepOf(tracks, at));

it("reads the whole lines of a file and leaves damaged ones out", () => {
  expect(starlinks.map(({ id, name }) => [id, name])).toEqual([[44714, "STARLINK-1008"], [44718, "STARLINK-1012"], [44723, "STARLINK-1017"], [44725, "STARLINK-1020"]]);
});

it("puts a satellite in the same place from the short form as from its two lines", () => {
  const listed = [...starlinks, ...others];
  const [whole, short] = [listed, listed.map(packed).map(unpacked)].map((faint) => placesAboveEarth(tracksFrom({ station: null, others: [], faint }), AT));
  expect(whole!.filter(Boolean)).toHaveLength(listed.length);
  whole!.forEach((place, i) => expect(lengthOf(minus(place!, short![i]!))).toBeLessThan(0.001));
});

it("keeps every list in the order of the places, with the page of the fleet", async () => {
  const index = swarm.indexOf(44718);
  expect([swarm.names[index], swarm.slugs[index], swarm.layers[index]]).toEqual(["STARLINK-1012", "starlink", "lowest"]);
  expect(swarm.slugs[swarm.indexOf(others[0]!.id)]).toBe("one");
  expect(swarm.count).toBe(starlinks.length + others.length);
  const { from } = await swarm.step(AT);
  expect(lengthOf(minus([...from.slice(index * 3, index * 3 + 3)] as unknown as Vec, swarm.at(index, AT)!))).toBeLessThan(0.01);
});

it("strays at most about a kilometre when a satellite is moved evenly between two steps", async () => {
  const { at, until, from, to } = await swarm.step(AT);
  const middle = [0, 1, 2].map((axis) => (from[axis]! + to[axis]!) / 2) as unknown as Vec;
  expect(lengthOf(minus(middle, swarm.at(0, (at + until) / 2)!))).toBeLessThan(1.2);
});

it("finds a satellite overhead for someone who stands right below it", async () => {
  const { from } = await swarm.step(AT);
  const [x, y, z] = from.slice(0, 3) as unknown as Vec;
  const below = { lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI, lon: (Math.atan2(y, x) * 180) / Math.PI };
  expect(above(from, below)[0]).toMatchObject({ index: 0 });
  expect(above(from, below)[0]!.elevation).toBeGreaterThan(87); // the flattened Earth leans the vertical a little
  expect(above(from, { lat: -below.lat, lon: below.lon + 180 }).map(({ index }) => index)).not.toContain(0);
});

it("leaves out the places of old elements", () => {
  expect(above(stepOf([swarm.orbit(0)], AT + 30 * 86_400_000).from, { lat: 0, lon: 0 }, -90)).toEqual([]);
});
