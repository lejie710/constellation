/**
 * The next pass of one object over an observer: when it next comes above the
 * horizon rule, how high it gets, and when it goes below again.
 *
 * A pass time says when the object is above the rule. It says nothing about
 * whether the object can be seen: that needs the Sun's position and the
 * object's brightness, which this project does not model.
 *
 * Method. The object's elevation is sampled every {@link PASS_COARSE_STEP_MS}
 * from the start of the search. A change from not above to above between two
 * samples brackets a rise, and the bracket is halved on whole seconds until
 * it is one second wide; the same for a set. A pass shorter than one coarse
 * step could fall between two samples: every sample that is higher than both
 * its neighbours and not above the rule is therefore searched for its true
 * peak, and the peak is tested. All reported times are whole seconds of UTC.
 */
import {
  isAbove,
  lookAngles,
  type LookAngles,
  type ObserverFrame,
} from '../core/observer-geometry.ts';
import { MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from '../core/time.ts';
import type { EpochMs } from '../core/types.ts';
import { propagateEcef } from './propagate.ts';
import type { PassSearchResult, PassTimes } from './protocol.ts';
import type { OrbitRecord } from './record.ts';

/** How far ahead a pass is looked for. Beyond it the answer is "none within the horizon". */
export const PASS_SEARCH_HORIZON_MS = 72 * MS_PER_HOUR;

/**
 * The time between two coarse samples. In 20 seconds an object in low orbit
 * moves at most a few degrees across the sky, so a pass is not skipped
 * except near its peak, and that case is searched separately.
 */
export const PASS_COARSE_STEP_MS = 20 * MS_PER_SECOND;

/** How far back the rise of a pass that is already under way is looked for. */
export const PASS_LOOK_BACK_MS = 30 * MS_PER_MINUTE;

/** Where the object is in the observer's sky at an instant, or `null` when it cannot be placed. */
export function lookAt(
  record: OrbitRecord,
  frame: ObserverFrame,
  timeMs: EpochMs,
): LookAngles | null {
  const state = propagateEcef(record, timeMs);
  if (!state.ok) return null;
  return lookAngles(frame, state.position.x, state.position.y, state.position.z);
}

/** Where one object is in one observer's sky at an instant; `null` when it cannot be placed. */
export type Sky = (timeMs: EpochMs) => LookAngles | null;

/**
 * Finds the pass that is under way at `fromMs`, or else the first one that
 * begins within `horizonMs` after it.
 */
export function findNextPass(
  record: OrbitRecord,
  frame: ObserverFrame,
  fromMs: EpochMs,
  horizonMs: number = PASS_SEARCH_HORIZON_MS,
): PassSearchResult {
  return searchPass((timeMs) => lookAt(record, frame, timeMs), fromMs, horizonMs);
}

/**
 * The search itself, on any function that says where the object is in the
 * sky. Separate from {@link findNextPass} so that the method can be tested
 * on skies whose passes are known exactly.
 */
export function searchPass(sky: Sky, fromMs: EpochMs, horizonMs: number): PassSearchResult {
  const step = PASS_COARSE_STEP_MS;
  const start = Math.ceil(fromMs / MS_PER_SECOND) * MS_PER_SECOND;
  // The search ends on a whole second. Its last coarse step is cut short to end
  // exactly there, so a horizon that is not a multiple of the step is searched to its end.
  const end = start + Math.floor(horizonMs / MS_PER_SECOND) * MS_PER_SECOND;

  const elevationAt = (timeMs: EpochMs): number => sky(timeMs)?.elevationDeg ?? NaN;
  const aboveAt = (timeMs: EpochMs): boolean => isAbove(elevationAt(timeMs));
  const midSecond = (lo: EpochMs, hi: EpochMs): EpochMs =>
    lo + Math.floor((hi - lo) / (2 * MS_PER_SECOND)) * MS_PER_SECOND;

  /** `lo` is not above, `hi` is above: the first whole second that is above. */
  const firstAbove = (lo: EpochMs, hi: EpochMs): EpochMs => {
    while (hi - lo > MS_PER_SECOND) {
      const mid = midSecond(lo, hi);
      if (aboveAt(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  };
  /** `lo` is above, `hi` is not: the first whole second that is not above. */
  const firstNotAbove = (lo: EpochMs, hi: EpochMs): EpochMs => {
    while (hi - lo > MS_PER_SECOND) {
      const mid = midSecond(lo, hi);
      if (aboveAt(mid)) lo = mid;
      else hi = mid;
    }
    return hi;
  };
  /** The whole second of the highest elevation from `a` to `b`. */
  const highestSecond = (a: EpochMs, b: EpochMs): EpochMs => {
    let lo = a;
    let hi = b;
    if (b - a > 2 * step) {
      // Find the highest coarse sample first; the peak is within one step of it.
      let best = a;
      let bestElevation = elevationAt(a);
      for (let t = a + step; t <= b; t += step) {
        const elevation = elevationAt(t);
        if (elevation > bestElevation || Number.isNaN(bestElevation)) {
          best = t;
          bestElevation = elevation;
        }
      }
      lo = Math.max(a, best - step);
      hi = Math.min(b, best + step);
    }
    // Elevation has one peak in a window this narrow: close in by thirds.
    while (hi - lo > 2 * MS_PER_SECOND) {
      const third = Math.max(1, Math.floor((hi - lo) / (3 * MS_PER_SECOND))) * MS_PER_SECOND;
      const m1 = lo + third;
      const m2 = hi - third;
      if (elevationAt(m1) < elevationAt(m2)) lo = m1;
      else hi = m2;
    }
    let best = lo;
    let bestElevation = elevationAt(lo);
    for (let t = lo + MS_PER_SECOND; t <= hi; t += MS_PER_SECOND) {
      const elevation = elevationAt(t);
      if (elevation > bestElevation) {
        best = t;
        bestElevation = elevation;
      }
    }
    return best;
  };
  /** The first whole second not above after `from` (which is above), or `null` if none up to `end`. */
  const findSet = (from: EpochMs): EpochMs | null => {
    for (let t = from; t < end; t += step) {
      const next = Math.min(t + step, end);
      if (!aboveAt(next)) return firstNotAbove(t, next);
    }
    return null;
  };
  const describe = (
    riseMs: EpochMs | null,
    setMs: EpochMs | null,
    searchFrom: EpochMs,
    underWay: boolean,
  ): PassSearchResult => {
    // The last second above is one before the set.
    const culminationMs = highestSecond(
      riseMs ?? searchFrom,
      setMs === null ? end : setMs - MS_PER_SECOND,
    );
    const pass: PassTimes = {
      riseMs,
      setMs,
      culminationMs,
      maxElevationDeg: elevationAt(culminationMs),
      riseAzimuthDeg: riseMs === null ? null : (sky(riseMs)?.azimuthDeg ?? null),
      setAzimuthDeg: setMs === null ? null : (sky(setMs)?.azimuthDeg ?? null),
      underWay,
    };
    return { found: true, pass };
  };

  const startElevation = elevationAt(start);
  if (Number.isNaN(startElevation)) {
    return { found: false, reason: 'not_placeable', searchedUntilMs: start };
  }

  if (isAbove(startElevation)) {
    // A pass is under way: look back for its rise, forward for its set.
    let riseMs: EpochMs | null = null;
    let earliest = start;
    for (let t = start; start - (t - step) <= PASS_LOOK_BACK_MS; t -= step) {
      if (!aboveAt(t - step)) {
        riseMs = firstAbove(t - step, t);
        break;
      }
      earliest = t - step;
    }
    return describe(riseMs, findSet(start), earliest, true);
  }

  let earlier = elevationAt(start - step);
  let current = startElevation;
  for (let t = start; t < end; t += step) {
    const nextMs = Math.min(t + step, end);
    const next = elevationAt(nextMs);
    if (isAbove(next)) {
      const riseMs = firstAbove(t, nextMs);
      return describe(riseMs, findSet(nextMs), riseMs, false);
    }
    if (current >= earlier && current >= next) {
      // The highest of three samples, and not above: a short pass may hide beside it.
      const windowStart = Math.max(start, t - step);
      const peak = highestSecond(windowStart, nextMs);
      if (aboveAt(peak)) {
        const riseMs = firstAbove(windowStart, peak);
        return describe(riseMs, firstNotAbove(peak, nextMs), riseMs, false);
      }
    }
    earlier = current;
    current = next;
  }
  return { found: false, reason: 'none_within_horizon', searchedUntilMs: end };
}
