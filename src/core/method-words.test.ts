import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEVELS } from './device-level.ts';
import {
  aboveParagraph,
  cellWords,
  desktopFramesWords,
  dialParagraph,
  drawnParagraph,
  curtainPaintWords,
  firstPaintCaseWords,
  firstPaintWords,
  junkParagraph,
  libraryWords,
  locationParagraph,
  measuredOnWords,
  measureWords,
  METHOD_SECTIONS,
  orbitParagraph,
  overheadParagraph,
  percentWords,
  phoneFramesWords,
  earlierPublishedPaintWords,
  publishedPaintWords,
  publishedPaintsWords,
  pickParagraph,
  privacyWords,
  questionsParagraph,
  lighterParagraph,
  refreshParagraph,
  RULE_ITEMS,
  ruleParagraphs,
  snapshotNote,
  sourcesParagraph,
  sourceWords,
  starlinkParagraph,
  stationParagraph,
  statusParagraph,
  typefaceWords,
  utcDay,
  type DesktopFrames,
  type FirstPaint,
  type PublishedPaint,
  type MethodFigures,
  type PhoneFrames,
  type RuleFacts,
  type SnapshotCounts,
} from './method-words.ts';
import { LIVE_REFRESH_MIN_INTERVAL_MS, REFRESH_QUERIES } from './refresh.ts';
import type { SnapshotMeta } from './snapshot.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

/** Counts of round numbers that add up, so every figure of a paragraph can be told apart. */
const COUNTS: SnapshotMeta['counts'] = {
  catalogued: 70_000,
  in_earth_orbit: 35_000,
  drawn: 29_000,
  in_earth_orbit_by_class: {
    payload_working: 17_000,
    payload_not_working: 1500,
    payload_status_not_recorded: 1400,
    rocket_body: 2300,
    debris: 12_792,
    unknown: 8,
  },
  drawn_by_class: {
    payload_working: 16_500,
    payload_not_working: 5,
    payload_status_not_recorded: 8,
    rocket_body: 2187,
    debris: 10_300,
    unknown: 0,
  },
  not_drawn_by_class: {
    payload_working: 500,
    payload_not_working: 1495,
    payload_status_not_recorded: 1392,
    rocket_body: 113,
    debris: 2492,
    unknown: 8,
  },
};
const SNAPSHOT: SnapshotCounts = {
  elementsRetrievedUtc: '2026-12-01T01:56:06Z',
  catalogueThroughDay: '2026-11-30',
  lastLaunchDay: '2026-11-29',
  lastYear: 2026,
  drawn: 29_000,
  working: 16_500,
  starlink: 11_000,
  junk: 12_492,
  since: { year: 2024, since: 10_000, working: 16_500 },
  cities: 1251,
  catalogueRows: 71_478,
};
const GRID = {
  cellDegrees: 0.1,
  cells: 6_480_000,
  cellsWithoutName: 78_734,
  surfaceWithoutNameShare: 0.0083,
};
const DATABASE = { engine: 'SQLite', version: '3.50.0', evidence: 'evidence/db.md' };
const DATA_DAY = '1 December 2026';
const CATALOGUE_DAY = '30 November 2026';
const FACTS: RuleFacts = {
  counts: COUNTS,
  snapshot: SNAPSHOT,
  catalogueDay: CATALOGUE_DAY,
  lastLaunchDay: '29 November 2026',
  dataDay: DATA_DAY,
  minElevationDeg: 10,
  ringAltitudeKm: 550,
  tickerMinGapMs: 2000,
  grid: GRID,
  database: DATABASE,
};

describe('the note above the rules', () => {
  it('says whose counts the page states, with both dates, and that the main page counts again', () => {
    const text = snapshotNote(DATA_DAY, CATALOGUE_DAY);
    expect(text).toContain(
      'The counts on this page are those of the data the site ships with: orbit data downloaded 1 December 2026, catalogue of 30 November 2026.',
    );
    expect(text).toContain('The main page counts again every second');
    expect(text).toContain('a figure there can differ from the one here');
  });
});

