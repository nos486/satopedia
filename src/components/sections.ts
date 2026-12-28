/** The parts of the site. A large one is only downloaded when it is opened, not as soon as a link to it is seen. */
export const sections = [
  { key: "sky", href: "/sky", isLarge: true },
  { key: "satellites", href: "/satellites", isLarge: false },
  { key: "models", href: "/models", isLarge: false },
  { key: "polarization", href: "/lab/polarization", isLarge: false },
  { key: "learn", href: "/learn", isLarge: false },
] as const;

export type SectionKey = (typeof sections)[number]["key"];
