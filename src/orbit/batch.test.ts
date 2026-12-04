import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OBSERVER,
  horizonCrossing,
  isAbove,
  lookAngles,
  observerFrame,
} from '../core/observer-geometry.ts';
import {
  DECAYING_ROW,
  SAMPLE_ROW,
  snapshotElementsCsv,
  TEST_INSTANT_MS,
} from '../../tests/unit/orbit-fixtures.ts';
import { allocateBatch, batchBuffers, findCrossings, propagateBatch } from './batch.ts';
import { propagateEcef } from './propagate.ts';
import { FAILURE_CODE } from './protocol.ts';
import { buildRecord, type OrbitRecord } from './record.ts';
import { loadElements } from './session.ts';

const frame = observerFrame(DEFAULT_OBSERVER);
const records = loadElements(snapshotElementsCsv()).records;

function recordOf(row: Parameters<typeof buildRecord>[0]): OrbitRecord {
  const built = buildRecord(row);
  if (!built.ok) throw new Error('fixture did not build');
  return built.record;
}

describe('propagateBatch', () => {
  const arrays = allocateBatch(records.length);
  const summary = propagateBatch(records, TEST_INSTANT_MS, frame, arrays);

  it('gives every object the result of placing that object alone', () => {
    // Every 97th object, compared with the single-object function in double precision.
    for (let i = 0; i < records.length; i += 97) {
      const record = records[i];
      if (record === undefined) throw new Error('unreachable');
      const single = propagateEcef(record, TEST_INSTANT_MS);
      expect(single.ok).toBe(arrays.placed[i] === 1);
      if (!single.ok) continue;
      const look = lookAngles(frame, single.position.x, single.position.y, single.position.z);
      expect(arrays.positionsEcefKm[i * 3]).toBe(Math.fround(single.position.x));
      expect(arrays.positionsEcefKm[i * 3 + 1]).toBe(Math.fround(single.position.y));
      expect(arrays.positionsEcefKm[i * 3 + 2]).toBe(Math.fround(single.position.z));
      expect(arrays.velocitiesEcefKmS[i * 3]).toBe(Math.fround(single.velocity.x));
      expect(arrays.elevationDeg[i]).toBe(Math.fround(look.elevationDeg));
      expect(arrays.azimuthDeg[i]).toBe(Math.fround(look.azimuthDeg));
      expect(arrays.rangeKm[i]).toBe(Math.fround(look.rangeKm));
      expect(arrays.altitudeKm[i]).toBe(Math.fround(single.altitudeKm));
      expect(arrays.above[i]).toBe(isAbove(look.elevationDeg) ? 1 : 0);
    }
  });

  it('counts what it marks', () => {
    const sum = (array: Uint8Array) => array.reduce((n, v) => n + v, 0);
    expect(summary.placedCount).toBe(sum(arrays.placed));
    expect(summary.aboveCount).toBe(sum(arrays.above));
    expect(summary.futureEpochCount).toBe(
      records.filter((r, i) => arrays.placed[i] === 1 && r.epochMs > TEST_INSTANT_MS).length,
    );
    // Some of the sky is always above an observer, and most of it never is.
    expect(summary.aboveCount).toBeGreaterThan(0);
    expect(summary.aboveCount).toBeLessThan(records.length / 2);
  });

  it('never marks an object above that it did not place', () => {
    for (let i = 0; i < records.length; i++) {
      if (arrays.above[i] === 1) expect(arrays.placed[i]).toBe(1);
    }
  });

  it('keeps an object it cannot place in its place, marked, with nothing that could be drawn', () => {
    const decaying = recordOf(DECAYING_ROW);
    const sample = recordOf({ ...SAMPLE_ROW, EPOCH: DECAYING_ROW.EPOCH });
    const three = [sample, decaying, sample];
    const out = allocateBatch(3);
    // 45 minutes after its epoch the decaying object is below any orbit; 60 minutes after, the model refuses.
    const low = propagateBatch(three, decaying.epochMs + 45 * 60_000, frame, out);
    expect(low).toMatchObject({ placedCount: 2 });
    expect(Array.from(out.placed)).toEqual([1, 0, 1]);
    expect(Array.from(out.failure)).toEqual([
      FAILURE_CODE.none,
      FAILURE_CODE.decayed,
      FAILURE_CODE.none,
    ]);
    expect(out.above[1]).toBe(0);
    for (const value of [
      out.positionsEcefKm[3],
      out.positionsEcefKm[4],
      out.positionsEcefKm[5],
      out.velocitiesEcefKmS[3],
      out.elevationDeg[1],
      out.azimuthDeg[1],
      out.rangeKm[1],
      out.altitudeKm[1],
    ]) {
      expect(value).toBeNaN();
    }
    // The neighbours are untouched by the failure between them.
    expect(out.positionsEcefKm[0]).toBe(out.positionsEcefKm[6]);
    expect(out.positionsEcefKm[0]).not.toBeNaN();
  });

  it('clears a mark when the arrays are used again', () => {
    const decaying = recordOf(DECAYING_ROW);
    const out = allocateBatch(1);
    propagateBatch([decaying], decaying.epochMs + 60 * 60_000, frame, out);
    expect(out.placed[0]).toBe(0);
    propagateBatch([decaying], decaying.epochMs + 10 * 60_000, frame, out);
    expect(out.placed[0]).toBe(1);
    expect(out.failure[0]).toBe(FAILURE_CODE.none);
    expect(out.altitudeKm[0]).not.toBeNaN();
  });

  it('refuses arrays of the wrong length', () => {
    expect(() => propagateBatch(records, TEST_INSTANT_MS, frame, allocateBatch(3))).toThrow(
      RangeError,
    );
  });

  it('hands over each array once', () => {
    const buffers = batchBuffers(arrays);
    expect(new Set(buffers).size).toBe(Object.keys(arrays).length);
  });
});