describe('what is drawn, and what is not', () => {
  it('states the orbit data’s objects with its date, the catalogue’s count and the difference', () => {
    const text = drawnParagraph(COUNTS, CATALOGUE_DAY, DATA_DAY);
    expect(text).toContain(
      'The orbit data of 1 December 2026 holds 29,000 objects, and they are what is drawn, almost all of them working satellites',
    );
    expect(text).toContain('The public catalogue of 30 November 2026 lists 35,000 objects');
    expect(text).toContain('The other 6,000 are counted in the numbers but not drawn');
    expect(text).toContain(
      'The largest group of them are satellites that no longer work or have no status recorded.',
    );
  });

  it('says that an object without a position for a second is left out of that second’s counts', () => {
    expect(drawnParagraph(COUNTS, 'x', 'y')).toContain(
      'An object whose position cannot be computed for some second is left out of the picture and of the counts for that second, so the main page can state a few fewer.',
    );
  });

  it('says most only of a group that is more than half of what is not drawn', () => {
    const mostlyDebris: SnapshotMeta['counts'] = {
      ...COUNTS,
      not_drawn_by_class: { ...COUNTS.not_drawn_by_class, debris: 4000 },
    };
    expect(drawnParagraph(mostlyDebris, 'x', 'y')).toContain('Most of them are debris.');
  });

  it('names the three kinds without "almost" when nothing else is drawn', () => {
    const onlyThree: SnapshotMeta['counts'] = {
      ...COUNTS,
      drawn_by_class: {
        ...COUNTS.drawn_by_class,
        payload_not_working: 0,
        payload_status_not_recorded: 0,
        debris: 10_313,
      },
    };
    expect(drawnParagraph(onlyThree, 'x', 'y')).toContain(
      'and they are what is drawn: working satellites, debris and rocket bodies. ',
    );
  });
});

describe('what above means', () => {
  it('states the rule from the page’s own constant and the ring’s height', () => {
    const text = aboveParagraph(10, 550);
    expect(text).toContain(
      'An object is above a place when it is more than 10° above that place’s horizon. ' +
        'The ring on the picture is where that line falls for an object 550 km up.',
    );
    expect(aboveParagraph(25, 550)).toContain('more than 25° above');
  });

  it('states no count of what is above, says where it is counted, and gives the two heights', () => {
    const text = aboveParagraph(10, 550);
    expect(text).toContain(
      'How many are above is counted on the main page every second, so this page states no such count.',
    );
    expect(text).toContain(
      'An object under 2,000 km is low and crosses the sky in minutes; one 30,000 to 40,000 km up is at the height of the geostationary belt.',
    );
    expect(text).not.toMatch(/above Penang now/);
  });
});

describe('the three states of a satellite', () => {
  it('names the working codes, the one not-working code and the count with no status', () => {
    const text = statusParagraph(COUNTS);
    expect(text).toContain('working when the code is +, P, B, S or X');
    expect(text).toContain('not working when it is “-”');
    expect(text).toContain('1,400 satellites in Earth orbit have no status recorded at all.');
    expect(text).toContain('they are not counted as junk');
  });
});

describe('Starlink by name', () => {
  it('states the prefix, the count and the working satellites it is counted among, with the data’s date', () => {
    const text = starlinkParagraph(SNAPSHOT, DATA_DAY);
    expect(text).toContain(
      'names beginning STARLINK, among the 16,500 working satellites in the orbit data of 1 December 2026: 11,000.',
    );
    expect(text).toContain('no operator field');
  });
});

describe('the year dial', () => {
  it('says where debris lights and gives the sentence’s own count, to the last launch on file', () => {
    const text = dialParagraph(SNAPSHOT, CATALOGUE_DAY, '29 November 2026', DATA_DAY);
    expect(text).toContain(
      'Debris lights at the year of the launch it came from, not of its break-up',
    );
    expect(text).toContain('The line ends on 30 November 2026.');
    expect(text).toContain(
      'In the orbit data of 1 December 2026, 10,000 of the 16,500 working satellites were launched from 1 January 2024 to 29 November 2026, the last launch on file; 2026 is not a full year.',
    );
  });

  it('leaves the count out when the data holds no working satellite', () => {
    expect(
      dialParagraph({ ...SNAPSHOT, since: null }, 'x', 'y', 'z').endsWith('The line ends on x.'),
    ).toBe(true);
  });
});

describe('what counts as junk', () => {
  it('adds the three kinds to the catalogue’s figure, gives the orbit data’s share and says what is not junk', () => {
    const text = junkParagraph(COUNTS, SNAPSHOT, CATALOGUE_DAY, DATA_DAY);
    expect(text).toContain(
      'that is 16,592 of the 35,000 objects in Earth orbit: 12,792 debris, 2,300 rocket bodies and 1,500 satellites recorded as not working.',
    );
    expect(text).toContain(
      'The orbit data of 1 December 2026 holds 12,492 of them, and the globe draws those in green',
    );
    expect(text).toContain(
      'Not counted as junk, and not green: 17,000 working satellites, 1,400 satellites with no status recorded and 8 objects of no identified type.',
    );
  });
});

