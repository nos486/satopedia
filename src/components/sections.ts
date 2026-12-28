export const sections = [
  { key: "satellites", href: "/satellites" },
  { key: "align", href: "/align" },
  { key: "polarization", href: "/lab/polarization" },
  { key: "learn", href: "/learn" },
] as const;

export type SectionKey = (typeof sections)[number]["key"];
