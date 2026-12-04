import { describe, expect, it } from 'vitest';
import { segmentProgress, segmentValue, type SegmentValue } from './scroll-driver.ts';
import {
  cameraShares,
  colourLook,
  REDUCED_MOTION_CUTS,
  storyLandmarksPx,
  storySegments,
  wordShows,
  type StoryMarks,
  type StoryScroll,
} from './story-plan.ts';

/** The marks of a window 1,000 pixels tall, by the lengths of the style sheet. */
const MARKS: StoryMarks = {
  travelEndPx: 850,
  leaveStartPx: 1350,
  dialStartPx: 2150,
  dialEndPx: 4150,
  turnStartPx: 5300,
  turnEndPx: 6000,
  homeStartPx: 7100,
  homeEndPx: 7800,
  endPx: 8800,
};
const LAST_YEAR_FROM = 69 / 70;

const at = (positionPx: number, reducedMotion = false): StoryScroll => {
  const value = (name: string): SegmentValue => {
    const segment = storySegments(MARKS).find((entry) => entry.name === name);
    if (segment === undefined) throw new Error(`no stretch ${name}`);
    return segmentValue(positionPx, segment, reducedMotion);
  };
  return {
    travel: value('travel'),
    travelScrolled: segmentProgress(positionPx, {
      name: 'travel',
      startPx: 0,
      lengthPx: MARKS.travelEndPx,
    }),
    leave: value('leave'),
    dial: value('dial'),
    turn: value('turn'),
    home: value('home'),
  };
};

describe('the stretches of the story', () => {
  it('are five, in scroll order, none overlapping', () => {
    const segments = storySegments(MARKS);
    expect(segments.map((segment) => segment.name)).toEqual([
      'travel',
      'leave',
      'dial',
      'turn',
      'home',
    ]);
    for (let i = 1; i < segments.length; i++) {
      const before = segments[i - 1];
      const here = segments[i];
      expect(here?.startPx).toBeGreaterThanOrEqual(
        (before?.startPx ?? 0) + (before?.lengthPx ?? 0),
      );
    }
  });

  it('gives the dial two windows of scroll', () => {
    const dial = storySegments(MARKS).find((segment) => segment.name === 'dial');
    expect(dial?.lengthPx).toBe(2000);
  });

  it('lists the landmarks in ascending order from 0', () => {
    const landmarks = storyLandmarksPx(MARKS);
    expect(landmarks[0]).toBe(0);
    expect([...landmarks].sort((a, b) => a - b)).toEqual(landmarks);
    expect(landmarks).toHaveLength(10);
  });
});

