import { describe, expect, it } from "vitest";
import { find, groupsIn, NO_FILTER, refined, type Filter } from "@/components/explorer/find";
import { createDirector } from "@/components/film/director";
import { below, EARTH_SPIN, groundTrack, motionAt, orbitOf } from "@/components/film/paths";
import { outermost } from "@/components/film/rings";
import { setStage, spotAt } from "@/components/film/shots";
import type { SatelliteSummary } from "@/lib/satellites";
import type { Vec } from "@/lib/sky/directions";
import type { SpacecraftSummary } from "@/lib/spacecraft";
import { Vector3 } from "three";

const craft = (slug: string, more: Partial<SpacecraftSummary>): SpacecraftSummary => ({
  slug, name: slug, nameFa: null, members: null, operator: "?", kinds: ["navigation"], layer: "medium", group: null,
  perigeeKm: 20_000, apogeeKm: 20_200, inclination: 55, inclinations: null, ...more,
});
const onBelt = (slug: string, orbitalPosition: number, more: Partial<SatelliteSummary>): SatelliteSummary => ({
  slug, nameEn: slug, nameFa: null, operator: "?", orbitalPosition, launchDate: null, bands: [], status: "active",
  polSkewOffsetDeg: null, purpose: null, kinds: ["telecom"], layer: "geostationary", group: null, ...more,
});
const spacecraft = [
  craft("gps-1", { group: "gps" }),
  craft("gps-2", { group: "gps" }),
  craft("galileo-1", { group: "galileo" }),
  craft("geely-1", { layer: "lowest", apogeeKm: 600 }),
  craft("starlink", { group: "starlink", kinds: ["telecom", "internet"], layer: "lowest", members: 5000, apogeeKm: 550 }),
];
const satellites = [onBelt("beidou-3", 110, { kinds: ["navigation"], group: "beidou" }), onBelt("thuraya-3", 98, { group: "thuraya" })];
const show = (change: Partial<Filter>, above?: Set<string>) => {
  const { groups, others, counts } = find(satellites, spacecraft, { ...NO_FILTER, ...change }, { lat: 35.7, lon: 51.4 }, above);
  return { slugs: [...others.map(({ slug }) => slug), ...groups.flatMap((group) => group.satellites.map(({ slug }) => slug))], counts };
};

describe("the filter", () => {
  it("leaves only GPS when GPS is chosen", () => {
    expect(show({ kind: "navigation", group: "gps" })).toEqual({ slugs: ["gps-1", "gps-2"], counts: { medium: 2 } });
    expect(show({ kind: "navigation" }).slugs).toContain("geely-1");
  });

  it("finds a brand on the ring", () => {
    expect(show({ group: "thuraya" })).toEqual({ slugs: ["thuraya-3"], counts: { geostationary: 1 } });
  });

  it("finds what is out of service by its name or brand, but does not show it", () => {
    const old = onBelt("thuraya-2", 44, { group: "thuraya", status: "retired" });
    const ask = (change: Partial<Filter>) => find([...satellites, old], spacecraft, { ...NO_FILTER, ...change }, null);
    for (const change of [{ query: "thuraya-2" }, { group: "thuraya" }]) {
      const { retired, groups } = ask(change);
      expect(retired).toEqual([old]);
      expect(groups.map(({ position }) => position)).not.toContain(44);
    }
    expect(ask({}).retired).toEqual([]);
    expect(ask({ group: "thuraya", onlyUp: true }).retired).toEqual([]);
  });

  it("offers the groups of a kind, the best known first", () => {
    expect(groupsIn(satellites, spacecraft, "navigation")).toEqual([
      { group: "gps", count: 2 },
      { group: "galileo", count: 1 },
      { group: "beidou", count: 1 },
    ]);
    expect(groupsIn(satellites, spacecraft, null)[0]).toEqual({ group: "starlink", count: 5000 });
  });

  it("gives up what would leave nothing beside a new choice", () => {
    const now: Filter = { ...NO_FILTER, kind: "navigation", group: "gps", layer: "medium" };
    expect(refined(now, { kind: "internet" }, satellites, spacecraft)).toMatchObject({ kind: "internet", group: null, layer: null });
    expect(refined(now, { group: "galileo" }, satellites, spacecraft)).toMatchObject({ group: "galileo", layer: "medium" });
    expect(refined({ ...now, group: null, layer: "lowest" }, { group: "gps" }, satellites, spacecraft)).toMatchObject({ group: "gps", layer: null });
  });

  it("keeps only what is over the city now", () => {
    expect(show({ onlyUp: true }, new Set(["gps-2"])).slugs).toEqual(["gps-2", "thuraya-3", "beidou-3"]);
  });
});

