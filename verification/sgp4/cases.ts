/**
 * The published verification cases of the orbit model, run through the code
 * the site uses.
 *
 * Reference: Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack
 * Report #3", AIAA 2006-6753. Two files of its code archive are kept in
 * `reference/`, with the record of their download in `reference/source.json`:
 *
 * - `SGP4-VER.TLE`: 33 element sets. After each second line come three
 *   numbers: the start, the stop and the step of that case's test, in minutes
 *   from the element set's epoch.
 * - `tforverf.out`: what the paper's FORTRAN test program wrote for them, in
 *   its verification mode, with the WGS 72 constants and operation mode `a`.
 *   For each case a line `<catalogue number> xx`, then one line per time:
 *   minutes from the epoch, position in km, velocity in km/s, in TEME, then
 *   (after the first line) orbital elements and a date that are not used here.
 *
 * How the reference program chose its times (its source, `TESTFOR.FOR`, was
 * read for this and is not kept): it always writes the state at the epoch,
 * then steps from the start to the stop, and it leaves the loop at the first
 * time at which the model reports an error, writing nothing for that time.
 * So a case whose listing ends before its stop time is a case the reference
 * ended in an error, and the first time it did not list is where the error
 * was. {@link scheduledTimes} rebuilds that sequence.
 *
 * Nothing here computes an orbit. The site's column goes through
 * `parseElementsCsv`, `buildRecord` and `propagateTeme` of `src/orbit`, the
 * functions the worker calls; the second column goes through the library's
 * own two-line reader, for comparison only.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { json2satrec, sgp4, twoline2satrec, type OMMJsonObject } from 'satellite.js';
import { MS_PER_MINUTE } from '../../src/core/time.ts';
import { ELEMENT_SET_COLUMNS, type ElementSetRow } from '../../src/core/types.ts';
import { parseElementsCsv } from '../../src/orbit/elements-csv.ts';
import { propagateTeme } from '../../src/orbit/propagate.ts';
import { buildRecord, OPERATION_MODE } from '../../src/orbit/record.ts';
import { elementSetRowToCsvLine, tleToElementSetRow } from './tle-to-omm.ts';

/** The approved tolerance on position: within this many metres of the published value. */
export const POSITION_TOLERANCE_M = 1;
/** The approved tolerance on velocity: within this many millimetres a second. */
export const VELOCITY_TOLERANCE_MM_S = 1;

const HERE = import.meta.dirname;
export const REFERENCE_DIR = resolve(HERE, 'reference');
export const REPOSITORY_ROOT = resolve(HERE, '../..');

/** One element set of the verification file. */
export interface VerificationCase {
  /** Position in the file, from 1. Two cases share a catalogue number, so this is the identity. */
  readonly index: number;
  readonly catalogueNumber: number;
  /** The comment lines above the element set, as the authors wrote them. */
  readonly description: string;
  readonly line1: string;
  /** The second line without the three test numbers. */
  readonly line2: string;
  readonly startMin: number;
  readonly stopMin: number;
  readonly stepMin: number;
}

/** One line of the expected output. */
export interface ExpectedState {
  readonly minutesSinceEpoch: number;
  /** km, TEME. */
  readonly position: readonly [number, number, number];
  /** km/s, TEME. */
  readonly velocity: readonly [number, number, number];
}

export interface ExpectedCase {
  readonly catalogueNumber: number;
  readonly states: readonly ExpectedState[];
}