describe('the fixed rules', () => {
  it('state the Earth-orbit rule by the catalogue’s three fields, and the docked objects', () => {
    const text = orbitParagraph();
    expect(text).toContain(
      'no decay date, an orbit centre of the Earth and an orbit type of “orbit”',
    );
    expect(text).toContain('Docked objects');
  });

  it('give the space station as a pass time and not a promise, from data of a stated day', () => {
    const text = stationParagraph(10, DATA_DAY);
    expect(text).toContain('rises more than 10° above the horizon');
    expect(text).toContain('a pass time, not a promise of seeing it');
    expect(text).toContain('downloaded on 1 December 2026');
    // The page may have fetched newer data: the sentence is true for that reader too.
    expect(text).toContain('or from newer orbit data once the page has fetched some');
  });

  it('never call a station a working satellite', () => {
    for (const text of Object.values(ruleParagraphs(FACTS))) {
      expect(text).not.toMatch(/station[^.]*working satellite/i);
    }
  });

  it('give the list of crossings its own least gap', () => {
    expect(overheadParagraph(10, 2000)).toContain('at most one every 2 seconds');
    expect(overheadParagraph(10, 1000)).toContain('at most one every second');
  });
});

describe('picking an object', () => {
  it('states the grid’s cell and the share of the surface it leaves without a name', () => {
    const text = pickParagraph(GRID);
    expect(text).toContain('on a grid of a tenth of a degree');
    expect(text).toContain('About 0.8 percent of the Earth’s surface has no name in the grid');
    expect(text).toContain(
      'The distance is the straight line from Penang, or from your location once the page has it, this second.',
    );
    expect(text).toContain('“Back to Penang” returns the view');
    expect(text).toContain('The 4 names after “Go to”');
  });

  it('says there is nothing to pick where the pictures are still', () => {
    expect(pickParagraph(GRID)).toContain(
      'Where a device is shown still pictures there is nothing to pick',
    );
  });
});

describe('location and questions', () => {
  it('says the location stays in the browser and how many places the list holds', () => {
    const text = locationParagraph(1251);
    expect(text).toContain('nothing is sent and nothing is stored');
    expect(text).toContain('the closest of the 1,251 places in a bundled list');
  });

  it('names the database with its rows, and both intervals the count over Penang is computed at', () => {
    const text = questionsParagraph(DATABASE, 71_478);
    expect(text).toContain(
      'from the public catalogue: 71,478 rows, SQLite 3.50.0. Where a sentence',
    );
    expect(LEVELS.full.intervalMs).toBe(1000);
    expect(LEVELS.lighter.intervalMs).toBe(2000);
    expect(text).toContain(
      'computing each orbit every second, or every 2 seconds where a device is shown a lighter picture, not from the catalogue.',
    );
    expect(text).not.toContain('There is no');
  });
});

describe('newer orbit data', () => {
  it('states the rule from its own constants: one round in so many hours, no second try, and an end at the first failure', () => {
    expect(LIVE_REFRESH_MIN_INTERVAL_MS).toBe(6 * 3_600_000);
    expect(REFRESH_QUERIES).toHaveLength(3);
    const text = refreshParagraph(DATA_DAY);
    expect(text).toContain('The site ships with the orbit data of 1 December 2026');
    expect(text).toContain('the first picture is always drawn from it');
    expect(text).toContain('at most one round of 3 requests in 6 hours for a visitor.');
    expect(text).toContain(
      'No request is sent a second time, and the first answer that is not a whole success ends the round.',
    );
    expect(text).toContain(
      'A round that fails changes nothing: the page goes on with what an earlier round brought, or with the bundled data when there is none.',
    );
    expect(text).toContain('The page states the date of the data it is showing.');
  });
});

