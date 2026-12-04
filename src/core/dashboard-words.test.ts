import { describe, expect, it } from 'vitest';
import {
  bothCountsLine,
  cityDistanceWords,
  countOverhead,
  crossingWords,
  headingWhere,
  keysHint,
  nearestIndex,
  nearestParts,
  overheadLabel,
  pathLine,
  pathStays,
  pickedIdentity,
  pickedParts,
  pickedSentence,
  SHORTCUTS,
  shortcutTitle,
  skyDomePoint,
  STATION_CAVEAT,
  stationWords,
  type PickedFacts,
} from './dashboard-words.ts';
import { STORY_GROUP } from './story-words.ts';
import { OBJECT_CLASSES } from './types.ts';

const code = (name: (typeof OBJECT_CLASSES)[number]): number => OBJECT_CLASSES.indexOf(name);

describe('the place the heading names', () => {
  it('is Penang, or the visitor’s location in full', () => {
    expect(headingWhere('home')).toBe('Penang');
    expect(headingWhere('visitor')).toBe('your location');
  });
});

describe('the line a visitor’s own location adds', () => {
  it('states the visitor’s count, the nearest city and the page’s own place', () => {
    expect(bothCountsLine(1432, { name: 'London', distanceKm: 1.2 }, 1592)).toBe(
      '1,432 above you, 1 km from London; 1,592 above Penang.',
    );
  });

  it('never says a visitor is 0 km from a city', () => {
    expect(cityDistanceWords(0.4)).toBe('less than 1');
    expect(cityDistanceWords(1)).toBe('1');
    expect(cityDistanceWords(1234.6)).toBe('1,235');
    expect(bothCountsLine(5, { name: 'Bath', distanceKm: 0.2 }, 6)).toBe(
      '5 above you, less than 1 km from Bath; 6 above Penang.',
    );
  });

  it('leaves the city out when the list did not arrive', () => {
    expect(bothCountsLine(10, null, 20)).toBe('10 above you; 20 above Penang.');
  });
});

describe('the nearest object', () => {
  it('is the placed object with the least distance', () => {
    const range = new Float32Array([500, 300, 100, NaN, 400]);
    expect(nearestIndex(range, new Uint8Array([1, 1, 0, 0, 1]))).toBe(1);
    expect(nearestIndex(range, new Uint8Array(5))).toBe(-1);
  });

  it('is said in one sentence, to the whole kilometre', () => {
    expect(nearestParts('STARLINK-2103', 468.6).join('')).toBe(
      'The nearest is STARLINK-2103, 469 km away.',
    );
    expect(nearestParts('HST', 12345.2).join('')).toBe('The nearest is HST, 12,345 km away.');
  });
});

describe('the space station’s sentence', () => {
  const now = 1_000_000;
  it('counts down to the rise before a pass', () => {
    const words = stationWords(
      { state: 'pass', riseMs: now + 39 * 60_000 + 39_000, setMs: now + 50 * 60_000 },
      now,
      10,
    );
    expect(words).toEqual({
      line: 'The space station rises above 10° in 39:39.',
      caveat: STATION_CAVEAT,
      stale: false,
    });
  });

  it('counts down to the set while the station is above', () => {
    expect(
      stationWords({ state: 'pass', riseMs: now - 60_000, setMs: now + 125_000 }, now, 10).line,
    ).toBe('The space station is above 10° now, for another 02:05.');
    expect(stationWords({ state: 'pass', riseMs: null, setMs: now + 5_000 }, now, 10).line).toBe(
      'The space station is above 10° now, for another 00:05.',
    );
    expect(stationWords({ state: 'pass', riseMs: null, setMs: null }, now, 10).line).toBe(
      'The space station is above 10° now.',
    );
  });

  it('asks for a new search once the pass is over, and promises nothing meanwhile', () => {
    const words = stationWords({ state: 'pass', riseMs: now - 500_000, setMs: now }, now, 10);
    expect(words).toEqual({
      line: 'Finding the next space station pass.',
      caveat: '',
      stale: true,
    });
  });

  it('says so when there is no pass, no station, or no answer yet', () => {
    expect(
      stationWords(
        { state: 'none', searchedFromMs: now, searchedUntilMs: now + 72 * 3_600_000 },
        now,
        10,
      ),
    ).toEqual({
      line: 'No space station pass above 10° in the next 72 hours.',
      caveat: '',
      stale: false,
    });
    expect(stationWords({ state: 'unavailable' }, now, 10).line).toBe(
      'The space station is not in this data file.',
    );
    expect(stationWords({ state: 'searching' }, now, 10)).toEqual({
      line: 'Finding the next space station pass.',
      caveat: '',
      stale: false,
    });
  });
});

