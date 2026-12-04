/**
 * The contract between the page and the propagation worker: the message
 * types and the one table of numbers that travels inside them.
 *
 * The worker owns the element sets and the orbit model. The page sends it the
 * element-set text, an observer and an instant; the worker answers with where
 * every object is at that instant. Large arrays are transferred, not copied,
 * and all of them are indexed the same way: entry `i` belongs to the object
 * whose catalogue number is `noradIds[i]` in the last `loaded` message.
 */
import type { JoinCounts } from '../core/refresh.ts';
import type { EpochMs, Observer } from '../core/types.ts';

/** Why an element set could not be used or an object could not be placed. */
export type OrbitFailure =
  /** The row could not be read as an element set. */
  | 'unreadable'
  /** The orbit model returned an error for this instant. */
  | 'model_error'
  /** The computed position is below the surface or the orbit has decayed. */
  | 'decayed'
  /** The file held an earlier row with the same catalogue number; the earlier row is used. */
  | 'duplicate'
  /**
   * The object is not in the element sets now in use: a refresh no longer
   * holds it, or holds an element set for it that cannot be used.
   */
  | 'withdrawn';

/**
 * The number that stands for each {@link OrbitFailure} in the `failure` array
 * of a `frame` response. 0 means the object was placed.
 */
export const FAILURE_CODE = {
  none: 0,
  unreadable: 1,
  model_error: 2,
  decayed: 3,
  duplicate: 4,
  withdrawn: 5,
} as const satisfies Record<OrbitFailure | 'none', number>;

/** One pass of an object over the observer, as `passes.ts` finds it. */
export interface PassTimes {
  /**
   * The first whole second at which the object is above the horizon rule;
   * `null` when the object is above now and its rise lies further back than
   * the search looks.
   */
  readonly riseMs: EpochMs | null;
  /**
   * The first whole second at which it is no longer above; `null` when it
   * does not set within the search.
   */
  readonly setMs: EpochMs | null;
  /**
   * The whole second of its highest point between the two. For a pass that is
   * under way this can be earlier than the time asked about: the object then
   * has already been at its highest, and a page says "reached", not "will reach".
   */
  readonly culminationMs: EpochMs;
  /** Its elevation in degrees at that second. */
  readonly maxElevationDeg: number;
  /** Compass direction in degrees at the rise; `null` with `riseMs`. */
  readonly riseAzimuthDeg: number | null;
  /** Compass direction in degrees at the set; `null` with `setMs`. */
  readonly setAzimuthDeg: number | null;
  /** True when the object was already above at the start of the search. */
  readonly underWay: boolean;
}

/** The answer to a search for the next pass. */
export type PassSearchResult =
  | { readonly found: true; readonly pass: PassTimes }
  | {
      readonly found: false;
      /**
       * `none_within_horizon`: the object does not come above the rule before
       * `searchedUntilMs`. `not_placeable`: the object cannot be placed at the
       * start of the search. `unknown_object`: no usable element set has that
       * catalogue number.
       */
      readonly reason: 'none_within_horizon' | 'not_placeable' | 'unknown_object';
      readonly searchedUntilMs: EpochMs;
    };

/** Page to worker. */
export type OrbitRequest =
  /** Replace the element sets with the rows of an element-set CSV text. */
  | { readonly type: 'load'; readonly elementsCsv: string }
  /**
   * The same, from the element sets written column by column: the text of
   * `elements.orbit.txt`, which holds the columns an orbit is computed from.
   * The worker rebuilds the CSV text, with the columns the file does not
   * hold left empty, and reads it with the same reader. The answer is a
   * `loaded` message, the same as from `elements.csv`.
   */
  | { readonly type: 'loadColumns'; readonly elementColumns: string }
  /**
   * Replace the element sets of the objects already loaded with newer ones,
   * from an element-set CSV text that holds one row per catalogue number.
   * The objects keep their places in every array: an object the text has no
   * usable row for is from then on not placed, with the failure
   * `withdrawn`, and a row for an object that was not loaded is counted and
   * not used. The answer is a `reloaded` message.
   */
  | { readonly type: 'reload'; readonly elementsCsv: string }
  /** Change the place the sky is observed from. */
  | { readonly type: 'observer'; readonly observer: Observer }
  /** Compute every object for this instant. */
  | { readonly type: 'frame'; readonly timeMs: EpochMs }
  /**
   * Compute one object's path, for drawing its orbit: `steps` equal intervals
   * of time from `startMs`, so `steps + 1` positions, both ends included.
   */
  | {
      readonly type: 'path';
      readonly noradId: number;
      readonly startMs: EpochMs;
      readonly durationS: number;
      readonly steps: number;
    }
  /** Find one object's next pass over the observer, from `fromMs`. */
  | { readonly type: 'pass'; readonly noradId: number; readonly fromMs: EpochMs };

/** Worker to page. */
export type OrbitResponse =
  | {
      readonly type: 'loaded';
      /** Catalogue number of each usable object; fixes the index of every later array. */
      readonly noradIds: Uint32Array;
      /** Epoch of each element set, milliseconds since 1970 in UTC. */
      readonly epochsMs: Float64Array;
      /** Rows that were read but cannot be used, with the reason. `noradId` is 0 when the row's number could not be read. */
      readonly rejected: readonly { readonly noradId: number; readonly reason: OrbitFailure }[];
      /** Lines of the file that did not have the seventeen fields, by line number. */
      readonly malformedLines: readonly number[];
    }
  | {
      readonly type: 'reloaded';
      /** What the join of the newer element sets to the loaded objects counted. */
      readonly counts: JoinCounts;
    }
  | {
      readonly type: 'frame';
      readonly timeMs: EpochMs;
      /** Earth-fixed positions in kilometres: x, y, z for object 0, then object 1, and so on. NaN where not placed. */
      readonly positionsEcefKm: Float32Array;
      /** Earth-fixed velocities in kilometres a second, relative to the turning Earth, laid out like the positions. */
      readonly velocitiesEcefKmS: Float32Array;
      /** Angle above the observer's horizon in degrees; NaN where the object could not be placed. */
      readonly elevationDeg: Float32Array;
      /** Compass direction from the observer in degrees clockwise from north; NaN where not placed. */
      readonly azimuthDeg: Float32Array;
      /** Distance from the observer in kilometres; NaN where the object could not be placed. */
      readonly rangeKm: Float32Array;
      /** Height above the ellipsoid in kilometres; NaN where not placed. */
      readonly altitudeKm: Float32Array;
      /** 1 where the object was placed at this instant, 0 where it was not. */
      readonly placed: Uint8Array;
      /**
       * 1 where the object is above the horizon rule. Decided in the worker
       * from the elevation in double precision, so that the rule is applied
       * once and the single-precision copy above is never compared with it.
       */
      readonly above: Uint8Array;
      /** Why an object was not placed: a value of {@link FAILURE_CODE}; 0 where it was placed. */
      readonly failure: Uint8Array;
      /** How many objects were placed. */
      readonly placedCount: number;
      /** How many objects are above the horizon rule. */
      readonly aboveCount: number;
      /** How many placed objects have an element set dated after `timeMs`. */
      readonly futureEpochCount: number;
    }
  | {
      readonly type: 'path';
      readonly noradId: number;
      /** Earth-fixed positions in kilometres along the path, three numbers per position, `steps + 1` positions; NaN where a position could not be computed. */
      readonly positionsEcefKm: Float32Array;
    }
  | { readonly type: 'pass'; readonly noradId: number; readonly result: PassSearchResult }
  | { readonly type: 'error'; readonly message: string };
