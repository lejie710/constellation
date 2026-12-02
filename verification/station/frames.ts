/**
 * From the orbit model's frame to the frame of the published trajectory.
 *
 * The orbit model (SGP4) gives positions in TEME: the true equator of date
 * with a mean equinox. The published station trajectory is in EME2000, the
 * mean equator and equinox of J2000.0. Between the two lie the nutation and
 * the precession of the Earth's axis since 2000, about 0.37 degrees in 2026,
 * which is tens of kilometres at the station's distance.
 *
 * Method: the IAU-76/FK5 reduction as given by Vallado, Crawford, Hujsak and
 * Kelso, "Revisiting Spacetrack Report #3", AIAA 2006-6753, Appendix C, and
 * Vallado, "Fundamentals of Astrodynamics and Applications", section 3.7:
 *
 *   r_J2000 = P(t) N(t) R3(-equinoxOffset(t)) r_TEME
 *
 * with the IAU 1976 precession P, the IAU 1980 nutation N (all 106 terms),
 * at the time of the position ("TEME of date"). The angle between the TEME
 * equinox and the true equinox is taken as the published worked example takes
 * it: dPsi cos(meanEps) plus the two small terms in the Moon's node that the
 * equation of the equinoxes carries since 1997. With them the example is
 * reproduced to a tenth of a millimetre; without them, to 7 centimetres
 * (frames.verify.ts shows both). Either reading is far below what this
 * comparison can resolve.
 *
 * Left out, on purpose, with the rough size of each at the station's distance
 * of 6,800 km. These sizes are reasoned from the size of each term, not
 * measured:
 *  - the daily corrections to the nutation published by the IERS (they are
 *    not part of TEME, and would need a download): about 0.1 arcsecond,
 *    up to about 4 metres;
 *  - the fixed offset between the FK5 J2000 frame and the ICRF: about 0.02
 *    arcsecond, under 1 metre;
 *  - the choice between "TEME of date" and "TEME of epoch", which the
 *    publisher of the elements does not document: up to about 0.1 arcsecond
 *    over 12 hours, about 3 metres.
 * Together: under about 10 metres, a thousandth of the 10 km tolerance.
 */
import type { EpochMs, Vector3 } from '../../src/core/types.ts';
import { NUTATION_1980_ROWS } from './nutation-1980-table.ts';

/** Three rows of three numbers. */
export type Matrix3 = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
];

const ARCSEC_TO_RAD = Math.PI / 648000;
const TWO_PI = 2 * Math.PI;

/**
 * Terrestrial Time minus UTC in seconds: 32.184 s plus the 37 leap seconds in
 * force since 2017-01-01. Precession and nutation move so slowly that a whole
 * second of error here changes a position at the station's distance by far
 * less than a millimetre (shown in frames.verify.ts), so a later leap second
 * does not make results wrong; the value is stated for exactness.
 */
export const TT_MINUS_UTC_S = 69.184;

/** Julian centuries of Terrestrial Time since J2000.0 (2000-01-01T12:00 TT). */
export function julianCenturiesTt(timeMs: EpochMs, ttMinusUtcS: number = TT_MINUS_UTC_S): number {
  const daysSince1970 = (timeMs / 1000 + ttMinusUtcS) / 86400;
  return (daysSince1970 - 10957.5) / 36525;
}

// Rotations in the sign convention of the cited method: each turns the axes,
// not the vector, by the angle about the numbered axis.
function rot1(angleRad: number): Matrix3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [
    [1, 0, 0],
    [0, c, s],
    [0, -s, c],
  ];
}

function rot2(angleRad: number): Matrix3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [
    [c, 0, -s],
    [0, 1, 0],
    [s, 0, c],
  ];
}

function rot3(angleRad: number): Matrix3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [
    [c, s, 0],
    [-s, c, 0],
    [0, 0, 1],
  ];
}

function multiply(a: Matrix3, b: Matrix3): Matrix3 {
  const cell = (i: 0 | 1 | 2, j: 0 | 1 | 2): number =>
    a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
  return [
    [cell(0, 0), cell(0, 1), cell(0, 2)],
    [cell(1, 0), cell(1, 1), cell(1, 2)],
    [cell(2, 0), cell(2, 1), cell(2, 2)],
  ];
}

/** Applies a matrix to a vector. */
export function rotate(m: Matrix3, v: Vector3): Vector3 {
  return {
    x: m[0][0] * v.x + m[0][1] * v.y + m[0][2] * v.z,
    y: m[1][0] * v.x + m[1][1] * v.y + m[1][2] * v.z,
    z: m[2][0] * v.x + m[2][1] * v.y + m[2][2] * v.z,
  };
}

/** Whole turns removed, keeping the sign, as the reference routine does. */
function turnsToRad(turns: number): number {
  return (turns % 1) * TWO_PI;
}

/**
 * The five arguments of the IAU 1980 nutation theory in radians, in the form
 * of the reference routine (reference/erfa_nut80.c): arcseconds plus whole
 * turns per century.
 */
