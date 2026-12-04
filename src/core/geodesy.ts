/**
 * The shape of the Earth, and the conversion between a place written as
 * latitude, longitude and height and the same place as three Earth-fixed
 * coordinates.
 *
 * Earth-fixed frame, as everywhere in this project: origin at the Earth's
 * centre, kilometres, x through latitude 0 longitude 0, y through latitude 0
 * longitude 90 east, z through the north pole.
 */
import type { Vector3 } from './types.ts';

/**
 * WGS 84 semi-major axis (equatorial radius) in kilometres.
 * Source: NIMA Technical Report 8350.2, third edition, table 3.1 (6 378 137.0 m).
 */
export const WGS84_SEMI_MAJOR_AXIS_KM = 6378.137;

/** WGS 84 reciprocal of flattening. Source: the same table (298.257 223 563). */
export const WGS84_INVERSE_FLATTENING = 298.257_223_563;

/** WGS 84 flattening. */
export const WGS84_FLATTENING = 1 / WGS84_INVERSE_FLATTENING;

/** WGS 84 first eccentricity squared, from the flattening. */
export const WGS84_ECCENTRICITY_SQUARED = WGS84_FLATTENING * (2 - WGS84_FLATTENING);

/** WGS 84 semi-minor axis (polar radius) in kilometres, from the two defining values. */
export const WGS84_SEMI_MINOR_AXIS_KM = WGS84_SEMI_MAJOR_AXIS_KM * (1 - WGS84_FLATTENING);

export const RAD_PER_DEG = Math.PI / 180;
export const DEG_PER_RAD = 180 / Math.PI;

/** A place as geodetic latitude, longitude and height above the WGS 84 ellipsoid. */
export interface GeodeticPosition {
  /** Geodetic latitude in degrees, north positive. */
  readonly latitudeDeg: number;
  /** Longitude in degrees, east positive, from -180 to 180. */
  readonly longitudeDeg: number;
  /** Height above the ellipsoid in kilometres. */
  readonly heightKm: number;
}

/** Latitude, longitude and height to Earth-fixed kilometres. */
export function geodeticToEcef(
  latitudeDeg: number,
  longitudeDeg: number,
  heightKm: number,
): Vector3 {
  const latitude = latitudeDeg * RAD_PER_DEG;
  const longitude = longitudeDeg * RAD_PER_DEG;
  const sinLat = Math.sin(latitude);
  const cosLat = Math.cos(latitude);
  // Radius of curvature in the prime vertical.
  const n = WGS84_SEMI_MAJOR_AXIS_KM / Math.sqrt(1 - WGS84_ECCENTRICITY_SQUARED * sinLat * sinLat);
  return {
    x: (n + heightKm) * cosLat * Math.cos(longitude),
    y: (n + heightKm) * cosLat * Math.sin(longitude),
    z: (n * (1 - WGS84_ECCENTRICITY_SQUARED) + heightKm) * sinLat,
  };
}

/** Rounds of the latitude iteration. The test shows what this number of rounds achieves. */
const LATITUDE_ITERATIONS = 8;

/**
 * Earth-fixed kilometres to latitude, longitude and height, by fixed-point
 * iteration on the latitude. The test shows that a place converted to
 * coordinates and back returns to within a millimetre, from the surface to
 * beyond the geostationary belt, poles included.
 *
 * The centre of the Earth has no latitude or longitude; the function still
 * returns numbers there (latitude 0, longitude 0) so that it is total.
 */
export function ecefToGeodetic(x: number, y: number, z: number): GeodeticPosition {
  const e2 = WGS84_ECCENTRICITY_SQUARED;
  const a = WGS84_SEMI_MAJOR_AXIS_KM;
  const distanceFromAxis = Math.hypot(x, y);
  const longitude = Math.atan2(y, x);
  let latitude = Math.atan2(z, distanceFromAxis * (1 - e2));
  for (let i = 0; i < LATITUDE_ITERATIONS; i++) {
    const sinLat = Math.sin(latitude);
    const n = a / Math.sqrt(1 - e2 * sinLat * sinLat);
    latitude = Math.atan2(z + n * e2 * sinLat, distanceFromAxis);
  }
  const sinLat = Math.sin(latitude);
  const cosLat = Math.cos(latitude);
  const heightKm = distanceFromAxis * cosLat + z * sinLat - a * Math.sqrt(1 - e2 * sinLat * sinLat);
  return {
    latitudeDeg: latitude * DEG_PER_RAD,
    longitudeDeg: longitude * DEG_PER_RAD,
    heightKm,
  };
}
