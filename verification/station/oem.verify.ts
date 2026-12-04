import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { elementSetEpochMs, readStationOnlyFile } from './element-set.ts';
import { FIXTURE_TRAJECTORY, fixtureElementSetText, fixtureTrajectoryText } from './fixture.ts';
import { readHeaderComments } from './header-comments.ts';
import { KNOWN_STATION_KEYS, parseOem, stationFileProblems, stationFileTimes } from './oem.ts';
import { inRepository, sha256 } from './record.ts';
import { formatUtc, parseUtc } from './utc.ts';

const text = fixtureTrajectoryText();
const file = parseOem(text);

describe('reading UTC times', () => {
  it('reads a time to the microsecond', () => {
    expect(parseUtc('1970-01-01T00:00:01.000250')).toBeCloseTo(1000.25, 9);
    expect(parseUtc('2026-11-30T12:00:00.000')).toBe(Date.UTC(2026, 10, 30, 12));
    expect(formatUtc(parseUtc('2026-11-30T12:00:00.000'))).toBe('2026-11-30T12:00:00.000Z');
  });

  it('refuses a date that does not exist and text that is not a time', () => {
    expect(() => parseUtc('2026-02-30T00:00:00')).toThrow();
    expect(() => parseUtc('2026-12-02 00:00:00')).toThrow();
    expect(() => parseUtc('336:12:00:00')).toThrow();
  });
});

describe('reading the trajectory file', () => {
  it('reads the header, the metadata, the comments and every state vector of the saved copy', () => {
    expect(file.header['CREATION_DATE']).toBe('2026-11-30T17:26:38.580');
    expect(file.metadata['REF_FRAME']).toBe('EME2000');
    expect(file.comments).toHaveLength(10);
    expect(file.states).toHaveLength(83);
    const first = file.states[0];
    expect(first?.timeText).toBe('2026-11-30T12:00:00.000');
    expect(first?.positionKm).toEqual({
      x: -3131.75379799655,
      y: -4364.89919112893,
      z: 4146.75235612356,
    });
    expect(first?.velocityKmS.x).toBe(6.58741294932412);
    const last = file.states[82];
    expect(last?.timeText).toBe('2026-11-30T17:28:00.000');
    // Four minutes apart throughout.
    for (let i = 1; i < file.states.length; i += 1) {
      expect((file.states[i]?.timeMs ?? 0) - (file.states[i - 1]?.timeMs ?? 0)).toBe(240_000);
    }
  });

  it('finds the saved copy to be the station trajectory it was written for', () => {
    expect(stationFileProblems(file)).toEqual([]);
    const times = stationFileTimes(file);
    expect(formatUtc(times.creationMs)).toBe('2026-11-30T17:26:38.580Z');
    expect(formatUtc(times.usableStopMs)).toBe('2026-12-15T12:00:00.000Z');
  });

  it('stops at a line cut short, naming the line', () => {
    const whole = readFileSync(inRepository(FIXTURE_TRAJECTORY), 'utf8');
    expect(() => parseOem(whole)).toThrow(/line 110: expected a time and six numbers/);
  });

  it('stops at a value that is not a number, a time out of order, and a second segment', () => {
    expect(() => parseOem(text.replace('-4364.899191128930', 'abc'))).toThrow(/not a number/);
    const lines = text.split('\r\n');
    const swapped = [...lines];
    [swapped[27], swapped[28]] = [swapped[28] ?? '', swapped[27] ?? ''];
    expect(() => parseOem(swapped.join('\r\n'))).toThrow(/times are not increasing/);
    expect(() => parseOem(`${text}META_START\r\n`)).toThrow(/second segment/);
    expect(() => parseOem('CCSDS_OEM_VERS = 2.0\n')).toThrow(/no metadata block/);
  });

  it('reports a file in another frame, for another object, or without a creation date', () => {
    const otherFrame = parseOem(text.replace('= EME2000', '= ICRF'));
    expect(stationFileProblems(otherFrame)).toEqual(['REF_FRAME is "ICRF", not "EME2000"']);
    const otherObject = parseOem(text.replace('= 1998-067-A', '= 2021-035-A'));
    expect(stationFileProblems(otherObject)).toHaveLength(1);
    const undated = parseOem(text.replace(/CREATION_DATE.*\r\n/, ''));
    expect(stationFileProblems(undated)).toEqual(['CREATION_DATE is missing']);
  });

  it('reports a key it does not know, in the header or in the metadata', () => {
    // A new key is how a change of meaning would be announced.
    const frameEpoch = parseOem(
      text.replace('META_STOP', 'REF_FRAME_EPOCH = 2000-01-01T12:00:00\r\nMETA_STOP'),
    );
    expect(stationFileProblems(frameEpoch)).toEqual([
      'REF_FRAME_EPOCH is a key this comparison does not know ("2000-01-01T12:00:00")',
    ]);
    const interpolation = parseOem(
      text.replace('META_STOP', 'INTERPOLATION = LAGRANGE\r\nMETA_STOP'),
    );
    expect(stationFileProblems(interpolation)).toHaveLength(1);
    const inHeader = parseOem(text.replace('META_START', 'MESSAGE_ID = 42\r\nMETA_START'));
    expect(stationFileProblems(inHeader)).toEqual([
      'MESSAGE_ID is a key this comparison does not know ("42")',
    ]);
  });

  it('knows every key of the saved copy, and lists no key the copy lacks', () => {
    expect(Object.keys(file.header).sort()).toEqual([...KNOWN_STATION_KEYS.header].sort());
    expect(Object.keys(file.metadata).sort()).toEqual([...KNOWN_STATION_KEYS.metadata].sort());
  });

  it('reports a header time it cannot read, so the run stops before the second request', () => {
    // The day-of-year form the standard also allows, which this reader does not read.
    const dayOfYear = parseOem(
      text.replace(
        'CREATION_DATE  = 2026-11-30T17:26:38.580',
        'CREATION_DATE  = 2026-334T17:26:38.580',
      ),
    );
    expect(stationFileProblems(dayOfYear)).toEqual([
      'CREATION_DATE cannot be read as a UTC date and time: "2026-334T17:26:38.580"',
    ]);
    const stop = parseOem(text.replace(/USEABLE_STOP_TIME .*\r\n/, 'USEABLE_STOP_TIME = soon\r\n'));
    expect(stationFileProblems(stop)).toEqual([
      'USEABLE_STOP_TIME cannot be read as a UTC date and time: "soon"',
    ]);
  });
});

