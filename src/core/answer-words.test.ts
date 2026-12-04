import { describe, expect, it } from 'vitest';
import {
  answerParts,
  answerSentence,
  ASK_CONTROLS,
  dayAndMonth,
  engineLine,
  firstRow,
  FURTHER_QUESTIONS,
  litLine,
  NO_ROW_SENTENCE,
  notAQueryLine,
  pickedClearWord,
  QUESTION_IDS,
  STORY_QUESTIONS,
} from './answer-words.ts';

describe('each answer as one sentence, from its row alone', () => {
  it('says the Starlink share in words and in counts', () => {
    expect(
      answerSentence('starlink_share', {
        starlink_drawn: 11181,
        working_drawn: 16913,
        starlink_catalogued: 11400,
        working_catalogued: 17482,
      }),
    ).toBe(
      'Nearly two in three: 11,181 of the 16,913 working satellites drawn have a name beginning STARLINK.',
    );
  });

  it('says how many working satellites were launched since the year', () => {
    expect(
      answerSentence('working_launched_since', {
        since_year: 2024,
        launched_since: 10318,
        working_drawn: 16913,
      }),
    ).toBe(
      'More than three in five: 10,318 of the 16,913 working satellites drawn were launched since 2024.',
    );
  });

  it('says the junk share as a part of a whole, with its three kinds', () => {
    expect(
      answerSentence('junk_share', {
        debris: 12539,
        rocket_bodies: 2307,
        not_working: 1479,
        junk: 16325,
        in_earth_orbit: 35293,
      }),
    ).toBe(
      '46 percent: 16,325 of the 35,293 objects tracked in Earth orbit are debris (12,539), rocket bodies (2,307) or satellites that no longer work (1,479).',
    );
  });

  it('names the parent of the largest debris cloud without the catalogue’s ending', () => {
    expect(
      answerSentence('largest_debris_cloud', {
        object_name: 'FENGYUN 1C DEB',
        launch_date: '1999-05-10',
        pieces_in_orbit: 2310,
        all_debris_in_orbit: 12539,
      }),
    ).toBe(
      'FENGYUN 1C, launched in 1999, left 2,310 pieces of debris still in orbit: 18 percent of all 12,539.',
    );
  });

  it('writes one piece as one piece', () => {
    expect(
      answerSentence('largest_debris_cloud', {
        object_name: 'LONE',
        launch_date: '2001-02-03',
        pieces_in_orbit: 1,
        all_debris_in_orbit: 4,
      }),
    ).toBe('LONE, launched in 2001, left 1 piece of debris still in orbit: 25 percent of all 4.');
  });

  it('says the oldest object with its day and its full years', () => {
    expect(
      answerSentence('oldest_in_orbit', {
        object_name: 'VANGUARD 1',
        norad_cat_id: 5,
        object_class: 'payload_not_working',
        launch_date: '1958-03-17',
        full_years_up: 68,
        counted_to: '2026-11-30',
      }),
    ).toBe(
      'VANGUARD 1, launched on 17 March 1958, is the oldest thing still in orbit: 68 years up.',
    );
    expect(
      answerSentence('oldest_in_orbit', {
        object_name: 'NEW',
        launch_date: '2025-03-17',
        full_years_up: 1,
      }),
    ).toBe('NEW, launched on 17 March 2025, is the oldest thing still in orbit: 1 year up.');
  });

  it('says what went up and came down, to the catalogue’s last day', () => {
    expect(
      answerSentence('this_year_up_and_down', {
        year: 2026,
        went_up: 4089,
        came_down: 1260,
        counted_to: '2026-11-30',
      }),
    ).toBe('4,089 objects went up in 2026, to 30 November, and 1,260 came down.');
    expect(
      answerSentence('this_year_up_and_down', {
        year: 2026,
        went_up: 1,
        came_down: 0,
        counted_to: '2026-01-02',
      }),
    ).toBe('1 object went up in 2026, to 2 January, and 0 came down.');
  });

  it('marks exactly one part of each sentence as the figure or name it turns on', () => {
    const parts = answerParts('junk_share', {
      debris: 1,
      rocket_bodies: 1,
      not_working: 0,
      junk: 2,
      in_earth_orbit: 4,
    });
    expect(parts.filter((part) => part.turnsOn).map((part) => part.text)).toEqual(['2']);
  });

  it('refuses a row that lacks a column the sentence needs', () => {
    expect(() => answerSentence('starlink_share', { starlink_drawn: 3 })).toThrow(TypeError);
    expect(() =>
      answerSentence('oldest_in_orbit', { object_name: '', launch_date: 'x', full_years_up: 1 }),
    ).toThrow(TypeError);
    expect(() =>
      answerSentence('junk_share', {
        debris: 1.5,
        rocket_bodies: 0,
        not_working: 0,
        junk: 1,
        in_earth_orbit: 2,
      }),
    ).toThrow(TypeError);
  });

  it('says so when nothing is drawn or nothing came back', () => {
    expect(answerSentence('starlink_share', { starlink_drawn: 0, working_drawn: 0 })).toBe(
      'No working satellite is drawn this second.',
    );
    expect(answerSentence('junk_share', null)).toBe(NO_ROW_SENTENCE);
  });

  it('reads the first row by its column names', () => {
    expect(
      firstRow(
        ['a', 'b'],
        [
          [1, 'x'],
          [2, 'y'],
        ],
      ),
    ).toEqual({ a: 1, b: 'x' });
    expect(firstRow(['a'], [])).toBeNull();
  });

  it('writes a day without its year', () => {
    expect(dayAndMonth('2026-11-29')).toBe('29 November');
  });
});

