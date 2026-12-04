import { describe, expect, it } from 'vitest';
import {
  COAST_IF_MOVED_WITHIN_MS,
  coastsOnRelease,
  onWordsGround,
  SENTENCE_AT_TOP,
  SENTENCE_CLEAR,
  sentencePlace,
  STEP_ROW_PX,
  stepOrder,
  steppedTo,
  WORDS_GROUND,
} from './picking.ts';

describe('the ground a line of words keeps', () => {
  const line = { left: 100, right: 300, top: 50, bottom: 70 };

  it('takes a press on the words and just beside them', () => {
    expect(onWordsGround(line, 200, 60)).toBe(true);
    expect(onWordsGround(line, 100 - WORDS_GROUND.sidePx, 60)).toBe(true);
    expect(onWordsGround(line, 300 + WORDS_GROUND.sidePx, 60)).toBe(true);
    expect(onWordsGround(line, 200, 50 - WORDS_GROUND.upDownPx)).toBe(true);
    expect(onWordsGround(line, 200, 70 + WORDS_GROUND.upDownPx)).toBe(true);
  });

  it('leaves the empty end of the row to the picture', () => {
    expect(onWordsGround(line, 300 + WORDS_GROUND.sidePx + 1, 60)).toBe(false);
    expect(onWordsGround(line, 100 - WORDS_GROUND.sidePx - 1, 60)).toBe(false);
    expect(onWordsGround(line, 200, 50 - WORDS_GROUND.upDownPx - 1)).toBe(false);
    expect(onWordsGround(line, 200, 70 + WORDS_GROUND.upDownPx + 1)).toBe(false);
  });
});

describe('the order the arrow keys step in', () => {
  const at = (
    index: number,
    x: number,
    y: number,
    visible = true,
  ): { index: number; x: number; y: number; visible: boolean } => ({ index, x, y, visible });

  it('goes row by row, left to right, as a page is read', () => {
    const order = stepOrder([
      at(1, 500, STEP_ROW_PX + 10),
      at(2, 300, 10),
      at(3, 100, STEP_ROW_PX + 30),
      at(4, 200, 40),
    ]);
    expect(order).toEqual([4, 2, 3, 1]);
  });

  it('puts what is not on the picture last, in the order given', () => {
    expect(stepOrder([at(7, 0, 0, false), at(5, 10, 10), at(6, 0, 0, false)])).toEqual([5, 7, 6]);
  });

  it('breaks a tie by the index, so the order is the same every time', () => {
    expect(stepOrder([at(9, 10, 10), at(8, 10, 10)])).toEqual([8, 9]);
  });
});

describe('one step of the arrow keys', () => {
  const order = [4, 2, 3, 1];

  it('begins at the first going forward and at the last going back', () => {
    expect(steppedTo(order, -1, 1)).toBe(4);
    expect(steppedTo(order, -1, -1)).toBe(1);
    expect(steppedTo(order, 99, 1)).toBe(4);
  });

  it('goes to the neighbour and wraps at the ends', () => {
    expect(steppedTo(order, 2, 1)).toBe(3);
    expect(steppedTo(order, 2, -1)).toBe(4);
    expect(steppedTo(order, 1, 1)).toBe(4);
    expect(steppedTo(order, 4, -1)).toBe(1);
  });

  it('has nowhere to go when nothing is above', () => {
    expect(steppedTo([], -1, 1)).toBe(-1);
  });
});

describe('letting go of the globe', () => {
  it('coasts when let go while still moving', () => {
    expect(coastsOnRelease(COAST_IF_MOVED_WITHIN_MS - 1, false, false)).toBe(true);
  });

  it('stays when held still first, when cancelled and with reduced motion', () => {
    expect(coastsOnRelease(COAST_IF_MOVED_WITHIN_MS, false, false)).toBe(false);
    expect(coastsOnRelease(10, true, false)).toBe(false);
    expect(coastsOnRelease(10, false, true)).toBe(false);
  });
});

describe('a picked object and its own sentence on a phone', () => {
  const top = { top: 94, bottom: 299 };
  const bottom = { top: 640, bottom: 845 };
  const { nearPx, leftPx } = SENTENCE_CLEAR;

  it('leaves the sentence at the top for an object clear of it, and remembers where it stood', () => {
    expect(sentencePlace(SENTENCE_AT_TOP, top.bottom + nearPx, top)).toEqual({
      low: false,
      topBox: top,
    });
    expect(sentencePlace(SENTENCE_AT_TOP, top.top - nearPx, top).low).toBe(false);
  });

  it('sends the sentence to the bottom when the ring is under it or just beside it', () => {
    expect(sentencePlace(SENTENCE_AT_TOP, 200, top).low).toBe(true);
    expect(sentencePlace(SENTENCE_AT_TOP, top.bottom + nearPx - 1, top).low).toBe(true);
    expect(sentencePlace(SENTENCE_AT_TOP, top.top - nearPx + 1, top).low).toBe(true);
  });

  it('keeps it at the bottom until the ring is well clear of the top, so it does not flicker', () => {
    const low = { low: true, topBox: top };
    expect(sentencePlace(low, top.bottom + leftPx, bottom)).toBe(low);
    expect(sentencePlace(low, top.bottom + nearPx + 1, bottom)).toBe(low);
    expect(sentencePlace(low, top.bottom + leftPx + 1, bottom)).toEqual({
      low: false,
      topBox: top,
    });
    expect(sentencePlace(low, top.top - leftPx - 1, bottom).low).toBe(false);
  });

  it('brings it back when the object has come down under the sentence at the bottom', () => {
    const low = { low: true, topBox: { top: 94, bottom: 600 } };
    expect(sentencePlace(low, bottom.top + 10, bottom).low).toBe(false);
  });
});
