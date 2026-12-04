/**
 * The declared measure of the station comparison, stated once.
 *
 * The figures were fixed before the first measurement. A result outside them
 * is reported as a miss; they are not changed afterwards.
 *
 * One condition was changed, once, and the change is stated wherever the
 * result is shown (see `AMENDMENT` below and docs/decisions.md, decision 42).
 */

/** Every sample must be within this distance of the published trajectory. */
export const TOLERANCE_KM = 10;

/** A sample lies within this long of the element set's epoch. */
export const WINDOW_HOURS = 12;

/**
 * The one change made to the measure after it was declared. The summary
 * writes these figures out; they are evidence of what was known when the
 * rule was changed, so they are fixed here and not computed again.
 */
export const AMENDMENT = {
  /** The day the measure was declared, before any measurement. */
  declaredOn: '2026-12-02',
  /** The day the condition was removed, after the first run. */
  amendedOn: '2026-12-03',
  /** The first run, which gave no sample under the first rule. */
  firstRunOn: '2026-12-02',
  /** Element set epoch minus the trajectory file's creation time on that run, in hours. */
  firstRunEpochMinusCreationHours: 31.5,
  /**
   * The comparison that had been seen before the change: the saved pair of
   * files of evidence/station/can-it-fail.md, which is not a day of the measure.
   */
  seenBefore: { samples: 83, smallestKm: 0.04, largestKm: 1.09 },
} as const;

/** A day needs at least this many samples to count. */
export const MIN_SAMPLES_PER_DAY = 30;

/** The measure needs this many different days. */
export const DAYS_REQUIRED = 3;

/** The measure needs at least this many samples in all. */
export const MIN_SAMPLES_IN_ALL = 90;

/** The amendment in words, one paragraph per entry. Written into the summary as it stands. */
export function amendmentParagraphs(): string[] {
  const a = AMENDMENT;
  return [
    `The measure was declared on ${a.declaredOn}, before any measurement, with one condition more than it has now: each sample also had to lie within ${WINDOW_HOURS} hours of the trajectory file's creation time. That condition assumed that NASA publishes a new file about daily, which had not been checked. On the first run, ${a.firstRunOn}, the file was ${a.firstRunEpochMinusCreationHours} hours older than the element set's epoch, so no time lay inside both windows and the run gave no sample.`,
    `On ${a.amendedOn}, after that run, the condition was removed. A sample must still lie within ${WINDOW_HOURS} hours of the element set's epoch and not after a manoeuvre the file lists, and everything else stands: ${TOLERANCE_KM} km, ${MIN_SAMPLES_PER_DAY} samples on each of ${DAYS_REQUIRED} days, ${MIN_SAMPLES_IN_ALL} in all. The trajectory file's age at each sample is recorded instead and reported for each day.`,
    `What had been seen when the rule was changed: no result of this measure, because the first run gave no sample under the first rule. A comparison outside the measure had been seen, on a saved pair of files: ${a.seenBefore.samples} samples, ${a.seenBefore.smallestKm} to ${a.seenBefore.largestKm} km (\`evidence/station/can-it-fail.md\`).`,
    `What the change costs: a condition of the measure was changed after a first run, and that is said here and wherever the result is shown. Further from its creation time the trajectory file is a longer prediction, so a difference found there says less about the element set and the site's computing alone, and more about the two predictions together.`,
  ];
}

/** What one day's run contributes, as far as the verdict needs it. */
export interface DayForVerdict {
  /** UTC date of the run, `YYYY-MM-DD`. */
  readonly date: string;
  /** SHA-256 of the trajectory file the day used. */
  readonly trajectorySha256: string;
  /** Distance of each sample in kilometres. */
  readonly differencesKm: readonly number[];
  /** Times of the first and the last sample, in milliseconds since 1970; `null` without samples. */
  readonly sampleSpanMs: readonly [number, number] | null;
  /** Reasons, found during the run, why the day cannot count. Empty when there are none. */
  readonly heldBecause: readonly string[];
}

