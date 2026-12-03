// Writes the figures of "How we know it is right" from the evidence files.
//
//   node tools/write-proof.mjs            writes src/generated/proof.json
//   node tools/write-proof.mjs --check    exits 1 if that file differs from what the evidence gives
//
// The page states three results: the orbit model against its published cases,
// the space station against NASA's published trajectory, and the catalogue
// pipeline's repeatability and accounting. Each figure is read here from the
// file a verification run wrote under evidence/, so that none is typed into
// the page. One figure is counted here: the share of the Earth's surface the
// place grid leaves without a name, from the grid itself (data/snapshot/places.json),
// held to the accounting's count of such cells. The verdict of the station comparison is not worked out again: it
// is the one verification/station gives for the same day files.
//
// The file carries no time of writing: the same evidence gives the same bytes.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { AMENDMENT, DAYS_REQUIRED, TOLERANCE_KM } from '../verification/station/measure.ts';
import { judgeRecords } from '../verification/station/summary.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = 'src/generated/proof.json';
const COMMAND = 'node tools/write-proof.mjs';
const PLACES = 'data/snapshot/places.json';

const EVIDENCE = {
  orbitCases: 'evidence/orbit-model/cases.json',
  orbitCasesRead: 'evidence/orbit-model/cases.md',
  stationFolder: 'evidence/station',
  stationRead: 'evidence/station/summary.md',
  repeatability: 'evidence/pipeline/repeatability.json',
  repeatabilityRead: 'evidence/pipeline/repeatability.md',
  accounting: 'evidence/pipeline/accounting.json',
  accountingRead: 'evidence/pipeline/accounting.md',
};
/** A file of a missed case's examination, by the case's number. */
const diagnosisOf = (index) => `evidence/orbit-model/case-${String(index)}-diagnosis.json`;

