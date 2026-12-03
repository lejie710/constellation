import { describe, expect, it } from 'vitest';
import {
  LABEL_SIDES,
  LABEL_STEPS_ASIDE,
  labelOffset,
  labelSide,
  ringOnLabel,
  type LabelBox,
} from './label-side.ts';

const box: LabelBox = { widthPx: 120, heightPx: 16, rightOffsetPx: 14 };
const mark = { x: 500, y: 400 };
const MARGIN = LABEL_STEPS_ASIDE.marginPx;
/** The label's edges when it stands on the right of the mark. */
const right = {
  left: mark.x + box.rightOffsetPx,
  right: mark.x + box.rightOffsetPx + box.widthPx,
  top: mark.y - LABEL_STEPS_ASIDE.aboveLineShare * box.heightPx,
};
/** A ring on the upper part of the label on the right, clear of the places below and above the mark. */
const onRight = { x: right.left + 90, y: mark.y - 12 };

describe("the place label's sides", () => {
  it('are tried in the order right, below, above, and never the left', () => {
    expect(LABEL_SIDES).toEqual(['right', 'below', 'above']);
  });

  it('places the label right of the mark, or centred under or over it', () => {
    expect(labelOffset('right', box)).toEqual({ x: 14, y: 0 });
    expect(labelOffset('below', box)).toEqual({ x: -60, y: 16 + LABEL_STEPS_ASIDE.gapPx });
    expect(labelOffset('above', box)).toEqual({ x: -60, y: -16 - LABEL_STEPS_ASIDE.gapPx });
  });
});

describe('the ring on the label', () => {
  it('is on it within the margin and off it beyond', () => {
    expect(ringOnLabel('right', mark, onRight, box)).toBe(true);
    expect(ringOnLabel('right', mark, { x: right.right + MARGIN - 1, y: mark.y }, box)).toBe(true);
    expect(ringOnLabel('right', mark, { x: right.right + MARGIN + 1, y: mark.y }, box)).toBe(false);
    expect(ringOnLabel('right', mark, { x: onRight.x, y: right.top - MARGIN - 1 }, box)).toBe(
      false,
    );
  });
});

describe('where the place label stands', () => {
  it('stays on the right while the ring is not on it', () => {
    expect(labelSide('right', mark, { x: mark.x + 300, y: mark.y + 200 }, box)).toBe('right');
    expect(labelSide('right', mark, null, box)).toBe('right');
  });

  it('goes below when the ring lands on it', () => {
    expect(labelSide('right', mark, onRight, box)).toBe('below');
  });

  it('goes above when the ring is on the right and on the place below', () => {
    // On the right's lower edge and inside the place below: only above is free.
    const ring = { x: mark.x + 30, y: mark.y + 20 };
    expect(ringOnLabel('right', mark, ring, box)).toBe(true);
    expect(ringOnLabel('below', mark, ring, box)).toBe(true);
    expect(ringOnLabel('above', mark, ring, box)).toBe(false);
    expect(labelSide('right', mark, ring, box)).toBe('above');
  });

  it('does not go back while the ring is clear of the right by less than 2.5 margins', () => {
    const near = { x: right.right + MARGIN * 2.5 - 1, y: mark.y };
    expect(ringOnLabel('right', mark, near, box)).toBe(false);
    expect(labelSide('below', mark, near, box)).toBe('below');
  });

  it('goes back to the right once that place is clear by 2.5 margins', () => {
    const clear = { x: right.right + MARGIN * 2.5 + 1, y: mark.y };
    expect(labelSide('below', mark, clear, box)).toBe('right');
    expect(labelSide('above', mark, clear, box)).toBe('right');
  });

  it('goes back to the right when there is no ring', () => {
    expect(labelSide('below', mark, null, box)).toBe('right');
  });

  it('keeps its side when every side is taken', () => {
    // A label so small that one ring covers all three places.
    const tiny: LabelBox = { widthPx: 4, heightPx: 2, rightOffsetPx: 1 };
    expect(labelSide('right', mark, { x: mark.x + 1, y: mark.y }, tiny)).toBe('right');
  });
});
