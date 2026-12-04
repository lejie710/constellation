import { describe, expect, it } from 'vitest';
import {
  creditLine,
  CREDITS_ANCHOR,
  CREDITS_LINK_WORDS,
  deviceLine,
  everyWords,
  levelReasonWords,
  METHOD_HEADING,
  METHOD_PAGE,
  type DeviceShown,
} from './foot-words.ts';
import { METHOD_SECTIONS } from './method-words.ts';

const FULL: DeviceShown = {
  level: 'full',
  reason: { kind: 'none' },
  still: null,
};

describe('the link to the method page', () => {
  it('is worded as that page is titled and leads to its file', () => {
    expect(METHOD_HEADING).toBe('How these numbers are counted');
    expect(METHOD_PAGE).toBe('method.html');
  });

  it('has a second address for the credits, which is a part of that page', () => {
    expect(CREDITS_LINK_WORDS).toBe('Sources, terms and credits');
    const part = METHOD_SECTIONS.find((each) => each.key === CREDITS_ANCHOR);
    expect(part?.title).toBe(CREDITS_LINK_WORDS);
  });
});

describe('the short credit', () => {
  it('names the data’s source with its date, and whose the pictures of the Earth are', () => {
    expect(creditLine('1 December 2026')).toBe(
      'Orbit data and catalogue: CelesTrak, orbit data downloaded 1 December 2026. Earth images: NASA Earth Observatory.',
    );
  });

  it('follows the date it is given, and states none when there is none', () => {
    expect(creditLine('9 January 2027')).toContain('orbit data downloaded 9 January 2027.');
    expect(creditLine('')).toBe(
      'Orbit data and catalogue: CelesTrak. Earth images: NASA Earth Observatory.',
    );
  });
});

describe('what this device is showing', () => {
  it('states the objects drawn and how often they are computed', () => {
    expect(deviceLine(FULL, 28_997, 1000)).toBe(
      'This device is showing the full picture: all 28,997 objects with a position are drawn, each recomputed every second.',
    );
  });

  it('says so when the picture cannot be drawn, and that the numbers are still computed', () => {
    const text = deviceLine(
      { ...FULL, level: 'still', reason: { kind: 'no-webgl' } },
      28_997,
      1000,
    );
    expect(text).toContain('cannot draw the picture');
    expect(text).toContain('All 28,997 with a position are still counted');
  });

  it('says in two short sentences that the picture is the lighter one, why, and that every object is still counted', () => {
    const text = deviceLine(
      { level: 'lighter', reason: { kind: 'touch' }, still: null },
      28_997,
      2000,
    );
    expect(text).toBe(
      'This device is showing the lighter picture, because this is a touch device. ' +
        'All 28,997 objects with a position are still drawn and counted.',
    );
    // What is lighter is the method page's to say: the foot of a small screen stays short.
    expect(text.length).toBeLessThan(160);
  });

  it('says why the lightest picture was reached, as shortly', () => {
    const text = deviceLine(
      { level: 'lightest', reason: { kind: 'measured', rate: 21.4 }, still: null },
      28_997,
      2000,
    );
    expect(text).toBe(
      'This device is showing the lightest picture, because the lighter picture was measured at about 21 pictures a second here, under 27. ' +
        'All 28,997 objects with a position are still drawn and counted.',
    );
  });

  it('says when the still pictures were made and that nothing in them can be lit', () => {
    const text = deviceLine(
      {
        level: 'still',
        reason: { kind: 'asked' },
        still: { made: '2 December 2026 at 11:01, Penang time', drawn: 28_990 },
      },
      28_997,
      1000,
    );
    expect(text).toBe(
      'This device is showing a still picture, because the address of this page asks for it. ' +
        'The pictures were made 2 December 2026 at 11:01, Penang time, from the 28,990 objects the moving page drew that second. ' +
        'All 28,997 objects with a position now are counted, and every number is computed now, every second; nothing can be lit or moved in a still picture.',
    );
  });

  it('gives each reason its own words', () => {
    expect(levelReasonWords({ kind: 'threads', threads: 4 })).toBe(
      'this device reports 4 processor threads',
    );
    expect(levelReasonWords({ kind: 'memory', memoryGb: 2 })).toBe(
      'this device reports 2 GB of memory',
    );
    expect(levelReasonWords({ kind: 'no-webgl' })).toBe(
      'this browser cannot draw the moving picture',
    );
  });
});

describe('an interval in words', () => {
  it('is a second or so many seconds', () => {
    expect(everyWords(1000)).toBe('every second');
    expect(everyWords(5000)).toBe('every 5 seconds');
  });
});