describe('the lighter picture', () => {
  it('states who is shown it, that nothing is left out, and what is lighter, from the levels’ own settings', () => {
    expect(lighterParagraph()).toBe(
      'A touch device, and a device that reports at most 4 processor threads or 4 GB of memory, is shown a lighter picture; the foot of the main page says which picture a device is shown, and why. ' +
        'Every object with a position is still drawn and counted in it, so every number means the same on every device. ' +
        'What is lighter: the picture is drawn at no more than 1.5 pixels for each screen point, not 2; each trail is 5 pieces, not 10; ' +
        'and positions are recomputed every 2 seconds, not every second, each point moving on at its own speed in between. ' +
        'The target is at least 30 pictures a second. ' +
        'The page measures the pictures it draws, and after 2 stretches of 3 seconds in a row under 27 a second it steps down once to a still lighter picture: ' +
        '1 pixel for each screen point; there are no trails, and while the page runs at 56 frames a second or more the picture is drawn on every second of them. ' +
        'A browser that cannot draw the moving picture is shown still pictures of it, with every number still computed.',
    );
  });

  it('follows the settings: its figures are the levels’', () => {
    const text = lighterParagraph();
    expect(text).toContain(`no more than ${String(LEVELS.lighter.pixelRatio)} pixels`);
    expect(text).toContain(`each trail is ${String(LEVELS.lighter.trailSegments)} pieces`);
    expect(LEVELS.lightest.trailSegments).toBe(0);
    expect(LEVELS.lightest.renderEvery).toBe(2);
  });
});

describe('the rules as a whole', () => {
  it('have one paragraph for every title, none of them empty', () => {
    const texts = ruleParagraphs(FACTS);
    expect(Object.keys(texts).sort()).toEqual(RULE_ITEMS.map((item) => item.key).sort());
    for (const item of RULE_ITEMS) {
      expect(texts[item.key].length).toBeGreaterThan(40);
      expect(texts[item.key]).not.toMatch(/undefined|NaN|null/);
    }
  });

  it('are composed from the snapshot’s own manifest and the generated figures without one going missing', () => {
    const meta = readJson('data/snapshot/meta.json') as SnapshotMeta;
    const method = readJson('src/generated/method.json') as MethodFigures;
    const texts = ruleParagraphs({
      ...FACTS,
      counts: meta.counts,
      snapshot: method.snapshot,
      database: method.database,
    });
    expect(texts.drawn).toContain(
      `holds ${meta.counts.drawn.toLocaleString('en-US')} objects, and they are what is drawn`,
    );
    expect(texts.drawn).toContain(
      `lists ${meta.counts.in_earth_orbit.toLocaleString('en-US')} objects in Earth orbit`,
    );
    expect(texts.status).toContain(
      meta.counts.in_earth_orbit_by_class.payload_status_not_recorded.toLocaleString('en-US'),
    );
    expect(texts.starlink).toContain(`: ${method.snapshot.starlink.toLocaleString('en-US')}. `);
    for (const text of Object.values(texts)) expect(text).not.toMatch(/undefined|NaN/);
  });
});

