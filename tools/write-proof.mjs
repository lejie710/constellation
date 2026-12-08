// Writes the figures of "How we know it is right" and of the method page from the evidence files.
//
//   node tools/write-proof.mjs            writes src/generated/proof.json and src/generated/method.json
//   node tools/write-proof.mjs --check    exits 1 if either file differs from what the evidence gives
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
//
// src/generated/method.json holds what only the method page states: the counts of the bundled
// snapshot, counted by the functions the main page counts with and with every object of the orbit
// file taken as placed; the results of the frame-rate and first-paint measurements with what each
// was measured on; the database the questions were measured with; the publishers of the raw data
// with their terms and the times of download; the libraries the site ships, with the versions
// installed; and the path of every evidence file.
//
// The files carry no time of writing: the same evidence gives the same bytes.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { countDrawn, sinceYear } from '../src/core/story-words.ts';
import { parseDrawnCsv, storyAttributesByObject } from '../src/data/drawn-csv.ts';
import { parseHistoryCsv } from '../src/data/history-csv.ts';
import { AMENDMENT, DAYS_REQUIRED, TOLERANCE_KM } from '../verification/station/measure.ts';
import { judgeRecords } from '../verification/station/summary.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = 'src/generated/proof.json';
const METHOD_OUT = 'src/generated/method.json';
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

// ---------------------------------------------------------------- the method page's own figures
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8');

// ---- the bundled snapshot, counted as the main page counts, with every object taken as placed
const meta = readJson('data/snapshot/meta.json');
const drawnRows = parseDrawnCsv(readText('data/snapshot/drawn.csv'));
const history = parseHistoryCsv(readText('data/snapshot/history.csv'));
const attributes = storyAttributesByObject(drawnRows.noradIds, drawnRows, history.firstYear);
const everyObject = new Uint8Array(drawnRows.noradIds.length).fill(1);
const countedNow = countDrawn(
  everyObject,
  attributes.groups,
  attributes.junk,
  attributes.launchYears,
  history.firstYear,
  history.lastYear,
);
if (countedNow.drawn !== meta.counts.drawn) {
  throw new Error(
    `drawn.csv has ${String(countedNow.drawn)} rows; the manifest says ${String(meta.counts.drawn)} are drawn`,
  );
}
const since = sinceYear(countedNow.workingByYear, history.firstYear);
const snapshot = {
  elementsRetrievedUtc: meta.elements_retrieved_utc,
  catalogueThroughDay: history.lastThroughDate,
  lastLaunchDay: meta.catalogue_dates.last_launch,
  lastYear: history.lastYear,
  drawn: countedNow.drawn,
  working: countedNow.working,
  starlink: countedNow.starlink,
  junk: countedNow.junk,
  since: since === null ? null : { year: since.year, since: since.since, working: since.working },
  cities: meta.outputs['cities.csv'].rows,
  catalogueRows: meta.outputs['catalogue.csv'].rows,
};

// ---- the database the questions run in, as it was measured
const DATABASE_READ = 'evidence/database-choice/report.md';
const databaseChoice = readJson('evidence/database-choice/report.json');
const measuredEngine = databaseChoice.engines.find((engine) => engine.which === 'sqljs');
const engineWords = /^(\S+) (\S+)$/.exec(measuredEngine?.engine ?? '');
if (engineWords === null) throw new Error('The database measurement names no engine and version');
const database = {
  engine: engineWords[1],
  version: engineWords[2],
  evidence: DATABASE_READ,
};

// ---- pictures a second: the full picture at a desk
const measuredOn = (record) => ({
  measuredUtc: record.measured_utc,
  system: record.system,
  browser: record.browser,
  graphics: record.graphics,
});
const desk = readJson('evidence/frame-rate/desktop.json');
const deskCases = desk.runs.flatMap((run) => Object.values(run.cases));
const desktopFrames = {
  ...measuredOn(desk),
  headless: desk.headless,
  objects: desk.objects,
  runs: desk.runs.length,
  casesPerRun: Object.keys(desk.runs[0].cases).length,
  picturesPerSecondAtLeast: desk.passes_when.pictures_per_second_at_least,
  percentOfFramesAtLeast: desk.passes_when.percent_of_frames_no_longer_than_limit_at_least,
  frameLimitMs: desk.passes_when.frame_limit_ms,
  passes: desk.passes,
  misses: desk.misses.length,
  lowestPicturesPerSecond: Math.min(...deskCases.map((each) => each.picturesPerSecond)),
  lowestWithinSharePercent: Math.min(...deskCases.map((each) => each.withinSharePercent)),
  longestFrameMs: Math.max(...deskCases.map((each) => each.longestFrameMs)),
  evidence: 'evidence/frame-rate/desktop.md',
};

// ---- pictures a second: the lighter picture in an emulated phone
const PHONE_FRAMES_READ = 'evidence/phone/frame-rate.md';
const phone = readJson('evidence/phone/frame-rate.json');
// Which factor is the declared case is stated by the measurement's own report.
const declared = /The declared case is (\d+)x/.exec(readText(PHONE_FRAMES_READ));
if (declared === null) throw new Error(`${PHONE_FRAMES_READ} does not name the declared case`);
const PHONE_CASES = [
  'firstScreen',
  'dashboard',
  'answerLit',
  'scrollDown',
  'scrollUp',
  'quickDown',
  'quickUp',
];
const phoneFrames = {
  ...measuredOn(phone),
  objects: phone.objects,
  targetPicturesPerSecond: phone.target_pictures_per_second,
  declaredRate: Number(declared[1]),
  rates: phone.cases.map((row) => {
    const figures = PHONE_CASES.map((key) => row[key].picturesPerSecond);
    return {
      rate: row.rate,
      startedAs: row.startedAs,
      endedAs: row.endedAs,
      figures: figures.length,
      lowestPicturesPerSecond: Math.min(...figures),
      underTarget: figures.filter((figure) => figure < phone.target_pictures_per_second).length,
    };
  }),
  evidence: PHONE_FRAMES_READ,
};

