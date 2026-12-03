import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDrawnCsv, storyAttributesByObject } from '../data/drawn-csv.ts';
import type { SnapshotAnswers, SnapshotMeta } from './snapshot.ts';
import {
  catalogueJunk,
  countDrawn,
  dayText,
  isJunk,
  junkOpening,
  junkSmallLine,
  sinceOpening,
  sinceYear,
  STORY_GROUP,
  storyGroup,
  whoseOpening,
  whoseSmallLine,
  yearByLine,
  yearCountLine,
} from './story-words.ts';
import { OBJECT_CLASSES } from './types.ts';

const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');
const code = (name: (typeof OBJECT_CLASSES)[number]): number => OBJECT_CLASSES.indexOf(name);

describe('the group of an object at the second stop', () => {
  it('is Starlink only for a working satellite the name rule gives to Starlink', () => {
    expect(storyGroup(code('payload_working'), 'Starlink')).toBe(STORY_GROUP.starlink);
    expect(storyGroup(code('payload_working'), '')).toBe(STORY_GROUP.otherWorking);
    expect(storyGroup(code('payload_not_working'), 'Starlink')).toBe(STORY_GROUP.rest);
    expect(storyGroup(code('debris'), 'Starlink')).toBe(STORY_GROUP.rest);
    expect(storyGroup(code('rocket_body'), '')).toBe(STORY_GROUP.rest);
  });
});

describe('what the page calls junk', () => {
  it('is debris, rocket bodies and payloads recorded as not working, and nothing else', () => {
    expect(OBJECT_CLASSES.filter((name) => isJunk(code(name)))).toEqual([
      'payload_not_working',
      'rocket_body',
      'debris',
    ]);
  });
});

describe('counting what is drawn this second', () => {
  //                         placed, group, junk, year
  const objects: [number, number, number, number][] = [
    [1, STORY_GROUP.starlink, 0, 2024],
    [1, STORY_GROUP.starlink, 0, 2025],
    [1, STORY_GROUP.otherWorking, 0, 1998],
    [1, STORY_GROUP.rest, 1, 1958],
    [1, STORY_GROUP.rest, 0, 1958],
    [0, STORY_GROUP.starlink, 0, 2026],
    [0, STORY_GROUP.rest, 1, 1990],
  ];
  const column = (k: number): number[] => objects.map((object) => object[k] ?? 0);
  const counts = countDrawn(
    Uint8Array.from(column(0)),
    Uint8Array.from(column(1)),
    Uint8Array.from(column(2)),
    Uint16Array.from(column(3)),
    1957,
    2026,
  );

  it('counts only the objects the worker placed', () => {
    expect(counts.drawn).toBe(5);
    expect(counts.working).toBe(3);
    expect(counts.starlink).toBe(2);
    expect(counts.junk).toBe(1);
  });

  it('gives, for each year, the drawn objects launched by the end of it', () => {
    expect(counts.launchedBy).toHaveLength(70);
    expect(counts.launchedBy[0]).toBe(0);
    expect(counts.launchedBy[1958 - 1957]).toBe(2);
    expect(counts.launchedBy[1997 - 1957]).toBe(2);
    expect(counts.launchedBy[1998 - 1957]).toBe(3);
    expect(counts.launchedBy[2024 - 1957]).toBe(4);
    expect(counts.launchedBy[2026 - 1957]).toBe(5);
  });

  it('refuses arrays of different lengths and years the wrong way round', () => {
    const one = new Uint8Array(1);
    expect(() => countDrawn(one, new Uint8Array(2), one, new Uint16Array(1), 1957, 2026)).toThrow(
      RangeError,
    );
    expect(() => countDrawn(one, one, one, new Uint16Array(1), 2026, 1957)).toThrow(RangeError);
  });
});

describe('the year of "launched since"', () => {
  it('is the latest year from which at least half of the working satellites were launched', () => {
    // 1957: 4, 1958: 1, 1959: 2, 1960: 3 -> from 1960 on is 3 of 10, from 1959 on is 5 of 10.
    expect(sinceYear(Uint32Array.from([4, 1, 2, 3]), 1957)).toEqual({
      year: 1959,
      since: 5,
      working: 10,
    });
  });

  it('takes the last year when it alone holds half', () => {
    expect(sinceYear(Uint32Array.from([1, 0, 1]), 2000)).toEqual({
      year: 2002,
      since: 1,
      working: 2,
    });
  });

  it('has no answer when no working satellite is drawn', () => {
    expect(sinceYear(new Uint32Array(5), 1957)).toBeNull();
  });
});

