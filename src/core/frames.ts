/**
 * Frames. The orbit model gives positions in TEME, a frame that does not turn
 * with the Earth; the page draws and measures in the Earth-fixed frame.
 *
 * TEME ("true equator, mean equinox") has its z axis along the Earth's axis
 * of rotation of the date and its x axis toward the mean equinox. Going to
 * the Earth-fixed frame is therefore one rotation about z by Greenwich mean
 * sidereal time (Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack
 * Report #3", AIAA 2006-6753, appendix C).
 *
 * What this conversion leaves out is listed, with sizes, in `docs/orbit.md`,
 * section 3: polar motion (metres to tens of metres), the difference between
 * UT1 and UTC (never more than 0.9 s of rotation by the definition of UTC),
 * and the excess length of day in the rotation rate (negligible).
 */
import type { Vector3 } from './types.ts';

/**
 * The Earth's rate of rotation in radians per second.
 * Source: WGS 84, NIMA Technical Report 8350.2, third edition, table 3.1
 * (7 292 115 x 10^-11 rad/s).
 */
export const EARTH_ROTATION_RATE_RAD_S = 7.292_115e-5;

/** Position in kilometres and velocity in kilometres a second, in the frame the holder names. */
export interface StateVector {
  readonly position: Vector3;
  readonly velocity: Vector3;
}

/**
 * Writes the Earth-fixed state of a TEME state into `out[offset]` to
 * `out[offset + 5]`: x, y, z in kilometres, then the velocity in kilometres a
 * second relative to the turning Earth (what a point on the ground measures).
 *
 * `cosGmst` and `sinGmst` are the cosine and sine of Greenwich sidereal time
 * at the instant of the state. They are parameters so that a batch computes
 * them once for all objects.
 */
export function writeEcefState(
  out: Float64Array,
  offset: number,
  positionTemeKm: Vector3,
  velocityTemeKmS: Vector3,
  cosGmst: number,
  sinGmst: number,
): void {
  const x = positionTemeKm.x * cosGmst + positionTemeKm.y * sinGmst;
  const y = -positionTemeKm.x * sinGmst + positionTemeKm.y * cosGmst;
  out[offset] = x;
  out[offset + 1] = y;
  out[offset + 2] = positionTemeKm.z;
  // Rotate the velocity, then take away the velocity of the turning frame itself.
  out[offset + 3] =
    velocityTemeKmS.x * cosGmst + velocityTemeKmS.y * sinGmst + EARTH_ROTATION_RATE_RAD_S * y;
  out[offset + 4] =
    -velocityTemeKmS.x * sinGmst + velocityTemeKmS.y * cosGmst - EARTH_ROTATION_RATE_RAD_S * x;
  out[offset + 5] = velocityTemeKmS.z;
}

/** A TEME state, at an instant whose Greenwich sidereal time is `gmstRad`, as an Earth-fixed state. */
export function temeToEcef(state: StateVector, gmstRad: number): StateVector {
  const out = new Float64Array(6);
  writeEcefState(out, 0, state.position, state.velocity, Math.cos(gmstRad), Math.sin(gmstRad));
  return {
    position: { x: out[0] ?? NaN, y: out[1] ?? NaN, z: out[2] ?? NaN },
    velocity: { x: out[3] ?? NaN, y: out[4] ?? NaN, z: out[5] ?? NaN },
  };
}
