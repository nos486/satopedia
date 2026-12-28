/**
 * The models of satellites and how one is chosen. Nothing here needs three.js, so the server and the admin
 * panel may use it. The shapes themselves are in ./craft and are only downloaded through ./load.
 */

/**
 * `own` is made after one real craft or series, `family` after the platform that many craft share, and
 * `general` only shows what a craft of that kind looks like.
 */
export type ModelKind = "own" | "family" | "general";

type Entry = { nameEn: string; nameFa: string; kind: ModelKind };

const ENTRIES = {
  iss: { nameEn: "International Space Station", nameFa: "ایستگاه فضایی بین‌المللی", kind: "own" },
  tiangong: { nameEn: "Tiangong space station", nameFa: "ایستگاه فضایی تیانگونگ", kind: "own" },
  hubble: { nameEn: "Hubble Space Telescope", nameFa: "تلسکوپ فضایی هابل", kind: "own" },
  webb: { nameEn: "James Webb Space Telescope", nameFa: "تلسکوپ فضایی جیمز وب", kind: "own" },
  sputnik: { nameEn: "Sputnik 1", nameFa: "اسپوتنیک ۱", kind: "own" },
  soyuz: { nameEn: "Soyuz", nameFa: "سایوز", kind: "own" },
  dragon: { nameEn: "Crew Dragon", nameFa: "کرو دراگون", kind: "own" },
  voyager: { nameEn: "Voyager", nameFa: "وویجر", kind: "own" },
  sdo: { nameEn: "Solar Dynamics Observatory", nameFa: "رصدخانه خورشیدی SDO", kind: "own" },
  mms: { nameEn: "MMS", nameFa: "MMS", kind: "own" },
  goesR: { nameEn: "GOES-R series", nameFa: "سری GOES-R", kind: "own" },
  himawari: { nameEn: "Himawari-8 and 9", nameFa: "هیماواری ۸ و ۹", kind: "own" },
  meteosat: { nameEn: "Meteosat second generation", nameFa: "متئوست نسل دوم", kind: "own" },
  meteosat3: { nameEn: "Meteosat third generation", nameFa: "متئوست نسل سوم", kind: "own" },
  fengyun2: { nameEn: "Fengyun-2", nameFa: "فنگ‌یون ۲", kind: "own" },
  fengyun4: { nameEn: "Fengyun-4", nameFa: "فنگ‌یون ۴", kind: "own" },
  elektro: { nameEn: "Elektro-L", nameFa: "الکترو-ال", kind: "own" },
  landsat: { nameEn: "Landsat 8 and 9", nameFa: "لندست ۸ و ۹", kind: "own" },
  sentinel1: { nameEn: "Sentinel-1", nameFa: "سنتینل ۱", kind: "own" },
  sentinel2: { nameEn: "Sentinel-2", nameFa: "سنتینل ۲", kind: "own" },
  terra: { nameEn: "Terra", nameFa: "ترا", kind: "own" },
  gps: { nameEn: "GPS III", nameFa: "GPS نسل سوم", kind: "own" },
  galileo: { nameEn: "Galileo", nameFa: "گالیله", kind: "own" },
  glonass: { nameEn: "GLONASS-M", nameFa: "گلوناس-ام", kind: "own" },
  beidou: { nameEn: "BeiDou-3", nameFa: "بیدو ۳", kind: "own" },
  starlink: { nameEn: "Starlink", nameFa: "استارلینک", kind: "own" },
  oneweb: { nameEn: "OneWeb", nameFa: "وان‌وب", kind: "own" },
  iridium: { nameEn: "Iridium NEXT", nameFa: "ایریدیوم نکست", kind: "own" },
  tdrs: { nameEn: "TDRS data relay", nameFa: "ماهواره رله TDRS", kind: "own" },
  sbirs: { nameEn: "SBIRS", nameFa: "SBIRS", kind: "own" },
  aehf: { nameEn: "AEHF", nameFa: "AEHF", kind: "own" },
  mev: { nameEn: "Mission Extension Vehicle", nameFa: "ماهواره تعمیرکار MEV", kind: "own" },
  boeing702: { nameEn: "Boeing 702", nameFa: "بوئینگ ۷۰۲", kind: "family" },
  boeing601: { nameEn: "Boeing 601", nameFa: "بوئینگ ۶۰۱", kind: "family" },
  ssl1300: { nameEn: "SSL 1300", nameFa: "اس‌اس‌ال ۱۳۰۰", kind: "family" },
  spacebus: { nameEn: "Spacebus", nameFa: "اسپیس‌باس", kind: "family" },
  eurostar: { nameEn: "Eurostar", nameFa: "یورواستار", kind: "family" },
  a2100: { nameEn: "Lockheed Martin A2100", nameFa: "لاکهید مارتین A2100", kind: "family" },
  geostar: { nameEn: "GEOStar", nameFa: "جئواستار", kind: "family" },
  dfh4: { nameEn: "DFH-4", nameFa: "دی‌اف‌اچ ۴", kind: "family" },
  express: { nameEn: "Express", nameFa: "اکسپرس", kind: "family" },
  isro: { nameEn: "INSAT and GSAT", nameFa: "اینست و جی‌ست هند", kind: "family" },
  ds2000: { nameEn: "Mitsubishi DS2000", nameFa: "میتسوبیشی DS2000", kind: "family" },
  bigMesh: { nameEn: "Large mesh antenna", nameFa: "ماهواره با آنتن توری بزرگ", kind: "family" },
  comsat: { nameEn: "Communications satellite", nameFa: "ماهواره مخابراتی", kind: "general" },
  observer: { nameEn: "Earth observation satellite", nameFa: "ماهواره رصد زمین", kind: "general" },
  explorer: { nameEn: "Research satellite", nameFa: "ماهواره پژوهشی", kind: "general" },
  cubesat: { nameEn: "CubeSat", nameFa: "ماهواره مکعبی", kind: "general" },
  rocketStage: { nameEn: "Rocket stage", nameFa: "بدنه موشک در مدار", kind: "general" },
} satisfies Record<string, Entry>;

