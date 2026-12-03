import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  aboveParagraph,
  cellWords,
  deviceLine,
  levelReasonWords,
  type DeviceShown,
  dialParagraph,
  drawnParagraph,
  everyWords,
  FOOT_ITEMS,
  footParagraphs,
  junkParagraph,
  locationParagraph,
  orbitParagraph,
  overheadParagraph,
  percentWords,
  pickParagraph,
  questionsParagraph,
  sourcesParagraph,
  starlinkParagraph,
  stationParagraph,
  statusParagraph,
  type DrawnNow,
  type FootFacts,
} from './foot-words.ts';
import type { SnapshotMeta } from './snapshot.ts';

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
const NOW: DrawnNow = { drawn: 28_997, working: 16_500, starlink: 11_000, junk: 12_490 };
const GRID = {
  cellDegrees: 0.1,
  cells: 6_480_000,
  cellsWithoutName: 78_734,
  surfaceWithoutNameShare: 0.0083,
};

const FULL: DeviceShown = {
  level: 'full',
  reason: { kind: 'none' },
  pixelRatio: 2,
  screenPixelRatio: 2,
  measuredRate: null,
  still: null,
};
const FACTS: FootFacts = {
  counts: COUNTS,
  cities: 1251,
  catalogueDay: '30 November 2026',
  lastLaunchDay: '29 November 2026',
  dataDay: '1 December 2026',
  now: NOW,
  inFile: 29_000,
  since: { year: 2024, since: 10_000, working: 16_500 },
  lastYear: 2026,
  minElevationDeg: 10,
  ringAltitudeKm: 550,
  intervalMs: 1000,
  tickerMinGapMs: 2000,
  where: 'home',
  above: { count: 1500, low: 400, belt: 600, other: 500 },
  grid: GRID,
  hasPicture: true,
  device: FULL,
  database: null,
  libraries: ['three.js', 'satellite.js'],
};

describe('what is drawn, and what is not', () => {
  it('states the objects placed this second, the catalogue’s count and the difference between it and what the file can draw', () => {
    const text = drawnParagraph(COUNTS, NOW, 29_000, '30 November 2026');
    expect(text).toContain('28,997 objects are drawn, almost all of them working satellites');
    expect(text).toContain('The public catalogue of 30 November 2026 lists 35,000 objects');
    expect(text).toContain('The other 6,000 are counted in the numbers but not drawn');
    expect(text).toContain(
      'The largest group of them are satellites that no longer work or have no status recorded.',
    );
    expect(text).toContain(
      '3 of the 29,000 objects in the orbit file have no computable position this second and are left out.',
    );
  });

  it('says nothing of objects left out when every object has a position, and one in the singular', () => {
    expect(drawnParagraph(COUNTS, { ...NOW, drawn: 29_000 }, 29_000, 'x')).not.toContain(
      'left out',
    );
    expect(drawnParagraph(COUNTS, { ...NOW, drawn: 28_999 }, 29_000, 'x')).toContain(
      '1 of the 29,000 objects in the orbit file has no computable position this second and is left out.',
    );
  });

  it('says most only of a group that is more than half of what is not drawn', () => {
    const mostlyDebris: SnapshotMeta['counts'] = {
      ...COUNTS,
      not_drawn_by_class: { ...COUNTS.not_drawn_by_class, debris: 4000 },
    };
    expect(drawnParagraph(mostlyDebris, NOW, 29_000, 'x')).toContain('Most of them are debris.');
  });
});

