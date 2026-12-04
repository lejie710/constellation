/**
 * The rise-and-set ticker: which crossings of the horizon rule are shown.
 *
 * Over a city, two or three objects cross the rule every second: too many to
 * read. The ticker shows at most one per `TICKER_MIN_GAP_MS`, chosen from
 * those that crossed since the last one shown, so what is shown is a fair
 * sample and never a queue that falls behind the sky. A crossing that waited
 * longer than two gaps is dropped: shown late, it would no longer be now.
 */
import type { HorizonCrossing } from './observer-geometry.ts';
import type { EpochMs } from './types.ts';

/** At most one crossing is shown in this long, in milliseconds. */
export const TICKER_MIN_GAP_MS = 2000;
/** Lines the ticker shows, newest first. */
export const TICKER_LINES = 3;
/**
 * Two answers of the worker further apart than this are not compared: after
 * a pause, an object that is above now did not rise "now".
 */
export const TICKER_MAX_STEP_MS = 5000;

/** One crossing. `index` is the object's place in the worker's arrays. */
export interface Crossing {
  readonly index: number;
  readonly type: HorizonCrossing;
  readonly timeMs: EpochMs;
  /** Compass direction of the object at the later of the two answers, in degrees. */
  readonly azimuthDeg: number;
}

/**
 * Every object that crossed the horizon rule between two answers of the
 * worker: a rise where it was not above and now is, a set the other way. An
 * object that could not be placed at either answer gives no crossing.
 */
export function crossingsBetween(
  earlierElevationDeg: Float32Array,
  laterElevationDeg: Float32Array,
  laterAzimuthDeg: Float32Array,
  earlierAbove: Uint8Array,
  laterAbove: Uint8Array,
  timeMs: EpochMs,
): Crossing[] {
  const found: Crossing[] = [];
  for (let i = 0; i < laterAbove.length; i++) {
    if (earlierAbove[i] === laterAbove[i]) continue;
    // The worker decided `above` in double precision. The elevations only say whether both
    // answers placed the object: a gap in the data is not an event in the sky.
    if (Number.isNaN(earlierElevationDeg[i] ?? NaN) || Number.isNaN(laterElevationDeg[i] ?? NaN))
      continue;
    found.push({
      index: i,
      type: laterAbove[i] === 1 ? 'rise' : 'set',
      timeMs,
      azimuthDeg: laterAzimuthDeg[i] ?? NaN,
    });
  }
  return found;
}

/** Chooses one of `count` waiting crossings: a number from 0 up to but not including `count`. */
export type Chooser = (count: number) => number;

/** The ticker's memory: what waits, what is shown, and when it last showed one. */
export class Ticker {
  #waiting: Crossing[] = [];
  #shown: Crossing[] = [];
  #lastShownMs = -Infinity;
  #occurred = 0;
  readonly #choose: Chooser;

  constructor(choose: Chooser = (count) => Math.floor(Math.random() * count)) {
    this.#choose = choose;
  }

  /**
   * Takes the crossings of one answer of the worker, at `timeMs`. Returns the
   * crossing that is newly shown, or `null` when none is: because nothing
   * waits, or because the last one was shown less than a gap ago.
   */
  offer(crossings: readonly Crossing[], timeMs: EpochMs): Crossing | null {
    this.#occurred += crossings.length;
    this.#waiting = [...this.#waiting, ...crossings].filter(
      (crossing) => timeMs - crossing.timeMs <= 2 * TICKER_MIN_GAP_MS,
    );
    if (this.#waiting.length === 0 || timeMs - this.#lastShownMs < TICKER_MIN_GAP_MS) return null;
    const at = Math.min(this.#waiting.length - 1, Math.max(0, this.#choose(this.#waiting.length)));
    const latest = this.#waiting[at] ?? null;
    if (latest === null) return null;
    this.#waiting = [];
    this.#lastShownMs = timeMs;
    this.#shown = [latest, ...this.#shown].slice(0, TICKER_LINES);
    return latest;
  }

  /** The crossings shown, newest first: at most `TICKER_LINES`. */
  get shown(): readonly Crossing[] {
    return this.#shown;
  }

  /** Crossings that happened since the ticker was made or cleared, shown or not. */
  get occurred(): number {
    return this.#occurred;
  }

  /** Forgets everything: the earlier crossings were about another sky. */
  clear(): void {
    this.#waiting = [];
    this.#shown = [];
    this.#lastShownMs = -Infinity;
    this.#occurred = 0;
  }
}
