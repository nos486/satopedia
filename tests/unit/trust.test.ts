import { expect, test } from "vitest";
import { IN_RING } from "@/data/ring";
import { NAMES, OPERATORS, SERVICE, serviceOf } from "@/data/corrections";
import { orbitTrust, ringTrust } from "@/lib/trust";

const now = Date.parse("2026-12-28");
const row = { status: "unknown", confidence: "secondary", noradId: 1, verifiedAt: "2026-12-27" } as const;

test("the site says how sure it is of a satellite of the ring", () => {
  expect(ringTrust(row, now)).toEqual({ service: "guess", position: "measured" });
  expect(ringTrust({ ...row, confidence: "official", verifiedAt: null }, now)).toEqual({ service: "operator", position: "published" });
  expect(ringTrust({ ...row, confidence: "official", noradId: null }, now).service).toBe("unlisted");
  expect(ringTrust({ ...row, status: "retired" }, now).service).toBe("known");
  expect(ringTrust({ ...row, verifiedAt: "2021-01-13" }, now).position).toBe("old");
});

test("the orbit of the first weeks is not passed off as today's", () => {
  expect(orbitTrust({ perigeeKm: 339, orbitFrom: null })).toBe("launch");
  expect(orbitTrust({ perigeeKm: 550, orbitFrom: "measured" })).toBe("measured");
  expect(orbitTrust({ perigeeKm: null, orbitFrom: null })).toBeNull();
});

test("every correction names its source, and positions are possible", () => {
  for (const { en, fa, source } of Object.values(SERVICE)) expect([en, fa, source].every(Boolean)).toBe(true);
  for (const { position, source } of Object.values(IN_RING)) {
    expect(source).toBeTruthy();
    expect(Math.abs(position ?? 0)).toBeLessThanOrEqual(180);
  }
  // One step is enough: no name leads on to another.
  for (const name of Object.values(OPERATORS)) expect(OPERATORS[name]).toBeUndefined();
  expect(new Set(Object.values(NAMES).map(({ name }) => name)).size).toBe(Object.keys(NAMES).length);
  expect(serviceOf({ noradId: 32404, slug: "x" })?.status).toBe("retired");
  expect(serviceOf({ noradId: null, slug: "badr-6" })?.status).toBe("retired");
  expect(serviceOf({ noradId: 1, slug: "x" })).toBeNull();
});
