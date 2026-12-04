/**
 * The worker entry of the refresh: it gives `runRefresh` the real clock, the
 * real storage and the real network, runs it once and posts how it ended.
 * All the logic is in `live-refresh.ts`, which is tested without a worker.
 *
 * It runs in a worker of its own so that reading several megabytes of text
 * never holds up a picture, and so that the orbit worker keeps answering
 * once a second while the requests are under way.
 */
import { REQUEST_OPTIONS } from '../core/refresh.ts';
import { runRefresh, type RefreshOutcome } from './live-refresh.ts';
import { exchangeStoredRound, writeStoredRound } from './refresh-store.ts';

/** Page to worker: begin, once. */
export interface RefreshStart {
  /** Rows the snapshot's file of each query held, in the order of the queries. */
  readonly snapshotRows: readonly number[];
  /** When the snapshot's own orbit data was downloaded. */
  readonly snapshotAtMs: number;
}

interface WorkerScope {
  onmessage: ((event: { readonly data: RefreshStart }) => void) | null;
  postMessage(message: RefreshOutcome): void;
}

const scope = self as unknown as WorkerScope;
let begun = false;

scope.onmessage = (event) => {
  // One round in a visit: a second message is not a second attempt.
  if (begun) return;
  begun = true;
  void runRefresh({
    now: () => Date.now(),
    exchange: exchangeStoredRound,
    write: writeStoredRound,
    snapshotRows: event.data.snapshotRows,
    snapshotAtMs: event.data.snapshotAtMs,
    fetchText: async (url) => {
      // One request, sent as the rule states: nothing of the visitor with it, no stored copy
      // for an answer, and a redirect is a failure, not a second request.
      const response = await fetch(url, REQUEST_OPTIONS);
      return {
        status: response.status,
        text: response.status === 200 ? await response.text() : '',
      };
    },
  }).then((outcome) => {
    scope.postMessage(outcome);
  });
};