const ON = {
  measuredUtc: '2026-12-03T19:21:06Z',
  system: 'A system',
  browser: 'A browser, headless',
  graphics: 'a graphics processor',
};
const DESK: DesktopFrames = {
  ...ON,
  headless: true,
  objects: 29_397,
  runs: 3,
  casesPerRun: 10,
  picturesPerSecondAtLeast: 50,
  percentOfFramesAtLeast: 95,
  frameLimitMs: 34,
  passes: true,
  misses: 0,
  lowestPicturesPerSecond: 59.8,
  lowestWithinSharePercent: 100,
  longestFrameMs: 19.3,
  evidence: 'evidence/frame-rate/desktop.md',
};
const PHONE: PhoneFrames = {
  ...ON,
  objects: 29_397,
  targetPicturesPerSecond: 30,
  declaredRate: 4,
  rates: [
    {
      rate: 1,
      startedAs: 'lighter',
      endedAs: 'lighter',
      figures: 7,
      lowestPicturesPerSecond: 59.8,
      underTarget: 0,
    },
    {
      rate: 4,
      startedAs: 'lighter',
      endedAs: 'lighter',
      figures: 7,
      lowestPicturesPerSecond: 39.6,
      underTarget: 0,
    },
    {
      rate: 6,
      startedAs: 'lighter',
      endedAs: 'lightest',
      figures: 7,
      lowestPicturesPerSecond: 27.4,
      underTarget: 3,
    },
  ],
  evidence: 'evidence/phone/frame-rate.md',
};
const LIMITS: FirstPaint['limits'] = {
  throttled: { earthMs: 3000, pointsMs: 10_000 },
  unthrottled: { pointsMs: 3000 },
};
const PAINT: FirstPaint = {
  ...ON,
  megabitsPerSecond: 1.6,
  delayMs: 150,
  runsPerCase: 3,
  objects: 29_401,
  limits: LIMITS,
  cases: [
    {
      compression: 'gzip, level 6',
      throttled: true,
      curtainShownRuns: 0,
      sentenceMs: 620,
      worstSentenceMs: 640,
      earthMs: 2955,
      worstEarthMs: 2965,
      pointsMs: 9759,
      worstPointsMs: 9793,
      worstPointsLiveMs: 9793,
      bytesBeforePoints: 1_644_234,
    },
    {
      compression: 'none',
      throttled: true,
      curtainShownRuns: 0,
      sentenceMs: 796,
      worstSentenceMs: 812,
      earthMs: 5377,
      worstEarthMs: 5384,
      pointsMs: 27_588,
      worstPointsMs: 27_602,
      worstPointsLiveMs: 27_602,
      bytesBeforePoints: 5_169_773,
    },
    {
      compression: 'gzip, level 6',
      throttled: false,
      curtainShownRuns: 0,
      sentenceMs: 224,
      worstSentenceMs: 236,
      earthMs: 608,
      worstEarthMs: 618,
      pointsMs: 987,
      worstPointsMs: 1006,
      worstPointsLiveMs: 1006,
      bytesBeforePoints: 1_644_234,
    },
  ],
  evidence: 'evidence/first-paint/report.md',
};
/** The same measurement of a page with the opening curtain, up in every load. */
const UNDER_CURTAIN: FirstPaint = {
  ...PAINT,
  cases: [
    {
      compression: 'gzip, level 6',
      throttled: true,
      curtainShownRuns: 3,
      sentenceMs: 4484,
      worstSentenceMs: 4484,
      earthMs: 4484,
      worstEarthMs: 4485,
      pointsMs: 8719,
      worstPointsMs: 8747,
      worstPointsLiveMs: 8747,
      bytesBeforePoints: 1_439_478,
    },
    {
      compression: 'gzip, level 6',
      throttled: false,
      curtainShownRuns: 3,
      sentenceMs: 1746,
      worstSentenceMs: 1776,
      earthMs: 1747,
      worstEarthMs: 1777,
      pointsMs: 1747,
      worstPointsMs: 1777,
      worstPointsLiveMs: 1150,
      bytesBeforePoints: 1_475_415,
    },
  ],
};
const PUBLISHED: PublishedPaint = {
  measuredUtc: '2026-12-06T11:39:09Z',
  curtainShownRuns: 0,
  miss: true,
  evidence: 'evidence/first-paint/live.md',
};

describe('what a measurement was taken on', () => {
  it('is stated with its day, system, browser and graphics', () => {
    expect(measuredOnWords(ON)).toBe(
      'Measured on 3 December 2026: A system; A browser, headless; graphics: a graphics processor.',
    );
  });

  it('refuses a time that is not one', () => {
    expect(() => utcDay('yesterday')).toThrow(RangeError);
    expect(utcDay('2026-12-01T01:56:06Z')).toBe('1 December 2026');
  });
});

describe('pictures a second at a desk', () => {
  it('states the rule, that it was met in every case, and the lowest figures', () => {
    const words = desktopFramesWords(DESK);
    expect(words.text).toContain('in 3 visits of 10 cases each');
    expect(words.text).toContain(
      'at least 50 pictures a second with at least 95 percent of its animation frames no longer than 34 ms; both figures were written down before measuring.',
    );
    expect(words.text).toContain('Met in all 30 cases.');
    expect(words.text).toContain(
      'The lowest case drew 59.8 pictures a second, the lowest share of frames within the limit was 100 percent, and the longest frame took 19.3 ms.',
    );
    expect(words.miss).toBe(false);
    expect(words.limits).toContain('The browser ran without a window');
    expect(words.evidence).toBe('evidence/frame-rate/desktop.md');
  });

  it('words a case that fell short as a miss', () => {
    const words = desktopFramesWords({ ...DESK, passes: false, misses: 2 });
    expect(words.text).toContain('A miss: 2 of the 30 cases fell short.');
    expect(words.text).not.toContain('Met in all');
    expect(words.miss).toBe(true);
  });
});

