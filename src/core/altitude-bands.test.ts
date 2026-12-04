import { describe, expect, it } from 'vitest';
import { ALTITUDE_BANDS, altitudeBand } from './altitude-bands.ts';

describe('altitudeBand', () => {
  it('names the four bands', () => {
    expect(altitudeBand(420)).toBe('low');
    expect(altitudeBand(20_200)).toBe('medium');
    expect(altitudeBand(35_786)).toBe('belt');
    expect(altitudeBand(70_000)).toBe('high');
  });

  it('gives an edge to the band above it', () => {
    expect(altitudeBand(1999.999)).toBe('low');
    expect(altitudeBand(2000)).toBe('medium');
    expect(altitudeBand(29_999.999)).toBe('medium');
    expect(altitudeBand(30_000)).toBe('belt');
    expect(altitudeBand(39_999.999)).toBe('belt');
    expect(altitudeBand(40_000)).toBe('high');
  });

  it('has no band for a height that is not a number', () => {
    expect(altitudeBand(Number.NaN)).toBeNull();
  });

  it('covers every height once: each band starts where the one below ends', () => {
    expect(ALTITUDE_BANDS[0]?.fromKm).toBe(-Infinity);
    expect(ALTITUDE_BANDS.at(-1)?.toKm).toBe(Infinity);
    for (let i = 1; i < ALTITUDE_BANDS.length; i++) {
      expect(ALTITUDE_BANDS[i]?.fromKm).toBe(ALTITUDE_BANDS[i - 1]?.toKm);
    }
  });
});
