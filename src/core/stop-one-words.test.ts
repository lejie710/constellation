import { describe, expect, it } from 'vitest';
import { roundedThousands } from './phrases.ts';
import {
  dataCredit,
  dataDateWords,
  formatClock,
  noObjectsLine,
  ringLabel,
  ruleLine,
  ruleLineWithoutPicture,
  stillLine,
  stillMadeWords,
  WITHOUT_SCRIPT_LINE,
} from './stop-one-words.ts';

describe('the small line when something is missing', () => {
  it('says the number could not be computed, without naming a number', () => {
    expect(noObjectsLine()).toBe(
      'Their number could not be computed here. Reloading the page may help.',
    );
    expect(noObjectsLine()).not.toMatch(/\d/);
  });

  it('states the rule without speaking of points when there is no picture', () => {
    expect(ruleLineWithoutPicture(10)).toBe(
      'Each is more than 10° above the horizon. This browser cannot draw the picture.',
    );
  });
});

describe('the one small line of the first screen', () => {
  it('states the rule alone before the picture has been counted', () => {
    expect(ruleLine(10, null)).toBe('The lit points are more than 10° above the horizon.');
  });

  it('states the rule alone when every lit point is in the picture', () => {
    expect(ruleLine(10, { above: 40, outside: 0, higher: 0 })).toBe(
      'The lit points are more than 10° above the horizon.',
    );
  });

  it('says most, and higher up, when most are outside and nearly all of those are higher', () => {
    expect(ruleLine(10, { above: 1517, outside: 900, higher: 880 })).toBe(
      'The lit points are more than 10° above the horizon. Most are outside this window, higher up.',
    );
  });

  it('gives the number when half or fewer are outside', () => {
    expect(ruleLine(10, { above: 3000, outside: 1500, higher: 100 })).toBe(
      'The lit points are more than 10° above the horizon. 1,500 are outside this window.',
    );
  });

  it('does not say higher up when only nine in ten are higher', () => {
    expect(ruleLine(10, { above: 100, outside: 60, higher: 54 })).toBe(
      'The lit points are more than 10° above the horizon. Most are outside this window.',
    );
  });
});

describe('the other computed words of the first screen', () => {
  it('labels the ring in two lines', () => {
    expect(ringLabel(10, 550)).toEqual(['10° above the horizon,', 'for an object 550 km up']);
  });

  it('prints the clock of a place eight hours ahead of UTC', () => {
    expect(formatClock(Date.parse('2026-12-01T11:59:48Z'), 8)).toBe('19:59:48');
    expect(formatClock(Date.parse('2026-12-01T16:00:05Z'), 8)).toBe('00:00:05');
  });

  it('credits a snapshot with the day it was downloaded', () => {
    const snapshot = { source: 'snapshot', atMs: Date.parse('2026-12-01T01:56:06Z') } as const;
    expect(dataCredit(snapshot, Date.parse('2027-03-01T00:00:00Z'))).toBe(
      'CelesTrak data, 1 December 2026.',
    );
  });

  it('credits fetched element sets with their age in whole hours, and with their day once a day old', () => {
    const at = Date.parse('2026-12-04T03:10:00Z');
    const fetched = { source: 'refresh', atMs: at } as const;
    const hour = 3_600_000;
    expect(dataDateWords(fetched, at)).toBe('under an hour old');
    expect(dataDateWords(fetched, at + hour - 1)).toBe('under an hour old');
    expect(dataDateWords(fetched, at + hour)).toBe('1 hour old');
    expect(dataDateWords(fetched, at + 5 * hour + 1)).toBe('5 hours old');
    expect(dataDateWords(fetched, at + 24 * hour - 1)).toBe('23 hours old');
    expect(dataDateWords(fetched, at + 24 * hour)).toBe('4 December 2026');
    // A clock that was set back gives no negative age.
    expect(dataDateWords(fetched, at - hour)).toBe('under an hour old');
    expect(dataCredit(fetched, at + 2 * hour)).toBe('CelesTrak data, 2 hours old.');
  });

  it('rounds a count to the nearest thousand for the public description', () => {
    expect(roundedThousands(29401)).toBe('29,000');
    expect(roundedThousands(29500)).toBe('30,000');
    expect(roundedThousands(499)).toBe('0');
  });
});

describe('the words of the still pictures', () => {
  it('says when the pictures were made in Penang’s own time, on Penang’s own day', () => {
    expect(stillMadeWords(Date.parse('2026-12-02T03:01:40Z'))).toBe(
      '2 December 2026 at 11:01, Penang time',
    );
    // Half past six in the evening by UTC is already the next day in Penang.
    expect(stillMadeWords(Date.parse('2026-12-02T18:30:00Z'))).toBe(
      '3 December 2026 at 02:30, Penang time',
    );
  });

  it('says that the picture is still and that the numbers are computed now', () => {
    expect(stillLine(Date.parse('2026-12-02T03:01:40Z'))).toBe(
      'A still picture, made 2 December 2026 at 11:01, Penang time. The numbers are computed now.',
    );
  });

  it('says so without a time when the pictures’ record did not arrive', () => {
    expect(stillLine(null)).toBe('A still picture. The numbers are computed now.');
  });

  it('gives a browser without JavaScript one sentence with no number in it', () => {
    expect(WITHOUT_SCRIPT_LINE).not.toMatch(/\d/);
    expect(WITHOUT_SCRIPT_LINE.split('. ')).toHaveLength(1);
  });
});