describe('pictures a second in an emulated phone', () => {
  it('names the declared case and judges it by the target', () => {
    const words = phoneFramesWords(PHONE);
    expect(words.text).toContain(
      'at least 30 pictures a second in the declared case, the processor slowed 4 times.',
    );
    expect(words.cases.map((each) => each.text)).toEqual([
      'Processor not slowed: the lowest of 7 figures is 59.8 pictures a second, within the target.',
      'Processor slowed 4 times, the declared case: the lowest of 7 figures is 39.6 pictures a second, within the target.',
      'Processor slowed 6 times, a harsher case than the declared one: the lowest of 7 figures is 27.4 pictures a second; 3 are under the target, misses in that harsher case. The page measured itself under its own limit and stepped down from the lighter picture to the lightest one.',
    ]);
    expect(words.cases.map((each) => each.miss)).toEqual([false, false, true]);
    // A miss of a harsher case is printed as a miss, and is not a miss of the declared case.
    expect(words.miss).toBe(false);
  });

  it('says it is not a measurement on a phone', () => {
    expect(phoneFramesWords(PHONE).limits).toContain('This is not a measurement on a phone');
  });

  it('is a miss when a figure of the declared case is under the target', () => {
    const rates = PHONE.rates.map((rate) =>
      rate.rate === 4 ? { ...rate, lowestPicturesPerSecond: 28, underTarget: 1 } : rate,
    );
    const words = phoneFramesWords({ ...PHONE, rates });
    expect(words.miss).toBe(true);
    expect(words.cases[1]?.text).toContain('; 1 is under the target, a miss.');
  });
});

