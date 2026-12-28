import { normalize } from "./search";

export type City = { nameEn: string; nameFa: string | null; country: string; lat: number; lon: number };
export type SearchableCity = City & { keys: string[] };

type Row = [name: string, persian: string | 0, country: string, lat: number, lon: number, others?: string];

let loading: Promise<SearchableCity[]> | undefined;

/** The offline city list, largest first. It is only downloaded when someone starts looking for a city. */
export function loadCities(): Promise<SearchableCity[]> {
  loading ??= import("@/data/cities.json").then(
    (module) =>
      (module.default as unknown as Row[]).map(([nameEn, persian, country, lat, lon, others]) => ({
        nameEn,
        nameFa: persian || null,
        country,
        lat,
        lon,
        keys: [nameEn, persian || "", ...(others?.split(" ") ?? [])].filter(Boolean).map(normalize),
      })),
    (error: unknown) => {
      loading = undefined; // so that the next attempt downloads it again
      throw error;
    },
  );
  return loading;
}

const rad = Math.PI / 180;

export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The city that names a point: itself when it is near, otherwise nothing. */
export function nearestCity(cities: readonly SearchableCity[], lat: number, lon: number, withinKm: number) {
  let best: SearchableCity | null = null;
  let distance = withinKm;
  for (const city of cities) {
    if (Math.abs(city.lat - lat) > withinKm / 110) continue;
    const d = distanceKm(city, { lat, lon });
    if (d < distance) [best, distance] = [city, d];
  }
  return best;
}