describe('reading the header comments', () => {
  const times = stationFileTimes(file);
  const read = (comments: readonly string[]) =>
    readHeaderComments(comments, times.usableStartMs, times.usableStopMs);

  it('knows every comment line of the saved copy and finds no event in it', () => {
    const result = read(file.comments);
    expect(result.known).toHaveLength(10);
    expect(result.events).toEqual([]);
    expect(result.unrecognised).toEqual([]);
  });

  it('reads an event table: a row with a velocity change is a manoeuvre, a row without is not', () => {
    const result = read([
      'Begin sequence of events',
      'TRAJECTORY EVENT SUMMARY:',
      '',
      '|       EVENT        |       TIG        | ORB |   DV    |   HA    |   HP    |',
      '|                    |       GMT        |     |   M/S   |   KM    |   KM    |',
      '=============================================================================',
      'GMT340 Reboost        340:19:47:00.000             0.6     428.1     408.4',
      '(2.0)   (231.2)   (220.5)',
      'Crew Undock        342:22:00:00.000             0.0     428.7     409.6',
      '(0.0)   (231.5)   (221.2)',
      '=============================================================================',
      'End sequence of events',
    ]);
    expect(result.unrecognised).toEqual([]);
    expect(result.events).toHaveLength(2);
    expect(result.events[0]?.name).toBe('GMT340 Reboost');
    // Day 340 of 2026 is 6 December.
    expect(formatUtc(result.events[0]?.timeMs ?? 0)).toBe('2026-12-06T19:47:00.000Z');
    expect(result.events[0]?.deltaVMS).toBe(0.6);
    expect(result.events[0]?.isManoeuvre).toBe(true);
    expect(result.events[1]?.isManoeuvre).toBe(false);
  });

  it('never passes over a line it does not know', () => {
    const result = read([
      'Reboost planned for Thursday',
      'Reboost   340:19:47:00.000   0.6',
      'Reboost   400:19:47:00.000   0.6   428.1   408.4',
    ]);
    expect(result.events).toEqual([]);
    expect(result.unrecognised).toHaveLength(3);
  });
});

describe('reading the element-set file', () => {
  const elementSetText = fixtureElementSetText();

  it('reads the one row of a single-object file and its epoch to the microsecond', () => {
    const row = readStationOnlyFile(elementSetText);
    expect(row.NORAD_CAT_ID).toBe('25544');
    expect(row.EPOCH).toBe('2026-11-30T16:25:26.005728');
    expect(elementSetEpochMs(row)).toBeCloseTo(Date.UTC(2026, 10, 30, 16, 25, 26) + 5.728, 6);
  });

  it('refuses a file with another header, another object, two objects or none', () => {
    expect(() => readStationOnlyFile(elementSetText.replace('OBJECT_NAME', 'NAME'))).toThrow();
    expect(() => readStationOnlyFile(elementSetText.replace(',25544,', ',25545,'))).toThrow();
    const line = elementSetText.split('\r\n')[1] ?? '';
    expect(() => readStationOnlyFile(`${elementSetText}${line}\r\n`)).toThrow(/found 2/);
    expect(() => readStationOnlyFile('No GP data found')).toThrow();
  });
});

describe('the files downloaded by hand', () => {
  it('have the size and SHA-256 recorded for them', () => {
    const record = JSON.parse(
      readFileSync(inRepository('verification/station/sources.json'), 'utf8'),
    ) as { files: { path: string; bytes: number; sha256: string }[] };
    expect(record.files.length).toBeGreaterThan(0);
    for (const entry of record.files) {
      const bytes = readFileSync(inRepository(entry.path));
      expect(bytes.length, entry.path).toBe(entry.bytes);
      expect(sha256(bytes), entry.path).toBe(entry.sha256);
    }
  });
});
