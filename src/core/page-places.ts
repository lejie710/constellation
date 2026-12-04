/**
 * The places of the page: the resting points a reader can go to by name.
 *
 * Each place has its own address (`#now`, `#whose`, ...). Where a place lies
 * and which place a scroll position belongs to are stated here once, as pure
 * functions of the measured layout, so the marker on the right edge, the
 * address bar and a link opened from outside agree.
 */

/** The places, in scroll order. The key is the address and the id of the place's section. */
export const PAGE_PLACES = [
  { key: 'now', name: 'Now' },
  { key: 'whose', name: 'Whose' },
  { key: 'how', name: 'How' },
  { key: 'overhead', name: 'Overhead' },
  { key: 'ask', name: 'Ask' },
] as const;

export type PlaceKey = (typeof PAGE_PLACES)[number]['key'];

/** The label of the marker, for a screen reader. */
export const PLACES_LABEL = 'Places on this page';

/**
 * A place begins once the reader is this share of the way into the stretch
 * that leads to it: by then its words have arrived, or are arriving.
 */
export const PLACE_BEGINS = { whose: 0.6, how: 0.4, overhead: 0.4, ask: 0.4 } as const;

/**
 * A press on a place up to this many windows away scrolls there, so the
 * story's own travel is seen. Further than that the page goes dark for a
 * moment and comes back at the place: a long stretch is not played fast.
 */
export const NEAR_WINDOWS = 1.6;

/** The dark moment of a long way: how long the page takes to go dark, and how long it waits there, in milliseconds. */
export const VEIL_OUT_MS = 160;
export const VEIL_HOLD_MS = 140;

/**
 * A page opened with a place in its address is held there this long against
 * layout that arrives late, or until the reader moves, in milliseconds.
 */
export const PLACE_HELD_MS = 4000;

/** The share of a window the foot has risen when the picture's fixed labels and credit step out for it. */
export const FOOT_COVERS_AT = 0.72;
/** The share of a window past the foot's top from which reading text passes under the name's row. */
export const FOOT_UNDER_NAME_AT = 0.08;

/** The layout as measured, in pixels of scroll. A stretch that is not on the page is null. */
export interface PlaceLayout {
  /** True on the direct address of the dashboard: the story is not on the page. */
  readonly direct: boolean;
  /** Where the travel to the second screen ends: that screen at rest. */
  readonly travelEndPx: number;
  /** Where the stretch that leads to the year dial begins, and where the dial stands at its first year. */
  readonly leaveStartPx: number;
  readonly dialStartPx: number;
  /** Where the way home to the dashboard begins and ends. */
  readonly homeStartPx: number;
  readonly homeEndPx: number;
  /** Where the section of the questions begins and where it rests; null while the page has no such section. */
  readonly askStartPx: number | null;
  readonly askRestPx: number | null;
}

/** Whether a place is on this page: on the direct address the story's three places are not. */
export function placeIsHere(place: PlaceKey, layout: PlaceLayout): boolean {
  if (place === 'ask') return layout.askStartPx !== null && layout.askRestPx !== null;
  return !layout.direct || place === 'overhead';
}

/** The scroll position a place rests at, in whole pixels, or null when the place is not on this page. */
export function placeTargetPx(place: PlaceKey, layout: PlaceLayout): number | null {
  if (!placeIsHere(place, layout)) return null;
  switch (place) {
    case 'now':
      return 0;
    case 'whose':
      return Math.ceil(layout.travelEndPx);
    case 'how':
      return Math.ceil(layout.dialStartPx);
    case 'overhead':
      return layout.direct ? 0 : Math.ceil(layout.homeEndPx);
    case 'ask':
      return Math.ceil(layout.askRestPx ?? 0);
  }
}

/** The place a scroll position belongs to. Everything after the last place belongs to it. */
export function placeAtScroll(scrollPx: number, layout: PlaceLayout): PlaceKey {
  const { askStartPx, askRestPx } = layout;
  if (
    askStartPx !== null &&
    askRestPx !== null &&
    scrollPx >= askStartPx + PLACE_BEGINS.ask * (askRestPx - askStartPx)
  ) {
    return 'ask';
  }
  if (layout.direct) return 'overhead';
  if (
    scrollPx >=
    layout.homeStartPx + PLACE_BEGINS.overhead * (layout.homeEndPx - layout.homeStartPx)
  ) {
    return 'overhead';
  }
  if (
    scrollPx >=
    layout.leaveStartPx + PLACE_BEGINS.how * (layout.dialStartPx - layout.leaveStartPx)
  ) {
    return 'how';
  }
  if (scrollPx >= PLACE_BEGINS.whose * layout.travelEndPx) return 'whose';
  return 'now';
}

/** The place an address names, or null: `#whose` is `whose`; anything else is no place. */
export function placeOfHash(hash: string): PlaceKey | null {
  const key = hash.startsWith('#') ? hash.slice(1) : hash;
  return PAGE_PLACES.find((place) => place.key === key)?.key ?? null;
}

/** Whether a way is long enough to be cut and not scrolled. */
export function isFarAway(fromPx: number, toPx: number, windowHeightPx: number): boolean {
  return Math.abs(toPx - fromPx) > NEAR_WINDOWS * windowHeightPx;
}
