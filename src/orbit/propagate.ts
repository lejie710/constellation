/**
 * Where one object is at an instant. Every position the site shows, and every
 * position the verification compares, comes through {@link propagateTeme}.
 */
import { sgp4 } from 'satellite.js';
import { writeEcefState, type StateVector } from '../core/frames.ts';
import { ecefToGeodetic } from '../core/geodesy.ts';
import { greenwichSiderealTimeRad, MS_PER_MINUTE } from '../core/time.ts';
import type { EpochMs } from '../core/types.ts';
import type { OrbitFailure } from './protocol.ts';
import type { OrbitRecord } from './record.ts';

/** The model's error number for an orbit that has decayed (its radius has fallen below one Earth radius). */
export const MODEL_ERROR_DECAYED = 6;

/**
 * Below this height above the ellipsoid, in kilometres, a computed position
 * is not an orbit: no object completes a revolution there, and the model was
 * not made for it. Such an object is reported as decayed and is not drawn.
 * The model's own decay test only fires when the radius falls below one Earth
 * radius, which is later than this.
 */
export const MIN_ORBIT_ALTITUDE_KM = 80;

/** The outcome of placing one object. */
export type Placement<T> =
  | ({ readonly ok: true } & T)
  | {
      readonly ok: false;
      readonly reason: Extract<OrbitFailure, 'model_error' | 'decayed'>;
      /** The model's error number, when the model itself refused. */
      readonly modelError: number | null;
    };

/**
 * Minutes from the element set's epoch to an instant: the model's own time
 * argument. Negative before the epoch, which is normal: an element set dated
 * after the present is propagated backwards.
 *
 * Computed as a difference of milliseconds, never of Julian dates, so that
 * the result is exact to a fraction of a microsecond.
 */
export function minutesSinceEpoch(record: OrbitRecord, timeMs: EpochMs): number {
  return (timeMs - record.epochMs) / MS_PER_MINUTE;
}

/**
 * Position (km) and velocity (km/s) of one object at an instant, in TEME, the
 * model's own frame. When the model reports an error there is no position,
 * and none is invented.
 */
export function propagateTeme(record: OrbitRecord, timeMs: EpochMs): Placement<StateVector> {
  const state = sgp4(record.satrec, minutesSinceEpoch(record, timeMs));
  if (state === null) {
    const modelError: number = record.satrec.error;
    return {
      ok: false,
      reason: modelError === MODEL_ERROR_DECAYED ? 'decayed' : 'model_error',
      modelError,
    };
  }
  return { ok: true, position: state.position, velocity: state.velocity };
}

/**
 * Places one object in the Earth-fixed frame and writes six numbers into
 * `out` from `offset`: position in kilometres, then velocity in kilometres a
 * second relative to the turning Earth. Returns the object's height above the
 * ellipsoid in kilometres, or the reason it could not be placed; nothing is
 * written in that case.
 *
 * `cosGmst` and `sinGmst` belong to the same instant as `timeMs`; see
 * {@link sinCosGmst}. A position that is not a number, or lower than
 * {@link MIN_ORBIT_ALTITUDE_KM}, is reported as decayed.
 */
export function placeEcef(
  record: OrbitRecord,
  timeMs: EpochMs,
  cosGmst: number,
  sinGmst: number,
  out: Float64Array,
  offset: number,
): Placement<{ readonly altitudeKm: number }> {
  const teme = propagateTeme(record, timeMs);
  if (!teme.ok) return teme;
  writeEcefState(out, offset, teme.position, teme.velocity, cosGmst, sinGmst);
  const altitudeKm = ecefToGeodetic(
    out[offset] ?? NaN,
    out[offset + 1] ?? NaN,
    out[offset + 2] ?? NaN,
  ).heightKm;
  // Written so that a height that is not a number also fails.
  if (!(altitudeKm >= MIN_ORBIT_ALTITUDE_KM)) {
    return { ok: false, reason: 'decayed', modelError: null };
  }
  return { ok: true, altitudeKm };
}

/** Cosine and sine of Greenwich sidereal time at an instant, for {@link placeEcef}. */
export function sinCosGmst(timeMs: EpochMs): {
  readonly cosGmst: number;
  readonly sinGmst: number;
} {
  const gmst = greenwichSiderealTimeRad(timeMs);
  return { cosGmst: Math.cos(gmst), sinGmst: Math.sin(gmst) };
}

/** One object's Earth-fixed state and height at an instant. */
export function propagateEcef(
  record: OrbitRecord,
  timeMs: EpochMs,
): Placement<StateVector & { readonly altitudeKm: number }> {
  const { cosGmst, sinGmst } = sinCosGmst(timeMs);
  const out = new Float64Array(6);
  const placed = placeEcef(record, timeMs, cosGmst, sinGmst, out, 0);
  if (!placed.ok) return placed;
  return {
    ok: true,
    position: { x: out[0] ?? NaN, y: out[1] ?? NaN, z: out[2] ?? NaN },
    velocity: { x: out[3] ?? NaN, y: out[4] ?? NaN, z: out[5] ?? NaN },
    altitudeKm: placed.altitudeKm,
  };
}