describe('what is overhead', () => {
  const classes = new Uint8Array([
    code('payload_working'),
    code('payload_working'),
    code('payload_working'),
    code('rocket_body'),
    code('debris'),
    code('debris'),
    code('payload_status_not_recorded'),
    code('payload_not_working'),
  ]);
  const groups = new Uint8Array([
    STORY_GROUP.starlink,
    STORY_GROUP.otherWorking,
    STORY_GROUP.starlink,
    STORY_GROUP.rest,
    STORY_GROUP.rest,
    STORY_GROUP.rest,
    STORY_GROUP.rest,
    STORY_GROUP.rest,
  ]);

  it('counts only the objects above the observer, by what they are', () => {
    const overhead = countOverhead(new Uint8Array([1, 1, 0, 1, 1, 1, 1, 0]), classes, groups);
    expect(overhead.above).toBe(6);
    expect(overhead.kinds.map((entry) => [entry.kind, entry.count])).toEqual([
      ['payload_working', 2],
      ['rocket_body', 1],
      ['debris', 2],
      ['payload_status_not_recorded', 1],
    ]);
    expect(overhead.starlink).toBe(1);
  });

  it('makes a strip whose pieces add up to the count, Starlink first', () => {
    const overhead = countOverhead(new Uint8Array(8).fill(1), classes, groups);
    expect(overhead.strip).toEqual([
      { key: 'starlink', count: 2 },
      { key: 'payload_working', count: 1 },
      { key: 'rocket_body', count: 1 },
      { key: 'debris', count: 2 },
      { key: 'payload_not_working', count: 1 },
      { key: 'payload_status_not_recorded', count: 1 },
    ]);
    expect(overhead.strip.reduce((sum, piece) => sum + piece.count, 0)).toBe(overhead.above);
  });

  it('names whatever is overhead exactly and leaves out a kind with none', () => {
    const overhead = countOverhead(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 1]), classes, groups);
    expect(overhead.kinds).toEqual([
      { kind: 'payload_not_working', words: 'satellites recorded as not working', count: 1 },
    ]);
    expect(overhead.strip).toEqual([{ key: 'payload_not_working', count: 1 }]);
  });

  it('has no Starlink piece when no working satellite overhead is Starlink', () => {
    const overhead = countOverhead(new Uint8Array([0, 1, 0, 0, 0, 0, 0, 0]), classes, groups);
    expect(overhead.strip).toEqual([{ key: 'payload_working', count: 1 }]);
  });

  it('says how many of the working satellites are Starlink, and only of them', () => {
    const overhead = countOverhead(new Uint8Array(8).fill(1), classes, groups);
    const [working, rockets] = overhead.kinds;
    if (working === undefined || rockets === undefined) throw new Error('two kinds expected');
    expect(overheadLabel(working, overhead.starlink)).toEqual({
      words: 'working satellites',
      count: '3',
      of: '2 of them Starlink',
    });
    expect(overheadLabel(rockets, overhead.starlink).of).toBe('');
  });

  it('refuses arrays of different lengths and a class it does not know', () => {
    expect(() => countOverhead(new Uint8Array(2), classes, groups)).toThrow(RangeError);
    expect(() =>
      countOverhead(new Uint8Array([1]), new Uint8Array([99]), new Uint8Array([2])),
    ).toThrow(RangeError);
  });
});

describe('the ticker’s words and the sky dome', () => {
  it('says which way an object rose or set', () => {
    expect(crossingWords('rise', 315)).toBe('rose NW');
    expect(crossingWords('set', 200)).toBe('set SSW');
  });

  it('puts north at the top and east on the left, looking up', () => {
    const north = skyDomePoint(0, 0, 100);
    const east = skyDomePoint(90, 0, 100);
    const south = skyDomePoint(180, 0, 100);
    expect(north.x).toBeCloseTo(0);
    expect(north.y).toBeCloseTo(-100);
    expect(east.x).toBeCloseTo(-100);
    expect(east.y).toBeCloseTo(0);
    expect(south.y).toBeCloseTo(100);
  });

  it('puts the zenith at the centre and the horizon rule at its own ring', () => {
    const up = skyDomePoint(123, 90, 100);
    expect(Math.hypot(up.x, up.y)).toBeCloseTo(0);
    const rule = skyDomePoint(270, 10, 90);
    expect(Math.hypot(rule.x, rule.y)).toBeCloseTo(80);
    expect(rule.x).toBeCloseTo(80);
  });
});