export type ModelId = keyof typeof ENTRIES;
export type Model = Entry & { id: ModelId };

export const MODEL_IDS = Object.keys(ENTRIES) as ModelId[];
export const MODELS: readonly Model[] = MODEL_IDS.map((id) => ({ id, ...ENTRIES[id] }));

export const isModelId = (id: string): id is ModelId => Object.hasOwn(ENTRIES, id);

/** What is known of a satellite when its model is chosen. */
export type Modelled = {
  nameEn: string;
  /** The admin's choice, which wins over everything else. */
  model?: string | null;
  noradId?: number | null;
  manufacturer?: string | null;
  purpose?: string | null;
};

const BY_NUMBER: Record<number, ModelId> = { 25544: "iss", 48274: "tiangong", 20580: "hubble", 50463: "webb", 25994: "terra", 36395: "sdo" };

/** The first name that fits wins. `family` marks craft that only resemble the model. */
const BY_NAME: [RegExp, ModelId, "family"?][] = [
  [/^international space station|^iss\b/, "iss"],
  [/^tiangong space station|^tianhe|^css\b/, "tiangong"],
  [/^hubble|^hst\b/, "hubble"],
  [/webb space telescope|^jwst/, "webb"],
  [/^sputnik[- ]?1$|^1-y ?isz/, "sputnik"],
  [/^soyuz/, "soyuz"],
  [/^progress|^shenzhou/, "soyuz", "family"],
  [/^(crew )?dragon/, "dragon"],
  [/^voyager/, "voyager"],
  [/^solar dynamics obs/, "sdo"],
  [/^mms\b/, "mms"],
  [/^goes[- ]?(1[6-9]|[r-u])$/, "goesR"],
  [/^himawari[- ]?[89]$/, "himawari"],
  [/^meteosat[- ]?([89]|1[01])$/, "meteosat"],
  [/^meteosat[- ]?1[2-9]$/, "meteosat3"],
  [/^feng ?yun[- ]?2/, "fengyun2"],
  [/^feng ?yun[- ]?4/, "fengyun4"],
  [/^elektro/, "elektro"],
  [/^landsat[- ]?[89]$/, "landsat"],
  [/^sentinel[- ]?1/, "sentinel1"],
  [/^sentinel[- ]?2/, "sentinel2"],
  [/^terra$/, "terra"],
  [/^gps[- ]?iii|^gps-3/, "gps"],
  [/^gps|^navstar/, "gps", "family"],
  [/^galileo/, "galileo"],
  [/^glonass|^uragan/, "glonass", "family"],
  [/^bei ?dou/, "beidou", "family"],
  [/^starlink/, "starlink"],
  [/^oneweb/, "oneweb"],
  [/^iridium next/, "iridium"],
  [/^iridium/, "iridium", "family"],
  [/^tdrs[- ]?[1-7]$/, "tdrs"],
  [/^tdrs/, "tdrs", "family"],
  [/^sbirs/, "sbirs"],
  [/^aehf/, "aehf"],
  [/^milstar/, "aehf", "family"],
  [/^mev\b/, "mev"],
  [/^michibiki/, "ds2000", "family"],
  [/^irnss|^nvs-|^insat|^gsat-(?!6$)/, "isro", "family"],
  [/^(skyterra|thuraya|terrestar|ico g1|mbsat|muos|inmarsat 4|alphasat|sirius fm-|sirius xm-|sxm-|echostar 21|gsat-6$|tiantong|morelos 3)/, "bigMesh", "family"],
  [/^(wgs|viasat-[23]|directv 1[0-2]$|galaxy 3c|anik f2|inmarsat 5|amos 17|jcsat 18|intelsat (21|22|33e|35e|37e)$|ses-(9|15|20|21)$|horizons-3e|eutelsat 11[57] west b)/, "boeing702", "family"],
  // The sources name no maker for these; their platforms are well known.
  [/^(hot ?bird 13[fg]|t[üu]rksat 5[ab]|badr-8|eutelsat (3b|172b|36d)$|ses-1[24]$)/, "eurostar", "family"],
  [/^(eutelsat (7b|16a|konnect vhts)$|nss-10|astra 1p)/, "spacebus", "family"],
  [/^(arabsat-6a|hellas sat 4|astra 4a|nss-11)/, "a2100", "family"],
  [/^(azerspace-2|intelsat (25|38|901)$|galaxy 28|eutelsat 7c)/, "ssl1300", "family"],
  [/^t[üu]rksat 4[ab]/, "ds2000", "family"],
  [/^(ses-8$|eutelsat 5 west b)/, "geostar", "family"],
  [/^express-/, "express", "family"],
  [/\br\/b\b|rocket|\bstage\b|centaur/, "rocketStage"],
  [/cubesat/, "cubesat"],
];