it("comes as close as nearly all of the orbits allow", () => {
  expect(outermost([])).toBeNull();
  expect(outermost([craft("a", { members: 99, apogeeKm: 550 }), craft("b", { apogeeKm: 40_000 })])).toBeCloseTo(1.086, 2);
});

/** A round orbit, tilted by 53 degrees, as seen from the turning Earth. */
const [RADIUS, PERIOD] = [6928, 5739];
const flight = (moment: number): Vec => {
  const [share, turn, tilt] = [(moment / 1000 / PERIOD) * 2 * Math.PI, (-moment / 1000) * EARTH_SPIN, (53 * Math.PI) / 180];
  const [x, y, z] = [RADIUS * Math.cos(share), RADIUS * Math.sin(share) * Math.cos(tilt), RADIUS * Math.sin(share) * Math.sin(tilt)];
  return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), z];
};

describe("a satellite in flight", () => {
  it("has the speed and the time around of its orbit", () => {
    const motion = motionAt(flight, 60_000)!;
    expect(motion.speed).toBeCloseTo(7.58, 1);
    expect(motion.period / PERIOD).toBeCloseTo(1, 2);
    expect(motionAt(() => null, 0)).toBeNull();
  });

  it("comes back to where it was, against the stars", () => {
    const line = orbitOf(flight, 0, 36)!;
    expect(line).toHaveLength(37);
    expect(line[36]).toEqual(line[0]);
    // One plane through the middle of the Earth.
    const tilt = Math.tan((53 * Math.PI) / 180);
    for (const [, y, z] of line) expect(z / RADIUS).toBeCloseTo((y / RADIUS) * tilt, 4);
    expect(orbitOf((at) => (at > 1e6 ? null : flight(at)), 0, 36)).toBeNull();
  });

  it("draws its way on the ground", () => {
    for (const point of groundTrack(flight, 0, PERIOD, 20, 6400)) expect(Math.hypot(...point)).toBeCloseTo(6400, 6);
    expect(below([0, 7000, 0])).toEqual({ lat: 0, lon: 90 });
  });

  it.each([0.5, 1.8])("is followed over the ground without a jump, on a screen of shape %s", (aspect) => {
    const director = createDirector();
    const stage = setStage({ lat: 35.7, lon: 51.4 });
    const spotOf = (seconds: number) => {
      const [at, next] = [flight(seconds * 1000), flight(seconds * 1000 + 1000)].map(([x, y, z]) => new Vector3(x, z, -y).divideScalar(6371)) as [Vector3, Vector3];
      return spotAt(at, "member:1", next.clone().sub(at).normalize());
    };
    director.explore({ place: null, satellite: spotOf(0), isClose: true, isUp: false, reach: null, isBeltShown: false, rings: [], offset: { x: 0, y: 0 } }, true);
    director.restage(stage);
    for (const zoom of [1, 0.2, 40]) {
      director.zoom(zoom);
      let before: Vector3 | null = null;
      for (let time = 0; time < 200; time += 1 / 30) {
        const spot = spotOf(time);
        director.follow(spot);
        const { view } = director.advance(1 / 30, true, aspect).frame;
        expect(view.focus.distanceTo(stage.fromGlobe(spot.at))).toBeLessThan(1e-9);
        // The Earth is one radius around the middle, which is one below the home.
        expect(view.eye.clone().add(new Vector3(0, 1, 0)).length()).toBeGreaterThan(1.02);
        const from = stage.toGlobe(view.eye).sub(spot.at);
        if (before && time > 2) expect(from.angleTo(before)).toBeLessThan(0.02);
        before = from;
      }
    }
  });
});
