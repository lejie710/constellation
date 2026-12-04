/**
 * Packing: from what the orbit worker answers to the arrays the picture
 * draws from. Pure functions over typed arrays, so they are tested without a
 * canvas. Nothing here allocates per frame: every function writes into
 * arrays the caller keeps.
 */
import { OBJECT_CLASSES, type ObjectClass } from '../core/types.ts';

/** What the drawing does with one object. The values are what the shader reads. */
export const POINT_STATE = {
  /** Placed, and not above the observer: dust. */
  rest: 0,
  /** Placed, and above the observer's horizon rule: lit. */
  above: 1,
  /** Could not be placed at this instant: not drawn. */
  hidden: 2,
} as const;

/** The number that stands for each object class in the `class` attribute: its place in `OBJECT_CLASSES`. */
export function classCode(objectClass: ObjectClass): number {
  return OBJECT_CLASSES.indexOf(objectClass);
}

/**
 * The class code objects wear until the file that says what they are has
 * arrived: debris, the faintest tone, so nothing is shown brighter than it
 * may turn out to be.
 */
export const CLASS_CODE_BEFORE_KNOWN = classCode('debris');

/**
 * One state per object from the worker's two marks. `above` is the worker's
 * own decision of the horizon rule; it is copied, never decided again here.
 */
export function packStates(placed: Uint8Array, above: Uint8Array, out: Uint8Array): void {
  if (placed.length !== above.length || out.length !== placed.length) {
    throw new RangeError('The marks and the states must have one entry per object');
  }
  for (let i = 0; i < placed.length; i++) {
    out[i] =
      placed[i] === 0 ? POINT_STATE.hidden : above[i] === 1 ? POINT_STATE.above : POINT_STATE.rest;
  }
}

/** One instant of the past: where every object was. */
export interface TrailSample {
  readonly timeMs: number;
  /** Earth-fixed kilometres, three numbers per object; NaN where an object was not placed. */
  readonly positionsEcefKm: Float32Array;
}

/**
 * The past positions the trails are drawn through: at most `segments`
 * instants, `spanS / segments` seconds apart, none older than `spanS`.
 */
export class TrailHistory {
  readonly #spanMs: number;
  readonly #stepMs: number;
  #samples: TrailSample[] = [];

  constructor(spanS: number, segments: number) {
    if (!(spanS > 0) || !Number.isInteger(segments) || segments < 1) {
      throw new RangeError('A trail needs a length in seconds and a whole number of pieces');
    }
    this.#spanMs = spanS * 1000;
    this.#stepMs = this.#spanMs / segments;
  }

