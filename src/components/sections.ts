/** The pages to read, beside the scene. */
export const sections = [
  { key: "polarization", href: "/lab/polarization" },
  { key: "learn", href: "/learn" },
] as const;

export type SectionKey = (typeof sections)[number]["key"];
