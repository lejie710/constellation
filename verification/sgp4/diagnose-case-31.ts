/**
 * Diagnosis of the one case that misses: case 31 of the verification file,
 * object 33334. Writes `evidence/orbit-model/case-31-diagnosis.json`.
 *
 * Run from the repository root: `node verification/sgp4/diagnose-case-31.ts`
 *
 * The reference lists one state for this case, at the epoch. The site's code
 * gives no state there: the model reports error 3 (the eccentricity after
 * the periodic terms is outside 0 to 1), and the orbit library returns
 * nothing once the model has reported an error.
 *
 * Two explanations of the listed state are tested, and the script reports
 * what it finds for each:
 *
 * 1. The listed state is what the model computes when it carries on after
 *    reporting error 3. The reference program is written that way (its
 *    FORTRAN sets the error number and continues, and its test program
 *    writes the epoch line before it looks at the error number), while the
 *    library stops. Tested on a temporary copy of the installed library, made
 *    outside the repository, from which the one statement that stops the
 *    model at error 3 is taken out; the copy is deleted afterwards. Nothing
 *    the site runs is changed, and the altered copy is used for nothing else.
 * 2. The listed state is not a state of this object at all, but the numbers
 *    left in the reference program's output variables by the case before it.
 *    Tested by comparing the line with the last line listed for case 30.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  parseExpectedOutput,
  parseVerificationElementSets,
  readReferenceFile,
  REPOSITORY_ROOT,
  siteCodePath,
} from './cases.ts';
import { tleToElementSetRow } from './tle-to-omm.ts';

const COMMAND = 'node verification/sgp4/diagnose-case-31.ts';
const CASE_INDEX = 31;

const STOPPING_STATEMENT = `            satrec.error = SatRecError.PerturbedEccentricityOutOfRange;
            //  sgp4fix add return
            return null;`;
const CONTINUING_STATEMENT = `            satrec.error = SatRecError.PerturbedEccentricityOutOfRange;`;

interface State {
  readonly position: { x: number; y: number; z: number };
  readonly velocity: { x: number; y: number; z: number };
}
interface AlteredLibrary {
  json2satrec(fields: Record<string, string>, mode: string): { error: number };
  sgp4(record: { error: number }, minutes: number): State | null;
}

const cases = parseVerificationElementSets(readReferenceFile('SGP4-VER.TLE').text);
const expected = parseExpectedOutput(readReferenceFile('tforverf.out').text);
const testCase = cases[CASE_INDEX - 1];
const listed = expected[CASE_INDEX - 1]?.states[0];
const previousCase = cases[CASE_INDEX - 2];
const previousLast = expected[CASE_INDEX - 2]?.states.at(-1);
if (
  testCase === undefined ||
  listed === undefined ||
  previousCase === undefined ||
  previousLast === undefined
) {
  throw new Error('case 31 not found');
}

// 1. What the site's code gives at the epoch.
const siteOutcome = siteCodePath(testCase)(0);

// 2. The same case on a copy of the library that carries on after error 3.
const copy = mkdtempSync(join(tmpdir(), 'orbit-library-copy-'));
let altered: { errorAfterBuilding: number; errorAtEpoch: number; state: State | null };
try {
  cpSync(resolve(REPOSITORY_ROOT, 'node_modules/satellite.js/dist'), copy, { recursive: true });
  const file = join(copy, 'propagation/sgp4.js');
  const original = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  if (original.split(STOPPING_STATEMENT).length !== 2) {
    throw new Error('The statement to take out was not found exactly once in the library');
  }
  writeFileSync(file, original.replace(STOPPING_STATEMENT, CONTINUING_STATEMENT));
  const library = (await import(pathToFileURL(join(copy, 'index.js')).href)) as AlteredLibrary;
  const fields = { ...tleToElementSetRow(testCase.line1, testCase.line2) };
  const record = library.json2satrec(fields, 'a');
  const errorAfterBuilding = record.error;
  const state = library.sgp4(record, 0);
  altered = { errorAfterBuilding, errorAtEpoch: record.error, state };
} finally {
  rmSync(copy, { recursive: true, force: true });
}

const differenceM =
  altered.state === null
    ? null
    : Math.hypot(
        altered.state.position.x - listed.position[0],
        altered.state.position.y - listed.position[1],
        altered.state.position.z - listed.position[2],
      ) * 1000;
const differenceMmS =
  altered.state === null
    ? null
    : Math.hypot(
        altered.state.velocity.x - listed.velocity[0],
        altered.state.velocity.y - listed.velocity[1],
        altered.state.velocity.z - listed.velocity[2],
      ) * 1e6;

const carriedOnReproduces =
  differenceM !== null && differenceMmS !== null && differenceM <= 1 && differenceMmS <= 1;
const sameAsPrevious =
  listed.position.every((value, i) => value === previousLast.position[i]) &&
  listed.velocity.every((value, i) => value === previousLast.velocity[i]);

const report = {
  command: COMMAND,
  measured_utc: new Date().toISOString().slice(0, 19) + 'Z',
  case: {
    index: CASE_INDEX,
    object: testCase.catalogueNumber,
    authors_comment: testCase.description,
    line1: testCase.line1,
    line2: testCase.line2,
  },
  reference_lists_at_epoch: { position_km: listed.position, velocity_km_s: listed.velocity },
  site_code_at_epoch: siteOutcome.ok
    ? { state: true }
    : { state: false, model_error: siteOutcome.modelError, detail: siteOutcome.detail },
  library_copy_that_carries_on_after_error_3: {
    statement_taken_out: STOPPING_STATEMENT.split('\n').map((line) => line.trim()),
    model_error_reported_at_epoch: altered.errorAtEpoch,
    state_km_and_km_s: altered.state,
    position_difference_from_reference_m: differenceM,
    velocity_difference_from_reference_mm_s: differenceMmS,
  },
  previous_case: {
    index: CASE_INDEX - 1,
    object: previousCase.catalogueNumber,
    last_listed_minutes_since_epoch: previousLast.minutesSinceEpoch,
    last_listed_position_km: previousLast.position,
    last_listed_velocity_km_s: previousLast.velocity,
    equals_the_line_listed_for_case_31: sameAsPrevious,
  },
  reading: [
    carriedOnReproduces
      ? 'Explanation 1 holds: the listed state is what the model computes when it carries on after reporting error 3.'
      : `Explanation 1 does not hold: carrying on after error 3, the model ${altered.state === null ? `reports error ${String(altered.errorAtEpoch)} and computes no state` : 'computes a different state'}.`,
    sameAsPrevious
      ? 'Explanation 2 holds: the line listed for case 31 is, digit for digit, the last line listed for case 30. The reference program wrote the epoch line of case 31 without a new state having been computed. The listed numbers are not a state of this object; the model, in the reference and in the site alike, ends this case in an error at its epoch.'
      : 'Explanation 2 does not hold: the line is not the last line of case 30.',
    carriedOnReproduces || sameAsPrevious
      ? 'The cause of the miss is established.'
      : 'The cause of the miss is NOT established by this script.',
  ],
};

const outDir = resolve(REPOSITORY_ROOT, 'evidence/orbit-model');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'case-31-diagnosis.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
