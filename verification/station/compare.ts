/**
 * The comparison itself: at each sample time, the station's position from the
 * element set, brought into the trajectory file's frame, minus the position
 * the file gives.
 */
import type { EpochMs, Vector3 } from '../../src/core/types.ts';
import { temeToJ2000 } from './frames.ts';
import type { OemState } from './oem.ts';
import type { LoadedElementSet } from './propagator.ts';
import { cross, dot, length, subtract, unit } from './vector.ts';

/**
 * A deliberate fault, used only to show that the comparison can fail.
 *  - `skip_frame_conversion`: the orbit model's frame is treated as the file's frame.
 *  - `clock_plus_2_s`: the orbit model is asked for a time two seconds late.
 */
export type Fault = 'none' | 'skip_frame_conversion' | 'clock_plus_2_s';

export interface SampleDifference {
  readonly timeText: string;
  readonly timeMs: EpochMs;
  /** Sample time minus the element set's epoch, in hours. Negative before the epoch. */
  readonly elementSetAgeHours: number;
  /**
   * Sample time minus the trajectory file's creation time, in hours: how far
   * ahead of its making the file is predicting at this sample. Negative for a
   * sample before the file was made.
   */
  readonly trajectoryAgeHours: number;
  /** Distance between the computed and the published position. */
  readonly differenceKm: number;
  /** The same difference along the published position vector (outward positive). */
  readonly radialKm: number;
  /** Along the direction of travel (ahead positive). */
  readonly alongTrackKm: number;
  /** Along the orbit's normal (the direction of position cross velocity). */
  readonly crossTrackKm: number;
}

/** Computed minus published, split along the published orbit's own axes. */
export function splitDifference(
  differenceKm: Vector3,
  publishedPositionKm: Vector3,
  publishedVelocityKmS: Vector3,
): { radialKm: number; alongTrackKm: number; crossTrackKm: number } {
  const radial = unit(publishedPositionKm);
  const normal = unit(cross(publishedPositionKm, publishedVelocityKmS));
  const along = cross(normal, radial);
  return {
    radialKm: dot(differenceKm, radial),
    alongTrackKm: dot(differenceKm, along),
    crossTrackKm: dot(differenceKm, normal),
  };
}

/** Compares the element set with the published state vectors at the samples' own times. */
export function compareAtSamples(
  samples: readonly OemState[],
  elementSet: LoadedElementSet,
  epochMs: EpochMs,
  creationMs: EpochMs,
  fault: Fault = 'none',
): SampleDifference[] {
  return samples.map((sample) => {
    const askedMs = fault === 'clock_plus_2_s' ? sample.timeMs + 2000 : sample.timeMs;
    const temeKm = elementSet.positionTemeKm(askedMs);
    const computedKm =
      fault === 'skip_frame_conversion' ? temeKm : temeToJ2000(temeKm, sample.timeMs);
    const differenceKm = subtract(computedKm, sample.positionKm);
    return {
      timeText: sample.timeText,
      timeMs: sample.timeMs,
      elementSetAgeHours: (sample.timeMs - epochMs) / 3_600_000,
      trajectoryAgeHours: (sample.timeMs - creationMs) / 3_600_000,
      differenceKm: length(differenceKm),
      ...splitDifference(differenceKm, sample.positionKm, sample.velocityKmS),
    };
  });
}

export interface Summary {
  readonly count: number;
  readonly smallest: number;
  readonly median: number;
  readonly largest: number;
}

/** Count, smallest, median and largest of a list of numbers. Undefined for an empty list. */
export function summarise(values: readonly number[]): Summary | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? Number.NaN;
  const lower = sorted[middle - 1] ?? Number.NaN;
  return {
    count: sorted.length,
    smallest: sorted[0] ?? Number.NaN,
    median: sorted.length % 2 === 1 ? upper : (lower + upper) / 2,
    largest: sorted[sorted.length - 1] ?? Number.NaN,
  };
}
