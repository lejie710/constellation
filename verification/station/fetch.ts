/**
 * The two requests of a run, and the rule that keeps the tool from asking the
 * element-set publisher too often.
 *
 * Each address is requested once. Nothing is retried, redirects are not
 * followed, and any response other than 200 ends the run.
 */
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { EpochMs } from '../../src/core/types.ts';
import {
  ELEMENT_SET_FILE_NAME,
  inRepository,
  RUNS_FOLDER,
  sha256,
  writeText,
  type FetchRecord,
} from './record.ts';
import { formatUtc } from './utc.ts';

/** The station trajectory published by NASA. */
export const TRAJECTORY_URL =
  'https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt';

/**
 * The standard element set of catalogue number 25544, as a single-object
 * query. Never the publisher's supplemental element sets: for the station
 * those are derived from the NASA trajectory itself, so comparing against
 * them would compare the trajectory with itself.
 */
export const ELEMENT_SET_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=csv';

/** The tool does not ask the element-set publisher twice within this long. */
export const ELEMENT_SET_MIN_INTERVAL_HOURS = 2;

const REQUEST_TIMEOUT_MS = 60_000;
const CLIENT_NAME = 'constellation-station-comparison/1 (one request per run, no retry)';

/**
 * Whether the element-set publisher may be asked now, given the times of
 * every earlier request to it, successful or not.
 */
export function elementSetGuard(
  nowMs: EpochMs,
  earlierRequestsMs: readonly EpochMs[],
): { allowed: boolean; allowedFromMs: EpochMs | undefined } {
  if (earlierRequestsMs.length === 0) return { allowed: true, allowedFromMs: undefined };
  const allowedFromMs = Math.max(...earlierRequestsMs) + ELEMENT_SET_MIN_INTERVAL_HOURS * 3_600_000;
  return { allowed: nowMs >= allowedFromMs, allowedFromMs };
}

/**
 * Times of earlier requests to the element-set publisher, read two ways so
 * that losing one record does not open the guard: the recorded requests, and,
 * for a run whose request is not in the record, the modification time of the
 * element-set file saved under runs/.
 *
 * `savedFiles` is the run date and modification time of each saved
 * element-set file. A saved file whose run is in the record adds nothing: its
 * time on disk is the time of the checkout, not of the request, in a fresh
 * copy of the repository.
 */
export function earlierElementSetRequestsMs(
  recorded: readonly FetchRecord[],
  savedFiles: readonly { readonly runDate: string; readonly modifiedMs: EpochMs }[],
): EpochMs[] {
  const requests = recorded.filter((request) => request.url === ELEMENT_SET_URL);
  const recordedDates = new Set(requests.map((request) => request.run_date));
  const times = requests.map((request) => Date.parse(request.started_utc));
  for (const saved of savedFiles) {
    if (!recordedDates.has(saved.runDate)) times.push(saved.modifiedMs);
  }
  return times.filter((time) => Number.isFinite(time));
}

/** The run date and modification time of every element-set file saved under runs/. */
export function savedElementSetFiles(): { runDate: string; modifiedMs: EpochMs }[] {
  const runs = inRepository(RUNS_FOLDER);
  if (!existsSync(runs)) return [];
  return readdirSync(runs)
    .map((runDate) => ({
      runDate,
      path: inRepository(`${RUNS_FOLDER}/${runDate}/${ELEMENT_SET_FILE_NAME}`),
    }))
    .filter(({ path }) => existsSync(path))
    .map(({ runDate, path }) => ({ runDate, modifiedMs: statSync(path).mtimeMs }));
}

function saveBytes(relativePath: string, bytes: Uint8Array): void {
  const path = inRepository(relativePath);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}

/**
 * Requests `url` once and saves the body, byte for byte, and the response
 * headers beside it. Never throws: the outcome is in the returned record.
 * `requireValidators` asks for the ETag and Last-Modified fields as well.
 */
export async function fetchOnce(
  what: string,
  url: string,
  runDate: string,
  savedAs: string,
  requireValidators: boolean,
): Promise<FetchRecord> {
  const startedMs = Date.now();
  const base = {
    what,
    url,
    run_date: runDate,
    started_utc: formatUtc(startedMs),
  };
  const failed = (problem: string, status: number | null): FetchRecord => ({
    ...base,
    finished_utc: formatUtc(Date.now()),
    status,
    etag: null,
    last_modified: null,
    content_length: null,
    bytes: null,
    sha256: null,
    saved_as: null,
    headers_saved_as: null,
    ok: false,
    problem,
  });

  let response: Response;
  let body: Uint8Array;
  try {
    response = await fetch(url, {
      redirect: 'manual',
      headers: { 'User-Agent': CLIENT_NAME, 'Accept-Encoding': 'identity' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    body = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    return failed(`no response: ${error instanceof Error ? error.message : String(error)}`, null);
  }

  const headerLines = [`HTTP ${response.status} ${response.statusText}`.trim()];
  response.headers.forEach((value, name) => headerLines.push(`${name}: ${value}`));
  const headersSavedAs = `${savedAs}.headers.txt`;
  // The body is kept whatever the status: a refusal is evidence too.
  saveBytes(savedAs, body);
  writeText(headersSavedAs, `${headerLines.join('\n')}\n`);

  const etag = response.headers.get('etag');
  const lastModified = response.headers.get('last-modified');
  const stated = response.headers.get('content-length');
  const contentLength = stated === null ? null : Number(stated);

  const problems: string[] = [];
  if (response.status !== 200) problems.push(`status ${response.status}, not 200`);
  if (body.length === 0) problems.push('the body is empty');
  if (contentLength !== null && contentLength !== body.length) {
    problems.push(`the server stated ${contentLength} bytes and ${body.length} arrived`);
  }
  if (requireValidators) {
    if (etag === null) problems.push('no ETag field');
    if (lastModified === null) problems.push('no Last-Modified field');
    if (contentLength === null) problems.push('no Content-Length field');
  }

  return {
    ...base,
    finished_utc: formatUtc(Date.now()),
    status: response.status,
    etag,
    last_modified: lastModified,
    content_length: contentLength,
    bytes: body.length,
    sha256: sha256(body),
    saved_as: savedAs,
    headers_saved_as: headersSavedAs,
    ok: problems.length === 0,
    problem: problems.length === 0 ? null : problems.join('; '),
  };
}