/** Reads `SGP4-VER.TLE`. */
export function parseVerificationElementSets(text: string): VerificationCase[] {
  const cases: VerificationCase[] = [];
  let comments: string[] = [];
  let line1: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('#')) {
      comments.push(line.replace(/^#+/, '').replace(/#+/g, ' ').replace(/\s+/g, ' ').trim());
    } else if (line.startsWith('1 ')) {
      line1 = line;
    } else if (line.startsWith('2 ') && line1 !== null) {
      const numbers = line.slice(69).trim().split(/\s+/).map(Number);
      const [startMin, stopMin, stepMin] = numbers;
      if (
        numbers.length !== 3 ||
        startMin === undefined ||
        stopMin === undefined ||
        stepMin === undefined ||
        numbers.some((n) => !Number.isFinite(n))
      ) {
        throw new Error(`No start, stop and step after the second line: "${line}"`);
      }
      cases.push({
        index: cases.length + 1,
        catalogueNumber: Number(line.slice(2, 7)),
        description: comments.filter((c) => c !== '' && !/^-+ .* -+$/.test(c)).join('; '),
        line1,
        line2: line.slice(0, 69),
        startMin,
        stopMin,
        stepMin,
      });
      comments = [];
      line1 = null;
    } else if (line.trim() !== '') {
      throw new Error(`Unexpected line in the verification element sets: "${line}"`);
    }
  }
  return cases;
}

/** Reads `tforverf.out`. */
export function parseExpectedOutput(text: string): ExpectedCase[] {
  const cases: { catalogueNumber: number; states: ExpectedState[] }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const tokens = line.trim().split(/\s+/);
    if (tokens.length === 1 && tokens[0] === '') continue;
    if (tokens.length === 2 && tokens[1] === 'xx') {
      cases.push({ catalogueNumber: Number(tokens[0]), states: [] });
      continue;
    }
    const numbers = tokens.slice(0, 7).map(Number);
    const current = cases.at(-1);
    if (current === undefined || numbers.length !== 7 || numbers.some((n) => !Number.isFinite(n))) {
      throw new Error(`Unexpected line in the expected output: "${line}"`);
    }
    const [t, x, y, z, vx, vy, vz] = numbers as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    current.states.push({ minutesSinceEpoch: t, position: [x, y, z], velocity: [vx, vy, vz] });
  }
  return cases;
}

/**
 * The times, in minutes from the epoch, at which the reference program
 * evaluates a case when no error stops it: the epoch, then from the start to
 * the stop by the step, the last step shortened to end on the stop. When the
 * start is the epoch it is not evaluated twice.
 */
export function scheduledTimes(testCase: VerificationCase): number[] {
  const times = [0];
  let t = testCase.startMin;
  if (Math.abs(t) > 1e-8) t -= testCase.stepMin;
  while (t < testCase.stopMin) {
    t += testCase.stepMin;
    if (t > testCase.stopMin) t = testCase.stopMin;
    times.push(t);
  }
  return times;
}

/** A state, or the model's error number. */
export type Outcome =
  | {
      readonly ok: true;
      readonly position: readonly [number, number, number];
      readonly velocity: readonly [number, number, number];
    }
  | { readonly ok: false; readonly modelError: number | null; readonly detail: string };

/** Something that turns a case into a function from minutes since the epoch to an outcome. */
export type CodePath = (testCase: VerificationCase) => (minutesSinceEpoch: number) => Outcome;

/** The CSV text the site would be given for one case: the published header and one row. */
export function caseAsElementsCsv(testCase: VerificationCase): string {
  const row: ElementSetRow = tleToElementSetRow(testCase.line1, testCase.line2);
  return `${ELEMENT_SET_COLUMNS.join(',')}\n${elementSetRowToCsvLine(row, ELEMENT_SET_COLUMNS)}\n`;
}

/**
 * The site's code path: the case as CSV text, through the site's reader, its
 * record builder and its propagation function. The instant given to the site
 * is the record's epoch plus the minutes of the case, in milliseconds, which
 * is how the site itself arrives at the model's time argument.
 */
