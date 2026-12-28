const EARTH_GRAVITY = 398600.4418; // km³/s²
const EARTH_RADIUS_KM = 6378.137;
/** One turn of the Earth against the stars. */
export const SIDEREAL_DAY_HOURS = 23.9345;

/** Time for one turn around the Earth on a circular orbit, in hours. */
export const orbitPeriodHours = (altitudeKm: number) =>
  (2 * Math.PI * Math.sqrt((EARTH_RADIUS_KM + altitudeKm) ** 3 / EARTH_GRAVITY)) / 3600;
