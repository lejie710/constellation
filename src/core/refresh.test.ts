import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkElementFile,
  DATA_LIVE,
  DATA_SNAPSHOT,
  elementsCsvOf,
  isLoopbackHost,
  isPlausibleRowCount,
  isPrivateHost,
  isReadableEpoch,
  isStoredRound,
  joinToSnapshot,
  keepOnePerObject,
  LIVE_REFRESH_MIN_INTERVAL_MS,
  mayRefresh,
  REFRESH_QUERIES,
  PLAUSIBLE_ROWS,
  refreshPlan,
  refreshWanted,
  REQUEST_OPTIONS,
  storedDataUsable,
  type FetchedRow,
} from './refresh.ts';
import { ELEMENT_SET_COLUMNS } from './types.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const NOW = Date.UTC(2026, 11, 2, 9, 0, 0);
const HEADER = ELEMENT_SET_COLUMNS.join(',');

/** One row in the publisher's form. */
const line = (noradId: number | string, epoch = '2026-11-30T12:00:00.000000', mark = '30.0') =>
  `OBJECT ${String(noradId)},2020-001A,${epoch},15.5,.0001,51.6,10.0,20.0,${mark},0,U,${String(noradId)},999,100,.1E-3,.1E-5,0`;
/** A file in the publisher's form: carriage return and line feed after every line. */
const file = (...rows: string[]) => [HEADER, ...rows, ''].join('\r\n');

describe('mayRefresh', () => {
  it('waits six hours between two requests', () => {
    expect(LIVE_REFRESH_MIN_INTERVAL_MS).toBe(6 * 60 * 60 * 1000);
  });

  it('allows the first request of a visitor who has never asked', () => {
    expect(mayRefresh({ lastRequestMs: null, failedThisVisit: false }, NOW)).toBe(true);
  });

  it('refuses until a full interval has passed, and allows from exactly then', () => {
    const last = NOW - LIVE_REFRESH_MIN_INTERVAL_MS;
    expect(mayRefresh({ lastRequestMs: last + 1, failedThisVisit: false }, NOW)).toBe(false);
    expect(mayRefresh({ lastRequestMs: last, failedThisVisit: false }, NOW)).toBe(true);
    expect(mayRefresh({ lastRequestMs: last - 1, failedThisVisit: false }, NOW)).toBe(true);
  });

  it('refuses for the rest of the visit after any failure, however long ago the last request was', () => {
    expect(mayRefresh({ lastRequestMs: null, failedThisVisit: true }, NOW)).toBe(false);
    expect(
      mayRefresh(
        { lastRequestMs: NOW - 10 * LIVE_REFRESH_MIN_INTERVAL_MS, failedThisVisit: true },
        NOW,
      ),
    ).toBe(false);
  });

  it('refuses when the stored time is later than now', () => {
    expect(mayRefresh({ lastRequestMs: NOW + 60_000, failedThisVisit: false }, NOW)).toBe(false);
  });
});

describe('the three queries', () => {
  it('are the addresses the snapshot’s element files were downloaded from, in the pipeline’s reading order', () => {
    const sources = JSON.parse(readFileSync(resolve(ROOT, 'data/raw/sources.json'), 'utf8')) as {
      files: { path: string; url: string }[];
    };
    const accounting = JSON.parse(
      readFileSync(resolve(ROOT, 'data/snapshot/accounting.json'), 'utf8'),
    ) as { inputs: { path: string }[] };
    const inOrder = accounting.inputs.map(
      (input) => sources.files.find((entry) => `data/raw/${entry.path}` === input.path)?.url,
    );
    expect(inOrder).toEqual([...REFRESH_QUERIES]);
  });

  it('ask one host only, over HTTPS, and for CSV', () => {
    for (const query of REFRESH_QUERIES) {
      const url = new URL(query);
      expect(url.protocol).toBe('https:');
      expect(url.hostname).toBe('celestrak.org');
      expect(url.searchParams.get('FORMAT')).toBe('csv');
    }
  });
});

