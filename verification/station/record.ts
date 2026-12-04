/**
 * Where the comparison keeps its files, and how it reads and writes them.
 *
 *   verification/station/runs/<UTC date>/   the two raw files of a run, with their response headers
 *   evidence/station/downloads.json         every request the tool has made, written as it is made
 *   evidence/station/<UTC date>.json        the result of a day
 *   evidence/station/summary.md             all days together, and where the measure stands
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { DayComputation } from './day.ts';

export const REPOSITORY_ROOT = resolve(import.meta.dirname, '../..');
export const RUNS_FOLDER = 'verification/station/runs';
export const EVIDENCE_FOLDER = 'evidence/station';
export const DOWNLOADS_RECORD = `${EVIDENCE_FOLDER}/downloads.json`;

export const TRAJECTORY_FILE_NAME = 'ISS.OEM_J2K_EPH.txt';
export const ELEMENT_SET_FILE_NAME = 'gp_25544.csv';

/** A path inside the repository, written with forward slashes, as an absolute path. */
export function inRepository(relativePath: string): string {
  return resolve(REPOSITORY_ROOT, relativePath);
}

/** One request made by the tool, and what came back. */
export interface FetchRecord {
  readonly what: string;
  readonly url: string;
  /** UTC date of the run the request belongs to. */
  readonly run_date: string;
  readonly started_utc: string;
  readonly finished_utc: string;
  /** HTTP status, or null when no response arrived. */
  readonly status: number | null;
  readonly etag: string | null;
  readonly last_modified: string | null;
  /** The size the server stated, or null when it stated none. */
  readonly content_length: number | null;
  /** The size of what was saved. */
  readonly bytes: number | null;
  readonly sha256: string | null;
  /** Where the body and the response headers were saved, relative to the repository. */
  readonly saved_as: string | null;
  readonly headers_saved_as: string | null;
  /** True when the response is usable: status 200 and every expected field present. */
  readonly ok: boolean;
  /** What was wrong, when `ok` is false. */
  readonly problem: string | null;
}

/** The evidence file of a day. */
export interface DayRecord {
  readonly schema: 1;
  readonly what: string;
  /** The command that wrote this file. */
  readonly command: string;
  /** UTC date of the run. */
  readonly date: string;
  /** When this file was computed. Later than the run when the day was computed again. */
  readonly computed_utc: string;
  readonly system: { readonly platform: string; readonly node: string };
  readonly propagator: {
    readonly name: string;
    readonly uses_site_code: boolean;
    readonly library: string;
    readonly library_version: string;
  };
  readonly frame_conversion: string;
  readonly inputs: {
    readonly trajectory: FetchRecord | null;
    readonly element_set: FetchRecord | null;
  };
  /** Set when the run produced no comparison, with the reason. */
  readonly no_result: string | null;
  readonly computation: DayComputation | null;
}

export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Writes text with LF line endings, creating the folder when needed. */
export function writeText(relativePath: string, text: string): void {
  const path = inRepository(relativePath);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text.replace(/\r\n/g, '\n'));
}

export function writeJson(relativePath: string, value: unknown): void {
  writeText(relativePath, `${JSON.stringify(value, null, 2)}\n`);
}

export function readJson(relativePath: string): unknown {
  return JSON.parse(readFileSync(inRepository(relativePath), 'utf8'));
}

/** Every request recorded so far, oldest first. */
export function readDownloads(): FetchRecord[] {
  if (!existsSync(inRepository(DOWNLOADS_RECORD))) return [];
  const record = readJson(DOWNLOADS_RECORD) as { requests: FetchRecord[] };
  return record.requests;
}

/** Adds a request to the record. Called as soon as the request has ended, whatever its outcome. */
export function appendDownload(request: FetchRecord): void {
  writeJson(DOWNLOADS_RECORD, {
    what: 'Every request made by the station comparison, in the order made. Written by verification/station/run.ts as each request ends.',
    requests: [...readDownloads(), request],
  });
}

const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.json$/;

/** The evidence files of all days, in date order. */
export function readDayRecords(): DayRecord[] {
  const folder = inRepository(EVIDENCE_FOLDER);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => DAY_FILE.test(name))
    .sort()
    .map((name) => readJson(`${EVIDENCE_FOLDER}/${name}`) as DayRecord);
}

/** The version of the orbit library that is installed. */
export function orbitLibraryVersion(): string {
  const manifest = readJson('node_modules/satellite.js/package.json') as { version: string };
  return manifest.version;
}
