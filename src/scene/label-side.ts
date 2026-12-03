/**
 * Which side of its mark the place's label stands on at the dashboard.
 *
 * The nearest object is by nature almost overhead, so its ring can land on
 * the label and the clock beside it. The label then steps aside: below the
 * mark, or above it, never to the left, where the ring's own note stands.
 * It moves only when the ring is on it, and goes back to the right only once
 * that place is well clear, so it does not flicker between two sides.
 */

/** The sides the label can take, in the order they are tried. */
export const LABEL_SIDES = ['right', 'below', 'above'] as const;
export type LabelSide = (typeof LABEL_SIDES)[number];

export const LABEL_STEPS_ASIDE = {
  /** CSS pixels the label keeps from the centre of the nearest object's ring, whose radius is 9. */
  marginPx: 22,
  /** The label returns to the right once that place is clear by the margin times this. */
  returnFactor: 2.5,
  /** Below or above the mark, the label's edge is this far from the mark, in CSS pixels. */
  gapPx: 8,
  /** The share of the label's height that lies above the line it is placed on. */
  aboveLineShare: 0.65,
} as const;

/** The label's size and where it starts to the right of its mark, in CSS pixels. */
export interface LabelBox {
  readonly widthPx: number;
  readonly heightPx: number;
  /** The label starts this far right of the mark when it stands on the right. */
  readonly rightOffsetPx: number;
}

/** A point of the picture, in CSS pixels. */
export interface LabelPoint {
  readonly x: number;
  readonly y: number;
}

/** Where the label is placed for a side, as offsets from its mark in CSS pixels. */
export function labelOffset(side: LabelSide, box: LabelBox): LabelPoint {
  if (side === 'right') return { x: box.rightOffsetPx, y: 0 };
  const down = box.heightPx + LABEL_STEPS_ASIDE.gapPx;
  return { x: -box.widthPx / 2, y: side === 'below' ? down : -down };
}

/** True when the ring's centre is on the label standing on `side`, or within `clearPx` of it. */
export function ringOnLabel(
  side: LabelSide,
  mark: LabelPoint,
  ring: LabelPoint,
  box: LabelBox,
  clearPx: number = LABEL_STEPS_ASIDE.marginPx,
): boolean {
  const offset = labelOffset(side, box);
  const left = mark.x + offset.x;
  const top = mark.y + offset.y - LABEL_STEPS_ASIDE.aboveLineShare * box.heightPx;
  return (
    ring.x > left - clearPx &&
    ring.x < left + box.widthPx + clearPx &&
    ring.y > top - clearPx &&
    ring.y < top + box.heightPx + clearPx
  );
}

/**
 * The side the label takes this frame. `ring` is the centre of the nearest
 * object's ring where it is seen, or `null` where there is none: nothing is
 * then on the label, and it stands on the right.
 */
export function labelSide(
  current: LabelSide,
  mark: LabelPoint,
  ring: LabelPoint | null,
  box: LabelBox,
): LabelSide {
  if (ring === null) return 'right';
  if (ringOnLabel(current, mark, ring, box)) {
    return LABEL_SIDES.find((side) => !ringOnLabel(side, mark, ring, box)) ?? current;
  }
  const wellClear = LABEL_STEPS_ASIDE.marginPx * LABEL_STEPS_ASIDE.returnFactor;
  return current !== 'right' && !ringOnLabel('right', mark, ring, box, wellClear)
    ? 'right'
    : current;
}
