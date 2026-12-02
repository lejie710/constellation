import { describe, expect, it } from 'vitest';
import {
  formatUtcTimestamp,
  greenwichSiderealTimeRad,
  J2000_EPOCH_MS,
  julianCenturiesSinceJ2000,
  julianDate,
  parseUtcTimestamp,
} from './time.ts';

const DEG_PER_RAD = 180 / Math.PI;

describe('julianDate', () => {
  it('gives the Julian date of the start of 1970 and of J2000.0', () => {
    expect(julianDate(0)).toBe(2440587.5);
    expect(J2000_EPOCH_MS).toBe(Date.UTC(2000, 0, 1, 12, 0, 0));
    expect(julianDate(J2000_EPOCH_MS)).toBe(2451545.0);
  });

  it('agrees with a worked example from the literature', () => {
    // Vallado, Fundamentals of Astrodynamics and Applications, example 3-4:
    // 26 October 1996, 14:20:00 UT is Julian date 2 450 383.097 222 22.
    expect(julianDate(Date.UTC(1996, 9, 26, 14, 20, 0))).toBeCloseTo(2450383.09722222, 8);
  });

  it('counts centuries from J2000.0', () => {
    expect(julianCenturiesSinceJ2000(J2000_EPOCH_MS)).toBe(0);
    expect(julianCenturiesSinceJ2000(J2000_EPOCH_MS + 36525 * 86_400_000)).toBe(1);
  });
});

describe('greenwichSiderealTimeRad', () => {
  it('agrees with a worked example from the literature', () => {
    // Vallado, example 3-5: 20 August 1992, 12:14 UT1 gives 152.578 787 810 degrees.
    const gmst = greenwichSiderealTimeRad(Date.UTC(1992, 7, 20, 12, 14, 0));
    expect(gmst * DEG_PER_RAD).toBeCloseTo(152.57878781, 7);
  });

  it('stays from 0 up to a full turn, before and after J2000.0', () => {
    for (let year = 1957; year <= 2060; year++) {
      for (const hour of [0, 5, 11, 17, 23]) {
        const gmst = greenwichSiderealTimeRad(Date.UTC(year, 5, 15, hour, 31, 7));
        expect(gmst).toBeGreaterThanOrEqual(0);
        expect(gmst).toBeLessThan(2 * Math.PI);
      }
    }
  });

  it('advances by one turn in one sidereal day', () => {
    const start = Date.UTC(2026, 10, 30, 3, 0, 0);
    // A mean sidereal day is 86 164.0905 seconds of UT.
    const later = start + 86_164_090.5;
    const difference = greenwichSiderealTimeRad(later) - greenwichSiderealTimeRad(start);
    const wrapped = Math.abs(((difference + Math.PI) % (2 * Math.PI)) - Math.PI);
    expect(wrapped).toBeLessThan(1e-7);
  });
});

describe('parseUtcTimestamp', () => {
  it('reads a timestamp without a zone letter as UTC, whatever the local zone is', () => {
    expect(parseUtcTimestamp('2026-11-30T18:34:30')).toBe(Date.UTC(2026, 10, 30, 18, 34, 30));
    expect(parseUtcTimestamp('2026-11-30T18:34:30Z')).toBe(Date.UTC(2026, 10, 30, 18, 34, 30));
  });

  it('keeps the microseconds as a fraction of a millisecond', () => {
    const ms = parseUtcTimestamp('2026-11-30T18:34:30.789408');
    expect(ms).not.toBeNull();
    // A double holds an instant of this century to about a quarter of a microsecond.
    expect(Math.abs((ms ?? 0) - Date.UTC(2026, 10, 30, 18, 34, 30) - 789.408)).toBeLessThan(0.0003);
  });

  it('reads a leap day and refuses a day that does not exist', () => {
    expect(parseUtcTimestamp('2024-02-29T00:00:00')).toBe(Date.UTC(2024, 1, 29));
    expect(parseUtcTimestamp('2026-02-29T00:00:00')).toBeNull();
    expect(parseUtcTimestamp('2026-04-31T00:00:00')).toBeNull();
  });

  it('refuses anything that is not a full timestamp', () => {
    for (const text of [
      '',
      '2026-11-30',
      '2026-11-30 18:34:30',
      '2026-13-01T00:00:00',
      '2026-11-30T24:00:00',
      '2026-11-30T18:60:00',
      '2026-11-30T18:34:60',
      '2026-11-30T18:34:30+08:00',
      '0026-11-30T18:34:30',
      '26-11-30T18:34:30',
    ]) {
      expect(parseUtcTimestamp(text), text).toBeNull();
    }
  });
});

describe('formatUtcTimestamp', () => {
  it('writes UTC to the whole second, rounding down', () => {
    expect(formatUtcTimestamp(Date.UTC(2026, 10, 30, 18, 34, 30) + 999.9)).toBe(
      '2026-11-30T18:34:30Z',
    );
  });
});
