/**
 * Writes the evidence of the orbit-model verification:
 * `evidence/orbit-model/cases.json` and `evidence/orbit-model/cases.md`.
 *
 * Run from the repository root: `node verification/sgp4/write-evidence.ts`
 *
 * The same run is made by `npm run verify`
 * (`verification/sgp4/published-cases.verify.ts`), which fails when the
 * verdicts in the committed evidence are not the ones the code gives now.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CODE_PATH_MODES,
  POSITION_TOLERANCE_M,
  readSourceRecord,
  REPOSITORY_ROOT,
  runVerification,
  totalsOf,
  VELOCITY_TOLERANCE_MM_S,
  type CaseResult,
} from './cases.ts';

const COMMAND = 'node verification/sgp4/write-evidence.ts';
const OUT_DIR = resolve(REPOSITORY_ROOT, 'evidence/orbit-model');

function installedLibraryVersion(): string {
  const manifest = JSON.parse(
    readFileSync(resolve(REPOSITORY_ROOT, 'node_modules/satellite.js/package.json'), 'utf8'),
  ) as { version: string };
  return manifest.version;
}

/** A difference as text: three significant figures in scientific notation, or a dash when nothing was compared. */
function difference(value: number | null): string {
  return value === null ? '-' : value.toExponential(2);
}

function verdict(result: CaseResult): string {
  return result.pass ? 'pass' : 'MISS';
}

function errorCell(result: CaseResult): string {
  if (!result.referenceEndsInError) return 'no';
  const here =
    result.endsInErrorAsReference === true
      ? `error ${String(result.errorNumberAtReferenceError)} here`
      : 'NO ERROR HERE';
  return `at ${String(result.referenceErrorAtMin)} min; ${here}`;
}

function caseTable(results: readonly CaseResult[]): string[] {
  const lines = [
    '| # | Object | Times listed | Times compared | Largest position difference (m) | Largest velocity difference (mm/s) | Error where the reference lists a state | Reference ends in an error | Verdict |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const r of results) {
    const errorsListed =
      r.errorsWhereStateListed === 0
        ? '0'
        : `${String(r.errorsWhereStateListed)} (error ${String(r.errorNumberWhereStateListed)})`;
    lines.push(
      `| ${String(r.index)} | ${String(r.catalogueNumber)} | ${String(r.timesListed)} | ${String(r.timesCompared)} | ${difference(r.maxPositionDifferenceM)} | ${difference(r.maxVelocityDifferenceMmS)} | ${errorsListed} | ${errorCell(r)} | ${verdict(r)} |`,
    );
  }
  return lines;
}

const run = runVerification();
const source = readSourceRecord();
const siteTotals = totalsOf(run.site);
const libraryTotals = totalsOf(run.libraryTwoLine);
const modeITotals = totalsOf(run.libraryFieldsModeI);
const measuredUtc = new Date().toISOString().slice(0, 19) + 'Z';

const report = {
  command: COMMAND,
  measured: {
    utc: measuredUtc,
    system: `${process.platform}-${process.arch}`,
    node: process.version,
    orbit_library: `satellite.js ${installedLibraryVersion()}`,
  },
  measure: {
    name: 'Orbit model against its published verification cases',
    passes_when: `For every case in the published test set, at every listed time, the computed position is within ${String(POSITION_TOLERANCE_M)} metre and the velocity within ${String(VELOCITY_TOLERANCE_MM_S)} millimetre a second of the published value; a case the reference ends in an error also ends in an error.`,
    position_tolerance_m: POSITION_TOLERANCE_M,
    velocity_tolerance_mm_s: VELOCITY_TOLERANCE_MM_S,
  },
  reference: {
    citation: source.citation,
    archive_url: source.archive.url,
    archive_retrieved_utc: source.archive.retrieved_utc,
    archive_sha256: source.archive.sha256,
    files: run.referenceFiles,
  },
  site_code_path: {
    what: 'Each element set rewritten as one row of the published CSV form (verification/sgp4/tle-to-omm.ts), then parseElementsCsv, buildRecord and propagateTeme of src/orbit: the functions the worker calls.',
    operation_mode: CODE_PATH_MODES.site,
    totals: siteTotals,
    cases: run.site,
  },
  library_two_line_path: {
    what: "The orbit library's own reader of two-line element sets and its propagation function, called directly. For comparison only: the site does not use this path.",
    operation_mode: CODE_PATH_MODES.library_two_line,
    totals: libraryTotals,
    cases: run.libraryTwoLine,
  },
  library_fields_mode_i_path: {
    what: "The orbit library's reader of the CSV fields with operation mode `i`, called directly on the same rewritten rows. For diagnosis only: it differs from the site's path in the operation mode alone.",
    operation_mode: CODE_PATH_MODES.library_fields_mode_i,
    totals: modeITotals,
    cases: run.libraryFieldsModeI,
  },
};