describe('first paint', () => {
  it('judges a throttled case by its slowest load against both limits', () => {
    const [within, missed, plain] = PAINT.cases;
    if (within === undefined || missed === undefined || plain === undefined) throw new Error();
    expect(firstPaintCaseWords(within, LIMITS)).toEqual({
      text: 'Throttled, gzip, level 6: the sentence readable after 640 ms (within), the Earth fully shown after 2,965 ms (within), points moving after 9,793 ms (within), 1,644,234 bytes sent before the points; within the limits.',
      miss: false,
    });
    expect(firstPaintCaseWords(missed, LIMITS)).toEqual({
      text: 'Throttled, no compression: the sentence readable after 812 ms (within), the Earth fully shown after 5,384 ms (a miss), points moving after 27,602 ms (a miss), 5,169,773 bytes sent before the points; a miss.',
      miss: true,
    });
    expect(firstPaintCaseWords(plain, LIMITS)).toEqual({
      text: 'Not throttled, gzip, level 6: points moving after 1,006 ms, within the limit.',
      miss: false,
    });
  });

  it('is a miss one millisecond over a limit, and not at it', () => {
    const [within, , plain] = PAINT.cases;
    if (within === undefined || plain === undefined) throw new Error();
    expect(firstPaintCaseWords({ ...within, worstEarthMs: 3000 }, LIMITS).miss).toBe(false);
    expect(firstPaintCaseWords({ ...within, worstEarthMs: 3001 }, LIMITS).miss).toBe(true);
    expect(firstPaintCaseWords({ ...within, worstPointsMs: 10_001 }, LIMITS).miss).toBe(true);
    expect(firstPaintCaseWords({ ...within, worstSentenceMs: 3000 }, LIMITS).miss).toBe(false);
    expect(firstPaintCaseWords({ ...within, worstSentenceMs: 3001 }, LIMITS).miss).toBe(true);
    expect(firstPaintCaseWords({ ...plain, worstPointsMs: 3001 }, LIMITS)).toEqual({
      text: 'Not throttled, gzip, level 6: points moving after 3,001 ms, a miss.',
      miss: true,
    });
  });

  it('judges the sentence and the Earth as a visitor sees them under the curtain: each a miss', () => {
    const [throttled, open] = UNDER_CURTAIN.cases;
    if (throttled === undefined || open === undefined) throw new Error();
    expect(firstPaintCaseWords(throttled, LIMITS)).toEqual({
      text: 'Throttled, gzip, level 6: the sentence readable after 4,484 ms (a miss), the Earth fully shown after 4,485 ms (a miss), points moving after 8,747 ms (within), 1,439,478 bytes sent before the points; a miss.',
      miss: true,
    });
    // The points are judged from when they can be seen; when the page had them is said beside it.
    expect(firstPaintCaseWords(open, LIMITS)).toEqual({
      text: 'Not throttled, gzip, level 6: points moving after 1,777 ms, within the limit. The page had drawn them after 1,150 ms, under the opening curtain.',
      miss: false,
    });
    expect(firstPaintCaseWords({ ...open, worstPointsMs: 3001 }, LIMITS).miss).toBe(true);
    // Points that were seen as soon as the page had them are not said to have been under it.
    expect(firstPaintCaseWords({ ...open, worstPointsLiveMs: 1777 }, LIMITS).text).not.toContain(
      'curtain',
    );
    expect(firstPaintWords(UNDER_CURTAIN, 'a', 'b', 'c', 'd').miss).toBe(true);
  });

  it('says what the curtain covers and that its limits are not moved, only where it was up', () => {
    expect(curtainPaintWords(PAINT)).toBe('');
    expect(firstPaintWords(PAINT, 'a', 'b', 'c', 'd').text).not.toContain('curtain');
    const words = firstPaintWords(UNDER_CURTAIN, 'a', 'b', 'c', 'd').text;
    expect(words).toContain(
      'A visit that begins at the first screen begins under the opening curtain: a dark ground with the name on it, which covers the sentence, the Earth and the points until the points are ready or 4,000 ms after the visit began, whichever is first. ' +
        'It then takes about 500 ms to lift, and nothing below is counted as seen before it is gone: each time is the moment a visitor can see the thing. ' +
        'The limits were written down before the curtain and are not moved: wherever the points take longer than 3,000 ms, the curtain is still up at that limit, so the sentence and the Earth are a miss, and are stated as one. ' +
        'Times are from the start of the navigation.',
    );
    // A limit the curtain's cap is inside of is not said to be missed by it.
    const wide = { ...LIMITS, throttled: { earthMs: 4000, pointsMs: 10_000 } };
    expect(curtainPaintWords({ ...UNDER_CURTAIN, limits: wide })).not.toContain('a miss');
  });

  it('says when the published site was measured, and that it has not been with the curtain', () => {
    expect(publishedPaintWords(PUBLISHED)).toBe(
      'The published site was last measured on 6 December 2026, before it had the opening curtain, and missed a limit there: evidence/first-paint/live.md. With the curtain it has not been measured.',
    );
    expect(publishedPaintWords({ ...PUBLISHED, miss: false })).toContain(
      'and was within its limits there: ',
    );
    expect(
      publishedPaintWords({
        ...PUBLISHED,
        measuredUtc: '2026-12-09T08:00:00Z',
        curtainShownRuns: 6,
      }),
    ).toBe(
      'The published site was measured on 9 December 2026, with the opening curtain, and missed a limit there: evidence/first-paint/live.md.',
    );
  });

  it('states a measurement of the published site kept from before the last one, with its own result', () => {
    const last = { ...PUBLISHED, measuredUtc: '2026-12-08T00:38:38Z', curtainShownRuns: 6 };
    const first: PublishedPaint = {
      measuredUtc: '2026-12-07T14:31:01Z',
      curtainShownRuns: 5,
      miss: true,
      evidence: 'evidence/first-paint/live-2026-12-07.md',
    };
    expect(earlierPublishedPaintWords(first)).toBe(
      'An earlier measurement of it, on 7 December 2026, with the opening curtain, missed a limit there: evidence/first-paint/live-2026-12-07.md.',
    );
    expect(earlierPublishedPaintWords({ ...first, curtainShownRuns: 0, miss: false })).toBe(
      'An earlier measurement of it, on 7 December 2026, before it had the opening curtain, was within its limits there: evidence/first-paint/live-2026-12-07.md.',
    );
    // The last measurement is stated first, and the earlier one never in its place.
    expect(publishedPaintsWords(last, [first])).toBe(
      'The published site was measured on 8 December 2026, with the opening curtain, and missed a limit there: evidence/first-paint/live.md. ' +
        'An earlier measurement of it, on 7 December 2026, with the opening curtain, missed a limit there: evidence/first-paint/live-2026-12-07.md. ' +
        'Each was taken with the throttle laid over the measuring machine’s own connection to the host, which is not the same from one day to the next, so each is stated with its own result.',
    );
    expect(publishedPaintsWords(last, [])).toBe(publishedPaintWords(last));
  });

  it('states the limits and the connection, and is a miss when one case is', () => {
    const words = firstPaintWords(PAINT, 'paint', 'First paint', 'a desktop window', 'Not all.');
    expect(words.text).toContain('loaded with a cold cache in a desktop window, 3 times');
    expect(words.text).toContain(
      'throttled to 1.6 megabits a second with 150 ms of delay, the sentence and the picture of the Earth within 3,000 ms and points moving within 10,000 ms; not throttled, points moving within 3,000 ms.',
    );
    expect(words.cases).toHaveLength(3);
    expect(words.miss).toBe(true);
    expect(
      firstPaintWords({ ...PAINT, cases: PAINT.cases.slice(0, 1) }, 'a', 'b', 'c', 'd').miss,
    ).toBe(false);
  });
});