describe('findCrossings', () => {
  it('lists the objects whose mark changed, and agrees with the rule on elevations', () => {
    const earlier = allocateBatch(records.length);
    const later = allocateBatch(records.length);
    propagateBatch(records, TEST_INSTANT_MS, frame, earlier);
    propagateBatch(records, TEST_INSTANT_MS + 60_000, frame, later);
    const { rises, sets } = findCrossings(earlier, later);
    // In a minute some of sixteen thousand objects cross the rule each way.
    expect(rises.length).toBeGreaterThan(0);
    expect(sets.length).toBeGreaterThan(0);
    const elevationOf = (i: number, timeMs: number) => {
      const record = records[i];
      const state = record === undefined ? undefined : propagateEcef(record, timeMs);
      if (state === undefined || !state.ok) return Number.NaN;
      return lookAngles(frame, state.position.x, state.position.y, state.position.z).elevationDeg;
    };
    for (const [list, kind] of [
      [rises, 'rise'],
      [sets, 'set'],
    ] as const) {
      for (const i of list.subarray(0, 25)) {
        expect(
          horizonCrossing(
            elevationOf(i, TEST_INSTANT_MS),
            elevationOf(i, TEST_INSTANT_MS + 60_000),
          ),
        ).toBe(kind);
      }
    }
    expect(findCrossings(earlier, earlier)).toEqual({
      rises: new Uint32Array(0),
      sets: new Uint32Array(0),
    });
  });

  it('gives no event for an object that could not be placed at one of the two updates', () => {
    const mark = (placed: number[], above: number[]) => ({
      placed: Uint8Array.from(placed),
      above: Uint8Array.from(above),
    });
    const found = findCrossings(mark([1, 0, 1, 1], [0, 0, 1, 1]), mark([1, 1, 0, 1], [1, 1, 0, 0]));
    expect(Array.from(found.rises)).toEqual([0]);
    expect(Array.from(found.sets)).toEqual([3]);
  });

  it('refuses two updates of different sizes', () => {
    expect(() => findCrossings(allocateBatch(1), allocateBatch(2))).toThrow(RangeError);
  });
});
