import { describe, expect, it } from 'vitest';
import {
  formatCount,
  formatCountdown,
  formatDurationMinutes,
  formatUtcDate,
  fractionAlone,
  fractionPhrase,
  SIMPLE_FRACTIONS,
} from './phrases.ts';

describe('formatCount', () => {
  it('groups digits in threes with commas', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(1000)).toBe('1,000');
    expect(formatCount(29401)).toBe('29,401');
    expect(formatCount(1234567)).toBe('1,234,567');
  });

  it('refuses a value that is not a count', () => {
    expect(() => formatCount(-1)).toThrow(RangeError);
    expect(() => formatCount(1.5)).toThrow(RangeError);
    expect(() => formatCount(Number.NaN)).toThrow(RangeError);
  });
});

describe('fractionPhrase', () => {
  it('names a share by the nearest simple fraction when it is close to one', () => {
    expect(fractionPhrase(11_181, 16_913)).toBe('Nearly two in three');
    expect(fractionPhrase(10_318, 16_913)).toBe('More than three in five');
    expect(fractionPhrase(1, 2)).toBe('About one in two');
    expect(fractionPhrase(9, 10)).toBe('About nine in ten');
  });

  it('prints a percentage when no simple fraction is within three points', () => {
    // 46.26 percent is 3.74 points from one half.
    expect(fractionPhrase(16_325, 35_293)).toBe('46 percent of');
    expect(fractionPhrase(0, 100)).toBe('0 percent of');
    expect(fractionPhrase(100, 100)).toBe('100 percent of');
    expect(fractionPhrase(1, 8)).toBe('13 percent of');
  });

  it('still names the fraction at exactly three points away, and not just beyond', () => {
    expect(fractionPhrase(53, 100)).toBe('More than one in two');
    expect(fractionPhrase(5301, 10_000)).toBe('53 percent of');
    expect(fractionPhrase(47, 100)).toBe('Nearly one in two');
    expect(fractionPhrase(4699, 10_000)).toBe('47 percent of');
  });

  it('says About within a quarter of a point, the edge included', () => {
    expect(fractionPhrase(5025, 10_000)).toBe('About one in two');
    expect(fractionPhrase(5026, 10_000)).toBe('More than one in two');
    expect(fractionPhrase(4975, 10_000)).toBe('About one in two');
    expect(fractionPhrase(4974, 10_000)).toBe('Nearly one in two');
  });

  it('takes the smaller fraction when two are equally near', () => {
    // 0.775 is 2.5 points from three quarters and from four fifths.
    expect(fractionPhrase(775, 1000)).toBe('More than three in four');
  });

  it('rounds a percentage half up, in whole numbers', () => {
    expect(fractionPhrase(145, 1000)).toBe('15 percent of');
    expect(fractionPhrase(144, 1000)).toBe('14 percent of');
  });

  it('has a second wording for a part of a whole', () => {
    expect(fractionPhrase(49, 100, 'whole')).toBe('Nearly half of');
    expect(fractionPhrase(2, 3, 'whole')).toBe('About two thirds of');
    expect(fractionPhrase(16_325, 35_293, 'whole')).toBe('46 percent of');
  });

  it('refuses a share that is not made of counts', () => {
    expect(() => fractionPhrase(1, 0)).toThrow(RangeError);
    expect(() => fractionPhrase(5, 4)).toThrow(RangeError);
    expect(() => fractionPhrase(-1, 4)).toThrow(RangeError);
    expect(() => fractionPhrase(0.5, 1)).toThrow(RangeError);
  });

  it('lists its fractions from the smallest to the largest', () => {
    const values = SIMPLE_FRACTIONS.map((f) => f.numerator / f.denominator);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });
});

describe('fractionAlone', () => {
  it('is the phrase without the word that joins it to what follows', () => {
    expect(fractionAlone(11_181, 16_913)).toBe('Nearly two in three');
    expect(fractionAlone(16_325, 35_293)).toBe('46 percent');
    expect(fractionAlone(49, 100, 'whole')).toBe('Nearly half');
  });
});

describe('formatUtcDate', () => {
  it('writes the day in UTC, in English, whatever the visitor uses', () => {
    expect(formatUtcDate(Date.UTC(2026, 10, 30, 23, 59, 59))).toBe('30 November 2026');
    expect(formatUtcDate(Date.UTC(2026, 11, 1, 0, 0, 0))).toBe('1 December 2026');
    expect(formatUtcDate(Date.UTC(1957, 9, 4))).toBe('4 October 1957');
  });

  it('refuses a value that is not an instant', () => {
    expect(() => formatUtcDate(Number.NaN)).toThrow(RangeError);
  });
});

describe('formatDurationMinutes', () => {
  it('uses minutes below two hours and hours with minutes from there', () => {
    expect(formatDurationMinutes(92.6)).toBe('93 minutes');
    expect(formatDurationMinutes(1)).toBe('1 minute');
    expect(formatDurationMinutes(119.4)).toBe('119 minutes');
    expect(formatDurationMinutes(120)).toBe('2 hours');
    expect(formatDurationMinutes(121)).toBe('2 hours 1 minute');
    expect(formatDurationMinutes(1436.07)).toBe('23 hours 56 minutes');
  });

  it('refuses a negative length of time', () => {
    expect(() => formatDurationMinutes(-1)).toThrow(RangeError);
  });
});

describe('formatCountdown', () => {
  it('shows minutes and seconds, and hours once there are any', () => {
    expect(formatCountdown(39 * 60_000 + 39_000)).toBe('39:39');
    expect(formatCountdown(59_499)).toBe('00:59');
    expect(formatCountdown(59_500)).toBe('01:00');
    expect(formatCountdown(2 * 3_600_000 + 5 * 60_000 + 9000)).toBe('2:05:09');
  });

  it('shows zero for a time already past', () => {
    expect(formatCountdown(-5000)).toBe('00:00');
  });
});
