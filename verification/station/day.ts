/**
 * One day of the comparison, computed from the two saved raw files. No
 * network and no clock in here: the same files give the same record, which
 * is what lets a day be computed again later.
 */
import type { ElementSetRow } from '../../src/core/types.ts';
import { compareAtSamples, summarise, type Fault, type Summary } from './compare.ts';
import { elementSetEpochMs, readStationOnlyFile } from './element-set.ts';
import { readHeaderComments, type HeaderEvent } from './header-comments.ts';
import { MIN_SAMPLES_PER_DAY, TOLERANCE_KM, WINDOW_HOURS } from './measure.ts';
import { parseOem, stationFileProblems, stationFileTimes } from './oem.ts';
import type { StationPropagator } from './propagator.ts';
import { selectSamples, type SelectionCounts } from './selection.ts';
import { formatUtc, parseUtc } from './utc.ts';

/** A manoeuvre a person read in a header line the tool did not recognise. */
export interface PersonManoeuvre {
  /** The time of the manoeuvre, as UTC text. */
  readonly timeUtc: string;
  /**
   * Which unrecognised comment line the time was read from: its number in
   * the list the tool prints, counted from 1.
   */
  readonly fromUnrecognisedLine: number;
}

/** What a person who has read the file's header may tell the tool. */
export interface PersonInputs {
  /**
   * Manoeuvres the person read in the header. Each must name an unrecognised
   * comment line of this file: a time that removes samples is accepted only
   * with the line of the file it comes from, never on its own.
   */
  readonly manoeuvres: readonly PersonManoeuvre[];
  /** True when the person has read every unrecognised comment line. */
  readonly acceptComments: boolean;
}

export const NO_PERSON_INPUTS: PersonInputs = { manoeuvres: [], acceptComments: false };

export interface SampleRecord {
  readonly time_utc: string;
  readonly element_set_age_hours: number;
  /** Sample time minus the trajectory file's creation time, in hours. */
  readonly trajectory_file_age_hours: number;
  readonly difference_km: number;
  readonly radial_km: number;
  readonly along_track_km: number;
  readonly cross_track_km: number;
}

/** The part of a day's evidence that is computed from the two raw files. */
export interface DayComputation {
  readonly trajectory_header: {
    readonly creation_date: string;
    readonly usable_start: string;
    readonly usable_stop: string;
    readonly state_vectors: number;
    readonly comments: readonly string[];
    readonly events: readonly {
      readonly line: string;
      readonly name: string;
      readonly time_utc: string;
      readonly delta_v_m_s: number;
      readonly is_manoeuvre: boolean;
    }[];
    readonly manoeuvres_listed: number;
    readonly unrecognised_comments: readonly string[];
  };
  readonly element_set: {
    readonly epoch_utc: string;
    readonly row: ElementSetRow;
  };
  readonly person_inputs: {
    readonly manoeuvres: readonly {
      readonly time_utc: string;
      /** The unrecognised comment line the person read the time from, as printed in the file. */
      readonly read_from_comment: string;
    }[];
    readonly accept_comments: boolean;
  };
  readonly selection: SelectionCounts & {
    readonly earliest_manoeuvre_utc: string | null;
    /** Element set epoch minus the trajectory file's creation time, in hours. */
    readonly epoch_minus_creation_hours: number;
  };
  /** Reasons the day cannot count. Empty when there are none. */
  readonly held_because: readonly string[];
  readonly declared: {
    readonly tolerance_km: number;
    readonly window_hours: number;
    readonly min_samples_per_day: number;
  };
  readonly summary: {
    readonly difference_km: Summary | null;
    readonly radial_km: Summary | null;
    readonly along_track_km: Summary | null;
    readonly cross_track_km: Summary | null;
    readonly element_set_age_hours: Summary | null;
    /** The trajectory file's age at the samples: smallest, median and largest. */
    readonly trajectory_file_age_hours: Summary | null;
  };
  readonly samples_beyond_tolerance: number;
  readonly samples: readonly SampleRecord[];
}

function round6(value: number): number {
  return Number(value.toFixed(6));
}

function roundSummary(summary: Summary | undefined): Summary | null {
  if (!summary) return null;
  return {
    count: summary.count,
    smallest: round6(summary.smallest),
    median: round6(summary.median),
    largest: round6(summary.largest),
  };
}

function eventRecord(event: HeaderEvent): DayComputation['trajectory_header']['events'][number] {
  return {
    line: event.line,
    name: event.name,
    time_utc: formatUtc(event.timeMs),
    delta_v_m_s: event.deltaVMS,
    is_manoeuvre: event.isManoeuvre,
  };
}

/**
 * Computes a day from the text of the trajectory file and of the element-set
 * file. Throws when either file is not what the comparison was written for.
 */
