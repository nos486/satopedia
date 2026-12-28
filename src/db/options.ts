export const BANDS = ["C", "Ku", "Ka"] as const;
export const POLARIZATIONS = ["H", "V", "L", "R"] as const;
export const SYSTEMS = ["DVB-S", "DVB-S2", "DVB-S2X"] as const;
export const SATELLITE_STATUSES = ["active", "backup", "retired", "unknown"] as const;
export const CONFIDENCES = ["official", "secondary", "conflict"] as const;
export const TRANSPONDER_STATUSES = ["draft", "published", "archived"] as const;
export const ORIGINS = ["tv_factory_list", "tv_scan", "admin", "import"] as const;
export const QUALITIES = ["SD", "HD", "UHD"] as const;
export const AUDIT_ACTIONS = ["create", "update", "bulk", "publish", "archive", "import", "revert", "delete", "clear", "sync"] as const;
export const SYNC_SOURCES = ["published", "gcat", "celestrak", "wikimedia", "station", "visual", "satnogs", "gps", "starlink", "gnss", "active"] as const;
export const REVIEW_KINDS = ["match", "inactive"] as const;
export const PURPOSES = [
  "communications",
  "weather",
  "navigation",
  "earth",
  "surveillance",
  "science",
  "technology",
  "crewed",
  "probe",
  "education",
] as const;
/** Parts of the world that a source can name in place of countries. */
export const REGIONS = [
  "middle-east",
  "north-africa",
  "west-africa",
  "east-africa",
  "southern-africa",
  "sub-saharan-africa",
  "europe",
  "central-europe",
  "eastern-europe",
  "nordics",
  "baltics",
  "central-asia",
  "south-asia",
  "southeast-asia",
  "east-asia",
  "oceania",
  "latin-america",
  "caribbean",
] as const;
export type Region = (typeof REGIONS)[number];