describe('the words of the second and third stops', () => {
  it('opens the second stop with the fraction rule for things counted', () => {
    expect(whoseOpening(11181, 16913)).toBe('Nearly two in three');
    expect(whoseOpening(1, 2)).toBe('About one in two');
    expect(whoseOpening(46, 100)).toBe('46 percent of');
  });

  it('says how Starlink is counted', () => {
    expect(whoseSmallLine()).toBe('Counted by name: names beginning STARLINK.');
  });

  it('opens the dial’s sentence with the same rule', () => {
    expect(sinceOpening({ year: 2024, since: 10318, working: 16913 })).toBe(
      'More than three in five',
    );
  });

  it('writes the dial’s count line for none, some and all', () => {
    expect(yearCountLine(0, 29398)).toBe('None of the 29,398 objects drawn');
    expect(yearCountLine(4820, 29398)).toBe('4,820 of the 29,398 objects drawn');
    expect(yearCountLine(29398, 29398)).toBe('All 29,398 objects drawn');
  });

  it('names the end of a whole year, and the catalogue’s last day for its last year', () => {
    expect(yearByLine(1990, 2026, '30 November 2026')).toBe(
      'had been launched by the end of 1990.',
    );
    expect(yearByLine(2026, 2026, '30 November 2026')).toBe(
      'had been launched by 30 November 2026, the date of the catalogue.',
    );
  });

  it('writes a day as the page writes dates, and refuses what is not a day', () => {
    expect(dayText('2026-11-30')).toBe('30 November 2026');
    expect(() => dayText('30 November 2026')).toThrow(RangeError);
    expect(() => dayText('2026-13-40')).toThrow(RangeError);
  });

  it('opens the junk sentence with the fraction rule for a whole', () => {
    expect(junkOpening({ junk: 16325, inEarthOrbit: 35293 })).toBe('46 percent of');
    expect(junkOpening({ junk: 49, inEarthOrbit: 100 })).toBe('Nearly half of');
    expect(junkSmallLine({ junk: 16325, inEarthOrbit: 35293 })).toBe(
      '16,325 of the 35,293 objects catalogued in Earth orbit.',
    );
  });
});

describe('the counts, held against the snapshot’s own answers', () => {
  const meta = JSON.parse(readFileSync(resolve(SNAPSHOT, 'meta.json'), 'utf8')) as SnapshotMeta;
  const answers = (
    JSON.parse(readFileSync(resolve(SNAPSHOT, 'answers.json'), 'utf8')) as SnapshotAnswers
  ).answers;
  const answer = (id: string): readonly (string | number | null)[] =>
    answers.find((entry) => entry.id === id)?.rows[0] ?? [];
  const drawn = parseDrawnCsv(readFileSync(resolve(SNAPSHOT, 'drawn.csv'), 'utf8'));
  const attributes = storyAttributesByObject(drawn.noradIds, drawn, 1957);
  const firstYear = Number(meta.catalogue_dates.first_launch.slice(0, 4));
  const lastYear = Number(meta.catalogue_dates.last_launch.slice(0, 4));
  const all = countDrawn(
    new Uint8Array(drawn.noradIds.length).fill(1),
    attributes.groups,
    attributes.junk,
    attributes.launchYears,
    firstYear,
    lastYear,
  );

  it('counts Starlink among the working satellites as the question starlink_share does', () => {
    expect([all.starlink, all.working]).toEqual(answer('starlink_share').slice(0, 2));
    expect(all.working).toBe(meta.counts.drawn_by_class.payload_working);
  });

  it('finds the year of working_launched_since', () => {
    const rule = sinceYear(all.workingByYear, firstYear);
    expect([rule?.year, rule?.since, rule?.working]).toEqual(answer('working_launched_since'));
  });

  it('counts the junk drawn as the manifest does, and every object by the last year', () => {
    const byClass = meta.counts.drawn_by_class;
    expect(all.junk).toBe(byClass.debris + byClass.rocket_body + byClass.payload_not_working);
    expect(all.drawn).toBe(meta.counts.drawn);
    expect(all.launchedBy[all.launchedBy.length - 1]).toBe(meta.counts.drawn);
  });

  it('takes the junk of the catalogue from the manifest, equal to the question junk_share', () => {
    const junk = catalogueJunk(meta.counts);
    expect([junk.junk, junk.inEarthOrbit]).toEqual(answer('junk_share').slice(3, 5));
  });
});
