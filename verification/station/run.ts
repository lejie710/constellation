/**
 * The station comparison, one day at a time.
 *
 *   node verification/station/run.ts
 *       Takes a day: requests the two files once each, saves them, compares,
 *       writes the day's evidence file and the summary.
 *
 *   node verification/station/run.ts --recompute <YYYY-MM-DD> [--accept-comments]
 *                                    [--manoeuvre-utc <time> --from-line <n>]...
 *       Computes a day again from its saved files. No request is made.
 *       A manoeuvre time is accepted only with the number of the unrecognised
 *       header line it was read from, as the tool prints them.
 *
 *   node verification/station/run.ts --summary
 *       Writes the summary again from the evidence files. No request is made.
 *
 *   node verification/station/run.ts --look
 *       Asks only for the headers of the NASA file and prints its age and
 *       whether a run already fetched it. Nothing is saved.
 *
 * How to use it, and what to do when it stops, is in docs/station.md.
 */
import { existsSync, readFileSync } from 'node:fs';
import {
  computeDay,
  NO_PERSON_INPUTS,
  type DayComputation,
  type PersonInputs,
  type PersonManoeuvre,
} from './day.ts';
import {
  earlierElementSetRequestsMs,
  ELEMENT_SET_URL,
  fetchOnce,
  savedElementSetFiles,
  TRAJECTORY_URL,
} from './fetch.ts';
import { createStationPropagator } from './propagator.ts';
import {
  appendDownload,
  ELEMENT_SET_FILE_NAME,
  EVIDENCE_FOLDER,
  inRepository,
  orbitLibraryVersion,
  readDayRecords,
  readDownloads,
  RUNS_FOLDER,
  sha256,
  TRAJECTORY_FILE_NAME,
  writeJson,
  writeText,
  type DayRecord,
} from './record.ts';
import { judgeRecords, summaryMarkdown } from './summary.ts';
import { takeDay } from './take-day.ts';
import { formatUtc, parseUtc, utcDate } from './utc.ts';

const SCRIPT = 'node verification/station/run.ts';

const FRAME_CONVERSION =
  'TEME of date to J2000 with IAU 1976 precession and IAU 1980 nutation (106 terms), after Vallado, Crawford, Hujsak and Kelso, AIAA 2006-6753, Appendix C; see verification/station/frames.ts for what is left out (reasoned at under about 10 metres).';

class Stop extends Error {}

function commandLine(args: readonly string[]): string {
  return [SCRIPT, ...args].join(' ');
}

function buildRecord(
  date: string,
  command: string,
  inputs: DayRecord['inputs'],
  computation: DayComputation | null,
  noResult: string | null,
): DayRecord {
  const propagator = createStationPropagator(orbitLibraryVersion());
  return {
    schema: 1,
    what: "The station's position from its published element set, compared against NASA's published ISS trajectory at the trajectory's own times. Distances in kilometres.",
    command,
    date,
    computed_utc: formatUtc(Date.now()),
    system: { platform: `${process.platform}-${process.arch}`, node: process.version },
    propagator: {
      name: propagator.name,
      uses_site_code: propagator.usesSiteCode,
      library: 'satellite.js',
      library_version: propagator.libraryVersion,
    },
    frame_conversion: FRAME_CONVERSION,
    inputs,
    no_result: noResult,
    computation,
  };
}

function writeSummary(command: string): void {
  const records = readDayRecords();
  writeText(`${EVIDENCE_FOLDER}/summary.md`, summaryMarkdown(records, command));
  console.log(`summary: ${EVIDENCE_FOLDER}/summary.md`);
  console.log(judgeRecords(records).statement);
}

function report(record: DayRecord): void {
  const computation = record.computation;
  if (!computation) {
    console.log(`no result: ${record.no_result ?? 'unknown'}`);
    return;
  }
  const header = computation.trajectory_header;
  console.log(`trajectory file created ${header.creation_date} UTC`);
  console.log(`element set epoch       ${computation.element_set.epoch_utc} UTC`);
  console.log(`header comments: ${header.comments.length}`);
  for (const comment of header.comments) console.log(`  COMMENT ${comment}`);
  console.log(
    header.events.length === 0
      ? 'the header lists no event and no manoeuvre'
      : `the header lists ${header.events.length} event(s), ${header.manoeuvres_listed} manoeuvre(s)`,
  );
  header.unrecognised_comments.forEach((comment, index) => {
    console.log(`  NOT RECOGNISED, line ${index + 1}: ${comment}`);
  });
  console.log(`selection: ${JSON.stringify(computation.selection)}`);
  const difference = computation.summary.difference_km;
  const fileAge = computation.summary.trajectory_file_age_hours;
  if (difference) {
    console.log(
      `samples ${difference.count}: largest ${difference.largest} km, median ${difference.median} km, smallest ${difference.smallest} km`,
    );
    if (fileAge) {
      console.log(
        `trajectory file age at the samples: smallest ${fileAge.smallest} h, median ${fileAge.median} h, largest ${fileAge.largest} h`,
      );
    }
  } else {
    console.log('samples 0');
  }
  console.log(
    `samples beyond ${computation.declared.tolerance_km} km: ${computation.samples_beyond_tolerance}`,
  );
  for (const reason of computation.held_because) console.log(`HELD: ${reason}`);
}

function compute(date: string, person: PersonInputs): DayComputation {
  const trajectoryText = readFileSync(
    inRepository(`${RUNS_FOLDER}/${date}/${TRAJECTORY_FILE_NAME}`),
    'utf8',
  );
  const elementSetText = readFileSync(
    inRepository(`${RUNS_FOLDER}/${date}/${ELEMENT_SET_FILE_NAME}`),
    'utf8',
  );
  return computeDay(
    trajectoryText,
    elementSetText,
    createStationPropagator(orbitLibraryVersion()),
    person,
  );
}