/** Makers of communications satellites, as GCAT writes them, and the platform most of theirs use. */
const BY_MAKER: [RegExp, ModelId][] = [
  [/loral|maxar|lanteris|\bssl\b/, "ssl1300"],
  [/boeing|hughes/, "boeing601"],
  [/thales|alcatel/, "spacebus"],
  [/airbus|astrium|eads|^ads\b|matra/, "eurostar"],
  [/^lmcss|^lm\/newtown|lockheed/, "a2100"],
  [/^osc\b|orbital|^oatk|^ngis/, "geostar"],
  [/^cast\b/, "dfh4"],
  [/reshetnev|resehetnev/, "express"],
  [/^isro/, "isro"],
  [/melco|mitsubishi/, "ds2000"],
];

const BY_PURPOSE: Record<string, ModelId> = {
  communications: "comsat",
  weather: "observer",
  navigation: "gps",
  earth: "observer",
  surveillance: "observer",
  science: "explorer",
  probe: "explorer",
  technology: "explorer",
  education: "cubesat",
  crewed: "soyuz",
};

/** The model to show for a satellite, and how close it is to the real one. */
export function modelFor({ nameEn, model, noradId, manufacturer, purpose }: Modelled): { id: ModelId; fit: ModelKind } {
  if (model && isModelId(model)) return { id: model, fit: ENTRIES[model].kind };
  const numbered = noradId ? BY_NUMBER[noradId] : undefined;
  if (numbered) return { id: numbered, fit: "own" };

  const name = nameEn.trim().toLowerCase();
  const named = BY_NAME.find(([pattern]) => pattern.test(name));
  if (named) return { id: named[1], fit: named[2] ?? ENTRIES[named[1]].kind };

  if (!purpose || purpose === "communications") {
    const maker = manufacturer?.toLowerCase() ?? "";
    const made = BY_MAKER.find(([pattern]) => pattern.test(maker));
    if (made) return { id: made[1], fit: "family" };
  }
  return { id: BY_PURPOSE[purpose ?? "communications"] ?? "comsat", fit: "general" };
}