export const siteCodePath: CodePath = (testCase) => {
  const parsed = parseElementsCsv(caseAsElementsCsv(testCase));
  const row = parsed.rows[0];
  if (row === undefined || parsed.rows.length !== 1) {
    throw new Error(`Case ${String(testCase.index)} did not become one row`);
  }
  const built = buildRecord(row);
  if (!built.ok) {
    const failure: Outcome =
      built.reason === 'model_error'
        ? {
            ok: false,
            modelError: built.modelError,
            detail: 'the model reports an error at the epoch, when the record is built',
          }
        : { ok: false, modelError: null, detail: built.detail };
    return () => failure;
  }
  const record = built.record;
  return (minutesSinceEpoch) => {
    const state = propagateTeme(record, record.epochMs + minutesSinceEpoch * MS_PER_MINUTE);
    if (!state.ok) return { ok: false, modelError: state.modelError, detail: state.reason };
    return {
      ok: true,
      position: [state.position.x, state.position.y, state.position.z],
      velocity: [state.velocity.x, state.velocity.y, state.velocity.z],
    };
  };
};

/**
 * The library's own path for two-line element sets, called directly with the
 * minutes of the case. The library fixes this path to operation mode `i`.
 */
export const libraryTwoLinePath: CodePath = (testCase) => {
  const satrec = twoline2satrec(testCase.line1, testCase.line2);
  return (minutesSinceEpoch) => {
    const state = sgp4(satrec, minutesSinceEpoch);
    if (state === null) return { ok: false, modelError: satrec.error, detail: 'model error' };
    return {
      ok: true,
      position: [state.position.x, state.position.y, state.position.z],
      velocity: [state.velocity.x, state.velocity.y, state.velocity.z],
    };
  };
};

/**
 * The library's reader of the CSV fields, in operation mode `i`, called
 * directly. It differs from the site's path in the operation mode and in
 * nothing else that matters to the model, so a case that passes on the
 * site's path and misses here misses because of the mode.
 */
export const libraryFieldsModeIPath: CodePath = (testCase) => {
  const row = tleToElementSetRow(testCase.line1, testCase.line2);
  const satrec = json2satrec({ ...row } as unknown as OMMJsonObject, 'i');
  return (minutesSinceEpoch) => {
    const state = sgp4(satrec, minutesSinceEpoch);
    if (state === null) return { ok: false, modelError: satrec.error, detail: 'model error' };
    return {
      ok: true,
      position: [state.position.x, state.position.y, state.position.z],
      velocity: [state.velocity.x, state.velocity.y, state.velocity.z],
    };
  };
};

/** The operation mode of each code path, for the report. */
export const CODE_PATH_MODES = {
  site: OPERATION_MODE,
  library_two_line: 'i',
  library_fields_mode_i: 'i',
} as const;

/** What one code path made of one case. */
export interface CaseResult {
  readonly index: number;
  readonly catalogueNumber: number;
  readonly description: string;
  /** Times the reference lists for this case. */
  readonly timesListed: number;
  /** Listed times at which this code gave a state, which was then compared. */
  readonly timesCompared: number;
  /** Listed times at which this code gave an error where the reference lists a state. */
  readonly errorsWhereStateListed: number;
  /** The model's error number at the first such time, if any. */
  readonly errorNumberWhereStateListed: number | null;
  /** Largest distance between computed and published position over the compared times, in metres. */
  readonly maxPositionDifferenceM: number | null;
  /** Largest difference between computed and published velocity, in millimetres a second. */
  readonly maxVelocityDifferenceMmS: number | null;
  /** True when the reference's listing stops before the case's stop time. */
  readonly referenceEndsInError: boolean;
  /** The first time the reference would have listed and did not, in minutes. */
  readonly referenceErrorAtMin: number | null;
  /** The model's error number this code gives at that time; `null` when it gives a state there. */
  readonly errorNumberAtReferenceError: number | null;
  /** True when the reference ends in an error and this code gives an error at the same time. */
  readonly endsInErrorAsReference: boolean | null;
  readonly withinPositionTolerance: boolean;
  readonly withinVelocityTolerance: boolean;
  /** The case passes: every listed time compared and within both tolerances, and an error where the reference has one. */
  readonly pass: boolean;
}