describe('the four shortcuts', () => {
  it('are four distinct catalogue numbers, the stations without a kind', () => {
    expect(SHORTCUTS.map((shortcut) => shortcut.noradId)).toEqual([25544, 48274, 20580, 52904]);
    expect(SHORTCUTS.map((shortcut) => shortcut.plainName)).toEqual([
      'The space station',
      'China’s space station',
      'Hubble',
      null,
    ]);
    expect(SHORTCUTS.map((shortcut) => shortcut.saysKind)).toEqual([false, false, true, true]);
  });

  it('say the catalogue’s name of their object, or that it has no position to go to', () => {
    expect(shortcutTitle('HST', true)).toBe('HST in the catalogue');
    expect(shortcutTitle('HST', false)).toBe('HST has no position in the orbit data in use');
  });
});

describe('how a picked object is named', () => {
  const [station, chinese, hubble, measat] = SHORTCUTS;

  it('names a space station plainly and without a kind, however it was reached', () => {
    for (const reachedBy of [null, station ?? null, hubble ?? null]) {
      expect(pickedIdentity(25544, 'ISS (ZARYA)', 'payload_working', reachedBy)).toEqual({
        name: 'The space station',
        kind: null,
      });
      expect(pickedIdentity(48274, 'CSS (TIANHE)', 'payload_working', reachedBy)).toEqual({
        name: 'China’s space station',
        kind: null,
      });
    }
    expect(chinese?.noradId).toBe(48274);
  });

  it('never has a station read "a working satellite" when picked by a click', () => {
    const { name, kind } = pickedIdentity(25544, 'ISS (ZARYA)', 'payload_working', null);
    const sentence = pickedSentence({
      name,
      kind,
      launchYear: 1998,
      rangeKm: 420,
      above: true,
      where: 'home',
      place: null,
      groundLatitudeDeg: 5.4,
      groundLongitudeDeg: 100.3,
      stays: false,
    });
    expect(sentence.startsWith('The space station, launched in 1998, is 420 km from Penang.')).toBe(
      true,
    );
    expect(sentence).not.toContain('satellite');
  });

  it('gives any other object its kind, and its plain name only through its shortcut', () => {
    expect(pickedIdentity(20580, 'HST', 'payload_working', null)).toEqual({
      name: 'HST',
      kind: 'payload_working',
    });
    expect(pickedIdentity(20580, 'HST', 'payload_working', hubble ?? null)).toEqual({
      name: 'Hubble',
      kind: 'payload_working',
    });
    expect(pickedIdentity(52904, 'MEASAT-3D', 'payload_working', measat ?? null)).toEqual({
      name: 'MEASAT-3D',
      kind: 'payload_working',
    });
    expect(pickedIdentity(7, 'DELTA 1 DEB', 'debris', null)).toEqual({
      name: 'DELTA 1 DEB',
      kind: 'debris',
    });
  });
});

