/**
 * The scroll driver: the page is a scrolling document with the picture
 * pinned behind it, and how far the visitor has scrolled decides what the
 * picture shows.
 *
 * Three rules keep it smooth:
 * - one passive scroll handler, which only notes the position;
 * - all work happens in the page's one animation frame, through `step`;
 * - no layout is read per frame: the stretches are given in pixels, measured
 *   by the page when the window changes size.
 *
 * The mapping from a scroll position to a value is pure and is tested
 * without a page.
 */

/** A stretch of the scroll: from `startPx` for `lengthPx`. */
export interface ScrollSegment {
  readonly name: string;
  readonly startPx: number;
  readonly lengthPx: number;
}

/** A stretch's value at one moment. */
export interface SegmentValue {
  /** How far through the stretch the picture is, 0 to 1, in a straight line. */
  readonly raw: number;
  /** The same, eased: gentle at both ends. */
  readonly eased: number;
}

/** How fast the picture follows the scroll, per second: smooths the steps of a mouse wheel. */
export const SCROLL_FOLLOW_RATE = 9;

/** Within this many pixels the picture takes the scroll position exactly. */
export const SCROLL_SNAP_PX = 0.25;

/**
 * With reduced motion a stretch does not travel: its value is 0 until this
 * share of the stretch has been scrolled, and 1 after.
 */
export const REDUCED_MOTION_CUT = 0.55;

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/** An ease that starts and ends with no speed and no acceleration. */
export function smootherstep(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** 0 below `from`, 1 above `to`, smooth between. */
export function smoothBetween(from: number, to: number, x: number): number {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** How far through a stretch a scroll position is, 0 to 1. A stretch of no length is done from its start. */
export function segmentProgress(positionPx: number, segment: ScrollSegment): number {
  if (!(segment.lengthPx > 0)) return positionPx >= segment.startPx ? 1 : 0;
  return clamp01((positionPx - segment.startPx) / segment.lengthPx);
}

/** A stretch's value at a scroll position. */
export function segmentValue(
  positionPx: number,
  segment: ScrollSegment,
  reducedMotion: boolean,
): SegmentValue {
  const progress = segmentProgress(positionPx, segment);
  if (reducedMotion) {
    const cut = progress >= REDUCED_MOTION_CUT ? 1 : 0;
    return { raw: cut, eased: cut };
  }
  return { raw: progress, eased: smootherstep(progress) };
}

/**
 * The position the picture shows, one frame later: it closes a fixed share
 * of the distance to the scroll position each second, and takes it exactly
 * when it is within `SCROLL_SNAP_PX`. With reduced motion it does not
 * follow: it is the scroll position.
 */
export function follow(
  shownPx: number,
  targetPx: number,
  dtS: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return targetPx;
  const next =
    shownPx + (targetPx - shownPx) * (1 - Math.exp(-Math.max(0, dtS) * SCROLL_FOLLOW_RATE));
  return Math.abs(targetPx - next) < SCROLL_SNAP_PX ? targetPx : next;
}

/** What the driver listens to: a window, or a stand-in for one in a test. */
export interface ScrollSource {
  readonly scrollY: number;
  addEventListener(type: 'scroll', listener: () => void, options: { readonly passive: true }): void;
}

export class ScrollDriver {
  #segments: readonly ScrollSegment[] = [];
  #targetPx: number;
  #shownPx: number;
  #values = new Map<string, SegmentValue>();
  #stale = true;

  constructor(source: ScrollSource) {
    this.#targetPx = source.scrollY;
    this.#shownPx = source.scrollY;
    source.addEventListener(
      'scroll',
      () => {
        this.#targetPx = source.scrollY;
      },
      { passive: true },
    );
  }

  /** Sets the stretches, in pixels. Called when the window changes size, never per frame. */
  setSegments(segments: readonly ScrollSegment[]): void {
    this.#segments = segments;
    this.#stale = true;
  }

  /**
   * Advances by one animation frame. Returns true when any value changed, so
   * the page does its scroll-dependent work only then.
   */
  step(dtS: number, reducedMotion: boolean): boolean {
    const next = follow(this.#shownPx, this.#targetPx, dtS, reducedMotion);
    if (next === this.#shownPx && !this.#stale) return false;
    this.#shownPx = next;
    this.#stale = false;
    for (const segment of this.#segments) {
      this.#values.set(segment.name, segmentValue(next, segment, reducedMotion));
    }
    return true;
  }

  /** The value of a stretch as of the last `step`. A stretch that was never set is at its start. */
  value(name: string): SegmentValue {
    return this.#values.get(name) ?? { raw: 0, eased: 0 };
  }

  /** The scroll position the picture shows, in pixels. */
  get shownPx(): number {
    return this.#shownPx;
  }
}