function distance(a: readonly [number, number, number], b: readonly [number, number, number]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Runs one case through one code path and judges it against the approved tolerance. */
export function runCase(
  testCase: VerificationCase,
  expected: ExpectedCase,
  codePath: CodePath,
): CaseResult {
  if (expected.catalogueNumber !== testCase.catalogueNumber) {
    throw new Error(
      `Case ${String(testCase.index)} is object ${String(testCase.catalogueNumber)}, the expected output has ${String(expected.catalogueNumber)}`,
    );
  }
  const schedule = scheduledTimes(testCase);
  if (expected.states.length > schedule.length) {
    throw new Error(`Case ${String(testCase.index)} lists more times than its schedule has`);
  }
  expected.states.forEach((state, i) => {
    // The reference prints its times to eight decimals.
    if (Math.abs(state.minutesSinceEpoch - (schedule[i] ?? NaN)) > 1e-7) {
      throw new Error(
        `Case ${String(testCase.index)}: listed time ${String(state.minutesSinceEpoch)} is not scheduled time ${String(schedule[i])}`,
      );
    }
  });

  const at = codePath(testCase);
  let timesCompared = 0;
  let errorsWhereStateListed = 0;
  let errorNumberWhereStateListed: number | null = null;
  let maxPositionKm = 0;
  let maxVelocityKmS = 0;
  for (const state of expected.states) {
    const outcome = at(state.minutesSinceEpoch);
    if (!outcome.ok) {
      if (errorsWhereStateListed === 0) errorNumberWhereStateListed = outcome.modelError;
      errorsWhereStateListed++;
      continue;
    }
    timesCompared++;
    maxPositionKm = Math.max(maxPositionKm, distance(outcome.position, state.position));
    maxVelocityKmS = Math.max(maxVelocityKmS, distance(outcome.velocity, state.velocity));
  }

  const referenceEndsInError = expected.states.length < schedule.length;
  const referenceErrorAtMin = referenceEndsInError
    ? (schedule[expected.states.length] ?? null)
    : null;
  let errorNumberAtReferenceError: number | null = null;
  let endsInErrorAsReference: boolean | null = null;
  if (referenceErrorAtMin !== null) {
    const outcome = at(referenceErrorAtMin);
    endsInErrorAsReference = !outcome.ok;
    errorNumberAtReferenceError = outcome.ok ? null : outcome.modelError;
  }

  const maxPositionDifferenceM = timesCompared === 0 ? null : maxPositionKm * 1000;
  const maxVelocityDifferenceMmS = timesCompared === 0 ? null : maxVelocityKmS * 1e6;
  const withinPositionTolerance =
    maxPositionDifferenceM === null || maxPositionDifferenceM <= POSITION_TOLERANCE_M;
  const withinVelocityTolerance =
    maxVelocityDifferenceMmS === null || maxVelocityDifferenceMmS <= VELOCITY_TOLERANCE_MM_S;
  return {
    index: testCase.index,
    catalogueNumber: testCase.catalogueNumber,
    description: testCase.description,
    timesListed: expected.states.length,
    timesCompared,
    errorsWhereStateListed,
    errorNumberWhereStateListed,
    maxPositionDifferenceM,
    maxVelocityDifferenceMmS,
    referenceEndsInError,
    referenceErrorAtMin,
    errorNumberAtReferenceError,
    endsInErrorAsReference,
    withinPositionTolerance,
    withinVelocityTolerance,
    pass:
      errorsWhereStateListed === 0 &&
      withinPositionTolerance &&
      withinVelocityTolerance &&
      endsInErrorAsReference !== false,
  };
}

/** A reference file as found on disk, checked against the record of its download. */
export interface ReferenceFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
  /**
   * `as_downloaded`: the bytes are those taken from the archive.
   * `line_endings_converted`: the only difference is that each carriage
   * return and line feed has become a line feed, which a version-control
   * system does to text files; the content is the same.
   */
  readonly form: 'as_downloaded' | 'line_endings_converted';
  readonly text: string;
}