describe('what above means', () => {
  it('states the rule from the page’s own constant and the ring’s height', () => {
    expect(aboveParagraph(10, 550, 'home', null)).toBe(
      'An object is above a place when it is more than 10° above that place’s horizon. ' +
        'The ring on the picture is where that line falls for an object 550 km up.',
    );
    expect(aboveParagraph(25, 550, 'home', null)).toContain('more than 25° above');
  });

  it('sorts what is above now by height, with the belt’s own edges, for Penang or for the visitor', () => {
    const now = { count: 1500, low: 400, belt: 600, other: 500 };
    expect(aboveParagraph(10, 550, 'home', now)).toContain(
      'Of the 1,500 above Penang now, 400 are low and crossing in minutes, 600 are 30,000 to 40,000 km up, ' +
        'the height of the geostationary belt, and 500 are between or higher.',
    );
    expect(aboveParagraph(10, 550, 'visitor', now)).toContain('above your location now');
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
  it('states the prefix, the count and the working satellites it is counted among', () => {
    const text = starlinkParagraph(NOW);
    expect(text).toContain(
      'names beginning STARLINK, among the 16,500 working satellites drawn: 11,000.',
    );
    expect(text).toContain('no operator field');
  });
});

describe('the year dial', () => {
  it('says where debris lights and gives the sentence’s own count, to the last launch on file', () => {
    const text = dialParagraph(NOW, FACTS.since, 2026, '30 November 2026', '29 November 2026');
    expect(text).toContain(
      'Debris lights at the year of the launch it came from, not of its break-up',
    );
    expect(text).toContain('The line ends on 30 November 2026.');
    expect(text).toContain(
      '10,000 of the 16,500 working satellites drawn were launched from 1 January 2024 to 29 November 2026, the last launch on file; 2026 is not a full year.',
    );
  });

  it('leaves the count out when no working satellite is drawn', () => {
    expect(dialParagraph(NOW, null, 2026, 'x', 'y').endsWith('The line ends on x.')).toBe(true);
  });
});

describe('what counts as junk', () => {
  it('adds the three kinds to the catalogue’s figure and says what is not junk', () => {
    const text = junkParagraph(COUNTS, NOW, '30 November 2026');
    expect(text).toContain(
      'that is 16,592 of the 35,000 objects in Earth orbit: 12,792 debris, 2,300 rocket bodies and 1,500 satellites recorded as not working.',
    );
    expect(text).toContain('The globe draws 12,490 of them, in green');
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
    const text = stationParagraph(10, '1 December 2026');
    expect(text).toContain('rises more than 10° above the horizon');
    expect(text).toContain('a pass time, not a promise of seeing it');
    expect(text).toContain('downloaded on 1 December 2026');
  });

  it('give the list of crossings its own least gap', () => {
    expect(overheadParagraph(10, 2000)).toContain('at most one every 2 seconds');
    expect(overheadParagraph(10, 1000)).toContain('at most one every second');
  });
});

describe('picking an object', () => {
  it('states the grid’s cell and the share of the surface it leaves without a name', () => {
    const text = pickParagraph('home', GRID, true);
    expect(text).toContain('on a grid of a tenth of a degree');
    expect(text).toContain('About 0.8 percent of the Earth’s surface has no name in the grid');
    expect(text).toContain('The distance is the straight line from Penang this second.');
    expect(text).toContain('“Back to Penang” returns the view');
    expect(text).toContain('The 4 names after “Go to”');
  });

  it('speaks of the visitor’s own place away from Penang', () => {
    const text = pickParagraph('visitor', GRID, true);
    expect(text).toContain('from your location this second');
    expect(text).toContain('“Back to your location” returns the view');
  });

  it('says there is nothing to pick where no picture can be drawn', () => {
    expect(pickParagraph('home', GRID, false)).toBe(
      'Without a picture there is nothing to pick: the objects are counted, not drawn one by one.',
    );
  });
});

describe('location, questions and sources', () => {
  it('says the location stays in the browser and how many places the list holds', () => {
    const text = locationParagraph(1251);
    expect(text).toContain('nothing is sent and nothing is stored');
    expect(text).toContain('the closest of the 1,251 places in a bundled list');
  });

  it('names the database only once it exists', () => {
    expect(questionsParagraph(null, 1000)).toContain(
      'from the public catalogue. Where a sentence of the story counts drawn objects',
    );
    expect(
      questionsParagraph({ engine: 'SQLite', version: '3.50.0', catalogueRows: 71_478 }, 1000),
    ).toContain('from the public catalogue: 71,478 rows, SQLite 3.50.0. Where a sentence');
    expect(questionsParagraph(null, 1000)).not.toContain('There is no');
    expect(questionsParagraph(null, 1000)).toContain('computing each orbit every second');
  });

  it('credits each source, with the origin of the data, both dates and no implied endorsement', () => {
    const text = sourcesParagraph('1 December 2026', '30 November 2026', [
      'three.js',
      'satellite.js',
    ]);
    expect(text).toContain('CelesTrak, from data published via Space-Track.org');
    expect(text).toContain('Orbit data downloaded 1 December 2026; catalogue of 30 November 2026.');
    expect(text).toContain('NASA Earth Observatory');
    expect(text).toContain('NASA does not endorse this page');
    expect(text).toContain('Natural Earth');
    expect(text).toContain('Revisiting Spacetrack Report #3');
    expect(text).toContain('Libraries: three.js, satellite.js.');
    expect(text).toContain('Newsreader, Sofia Sans and Cascadia Mono');
    expect(text).toContain('no analytics, no cookies');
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

  it('states what the lighter picture changes, with the interval the level computes at', () => {
    const text = deviceLine(
      {
        level: 'lighter',
        reason: { kind: 'touch' },
        pixelRatio: 1.5,
        screenPixelRatio: 3,
        measuredRate: 58.6,
        still: null,
      },
      28_997,
      2000,
    );
    expect(text).toBe(
      'This device is showing the lighter picture, because this is a touch device. ' +
        'All 28,997 objects with a position are still drawn and counted, so every number means the same as on a desktop. ' +
        'What is lighter: the picture is drawn at 1.5 pixels for each screen point, where this screen has 3; each trail is 5 pieces, not 10; ' +
        'positions are recomputed every 2 seconds, not every second, and each point moves on its own speed in between. ' +
        'The target is at least 30 pictures a second. The page measures itself, and steps down to a still lighter picture if it draws fewer than 27; over the last 3 seconds it drew 59 a second.',
    );
  });

  it('states that the lightest picture has no trails and leaves frames out, and why it was reached', () => {
    const text = deviceLine(
      {
        level: 'lightest',
        reason: { kind: 'measured', rate: 21.4 },
        pixelRatio: 1,
        screenPixelRatio: 3,
        measuredRate: null,
        still: null,
      },
      28_997,
      2000,
    );
    expect(text).toContain(
      'because the lighter picture was measured at about 21 pictures a second here, under 27.',
    );
    expect(text).toContain('drawn at 1 pixel for each screen point, where this screen has 3;');
    expect(text).toContain('there are no trails;');
    expect(text).toContain(
      'while the page runs at 56 frames a second or more, the picture is drawn on every second of them;',
    );
    expect(text).toContain('All 28,997 objects with a position are still drawn and counted');
    expect(text.endsWith('The page measures itself.')).toBe(true);
  });

  it('says when the still pictures were made and that nothing in them can be lit', () => {
    const text = deviceLine(
      {
        level: 'still',
        reason: { kind: 'asked' },
        pixelRatio: 1,
        screenPixelRatio: 1,
        measuredRate: null,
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

describe('the foot as a whole', () => {
  it('has one paragraph for every title, none of them empty', () => {
    const texts = footParagraphs(FACTS);
    expect(Object.keys(texts).sort()).toEqual(FOOT_ITEMS.map((item) => item.key).sort());
    for (const item of FOOT_ITEMS) {
      expect(texts[item.key].length).toBeGreaterThan(40);
      expect(texts[item.key]).not.toMatch(/undefined|NaN|null/);
    }
  });

  it('is composed from the snapshot’s own manifest without a figure going missing', () => {
    const meta = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../../data/snapshot/meta.json'), 'utf8'),
    ) as SnapshotMeta;
    const texts = footParagraphs({ ...FACTS, counts: meta.counts });
    expect(texts.drawn).toContain(
      `lists ${meta.counts.in_earth_orbit.toLocaleString('en-US')} objects in Earth orbit`,
    );
    expect(texts.status).toContain(
      meta.counts.in_earth_orbit_by_class.payload_status_not_recorded.toLocaleString('en-US'),
    );
    for (const text of Object.values(texts)) expect(text).not.toMatch(/undefined|NaN/);
  });
});

describe('small words', () => {
  it('write an interval, a share and a cell', () => {
    expect(everyWords(1000)).toBe('every second');
    expect(everyWords(5000)).toBe('every 5 seconds');
    expect(percentWords(78_734, 6_480_000)).toBe('1.2');
    expect(percentWords(0.0083, 1)).toBe('0.8');
    expect(percentWords(1, 0)).toBe('0.0');
    expect(cellWords(0.1)).toBe('a tenth of a degree');
    expect(cellWords(0.25)).toBe('a quarter of a degree');
    expect(cellWords(0.5)).toBe('0.5 degrees');
  });
});
