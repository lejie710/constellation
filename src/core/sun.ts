/**
 * Where the Sun is, for drawing the line between day and night on the Earth.
 *
 * The low-precision formula of the Astronomical Almanac: mean longitude and
 * mean anomaly of the Sun, the equation of centre in two terms, and the
 * obliquity of the ecliptic. It is good to about a hundredth of a degree
 * between 1950 and 2050, far finer than a line of dusk drawn on a picture.
 * It is a drawing aid: nothing the page counts depends on it.
 */
import { RAD_PER_DEG } from './geodesy.ts';
import { greenwichSiderealTimeRad, JULIAN_DATE_OF_J2000, julianDate } from './time.ts';
import type { EpochMs, Vector3 } from './types.ts';

/** Mean longitude of the Sun at J2000 in degrees, and its change in degrees a day. */
const MEAN_LONGITUDE_DEG = 280.46;
const MEAN_LONGITUDE_RATE_DEG_PER_DAY = 0.985_647_4;
/** Mean anomaly of the Sun at J2000 in degrees, and its change in degrees a day. */
const MEAN_ANOMALY_DEG = 357.528;
const MEAN_ANOMALY_RATE_DEG_PER_DAY = 0.985_600_3;
/** The two terms of the equation of centre, in degrees. */
const CENTRE_FIRST_TERM_DEG = 1.915;
const CENTRE_SECOND_TERM_DEG = 0.02;
/** Obliquity of the ecliptic at J2000 in degrees, and its change in degrees a day. */
const OBLIQUITY_DEG = 23.439;
const OBLIQUITY_RATE_DEG_PER_DAY = -0.000_000_4;

/**
 * The direction from the Earth's centre to the Sun at an instant, as a unit
 * vector in the Earth-fixed frame of the page (x through latitude 0
 * longitude 0, z through the north pole).
 */
export function sunDirectionEcef(timeMs: EpochMs): Vector3 {
  const days = julianDate(timeMs) - JULIAN_DATE_OF_J2000;
  const anomaly = (MEAN_ANOMALY_DEG + MEAN_ANOMALY_RATE_DEG_PER_DAY * days) * RAD_PER_DEG;
  const longitude =
    (MEAN_LONGITUDE_DEG +
      MEAN_LONGITUDE_RATE_DEG_PER_DAY * days +
      CENTRE_FIRST_TERM_DEG * Math.sin(anomaly) +
      CENTRE_SECOND_TERM_DEG * Math.sin(2 * anomaly)) *
    RAD_PER_DEG;
  const obliquity = (OBLIQUITY_DEG + OBLIQUITY_RATE_DEG_PER_DAY * days) * RAD_PER_DEG;
  // Inertial, equator of date: x to the equinox, z to the north pole.
  const xi = Math.cos(longitude);
  const yi = Math.cos(obliquity) * Math.sin(longitude);
  const zi = Math.sin(obliquity) * Math.sin(longitude);
  // Turn with the Earth.
  const gmst = greenwichSiderealTimeRad(timeMs);
  const cos = Math.cos(gmst);
  const sin = Math.sin(gmst);
  return { x: xi * cos + yi * sin, y: -xi * sin + yi * cos, z: zi };
}
