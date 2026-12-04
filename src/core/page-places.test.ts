import { describe, expect, it } from 'vitest';
import {
  isFarAway,
  NEAR_WINDOWS,
  PAGE_PLACES,
  placeAtScroll,
  placeIsHere,
  placeOfHash,
  placeTargetPx,
  type PlaceLayout,
} from './page-places.ts';

/** A page of round numbers: the second screen rests at 800, the dial stands at 2000, the dashboard rests at 7000. */
const STORY: PlaceLayout = {
  direct: false,
  travelEndPx: 800,
  leaveStartPx: 1200,
  dialStartPx: 2000,
  homeStartPx: 6400,
  homeEndPx: 7000,
  askStartPx: null,
  askRestPx: null,
};
const WITH_ASK: PlaceLayout = { ...STORY, askStartPx: 8000, askRestPx: 8600 };

describe('the places of the page', () => {
  it('are five, each with its own address, in scroll order', () => {
    expect(PAGE_PLACES.map((place) => place.key)).toEqual([
      'now',
      'whose',
      'how',
      'overhead',
      'ask',
    ]);
    expect(PAGE_PLACES.map((place) => place.name)).toEqual([
      'Now',
      'Whose',
      'How',
      'Overhead',
      'Ask',
    ]);
  });

  it('rest where the story rests: the top, the second screen, the dial at its first year, the dashboard', () => {
    expect(placeTargetPx('now', STORY)).toBe(0);
    expect(placeTargetPx('whose', STORY)).toBe(800);
    expect(placeTargetPx('how', STORY)).toBe(2000);
    expect(placeTargetPx('overhead', STORY)).toBe(7000);
  });

  it('rest on a whole pixel at or after the measured place, so the stretch before it is complete', () => {
    expect(placeTargetPx('whose', { ...STORY, travelEndPx: 764.4 })).toBe(765);
  });

  it('have no fifth place until the page has the section of the questions, and one after', () => {
    expect(placeIsHere('ask', STORY)).toBe(false);
    expect(placeTargetPx('ask', STORY)).toBeNull();
    expect(placeIsHere('ask', WITH_ASK)).toBe(true);
    expect(placeTargetPx('ask', WITH_ASK)).toBe(8600);
  });

  it('on the direct address keep only what is on that page, with the dashboard at the top', () => {
    const direct: PlaceLayout = { ...WITH_ASK, direct: true };
    expect(placeIsHere('now', direct)).toBe(false);
    expect(placeIsHere('whose', direct)).toBe(false);
    expect(placeIsHere('how', direct)).toBe(false);
    expect(placeTargetPx('overhead', direct)).toBe(0);
    expect(placeTargetPx('ask', direct)).toBe(8600);
    expect(placeAtScroll(0, direct)).toBe('overhead');
    expect(placeAtScroll(8500, direct)).toBe('ask');
  });
});

describe('the place a scroll position belongs to', () => {
  it('changes once the words of the next place have arrived', () => {
    expect(placeAtScroll(0, STORY)).toBe('now');
    expect(placeAtScroll(479, STORY)).toBe('now');
    expect(placeAtScroll(480, STORY)).toBe('whose');
    expect(placeAtScroll(1519, STORY)).toBe('whose');
    expect(placeAtScroll(1520, STORY)).toBe('how');
    expect(placeAtScroll(6639, STORY)).toBe('how');
    expect(placeAtScroll(6640, STORY)).toBe('overhead');
  });

  it('is the place itself at every resting position', () => {
    for (const place of PAGE_PLACES) {
      const at = placeTargetPx(place.key, WITH_ASK);
      expect(at).not.toBeNull();
      expect(placeAtScroll(at ?? 0, WITH_ASK)).toBe(place.key);
    }
  });

  it('gives everything after the last place to it: the foot belongs to the dashboard, or to the questions once they exist', () => {
    expect(placeAtScroll(50_000, STORY)).toBe('overhead');
    expect(placeAtScroll(8239, WITH_ASK)).toBe('overhead');
    expect(placeAtScroll(8240, WITH_ASK)).toBe('ask');
    expect(placeAtScroll(50_000, WITH_ASK)).toBe('ask');
  });
});

describe('an address', () => {
  it('names a place only when it is one of the five', () => {
    expect(placeOfHash('#whose')).toBe('whose');
    expect(placeOfHash('ask')).toBe('ask');
    expect(placeOfHash('')).toBeNull();
    expect(placeOfHash('#')).toBeNull();
    expect(placeOfHash('#foot')).toBeNull();
    expect(placeOfHash('#Whose')).toBeNull();
  });
});

describe('a way between two places', () => {
  it('is scrolled up to 1.6 windows and cut beyond', () => {
    expect(NEAR_WINDOWS).toBe(1.6);
    expect(isFarAway(0, 1440, 900)).toBe(false);
    expect(isFarAway(0, 1441, 900)).toBe(true);
    expect(isFarAway(7000, 5560, 900)).toBe(false);
    expect(isFarAway(7000, 0, 900)).toBe(true);
  });
});
