import { KINDS, LAYERS, type Kind, type Layer } from "./kinds";

/** What an article is about: one satellite, or a whole fleet. */
export const subjectOf = ({ noradId, name }: { noradId: number | null; name: string }) =>
  noradId === null ? `fleet:${name}` : `norad:${noradId}`;

/** A satellite outside the geostationary ring, or a fleet, as lists and drawings need it. */
export type SpacecraftSummary = {
  slug: string;
  name: string;
  /** From an admin or from the Persian Wikipedia. */
  nameFa: string | null;
  /** How many satellites a fleet has, or null for a single one. */
  members: number | null;
  operator: string;
  kinds: Kind[];
  layer: Layer | null;
  /** The id of its system or brand in `GROUPS`. */
  group: string | null;
  perigeeKm: number | null;
  apogeeKm: number | null;
  inclination: number | null;
  /** The inclinations that a fleet flies at, in whole degrees, with the number of satellites at each. */
  inclinations: [degrees: number, satellites: number][] | null;
};

/** One row of /api/spacecraft. The list is long, so names of fields and kinds are not repeated in it. */
export type PackedSpacecraft = [
  string, string, number | null, string, number[], number, number | null, number | null, number | null,
  SpacecraftSummary["inclinations"], string | null, string | null,
];

export const packSpacecraft = (s: SpacecraftSummary): PackedSpacecraft => [
  s.slug,
  s.name,
  s.members,
  s.operator,
  s.kinds.map((kind) => KINDS.indexOf(kind)),
  s.layer ? LAYERS.indexOf(s.layer) : -1,
  s.perigeeKm,
  s.apogeeKm,
  s.inclination,
  s.inclinations,
  s.nameFa,
  s.group,
];

export const unpackSpacecraft = (row: PackedSpacecraft): SpacecraftSummary => ({
  slug: row[0],
  name: row[1],
  members: row[2],
  operator: row[3],
  kinds: row[4].flatMap((index) => KINDS[index] ?? []),
  layer: LAYERS[row[5]] ?? null,
  perigeeKm: row[6],
  apogeeKm: row[7],
  inclination: row[8],
  inclinations: row[9],
  nameFa: row[10],
  group: row[11],
});
