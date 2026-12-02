import { describe, expect, it } from 'vitest';
import { ELEMENT_SET_COLUMNS, type ElementSetRow } from '../core/types.ts';
import {
  SAMPLE_ROW,
  snapshotElementsCsv,
  STATION_ID,
  TEST_INSTANT_MS,
} from '../../tests/unit/orbit-fixtures.ts';
import { parseElementsCsv } from './elements-csv.ts';
import type { OrbitResponse } from './protocol.ts';
import { loadElements, OrbitSession } from './session.ts';

const csvOf = (rows: readonly ElementSetRow[]) =>
  [
    ELEMENT_SET_COLUMNS.join(','),
    ...rows.map((row) => ELEMENT_SET_COLUMNS.map((c) => row[c]).join(',')),
  ].join('\n') + '\n';

function responseOf<T extends OrbitResponse['type']>(
  reply: ReturnType<OrbitSession['handle']>,
  type: T,
): Extract<OrbitResponse, { type: T }> {
  if (reply === null) throw new Error('no reply');
  if (reply.response.type !== type) {
    throw new Error(`expected ${type}, got ${JSON.stringify(reply.response).slice(0, 200)}`);
  }
  return reply.response as Extract<OrbitResponse, { type: T }>;
}

describe('loadElements', () => {
  it('lists a row it cannot use with its reason, and uses the rest', () => {
    const loaded = loadElements(
      csvOf([
        SAMPLE_ROW,
        { ...SAMPLE_ROW, NORAD_CAT_ID: '99002', ECCENTRICITY: '1.5' },
        { ...SAMPLE_ROW, NORAD_CAT_ID: '99003' },
        { ...SAMPLE_ROW, NORAD_CAT_ID: 'x' },
      ]),
    );
    expect(loaded.records.map((r) => r.noradId)).toEqual([99001, 99003]);
    expect(loaded.rejected).toEqual([
      { noradId: 99002, reason: 'unreadable' },
      { noradId: 0, reason: 'unreadable' },
    ]);
  });

  it('uses the first of two rows with the same catalogue number and lists the second', () => {
    const loaded = loadElements(csvOf([SAMPLE_ROW, { ...SAMPLE_ROW, MEAN_MOTION: '14.0' }]));
    expect(loaded.records).toHaveLength(1);
    expect(loaded.records[0]?.meanMotionRevPerDay).toBe(15.5);
    expect(loaded.rejected).toEqual([{ noradId: 99001, reason: 'duplicate' }]);
  });

  it('accounts for every row: used plus listed equals read', () => {
    const text = snapshotElementsCsv();
    const rowsRead = text.split('\n').filter((line) => line !== '').length - 1;
    const loaded = loadElements(text);
    expect(loaded.records.length + loaded.rejected.length + loaded.malformedLines.length).toBe(
      rowsRead,
    );
  });
});

