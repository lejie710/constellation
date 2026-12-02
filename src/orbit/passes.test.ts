import { describe, expect, it } from 'vitest';
import { DEFAULT_OBSERVER, isAbove, observerFrame } from '../core/observer-geometry.ts';
import {
  snapshotElementsCsv,
  STATION_ID,
  TEST_INSTANT_MS,
} from '../../tests/unit/orbit-fixtures.ts';
import {
  findNextPass,
  lookAt,
  PASS_COARSE_STEP_MS,
  PASS_SEARCH_HORIZON_MS,
  searchPass,
  type Sky,
} from './passes.ts';
import { loadElements } from './session.ts';

const frame = observerFrame(DEFAULT_OBSERVER);
const records = loadElements(snapshotElementsCsv()).records;
const station = records.find((r) => r.noradId === STATION_ID);
if (station === undefined) throw new Error('the station is not in the saved file');

const START = Date.UTC(2026, 0, 1, 0, 0, 0);
const HOUR = 3_600_000;

/** A sky with one parabolic pass: elevation `peakDeg` at `peakMs`, falling by `fall` degrees per second squared. */
function parabolaSky(peakMs: number, peakDeg: number, fall: number): Sky {
  return (timeMs) => {
    const seconds = (timeMs - peakMs) / 1000;
    return { elevationDeg: peakDeg - fall * seconds * seconds, azimuthDeg: 123, rangeKm: 1000 };
  };
}

describe('searchPass, on skies whose passes are known exactly', () => {
  it('finds the rise and the set to the second', () => {
    // 60 degrees at the peak, 10 degrees exactly 200 s either side: above from -199 s to +199 s.
    const peak = START + HOUR + 7000;
    const result = searchPass(parabolaSky(peak, 60, 50 / 200 ** 2), START, 72 * HOUR);
    expect(result.found).toBe(true);
    if (!result.found) return;
    // Exactly 10 degrees is not above, so the first second above is one after it.
    expect(result.pass.riseMs).toBe(peak - 199_000);
    expect(result.pass.setMs).toBe(peak + 200_000);
    expect(result.pass.culminationMs).toBe(peak);
    expect(result.pass.maxElevationDeg).toBe(60);
    expect(result.pass.underWay).toBe(false);
    expect(result.pass.riseAzimuthDeg).toBe(123);
  });

  it('finds a pass shorter than the coarse step that falls between two samples', () => {
    // Above for 9 seconds only, centred 10 s after a coarse sample.
    expect(PASS_COARSE_STEP_MS).toBe(20_000);
    const peak = START + HOUR + 10_000;
    const result = searchPass(parabolaSky(peak, 10.5, 0.5 / 4.5 ** 2), START, 72 * HOUR);
    expect(result.found).toBe(true);
    if (!result.found) return;
    expect(result.pass.riseMs).toBe(peak - 4000);
    expect(result.pass.setMs).toBe(peak + 5000);
    expect(result.pass.culminationMs).toBe(peak);
  });

  it('finds a rise in the last part of a horizon that is not a whole number of coarse steps', () => {
    // 50 s of search: two coarse steps and 10 s more. The object first is above 45 s in.
    const peak = START + 245_000;
    const sky = parabolaSky(peak, 60, 50 / 200 ** 2);
    expect(sky(START + 44_000)?.elevationDeg).toBeLessThan(10);
    const result = searchPass(sky, START, 50_000);
    expect(result.found).toBe(true);
    if (!result.found) return;
    expect(result.pass.riseMs).toBe(START + 46_000);
    expect(result.pass.setMs).toBeNull();
    expect(result.pass.underWay).toBe(false);
  });

  it('finds a set in the last part of such a horizon', () => {
    // Under way at the start; no longer above from 47 s in, inside a 50 s search.
    const peak = START - 153_000;
    const result = searchPass(parabolaSky(peak, 60, 50 / 200 ** 2), START, 50_000);
    expect(result.found).toBe(true);
    if (!result.found) return;
    expect(result.pass.underWay).toBe(true);
    expect(result.pass.setMs).toBe(START + 47_000);
  });

  it('says none within the horizon when the rise is one second after its end', () => {
    const peak = START + 250_000;
    const result = searchPass(parabolaSky(peak, 60, 50 / 200 ** 2), START, 50_000);
    expect(result).toEqual({
      found: false,
      reason: 'none_within_horizon',
      searchedUntilMs: START + 50_000,
    });
  });

  it('does not report a peak that only reaches the rule', () => {
    const result = searchPass(parabolaSky(START + HOUR, 10, 0.001), START, 3 * HOUR);
    expect(result).toEqual({
      found: false,
      reason: 'none_within_horizon',
      searchedUntilMs: START + 3 * HOUR,
    });
  });

  it('reports a pass that is under way, with the rise that already happened', () => {
    const peak = START + 60_000;
    const result = searchPass(parabolaSky(peak, 60, 50 / 200 ** 2), START, 72 * HOUR);
    expect(result.found).toBe(true);
    if (!result.found) return;
    expect(result.pass.underWay).toBe(true);
    expect(result.pass.riseMs).toBe(peak - 199_000);
    expect(result.pass.setMs).toBe(peak + 200_000);
    expect(result.pass.culminationMs).toBe(peak);
  });

  it('starts on the next whole second', () => {
    const result = searchPass(parabolaSky(START, 60, 50 / 200 ** 2), START + 199_000.5, 72 * HOUR);
    // At +199.0005 s the pass has one second left; the search starts at +200 s, when it is over.
    expect(result.found).toBe(false);
  });

  it('says so when nothing comes above within the horizon', () => {
    const never: Sky = () => ({ elevationDeg: -30, azimuthDeg: 0, rangeKm: 40_000 });
    expect(searchPass(never, START, PASS_SEARCH_HORIZON_MS)).toEqual({
      found: false,
      reason: 'none_within_horizon',
      searchedUntilMs: START + PASS_SEARCH_HORIZON_MS,
    });
  });

  it('reports an object that is always above without a rise or a set', () => {
    const always: Sky = (timeMs) => ({
      elevationDeg: 45 + Math.sin(timeMs / HOUR),
      azimuthDeg: 200,
      rangeKm: 36_000,
    });
    const result = searchPass(always, START, 6 * HOUR);
    expect(result.found).toBe(true);
    if (!result.found) return;
    expect(result.pass).toMatchObject({ riseMs: null, setMs: null, underWay: true });
    expect(result.pass.maxElevationDeg).toBeGreaterThan(45.99);
  });

  it('says so when the object cannot be placed at the start', () => {
    expect(searchPass(() => null, START, HOUR)).toEqual({
      found: false,
      reason: 'not_placeable',
      searchedUntilMs: START,
    });
  });
});