describe('what was measured, from the generated figures', () => {
  const method = readJson('src/generated/method.json') as MethodFigures;

  it('has four results, each with what it was measured on and an evidence file that exists', () => {
    const all = measureWords(method);
    expect(all.map((each) => each.key)).toEqual([
      'frames-desk',
      'frames-phone',
      'paint-desk',
      'paint-phone',
    ]);
    for (const each of all) {
      expect(each.on).toMatch(/^Measured on \d{1,2} [A-Z][a-z]+ \d{4}: /);
      expect(each.limits.length).toBeGreaterThan(20);
      expect(readFileSync(resolve(ROOT, each.evidence)).length).toBeGreaterThan(0);
      expect(each.text).not.toMatch(/undefined|NaN/);
      for (const one of each.cases) expect(one.text).not.toMatch(/undefined|NaN/);
    }
  });

  it('points from the local first paint to the measurement of the published site', () => {
    const desk = measureWords(method).find((each) => each.key === 'paint-desk');
    expect(desk?.limits).toContain(publishedPaintWords(method.firstPaint.published));
    expect(desk?.limits).toContain(method.firstPaint.published.evidence);
    expect(
      readFileSync(resolve(ROOT, method.firstPaint.published.evidence)).length,
    ).toBeGreaterThan(0);
    // A measurement kept from before the last one is stated after it, with its own file.
    for (const earlier of method.firstPaint.publishedEarlier) {
      expect(desk?.limits).toContain(earlierPublishedPaintWords(earlier));
      expect(readFileSync(resolve(ROOT, earlier.evidence)).length).toBeGreaterThan(0);
      expect(earlier.measuredUtc < method.firstPaint.published.measuredUtc).toBe(true);
    }
  });
});

describe('sources, terms and credits', () => {
  it('credit each source, with the origin of the data, both dates and no implied endorsement', () => {
    const text = sourcesParagraph(DATA_DAY, CATALOGUE_DAY);
    expect(text).toContain('CelesTrak, from data published via Space-Track.org');
    expect(text).toContain('Orbit data downloaded 1 December 2026; catalogue of 30 November 2026.');
    expect(text).toContain('NASA Earth Observatory');
    expect(text).toContain('NASA does not endorse this site');
    expect(text).toContain('Natural Earth');
    expect(text).toContain('Revisiting Spacetrack Report #3');
  });

  it('give a publisher’s files, the days of their download and its terms in the record’s words', () => {
    const source = {
      publisher: 'A publisher',
      terms: 'Public domain.',
      files: 3,
      firstRetrievedUtc: '2026-12-01T01:38:25Z',
      lastRetrievedUtc: '2026-12-01T01:56:06Z',
    };
    expect(sourceWords(source)).toBe(
      '3 files, downloaded on 1 December 2026, listed in data/raw/PROVENANCE.md. The terms, as that record states them: Public domain.',
    );
    expect(sourceWords({ ...source, files: 1, lastRetrievedUtc: '2026-12-02T00:00:00Z' })).toBe(
      '1 file, downloaded from 1 December 2026 to 2 December 2026, listed in data/raw/PROVENANCE.md. The terms, as that record states them: Public domain.',
    );
    expect(sourceWords({ ...source, firstRetrievedUtc: null, lastRetrievedUtc: null })).toBe(
      '3 files, listed in data/raw/PROVENANCE.md. The terms, as that record states them: Public domain.',
    );
  });

  it('name a library with its version and licence, and the typefaces with theirs', () => {
    expect(libraryWords({ name: 'three', version: '0.187.0', licence: 'MIT' })).toBe(
      'three 0.187.0, MIT licence',
    );
    expect(typefaceWords()).toContain(
      'Newsreader, Sofia Sans and Cascadia Mono, under the SIL Open Font Licence 1.1',
    );
  });

  it('say what the site asks the network for, and that this page asks for nothing else', () => {
    const text = privacyWords();
    expect(text).toContain('No analytics, no cookies and no tracker.');
    expect(text).toContain('at most one round of 3 requests in 6 hours for a visitor');
    expect(text).toContain('This page asks for nothing but its own text, style and typefaces.');
  });
});

describe('the parts of the page', () => {
  it('are five, each with its own address', () => {
    expect(METHOD_SECTIONS.map((each) => each.key)).toEqual([
      'right',
      'rules',
      'measured',
      'evidence',
      'credits',
    ]);
  });
});

describe('small words', () => {
  it('write a share and a cell', () => {
    expect(percentWords(78_734, 6_480_000)).toBe('1.2');
    expect(percentWords(0.0083, 1)).toBe('0.8');
    expect(percentWords(1, 0)).toBe('0.0');
    expect(cellWords(0.1)).toBe('a tenth of a degree');
    expect(cellWords(0.25)).toBe('a quarter of a degree');
    expect(cellWords(0.5)).toBe('0.5 degrees');
  });
});