describe('the words at each resting place', () => {
  it('shows only the cue at the top', () => {
    expect(wordShows(at(0), LAST_YEAR_FROM)).toEqual({
      cue: 1,
      whose: 0,
      fill: 0,
      arrival: 0,
      count: 1,
      junk: 0,
      dash: 0,
    });
  });

  it('shows the second stop alone while it rests', () => {
    for (const y of [850, 1100, 1350]) {
      expect(wordShows(at(y), LAST_YEAR_FROM)).toMatchObject({
        cue: 0,
        whose: 1,
        fill: 0,
        junk: 0,
        dash: 0,
      });
    }
  });

  it('shows the dial with its count line while the year turns', () => {
    expect(wordShows(at(3000), LAST_YEAR_FROM)).toMatchObject({
      whose: 0,
      fill: 1,
      arrival: 0,
      count: 1,
      junk: 0,
      dash: 0,
    });
  });

  it('gives the count line’s place to the sentence at the last year', () => {
    for (const y of [4150, 4700, 5300]) {
      expect(wordShows(at(y), LAST_YEAR_FROM)).toMatchObject({
        fill: 1,
        arrival: 1,
        count: 0,
        junk: 0,
        dash: 0,
      });
    }
    // Never both in full: the two together are always one line's worth.
    for (let y = 2150; y <= 4150; y += 7) {
      const shows = wordShows(at(y), LAST_YEAR_FROM);
      expect(shows.arrival + shows.count).toBeCloseTo(1, 9);
    }
  });

  it('shows the junk alone at the end', () => {
    for (const y of [6000, 6500, 7100]) {
      expect(wordShows(at(y), LAST_YEAR_FROM)).toMatchObject({ whose: 0, fill: 0, junk: 1 });
    }
  });

  it('never shows two stops’ words in full at once', () => {
    for (let y = 0; y <= 7100; y += 5) {
      const shows = wordShows(at(y), LAST_YEAR_FROM);
      const full = [shows.whose, shows.fill, shows.junk].filter((value) => value > 0.5);
      expect(full.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('what the colour of a point means', () => {
  it('is the first screen’s at the top, whose at the second stop', () => {
    expect(colourLook(at(0), false)).toEqual({ whose: 0, history: 0, fresh: 1, junk: 0 });
    expect(colourLook(at(1100), false)).toEqual({ whose: 1, history: 0, fresh: 1, junk: 0 });
  });

  it('is the year from the start of the dial, and junk from the end of the turn', () => {
    expect(colourLook(at(2150), false)).toMatchObject({ whose: 1, history: 1, junk: 0 });
    expect(colourLook(at(4700), false)).toEqual({ whose: 1, history: 1, fresh: 0, junk: 0 });
    expect(colourLook(at(6000), false)).toMatchObject({ history: 1, junk: 1 });
  });

  it('lets nothing stand out for a visitor who asked for reduced motion', () => {
    expect(colourLook(at(3000, true), true).fresh).toBe(0);
  });
});

describe('the same scroll position always shows the same thing', () => {
  it('whichever way the reader came to it', () => {
    const down: string[] = [];
    const up: string[] = [];
    const told = (y: number): string =>
      JSON.stringify([
        wordShows(at(y), LAST_YEAR_FROM),
        colourLook(at(y), false),
        cameraShares(at(y), false),
      ]);
    for (let y = 0; y <= 7100; y += 50) down.push(told(y));
    for (let y = 7100; y >= 0; y -= 50) up.push(told(y));
    expect(up.reverse()).toEqual(down);
  });
});

describe('reduced motion', () => {
  it('takes the cue away with the first scroll, long before the travel cuts', () => {
    expect(wordShows(at(0, true), LAST_YEAR_FROM).cue).toBe(1);
    // 20 percent of the travel: the camera has not cut yet, the cue is gone.
    const scrolled = at(0.2 * MARKS.travelEndPx, true);
    expect(scrolled.travel.raw).toBe(0);
    expect(wordShows(scrolled, LAST_YEAR_FROM).cue).toBe(0);
  });

  it('cuts each change once, where no words are on the screen', () => {
    const leaveCut = MARKS.leaveStartPx + REDUCED_MOTION_CUTS.leave * 800;
    expect(wordShows(at(leaveCut - 1, true), LAST_YEAR_FROM)).toMatchObject({ whose: 1, fill: 0 });
    expect(wordShows(at(leaveCut + 1, true), LAST_YEAR_FROM)).toMatchObject({ whose: 0, fill: 1 });
    expect(colourLook(at(leaveCut - 1, true), true).history).toBe(0);
    expect(colourLook(at(leaveCut + 1, true), true).history).toBe(1);
    const turnCut = MARKS.turnStartPx + REDUCED_MOTION_CUTS.turn * 700;
    expect(wordShows(at(turnCut - 1, true), LAST_YEAR_FROM)).toMatchObject({ fill: 1, junk: 0 });
    expect(wordShows(at(turnCut + 1, true), LAST_YEAR_FROM)).toMatchObject({ fill: 0, junk: 1 });
    expect(colourLook(at(turnCut + 1, true), true).junk).toBe(1);
  });

  it('still lets the dial follow the scroll', () => {
    expect(at(3150, true).dial.raw).toBe(0.5);
    expect(at(2650, true).dial.raw).toBe(0.25);
  });

  it('does not move the camera across the dial: that step is taken at the turn’s cut', () => {
    expect(cameraShares(at(3150, true), true)).toEqual({ leave: 1, dial: 0, turn: 0 });
    expect(cameraShares(at(6000, true), true)).toEqual({ leave: 1, dial: 1, turn: 1 });
    expect(cameraShares(at(3150, false), false).dial).toBe(0.5);
  });
});

describe('the way home to the dashboard', () => {
  it('lets the junk go first and brings the dashboard once the window is nearly back', () => {
    expect(wordShows(at(7100), LAST_YEAR_FROM)).toMatchObject({ junk: 1, dash: 0 });
    expect(wordShows(at(7450), LAST_YEAR_FROM)).toMatchObject({ junk: 0, dash: 0 });
    expect(wordShows(at(7800), LAST_YEAR_FROM)).toMatchObject({ junk: 0, dash: 1 });
    expect(wordShows(at(8800), LAST_YEAR_FROM)).toMatchObject({
      whose: 0,
      fill: 0,
      junk: 0,
      dash: 1,
    });
  });

  it('puts the story colours out, so a point means what it meant on the first screen', () => {
    expect(colourLook(at(7100), false)).toMatchObject({ whose: 1, history: 1 });
    expect(colourLook(at(7800), false)).toMatchObject({ whose: 0, history: 0 });
    expect(colourLook(at(8800), false)).toMatchObject({ whose: 0, history: 0 });
  });

  it('cuts once with reduced motion, words and colours together', () => {
    const cut = 7100 + 700 * REDUCED_MOTION_CUTS.home;
    expect(wordShows(at(cut - 1, true), LAST_YEAR_FROM)).toMatchObject({ junk: 1, dash: 0 });
    expect(wordShows(at(cut + 1, true), LAST_YEAR_FROM)).toMatchObject({ junk: 0, dash: 1 });
    expect(colourLook(at(cut + 1, true), true)).toMatchObject({ whose: 0, history: 0 });
  });

  it('never shows the dashboard with another block of words', () => {
    for (let y = 0; y <= 8800; y += 25) {
      const shows = wordShows(at(y), LAST_YEAR_FROM);
      if (shows.dash > 0) expect(shows.whose + shows.fill + shows.junk).toBe(0);
    }
  });
});
