/*
 * Where GCAT's list of active satellites is out of date, and who says so. Raise CATALOGUE_VERSION after a change to
 * NAMES, OPERATORS, STATION_PARTS or the status of a satellite of the ring, so that sites read the catalogue again.
 */

/**
 * GCAT keeps the name of the launch. This is the name of today, by NORAD number. `also` lists other names under which
 * the same satellite may already be saved. What stands in brackets does not count when names are compared.
 */
export const NAMES: Record<number, { name: string; also?: string[] }> = {
  // Wikipedia: Eutelsat
  39163: { name: "Eutelsat 7B" }, // Eutelsat 3D
  37836: { name: "Eutelsat 16A" }, // Eutelsat W3C
  36101: { name: "Eutelsat 36B" }, // Eutelsat W7
  // Wikipedia: Hot Bird
  29270: { name: "Hotbird 13B" }, // Hot Bird 8
  33459: { name: "Hotbird 13C" }, // Hot Bird 9
  // Wikipedia: List of Intelsat satellites
  37392: { name: "Intelsat 28" }, // Intelsat New Dawn
  28702: { name: "Galaxy 28" }, // Intelsat Americas 8
  43632: { name: "Azerspace-2 (Intelsat 38)", also: ["Intelsat 38"] },
  55508: { name: "Amazonas Nexus (Intelsat 46e)", also: ["Intelsat 46e"] },
  // Wikipedia: SES S.A., with the launch dates
  28526: { name: "NSS-10" }, // AMC-12
  26554: { name: "NSS-11" }, // GE-1A
  32299: { name: "Astra 4A" }, // Sirius 4
  39617: { name: "Astra 3C" }, // Astra 5B; Wikipedia: Astra 5B
  39215: { name: "Inmarsat 4A F4 (Alphasat)" }, // Wikipedia: Alphasat
  34941: { name: "SES-7" }, // Protostar 2; SatNews, 5 May 2010
  26580: { name: "AMC-6" }, // GE-6; Wikipedia: List of satellites in geosynchronous orbit
  37265: { name: "Koreasat 6" }, // Olleh 1; sky-brokers.com
  42984: { name: "Koreasat 5A" }, // Mugunghwa is Korean for Koreasat; Wikipedia: Koreasat
  61910: { name: "Koreasat 6A" },
};

/** One name for companies that GCAT lists under several, by GCAT's name. */
export const OPERATORS: Record<string, string> = {
  "Intelsat Ltd (US)": "Intelsat (SES)",
  Panamsat: "Intelsat (SES)",
  "New Dawn": "Intelsat (SES)",
  "SES Americom": "SES",
  "SES Sat. Leasing": "SES",
  "SES Sirius": "SES",
  "GE Americom": "SES",
  ProtostarLtd: "SES", // SES bought Protostar 2; Wikipedia: ProtoStar
  O3B: "SES",
  "O3B SES": "SES",
  EutelsatSA: "Eutelsat",
  INMARSAT: "Inmarsat (Viasat)",
  "INMARSAT-Ltd": "Inmarsat (Viasat)",
  ViaSat: "Viasat",
  Thuraya: "Space42",
  Yahsat: "Space42",
  "Telesat (Loral)": "Telesat",
  "Telesat/Skynet": "Telesat",
  Turksat: "Türksat",
  HellasSat: "Hellas Sat",
  Azerkosmos: "Azercosmos",
  "ABS (HK)": "ABS",
  "ABS Global PNG": "ABS",
  JSAT: "Sky Perfect JSAT",
  "Sky Perfect SCC": "Sky Perfect JSAT",
  KT: "KT Sat",
  Echostar: "EchoStar",
  "Echostar/HNS": "EchoStar",
  "Echostar Mobile": "EchoStar",
  "Echostar AU": "EchoStar",
  "ICEYE US": "ICEYE",
  "Spire/Glasgow": "Spire",
  "Spire/Lux": "Spire",
  ImageSatIntl: "ImageSat",
  // Centres of NASA, and the commands whose satellites the Space Force took over
  GSFC: "NASA",
  JPL: "NASA",
  "NASA JSC": "NASA",
  "NASA MSFC": "NASA",
  "USAF SMC": "US Space Force",
  "USAF MCSW": "US Space Force",
  "USAF AFSPC": "US Space Force",
  "USSF SMC": "US Space Force",
  "USSF SSC": "US Space Force",
  USSF: "US Space Force",
};

/** Modules of a space station that is listed as a whole. */
export const STATION_PARTS: ReadonlySet<number> = new Set([
  25575, 26400, 26700, 36086, 49044, // Unity, Zvezda, Destiny, Poisk and Nauka: International Space Station
  53239, 54216, // Wentian and Mengtian: Tiangong
]);

export type Service = { status: "active" | "backup" | "retired"; en: string; fa: string; source: string };

