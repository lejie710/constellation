import { describe, expect, it } from 'vitest';
import { OBJECT_CLASSES } from '../core/types.ts';
import {
  allocateTrailBuffers,
  CLASS_CODE_BEFORE_KNOWN,
  classCode,
  packStates,
  packTrails,
  POINT_STATE,
  trailCapacity,
  TrailHistory,
  type TrailHead,
  type TrailSample,
} from './attributes.ts';

describe('the state of each point', () => {
  it('is hidden when not placed, lit when above, dust otherwise', () => {
    const out = new Uint8Array(4);
    packStates(Uint8Array.of(1, 1, 0, 0), Uint8Array.of(0, 1, 0, 1), out);
    expect([...out]).toEqual([
      POINT_STATE.rest,
      POINT_STATE.above,
      POINT_STATE.hidden,
      POINT_STATE.hidden,
    ]);
  });

  it('refuses arrays of different lengths', () => {
    expect(() => {
      packStates(new Uint8Array(2), new Uint8Array(3), new Uint8Array(2));
    }).toThrow(RangeError);
    expect(() => {
      packStates(new Uint8Array(2), new Uint8Array(2), new Uint8Array(1));
    }).toThrow(RangeError);
  });
});

describe('class codes', () => {
  it('are the places of the classes in the shared list', () => {
    OBJECT_CLASSES.forEach((name, place) => {
      expect(classCode(name)).toBe(place);
    });
  });

  it('show an object as debris until the file says what it is', () => {
    expect(OBJECT_CLASSES[CLASS_CODE_BEFORE_KNOWN]).toBe('debris');
  });
});

const sample = (timeMs: number, ...xyz: number[]): TrailSample => ({
  timeMs,
  positionsEcefKm: Float32Array.from(xyz),
});

describe('the history the trails are drawn through', () => {
  it('asks for the past at equal steps, oldest first, a full span back', () => {
    const history = new TrailHistory(80, 10);
    expect(history.pastTimes(100_000)).toEqual([
      20_000, 28_000, 36_000, 44_000, 52_000, 60_000, 68_000, 76_000, 84_000, 92_000,
    ]);
  });

  it('keeps an instant only when it is a full step from its neighbour', () => {
    const history = new TrailHistory(80, 10);
    history.offer(sample(100_000));
    history.offer(sample(100_500));
    history.offer(sample(107_999));
    expect(history.samples.map((s) => s.timeMs)).toEqual([100_000]);
    history.offer(sample(108_000));
    history.offer(sample(92_000));
    history.offer(sample(95_000));
    expect(history.samples.map((s) => s.timeMs)).toEqual([92_000, 100_000, 108_000]);
  });

  it('lets go of instants older than the span', () => {
    const history = new TrailHistory(80, 10);
    for (let t = 0; t <= 200_000; t += 8_000) history.offer(sample(t));
    const times = history.samples.map((s) => s.timeMs);
    expect(times[0]).toBe(120_000);
    expect(times[times.length - 1]).toBe(200_000);
    expect(times).toHaveLength(11);
  });

  it('knows when an instant no longer follows from what it keeps, and starts again', () => {
    const history = new TrailHistory(80, 10);
    expect(history.hasGapBefore(500_000)).toBe(false);
    for (let t = 0; t <= 80_000; t += 8_000) history.offer(sample(t));
    // The next answers of an ordinary second-by-second run are no gap.
    expect(history.hasGapBefore(81_000)).toBe(false);
    expect(history.hasGapBefore(96_000)).toBe(false);
    // The page was away for 95 seconds: longer than the whole span.
    expect(history.hasGapBefore(175_000)).toBe(true);
    history.clear();
    expect(history.samples).toHaveLength(0);
    history.offer(sample(175_000));
    for (const t of history.pastTimes(175_000).reverse()) history.offer(sample(t));
    const times = history.samples.map((s) => s.timeMs);
    expect(times).toHaveLength(11);
    expect(times[0]).toBe(95_000);
    expect(times[times.length - 1]).toBe(175_000);
  });

  it('refuses a trail without a length or without pieces', () => {
    expect(() => new TrailHistory(0, 10)).toThrow(RangeError);
    expect(() => new TrailHistory(80, 0)).toThrow(RangeError);
    expect(() => new TrailHistory(80, 2.5)).toThrow(RangeError);
  });
});

describe('packing the trails', () => {
  // Two objects; only the second is above the observer.
  const past = [sample(0, 1, 1, 1, 10, 20, 30), sample(8_000, 2, 2, 2, 11, 21, 31)];
  const head: TrailHead = {
    timeMs: 16_000,
    positionsEcefKm: Float32Array.of(3, 3, 3, 12, 22, 32),
    velocitiesEcefKmS: Float32Array.of(9, 9, 9, 0.5, 0.25, 0.125),
    above: Uint8Array.of(0, 1),
  };

  it('draws one piece between neighbouring instants and one up to the object, for objects above only', () => {
    const out = allocateTrailBuffers(4, 10);
    const ends = packTrails(past, head, 80, out);
    expect(ends).toBe(4);
    expect([...out.positions.subarray(0, 12)]).toEqual([
      10, 20, 30, 11, 21, 31, 11, 21, 31, 12, 22, 32,
    ]);
  });

  it('ages each end by how long ago it was, as a share of the span', () => {
    const out = allocateTrailBuffers(4, 10);
    packTrails(past, head, 80, out);
    const ages = [...out.ages.subarray(0, 4)];
    expect(ages[0]).toBeCloseTo(0.2, 6);
    expect(ages[1]).toBeCloseTo(0.1, 6);
    expect(ages[2]).toBeCloseTo(0.1, 6);
    expect(ages[3]).toBe(0);
  });

  it('gives only the end at the object its velocity, so the past does not move', () => {
    const out = allocateTrailBuffers(4, 10);
    packTrails(past, head, 80, out);
    expect([...out.velocities.subarray(0, 12)]).toEqual([
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.25, 0.125,
    ]);
  });

  it('leaves out a piece with an end that was not placed', () => {
    const broken = [sample(0, 1, 1, 1, Number.NaN, Number.NaN, Number.NaN), past[1] as TrailSample];
    const out = allocateTrailBuffers(4, 10);
    expect(packTrails(broken, head, 80, out)).toBe(2);
    expect([...out.positions.subarray(0, 6)]).toEqual([11, 21, 31, 12, 22, 32]);
  });

  it('ignores instants that are not older than the head', () => {
    const out = allocateTrailBuffers(4, 10);
    expect(packTrails([...past, sample(16_000, 0, 0, 0, 0, 0, 0)], head, 80, out)).toBe(4);
    expect(packTrails([], head, 80, out)).toBe(0);
  });

  it('refuses arrays that are too small instead of drawing half the trails', () => {
    const small = {
      positions: new Float32Array(6),
      velocities: new Float32Array(6),
      ages: new Float32Array(2),
    };
    expect(() => packTrails(past, head, 80, small)).toThrow(RangeError);
  });

  it('knows how many objects its arrays hold', () => {
    expect(trailCapacity(allocateTrailBuffers(4096, 10), 10)).toBe(4096);
  });
});