const md: string[] = [
  '# Orbit model: the published verification cases',
  '',
  `Written by \`${COMMAND}\`. Do not edit by hand.`,
  '',
  `Measured ${report.measured.utc} on ${report.measured.system}, Node ${report.measured.node}, ${report.measured.orbit_library}.`,
  '',
  '## The measure',
  '',
  report.measure.passes_when,
  '',
  'This tolerance was fixed before the first run. A result outside it is a miss.',
  '',
  '## The reference',
  '',
  source.citation,
  '',
  `Code archive: ${source.archive.url}, downloaded ${source.archive.retrieved_utc}, SHA-256 \`${source.archive.sha256}\`. Two files of it are kept in \`verification/sgp4/reference/\`:`,
  '',
  '| File | Bytes | SHA-256 | Form found at this run |',
  '|---|---|---|---|',
  ...run.referenceFiles.map(
    (f) =>
      `| \`${f.path}\` | ${String(f.bytes)} | \`${f.sha256}\` | ${f.form.replaceAll('_', ' ')} |`,
  ),
  '',
  "The expected output was produced by the paper's FORTRAN test program with the WGS 72 constants and operation mode `a`.",
  '',
  '## Result through the code the site uses',
  '',
  report.site_code_path.what,
  '',
  `Operation mode \`${report.site_code_path.operation_mode}\`.`,
  '',
  `**${String(siteTotals.passed)} of ${String(siteTotals.cases)} cases pass.** ${String(siteTotals.timesCompared)} of ${String(siteTotals.timesListed)} listed times were compared. The reference ends ${String(siteTotals.casesTheReferenceEndsInError)} cases in an error; ${String(siteTotals.ofThoseEndingInErrorHere)} of them end in an error here at the same time.`,
  '',
  siteTotals.missed === 0
    ? 'No case misses.'
    : `Misses: case ${siteTotals.missedCases.map(String).join(', case ')}. The cause of each is in \`docs/orbit.md\`, section 5.`,
  '',
  ...caseTable(run.site),
  '',
  '## Second column: the library called directly on the two lines',
  '',
  report.library_two_line_path.what,
  '',
  `Operation mode \`${report.library_two_line_path.operation_mode}\`, which the library fixes for this path.`,
  '',
  `${String(libraryTotals.passed)} of ${String(libraryTotals.cases)} cases pass; ${String(libraryTotals.timesCompared)} of ${String(libraryTotals.timesListed)} listed times were compared.`,
  '',
  ...caseTable(run.libraryTwoLine),
  '',
  '## Third column: the same rows in operation mode `i`',
  '',
  report.library_fields_mode_i_path.what,
  '',
  `${String(modeITotals.passed)} of ${String(modeITotals.cases)} cases pass; ${String(modeITotals.timesCompared)} of ${String(modeITotals.timesListed)} listed times were compared.`,
  '',
  ...caseTable(run.libraryFieldsModeI),
  '',
  '## What each case is',
  '',
  "The authors' own comments from the verification file.",
  '',
  '| # | Object | Comment |',
  '|---|---|---|',
  ...run.site.map(
    (r) =>
      `| ${String(r.index)} | ${String(r.catalogueNumber)} | ${r.description.replaceAll('|', '/')} |`,
  ),
  '',
];

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(resolve(OUT_DIR, 'cases.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(resolve(OUT_DIR, 'cases.md'), md.join('\n'));
console.log(
  `site code path: ${String(siteTotals.passed)} of ${String(siteTotals.cases)} cases pass, misses: ${siteTotals.missedCases.join(', ') || 'none'}`,
);
console.log(
  `library two-line path: ${String(libraryTotals.passed)} of ${String(libraryTotals.cases)} cases pass, misses: ${libraryTotals.missedCases.join(', ') || 'none'}`,
);
console.log(
  `library CSV fields in mode i: ${String(modeITotals.passed)} of ${String(modeITotals.cases)} cases pass, misses: ${modeITotals.missedCases.join(', ') || 'none'}`,
);
console.log(`wrote ${resolve(OUT_DIR, 'cases.json')}`);
console.log(`wrote ${resolve(OUT_DIR, 'cases.md')}`);