interface SourceRecord {
  readonly citation: string;
  readonly archive: {
    readonly url: string;
    readonly retrieved_utc: string;
    readonly sha256: string;
  };
  readonly files: readonly {
    readonly path: string;
    readonly member: string;
    readonly sha256: string;
    readonly sha256_with_lf_line_endings: string;
  }[];
}

export function readSourceRecord(): SourceRecord {
  return JSON.parse(readFileSync(resolve(REFERENCE_DIR, 'source.json'), 'utf8')) as SourceRecord;
}

/**
 * Reads a reference file and refuses it unless its SHA-256 is the one
 * recorded when it was taken from the archive, or the one of the same
 * content with line feeds as line endings.
 */
export function readReferenceFile(name: string): ReferenceFile {
  const entry = readSourceRecord().files.find((file) => file.path === name);
  if (entry === undefined) throw new Error(`${name} is not in reference/source.json`);
  const bytes = readFileSync(resolve(REFERENCE_DIR, name));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  let form: ReferenceFile['form'];
  if (sha256 === entry.sha256) form = 'as_downloaded';
  else if (sha256 === entry.sha256_with_lf_line_endings) form = 'line_endings_converted';
  else throw new Error(`${name} is not the file that was downloaded: SHA-256 ${sha256}`);
  return { path: name, bytes: bytes.length, sha256, form, text: bytes.toString('latin1') };
}

/** Everything one run of the verification produces. */
export interface VerificationRun {
  readonly referenceFiles: readonly Omit<ReferenceFile, 'text'>[];
  readonly site: readonly CaseResult[];
  readonly libraryTwoLine: readonly CaseResult[];
  readonly libraryFieldsModeI: readonly CaseResult[];
}

/** Runs every case at every listed time through both code paths. */
export function runVerification(): VerificationRun {
  const elementSets = readReferenceFile('SGP4-VER.TLE');
  const expectedOutput = readReferenceFile('tforverf.out');
  const cases = parseVerificationElementSets(elementSets.text);
  const expected = parseExpectedOutput(expectedOutput.text);
  if (cases.length !== expected.length) {
    throw new Error(
      `${String(cases.length)} element sets but ${String(expected.length)} expected cases`,
    );
  }
  const run = (codePath: CodePath) =>
    cases.map((testCase, i) => {
      const expectedCase = expected[i];
      if (expectedCase === undefined) throw new Error('unreachable');
      return runCase(testCase, expectedCase, codePath);
    });
  return {
    referenceFiles: [elementSets, expectedOutput].map(({ path, bytes, sha256, form }) => ({
      path,
      bytes,
      sha256,
      form,
    })),
    site: run(siteCodePath),
    libraryTwoLine: run(libraryTwoLinePath),
    libraryFieldsModeI: run(libraryFieldsModeIPath),
  };
}

/** The counts the documentation quotes. */
export interface Totals {
  readonly cases: number;
  readonly passed: number;
  readonly missed: number;
  readonly timesListed: number;
  readonly timesCompared: number;
  readonly casesTheReferenceEndsInError: number;
  readonly ofThoseEndingInErrorHere: number;
  readonly missedCases: readonly number[];
}

export function totalsOf(results: readonly CaseResult[]): Totals {
  const sum = (pick: (r: CaseResult) => number) => results.reduce((n, r) => n + pick(r), 0);
  return {
    cases: results.length,
    passed: results.filter((r) => r.pass).length,
    missed: results.filter((r) => !r.pass).length,
    timesListed: sum((r) => r.timesListed),
    timesCompared: sum((r) => r.timesCompared),
    casesTheReferenceEndsInError: results.filter((r) => r.referenceEndsInError).length,
    ofThoseEndingInErrorHere: results.filter((r) => r.endsInErrorAsReference === true).length,
    missedCases: results.filter((r) => !r.pass).map((r) => r.index),
  };
}
