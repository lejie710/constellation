/**
 * Altitude bands: the page's four words for how high an object is. Height is
 * above the WGS 84 ellipsoid, in kilometres.
 *
 * The bands separate what crosses the sky in minutes from what hardly moves:
 * below 2,000 km is the usual limit of low Earth orbit, and 30,000 to
 * 40,000 km brackets the geostationary belt (35,786 km above the equator)
 * with room for the objects that drift a little above and below it.
 */

/** One band. An altitude belongs to it when it is at or above `fromKm` and below `toKm`. */
export interface AltitudeBand {
  readonly key: 'low' | 'medium' | 'belt' | 'high';
  /** Lower edge in kilometres, included. */
  readonly fromKm: number;
  /** Upper edge in kilometres, not included. */
  readonly toKm: number;
}

/** The band edges, lowest first. Stated once; everything else is derived from this list. */
export const ALTITUDE_BANDS: readonly AltitudeBand[] = [
  { key: 'low', fromKm: -Infinity, toKm: 2000 },
  { key: 'medium', fromKm: 2000, toKm: 30_000 },
  { key: 'belt', fromKm: 30_000, toKm: 40_000 },
  { key: 'high', fromKm: 40_000, toKm: Infinity },
];

export type AltitudeBandKey = AltitudeBand['key'];

/**
 * The band of an altitude. An edge belongs to the band above it: exactly
 * 2,000 km is `medium`. An altitude that is not a number has no band.
 */
export function altitudeBand(altitudeKm: number): AltitudeBandKey | null {
  for (const band of ALTITUDE_BANDS) {
    if (altitudeKm >= band.fromKm && altitudeKm < band.toKm) return band.key;
  }
  return null;
}
