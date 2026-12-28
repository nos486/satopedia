/*
 * Satellites that people look for together: the systems that tell a phone where it is, and the brands. GCAT and
 * SatNOGS name a satellite after its system or brand, so the name decides, and one with no known name has no group.
 * The browser loads this file, so it stays small and imports nothing that runs.
 */
import type { Kind, Layer } from "./kinds";

/** The best known come first: they are offered before a kind is chosen. Names are compared in lower case. */
const RULES: [id: string, en: string, fa: string, name: RegExp][] = [
  ["starlink", "Starlink", "استارلینک", /^starlink/],
  ["gps", "GPS", "GPS (آمریکا)", /^(gps|navstar)\b/],
  ["galileo", "Galileo", "گالیله (اروپا)", /^(galileo|gsat0)/],
  ["glonass", "GLONASS", "گلوناس (روسیه)", /^glonass/],
  ["beidou", "BeiDou", "بیدو (چین)", /^beidou/],
  ["thuraya", "Thuraya", "ثریا", /^thuraya/],
  ["oneweb", "OneWeb", "وان‌وب", /^oneweb/],
  ["kuiper", "Amazon Leo (Kuiper)", "آمازون لئو (کایپر)", /^(kuiper|amazon leo)/],
  ["iridium", "Iridium", "ایریدیوم", /^iridium/],
  ["inmarsat", "Inmarsat", "اینمارست", /^inmarsat/],
  ["turksat", "Türksat", "ترکست", /^turksat[ -]\d\w?$/],
  ["arabsat", "Arabsat and Badr", "عرب‌ست و بدر", /^(arabsat|badr)/],
  ["hotbird", "Hotbird", "هات‌برد", /^(eutelsat )?hot ?bird/],
  ["eutelsat", "Eutelsat", "یوتل‌ست", /^eutelsat/],
  ["astra", "Astra", "آسترا", /^astra /],
  ["ses", "SES, NSS and AMC", "SES، NSS و AMC", /^(ses|nss|amc)-? ?\d/],
  ["intelsat", "Intelsat", "اینتل‌ست", /^intelsat/],
  ["nilesat", "Nilesat", "نایل‌ست", /^nilesat/],
  ["globalstar", "Globalstar", "گلوبال‌استار", /^globalstar/],
  ["o3b", "O3b", "O3b", /^o3b/],
  ["navic", "NavIC", "ناویک (هند)", /^(irnss|nvs-)/],
  ["qzss", "QZSS (Michibiki)", "میچیبیکی (ژاپن)", /^(michibiki|qzs)/],
  ["qianfan", "Qianfan", "چیان‌فان", /^qianfan/],
  ["guowang", "Guowang", "گووانگ", /^guowang/],
  ["flock", "Flock (Planet)", "فلاک (پلنت)", /^flock/],
  ["sentinel", "Sentinel (Copernicus)", "سنتینل (کوپرنیک)", /^sentinel/],
  ["iceye", "ICEYE", "آیس‌آی", /^iceye/],
  ["goes", "GOES", "گوز (آمریکا)", /^goes/],
  ["meteosat", "Meteosat", "متئوست (اروپا)", /^(meteosat|msg-|mtg-)/],
  ["fengyun", "Fengyun", "فنگ‌یون (چین)", /^feng ?yun/],
  ["yahsat", "Al Yah", "الیاه", /^al yah/],
  ["eshail", "Es'hail", "سهیل", /^es'?hail/],
  ["azerspace", "Azerspace", "آذراسپیس", /^azerspace/],
  ["centispace", "CentiSpace", "سنتی‌اسپیس (چین)", /^weili kongjian/],
  ["geely", "GeeSpace (Geely)", "جی‌اسپیس (چین)", /^geely/],
  ["pulsar", "Xona Pulsar", "پالسار زونا (آمریکا)", /^pulsar/],
  ["galaxy", "Galaxy", "گلکسی", /^galaxy/],
  ["hispasat", "Hispasat and Amazonas", "هیسپاست و آمازوناس", /^(hispasat|amazonas)/],
  ["hellassat", "Hellas Sat", "هلاس‌ست", /^hellas ?sat/],
  ["amos", "Amos", "آموس", /^amos /],
  ["thor", "Thor", "ثور", /^thor /],
  ["express", "Express", "اکسپرس", /^(express|ekspress)/],
  ["yamal", "Yamal", "یامال", /^yamal/],
  ["gonets", "Gonets", "گونتس", /^gonets/],
  ["rassvet", "Rassvet", "راسوت", /^rassvet/],
  ["viasat", "ViaSat", "وایاست", /^viasat/],
  ["echostar", "EchoStar and Jupiter", "اکواستار و جوپیتر", /^(echostar|jupiter 3$)/],
  ["directv", "DirecTV", "دایرک‌تی‌وی", /^directv/],
  ["siriusxm", "SiriusXM", "سیریوس ایکس‌ام", /^(sxm|sirius (fm|xm))/],
  ["telesat", "Telstar, Anik and Nimiq", "تل‌استار، انیک و نیمیک", /^(telstar|anik|nimiq)/],
  ["starone", "Star One", "استار وان", /^star one/],
  ["gsat", "GSAT", "جی‌ست (هند)", /^gsat-/],
  ["asiasat", "AsiaSat", "آسیاست", /^asiasat/],
  ["apstar", "Apstar", "اپ‌استار", /^apstar/],
  ["chinasat", "ChinaSat (Zhongxing)", "چایناست", /^(zhongxing|chinasat)/],
  ["jcsat", "JCSAT", "جی‌سی‌ست", /^jcsat/],
  ["koreasat", "Koreasat", "کره‌ست", /^(koreasat|mugunghwa)/],
  ["measat", "Measat", "می‌ست", /^measat/],
  ["thaicom", "Thaicom", "تایکام", /^thaicom/],
  ["optus", "Optus", "آپتوس", /^optus/],
  ["abs", "ABS", "ABS", /^abs-/],
  ["spacemobile", "AST SpaceMobile", "اسپیس‌موبایل", /^(spacemobile|bluewalker|bluebird)/],
  ["lynk", "Lynk", "لینک", /^lynk/],
  ["orbcomm", "Orbcomm", "اوربکام", /^orbcomm/],
  ["kineis", "Kinéis", "کینیس", /^kineis/],
  ["tianqi", "Tianqi", "تیان‌چی", /^tianqi/],
  ["lemur", "Lemur (Spire)", "لمور (اسپایر)", /^lemur/],
  ["jilin", "Jilin-1", "جی‌لین 1", /^jilin/],
  ["skysat", "SkySat", "اسکای‌ست", /^skysat/],
  ["capella", "Capella", "کاپلا", /^capella/],
  ["blacksky", "BlackSky Global", "بلک‌اسکای", /^global-\d/],
  ["strix", "StriX", "استریکس", /^strix/],
  ["hawkeye", "HawkEye 360", "هاوک‌آی 360", /^hawk \d/],
  ["yunyao", "Yunyao", "یون‌یائو", /^yunyao/],
];

export type Group = { id: string; en: string; fa: string };
export const GROUPS: readonly Group[] = RULES.map(([id, en, fa]) => ({ id, en, fa }));

/** The id of the group that a satellite or fleet belongs to, or null. */
export function groupOf({ name, kinds, layer }: { name: string; kinds: readonly Kind[]; layer: Layer | null }): string | null {
  const key = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // Russia gives its satellites only a Kosmos number. Those for navigation this high up are GLONASS; the ones near
  // the ground belong to an older system for ships.
  if (layer === "medium" && kinds.includes("navigation") && /^[kc]osmos/.test(key)) return "glonass";
  return RULES.find(([, , , pattern]) => pattern.test(key))?.[0] ?? null;
}
