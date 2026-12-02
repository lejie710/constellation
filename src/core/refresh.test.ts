import { describe, expect, it } from 'vitest';
import { LIVE_REFRESH_MIN_INTERVAL_MS, mayRefresh } from './refresh.ts';

const NOW = Date.UTC(2026, 11, 2, 9, 0, 0);

describe('mayRefresh', () => {
  it('waits six hours between two requests', () => {
    expect(LIVE_REFRESH_MIN_INTERVAL_MS).toBe(6 * 60 * 60 * 1000);
  });

  it('allows the first request of a visitor who has never asked', () => {
    expect(mayRefresh({ lastRequestMs: null, failedThisVisit: false }, NOW)).toBe(true);
  });

  it('refuses until a full interval has passed, and allows from exactly then', () => {
    const last = NOW - LIVE_REFRESH_MIN_INTERVAL_MS;
    expect(mayRefresh({ lastRequestMs: last + 1, failedThisVisit: false }, NOW)).toBe(false);
    expect(mayRefresh({ lastRequestMs: last, failedThisVisit: false }, NOW)).toBe(true);
    expect(mayRefresh({ lastRequestMs: last - 1, failedThisVisit: false }, NOW)).toBe(true);
  });

  it('refuses for the rest of the visit after any failure, however long ago the last request was', () => {
    expect(mayRefresh({ lastRequestMs: null, failedThisVisit: true }, NOW)).toBe(false);
    expect(
      mayRefresh(
        { lastRequestMs: NOW - 10 * LIVE_REFRESH_MIN_INTERVAL_MS, failedThisVisit: true },
        NOW,
      ),
    ).toBe(false);
  });

  it('refuses when the stored time is later than now', () => {
    expect(mayRefresh({ lastRequestMs: NOW + 60_000, failedThisVisit: false }, NOW)).toBe(false);
  });
});
