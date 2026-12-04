/**
 * Every object at one instant, into typed arrays. This is what the worker
 * runs once a second. It adds nothing to the model: each object goes through
 * `placeEcef`, the same function a single object goes through.
 */
import { isAbove, lookAngles, type ObserverFrame } from '../core/observer-geometry.ts';
import type { EpochMs } from '../core/types.ts';
import { placeEcef, sinCosGmst } from './propagate.ts';
import { FAILURE_CODE } from './protocol.ts';
import type { OrbitRecord } from './record.ts';

/** The arrays of one update. Entry `i` (or `3 * i` onward) belongs to record `i`. */
export interface BatchArrays {
  readonly positionsEcefKm: Float32Array<ArrayBuffer>;
  readonly velocitiesEcefKmS: Float32Array<ArrayBuffer>;
  readonly elevationDeg: Float32Array<ArrayBuffer>;
  readonly azimuthDeg: Float32Array<ArrayBuffer>;
  readonly rangeKm: Float32Array<ArrayBuffer>;
  readonly altitudeKm: Float32Array<ArrayBuffer>;
  readonly placed: Uint8Array<ArrayBuffer>;
  readonly above: Uint8Array<ArrayBuffer>;
  readonly failure: Uint8Array<ArrayBuffer>;
}

/** What one update counted. */
export interface BatchSummary {
  readonly placedCount: number;
  readonly aboveCount: number;
  readonly futureEpochCount: number;
}

/** New arrays for `count` objects. */
export function allocateBatch(count: number): BatchArrays {
  return {
    positionsEcefKm: new Float32Array(count * 3),
    velocitiesEcefKmS: new Float32Array(count * 3),
    elevationDeg: new Float32Array(count),
    azimuthDeg: new Float32Array(count),
    rangeKm: new Float32Array(count),
    altitudeKm: new Float32Array(count),
    placed: new Uint8Array(count),
    above: new Uint8Array(count),
    failure: new Uint8Array(count),
  };
}

/** The buffers behind the arrays, for handing an update to the page without copying it. */
export function batchBuffers(arrays: BatchArrays): ArrayBuffer[] {
  return [
    arrays.positionsEcefKm.buffer,
    arrays.velocitiesEcefKmS.buffer,
    arrays.elevationDeg.buffer,
    arrays.azimuthDeg.buffer,
    arrays.rangeKm.buffer,
    arrays.altitudeKm.buffer,
    arrays.placed.buffer,
    arrays.above.buffer,
    arrays.failure.buffer,
  ];
}

/**
 * Places every record at `timeMs` and fills `out`.
 *
 * An object that cannot be placed, or that has no element set in use (a
 * `null` record), is kept in its place in the arrays and marked: `placed` 0, `failure` the reason, and every quantity NaN, so that
 * it can neither be drawn nor counted by accident. The arithmetic is in
 * double precision; the arrays hold single precision for drawing. The two
 * things the page states as numbers, how many were placed and how many are
 * above the horizon rule, are counted here from the double-precision values.
 */
export function propagateBatch(
  records: readonly (OrbitRecord | null)[],
  timeMs: EpochMs,
  frame: ObserverFrame,
  out: BatchArrays,
): BatchSummary {
  if (out.placed.length !== records.length) {
    throw new RangeError(
      `The arrays hold ${String(out.placed.length)} objects, the records ${String(records.length)}`,
    );
  }
  const { cosGmst, sinGmst } = sinCosGmst(timeMs);
  const state = new Float64Array(6);
  let placedCount = 0;
  let aboveCount = 0;
  let futureEpochCount = 0;
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (record === undefined) continue;
    const j = i * 3;
    // An object with no element set in use keeps its place in the arrays and is marked like one that failed.
    const result =
      record === null
        ? ({ ok: false, reason: 'withdrawn' } as const)
        : placeEcef(record, timeMs, cosGmst, sinGmst, state, 0);
    if (!result.ok) {
      out.placed[i] = 0;
      out.above[i] = 0;
      out.failure[i] = FAILURE_CODE[result.reason];
      out.positionsEcefKm.fill(NaN, j, j + 3);
      out.velocitiesEcefKmS.fill(NaN, j, j + 3);
      out.elevationDeg[i] = NaN;
      out.azimuthDeg[i] = NaN;
      out.rangeKm[i] = NaN;
      out.altitudeKm[i] = NaN;
      continue;
    }
    const x = state[0] ?? NaN;
    const y = state[1] ?? NaN;
    const z = state[2] ?? NaN;
    const look = lookAngles(frame, x, y, z);
    const above = isAbove(look.elevationDeg);
    out.positionsEcefKm[j] = x;
    out.positionsEcefKm[j + 1] = y;
    out.positionsEcefKm[j + 2] = z;
    out.velocitiesEcefKmS[j] = state[3] ?? NaN;
    out.velocitiesEcefKmS[j + 1] = state[4] ?? NaN;
    out.velocitiesEcefKmS[j + 2] = state[5] ?? NaN;
    out.elevationDeg[i] = look.elevationDeg;
    out.azimuthDeg[i] = look.azimuthDeg;
    out.rangeKm[i] = look.rangeKm;
    out.altitudeKm[i] = result.altitudeKm;
    out.placed[i] = 1;
    out.above[i] = above ? 1 : 0;
    out.failure[i] = FAILURE_CODE.none;
    placedCount++;
    if (above) aboveCount++;
    if (record !== null && record.epochMs > timeMs) futureEpochCount++;
  }
  return { placedCount, aboveCount, futureEpochCount };
}

/** The objects that crossed the horizon rule between two updates, by index. */
export interface Crossings {
  /** Not above at the earlier update, above at the later one. */
  readonly rises: Uint32Array;
  /** Above at the earlier update, not above at the later one. */
  readonly sets: Uint32Array;
}

/**
 * Which objects rose and which set between two updates of the same element
 * sets, from the marks of the two updates. The marks were decided in double
 * precision when each update was computed, so the horizon rule is not applied
 * a second time here. As in `horizonCrossing` of `src/core`, an object that
 * could not be placed at either update gives no event.
 *
 * The caller decides whether the two updates belong together: after a change
 * of observer or of element sets, or a long gap, a difference between two
 * updates is not an event in the sky.
 */
export function findCrossings(
  earlier: Pick<BatchArrays, 'placed' | 'above'>,
  later: Pick<BatchArrays, 'placed' | 'above'>,
): Crossings {
  if (earlier.placed.length !== later.placed.length) {
    throw new RangeError('The two updates do not hold the same number of objects');
  }
  const rises: number[] = [];
  const sets: number[] = [];
  for (let i = 0; i < later.placed.length; i++) {
    if (earlier.placed[i] !== 1 || later.placed[i] !== 1) continue;
    if (earlier.above[i] === later.above[i]) continue;
    if (later.above[i] === 1) rises.push(i);
    else sets.push(i);
  }
  return { rises: Uint32Array.from(rises), sets: Uint32Array.from(sets) };
}
