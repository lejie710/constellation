/**
 * Which of the trajectory file's state vectors become samples.
 *
 * Nothing is chosen by hand: every state vector that meets all the conditions
 * is a sample, at the file's own times, so the samples are spread as evenly
 * as the file itself (one every four minutes).
 *
 * The conditions are those of the measure as amended on 2026-12-03 (see
 * measure.ts): within the window of the element set's epoch, and not later
 * than a listed manoeuvre. The trajectory file's creation time no longer
 * selects anything; its distance from each sample is recorded instead.
 */
import type { EpochMs } from '../../src/core/types.ts';
import { WINDOW_HOURS } from './measure.ts';
import type { OemState } from './oem.ts';

export interface SelectionInput {
  readonly states: readonly OemState[];
  /** Epoch of the element set. */
  readonly epochMs: EpochMs;
  /** First and last times the file declares usable. */
  readonly usableStartMs: EpochMs;
  readonly usableStopMs: EpochMs;
  /** Times of the manoeuvres the file's header lists, and any a person supplied. */
  readonly manoeuvreTimesMs: readonly EpochMs[];
}

/** How many state vectors each condition left, in the order the conditions are applied. */
export interface SelectionCounts {
  readonly statesInFile: number;
  readonly insideUsableSpan: number;
  readonly withinWindowOfEpoch: number;
  readonly removedAsAfterAManoeuvre: number;
  readonly selected: number;
}

export interface Selection {
  readonly samples: readonly OemState[];
  readonly counts: SelectionCounts;
  /** The earliest listed manoeuvre, if any: no sample is later than it. */
  readonly earliestManoeuvreMs: EpochMs | undefined;
}

/** Applies the conditions of the declared measure to the file's state vectors. */
export function selectSamples(input: SelectionInput): Selection {
  const windowMs = WINDOW_HOURS * 3_600_000;
  const earliestManoeuvreMs =
    input.manoeuvreTimesMs.length > 0 ? Math.min(...input.manoeuvreTimesMs) : undefined;

  const usable = input.states.filter(
    (state) => state.timeMs >= input.usableStartMs && state.timeMs <= input.usableStopMs,
  );
  const nearEpoch = usable.filter((state) => Math.abs(state.timeMs - input.epochMs) <= windowMs);
  const samples =
    earliestManoeuvreMs === undefined
      ? nearEpoch
      : nearEpoch.filter((state) => state.timeMs <= earliestManoeuvreMs);

  return {
    samples,
    counts: {
      statesInFile: input.states.length,
      insideUsableSpan: usable.length,
      withinWindowOfEpoch: nearEpoch.length,
      removedAsAfterAManoeuvre: nearEpoch.length - samples.length,
      selected: samples.length,
    },
    earliestManoeuvreMs,
  };
}