export interface DayVerdict {
  readonly date: string;
  readonly samples: number;
  readonly beyondTolerance: number;
  /** True when the day counts as one of the required days. */
  readonly counted: boolean;
  /** Why the day does not count. Empty when it does. */
  readonly notCountedBecause: readonly string[];
  /** `pass`: every sample within tolerance. `miss`: at least one beyond it. `none`: no sample. */
  readonly result: 'pass' | 'miss' | 'none';
}

export interface MeasureVerdict {
  readonly days: readonly DayVerdict[];
  readonly daysCounted: number;
  readonly samplesCounted: number;
  /** `incomplete` until enough days and samples exist; then `pass` or `miss`. */
  readonly result: 'incomplete' | 'pass' | 'miss';
  /** True when any sample of any day, counted or not, is beyond tolerance. */
  readonly anySampleBeyondTolerance: boolean;
  /** The one-line statement of where the measure stands. */
  readonly statement: string;
}

/**
 * Judges the days in date order. A day counts when it has enough samples,
 * nothing held it during the run, its trajectory file is not one an earlier
 * counted day already used (the same file gives the same sample times, which
 * would be one day's evidence counted twice), and the span of its samples
 * does not overlap the span of an earlier counted day's samples (a file
 * issued again within a day has another checksum and nearly the same hours).
 */
export function judgeMeasure(days: readonly DayForVerdict[]): MeasureVerdict {
  const ordered = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const usedFiles = new Map<string, string>();
  const usedSpans: { readonly date: string; readonly span: readonly [number, number] }[] = [];
  const verdicts: DayVerdict[] = [];

  for (const day of ordered) {
    const samples = day.differencesKm.length;
    const beyondTolerance = day.differencesKm.filter((km) => !(km <= TOLERANCE_KM)).length;
    const reasons = [...day.heldBecause];
    if (samples < MIN_SAMPLES_PER_DAY) {
      reasons.push(`${samples} samples, fewer than the ${MIN_SAMPLES_PER_DAY} a day needs`);
    }
    const earlier = usedFiles.get(day.trajectorySha256);
    if (earlier !== undefined) {
      reasons.push(`the trajectory file is the one already used on ${earlier}`);
    }
    const span = day.sampleSpanMs;
    const sharing =
      span === null
        ? undefined
        : usedSpans.find((used) => span[0] <= used.span[1] && used.span[0] <= span[1]);
    if (sharing !== undefined) {
      reasons.push(`its samples cover hours already covered by the samples of ${sharing.date}`);
    }
    const counted = reasons.length === 0;
    if (counted) {
      usedFiles.set(day.trajectorySha256, day.date);
      if (span !== null) usedSpans.push({ date: day.date, span });
    }
    verdicts.push({
      date: day.date,
      samples,
      beyondTolerance,
      counted,
      notCountedBecause: reasons,
      result: samples === 0 ? 'none' : beyondTolerance === 0 ? 'pass' : 'miss',
    });
  }

  const countedDays = verdicts.filter((day) => day.counted);
  const daysCounted = countedDays.length;
  const samplesCounted = countedDays.reduce((sum, day) => sum + day.samples, 0);
  const anySampleBeyondTolerance = verdicts.some((day) => day.beyondTolerance > 0);
  const missSoFar = countedDays.some((day) => day.result === 'miss');
  const enough = daysCounted >= DAYS_REQUIRED && samplesCounted >= MIN_SAMPLES_IN_ALL;

  let result: MeasureVerdict['result'] = 'incomplete';
  let statement = `${daysCounted} of ${DAYS_REQUIRED} days collected; not yet complete`;
  if (enough) {
    result = missSoFar ? 'miss' : 'pass';
    statement = missSoFar
      ? `${daysCounted} days and ${samplesCounted} samples collected; MISS: at least one sample is beyond ${TOLERANCE_KM} km`
      : `${daysCounted} days and ${samplesCounted} samples collected; PASS: every sample is within ${TOLERANCE_KM} km`;
  } else if (missSoFar) {
    statement += `; a counted day already holds a sample beyond ${TOLERANCE_KM} km, so the measure will be a miss`;
  }
  return {
    days: verdicts,
    daysCounted,
    samplesCounted,
    result,
    anySampleBeyondTolerance,
    statement,
  };
}
