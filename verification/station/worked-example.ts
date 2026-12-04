/**
 * The published worked example the frame conversion is held to.
 *
 * Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3",
 * AIAA 2006-6753, Appendix C (the same case as Example 3-15 of Vallado,
 * "Fundamentals of Astrodynamics and Applications"): a position and velocity
 * in TEME on 6 April 2004 and the same state in the J2000 (IAU-76/FK5) frame.
 * The values below are the published ones, entered by hand; they are data
 * of the reference, not results of this code.
 */
import type { Vector3 } from '../../src/core/types.ts';

export const WORKED_EXAMPLE: {
  readonly source: string;
  readonly utc: string;
  /** TT minus UTC on that date: 32 leap seconds plus 32.184 s. */
  readonly ttMinusUtcS: number;
  readonly temePositionKm: Vector3;
  readonly temeVelocityKmS: Vector3;
  readonly j2000PositionKm: Vector3;
  readonly j2000VelocityKmS: Vector3;
} = {
  source:
    'Worked example: Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3", AIAA 2006-6753, Appendix C; a TEME state at 2004-04-06T07:51:28.386009 UTC and its J2000 equivalent.',
  utc: '2004-04-06T07:51:28.386009',
  ttMinusUtcS: 64.184,
  temePositionKm: { x: 5094.1801621, y: 6127.6446595, z: 6380.3445327 },
  temeVelocityKmS: { x: -4.746131487, y: 0.785818041, z: 5.531931288 },
  j2000PositionKm: { x: 5102.5096, y: 6123.01152, z: 6378.1363 },
  j2000VelocityKmS: { x: -4.7432196, y: 0.7905366, z: 5.53375619 },
};