const clockFailed: Service = {
  status: "retired",
  en: "No longer used for positioning, because its atomic clocks failed.",
  fa: "دیگر برای مکان‌یابی به کار نمی‌رود، چون ساعت‌های اتمی‌اش از کار افتاده‌اند.",
  source: "Deccan Herald, March 2026",
};
const notUsable: Service = {
  status: "retired",
  en: "Its operator lists it as not usable for positioning.",
  fa: "اپراتورش آن را برای مکان‌یابی «غیرقابل استفاده» اعلام کرده است.",
  source: "European GNSS Service Centre, December 2026",
};
const spare: Service = {
  status: "backup",
  en: "A spare in orbit; newer satellites do its work.",
  fa: "در مدار به‌عنوان یدک مانده است و ماهواره‌های جدیدتر کارش را انجام می‌دهند.",
  source: "Wikipedia: Geostationary Operational Environmental Satellite",
};

/** Whether satellites still work where a source says so, by NORAD number, or by slug for those saved without one. */
export const SERVICE: Record<string, Service> = {
  32404: {
    // Thuraya 3
    status: "retired",
    en: "Out of service since a payload failure on 15 April 2024.",
    fa: "از ۱۵ آوریل ۲۰۲۴ به‌خاطر خرابی محموله از کار افتاده است.",
    source: "Wikipedia: Thuraya",
  },
  "eutelsat-139-west-a": {
    status: "retired",
    en: "Retired and moved to a graveyard orbit in April 2026.",
    fa: "در آوریل ۲۰۲۶ بازنشسته و به مدار گورستان منتقل شد.",
    source: "Via Satellite, April 2026",
  },
  "badr-6": {
    status: "retired",
    en: "Arabsat announced its retirement in November 2024.",
    fa: "عرب‌ست در نوامبر ۲۰۲۴ بازنشستگی آن را اعلام کرد.",
    source: "Arabsat, 8 December 2024",
  },
  "intelsat-901": {
    status: "retired",
    en: "Ended its mission on 9 April 2025 and was left in a graveyard orbit.",
    fa: "مأموریتش ۹ آوریل ۲۰۲۵ تمام شد و در مدار گورستان رها شد.",
    source: "Wikipedia: Intelsat 901",
  },
  "express-at1": {
    status: "retired",
    en: "Failed on 4 March 2026.",
    fa: "۴ مارس ۲۰۲۶ از کار افتاد.",
    source: "Aviation Week, March 2026",
  },
  "express-am3": {
    status: "retired",
    en: "Moved to a graveyard orbit in 2022.",
    fa: "در سال ۲۰۲۲ به مدار گورستان منتقل شد.",
    source: "Advanced Television, April 2022",
  },
  // NavIC: IRNSS-R1A, R1C, R1E, R1F and R1G
  39199: clockFailed,
  40269: clockFailed,
  41241: clockFailed,
  41384: clockFailed,
  41469: clockFailed,
  // Galileo: GSAT0201, 0202, 0204 and 0210, which GCAT counts as GalileoSat-5, 6, 8 and 13
  40128: notUsable,
  40129: notUsable,
  40545: notUsable,
  41550: notUsable,
  40889: {
    // GSAT0205
    status: "retired",
    en: "Retired on 15 December 2025.",
    fa: "۱۵ دسامبر ۲۰۲۵ بازنشسته شد.",
    source: "Wikipedia: List of Galileo satellites",
  },
  41866: spare, // GOES 16
  43226: spare, // GOES 17
  51850: {
    // GOES 18
    status: "active",
    en: "In operation as GOES-West.",
    fa: "با نام GOES-West در حال کار است.",
    source: "Wikipedia: Geostationary Operational Environmental Satellite",
  },
  60133: {
    // GOES 19
    status: "active",
    en: "In operation as GOES-East.",
    fa: "با نام GOES-East در حال کار است.",
    source: "Wikipedia: Geostationary Operational Environmental Satellite",
  },
  1002: {
    // LES 1
    status: "retired",
    en: "Never reached its planned orbit and fell silent in 1967. Radio amateurs have heard it transmit again since 2012.",
    fa: "هیچ‌وقت به مدار برنامه‌ریزی‌شده‌اش نرسید و سال ۱۹۶۷ خاموش شد. رادیوآماتورها از ۲۰۱۲ دوباره سیگنالش را شنیده‌اند.",
    source: "Wikipedia: LES-1",
  },
  965: {
    // NNS 30020, better known as Transit 5B-5
    status: "retired",
    en: "Out of use and beyond control, but it still transmits when the Sun shines on it.",
    fa: "دیگر استفاده و کنترل نمی‌شود، ولی وقتی آفتاب به آن می‌تابد هنوز سیگنال می‌فرستد.",
    source: "Wikipedia: Zombie satellite",
  },
};

export const serviceOf = (s: { noradId: number | null; slug: string }): Service | null =>
  (s.noradId === null ? SERVICE[s.slug] : (SERVICE[s.noradId] ?? SERVICE[s.slug])) ?? null;