// ---- first paint, in a desktop window and in an emulated phone
const firstPaintOf = (path, read) => {
  const record = readJson(path);
  return {
    ...measuredOn(record),
    megabitsPerSecond: record.throttle.megabitsPerSecond,
    delayMs: record.throttle.delayMs,
    runsPerCase: record.runs_per_case,
    objects: record.objects,
    limits: record.limits,
    cases: record.cases.map((each) => ({
      compression: each.compression,
      throttled: each.throttled,
      curtainShownRuns: each.curtainShownRuns,
      sentenceMs: each.sentenceMs,
      worstSentenceMs: each.worstSentenceMs,
      earthMs: each.earthMs,
      worstEarthMs: each.worstEarthMs,
      pointsMs: each.pointsMs,
      worstPointsMs: each.worstPointsMs,
      worstPointsLiveMs: each.worstPointsLiveMs,
      bytesBeforePoints: each.bytesBeforePoints,
    })),
    evidence: read,
  };
};
// The measurement at the published address: when it was taken, whether the curtain was up in it,
// and whether a case was outside a limit at its slowest load. A measurement written before the
// curtain has no record of one, and no time of the sentence apart from the first content.
const publishedPaintOf = (path, read) => {
  const record = readJson(path);
  const over = (value, limit) => typeof value === 'number' && value > limit;
  return {
    measuredUtc: record.measured_utc,
    curtainShownRuns: record.cases
      .flatMap((each) => each.runs)
      .filter((run) => run.curtainShown === true).length,
    miss: record.cases.some((each) =>
      each.throttled
        ? over(each.worstSentenceMs ?? each.sentenceMs, record.limits.throttled.earthMs) ||
          over(each.worstEarthMs, record.limits.throttled.earthMs) ||
          over(each.worstPointsMs, record.limits.throttled.pointsMs)
        : over(each.worstPointsMs, record.limits.unthrottled.pointsMs),
    ),
    evidence: read,
  };
};
// `live.json` is the measurement the tool wrote last, and is the one stated as the site's state.
// A measurement of the published site kept beside it is a copy of the tool's two files under the
// day it was taken, `live-2026-12-07.json` and `.md`: it is stated as an earlier one, with its own
// verdict, and never stands for the last.
const EARLIER_PUBLISHED = /^live-\d{4}-\d{2}-\d{2}\.json$/;
const firstPaint = {
  desktop: firstPaintOf('evidence/first-paint/report.json', 'evidence/first-paint/report.md'),
  phone: firstPaintOf('evidence/first-paint/phone.json', 'evidence/first-paint/phone.md'),
  published: publishedPaintOf('evidence/first-paint/live.json', 'evidence/first-paint/live.md'),
  publishedEarlier: readdirSync(resolve(ROOT, 'evidence/first-paint'))
    .filter((name) => EARLIER_PUBLISHED.test(name))
    .sort()
    .map((name) =>
      publishedPaintOf(
        `evidence/first-paint/${name}`,
        `evidence/first-paint/${name.replace(/\.json$/, '.md')}`,
      ),
    ),
};
if (
  firstPaint.publishedEarlier.some((each) => each.measuredUtc >= firstPaint.published.measuredUtc)
) {
  throw new Error(
    'A measurement of the published site kept under its day is not earlier than live.json',
  );
}

// ---- the publishers of the raw data, their terms and when their files were downloaded
const rawSources = readJson('data/raw/sources.json');
const sources = Object.entries(rawSources.publishers).map(([publisher, { terms }]) => {
  const times = rawSources.files
    .filter((file) => file.publisher === publisher)
    .map((file) => file.retrieved_utc)
    .sort();
  return {
    publisher,
    terms,
    files: times.length,
    firstRetrievedUtc: times[0] ?? null,
    lastRetrievedUtc: times[times.length - 1] ?? null,
  };
});

// ---- the libraries the site ships, as installed
const libraries = Object.entries(readJson('package.json').dependencies).map(([name, pinned]) => {
  const installed = readJson(`node_modules/${name}/package.json`);
  if (installed.version !== pinned) {
    throw new Error(`${name} is installed as ${String(installed.version)}, not as pinned`);
  }
  return { name, version: installed.version, licence: installed.license };
});

// ---- every evidence file
const filesUnder = (folder) =>
  readdirSync(resolve(ROOT, folder), { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory() ? filesUnder(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
    )
    .sort();
const evidence = filesUnder('evidence');

const outputs = [
  [OUT, { command: COMMAND, orbit, station, pipeline, grid }],
  [
    METHOD_OUT,
    {
      command: COMMAND,
      snapshot,
      database,
      frameRate: { desktop: desktopFrames, phone: phoneFrames },
      firstPaint,
      sources,
      libraries,
      evidence,
    },
  ],
];
const checking = process.argv.includes('--check');
let different = false;
for (const [path, value] of outputs) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  const file = resolve(ROOT, path);
  if (checking) {
    let old;
    try {
      old = readFileSync(file, 'utf8');
    } catch {
      old = null;
    }
    if (old !== text) {
      console.log(`DIFFERENT ${path}: run ${COMMAND}`);
      different = true;
    }
  } else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}
if (different) process.exit(1);
console.log(
  checking
    ? `CHECK OK: ${OUT} and ${METHOD_OUT} are what the evidence gives`
    : `written ${OUT} and ${METHOD_OUT}: ${verdict.statement}`,
);
