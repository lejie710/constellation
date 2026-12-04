/**
 * The path one object flies, for drawing its orbit when it is picked.
 *
 * The positions are Earth-fixed, like everything the page draws. The Earth
 * turns under the orbit while the object goes round, so the path over one
 * revolution does not close on itself: its end lies west of its start by the
 * angle the Earth turned in that time. That is the path over the ground, not
 * the ellipse in space.
 */
import { MS_PER_SECOND } from '../core/time.ts';
import type { EpochMs } from '../core/types.ts';
import { placeEcef, sinCosGmst } from './propagate.ts';
import type { OrbitRecord } from './record.ts';
import { revolutionPeriodS } from './record.ts';

/**
 * Earth-fixed positions in kilometres at `steps + 1` instants, evenly spaced
 * from `startMs` to `startMs + durationS` with both ends included: three
 * numbers per position. A position that cannot be computed is three NaN, so
 * a line drawn through the array breaks there instead of jumping.
 */
export function orbitPath(
  record: OrbitRecord,
  startMs: EpochMs,
  durationS: number,
  steps: number,
): Float32Array<ArrayBuffer> {
  if (!Number.isSafeInteger(steps) || steps < 1) {
    throw new RangeError(
      `A path needs a whole number of steps of at least 1, got ${String(steps)}`,
    );
  }
  if (!Number.isFinite(durationS) || durationS <= 0) {
    throw new RangeError(`A path needs a duration above zero, got ${String(durationS)}`);
  }
  const positions = new Float32Array((steps + 1) * 3);
  const state = new Float64Array(6);
  for (let k = 0; k <= steps; k++) {
    const timeMs = startMs + (k * durationS * MS_PER_SECOND) / steps;
    const { cosGmst, sinGmst } = sinCosGmst(timeMs);
    const j = k * 3;
    if (placeEcef(record, timeMs, cosGmst, sinGmst, state, 0).ok) {
      positions[j] = state[0] ?? NaN;
      positions[j + 1] = state[1] ?? NaN;
      positions[j + 2] = state[2] ?? NaN;
    } else {
      positions.fill(NaN, j, j + 3);
    }
  }
  return positions;
}

/** The path over the next revolution from `startMs`: one period of the published mean motion. */
export function nextRevolutionPath(
  record: OrbitRecord,
  startMs: EpochMs,
  steps: number,
): Float32Array<ArrayBuffer> {
  return orbitPath(record, startMs, revolutionPeriodS(record), steps);
}
