import { describe, expect, it } from 'vitest';
import {
  crossingsBetween,
  Ticker,
  TICKER_LINES,
  TICKER_MIN_GAP_MS,
  type Crossing,
} from './ticker.ts';

const crossing = (index: number, timeMs: number, type: Crossing['type'] = 'rise'): Crossing => ({
  index,
  type,
  timeMs,
  azimuthDeg: 90,
});
const first = (): number => 0;

describe('the crossings between two answers', () => {
  it('are the objects whose mark changed, with the direction at the later answer', () => {
    const found = crossingsBetween(
      new Float32Array([9, 11, 30, 5]),
      new Float32Array([11, 9, 31, 4]),
      new Float32Array([10, 200, 0, 0]),
      new Uint8Array([0, 1, 1, 0]),
      new Uint8Array([1, 0, 1, 0]),
      5000,
    );
    expect(found).toEqual([
      { index: 0, type: 'rise', timeMs: 5000, azimuthDeg: 10 },
      { index: 1, type: 'set', timeMs: 5000, azimuthDeg: 200 },
    ]);
  });

  it('are not made of an object that could not be placed at either answer', () => {
    const found = crossingsBetween(
      new Float32Array([NaN, 20]),
      new Float32Array([20, NaN]),
      new Float32Array([0, 0]),
      new Uint8Array([0, 1]),
      new Uint8Array([1, 0]),
      1,
    );
    expect(found).toEqual([]);
  });
});

describe('the ticker', () => {
  it('shows a crossing at once when nothing was shown before', () => {
    const ticker = new Ticker(first);
    expect(ticker.offer([crossing(1, 1000)], 1000)).toEqual(crossing(1, 1000));
    expect(ticker.shown).toEqual([crossing(1, 1000)]);
  });

  it('shows at most one in each gap, however many cross', () => {
    const ticker = new Ticker(first);
    let shown = 0;
    for (let timeMs = 0; timeMs < 20 * TICKER_MIN_GAP_MS; timeMs += 1000) {
      const latest = ticker.offer(
        [crossing(timeMs, timeMs), crossing(timeMs + 1, timeMs), crossing(timeMs + 2, timeMs)],
        timeMs,
      );
      if (latest !== null) shown++;
    }
    expect(shown).toBe(20);
    expect(ticker.occurred).toBe(3 * 20 * (TICKER_MIN_GAP_MS / 1000));
  });

  it('does not show one sooner than a gap after the last', () => {
    const ticker = new Ticker(first);
    ticker.offer([crossing(1, 0)], 0);
    expect(ticker.offer([crossing(2, TICKER_MIN_GAP_MS - 1)], TICKER_MIN_GAP_MS - 1)).toBeNull();
    expect(ticker.offer([], TICKER_MIN_GAP_MS)).toEqual(crossing(2, TICKER_MIN_GAP_MS - 1));
  });

  it('chooses among all that waited, and then lets the others go', () => {
    const ticker = new Ticker((count) => count - 1);
    ticker.offer([crossing(1, 0)], 0);
    ticker.offer([crossing(2, 1000), crossing(3, 1000)], 1000);
    expect(ticker.offer([crossing(4, 2000)], 2000)).toEqual(crossing(4, 2000));
    expect(ticker.offer([], 4000)).toBeNull();
  });

  it('drops a crossing that waited longer than two gaps', () => {
    const ticker = new Ticker(first);
    ticker.offer([crossing(1, 0)], 0);
    ticker.offer([crossing(2, 100)], 100);
    // No answer for a long while: the old crossing is no longer now.
    expect(ticker.offer([], 100 + 2 * TICKER_MIN_GAP_MS + 1)).toBeNull();
  });

  it('keeps its lines newest first, and no more than it shows', () => {
    const ticker = new Ticker(first);
    for (let n = 0; n < TICKER_LINES + 2; n++) {
      ticker.offer([crossing(n, n * TICKER_MIN_GAP_MS)], n * TICKER_MIN_GAP_MS);
    }
    expect(ticker.shown).toHaveLength(TICKER_LINES);
    expect(ticker.shown.map((entry) => entry.index)).toEqual([4, 3, 2]);
  });

  it('forgets everything when the sky is another', () => {
    const ticker = new Ticker(first);
    ticker.offer([crossing(1, 0)], 0);
    ticker.clear();
    expect(ticker.shown).toEqual([]);
    expect(ticker.occurred).toBe(0);
    expect(ticker.offer([crossing(2, 10)], 10)).toEqual(crossing(2, 10));
  });

  it('survives a chooser that answers out of range', () => {
    const ticker = new Ticker(() => 99);
    expect(ticker.offer([crossing(1, 0), crossing(2, 0)], 0)).toEqual(crossing(2, 0));
  });
});