describe('findNextPass, on the space station over Penang', () => {
  const elevation = (timeMs: number) => lookAt(station, frame, timeMs)?.elevationDeg ?? NaN;
  const result = findNextPass(station, frame, TEST_INSTANT_MS);

  it('finds a pass whose ends are where the rule changes, second by second', () => {
    expect(result.found).toBe(true);
    if (!result.found) return;
    const { riseMs, setMs } = result.pass;
    if (riseMs === null || setMs === null) throw new Error('expected a rise and a set');
    expect(riseMs % 1000).toBe(0);
    expect(isAbove(elevation(riseMs))).toBe(true);
    expect(isAbove(elevation(riseMs - 1000))).toBe(false);
    expect(isAbove(elevation(setMs))).toBe(false);
    expect(isAbove(elevation(setMs - 1000))).toBe(true);
    // A pass of a low orbit above ten degrees lasts minutes, not hours.
    expect(setMs - riseMs).toBeGreaterThan(30_000);
    expect(setMs - riseMs).toBeLessThan(12 * 60_000);
  });

  it('is the first pass: the station is not above at any second before it', () => {
    if (!result.found || result.pass.riseMs === null) throw new Error('no pass');
    for (let t = TEST_INSTANT_MS; t < result.pass.riseMs; t += 1000) {
      if (isAbove(elevation(t))) throw new Error(`above at ${new Date(t).toISOString()}`);
    }
  });

  it('puts the highest point at the highest second of the pass', () => {
    if (!result.found || result.pass.riseMs === null || result.pass.setMs === null) {
      throw new Error('no pass');
    }
    let best = result.pass.riseMs;
    for (let t = result.pass.riseMs; t < result.pass.setMs; t += 1000) {
      if (elevation(t) > elevation(best)) best = t;
    }
    expect(result.pass.culminationMs).toBe(best);
    expect(result.pass.maxElevationDeg).toBe(elevation(best));
    expect(result.pass.maxElevationDeg).toBeGreaterThan(10);
  });

  it('finds the same pass when asked in the middle of it', () => {
    if (!result.found) throw new Error('no pass');
    const again = findNextPass(station, frame, result.pass.culminationMs);
    expect(again.found).toBe(true);
    if (!again.found) return;
    expect(again.pass).toEqual({ ...result.pass, underWay: true });
  });
});

describe('findNextPass, on objects that go round once a day', () => {
  const daily = records.filter((r) => Math.abs(r.meanMotionRevPerDay - 1.0027) < 0.0005);
  const withElevation = daily
    .map((r) => ({ r, el: lookAt(r, frame, TEST_INSTANT_MS)?.elevationDeg ?? NaN }))
    .sort((a, b) => b.el - a.el);

  it('reports one that hangs over the observer as above with no rise and no set', () => {
    const overhead = withElevation[0];
    if (overhead === undefined) throw new Error('no such object');
    expect(overhead.el).toBeGreaterThan(60);
    const result = findNextPass(overhead.r, frame, TEST_INSTANT_MS, 24 * HOUR);
    expect(result.found && result.pass).toMatchObject({
      riseMs: null,
      setMs: null,
      underWay: true,
    });
  });

  it('reports one on the far side of the Earth as not passing within the horizon', () => {
    const far = withElevation.at(-1);
    if (far === undefined) throw new Error('no such object');
    expect(far.el).toBeLessThan(-60);
    expect(findNextPass(far.r, frame, TEST_INSTANT_MS)).toEqual({
      found: false,
      reason: 'none_within_horizon',
      searchedUntilMs: TEST_INSTANT_MS + PASS_SEARCH_HORIZON_MS,
    });
  });
});
