import { describe, expect, it } from 'vitest';
import { DEFAULT_OBSERVER, observerFrame } from '../core/observer-geometry.ts';
import { ELEMENT_SET_COLUMNS, type ElementSetRow } from '../core/types.ts';
import { SAMPLE_ROW, TEST_INSTANT_MS } from '../../tests/unit/orbit-fixtures.ts';
import { allocateBatch, propagateBatch } from './batch.ts';
import { FAILURE_CODE, type OrbitResponse } from './protocol.ts';
import { buildRecord } from './record.ts';
import { OrbitSession } from './session.ts';

const csvOf = (rows: readonly ElementSetRow[]) =>
  [
    ELEMENT_SET_COLUMNS.join(','),
    ...rows.map((row) => ELEMENT_SET_COLUMNS.map((c) => row[c]).join(',')),
  ].join('\n') + '\n';

const row = (noradId: number, fields: Partial<ElementSetRow> = {}): ElementSetRow => ({
  ...SAMPLE_ROW,
  NORAD_CAT_ID: String(noradId),
  ...fields,
});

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

/** A session that has loaded objects 10, 20, 30 and 40, in that order. */
function loaded(): OrbitSession {
  const session = new OrbitSession();
  responseOf(
    session.handle({ type: 'load', elementsCsv: csvOf([row(10), row(20), row(30), row(40)]) }),
    'loaded',
  );
  return session;
}

/** Newer element sets: 10 has left, 30 cannot be used, 20 has moved on, 50 and 60 are new. */
const NEWER = csvOf([
  row(20, { MEAN_ANOMALY: '200.0000' }),
  row(30, { ECCENTRICITY: '1.5' }),
  row(40),
  row(50),
  row(60),
]);

describe('a reload of the element sets', () => {
  it('counts the join: drawn, unusable, not in the snapshot, withdrawn', () => {
    const session = loaded();
    const reloaded = responseOf(session.handle({ type: 'reload', elementsCsv: NEWER }), 'reloaded');
    expect(reloaded.counts).toEqual({
      inData: 5,
      drawn: 2,
      unusable: 1,
      notInSnapshot: 2,
      withdrawn: 1,
    });
  });

  it('keeps every object in its place: the arrays are as long as before and in the same order', () => {
    const session = loaded();
    const before = responseOf(session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame');
    session.handle({ type: 'reload', elementsCsv: NEWER });
    const after = responseOf(session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame');
    expect(after.placed.length).toBe(before.placed.length);
    expect(Array.from(before.placed)).toEqual([1, 1, 1, 1]);
    // 10 (left the data) and 30 (unusable) are not placed; 20 and 40 are.
    expect(Array.from(after.placed)).toEqual([0, 1, 0, 1]);
    expect(after.placedCount).toBe(2);
    expect(Array.from(after.failure)).toEqual([
      FAILURE_CODE.withdrawn,
      FAILURE_CODE.none,
      FAILURE_CODE.withdrawn,
      FAILURE_CODE.none,
    ]);
    // An object not drawn has nothing that could be drawn or counted.
    expect(Number.isNaN(after.positionsEcefKm[0])).toBe(true);
    expect(Number.isNaN(after.elevationDeg[2])).toBe(true);
    expect(after.above[0]).toBe(0);
    // 40 has the same element set as before and is where it was; 20 has a new one and is not.
    expect(after.positionsEcefKm[9]).toBe(before.positionsEcefKm[9]);
    expect(after.positionsEcefKm[3]).not.toBe(before.positionsEcefKm[3]);
  });

  it('places a reloaded object where its new element set alone would place it', () => {
    const session = loaded();
    session.handle({ type: 'reload', elementsCsv: NEWER });
    const after = responseOf(session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame');
    const alone = new OrbitSession();
    alone.handle({ type: 'load', elementsCsv: csvOf([row(20, { MEAN_ANOMALY: '200.0000' })]) });
    const single = responseOf(alone.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame');
    expect(Array.from(after.positionsEcefKm.slice(3, 6))).toEqual(
      Array.from(single.positionsEcefKm),
    );
  });

  it('answers for a withdrawn object as for one it does not know, and for a kept one as before', () => {
    const session = loaded();
    session.handle({ type: 'reload', elementsCsv: NEWER });
    const gone = session.handle({
      type: 'path',
      noradId: 10,
      startMs: TEST_INSTANT_MS,
      durationS: 600,
      steps: 4,
    });
    expect(gone?.response.type).toBe('error');
    const pass = responseOf(
      session.handle({ type: 'pass', noradId: 10, fromMs: TEST_INSTANT_MS }),
      'pass',
    );
    expect(pass.result).toMatchObject({ found: false, reason: 'unknown_object' });
    const kept = responseOf(
      session.handle({
        type: 'path',
        noradId: 40,
        startMs: TEST_INSTANT_MS,
        durationS: 600,
        steps: 4,
      }),
      'path',
    );
    expect(kept.positionsEcefKm.length).toBe(15);
    // An object the snapshot does not draw is not known to the session after the reload either.
    const added = session.handle({
      type: 'path',
      noradId: 50,
      startMs: TEST_INSTANT_MS,
      durationS: 600,
      steps: 4,
    });
    expect(added?.response.type).toBe('error');
  });

  it('brings an object back when a later reload holds it again', () => {
    const session = loaded();
    session.handle({ type: 'reload', elementsCsv: NEWER });
    const again = responseOf(
      session.handle({ type: 'reload', elementsCsv: csvOf([row(10), row(20), row(30), row(40)]) }),
      'reloaded',
    );
    expect(again.counts).toEqual({
      inData: 4,
      drawn: 4,
      unusable: 0,
      notInSnapshot: 0,
      withdrawn: 0,
    });
    const frame = responseOf(session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame');
    expect(Array.from(frame.placed)).toEqual([1, 1, 1, 1]);
  });

  it('leaves the objects as they were when the text is not element sets', () => {
    const session = loaded();
    const refused = session.handle({ type: 'reload', elementsCsv: '<html>not this</html>' });
    expect(refused?.response.type).toBe('error');
    const frame = responseOf(session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS }), 'frame');
    expect(Array.from(frame.placed)).toEqual([1, 1, 1, 1]);
  });
});

describe('propagateBatch with an object that has no element set in use', () => {
  it('keeps it in its place, marked as withdrawn, and counts only the others', () => {
    const built = buildRecord(SAMPLE_ROW);
    if (!built.ok) throw new Error('the sample row must build');
    const out = allocateBatch(3);
    const summary = propagateBatch(
      [built.record, null, built.record],
      TEST_INSTANT_MS,
      observerFrame(DEFAULT_OBSERVER),
      out,
    );
    expect(Array.from(out.placed)).toEqual([1, 0, 1]);
    expect(out.failure[1]).toBe(FAILURE_CODE.withdrawn);
    expect(FAILURE_CODE.withdrawn).toBe(5);
    expect(Array.from(out.positionsEcefKm.slice(3, 6)).every(Number.isNaN)).toBe(true);
    expect(Number.isNaN(out.altitudeKm[1])).toBe(true);
    expect(out.above[1]).toBe(0);
    expect(summary.placedCount).toBe(2);
  });
});