const readJson = (path) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));
const readJsonIfThere = (path) => {
  try {
    return readJson(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
};

// ---- the orbit model: the path the site's own code takes
const cases = readJson(EVIDENCE.orbitCases);
const totals = cases.site_code_path.totals;
const referenceRepeatsPreviousCase = [];
let diagnosis = null;
for (const index of totals.missedCases) {
  const examined = readJsonIfThere(diagnosisOf(index));
  if (examined === null) continue;
  diagnosis ??= diagnosisOf(index);
  const key = `equals_the_line_listed_for_case_${String(index)}`;
  if (examined.case?.index === index && examined.previous_case?.[key] === true) {
    referenceRepeatsPreviousCase.push(index);
  }
}
const orbit = {
  cases: totals.cases,
  passed: totals.passed,
  missedCases: totals.missedCases,
  positionToleranceM: cases.measure.position_tolerance_m,
  velocityToleranceMmS: cases.measure.velocity_tolerance_mm_s,
  referenceRepeatsPreviousCase,
  evidence: EVIDENCE.orbitCasesRead,
  diagnosis,
};

// ---- the space station: one evidence file a day
const dayFiles = readdirSync(resolve(ROOT, EVIDENCE.stationFolder))
  .filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
  .sort();
const records = dayFiles.map((name) => readJson(`${EVIDENCE.stationFolder}/${name}`));
const verdict = judgeRecords(records);
const days = verdict.days.map((day) => {
  const record = records.find((candidate) => candidate.date === day.date);
  const largest = record?.computation?.summary?.difference_km?.largest;
  return {
    date: day.date,
    counted: day.counted,
    samples: day.samples,
    largestKm: typeof largest === 'number' ? largest : null,
    beyondTolerance: day.beyondTolerance,
  };
});
// How long after the trajectory file was made the counted samples lie: the amendment's cost.
const fileAges = verdict.days
  .filter((day) => day.counted)
  .map(
    (day) =>
      records.find((candidate) => candidate.date === day.date)?.computation?.summary
        ?.trajectory_file_age_hours,
  )
  .filter((ages) => typeof ages?.smallest === 'number' && typeof ages.largest === 'number');
const counted = days.filter((day) => day.counted);
const largestCounted = counted.map((day) => day.largestKm).filter((value) => value !== null);
const station = {
  daysRequired: DAYS_REQUIRED,
  daysCounted: verdict.daysCounted,
  samplesCounted: verdict.samplesCounted,
  toleranceKm: TOLERANCE_KM,
  result: verdict.result,
  beyondToleranceCounted: counted.reduce((sum, day) => sum + day.beyondTolerance, 0),
  largestKm: largestCounted.length === 0 ? null : Math.max(...largestCounted),
  days,
  amendedOn: AMENDMENT.amendedOn,
  amendment: {
    firstRunOn: AMENDMENT.firstRunOn,
    seenBefore: AMENDMENT.seenBefore,
    fileAgeHours:
      fileAges.length === 0
        ? null
        : {
            smallest: Math.min(...fileAges.map((ages) => ages.smallest)),
            largest: Math.max(...fileAges.map((ages) => ages.largest)),
          },
  },
  evidence: EVIDENCE.stationRead,
};

// ---- the pipeline: two runs compared, and every row accounted for
const repeat = readJson(EVIDENCE.repeatability);
const accounting = readJson(EVIDENCE.accounting);
const pipeline = {
  filesCompared: repeat.files_compared,
  filesDifferent: repeat.differences_between_runs,
  elementSetsRead: accounting.element_sets.rows_read,
  elementSetsKept: accounting.element_sets.rows_kept,
  elementSetsUnaccounted: accounting.element_sets.unaccounted,
  catalogueRowsRead: accounting.element_sets.catalogue.rows_read,
  catalogueRowsKept: accounting.element_sets.catalogue.rows_kept,
  catalogueRowsUnaccounted: accounting.element_sets.catalogue.unaccounted,
  evidence: EVIDENCE.repeatabilityRead,
  accountingEvidence: EVIDENCE.accountingRead,
};

// ---- the place grid: how much of the Earth it leaves without a name
// The cells are equal in degrees, not in area, so the share of the surface is counted here from
// the grid itself: each cell weighs the cosine of its row's middle latitude.
const places = readJson(PLACES);
let unnamedWeight = 0;
let allWeight = 0;
let unnamedCells = 0;
places.row_runs.forEach((runs, row) => {
  const latitudeDeg = 90 - (row + 0.5) * places.cell_degrees;
  const weight = Math.cos((latitudeDeg * Math.PI) / 180);
  const fields = runs.split(' ').map(Number);
  for (let i = 0; i < fields.length; i += 2) {
    if (fields[i + 1] !== 0) continue;
    const end = i + 2 < fields.length ? fields[i + 2] : places.columns;
    unnamedCells += end - fields[i];
    unnamedWeight += weight * (end - fields[i]);
  }
  allWeight += weight * places.columns;
});
if (unnamedCells !== accounting.geography.grid.cells_without_a_name) {
  throw new Error(
    `The grid has ${String(unnamedCells)} cells without a name; the accounting says ${String(accounting.geography.grid.cells_without_a_name)}`,
  );
}
const grid = {
  cellDegrees: accounting.geography.grid.cell_degrees,
  cells: accounting.geography.grid.cells,
  cellsWithoutName: accounting.geography.grid.cells_without_a_name,
  // To a hundredth of a percent: finer than the page states it.
  surfaceWithoutNameShare: Math.round((unnamedWeight / allWeight) * 10000) / 10000,
};

const text = `${JSON.stringify({ command: COMMAND, orbit, station, pipeline, grid }, null, 2)}\n`;
const file = resolve(ROOT, OUT);
if (process.argv.includes('--check')) {
  let old;
  try {
    old = readFileSync(file, 'utf8');
  } catch {
    old = null;
  }
  if (old !== text) {
    console.log(`DIFFERENT ${OUT}: run ${COMMAND}`);
    process.exit(1);
  }
  console.log(`CHECK OK: ${OUT} is what the evidence gives`);
} else {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`written ${OUT}: ${verdict.statement}`);
}
