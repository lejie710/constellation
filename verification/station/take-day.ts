/**
 * The decisions of one run, apart from the network and the clock.
 *
 * `run.ts` hands this function the real clock, the real requests and the real
 * files. The tests hand it fakes and count the requests, because the rules
 * here are about which request may be made at all:
 *
 *  - the element-set publisher is not asked within the guard's interval of an
 *    earlier request: then no request is made to anyone;
 *  - one run per UTC date: a second run on a date makes no request;
 *  - the trajectory is requested first, and when that request fails or the
 *    file is not what the comparison was written for, the element-set
 *    publisher is not asked;
 *  - each address is requested once, whatever comes back. Nothing is retried.
 */
import type { EpochMs } from '../../src/core/types.ts';
import type { DayComputation } from './day.ts';
import {
  ELEMENT_SET_MIN_INTERVAL_HOURS,
  ELEMENT_SET_URL,
  elementSetGuard,
  TRAJECTORY_URL,
} from './fetch.ts';
import { parseOem, stationFileProblems } from './oem.ts';
import {
  ELEMENT_SET_FILE_NAME,
  RUNS_FOLDER,
  TRAJECTORY_FILE_NAME,
  type DayRecord,
  type FetchRecord,
} from './record.ts';
import { formatUtc, utcDate } from './utc.ts';

/** Everything a run needs from outside itself. */
export interface DayTaking {
  readonly nowMs: EpochMs;
  /** Times of every earlier request to the element-set publisher. */
  readonly earlierElementSetRequestsMs: readonly EpochMs[];
  /** True when a run for this UTC date was already made. */
  readonly runExists: (date: string) => boolean;
  /** One request, saved to `savedAs`; never throws. */
  readonly request: (
    what: string,
    url: string,
    runDate: string,
    savedAs: string,
    requireValidators: boolean,
  ) => Promise<FetchRecord>;
  /** Called as soon as a request has ended, whatever its outcome. */
  readonly recordRequest: (request: FetchRecord) => void;
  /** The text of a file a request saved. */
  readonly readSaved: (savedAs: string) => string;
  /** The comparison itself, from the text of the two saved files. */
  readonly compute: (trajectoryText: string, elementSetText: string) => DayComputation;
}

export type DayOutcome =
  /** The run did not start. No request was made. */
  | { readonly kind: 'refused'; readonly reason: string }
  /** The run made its request or requests. `noResult` says why there is no comparison. */
  | {
      readonly kind: 'finished';
      readonly date: string;
      readonly inputs: DayRecord['inputs'];
      readonly computation: DayComputation | null;
      readonly noResult: string | null;
    };

/**
 * What must be true of the trajectory file before the second publisher is
 * asked: it can be read, and it is the station trajectory the comparison was
 * written for, with header times that can be read. Returns the reason it is
 * not, or `null` when it is.
 */
export function trajectoryProblem(text: string): string | null {
  try {
    const problems = stationFileProblems(parseOem(text));
    return problems.length > 0 ? problems.join('; ') : null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** Takes a day. Makes at most one request to each publisher. */
export async function takeDay(taking: DayTaking): Promise<DayOutcome> {
  const date = utcDate(taking.nowMs);
  const runFolder = `${RUNS_FOLDER}/${date}`;

  const guard = elementSetGuard(taking.nowMs, taking.earlierElementSetRequestsMs);
  if (!guard.allowed) {
    return {
      kind: 'refused',
      reason: `the element-set publisher was asked less than ${ELEMENT_SET_MIN_INTERVAL_HOURS} hours ago. Not before ${formatUtc(guard.allowedFromMs ?? taking.nowMs)}.`,
    };
  }
  if (taking.runExists(date)) {
    return {
      kind: 'refused',
      reason: `a run for ${date} (UTC) already exists. One run per UTC date; to compute it again from its saved files use --recompute ${date}.`,
    };
  }

  const finished = (
    inputs: DayRecord['inputs'],
    computation: DayComputation | null,
    noResult: string | null,
  ): DayOutcome => ({ kind: 'finished', date, inputs, computation, noResult });

  const trajectorySavedAs = `${runFolder}/${TRAJECTORY_FILE_NAME}`;
  const trajectory = await taking.request(
    'NASA ISS trajectory (CCSDS OEM, J2000)',
    TRAJECTORY_URL,
    date,
    trajectorySavedAs,
    true,
  );
  taking.recordRequest(trajectory);
  if (!trajectory.ok) {
    return finished(
      { trajectory, element_set: null },
      null,
      `the trajectory request failed (${trajectory.problem}); the element-set publisher was not asked`,
    );
  }
  // Read the file before asking the second publisher: a file that is not
  // what the comparison was written for ends the run here.
  const trajectoryText = taking.readSaved(trajectorySavedAs);
  const problem = trajectoryProblem(trajectoryText);
  if (problem !== null) {
    return finished(
      { trajectory, element_set: null },
      null,
      `the trajectory file is not as expected (${problem}); the element-set publisher was not asked`,
    );
  }

  const elementSetSavedAs = `${runFolder}/${ELEMENT_SET_FILE_NAME}`;
  const elementSet = await taking.request(
    'Standard element set for catalogue number 25544 (CSV)',
    ELEMENT_SET_URL,
    date,
    elementSetSavedAs,
    false,
  );
  taking.recordRequest(elementSet);
  const inputs = { trajectory, element_set: elementSet };
  if (!elementSet.ok) {
    return finished(
      inputs,
      null,
      `the element-set request failed (${elementSet.problem}); not retried`,
    );
  }
  try {
    return finished(
      inputs,
      taking.compute(trajectoryText, taking.readSaved(elementSetSavedAs)),
      null,
    );
  } catch (error) {
    return finished(inputs, null, error instanceof Error ? error.message : String(error));
  }
}
