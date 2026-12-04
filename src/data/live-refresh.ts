/**
 * One visit's refresh of the orbit data, from the first look into the
 * browser's own storage to the element-set text the orbit worker reloads.
 *
 * It decides nothing: when a round may be asked for, what a usable body is
 * and which copy of an object is kept are the rules of `src/core/refresh.ts`.
 * What it adds is the order of events, which is itself part of the
 * publisher's rules: the time of a round is stored before its first request
 * is sent, the three requests go one after another, and the first thing that
 * is not a whole success ends the round for good. Texts an earlier round
 * brought whole stay stored through a round that fails, and are then what
 * the visit uses: no request is added by that.
 *
 * Everything it touches (the clock, the storage, the network) is handed in,
 * so the same function runs in the worker and in a test.
 */
import {
  checkElementFile,
  elementsCsvOf,
  keepOnePerObject,
  REFRESH_QUERIES,
  refreshPlan,
  storedDataUsable,
  type FetchedRow,
  type StoredRound,
} from '../core/refresh.ts';
import type { EpochMs } from '../core/types.ts';

/** What one request came back with: the status and, for a success, the body. */
export interface FetchedText {
  readonly status: number;
  readonly text: string;
}

/** What a refresh needs of the world around it. */
export interface RefreshDeps {
  now(): EpochMs;
  /**
   * Reads the stored round and, in the same step, stores what `next` makes
   * of it, unless that is `null`: no other tab or worker can read or write
   * between the two. Resolves with what `next` was given once the step is
   * committed. Rejects when the storage cannot be used.
   */
  exchange(next: (stored: StoredRound | null) => StoredRound | null): Promise<StoredRound | null>;
  /** Replaces the stored round. Rejects when the storage cannot be written. */
  write(round: StoredRound): Promise<void>;
  /** One request, once. Rejects on a network failure. */
  fetchText(url: string): Promise<FetchedText>;
  /** Rows the snapshot's file of each query held, in the order of `REFRESH_QUERIES`. */
  readonly snapshotRows: readonly number[];
  /** When the snapshot's own orbit data was downloaded: stored texts older than it are not used. */
  readonly snapshotAtMs: EpochMs;
}

/** Why a visit stays on the snapshot. */
export type SnapshotReason =
  /** The refresh could not begin: the snapshot's row counts or the worker did not arrive. */
  | 'not_begun'
  /** The last round did not succeed, or cannot be dated, and the interval has not passed. */
  | 'waiting'
  /** The browser's storage cannot be used, so a round could not be remembered: none is asked for. */
  | 'no_storage'
  /** A request was answered with a status other than 200. */
  | 'http_status'
  /** A request did not complete. */
  | 'network'
  /** A body was not the expected CSV. */
  | 'not_the_expected_csv';

/** How a visit's refresh ended. */
export type RefreshOutcome =
  | {
      /**
       * `fetched`: a round was requested now and succeeded whole. `stored`: an earlier round's
       * texts are used and nothing was requested. `kept`: a round was requested now and did not
       * succeed, and the texts of an earlier round are used.
       */
      readonly kind: 'fetched' | 'stored' | 'kept';
      /** When the round that brought these texts began: the date of this data. */
      readonly requestedAtMs: EpochMs;
      /** One element set per object, as element-set CSV text. */
      readonly elementsCsv: string;
      readonly rowsRead: number;
      /** Copies the duplicate rule merged away. */
      readonly merged: number;
      /** Requests sent in this visit. */
      readonly requests: number;
      /** For `kept`: how this visit's round ended. */
      readonly failed?: { readonly reason: SnapshotReason; readonly detail: string };
    }
  | {
      readonly kind: 'snapshot';
      readonly reason: SnapshotReason;
      /** What exactly was met, for a reader of the evidence: the status, the query, the line. */
      readonly detail: string;
      /** Requests sent in this visit. */
      readonly requests: number;
    };

/** The files of a round as rows, or the first reason one of them is not the expected CSV. */
function checked(
  files: readonly string[],
  snapshotRows: readonly number[],
): { ok: true; files: FetchedRow[][] } | { ok: false; reason: string } {
  const all: FetchedRow[][] = [];
  for (let i = 0; i < REFRESH_QUERIES.length; i++) {
    const file = checkElementFile(files[i] ?? '', snapshotRows[i] ?? 0);
    if (!file.ok) return { ok: false, reason: `file ${String(i + 1)}: ${file.reason}` };
    all.push([...file.rows]);
  }
  return { ok: true, files: all };
}