describe('a picked object in words', () => {
  const facts: PickedFacts = {
    name: 'DELTA 1 DEB',
    kind: 'debris',
    launchYear: 1973,
    rangeKm: 1718.6,
    above: true,
    where: 'home',
    place: { name: 'Indonesia', kind: 'country' },
    groundLatitudeDeg: -2,
    groundLongitudeDeg: 110,
    stays: false,
  };

  it('says what it is, how far, and the two facts as two statements', () => {
    expect(pickedSentence(facts)).toBe(
      "DELTA 1 DEB, a piece of debris from a launch in 1973, is 1,719 km from Penang. It is in Penang's sky now, and over Indonesia.",
    );
  });

  it('keeps the name and the distance as their own parts', () => {
    const parts = pickedParts(facts);
    expect(parts[0]).toBe('DELTA 1 DEB');
    expect(parts[2]).toBe('1,719 km');
  });

  it('says each of the three payload states exactly', () => {
    const said = (kind: PickedFacts['kind']): string =>
      pickedParts({ ...facts, name: 'X', kind, launchYear: 2001 })[1];
    expect(said('payload_working')).toBe(', a working satellite launched in 2001, is ');
    expect(said('payload_not_working')).toBe(
      ', a satellite that no longer works, launched in 2001, is ',
    );
    expect(said('payload_status_not_recorded')).toBe(
      ', a satellite with no status recorded, launched in 2001, is ',
    );
    expect(said('rocket_body')).toBe(', a rocket body launched in 2001, is ');
    expect(said('unknown')).toBe(', an object of no identified type launched in 2001, is ');
  });

  it('leaves the year out when the snapshot gives none', () => {
    expect(pickedParts({ ...facts, launchYear: 0 })[1]).toBe(', a piece of debris, is ');
    expect(pickedParts({ ...facts, kind: null, launchYear: 0 })[1]).toBe(' is ');
  });

  it('says a shortcut by its plain name and never calls a station a satellite', () => {
    const station = pickedSentence({
      ...facts,
      name: 'The space station',
      kind: null,
      launchYear: 1998,
      rangeKm: 12103,
      above: false,
      place: { name: 'South Pacific Ocean', kind: 'marine' },
    });
    expect(station).toBe(
      "The space station, launched in 1998, is 12,103 km from Penang. It is not in Penang's sky now, and is over the South Pacific Ocean.",
    );
    expect(station).not.toContain('satellite');
  });

  it('speaks to a visitor about their own sky', () => {
    expect(pickedSentence({ ...facts, where: 'visitor' })).toBe(
      'DELTA 1 DEB, a piece of debris from a launch in 1973, is 1,719 km from you. It is in your sky now, and over Indonesia.',
    );
  });

  it('gives latitude and longitude where the grid names no place', () => {
    expect(
      pickedParts({
        ...facts,
        place: null,
        groundLatitudeDeg: -10.12,
        groundLongitudeDeg: 142.44,
      })[3],
    ).toBe(" from Penang. It is in Penang's sky now, and over 10.1° S, 142.4° E.");
  });

  it('ends in one full stop when the place name ends in its own', () => {
    expect(pickedParts({ ...facts, place: { name: 'Hong Kong S.A.R.', kind: 'country' } })[3]).toBe(
      " from Penang. It is in Penang's sky now, and over Hong Kong S.A.R.",
    );
  });

  it('says that an object in step with the Earth stays where it is', () => {
    expect(
      pickedParts({ ...facts, stays: true, place: { name: 'INDIAN OCEAN', kind: 'marine' } })[3],
    ).toBe(" from Penang. It is in Penang's sky now, and over the Indian Ocean, where it stays.");
  });
});

describe('the line of a picked object', () => {
  it('says how long one revolution is', () => {
    expect(pathLine(92.6, false)).toBe(
      'The line is where it flies in the next 93 minutes, once round the Earth.',
    );
    expect(pathLine(1436.1, true)).toBe(
      'It goes once round in 23 hours 56 minutes, in step with the turning Earth, so its path is a point.',
    );
  });

  const circle = (radiusKm: number, spreadDeg: number, endDeg: number): Float32Array => {
    const steps = 36;
    const out = new Float32Array((steps + 1) * 3);
    for (let k = 0; k <= steps; k++) {
      // A small loop about the start, and an end a given angle from it.
      const turn = (k / steps) * 2 * Math.PI;
      const east =
        ((spreadDeg / 2) * (1 - Math.cos(turn)) + (endDeg * k) / steps) * (Math.PI / 180);
      const north = (spreadDeg / 2) * Math.sin(turn) * (Math.PI / 180);
      out[k * 3] = radiusKm * Math.cos(north) * Math.cos(east);
      out[k * 3 + 1] = radiusKm * Math.cos(north) * Math.sin(east);
      out[k * 3 + 2] = radiusKm * Math.sin(north);
    }
    return out;
  };

  it('stays when the whole revolution keeps within a degree and ends where it began', () => {
    expect(pathStays(circle(42164, 0.4, 0))).toBe(true);
  });

  it('does not stay when the path wanders, drifts, or cannot be computed', () => {
    expect(pathStays(circle(42164, 3, 0))).toBe(false);
    expect(pathStays(circle(42164, 0.1, 0.5))).toBe(false);
    const broken = circle(42164, 0.1, 0);
    broken[30] = NaN;
    expect(pathStays(broken)).toBe(false);
    expect(pathStays(new Float32Array(3))).toBe(false);
  });
});

describe('the keyboard’s one line', () => {
  it('names whose sky the arrows step through', () => {
    expect(keysHint('home')).toBe('Left and right arrows step through the objects above Penang.');
    expect(keysHint('visitor')).toBe('Left and right arrows step through the objects above you.');
  });
});
