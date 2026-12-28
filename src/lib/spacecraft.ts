/** What an article is about: one satellite, or a whole fleet. */
export const subjectOf = ({ noradId, name }: { noradId: number | null; name: string }) =>
  noradId === null ? `fleet:${name}` : `norad:${noradId}`;

/** GCAT's orbit classes in groups that a visitor can choose from. */
export const ORBIT_GROUPS = {
  low: ["LLEO", "LEO"],
  medium: ["MEO"],
  geostationary: ["GEO"],
  high: ["HEO", "GTO", "VHEO"],
  beyond: ["DSO", "CLO", "EEO", "HCO", "PCO", "SSE"],
} as const;
export type OrbitGroup = keyof typeof ORBIT_GROUPS;
export const orbitGroups = Object.keys(ORBIT_GROUPS) as OrbitGroup[];

export const orbitGroupOf = (orbit: string): OrbitGroup | null =>
  orbitGroups.find((group) => (ORBIT_GROUPS[group] as readonly string[]).includes(orbit.split("/")[0]!)) ?? null;
