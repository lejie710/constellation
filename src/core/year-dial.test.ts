import { describe, expect, it } from 'vitest';
import {
  curvePath,
  curveTicks,
  dialReading,
  lastYearFrom,
  markerPlace,
  MARKER_HIGH_SHARE,
} from './year-dial.ts';

describe('the dial: from a share of scroll to a year', () => {
  it('begins on the first year and rests on the last', () => {
    expect(dialReading(0, 1957, 2026)).toEqual({ yearExact: 1957, year: 1957 });
    expect(dialReading(1, 1957, 2026)).toEqual({ yearExact: 2027, year: 2026 });
    expect(dialReading(-1, 1957, 2026).year).toBe(1957);
    expect(dialReading(2, 1957, 2026).year).toBe(2026);
  });

  it('gives every year the same length of scroll, the last one included', () => {
    const years = 2026 - 1957 + 1;
    for (let k = 0; k < years; k++) {
      // The middle of each year's stretch shows that year.
      expect(dialReading((k + 0.5) / years, 1957, 2026).year).toBe(1957 + k);
    }
    expect(dialReading(33.5 / 70, 1957, 2026).yearExact).toBeCloseTo(1990.5, 9);
  });

  it('shows the last year from the share that lastYearFrom names', () => {
    const from = lastYearFrom(1957, 2026);
    expect(from).toBeCloseTo(69 / 70, 12);
    expect(dialReading(from - 0.001, 1957, 2026).year).toBe(2025);
    expect(dialReading(from + 0.001, 1957, 2026).year).toBe(2026);
  });

  it('refuses a last year before the first', () => {
    expect(() => dialReading(0.5, 2026, 1957)).toThrow(RangeError);
  });
});

describe('the curve', () => {
  it('draws one corner per year, the largest value at the top of its box', () => {
    expect(curvePath([0, 50, 100])).toBe('M0.0 100.00L500.0 50.00L1000.0 0.00');
  });

  it('refuses a curve with nothing to show', () => {
    expect(() => curvePath([5])).toThrow(RangeError);
    expect(() => curvePath([0, 0])).toThrow(RangeError);
  });

  it('ticks the first year, the last year and the settled years clear of the last', () => {
    expect(curveTicks(1957, 2026).map((tick) => [tick.year, tick.edge])).toEqual([
      [1957, 'first'],
      [1980, 'inner'],
      [2000, 'inner'],
      [2026, 'last'],
    ]);
    expect(curveTicks(1957, 2026)[1]?.share).toBeCloseTo(23 / 69, 12);
    // A last year too close to an inner tick drops that tick.
    expect(curveTicks(1957, 2005).map((tick) => tick.year)).toEqual([1957, 1980, 2005]);
    expect(curveTicks(1990, 2026).map((tick) => tick.year)).toEqual([1990, 2000, 2026]);
  });
});

describe('the marker on the curve', () => {
  const values = [0, 10, 40, 100];

  it('stands on a year’s own value, and between two years on the line between them', () => {
    expect(markerPlace(1, values)).toEqual({
      xShare: 1 / 3,
      yShare: 0.9,
      early: true,
      high: false,
    });
    const between = markerPlace(2.5, values);
    expect(between.xShare).toBeCloseTo(2.5 / 3, 12);
    expect(between.yShare).toBeCloseTo(1 - 70 / 100, 12);
  });

  it('writes its value to the right in the first half and under itself near the top', () => {
    expect(markerPlace(1.4, values).early).toBe(true);
    expect(markerPlace(1.6, values).early).toBe(false);
    expect(markerPlace(3, values).high).toBe(true);
    expect(MARKER_HIGH_SHARE).toBe(0.7);
    expect(markerPlace(2.5, values).high).toBe(false);
  });

  it('stays on the curve when asked for a place off either end', () => {
    expect(markerPlace(-2, values).xShare).toBe(0);
    expect(markerPlace(9, values)).toMatchObject({ xShare: 1, yShare: 0 });
  });
});
