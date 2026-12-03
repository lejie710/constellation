import { describe, expect, it } from 'vitest';
import {
  pixelOf,
  placeOf,
  ScrollDriver,
  segmentValue,
  type ScrollSegment,
  type ScrollSource,
} from './scroll-driver.ts';

const MARKS = [0, 850, 1350, 2150, 4150, 5300, 6000, 7100];

describe('the reader’s place among the landmarks', () => {
  it('is a stretch and a share of it', () => {
    expect(placeOf(MARKS, 0)).toEqual({ stretch: 0, share: 0 });
    expect(placeOf(MARKS, 425)).toEqual({ stretch: 0, share: 0.5 });
    expect(placeOf(MARKS, 850)).toEqual({ stretch: 1, share: 0 });
    expect(placeOf(MARKS, 3150)).toEqual({ stretch: 3, share: 0.5 });
    expect(placeOf(MARKS, 7100)).toEqual({ stretch: 7, share: 0 });
    expect(placeOf(MARKS, 7130)).toEqual({ stretch: 7, share: 30 });
  });

  it('comes back to the same pixel in the same window', () => {
    for (let y = 0; y <= 7100; y += 13) expect(pixelOf(MARKS, placeOf(MARKS, y))).toBe(y);
  });

  it('comes back to the same place in the story in a window of another height', () => {
    const taller = MARKS.map((mark) => mark * 1.2);
    // Half-way through the dial stays half-way through the dial.
    expect(pixelOf(taller, placeOf(MARKS, 3150))).toBe(3780);
    // The second stop's rest stays the second stop's rest.
    expect(pixelOf(taller, placeOf(MARKS, 1100))).toBe(1320);
    // The top stays the top.
    expect(pixelOf(taller, placeOf(MARKS, 0))).toBe(0);
  });

  it('skips a stretch of no length without dividing by it', () => {
    expect(placeOf([0, 100, 100, 200], 100)).toEqual({ stretch: 2, share: 0 });
  });
});

describe('a stretch’s behaviour with reduced motion', () => {
  const plain: ScrollSegment = { name: 'plain', startPx: 0, lengthPx: 100 };
  const early: ScrollSegment = { ...plain, reducedMotion: { cutAt: 0.3 } };
  const dial: ScrollSegment = { ...plain, reducedMotion: 'follow' };

  it('cuts at its own share when it names one', () => {
    expect(segmentValue(29, early, true)).toEqual({ raw: 0, eased: 0 });
    expect(segmentValue(30, early, true)).toEqual({ raw: 1, eased: 1 });
    expect(segmentValue(40, plain, true)).toEqual({ raw: 0, eased: 0 });
  });

  it('follows the scroll when scrolling is the control', () => {
    expect(segmentValue(25, dial, true).raw).toBe(0.25);
    expect(segmentValue(25, dial, true)).toEqual(segmentValue(25, dial, false));
  });

  it('changes nothing for a visitor who allows motion', () => {
    expect(segmentValue(25, early, false)).toEqual(segmentValue(25, plain, false));
  });
});

describe('putting the reader back in place', () => {
  it('takes the new position at once, with no glide', () => {
    const source: ScrollSource = { scrollY: 0, addEventListener: () => undefined };
    const driver = new ScrollDriver(source);
    driver.setSegments([{ name: 'travel', startPx: 0, lengthPx: 1000 }]);
    driver.step(0.016, false);
    driver.jumpTo(500);
    expect(driver.shownPx).toBe(500);
    expect(driver.targetPx).toBe(500);
    expect(driver.step(0.016, false)).toBe(true);
    expect(driver.value('travel').raw).toBe(0.5);
  });
});