describe('how a request is sent', () => {
  it('follows no redirect: a redirect would be a second request for one answer', () => {
    expect(REQUEST_OPTIONS.redirect).toBe('error');
  });

  it('carries no cookie, no credential and no address of the page, and takes no stored copy', () => {
    expect(REQUEST_OPTIONS).toEqual({
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    });
  });

  it('is how the worker sends every request: one fetch, with these options and no others', () => {
    const worker = readFileSync(resolve(ROOT, 'src/data/refresh.worker.ts'), 'utf8');
    expect(worker.match(/\bfetch\(/g)).toHaveLength(1);
    expect(worker).toContain('await fetch(url, REQUEST_OPTIONS)');
    // No other file of the site asks an outside address for anything.
    for (const path of ['src/data/live-refresh.ts', 'src/data/refresh-client.ts']) {
      expect(readFileSync(resolve(ROOT, path), 'utf8')).not.toMatch(/https?:\/\//);
    }
  });
});

describe('refreshWanted', () => {
  const built = { production: true, hostname: 'example.org' };

  it('is on for a built page on a public address', () => {
    expect(refreshWanted({ ...built, parameter: null })).toBe(true);
  });

  it('is turned off by the address, wherever the page is served', () => {
    expect(refreshWanted({ ...built, parameter: DATA_SNAPSHOT })).toBe(false);
    expect(DATA_SNAPSHOT).toBe('snapshot');
  });

  it('is off in the development server unless the address asks for it', () => {
    expect(refreshWanted({ production: false, hostname: 'example.org', parameter: null })).toBe(
      false,
    );
    expect(refreshWanted({ production: false, hostname: '127.0.0.1', parameter: null })).toBe(
      false,
    );
    expect(refreshWanted({ production: false, hostname: '127.0.0.1', parameter: DATA_LIVE })).toBe(
      true,
    );
  });

  it('is off for a built page served from the machine it is read on, unless the address asks for it', () => {
    for (const hostname of ['127.0.0.1', 'localhost', '127.8.9.10', '[::1]']) {
      expect(isLoopbackHost(hostname)).toBe(true);
      expect(refreshWanted({ production: true, hostname, parameter: null })).toBe(false);
      expect(refreshWanted({ production: true, hostname, parameter: DATA_LIVE })).toBe(true);
    }
    expect(isLoopbackHost('127.example.org')).toBe(false);
    expect(isLoopbackHost('1270.0.0.1')).toBe(false);
  });

  it('is off for a built page served from a private network or under another name of the machine, unless the address asks for it', () => {
    for (const hostname of [
      '0.0.0.0',
      'app.localhost',
      'APP.LOCALHOST',
      '10.0.0.7',
      '172.16.0.1',
      '172.31.255.254',
      '192.168.1.20',
      '169.254.10.10',
      '[::]',
    ]) {
      expect(isPrivateHost(hostname), hostname).toBe(true);
      expect(refreshWanted({ production: true, hostname, parameter: null }), hostname).toBe(false);
      expect(refreshWanted({ production: true, hostname, parameter: DATA_LIVE })).toBe(true);
    }
    for (const hostname of [
      'example.org',
      'localhost.example.org',
      '11.0.0.1',
      '172.15.0.1',
      '172.32.0.1',
      '192.169.1.1',
      '8.8.8.8',
      '10.example.org',
    ]) {
      expect(isPrivateHost(hostname), hostname).toBe(false);
      expect(refreshWanted({ production: true, hostname, parameter: null }), hostname).toBe(true);
    }
  });

  it('takes any other value of the parameter for no parameter', () => {
    expect(refreshWanted({ ...built, parameter: 'off' })).toBe(true);
    expect(refreshWanted({ production: false, hostname: 'localhost', parameter: 'on' })).toBe(
      false,
    );
  });
});

describe('refreshPlan', () => {
  const files = ['a', 'b', 'c'];
  const hour = 60 * 60 * 1000;
  /** When the snapshot's orbit data was downloaded: a day before now. */
  const SNAPSHOT = NOW - 24 * hour;
  const round = (requestedAtMs: number, filesAtMs: number | null = requestedAtMs) => ({
    requestedAtMs,
    files: filesAtMs === null ? null : files,
    filesAtMs,
  });

  it('requests when nothing is stored', () => {
    expect(refreshPlan(null, NOW, SNAPSHOT)).toBe('request');
  });

  it('uses a stored round younger than six hours and requests nothing', () => {
    expect(refreshPlan(round(NOW), NOW, SNAPSHOT)).toBe('use_stored');
    expect(refreshPlan(round(NOW - 6 * hour + 1), NOW, SNAPSHOT)).toBe('use_stored');
  });

  it('requests once a stored round is six hours old, with or without data', () => {
    expect(refreshPlan(round(NOW - 6 * hour), NOW, SNAPSHOT)).toBe('request');
    expect(refreshPlan(round(NOW - 6 * hour, null), NOW, SNAPSHOT)).toBe('request');
  });

  it('waits out the interval after a round that did not succeed and holds no texts', () => {
    expect(refreshPlan(round(NOW - 1, null), NOW, SNAPSHOT)).toBe('wait');
    expect(refreshPlan(round(NOW - 6 * hour + 1, null), NOW, SNAPSHOT)).toBe('wait');
  });

  it('uses the texts of an earlier round while a round that failed is waited out', () => {
    // The last round began an hour ago and brought nothing; the one before it, nine hours ago, did.
    expect(refreshPlan(round(NOW - hour, NOW - 9 * hour), NOW, SNAPSHOT)).toBe('use_stored');
  });

  it('does not use texts that are not newer than the snapshot’s own orbit data', () => {
    expect(refreshPlan(round(NOW - hour, SNAPSHOT), NOW, SNAPSHOT)).toBe('wait');
    expect(refreshPlan(round(NOW - hour, SNAPSHOT - hour), NOW, SNAPSHOT)).toBe('wait');
    expect(refreshPlan(round(NOW - hour, SNAPSHOT + 1), NOW, SNAPSHOT)).toBe('use_stored');
    expect(storedDataUsable(round(NOW - hour, SNAPSHOT), NOW, SNAPSHOT)).toBe(false);
    expect(storedDataUsable(round(NOW - hour, SNAPSHOT + 1), NOW, SNAPSHOT)).toBe(true);
    expect(storedDataUsable(round(NOW - hour, null), NOW, SNAPSHOT)).toBe(false);
    expect(storedDataUsable(null, NOW, SNAPSHOT)).toBe(false);
  });

  it('neither requests nor uses a round dated later than now', () => {
    expect(refreshPlan(round(NOW + 1), NOW, SNAPSHOT)).toBe('wait');
    expect(refreshPlan(round(NOW + 100 * hour, null), NOW, SNAPSHOT)).toBe('wait');
    expect(storedDataUsable(round(NOW + 1), NOW, SNAPSHOT)).toBe(false);
  });
});

describe('isStoredRound', () => {
  it('accepts a time with three texts and their time, or with neither', () => {
    expect(isStoredRound({ requestedAtMs: NOW, files: ['a', 'b', 'c'], filesAtMs: NOW })).toBe(
      true,
    );
    expect(isStoredRound({ requestedAtMs: NOW, files: ['a', 'b', 'c'], filesAtMs: NOW - 5 })).toBe(
      true,
    );
    expect(isStoredRound({ requestedAtMs: NOW, files: null, filesAtMs: null })).toBe(true);
  });

  it('refuses anything else', () => {
    for (const value of [
      null,
      undefined,
      'text',
      {},
      { requestedAtMs: '1', files: null, filesAtMs: null },
      { requestedAtMs: Number.NaN, files: null, filesAtMs: null },
      { requestedAtMs: NOW },
      { requestedAtMs: NOW, files: null },
      { requestedAtMs: NOW, files: null, filesAtMs: NOW },
      { requestedAtMs: NOW, files: ['a', 'b'], filesAtMs: NOW },
      { requestedAtMs: NOW, files: ['a', 'b', 3], filesAtMs: NOW },
      { requestedAtMs: NOW, files: ['a', 'b', 'c'] },
      { requestedAtMs: NOW, files: ['a', 'b', 'c'], filesAtMs: null },
      { requestedAtMs: NOW, files: ['a', 'b', 'c'], filesAtMs: '1' },
      // Texts dated after the last round that was asked for.
      { requestedAtMs: NOW, files: ['a', 'b', 'c'], filesAtMs: NOW + 1 },
    ]) {
      expect(isStoredRound(value), JSON.stringify(value)).toBe(false);
    }
  });
});

describe('checkElementFile', () => {
  it('reads a file in the publisher’s form, and one that ends each line with a line feed alone', () => {
    const published = checkElementFile(file(line(1), line(2)), 2);
    expect(published.ok && published.rows.map((row) => row.noradId)).toEqual([1, 2]);
    expect(published.ok && published.rows[0]?.line).toBe(line(1));
    expect(published.ok && published.rows[0]?.epoch).toBe('2026-11-30T12:00:00.000000');
    const plain = checkElementFile(`${HEADER}\n${line(7)}\n`, 1);
    expect(plain.ok && plain.rows.map((row) => row.noradId)).toEqual([7]);
  });

  it('reads a name that holds a comma inside quotes', () => {
    const quoted = line(5).replace('OBJECT 5', '"OBJECT, THE ""FIFTH"""');
    const checked = checkElementFile(file(quoted), 1);
    expect(checked.ok && checked.rows[0]?.noradId).toBe(5);
    expect(checked.ok && checked.rows[0]?.line).toBe(quoted);
  });

  it('refuses a body whose first line is not exactly the seventeen column names', () => {
    for (const body of [
      '',
      '<!DOCTYPE html><html><body>Too many requests</body></html>',
      '[{"OBJECT_NAME":"ISS (ZARYA)"}]',
      file(line(1)).replace('OBJECT_NAME', 'NAME'),
      file(line(1)).replace('OBJECT_NAME,OBJECT_ID', 'OBJECT_ID,OBJECT_NAME'),
      file(line(1)).replace(HEADER, `${HEADER},EXTRA`),
      `No GP data found\r\n`,
    ]) {
      const checked = checkElementFile(body, 1);
      expect(checked.ok, body.slice(0, 40)).toBe(false);
      expect(!checked.ok && checked.reason).toContain('seventeen published column names');
    }
  });

  it('refuses the whole body for one row without seventeen fields', () => {
    const checked = checkElementFile(file(line(1), 'cut off,2020-001A', line(3)), 3);
    expect(checked).toEqual({ ok: false, reason: 'line 3 does not have seventeen fields' });
    expect(checkElementFile(file(line(1), `${line(2)},extra`), 2).ok).toBe(false);
    expect(checkElementFile(file(line(1).replace('OBJECT 1', '"OBJECT 1')), 1).ok).toBe(false);
  });

  it('refuses the whole body for one catalogue number that is not a whole number', () => {
    for (const number of ['', '25544A', '-5', '1.5', '1234567890']) {
      const checked = checkElementFile(file(line(1), line(number)), 2);
      expect(checked.ok, number).toBe(false);
      expect(!checked.ok && checked.reason).toBe(
        'line 3 has a catalogue number that is not a whole number',
      );
    }
  });

  it('refuses the whole body for one epoch that is not a real date and time in the one form', () => {
    for (const epoch of [
      '',
      '2026-11-30T12:00:00',
      '2026-11-30T12:00:00.000',
      '2026-11-30 12:00:00.000000',
      '2026-11-30T12:00:00.000000Z',
      '2026-02-30T12:00:00.000000',
      '2026-11-30T24:00:00.000000',
      '2026-11-30T12:00:60.000000',
      'yesterday',
    ]) {
      expect(isReadableEpoch(epoch), epoch).toBe(false);
      const checked = checkElementFile(file(line(1), line(2, epoch)), 2);
      expect(checked.ok, epoch).toBe(false);
      expect(!checked.ok && checked.reason).toBe('line 3 has an epoch that cannot be read');
    }
    expect(isReadableEpoch('2031-12-31T23:59:59.999999')).toBe(true);
  });

  it('refuses a body with an implausible number of rows beside the snapshot’s', () => {
    const four = file(line(1), line(2), line(3), line(4));
    expect(checkElementFile(four, 5).ok).toBe(true);
    expect(checkElementFile(four, 2).ok).toBe(true);
    expect(checkElementFile(four, 6).ok).toBe(false);
    expect(checkElementFile(four, 1).ok).toBe(false);
    expect(checkElementFile(file(), 100)).toEqual({
      ok: false,
      reason: "0 rows is not a plausible number beside the snapshot's 100",
    });
    expect(PLAUSIBLE_ROWS).toEqual({ leastShare: 0.8, mostMultiple: 2 });
    expect(isPlausibleRowCount(80, 100)).toBe(true);
    expect(isPlausibleRowCount(79, 100)).toBe(false);
    expect(isPlausibleRowCount(200, 100)).toBe(true);
    expect(isPlausibleRowCount(201, 100)).toBe(false);
  });

  it('refuses a body cut between two rows once it has lost more than a fifth of them', () => {
    const rows = Array.from({ length: 10 }, (_, i) => line(i + 1));
    expect(checkElementFile(file(...rows.slice(0, 8)), 10).ok).toBe(true);
    const cut = checkElementFile(file(...rows.slice(0, 6)), 10);
    expect(cut).toEqual({
      ok: false,
      reason: "6 rows is not a plausible number beside the snapshot's 10",
    });
  });

  it('refuses a body that does not end with a line ending: it was cut inside its last row', () => {
    const whole = file(line(1), line(2));
    expect(checkElementFile(whole, 2).ok).toBe(true);
    // Cut inside the last field: the row still has seventeen fields and reads as a row.
    for (const cut of [whole.slice(0, -2), whole.slice(0, -3), whole.slice(0, -1)]) {
      expect(checkElementFile(cut, 2), JSON.stringify(cut.slice(-12))).toEqual({
        ok: false,
        reason: 'the text does not end with a line ending',
      });
    }
    // The header alone, cut before its line ending.
    expect(checkElementFile(HEADER, 1).ok).toBe(false);
  });

  it('finds the three files of the snapshot whole: each ends with a line ending', () => {
    const accounting = JSON.parse(
      readFileSync(resolve(ROOT, 'data/snapshot/accounting.json'), 'utf8'),
    ) as { inputs: { path: string; rows_read: number }[] };
    expect(accounting.inputs).toHaveLength(REFRESH_QUERIES.length);
    for (const input of accounting.inputs) {
      const text = readFileSync(resolve(ROOT, input.path), 'utf8');
      const checked = checkElementFile(text, input.rows_read);
      expect(checked.ok, input.path).toBe(true);
      expect(checkElementFile(text.slice(0, -1), input.rows_read).ok, input.path).toBe(false);
    }
  });
});

interface DuplicateCase {
  name: string;
  active: { number: number; epoch: string; mark: string }[];
  debris_search: { number: number; epoch: string; mark: string }[];
  rocket_body_search: { number: number; epoch: string; mark: string }[];
  kept: Record<string, string>;
  merged: number;
}

describe('keepOnePerObject', () => {
  const cases = (
    JSON.parse(
      readFileSync(resolve(ROOT, 'pipeline/tests/fixtures/duplicate_cases.json'), 'utf8'),
    ) as { cases: DuplicateCase[] }
  ).cases;

  // The pipeline's SQL rule is run on the same cases by pipeline/tests/test_duplicate_cases.py.
  it.each(cases)('keeps the copy the pipeline keeps: $name', (given) => {
    const files = [given.active, given.debris_search, given.rocket_body_search].map((rows) => {
      const checked = checkElementFile(
        file(...rows.map((row) => line(row.number, row.epoch, row.mark))),
        Math.max(1, rows.length),
      );
      if (rows.length === 0) return [];
      if (!checked.ok) throw new Error(checked.reason);
      return checked.rows;
    });
    const one = keepOnePerObject(files);
    const kept = Object.fromEntries(
      one.kept.map((row) => [String(row.noradId), row.line.split(',')[8]]),
    );
    expect(kept).toEqual(given.kept);
    expect(one.merged).toBe(given.merged);
    expect(one.rowsRead).toBe(
      given.active.length + given.debris_search.length + given.rocket_body_search.length,
    );
  });

  it('has at least the cases of every part of the rule', () => {
    expect(cases.length).toBeGreaterThanOrEqual(6);
  });

  it('orders the kept rows by catalogue number as a number, and writes them as one CSV text', () => {
    const rows = (...ids: number[]): FetchedRow[] =>
      ids.map((noradId) => ({ noradId, epoch: '2026-11-30T12:00:00.000000', line: line(noradId) }));
    const one = keepOnePerObject([rows(100000, 9), rows(25544)]);
    expect(one.kept.map((row) => row.noradId)).toEqual([9, 25544, 100000]);
    expect(elementsCsvOf(one.kept)).toBe(
      `${HEADER}\n${line(9)}\n${line(25544)}\n${line(100000)}\n`,
    );
    expect(elementsCsvOf([])).toBe(`${HEADER}\n`);
  });
});

describe('joinToSnapshot', () => {
  it('draws an object only when the snapshot draws it and its fresh element set can be used', () => {
    const joined = joinToSnapshot(
      Uint32Array.of(10, 20, 30, 40),
      [20, 30, 40, 50, 60],
      (noradId) => noradId !== 30,
    );
    // 10 left the data; 30 is in it with an element set that cannot be used; 50 and 60 are new.
    expect(Array.from(joined.drawn)).toEqual([0, 1, 0, 1]);
    expect(joined.counts).toEqual({
      inData: 5,
      drawn: 2,
      unusable: 1,
      notInSnapshot: 2,
      withdrawn: 1,
    });
  });

  it('accounts for every object once on each side', () => {
    const snapshot = Uint32Array.from({ length: 50 }, (_, i) => i * 3);
    const fresh = Array.from({ length: 60 }, (_, i) => i * 2);
    const { counts } = joinToSnapshot(snapshot, fresh, (noradId) => noradId % 12 !== 0);
    expect(counts.drawn + counts.unusable + counts.notInSnapshot).toBe(counts.inData);
    expect(counts.drawn + counts.unusable + counts.withdrawn).toBe(snapshot.length);
  });

  it('counts an object once however often the fresh data names it', () => {
    const { counts } = joinToSnapshot(Uint32Array.of(1), [1, 1, 2, 2], () => true);
    expect(counts).toEqual({ inData: 2, drawn: 1, unusable: 0, notInSnapshot: 1, withdrawn: 0 });
  });

  it('draws nothing from fresh data that holds none of the snapshot’s objects', () => {
    const { drawn, counts } = joinToSnapshot(Uint32Array.of(1, 2), [], () => true);
    expect(Array.from(drawn)).toEqual([0, 0]);
    expect(counts).toEqual({ inData: 0, drawn: 0, unusable: 0, notInSnapshot: 0, withdrawn: 2 });
  });
});