describe('OrbitSession', () => {
  const session = new OrbitSession();
  const loadReply = session.handle({ type: 'load', elementsCsv: snapshotElementsCsv() });
  const loaded = responseOf(loadReply, 'loaded');
  const fileRows = parseElementsCsv(snapshotElementsCsv()).rows;

  it('answers a load with the catalogue numbers and epochs, in the order of the file', () => {
    expect(loaded.noradIds.length).toBeGreaterThan(10_000);
    expect(loaded.epochsMs.length).toBe(loaded.noradIds.length);
    expect(loaded.rejected).toEqual([]);
    expect(Array.from(loaded.noradIds)).toEqual(fileRows.map((row) => Number(row.NORAD_CAT_ID)));
    expect(loadReply?.transfer).toEqual([loaded.noradIds.buffer, loaded.epochsMs.buffer]);
  });

  it('answers a frame with arrays indexed like the catalogue numbers', () => {
    const reply = session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS });
    const frame = responseOf(reply, 'frame');
    const n = loaded.noradIds.length;
    expect(frame.timeMs).toBe(TEST_INSTANT_MS);
    expect(frame.positionsEcefKm).toHaveLength(n * 3);
    expect(frame.velocitiesEcefKmS).toHaveLength(n * 3);
    for (const array of [
      frame.elevationDeg,
      frame.azimuthDeg,
      frame.rangeKm,
      frame.altitudeKm,
      frame.placed,
      frame.above,
      frame.failure,
    ]) {
      expect(array).toHaveLength(n);
    }
    expect(frame.placedCount).toBe(frame.placed.reduce((a, b) => a + b, 0));
    expect(frame.aboveCount).toBe(frame.above.reduce((a, b) => a + b, 0));
    expect(reply?.transfer).toHaveLength(9);
    // The station is in low orbit.
    const i = loaded.noradIds.indexOf(STATION_ID);
    expect(frame.altitudeKm[i]).toBeGreaterThan(370);
    expect(frame.altitudeKm[i]).toBeLessThan(460);
  });

  it('sees the geostationary belt from Penang and not from a pole, and returns to Penang', () => {
    // Objects that stay over the equator: about one revolution a day, hardly inclined.
    const overEquator = fileRows.map(
      (row) => Math.abs(Number(row.MEAN_MOTION) - 1.0027) < 0.01 && Number(row.INCLINATION) < 2,
    );
    const look = () => {
      const frame = responseOf(session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame');
      const beltAbove = overEquator.filter((belongs, i) => belongs && frame.above[i] === 1).length;
      return { aboveCount: frame.aboveCount, beltAbove };
    };
    expect(overEquator.filter(Boolean).length).toBeGreaterThan(100);
    const penang = look();
    expect(penang.beltAbove).toBeGreaterThan(50);
    try {
      expect(
        session.handle({
          type: 'observer',
          observer: { latitudeDeg: 90, longitudeDeg: 0, heightKm: 0 },
        }),
      ).toBeNull();
      const pole = look();
      // From a pole the equator is on the horizon: none of the belt is above ten degrees.
      expect(pole.beltAbove).toBe(0);
      expect(pole.aboveCount).not.toBe(penang.aboveCount);
    } finally {
      session.handle({
        type: 'observer',
        observer: { latitudeDeg: 5.4141, longitudeDeg: 100.3288, heightKm: 0 },
      });
    }
    expect(look()).toEqual(penang);
  });

  it('refuses an observer that is not on the Earth and keeps the one it had', () => {
    const before = responseOf(
      session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }),
      'frame',
    ).aboveCount;
    const reply = session.handle({
      type: 'observer',
      observer: { latitudeDeg: 123, longitudeDeg: 0, heightKm: 0 },
    });
    expect(responseOf(reply, 'error').message).toMatch(/Not a place on the Earth/);
    expect(
      responseOf(session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame').aboveCount,
    ).toBe(before);
  });

  it('answers a path request with one position more than steps', () => {
    const reply = session.handle({
      type: 'path',
      noradId: STATION_ID,
      startMs: TEST_INSTANT_MS,
      durationS: 5580,
      steps: 288,
    });
    const path = responseOf(reply, 'path');
    expect(path.noradId).toBe(STATION_ID);
    expect(path.positionsEcefKm).toHaveLength(289 * 3);
    expect(reply?.transfer).toEqual([path.positionsEcefKm.buffer]);
  });

  it('answers a path request for an unknown object with an error', () => {
    const reply = session.handle({
      type: 'path',
      noradId: 1,
      startMs: TEST_INSTANT_MS,
      durationS: 5580,
      steps: 288,
    });
    expect(responseOf(reply, 'error').message).toMatch(/catalogue number 1/);
  });

  it('answers a pass request, and says when it does not know the object', () => {
    const found = responseOf(
      session.handle({ type: 'pass', noradId: STATION_ID, fromMs: TEST_INSTANT_MS }),
      'pass',
    );
    expect(found.result.found).toBe(true);
    const unknown = responseOf(
      session.handle({ type: 'pass', noradId: 1, fromMs: TEST_INSTANT_MS }),
      'pass',
    );
    expect(unknown.result).toEqual({
      found: false,
      reason: 'unknown_object',
      searchedUntilMs: TEST_INSTANT_MS,
    });
  });

  it('answers a file that is not element sets with an error and keeps what it had', () => {
    const reply = session.handle({ type: 'load', elementsCsv: '<html>busy</html>' });
    expect(responseOf(reply, 'error').message).toMatch(/Not an element-set file/);
    const frame = responseOf(session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame');
    expect(frame.placed).toHaveLength(loaded.noradIds.length);
  });

  it('answers a frame before any load with empty arrays', () => {
    const empty = responseOf(new OrbitSession().handle({ type: 'frame', timeMs: 0 }), 'frame');
    expect(empty.placed).toHaveLength(0);
    expect(empty.aboveCount).toBe(0);
  });
});
