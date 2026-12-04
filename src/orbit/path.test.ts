import { describe, expect, it } from 'vitest';
import { EARTH_ROTATION_RATE_RAD_S } from '../core/frames.ts';
import {
  DECAYING_ROW,
  snapshotElementsCsv,
  STATION_ID,
  TEST_INSTANT_MS,
} from '../../tests/unit/orbit-fixtures.ts';
import { nextRevolutionPath, orbitPath } from './path.ts';
import { propagateEcef } from './propagate.ts';
import { buildRecord, revolutionPeriodS } from './record.ts';
import { loadElements } from './session.ts';

const records = loadElements(snapshotElementsCsv()).records;
const station = records.find((r) => r.noradId === STATION_ID);
if (station === undefined) throw new Error('the station is not in the saved file');

const point = (path: Float32Array, k: number) => ({
  x: path[k * 3] ?? NaN,
  y: path[k * 3 + 1] ?? NaN,
  z: path[k * 3 + 2] ?? NaN,
});

describe('orbitPath', () => {
  it('has one position more than it has steps, the first at the start and the last at the end', () => {
    const path = orbitPath(station, TEST_INSTANT_MS, 600, 10);
    expect(path).toHaveLength(11 * 3);
    for (const [k, timeMs] of [
      [0, TEST_INSTANT_MS],
      [5, TEST_INSTANT_MS + 300_000],
      [10, TEST_INSTANT_MS + 600_000],
    ] as const) {
      const state = propagateEcef(station, timeMs);
      if (!state.ok) throw new Error('not placed');
      expect(point(path, k).x).toBe(Math.fround(state.position.x));
      expect(point(path, k).y).toBe(Math.fround(state.position.y));
      expect(point(path, k).z).toBe(Math.fround(state.position.z));
    }
  });

  it('breaks where a position cannot be computed', () => {
    const built = buildRecord(DECAYING_ROW);
    if (!built.ok) throw new Error('fixture did not build');
    // From 30 to 60 minutes after the epoch: placed at first, not at the end.
    const path = orbitPath(built.record, built.record.epochMs + 30 * 60_000, 1800, 6);
    expect(point(path, 0).x).not.toBeNaN();
    expect(point(path, 6).x).toBeNaN();
    expect(point(path, 6).z).toBeNaN();
  });

  it('refuses a path with no steps or no duration', () => {
    expect(() => orbitPath(station, TEST_INSTANT_MS, 600, 0)).toThrow(RangeError);
    expect(() => orbitPath(station, TEST_INSTANT_MS, 600, 2.5)).toThrow(RangeError);
    expect(() => orbitPath(station, TEST_INSTANT_MS, 0, 10)).toThrow(RangeError);
  });
});

describe('nextRevolutionPath', () => {
  it('does not close: after one revolution the Earth has turned under a low orbit', () => {
    const steps = 288;
    const path = nextRevolutionPath(station, TEST_INSTANT_MS, steps);
    const first = point(path, 0);
    const last = point(path, steps);
    // Nearly the same height and latitude, further west by about the angle the Earth turned.
    expect(Math.hypot(last.x, last.y, last.z)).toBeCloseTo(
      Math.hypot(first.x, first.y, first.z),
      -1,
    );
    const longitude = (p: typeof first) => Math.atan2(p.y, p.x);
    const shift = longitude(first) - longitude(last);
    const wrapped = ((shift + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const turned = EARTH_ROTATION_RATE_RAD_S * revolutionPeriodS(station);
    expect(wrapped).toBeGreaterThan(turned * 0.9);
    expect(wrapped).toBeLessThan(turned * 1.1);
  });

  it('is nearly a point for an object that goes round once a day', () => {
    const geostationary = records
      .filter((r) => Math.abs(r.meanMotionRevPerDay - 1.0027) < 0.0001)
      .map((r) => ({ r, path: nextRevolutionPath(r, TEST_INSTANT_MS, 48) }))
      .map(({ r, path }) => {
        const first = point(path, 0);
        let widest = 0;
        for (let k = 1; k <= 48; k++) {
          const p = point(path, k);
          widest = Math.max(widest, Math.hypot(p.x - first.x, p.y - first.y, p.z - first.z));
        }
        return { id: r.noradId, widest };
      })
      .sort((a, b) => a.widest - b.widest);
    // The stillest of them moves less than 100 km in a day, at 42,000 km from the centre.
    expect(geostationary[0]?.widest).toBeLessThan(100);
  });
});
