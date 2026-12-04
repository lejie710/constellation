import { eciToEcf, gstime, propagate } from 'satellite.js';
import { describe, expect, it } from 'vitest';
import { greenwichSiderealTimeRad, julianDate } from '../core/time.ts';
import {
  DECAYING_ROW,
  SAMPLE_ROW,
  snapshotElementsCsv,
  STATION_ID,
  TEST_INSTANT_MS,
} from '../../tests/unit/orbit-fixtures.ts';
import {
  MIN_ORBIT_ALTITUDE_KM,
  minutesSinceEpoch,
  MODEL_ERROR_DECAYED,
  propagateEcef,
  propagateTeme,
} from './propagate.ts';
import { buildRecord, type OrbitRecord } from './record.ts';
import { loadElements } from './session.ts';

function recordOf(row: Parameters<typeof buildRecord>[0]): OrbitRecord {
  const built = buildRecord(row);
  if (!built.ok) throw new Error('fixture did not build');
  return built.record;
}

const sample = recordOf(SAMPLE_ROW);
const decaying = recordOf(DECAYING_ROW);
const station = (() => {
  const found = loadElements(snapshotElementsCsv()).records.find((r) => r.noradId === STATION_ID);
  if (found === undefined) throw new Error('the station is not in the saved file');
  return found;
})();

describe('sidereal time', () => {
  it('is the angle the orbit library computes, to within the precision of a Julian date', () => {
    // The library takes a Julian date, which holds an instant to about 40 microseconds:
    // 3 x 10^-9 radians of rotation. The two must agree to that, at every date tried.
    for (let year = 1960; year <= 2056; year += 4) {
      for (const offsetMs of [0, 1, 86_399_999, 12_345_678]) {
        const timeMs = Date.UTC(year, 2, 9) + offsetMs;
        const difference = greenwichSiderealTimeRad(timeMs) - gstime(julianDate(timeMs));
        const wrapped = Math.abs(((difference + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
        expect(wrapped).toBeLessThan(1e-8);
      }
    }
  });
});

describe('minutesSinceEpoch', () => {
  it('is zero at the epoch, positive after it and negative before it', () => {
    expect(minutesSinceEpoch(sample, sample.epochMs)).toBe(0);
    expect(minutesSinceEpoch(sample, sample.epochMs + 90_000)).toBe(1.5);
    expect(minutesSinceEpoch(sample, sample.epochMs - 60_000)).toBe(-1);
  });
});

describe('propagateTeme', () => {
  it('places an object in low orbit at the height and speed of a low orbit', () => {
    const state = propagateTeme(sample, sample.epochMs + 3_600_000);
    expect(state.ok).toBe(true);
    if (!state.ok) return;
    const radius = Math.hypot(state.position.x, state.position.y, state.position.z);
    const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
    expect(radius).toBeGreaterThan(6378 + 300);
    expect(radius).toBeLessThan(6378 + 500);
    expect(speed).toBeGreaterThan(7.5);
    expect(speed).toBeLessThan(7.8);
  });

  it('propagates backwards from an epoch that is still to come', () => {
    const state = propagateTeme(sample, sample.epochMs - 6 * 3_600_000);
    expect(state.ok).toBe(true);
  });

  it('agrees with the library called with a date, to the precision that path has', () => {
    // The library's date path goes through a Julian date (about 40 microseconds),
    // which is about 0.3 m along the orbit. This path does not have that loss.
    const library = propagate(station.satrec, new Date(TEST_INSTANT_MS));
    const state = propagateTeme(station, TEST_INSTANT_MS);
    expect(library).not.toBeNull();
    expect(state.ok).toBe(true);
    if (!state.ok || library === null) return;
    const differenceKm = Math.hypot(
      state.position.x - library.position.x,
      state.position.y - library.position.y,
      state.position.z - library.position.z,
    );
    expect(differenceKm).toBeLessThan(0.001);
  });

  it('gives no position when the model reports an error, and says which', () => {
    const state = propagateTeme(decaying, decaying.epochMs + 60 * 60_000);
    expect(state.ok).toBe(false);
    if (state.ok) return;
    expect(state.reason).toBe('decayed');
    expect(state.modelError).toBe(MODEL_ERROR_DECAYED);
  });
});

describe('propagateEcef', () => {
  it('puts the space station where a low orbit of its inclination can be', () => {
    const state = propagateEcef(station, TEST_INSTANT_MS);
    expect(state.ok).toBe(true);
    if (!state.ok) return;
    expect(state.altitudeKm).toBeGreaterThan(370);
    expect(state.altitudeKm).toBeLessThan(460);
    const radius = Math.hypot(state.position.x, state.position.y, state.position.z);
    const latitude = (Math.asin(state.position.z / radius) * 180) / Math.PI;
    expect(Math.abs(latitude)).toBeLessThan(51.7);
    // Relative to the turning Earth a low orbit moves a little slower or faster than 7.66 km/s.
    const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
    expect(speed).toBeGreaterThan(7.0);
    expect(speed).toBeLessThan(8.0);
  });

  it("turns the model's frame into the Earth-fixed frame as the library's own conversion does", () => {
    const teme = propagateTeme(station, TEST_INSTANT_MS);
    const ecef = propagateEcef(station, TEST_INSTANT_MS);
    expect(teme.ok && ecef.ok).toBe(true);
    if (!teme.ok || !ecef.ok) return;
    const library = eciToEcf(teme.position, gstime(julianDate(TEST_INSTANT_MS)));
    expect(ecef.position.x).toBeCloseTo(library.x, 3);
    expect(ecef.position.y).toBeCloseTo(library.y, 3);
    expect(ecef.position.z).toBeCloseTo(library.z, 9);
  });

  it('keeps the distance from the centre and changes the speed by the turning of the Earth only', () => {
    const teme = propagateTeme(station, TEST_INSTANT_MS);
    const ecef = propagateEcef(station, TEST_INSTANT_MS);
    if (!teme.ok || !ecef.ok) throw new Error('not placed');
    const norm = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);
    expect(norm(ecef.position)).toBeCloseTo(norm(teme.position), 9);
    // The ground under the station moves at no more than 0.5 km/s.
    expect(Math.abs(norm(ecef.velocity) - norm(teme.velocity))).toBeLessThan(0.5);
    expect(norm(ecef.velocity)).not.toBeCloseTo(norm(teme.velocity), 3);
  });

  it('reports an object lower than any orbit as decayed, before the model itself gives up', () => {
    expect(MIN_ORBIT_ALTITUDE_KM).toBe(80);
    const at = (minutes: number) => decaying.epochMs + minutes * 60_000;
    const early = propagateEcef(decaying, at(30));
    expect(early.ok && early.altitudeKm > MIN_ORBIT_ALTITUDE_KM).toBe(true);
    // At 45 minutes the model still answers, with a position below 80 km.
    expect(propagateTeme(decaying, at(45)).ok).toBe(true);
    const low = propagateEcef(decaying, at(45));
    expect(low.ok).toBe(false);
    expect(!low.ok && low.reason).toBe('decayed');
    expect(!low.ok && low.modelError).toBeNull();
    const gone = propagateEcef(decaying, at(60));
    expect(!gone.ok && gone.modelError).toBe(MODEL_ERROR_DECAYED);
  });
});