/** One run with the real clock, the real requests and the real files (see take-day.ts). */
async function takeADay(command: string): Promise<number> {
  const nowMs = Date.now();
  console.log(`run date ${utcDate(nowMs)} (UTC)`);
  const outcome = await takeDay({
    nowMs,
    earlierElementSetRequestsMs: earlierElementSetRequestsMs(
      readDownloads(),
      savedElementSetFiles(),
    ),
    runExists: (date) =>
      existsSync(inRepository(`${RUNS_FOLDER}/${date}`)) ||
      existsSync(inRepository(`${EVIDENCE_FOLDER}/${date}.json`)),
    request: async (what, url, runDate, savedAs, requireValidators) => {
      console.log(`requesting ${url}`);
      const request = await fetchOnce(what, url, runDate, savedAs, requireValidators);
      console.log(
        `  status ${request.status}, ${request.bytes} bytes, ETag ${request.etag}, Last-Modified ${request.last_modified}, SHA-256 ${request.sha256}`,
      );
      return request;
    },
    recordRequest: appendDownload,
    readSaved: (savedAs) => readFileSync(inRepository(savedAs), 'utf8'),
    compute: (trajectoryText, elementSetText) =>
      computeDay(
        trajectoryText,
        elementSetText,
        createStationPropagator(orbitLibraryVersion()),
        NO_PERSON_INPUTS,
      ),
  });
  if (outcome.kind === 'refused') throw new Stop(outcome.reason);

  const record = buildRecord(
    outcome.date,
    command,
    outcome.inputs,
    outcome.computation,
    outcome.noResult,
  );
  writeJson(`${EVIDENCE_FOLDER}/${outcome.date}.json`, record);
  console.log(`evidence: ${EVIDENCE_FOLDER}/${outcome.date}.json`);
  report(record);
  writeSummary(command);
  return outcome.noResult === null ? 0 : 1;
}

function recompute(date: string, person: PersonInputs, command: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Stop(`not a date: ${date}`);
  const requests = readDownloads().filter((request) => request.run_date === date);
  const trajectory = requests.find((request) => request.url === TRAJECTORY_URL) ?? null;
  const elementSet = requests.find((request) => request.url === ELEMENT_SET_URL) ?? null;
  if (!trajectory?.ok || !elementSet?.ok) {
    throw new Stop(`no pair of usable saved files is recorded for ${date}`);
  }
  for (const input of [trajectory, elementSet]) {
    const saved = readFileSync(inRepository(input.saved_as ?? ''));
    if (sha256(saved) !== input.sha256) {
      throw new Stop(`${input.saved_as} no longer has the SHA-256 recorded when it was fetched`);
    }
  }
  for (const manoeuvre of person.manoeuvres) parseUtc(manoeuvre.timeUtc);
  const inputs = { trajectory, element_set: elementSet };
  const record = buildRecord(date, command, inputs, compute(date, person), null);
  writeJson(`${EVIDENCE_FOLDER}/${date}.json`, record);
  console.log(`evidence: ${EVIDENCE_FOLDER}/${date}.json (computed again from the saved files)`);
  report(record);
  writeSummary(command);
  return 0;
}

async function look(): Promise<number> {
  const response = await fetch(TRAJECTORY_URL, {
    method: 'HEAD',
    redirect: 'manual',
    signal: AbortSignal.timeout(60_000),
  });
  const lastModified = response.headers.get('last-modified');
  console.log(`status ${response.status}`);
  console.log(`Last-Modified ${lastModified}`);
  console.log(`ETag ${response.headers.get('etag')}`);
  if (lastModified !== null) {
    const ageHours = (Date.now() - Date.parse(lastModified)) / 3_600_000;
    console.log(`the file was put there ${ageHours.toFixed(1)} hours ago`);
    console.log(
      'The file is created a little before it is put there. Its age does not decide whether samples exist: they lie within 12 hours of the element set epoch. The older the file, the longer the prediction the element set is compared against; the age at each sample is recorded.',
    );
  }
  const used = readDayRecords()
    .map((record) => record.inputs.trajectory)
    .find((input) => input?.etag === response.headers.get('etag'));
  if (used) {
    console.log(
      `This is the file a run already fetched on ${used.run_date}. A day counts only with a trajectory file no counted day has used.`,
    );
  }
  return response.status === 200 ? 0 : 1;
}

async function main(args: readonly string[]): Promise<number> {
  const command = commandLine(args);
  if (args.length === 0) return takeADay(command);
  if (args[0] === '--summary' && args.length === 1) {
    writeSummary(command);
    return 0;
  }
  if (args[0] === '--look' && args.length === 1) return look();
  if (args[0] === '--recompute' && args[1] !== undefined) {
    const manoeuvres: PersonManoeuvre[] = [];
    let acceptComments = false;
    for (let i = 2; i < args.length; i += 1) {
      if (args[i] === '--manoeuvre-utc') {
        const timeUtc = args[i + 1];
        const line = args[i + 3];
        if (timeUtc === undefined || args[i + 2] !== '--from-line' || !/^\d+$/.test(line ?? '')) {
          throw new Stop(
            '--manoeuvre-utc <time> must be followed by --from-line <n>, the number of the unrecognised header line the time was read from',
          );
        }
        manoeuvres.push({ timeUtc, fromUnrecognisedLine: Number(line) });
        i += 3;
      } else if (args[i] === '--accept-comments') {
        acceptComments = true;
      } else {
        throw new Stop(`not understood: ${args[i]}`);
      }
    }
    return recompute(args[1], { manoeuvres, acceptComments }, command);
  }
  throw new Stop('not understood. See the top of verification/station/run.ts.');
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error(`STOPPED: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
