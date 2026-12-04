import { describe, expect, it } from 'vitest';
import {
  follow,
  REDUCED_MOTION_CUT,
  ScrollDriver,
  SCROLL_SNAP_PX,
  segmentProgress,
  segmentValue,
  smoothBetween,
  smootherstep,
  type ScrollSegment,
  type ScrollSource,
} from './scroll-driver.ts';

const travel: ScrollSegment = { name: 'travel', startPx: 0, lengthPx: 765 };
const later: ScrollSegment = { name: 'later', startPx: 1000, lengthPx: 500 };

describe('how far through a stretch a scroll position is', () => {
  it('runs from 0 at the start to 1 at the end, in a straight line', () => {
    expect(segmentProgress(0, travel)).toBe(0);
    expect(segmentProgress(382.5, travel)).toBe(0.5);
    expect(segmentProgress(765, travel)).toBe(1);
  });

  it('stays at 0 before the stretch and at 1 after it', () => {
    expect(segmentProgress(-50, travel)).toBe(0);
    expect(segmentProgress(999, later)).toBe(0);
    expect(segmentProgress(5000, later)).toBe(1);
  });

  it('treats a stretch of no length as done from its start', () => {
    const none: ScrollSegment = { name: 'none', startPx: 100, lengthPx: 0 };
    expect(segmentProgress(99, none)).toBe(0);
    expect(segmentProgress(100, none)).toBe(1);
  });
});

describe('easing', () => {
  it('starts at 0, ends at 1 and passes one half at one half', () => {
    expect(smootherstep(0)).toBe(0);
    expect(smootherstep(1)).toBe(1);
    expect(smootherstep(0.5)).toBe(0.5);
    expect(smootherstep(-3)).toBe(0);
    expect(smootherstep(7)).toBe(1);
  });

  it('is gentle at both ends and never goes back', () => {
    expect(smootherstep(0.1)).toBeLessThan(0.01);
    expect(smootherstep(0.9)).toBeGreaterThan(0.99);
    let last = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      const next = smootherstep(t);
      expect(next).toBeGreaterThanOrEqual(last);
      last = next;
    }
  });

  it('gives a smooth step between two values', () => {
    expect(smoothBetween(0, 0.4, 0)).toBe(0);
    expect(smoothBetween(0, 0.4, 0.2)).toBe(0.5);
    expect(smoothBetween(0, 0.4, 0.4)).toBe(1);
    expect(smoothBetween(0, 0.4, 0.9)).toBe(1);
  });
});

describe('the value of a stretch', () => {
  it('is the progress and its eased form', () => {
    expect(segmentValue(382.5, travel, false)).toEqual({ raw: 0.5, eased: 0.5 });
    const early = segmentValue(76.5, travel, false);
    expect(early.raw).toBeCloseTo(0.1, 12);
    expect(early.eased).toBeCloseTo(smootherstep(0.1), 12);
  });

  it('with reduced motion is a cut: 0 before a share of the stretch, 1 after', () => {
    const before = 765 * REDUCED_MOTION_CUT - 1;
    const after = 765 * REDUCED_MOTION_CUT + 1;
    expect(segmentValue(before, travel, true)).toEqual({ raw: 0, eased: 0 });
    expect(segmentValue(after, travel, true)).toEqual({ raw: 1, eased: 1 });
  });
});

describe('following the scroll', () => {
  it('closes part of the distance each frame and never overshoots', () => {
    const next = follow(0, 100, 1 / 60, false);
    expect(next).toBeGreaterThan(10);
    expect(next).toBeLessThan(20);
    let shown = 0;
    for (let frame = 0; frame < 600; frame++) {
      const after = follow(shown, 100, 1 / 60, false);
      expect(after).toBeGreaterThanOrEqual(shown);
      expect(after).toBeLessThanOrEqual(100);
      shown = after;
    }
    expect(shown).toBe(100);
  });

  it('takes the position exactly when it is close', () => {
    expect(follow(100 - SCROLL_SNAP_PX / 2, 100, 0, false)).toBe(100);
  });

  it('does not follow with reduced motion: it is the scroll position', () => {
    expect(follow(0, 100, 1 / 60, true)).toBe(100);
  });
});

/** A stand-in for the window: a position that can be set, and its scroll listeners. */
function fakeWindow(): ScrollSource & {
  scrollTo(y: number): void;
  listeners: number;
  passive: boolean[];
} {
  const listeners: (() => void)[] = [];
  const source = {
    scrollY: 0,
    listeners: 0,
    passive: [] as boolean[],
    addEventListener(_type: 'scroll', listener: () => void, options: { readonly passive: true }) {
      listeners.push(listener);
      source.listeners = listeners.length;
      source.passive.push(options.passive);
    },
    scrollTo(y: number) {
      source.scrollY = y;
      for (const listener of listeners) listener();
    },
  };
  return source;
}

describe('the scroll driver', () => {
  it('listens once, passively', () => {
    const source = fakeWindow();
    new ScrollDriver(source);
    expect(source.listeners).toBe(1);
    expect(source.passive).toEqual([true]);
  });

  it('reports a change on the first step and none while nothing moves', () => {
    const driver = new ScrollDriver(fakeWindow());
    driver.setSegments([travel]);
    expect(driver.step(1 / 60, false)).toBe(true);
    expect(driver.step(1 / 60, false)).toBe(false);
    expect(driver.value('travel')).toEqual({ raw: 0, eased: 0 });
  });

  it('follows a scroll over several frames and arrives', () => {
    const source = fakeWindow();
    const driver = new ScrollDriver(source);
    driver.setSegments([travel, later]);
    driver.step(1 / 60, false);
    source.scrollTo(765);
    expect(driver.step(1 / 60, false)).toBe(true);
    const under = driver.value('travel').raw;
    expect(under).toBeGreaterThan(0);
    expect(under).toBeLessThan(1);
    for (let frame = 0; frame < 600; frame++) driver.step(1 / 60, false);
    expect(driver.value('travel')).toEqual({ raw: 1, eased: 1 });
    expect(driver.value('later')).toEqual({ raw: 0, eased: 0 });
    expect(driver.shownPx).toBe(765);
    expect(driver.step(1 / 60, false)).toBe(false);
  });

  it('cuts at once with reduced motion', () => {
    const source = fakeWindow();
    const driver = new ScrollDriver(source);
    driver.setSegments([travel]);
    source.scrollTo(700);
    driver.step(1 / 60, true);
    expect(driver.value('travel')).toEqual({ raw: 1, eased: 1 });
  });

  it('computes again when the stretches change, as on a resize', () => {
    const source = fakeWindow();
    const driver = new ScrollDriver(source);
    driver.setSegments([travel]);
    source.scrollTo(382.5);
    for (let frame = 0; frame < 600; frame++) driver.step(1 / 60, false);
    expect(driver.value('travel').raw).toBe(0.5);
    driver.setSegments([{ name: 'travel', startPx: 0, lengthPx: 382.5 }]);
    expect(driver.step(1 / 60, false)).toBe(true);
    expect(driver.value('travel').raw).toBe(1);
  });

  it('puts a stretch nobody set at its start', () => {
    expect(new ScrollDriver(fakeWindow()).value('unknown')).toEqual({ raw: 0, eased: 0 });
  });
});
