/**
 * The page's side of the refresh. It is asked for only after the first
 * settled picture, when the browser is idle: nothing in this file, and
 * nothing it imports, is loaded before the first points.
 *
 * It decides whether this page refreshes at all (`refreshWanted`), reads how
 * many rows the snapshot's own files held and when its orbit data was
 * downloaded, starts the refresh worker and
 * hands its outcome back. The page gives a usable outcome to the orbit
 * worker; this file never touches the picture.
 */
import { DATA_PARAMETER, refreshWanted } from '../core/refresh.ts';
import {
  SNAPSHOT_FILES,
  type SnapshotAccounting,
  type SnapshotMeta,
} from '../core/snapshot.ts';
import { parseUtcTimestamp } from '../core/time.ts';
import type { RefreshOutcome } from './live-refresh.ts';
import type { RefreshStart } from './refresh.worker.ts';

/** How a visit's refresh ended, or `off` when this page does not refresh. */
export type RefreshResult = RefreshOutcome | { readonly kind: 'off' };

/** The part of a worker this file uses. */
interface RefreshPort {
  postMessage(message: RefreshStart): void;
  onmessage: ((event: { readonly data: RefreshOutcome }) => void) | null;
  onerror: ((event: { readonly message?: string }) => void) | null;
  terminate(): void;
}

/** Rows the snapshot's file of each query held, from the pipeline's accounting, in reading order. */
async function snapshotRows(): Promise<number[]> {
  const response = await fetch(`data/${SNAPSHOT_FILES.accounting}`);
  if (!response.ok) throw new Error(`The accounting answered ${String(response.status)}`);
  const accounting = (await response.json()) as SnapshotAccounting;
  return accounting.inputs.map((input) => input.rows_read);
}

/** When the snapshot's orbit data was downloaded, from its manifest. */
async function snapshotAtMs(): Promise<number> {
  const response = await fetch(`data/${SNAPSHOT_FILES.meta}`);
  if (!response.ok) throw new Error(`The manifest answered ${String(response.status)}`);
  const meta = (await response.json()) as SnapshotMeta;
  const atMs = parseUtcTimestamp(meta.elements_retrieved_utc);
  if (atMs === null) throw new Error('The manifest gives no time for the orbit data');
  return atMs;
}

/**
 * Runs this visit's refresh, once. Resolves with how it ended and never
 * rejects: a refresh that cannot begin leaves the page on its snapshot.
 */
export async function refreshOrbitData(page: {
  readonly search: URLSearchParams;
  readonly hostname: string;
}): Promise<RefreshResult> {
  const wanted = refreshWanted({
    parameter: page.search.get(DATA_PARAMETER),
    production: import.meta.env.PROD,
    hostname: page.hostname,
  });
  if (!wanted) return { kind: 'off' };
  const notBegun = (detail: string): RefreshOutcome => ({
    kind: 'snapshot',
    reason: 'not_begun',
    detail,
    requests: 0,
  });
  let rows: number[];
  let atMs: number;
  try {
    [rows, atMs] = await Promise.all([snapshotRows(), snapshotAtMs()]);
  } catch {
    return notBegun('the row counts or the date of the snapshot did not arrive');
  }
  return new Promise<RefreshOutcome>((resolve) => {
    let worker: RefreshPort;
    try {
      worker = new Worker(new URL('./refresh.worker.ts', import.meta.url), {
        type: 'module',
      }) as unknown as RefreshPort;
    } catch {
      resolve(notBegun('the refresh worker could not be started'));
      return;
    }
    worker.onmessage = (event) => {
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(notBegun('the refresh worker stopped'));
    };
    worker.postMessage({ snapshotRows: rows, snapshotAtMs: atMs });
  });
}