export function nutationArguments(t: number): readonly [number, number, number, number, number] {
  const l =
    (485866.733 + (715922.633 + (31.31 + 0.064 * t) * t) * t) * ARCSEC_TO_RAD +
    turnsToRad(1325.0 * t);
  const lPrime =
    (1287099.804 + (1292581.224 + (-0.577 - 0.012 * t) * t) * t) * ARCSEC_TO_RAD +
    turnsToRad(99.0 * t);
  const f =
    (335778.877 + (295263.137 + (-13.257 + 0.011 * t) * t) * t) * ARCSEC_TO_RAD +
    turnsToRad(1342.0 * t);
  const d =
    (1072261.307 + (1105601.328 + (-6.891 + 0.019 * t) * t) * t) * ARCSEC_TO_RAD +
    turnsToRad(1236.0 * t);
  const om =
    (450160.28 + (-482890.539 + (7.455 + 0.008 * t) * t) * t) * ARCSEC_TO_RAD +
    turnsToRad(-5.0 * t);
  return [l, lPrime, f, d, om];
}

/** Nutation in longitude and in obliquity (IAU 1980), in radians. */
export function nutation1980(t: number): { deltaPsiRad: number; deltaEpsRad: number } {
  const [l, lPrime, f, d, om] = nutationArguments(t);
  let psi = 0;
  let eps = 0;
  // Summed from the smallest term to the largest, as the reference does.
  for (let i = NUTATION_1980_ROWS.length - 1; i >= 0; i -= 1) {
    const row = NUTATION_1980_ROWS[i];
    if (!row) continue;
    const [nl, nlp, nf, nd, nom, sp, spt, ce, cet] = row;
    const argument = nl * l + nlp * lPrime + nf * f + nd * d + nom * om;
    psi += (sp + spt * t) * Math.sin(argument);
    eps += (ce + cet * t) * Math.cos(argument);
  }
  // The table is in units of 0.1 milliarcsecond.
  return { deltaPsiRad: psi * 1e-4 * ARCSEC_TO_RAD, deltaEpsRad: eps * 1e-4 * ARCSEC_TO_RAD };
}

/** Mean obliquity of the ecliptic (IAU 1980), in radians. */
export function meanObliquity1980(t: number): number {
  return (84381.448 + (-46.815 + (-0.00059 + 0.001813 * t) * t) * t) * ARCSEC_TO_RAD;
}

/** The matrix from the mean equator and equinox of date to J2000 (IAU 1976 precession). */
export function precessionToJ2000(t: number): Matrix3 {
  const zeta = (2306.2181 + (0.30188 + 0.017998 * t) * t) * t * ARCSEC_TO_RAD;
  const theta = (2004.3109 + (-0.42665 - 0.041833 * t) * t) * t * ARCSEC_TO_RAD;
  const z = (2306.2181 + (1.09468 + 0.018203 * t) * t) * t * ARCSEC_TO_RAD;
  return multiply(multiply(rot3(zeta), rot2(-theta)), rot3(z));
}

/** The matrix from the true equator and equinox of date to the mean ones (IAU 1980 nutation). */
export function nutationToMeanOfDate(t: number): Matrix3 {
  const { deltaPsiRad, deltaEpsRad } = nutation1980(t);
  const meanEps = meanObliquity1980(t);
  return multiply(multiply(rot1(-meanEps), rot3(deltaPsiRad)), rot1(meanEps + deltaEpsRad));
}

/**
 * How the angle between the TEME equinox and the true equinox is taken.
 * `with_node_terms` is what the comparison uses; `geometric_only` exists so
 * that the size of the choice can be shown.
 */
export type EquinoxReading = 'with_node_terms' | 'geometric_only';

/** The angle from the TEME equinox to the true equinox of date, in radians. */
export function equinoxOffsetRad(t: number, equinox: EquinoxReading = 'with_node_terms'): number {
  const geometric = nutation1980(t).deltaPsiRad * Math.cos(meanObliquity1980(t));
  if (equinox === 'geometric_only') return geometric;
  const om = nutationArguments(t)[4];
  return geometric + (0.00264 * Math.sin(om) + 0.000063 * Math.sin(2 * om)) * ARCSEC_TO_RAD;
}

/** The matrix that takes a TEME vector at `timeMs` to the J2000 frame. */
export function temeToJ2000Matrix(
  timeMs: EpochMs,
  ttMinusUtcS: number = TT_MINUS_UTC_S,
  equinox: EquinoxReading = 'with_node_terms',
): Matrix3 {
  const t = julianCenturiesTt(timeMs, ttMinusUtcS);
  const temeToTrueOfDate = rot3(-equinoxOffsetRad(t, equinox));
  return multiply(multiply(precessionToJ2000(t), nutationToMeanOfDate(t)), temeToTrueOfDate);
}

/** A TEME position or velocity at `timeMs`, expressed in the J2000 frame. */
export function temeToJ2000(
  vector: Vector3,
  timeMs: EpochMs,
  ttMinusUtcS: number = TT_MINUS_UTC_S,
  equinox: EquinoxReading = 'with_node_terms',
): Vector3 {
  return rotate(temeToJ2000Matrix(timeMs, ttMinusUtcS, equinox), vector);
}
