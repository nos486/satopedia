const EARTH_RADIUS_KM = 6378.137;
export const ORBIT_RADIUS_KM = 42164;
/** Radius of the geostationary orbit when the Earth's radius is 1. */
export const ORBIT_RADIUS = ORBIT_RADIUS_KM / EARTH_RADIUS_KM;
/** Below this, houses, trees and hills are likely to be in the way. */
export const LOW_ELEVATION = 10;

const rad = Math.PI / 180;

export type Look = {
  /** Degrees clockwise from true north. */
  azimuth: number;
  /** Degrees above the horizon; negative when the satellite cannot be seen. */
  elevation: number;
  rangeKm: number;
};

/** Where a geostationary satellite is in the sky, on a spherical Earth. North and east are positive. */
export function look(lat: number, lon: number, satLon: number): Look {
  const a = lat * rad;
  const d = (satLon - lon) * rad;
  const east = ORBIT_RADIUS_KM * Math.sin(d);
  const north = -ORBIT_RADIUS_KM * Math.cos(d) * Math.sin(a);
  const up = ORBIT_RADIUS_KM * Math.cos(d) * Math.cos(a) - EARTH_RADIUS_KM;
  const rangeKm = Math.hypot(east, north, up);
  return {
    azimuth: normalizeAzimuth(Math.atan2(east, north) / rad),
    elevation: Math.asin(up / rangeKm) / rad,
    rangeKm,
  };
}

export const normalizeAzimuth = (degrees: number) => ((degrees % 360) + 360) % 360;
