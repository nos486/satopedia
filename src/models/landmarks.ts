import { distanceKm } from "@/lib/cities";

/**
 * The buildings that stand for a city. Nothing here needs three.js; the shapes are in ./places and are only
 * downloaded through ./load.
 */

type Entry = {
  nameEn: string;
  nameFa: string;
  /** Metres from the ground to the top of the model. */
  height: number;
  country: string;
  /** Where the city is, as in the site's city list. */
  lat: number;
  lon: number;
  cityEn: string;
  cityFa: string;
};

const ENTRIES = {
  milad: { nameEn: "Milad Tower", nameFa: "برج میلاد", height: 435, country: "IR", lat: 35.694, lon: 51.422, cityEn: "Tehran", cityFa: "تهران" },
  azadi: { nameEn: "Azadi Tower", nameFa: "برج آزادی", height: 45, country: "IR", lat: 35.699, lon: 51.338, cityEn: "Tehran", cityFa: "تهران" },
  naqshJahan: { nameEn: "Shah Mosque", nameFa: "مسجد امام اصفهان", height: 53, country: "IR", lat: 32.652, lon: 51.675, cityEn: "Isfahan", cityFa: "اصفهان" },
  hafez: { nameEn: "Tomb of Hafez", nameFa: "آرامگاه حافظ", height: 10, country: "IR", lat: 29.61, lon: 52.531, cityEn: "Shiraz", cityFa: "شیراز" },
  razavi: { nameEn: "Imam Reza Shrine", nameFa: "حرم امام رضا", height: 41, country: "IR", lat: 36.297, lon: 59.606, cityEn: "Mashhad", cityFa: "مشهد" },
  elGoli: { nameEn: "El Goli", nameFa: "ائل‌گلی", height: 13, country: "IR", lat: 38.08, lon: 46.292, cityEn: "Tabriz", cityFa: "تبریز" },
  amirChakhmaq: { nameEn: "Amir Chakhmaq", nameFa: "تکیه امیرچخماق", height: 34, country: "IR", lat: 31.897, lon: 54.367, cityEn: "Yazd", cityFa: "یزد" },
  whiteBridge: { nameEn: "White Bridge", nameFa: "پل سفید", height: 26, country: "IR", lat: 31.319, lon: 48.684, cityEn: "Ahvaz", cityFa: "اهواز" },
  avicenna: { nameEn: "Avicenna Mausoleum", nameFa: "آرامگاه بوعلی‌سینا", height: 29, country: "IR", lat: 34.8, lon: 48.515, cityEn: "Hamadan", cityFa: "همدان" },
  eiffel: { nameEn: "Eiffel Tower", nameFa: "برج ایفل", height: 330, country: "FR", lat: 48.853, lon: 2.349, cityEn: "Paris", cityFa: "پاریس" },
  bigBen: { nameEn: "Big Ben", nameFa: "بیگ‌بن", height: 96, country: "GB", lat: 51.509, lon: -0.126, cityEn: "London", cityFa: "لندن" },
  burjKhalifa: { nameEn: "Burj Khalifa", nameFa: "برج خلیفه", height: 828, country: "AE", lat: 25.077, lon: 55.309, cityEn: "Dubai", cityFa: "دبی" },
  hagiaSophia: { nameEn: "Hagia Sophia", nameFa: "ایاصوفیه", height: 60, country: "TR", lat: 41.014, lon: 28.95, cityEn: "Istanbul", cityFa: "استانبول" },
  empireState: { nameEn: "Empire State Building", nameFa: "امپایر استیت", height: 443, country: "US", lat: 40.714, lon: -74.006, cityEn: "New York", cityFa: "نیویورک" },
  pyramids: { nameEn: "Pyramids of Giza", nameFa: "اهرام جیزه", height: 139, country: "EG", lat: 30.063, lon: 31.25, cityEn: "Cairo", cityFa: "قاهره" },
  fernsehturm: { nameEn: "Berlin TV Tower", nameFa: "برج تلویزیون برلین", height: 368, country: "DE", lat: 52.524, lon: 13.411, cityEn: "Berlin", cityFa: "برلین" },
  ostankino: { nameEn: "Ostankino Tower", nameFa: "برج اوستانکینو", height: 540, country: "RU", lat: 55.752, lon: 37.616, cityEn: "Moscow", cityFa: "مسکو" },
  cnTower: { nameEn: "CN Tower", nameFa: "برج سی‌ان", height: 553, country: "CA", lat: 43.706, lon: -79.399, cityEn: "Toronto", cityFa: "تورنتو" },
  tokyoTower: { nameEn: "Tokyo Tower", nameFa: "برج توکیو", height: 333, country: "JP", lat: 35.69, lon: 139.692, cityEn: "Tokyo", cityFa: "توکیو" },
  orientalPearl: { nameEn: "Oriental Pearl Tower", nameFa: "برج مروارید شرق", height: 468, country: "CN", lat: 31.222, lon: 121.458, cityEn: "Shanghai", cityFa: "شانگهای" },
  templeOfHeaven: { nameEn: "Temple of Heaven", nameFa: "معبد آسمان", height: 38, country: "CN", lat: 39.907, lon: 116.397, cityEn: "Beijing", cityFa: "پکن" },
  tajMahal: { nameEn: "Taj Mahal", nameFa: "تاج‌محل", height: 73, country: "IN", lat: 27.183, lon: 78.017, cityEn: "Agra", cityFa: "آگرا" },
  indiaGate: { nameEn: "India Gate", nameFa: "دروازه هند", height: 42, country: "IN", lat: 28.652, lon: 77.231, cityEn: "Delhi", cityFa: "دهلی" },
  operaHouse: { nameEn: "Sydney Opera House", nameFa: "خانه اپرای سیدنی", height: 65, country: "AU", lat: -33.868, lon: 151.207, cityEn: "Sydney", cityFa: "سیدنی" },
  colosseum: { nameEn: "Colosseum", nameFa: "کولوسئوم", height: 48, country: "IT", lat: 41.892, lon: 12.511, cityEn: "Rome", cityFa: "رم" },
  parthenon: { nameEn: "Parthenon", nameFa: "پارتنون", height: 20, country: "GR", lat: 37.984, lon: 23.728, cityEn: "Athens", cityFa: "آتن" },
  petronas: { nameEn: "Petronas Towers", nameFa: "برج‌های پتروناس", height: 452, country: "MY", lat: 3.141, lon: 101.687, cityEn: "Kuala Lumpur", cityFa: "کوالالامپور" },
  kuwaitTowers: { nameEn: "Kuwait Towers", nameFa: "برج‌های کویت", height: 187, country: "KW", lat: 29.37, lon: 47.978, cityEn: "Kuwait City", cityFa: "کویت" },
  kingdomCentre: { nameEn: "Kingdom Centre", nameFa: "برج المملکه", height: 302, country: "SA", lat: 24.688, lon: 46.722, cityEn: "Riyadh", cityFa: "ریاض" },
  flameTowers: { nameEn: "Flame Towers", nameFa: "برج‌های شعله", height: 182, country: "AZ", lat: 40.378, lon: 49.892, cityEn: "Baku", cityFa: "باکو" },
  shaheed: { nameEn: "Al-Shaheed Monument", nameFa: "بنای یادبود شهید", height: 40, country: "IQ", lat: 33.341, lon: 44.401, cityEn: "Baghdad", cityFa: "بغداد" },
  taipei101: { nameEn: "Taipei 101", nameFa: "تایپه 101", height: 508, country: "TW", lat: 25.053, lon: 121.526, cityEn: "Taipei", cityFa: "تایپه" },
  marinaBay: { nameEn: "Marina Bay Sands", nameFa: "مارینا بی سندز", height: 207, country: "SG", lat: 1.29, lon: 103.85, cityEn: "Singapore", cityFa: "سنگاپور" },
  spaceNeedle: { nameEn: "Space Needle", nameFa: "اسپیس نیدل", height: 184, country: "US", lat: 47.606, lon: -122.332, cityEn: "Seattle", cityFa: "سیاتل" },
  goldenGate: { nameEn: "Golden Gate Bridge", nameFa: "پل گلدن گیت", height: 227, country: "US", lat: 37.775, lon: -122.419, cityEn: "San Francisco", cityFa: "سان فرانسیسکو" },
  redeemer: { nameEn: "Christ the Redeemer", nameFa: "مجسمه مسیح", height: 38, country: "BR", lat: -22.906, lon: -43.182, cityEn: "Rio de Janeiro", cityFa: "ریودوژانیرو" },
} satisfies Record<string, Entry>;

export type LandmarkId = keyof typeof ENTRIES;
export type Landmark = Entry & { id: LandmarkId };

export const LANDMARKS: readonly Landmark[] = (Object.keys(ENTRIES) as LandmarkId[]).map((id) => ({ id, ...ENTRIES[id] }));

/** Suburbs belong to their city, but the next city does not. */
const WITHIN_KM = 30;

/** The building of the nearest city that has one here, or null. */
export function landmarkFor(place: { lat: number; lon: number }): Landmark | null {
  let best: Landmark | null = null;
  let nearest = WITHIN_KM;
  for (const landmark of LANDMARKS) {
    // The first of two buildings in one city wins, so Azadi Tower is only shown when asked for by name.
    if (best?.cityEn === landmark.cityEn) continue;
    const distance = distanceKm(landmark, place);
    if (distance < nearest) [best, nearest] = [landmark, distance];
  }
  return best;
}
