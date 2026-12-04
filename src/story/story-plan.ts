/**
 * The plan of the story after the first screen: which stretches of scroll
 * there are, and what each one does to the colours, the camera and the words.
 *
 * Everything here is a pure function of the stretches' values, so the page
 * shows the same thing at the same scroll position whichever way the reader
 * came to it: scrolling back undoes scrolling down exactly.
 *
 * The stretches, in scroll order (their lengths are in `page.css`):
 *
 * | Stretch  | What happens                                                              |
 * | -------- | ------------------------------------------------------------------------- |
 * | `travel` | The camera goes from the first screen's window to the whole Earth          |
 * | (rest)   | Stop 2: whose the working satellites are                                   |
 * | `leave`  | Stop 2's words and colours go out; every point goes dark; the dial arrives |
 * | `dial`   | The year turns from the first year to the last, the same scroll for each   |
 * | (rest)   | The dial rests on the last year, with its sentence                         |
 * | `turn`   | The dial's one tone becomes junk in green and the rest receded             |
 * | (rest)   | The junk                                                                   |
 * | `home`   | The story's colours go out and the camera returns to the first window      |
 * | (rest)   | The dashboard                                                              |
 */
import { smoothBetween, type ScrollSegment, type SegmentValue } from './scroll-driver.ts';

/** Where the stretches begin and end, in pixels of scroll, measured by the page. */
export interface StoryMarks {
  /** The end of `travel`, which begins at 0. */
  readonly travelEndPx: number;
  readonly leaveStartPx: number;
  /** The end of `leave` is the start of `dial`. */
  readonly dialStartPx: number;
  readonly dialEndPx: number;
  readonly turnStartPx: number;
  readonly turnEndPx: number;
  /** Where the return to the first screen's window begins and ends: the dashboard rests after it. */
  readonly homeStartPx: number;
  readonly homeEndPx: number;
  /** The furthest the page scrolls. */
  readonly endPx: number;
}

/**
 * With reduced motion the camera, the colours and the words cut together,
 * once in each stretch, at these shares of it; each cut falls where no words
 * are on the screen. The dial is the exception: there scrolling is the
 * control, so the year still follows the scroll.
 */
export const REDUCED_MOTION_CUTS = { leave: 0.3, turn: 0.5, home: 0.5 } as const;

/** The stretches for the scroll driver. */
export function storySegments(marks: StoryMarks): ScrollSegment[] {
  return [
    { name: 'travel', startPx: 0, lengthPx: marks.travelEndPx },
    {
      name: 'leave',
      startPx: marks.leaveStartPx,
      lengthPx: marks.dialStartPx - marks.leaveStartPx,
      reducedMotion: { cutAt: REDUCED_MOTION_CUTS.leave },
    },
    {
      name: 'dial',
      startPx: marks.dialStartPx,
      lengthPx: marks.dialEndPx - marks.dialStartPx,
      reducedMotion: 'follow',
    },
    {
      name: 'turn',
      startPx: marks.turnStartPx,
      lengthPx: marks.turnEndPx - marks.turnStartPx,
      reducedMotion: { cutAt: REDUCED_MOTION_CUTS.turn },
    },
    {
      name: 'home',
      startPx: marks.homeStartPx,
      lengthPx: marks.homeEndPx - marks.homeStartPx,
      reducedMotion: { cutAt: REDUCED_MOTION_CUTS.home },
    },
  ];
}

/** The page's landmarks in order, for keeping the reader's place when the window changes size. */
export function storyLandmarksPx(marks: StoryMarks): number[] {
  return [
    0,
    marks.travelEndPx,
    marks.leaveStartPx,
    marks.dialStartPx,
    marks.dialEndPx,
    marks.turnStartPx,
    marks.turnEndPx,
    marks.homeStartPx,
    marks.homeEndPx,
    marks.endPx,
  ];
}

/** The stretches' values at one moment. */
export interface StoryScroll {
  readonly travel: SegmentValue;
  /**
   * The share of the travel the reader has scrolled, 0 to 1, whether or not
   * the travel itself cuts for reduced motion.
   */
  readonly travelScrolled: number;
  readonly leave: SegmentValue;
  readonly dial: SegmentValue;
  readonly turn: SegmentValue;
  readonly home: SegmentValue;
}

/**
 * The stretches as they stand when the story is skipped (the direct address
 * of the dashboard): every one of them complete.
 */
export const STORY_COMPLETE: StoryScroll = {
  travel: { raw: 1, eased: 1 },
  travelScrolled: 1,
  leave: { raw: 1, eased: 1 },
  dial: { raw: 1, eased: 1 },
  turn: { raw: 1, eased: 1 },
  home: { raw: 1, eased: 1 },
};

/**
 * Where in its stretch each change of meaning happens, as a pair of shares:
 * nothing before the first, complete after the second.
 */
