import { describe, expect, it } from 'vitest';
import { DEG_PER_RAD } from './geodesy.ts';
import { sunDirectionEcef } from './sun.ts';

const at = (text: string): number => Date.parse(text);
const latitudeDeg = (v: { z: number }): number => Math.asin(v.z) * DEG_PER_RAD;
const longitudeDeg = (v: { x: number; y: number }): number => Math.atan2(v.y, v.x) * DEG_PER_RAD;

describe('the direction of the Sun', () => {
  it('is a unit vector', () => {
    const v = sunDirectionEcef(at('2026-12-03T04:00:00Z'));
    expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(1, 12);
  });

  it('stands over the equator at the March equinox', () => {
    // The equinox of 2026 falls on 20 March at 14:46 UTC.
    expect(Math.abs(latitudeDeg(sunDirectionEcef(at('2026-03-20T14:46:00Z'))))).toBeLessThan(0.05);
  });

  it('stands over the northern tropic at the June solstice and the southern in December', () => {
    expect(latitudeDeg(sunDirectionEcef(at('2026-06-21T08:25:00Z')))).toBeCloseTo(23.44, 1);
    expect(latitudeDeg(sunDirectionEcef(at('2026-12-21T20:50:00Z')))).toBeCloseTo(-23.44, 1);
  });

  it('is over the Greenwich meridian at noon UTC, give or take the equation of time', () => {
    // Around 15 April the equation of time is close to zero.
    expect(Math.abs(longitudeDeg(sunDirectionEcef(at('2026-04-15T12:00:00Z'))))).toBeLessThan(0.3);
    // In early November the Sun crosses the meridian about 16 minutes before noon, so at noon
    // it already stands four degrees to the west.
    expect(longitudeDeg(sunDirectionEcef(at('2026-11-03T12:00:00Z')))).toBeCloseTo(-4.1, 0);
  });

  it('moves west by fifteen degrees an hour', () => {
    const a = longitudeDeg(sunDirectionEcef(at('2026-04-15T12:00:00Z')));
    const b = longitudeDeg(sunDirectionEcef(at('2026-04-15T13:00:00Z')));
    expect(a - b).toBeCloseTo(15, 1);
  });
});