describe('the questions on offer', () => {
  it('are the three story sentences and three further questions', () => {
    expect(QUESTION_IDS).toHaveLength(6);
    expect(STORY_QUESTIONS).toEqual(['starlink_share', 'working_launched_since', 'junk_share']);
    expect(Object.keys(FURTHER_QUESTIONS)).toEqual(
      QUESTION_IDS.filter((id) => !STORY_QUESTIONS.includes(id)),
    );
  });
});

describe('the line that says how many of an answer’s objects are lit', () => {
  it('says all of them when all are drawn', () => {
    expect(litLine('starlink_share', { total: 11181, lit: 11181, noPosition: 0 })).toBe(
      'All 11,181 are drawn here, lit.',
    );
  });

  it('gives each reason its own count when both apply', () => {
    expect(litLine('junk_share', { total: 16325, lit: 12478, noPosition: 2 })).toBe(
      '12,478 of the 16,325 are drawn here, lit; of the rest, 2 have no computable position this second and 3,845 are not in the public orbit data this page uses.',
    );
    expect(litLine('junk_share', { total: 10, lit: 7, noPosition: 1 })).toBe(
      '7 of the 10 are drawn here, lit; of the rest, 1 has no computable position this second and 2 are not in the public orbit data this page uses.',
    );
    expect(litLine('junk_share', { total: 10, lit: 8, noPosition: 1 })).toBe(
      '8 of the 10 are drawn here, lit; of the rest, 1 has no computable position this second and 1 is not in the public orbit data this page uses.',
    );
  });

  it('gives the one reason when only one applies', () => {
    expect(litLine('largest_debris_cloud', { total: 2310, lit: 1989, noPosition: 0 })).toBe(
      '1,989 of the 2,310 pieces are drawn here, lit; the rest are not in the public orbit data this page uses.',
    );
    expect(litLine('this_year_up_and_down', { total: 5, lit: 3, noPosition: 2 })).toBe(
      '3 of the 5 that went up and are still in orbit are drawn here, lit; the rest have no computable position this second.',
    );
  });

  it('says of a single object whether it is on the globe, and why not', () => {
    expect(litLine('oldest_in_orbit', { total: 1, lit: 1, noPosition: 0 })).toBe(
      'It is on the globe, lit.',
    );
    expect(litLine('oldest_in_orbit', { total: 1, lit: 0, noPosition: 0 })).toBe(
      'It cannot be drawn: it is not in the public orbit data this page uses.',
    );
    expect(litLine('oldest_in_orbit', { total: 1, lit: 0, noPosition: 1 })).toBe(
      'It cannot be drawn: it has no computable position this second.',
    );
  });

  it('says so when none can be drawn, and nothing when the answer is about no object', () => {
    expect(litLine('junk_share', { total: 4, lit: 0, noPosition: 0 })).toBe(
      'None of the 4 can be drawn: the rest are not in the public orbit data this page uses.',
    );
    expect(litLine('junk_share', { total: 0, lit: 0, noPosition: 0 })).toBe('');
  });

  it('does not speak of lit points where there is no picture', () => {
    expect(litLine('starlink_share', { total: 5, lit: 5, noPosition: 0 }, false)).toBe(
      'All 5 have a position now. Without a moving picture they cannot be lit on the globe.',
    );
    expect(litLine('oldest_in_orbit', { total: 1, lit: 0, noPosition: 0 }, false)).toBe(
      'It is not in the public orbit data this page uses.',
    );
  });

  it('says which objects the two totals are of where there is no picture, as beside one', () => {
    expect(litLine('this_year_up_and_down', { total: 3985, lit: 3771, noPosition: 0 }, false)).toBe(
      '3,771 of the 3,985 that went up and are still in orbit have a position now; the rest are not in the public orbit data this page uses. Without a moving picture they cannot be lit on the globe.',
    );
    expect(litLine('largest_debris_cloud', { total: 2310, lit: 2310, noPosition: 0 }, false)).toBe(
      'All 2,310 pieces have a position now. Without a moving picture they cannot be lit on the globe.',
    );
  });

  it('refuses counts that do not add up', () => {
    expect(() => litLine('junk_share', { total: 3, lit: 3, noPosition: 1 })).toThrow(RangeError);
  });
});

describe('the small lines', () => {
  it('names the engine, the rows and the time', () => {
    expect(engineLine('SQLite', '3.54.1', 71478, 31.4)).toBe(
      'SQLite 3.54.1 in this browser, 71,478 catalogue rows, 31 ms.',
    );
    expect(engineLine('SQLite', '3.54.1', 71478, 0.4)).toBe(
      'SQLite 3.54.1 in this browser, 71,478 catalogue rows, under 1 ms.',
    );
  });

  it('names the picked object’s control apart from the answer’s own while an answer is open', () => {
    expect(pickedClearWord(false)).toBe('Clear');
    expect(pickedClearWord(true)).toBe('Clear this object');
    expect(pickedClearWord(true)).not.toBe(ASK_CONTROLS.clear);
  });

  it('says why the first screen’s count is not a query, with the page’s own interval', () => {
    expect(notAQueryLine('Penang', 1000)).toBe(
      'The count over Penang is not a query: it is computed from the orbits every second.',
    );
    expect(notAQueryLine('London', 2000)).toBe(
      'The count over London is not a query: it is computed from the orbits every 2 seconds.',
    );
  });
});