export const COLOUR_TURNS = {
  /** Colour comes to mean whose, in the middle of the travel. */
  whose: [0.22, 0.78],
  /** Stop 2's colours go out: at the first year nothing drawn had been launched. */
  history: [0.1, 0.5],
  /** The dial's one tone becomes junk and the rest, in the first half of the turn. */
  junk: [0.1, 0.48],
  /** Points just lit stop standing out as the dial reaches its end. */
  freshEnds: [0.975, 1],
  /** The story's colours go out on the way home: a point means again what it meant on the first screen. */
  home: [0.15, 0.6],
} as const;

/** What the colour of a point means, as the scene's look takes it. */
export interface ColourLook {
  readonly whose: number;
  readonly history: number;
  readonly fresh: number;
  readonly junk: number;
}

/** The colours at a scroll position. With reduced motion nothing just lit stands out. */
export function colourLook(scroll: StoryScroll, reducedMotion: boolean): ColourLook {
  const story = 1 - smoothBetween(COLOUR_TURNS.home[0], COLOUR_TURNS.home[1], scroll.home.eased);
  return {
    whose: story * smoothBetween(COLOUR_TURNS.whose[0], COLOUR_TURNS.whose[1], scroll.travel.eased),
    history:
      story * smoothBetween(COLOUR_TURNS.history[0], COLOUR_TURNS.history[1], scroll.leave.eased),
    fresh: reducedMotion
      ? 0
      : 1 - smoothBetween(COLOUR_TURNS.freshEnds[0], COLOUR_TURNS.freshEnds[1], scroll.dial.raw),
    junk: smoothBetween(COLOUR_TURNS.junk[0], COLOUR_TURNS.junk[1], scroll.turn.eased),
  };
}

/** How far the camera has gone along each of the third stop's three steps, 0 to 1. */
export interface CameraShares {
  readonly leave: number;
  readonly dial: number;
  readonly turn: number;
}

/**
 * The camera's slow travel through the third stop. Across the dial it moves
 * smoothly with the scroll; with reduced motion it does not travel there, and
 * takes that step at the cut of the turn instead.
 */
export function cameraShares(scroll: StoryScroll, reducedMotion: boolean): CameraShares {
  return {
    leave: scroll.leave.eased,
    dial: reducedMotion ? scroll.turn.eased : smoothBetween(0, 1, scroll.dial.raw),
    turn: scroll.turn.eased,
  };
}

/**
 * Where in its stretch each block of words comes or goes. A block is pinned
 * and only fades: it never rides over a travel. Each hand-over is done by the
 * middle of its stretch, so a key press that rests there finds words.
 */
export const WORD_FADES = {
  /**
   * The cue at the foot of the first screen, by the share of the travel the
   * reader has scrolled. Not by the travel's own value: with reduced motion
   * that stays 0 until its cut, and the cue would ride up the screen with
   * the first stop and cross the ring's label.
   */
  cueOut: [0.02, 0.14],
  /** Stop 2's words come once the Earth is nearly in place, by the travel as eased. */
  whoseIn: [0.8, 0.97],
  whoseOut: [0, 0.35],
  /** The dial comes as stop 2 has gone, and goes at the start of the turn. */
  fillIn: [0.35, 0.5],
  fillOut: [0, 0.3],
  junkIn: [0.32, 0.48],
  /** The junk's words go as the way home begins; the dashboard comes once the window is nearly back. */
  junkOut: [0, 0.3],
  dashIn: [0.8, 0.97],
} as const;

/** How strongly each block of words is shown, 0 to 1, to two decimal places. */
export interface WordShows {
  readonly cue: number;
  readonly whose: number;
  /** The dial's block: the year, the count line and the curve. */
  readonly fill: number;
  /** The sentence that arrives with the last year. */
  readonly arrival: number;
  /** The dial's count line, which gives way to that sentence. */
  readonly count: number;
  readonly junk: number;
  /** The dashboard. */
  readonly dash: number;
}

const round2 = (x: number): number => Math.round(x * 100) / 100;
const between = (pair: readonly [number, number], x: number): number =>
  smoothBetween(pair[0], pair[1], x);

/**
 * The words at a scroll position. `lastYearFrom` is the share of the dial's
 * stretch from which the last year is shown: the dial's sentence arrives over
 * that last year and the count line gives way to it, so a screen never holds
 * more than one sentence and one small line.
 */
export function wordShows(scroll: StoryScroll, lastYearFrom: number): WordShows {
  const arrival = round2(smoothBetween(lastYearFrom, 1, scroll.dial.raw));
  return {
    cue: round2(1 - between(WORD_FADES.cueOut, scroll.travelScrolled)),
    whose: round2(
      between(WORD_FADES.whoseIn, scroll.travel.eased) *
        (1 - between(WORD_FADES.whoseOut, scroll.leave.raw)),
    ),
    fill: round2(
      between(WORD_FADES.fillIn, scroll.leave.raw) *
        (1 - between(WORD_FADES.fillOut, scroll.turn.raw)),
    ),
    arrival,
    count: round2(1 - arrival),
    junk: round2(
      between(WORD_FADES.junkIn, scroll.turn.raw) *
        (1 - between(WORD_FADES.junkOut, scroll.home.raw)),
    ),
    dash: round2(between(WORD_FADES.dashIn, scroll.home.eased)),
  };
}
