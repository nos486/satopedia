import geomagnetism from "geomagnetism";

/** Degrees between true and magnetic north, positive to the east, from the World Magnetic Model. */
export function declination(lat: number, lon: number, date: Date): number {
  return geomagnetism.model(date, { allowOutOfBoundsModel: true }).point([lat, lon]).decl;
}