/**
 * Runs one visit's refresh, once. It never throws and never asks twice: the
 * caller calls it once in a visit, and whatever it returns is final for that
 * visit.
 */
export async function runRefresh(deps: RefreshDeps): Promise<RefreshOutcome> {
  const snapshot = (reason: SnapshotReason, detail: string, requests: number): RefreshOutcome => ({
    kind: 'snapshot',
    reason,
    detail,
    requests,
  });
  const use = (
    kind: 'fetched' | 'stored' | 'kept',
    requestedAtMs: EpochMs,
    files: FetchedRow[][],
    requests: number,
    failed?: { reason: SnapshotReason; detail: string },
  ): RefreshOutcome => {
    const one = keepOnePerObject(files);
    return {
      kind,
      requestedAtMs,
      elementsCsv: elementsCsvOf(one.kept),
      rowsRead: one.rowsRead,
      merged: one.merged,
      requests,
      ...(failed === undefined ? {} : { failed }),
    };
  };

  // The stored round is read and, when a round may be asked for, this round is stored in its
  // place in one step, before its first request leaves. So a page closed half-way, or a failure
  // of any kind, still counts as this browser's round for the next six hours, and of two tabs
  // opened together only one finds that it may ask.
  const nowMs = deps.now();
  let plan = 'wait' as ReturnType<typeof refreshPlan>;
  let stored: StoredRound | null;
  try {
    stored = await deps.exchange((held) => {
      plan = refreshPlan(held, nowMs, deps.snapshotAtMs);
      if (plan !== 'request') return null;
      // Texts an earlier round brought stay beside the new round's time, unless they may no
      // longer be used: a round that fails does not throw away what the browser holds.
      const keep = storedDataUsable(held, nowMs, deps.snapshotAtMs);
      return {
        requestedAtMs: nowMs,
        files: keep ? (held?.files ?? null) : null,
        filesAtMs: keep ? (held?.filesAtMs ?? null) : null,
      };
    });
  } catch {
    return snapshot('no_storage', 'the storage could not be used, so no round was asked for', 0);
  }
  if (plan === 'wait') {
    return snapshot('waiting', 'the last round is younger than the interval and holds no data', 0);
  }
  // The texts the browser held when this visit began, as rows, when they may be used and read.
  const held = storedDataUsable(stored, nowMs, deps.snapshotAtMs)
    ? checked(stored?.files ?? [], deps.snapshotRows)
    : null;
  if (plan === 'use_stored') {
    // A stored round that no longer reads is not asked for again before its interval has passed.
    if (held?.ok !== true) {
      return snapshot(
        'waiting',
        `the stored round is not usable: ${held?.reason ?? 'no texts'}`,
        0,
      );
    }
    return use('stored', stored?.filesAtMs ?? nowMs, held.files, 0);
  }
  /** This visit's round has failed: the earlier round's texts when there are some, else the snapshot. */
  const ended = (reason: SnapshotReason, detail: string, sent: number): RefreshOutcome =>
    held?.ok === true
      ? use('kept', stored?.filesAtMs ?? nowMs, held.files, sent, { reason, detail })
      : snapshot(reason, detail, sent);

  const texts: string[] = [];
  const rows: FetchedRow[][] = [];
  let requests = 0;
  for (let i = 0; i < REFRESH_QUERIES.length; i++) {
    const url = REFRESH_QUERIES[i] ?? '';
    let answer: FetchedText;
    requests++;
    try {
      answer = await deps.fetchText(url);
    } catch {
      return ended('network', `request ${String(i + 1)} did not complete`, requests);
    }
    if (answer.status !== 200) {
      return ended(
        'http_status',
        `request ${String(i + 1)} was answered ${String(answer.status)}`,
        requests,
      );
    }
    const file = checkElementFile(answer.text, deps.snapshotRows[i] ?? 0);
    if (!file.ok) {
      return ended('not_the_expected_csv', `file ${String(i + 1)}: ${file.reason}`, requests);
    }
    texts.push(answer.text);
    rows.push([...file.rows]);
  }
  try {
    await deps.write({ requestedAtMs: nowMs, files: texts, filesAtMs: nowMs });
  } catch {
    // The data is in hand and is used for this visit; the stored round keeps what it held.
  }
  return use('fetched', nowMs, rows, requests);
}
