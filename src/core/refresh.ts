/**
 * The rule for asking the publisher for newer orbit data. Stated here once;
 * the code that fetches calls {@link mayRefresh} and does nothing else to
 * decide.
 *
 * The publisher updates its files a few times a day and asks that a client
 * download a file once per update and not retry. So: at most one request in
 * six hours for a visitor, and after any failure no further request for the
 * rest of the visit.
 */
import { MS_PER_HOUR } from './time.ts';
import type { EpochMs } from './types.ts';

/** The shortest time between two requests for orbit data by one visitor. */
export const LIVE_REFRESH_MIN_INTERVAL_MS = 6 * MS_PER_HOUR;

/** What the fetching code knows when it asks whether it may fetch. */
export interface RefreshState {
  /** When this visitor's browser last sent a request, whatever the outcome; `null` if never. */
  readonly lastRequestMs: EpochMs | null;
  /** True once any request of this visit ended in anything but success. */
  readonly failedThisVisit: boolean;
}

/**
 * Whether a request for orbit data may be sent now. No, after a failure in
 * this visit; no, until a full interval has passed since the last request;
 * no, when the stored time is in the future (a clock that was set back is not
 * a licence to fetch on every load).
 */
export function mayRefresh(state: RefreshState, nowMs: EpochMs): boolean {
  if (state.failedThisVisit) return false;
  if (state.lastRequestMs === null) return true;
  return nowMs - state.lastRequestMs >= LIVE_REFRESH_MIN_INTERVAL_MS;
}