export function computeDay(
  trajectoryText: string,
  elementSetText: string,
  propagator: StationPropagator,
  person: PersonInputs = NO_PERSON_INPUTS,
  fault: Fault = 'none',
): DayComputation {
  const file = parseOem(trajectoryText);
  const problems = stationFileProblems(file);
  if (problems.length > 0) {
    throw new Error(`the trajectory file is not as expected: ${problems.join('; ')}`);
  }
  const times = stationFileTimes(file);
  const comments = readHeaderComments(file.comments, times.usableStartMs, times.usableStopMs);

  const row = readStationOnlyFile(elementSetText);
  const epochMs = elementSetEpochMs(row);

  const listed = comments.events.filter((event) => event.isManoeuvre);
  const personManoeuvres = person.manoeuvres.map((manoeuvre) => {
    const line = comments.unrecognised[manoeuvre.fromUnrecognisedLine - 1];
    if (!Number.isInteger(manoeuvre.fromUnrecognisedLine) || line === undefined) {
      throw new Error(
        `a manoeuvre time must name the unrecognised header line it was read from: this file has ${comments.unrecognised.length} such line(s), and line ${String(manoeuvre.fromUnrecognisedLine)} was named`,
      );
    }
    return { timeMs: parseUtc(manoeuvre.timeUtc), timeUtc: manoeuvre.timeUtc, line };
  });
  const manoeuvreTimesMs = [
    ...listed.map((event) => event.timeMs),
    ...personManoeuvres.map((manoeuvre) => manoeuvre.timeMs),
  ];
  const selection = selectSamples({
    states: file.states,
    epochMs,
    usableStartMs: times.usableStartMs,
    usableStopMs: times.usableStopMs,
    manoeuvreTimesMs,
  });

  const heldBecause: string[] = [];
  if (comments.unrecognised.length > 0 && !person.acceptComments) {
    heldBecause.push(
      `${comments.unrecognised.length} header comment line(s) were not recognised and must be read by a person`,
    );
  }

  const epochMinusCreationHours = (epochMs - times.creationMs) / 3_600_000;
  if (selection.samples.length === 0) {
    heldBecause.push(
      `no state vector meets the conditions: none of the file's usable state vectors lies within ${WINDOW_HOURS} hours of the element set epoch and not later than a listed manoeuvre`,
    );
  }

  const loaded = propagator.load(row);
  if (Math.abs(loaded.epochMs - epochMs) > 0.001) {
    throw new Error('the epoch read here and the epoch read by the propagator differ');
  }
  const differences = compareAtSamples(selection.samples, loaded, epochMs, times.creationMs, fault);
  // The verdict is taken on the values as recorded (to the millimetre), so the
  // evidence file and the verdict can never disagree.
  const samples: SampleRecord[] = differences.map((d) => ({
    time_utc: d.timeText,
    element_set_age_hours: round6(d.elementSetAgeHours),
    trajectory_file_age_hours: round6(d.trajectoryAgeHours),
    difference_km: round6(d.differenceKm),
    radial_km: round6(d.radialKm),
    along_track_km: round6(d.alongTrackKm),
    cross_track_km: round6(d.crossTrackKm),
  }));

  return {
    trajectory_header: {
      creation_date: file.header['CREATION_DATE'] ?? '',
      usable_start: file.metadata['USEABLE_START_TIME'] ?? '',
      usable_stop: file.metadata['USEABLE_STOP_TIME'] ?? '',
      state_vectors: file.states.length,
      comments: file.comments,
      events: comments.events.map(eventRecord),
      manoeuvres_listed: listed.length,
      unrecognised_comments: comments.unrecognised,
    },
    element_set: { epoch_utc: row.EPOCH, row },
    person_inputs: {
      manoeuvres: personManoeuvres.map((manoeuvre) => ({
        time_utc: manoeuvre.timeUtc,
        read_from_comment: manoeuvre.line,
      })),
      accept_comments: person.acceptComments,
    },
    selection: {
      ...selection.counts,
      earliest_manoeuvre_utc:
        selection.earliestManoeuvreMs === undefined
          ? null
          : formatUtc(selection.earliestManoeuvreMs),
      epoch_minus_creation_hours: round6(epochMinusCreationHours),
    },
    held_because: heldBecause,
    declared: {
      tolerance_km: TOLERANCE_KM,
      window_hours: WINDOW_HOURS,
      min_samples_per_day: MIN_SAMPLES_PER_DAY,
    },
    summary: {
      difference_km: roundSummary(summarise(differences.map((d) => d.differenceKm))),
      radial_km: roundSummary(summarise(differences.map((d) => d.radialKm))),
      along_track_km: roundSummary(summarise(differences.map((d) => d.alongTrackKm))),
      cross_track_km: roundSummary(summarise(differences.map((d) => d.crossTrackKm))),
      element_set_age_hours: roundSummary(summarise(differences.map((d) => d.elementSetAgeHours))),
      trajectory_file_age_hours: roundSummary(
        summarise(differences.map((d) => d.trajectoryAgeHours)),
      ),
    },
    samples_beyond_tolerance: samples.filter((s) => !(s.difference_km <= TOLERANCE_KM)).length,
    samples,
  };
}