  /** The instants a new history asks the worker for, oldest first, before `nowMs`. */
  pastTimes(nowMs: number): number[] {
    const times: number[] = [];
    for (let age = this.#spanMs; age >= this.#stepMs; age -= this.#stepMs) times.push(nowMs - age);
    return times;
  }

  /**
   * Offers an instant. It is kept when it is a full step later than the last
   * one kept (or earlier than the first, while the past is being filled in);
   * instants older than the span, measured from the newest, are let go.
   */
  offer(sample: TrailSample): void {
    const first = this.#samples[0];
    const last = this.#samples[this.#samples.length - 1];
    if (first === undefined || last === undefined) {
      this.#samples = [sample];
    } else if (sample.timeMs >= last.timeMs + this.#stepMs) {
      this.#samples.push(sample);
    } else if (sample.timeMs <= first.timeMs - this.#stepMs) {
      this.#samples.unshift(sample);
    } else {
      return;
    }
    this.#samples.sort((a, b) => a.timeMs - b.timeMs);
    const newest = this.#samples[this.#samples.length - 1]?.timeMs ?? sample.timeMs;
    this.#samples = this.#samples.filter((kept) => kept.timeMs >= newest - this.#spanMs);
  }

  /**
   * True when `timeMs` is so long after the newest instant kept that the
   * history no longer leads up to it: more than two steps. A trail drawn
   * through such a history would join old places to the new one with one long
   * straight piece, so the caller clears it and asks for the past again.
   */
  hasGapBefore(timeMs: number): boolean {
    const last = this.#samples[this.#samples.length - 1];
    return last !== undefined && timeMs > last.timeMs + 2 * this.#stepMs;
  }

  /** Lets every instant go. */
  clear(): void {
    this.#samples = [];
  }

  /** The instants kept, oldest first. */
  get samples(): readonly TrailSample[] {
    return this.#samples;
  }
}

/** The arrays the trails are drawn from: two ends for every piece. */
export interface TrailBuffers {
  /** Earth-fixed kilometres, three numbers per end. */
  readonly positions: Float32Array;
  /** Kilometres a second, three per end: the object's own velocity at the newest end of a trail, zero elsewhere. */
  readonly velocities: Float32Array;
  /** 0 at the object, 1 at the oldest end of a full trail; one number per end. */
  readonly ages: Float32Array;
}

/** Arrays with room for the trails of `objects` objects of `segments` pieces each. */
export function allocateTrailBuffers(objects: number, segments: number): TrailBuffers {
  const ends = objects * (segments + 1) * 2;
  return {
    positions: new Float32Array(ends * 3),
    velocities: new Float32Array(ends * 3),
    ages: new Float32Array(ends),
  };
}

/** How many objects' trails fit in the arrays. */
export function trailCapacity(buffers: TrailBuffers, segments: number): number {
  return Math.floor(buffers.ages.length / ((segments + 1) * 2));
}

/** The newest instant: where every object is now, how it moves, and which are above the observer. */
export interface TrailHead {
  readonly timeMs: number;
  readonly positionsEcefKm: Float32Array;
  readonly velocitiesEcefKmS: Float32Array;
  readonly above: Uint8Array;
}

/**
 * Writes the trails of the objects above the observer: for each, one piece
 * between every two neighbouring instants of the past that are older than
 * the head, and one from the newest of them to the object itself. A piece
 * with an end that was not placed is left out. Returns the number of ends
 * written; the caller draws that many.
 *
 * Throws when the arrays are too small, so a caller cannot draw half the
 * trails without knowing: it allocates larger arrays and packs again.
 */
export function packTrails(
  samples: readonly TrailSample[],
  head: TrailHead,
  spanS: number,
  out: TrailBuffers,
): number {
  const past = samples.filter((sample) => sample.timeMs < head.timeMs);
  const { positions, velocities, ages } = out;
  const spanMs = spanS * 1000;
  const ageOf = (timeMs: number): number =>
    Math.min(1, Math.max(0, (head.timeMs - timeMs) / spanMs));
  let end = 0;
  const write = (
    source: Float32Array,
    at: number,
    age: number,
    velocity: Float32Array | null,
  ): void => {
    positions[end * 3] = source[at] ?? Number.NaN;
    positions[end * 3 + 1] = source[at + 1] ?? Number.NaN;
    positions[end * 3 + 2] = source[at + 2] ?? Number.NaN;
    velocities[end * 3] = velocity === null ? 0 : (velocity[at] ?? 0);
    velocities[end * 3 + 1] = velocity === null ? 0 : (velocity[at + 1] ?? 0);
    velocities[end * 3 + 2] = velocity === null ? 0 : (velocity[at + 2] ?? 0);
    ages[end] = age;
    end++;
  };
  for (let i = 0; i < head.above.length; i++) {
    if (head.above[i] !== 1) continue;
    const at = i * 3;
    if (end + (past.length + 1) * 2 > ages.length) {
      throw new RangeError('The trail arrays are too small for the objects above the observer');
    }
    for (let k = 0; k < past.length; k++) {
      const from = past[k];
      const to = past[k + 1];
      if (from === undefined) continue;
      const fromPlaced = !Number.isNaN(from.positionsEcefKm[at] ?? Number.NaN);
      if (to === undefined) {
        // The newest piece: from the last instant of the past to the object itself.
        if (!fromPlaced || Number.isNaN(head.positionsEcefKm[at] ?? Number.NaN)) continue;
        write(from.positionsEcefKm, at, ageOf(from.timeMs), null);
        write(head.positionsEcefKm, at, 0, head.velocitiesEcefKmS);
      } else {
        if (!fromPlaced || Number.isNaN(to.positionsEcefKm[at] ?? Number.NaN)) continue;
        write(from.positionsEcefKm, at, ageOf(from.timeMs), null);
        write(to.positionsEcefKm, at, ageOf(to.timeMs), null);
      }
    }
  }
  return end;
}
