import { describe, expect, it } from 'vitest';
import {
  LIVE_REFRESH_MIN_INTERVAL_MS,
  REFRESH_QUERIES,
  type StoredRound,
} from '../core/refresh.ts';
import { ELEMENT_SET_COLUMNS } from '../core/types.ts';
import { runRefresh, type FetchedText, type RefreshDeps } from './live-refresh.ts';

const HEADER = ELEMENT_SET_COLUMNS.join(',');
const START = Date.UTC(2026, 11, 4, 3, 0, 0);
const HOUR = 60 * 60 * 1000;

const line = (noradId: number, epoch = '2026-12-03T12:00:00.000000', mark = '30.0') =>
  `OBJECT ${String(noradId)},2020-001A,${epoch},15.5,.0001,51.6,10.0,20.0,${mark},0,U,${String(noradId)},999,100,.1E-3,.1E-5,0`;
const file = (...rows: string[]) => [HEADER, ...rows, ''].join('\r\n');

/** Three small files: object 3 is in two of them, the newer copy in the second. */
const FILES = [
  file(line(1), line(2), line(3, '2026-12-03T12:00:00.000000', '1.0')),
  file(line(3, '2026-12-03T18:00:00.000000', '2.0'), line(4)),
  file(line(5), line(6)),
];
const SNAPSHOT_ROWS = [3, 2, 2];
/** When the snapshot's own orbit data was downloaded: three days before the first visit. */
const SNAPSHOT_AT = START - 72 * HOUR;

type Answer = FetchedText | Error;

/** A browser as the refresh sees it: a clock, one stored record and a network that answers from a list. */
function world(answers: Partial<Record<(typeof REFRESH_QUERIES)[number], Answer>> = {}) {
  const state = {
    nowMs: START,
    stored: null as StoredRound | null,
    /** Every request sent, in order. */
    requested: [] as string[],
    /** What was written to the storage, in order. */
    written: [] as StoredRound[],
    /** What had been written when each request left. */
    writtenBeforeRequest: [] as number[],
    inFlight: 0,
    mostInFlight: 0,
    readFails: false,
    writeFails: false,
  };
  const deps: RefreshDeps = {
    now: () => state.nowMs,
    exchange: (next) => {
      if (state.readFails || state.writeFails) return Promise.reject(new Error('no storage'));
      const held = state.stored;
      const round = next(held);
      if (round !== null) {
        state.stored = round;
        state.written.push(round);
      }
      return Promise.resolve(held);
    },
    write: (round) => {
      if (state.writeFails) return Promise.reject(new Error('no storage'));
      state.stored = round;
      state.written.push(round);
      return Promise.resolve();
    },
    snapshotRows: SNAPSHOT_ROWS,
    snapshotAtMs: SNAPSHOT_AT,
    fetchText: async (url) => {
      state.requested.push(url);
      state.writtenBeforeRequest.push(state.written.length);
      state.inFlight++;
      state.mostInFlight = Math.max(state.mostInFlight, state.inFlight);
      // The answer comes a moment later, as a network's does: a second request sent meanwhile would be seen.
      await new Promise((resolve) => setTimeout(resolve, 2));
      state.inFlight--;
      const at = REFRESH_QUERIES.indexOf(url as (typeof REFRESH_QUERIES)[number]);
      const answer = answers[url as (typeof REFRESH_QUERIES)[number]] ?? {
        status: 200,
        text: FILES[at] ?? '',
      };
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
  return { state, deps };
}

describe('a first visit', () => {
  it('asks the three queries once each, in order, one after another, and uses the result', async () => {
    const { state, deps } = world();
    const outcome = await runRefresh(deps);
    expect(state.requested).toEqual([...REFRESH_QUERIES]);
    expect(state.mostInFlight).toBe(1);
    expect(outcome).toEqual({
      kind: 'fetched',
      requestedAtMs: START,
      elementsCsv: `${[
        HEADER,
        line(1),
        line(2),
        line(3, '2026-12-03T18:00:00.000000', '2.0'),
        line(4),
        line(5),
        line(6),
      ].join('\n')}\n`,
      rowsRead: 7,
      merged: 1,
      requests: 3,
    });
  });

  it('stores the time of the round before the first request leaves, and the texts as fetched after the last', async () => {
    const { state, deps } = world();
    await runRefresh(deps);
    expect(state.writtenBeforeRequest).toEqual([1, 1, 1]);
    expect(state.written).toEqual([
      { requestedAtMs: START, files: null, filesAtMs: null },
      { requestedAtMs: START, files: FILES, filesAtMs: START },
    ]);
    // Nothing but the time of the round, the three texts and their own time is stored.
    for (const round of state.written) {
      expect(Object.keys(round)).toEqual(['requestedAtMs', 'files', 'filesAtMs']);
    }
  });
});

describe('anything but a whole success', () => {
  const refusals: [string, Answer, string][] = [
    ['a refusal', { status: 403, text: '' }, 'http_status'],
    ['a server error', { status: 500, text: '' }, 'http_status'],
    ['a not-modified answer', { status: 304, text: '' }, 'http_status'],
    ['a partial answer', { status: 206, text: FILES[1] ?? '' }, 'http_status'],
    ['a network failure', new TypeError('Failed to fetch'), 'network'],
    ['a page of words', { status: 200, text: '<html>Slow down</html>' }, 'not_the_expected_csv'],
    ['an empty body', { status: 200, text: '' }, 'not_the_expected_csv'],
    ['a cut-off body', { status: 200, text: `${HEADER}\r\n` }, 'not_the_expected_csv'],
    [
      'an unreadable epoch',
      { status: 200, text: file(line(3, 'soon'), line(4)) },
      'not_the_expected_csv',
    ],
  ];

  it.each(refusals)(
    'on the second request, %s stops the round: no third request, no retry, nothing used',
    async (_name, answer, reason) => {
      const { state, deps } = world({ [REFRESH_QUERIES[1]]: answer });
      const outcome = await runRefresh(deps);
      expect(outcome.kind).toBe('snapshot');
      expect(outcome.kind === 'snapshot' && outcome.reason).toBe(reason);
      expect(outcome.requests).toBe(2);
      expect(state.requested).toEqual([REFRESH_QUERIES[0], REFRESH_QUERIES[1]]);
      // The first file arrived whole and is still not used or kept: a partial round is no round.
      expect(state.stored).toEqual({ requestedAtMs: START, files: null, filesAtMs: null });
    },
  );

  it.each([0, 2])('stops on a refusal of request %i as well', async (at) => {
    const { state, deps } = world({ [REFRESH_QUERIES[at] ?? '']: { status: 403, text: '' } });
    const outcome = await runRefresh(deps);
    expect(outcome.kind).toBe('snapshot');
    expect(state.requested).toEqual(REFRESH_QUERIES.slice(0, at + 1));
    expect(state.stored).toEqual({ requestedAtMs: START, files: null, filesAtMs: null });
  });

  it('is remembered: a reload within six hours asks for nothing, and after six hours one round is made', async () => {
    const { state, deps } = world({ [REFRESH_QUERIES[1]]: { status: 403, text: '' } });
    await runRefresh(deps);
    state.requested.length = 0;

    for (const laterMs of [1, HOUR, LIVE_REFRESH_MIN_INTERVAL_MS - 1]) {
      state.nowMs = START + laterMs;
      const again = await runRefresh(deps);
      expect(again).toMatchObject({ kind: 'snapshot', reason: 'waiting', requests: 0 });
    }
    expect(state.requested).toEqual([]);

    state.nowMs = START + LIVE_REFRESH_MIN_INTERVAL_MS;
    const later = await runRefresh(deps);
    expect(later.kind).toBe('snapshot');
    expect(state.requested).toEqual([REFRESH_QUERIES[0], REFRESH_QUERIES[1]]);
    expect(state.stored).toEqual({ requestedAtMs: state.nowMs, files: null, filesAtMs: null });
  });
});

describe('a round that fails in a browser that holds an earlier round’s texts', () => {
  const refused = { [REFRESH_QUERIES[0]]: { status: 403, text: '' } };
  const LATER = START + LIVE_REFRESH_MIN_INTERVAL_MS + HOUR;

  /** A world whose first round succeeded at START and whose clock then stands seven hours on. */
  async function afterOneRound(answers: Parameters<typeof world>[0]) {
    const first = world();
    const fetched = await runRefresh(first.deps);
    const next = world(answers);
    next.state.stored = first.state.stored;
    next.state.nowMs = LATER;
    return { ...next, fetched };
  }

  it('keeps those texts in use, dated by their own round, and adds no request', async () => {
    const { state, deps, fetched } = await afterOneRound(refused);
    const outcome = await runRefresh(deps);
    // One request was sent and refused; nothing follows it.
    expect(state.requested).toEqual([REFRESH_QUERIES[0]]);
    expect(outcome).toEqual({
      ...fetched,
      kind: 'kept',
      requestedAtMs: START,
      requests: 1,
      failed: { reason: 'http_status', detail: 'request 1 was answered 403' },
    });
  });

  it('stores the time of the failed round beside the texts, before the request leaves', async () => {
    const { state, deps } = await afterOneRound(refused);
    await runRefresh(deps);
    expect(state.writtenBeforeRequest).toEqual([1]);
    expect(state.written).toEqual([{ requestedAtMs: LATER, files: FILES, filesAtMs: START }]);
  });

  it('is remembered for six hours, during which the texts are used and nothing is asked', async () => {
    const { state, deps } = await afterOneRound(refused);
    await runRefresh(deps);
    state.requested.length = 0;
    for (const laterMs of [1, HOUR, LIVE_REFRESH_MIN_INTERVAL_MS - 1]) {
      state.nowMs = LATER + laterMs;
      const again = await runRefresh(deps);
      expect(again).toMatchObject({ kind: 'stored', requestedAtMs: START, requests: 0 });
    }
    expect(state.requested).toEqual([]);
    state.nowMs = LATER + LIVE_REFRESH_MIN_INTERVAL_MS;
    expect(await runRefresh(deps)).toMatchObject({ kind: 'kept', requestedAtMs: START });
    expect(state.requested).toEqual([REFRESH_QUERIES[0]]);
  });

  it.each([
    ['a network failure', new TypeError('Failed to fetch'), 'network'],
    ['a body that is not the expected CSV', { status: 200, text: 'Slow down' }, 'not_the_expected_csv'],
  ] as [string, Answer, string][])('does the same after %s', async (_name, answer, reason) => {
    const { state, deps } = await afterOneRound({ [REFRESH_QUERIES[2]]: answer });
    const outcome = await runRefresh(deps);
    expect(outcome).toMatchObject({ kind: 'kept', requestedAtMs: START, requests: 3 });
    expect(outcome.kind === 'kept' && outcome.failed?.reason).toBe(reason);
    // The two files of the failed round that arrived whole are not mixed into the texts kept.
    expect(state.stored).toEqual({ requestedAtMs: LATER, files: FILES, filesAtMs: START });
  });

  it('is replaced, texts and time, by the next round that succeeds', async () => {
    const { state, deps } = await afterOneRound(refused);
    await runRefresh(deps);
    const working = world();
    working.state.stored = state.stored;
    working.state.nowMs = LATER + LIVE_REFRESH_MIN_INTERVAL_MS;
    const outcome = await runRefresh(working.deps);
    expect(outcome).toMatchObject({ kind: 'fetched', requestedAtMs: working.state.nowMs });
    expect(working.state.stored).toEqual({
      requestedAtMs: working.state.nowMs,
      files: FILES,
      filesAtMs: working.state.nowMs,
    });
  });

  it('does not keep or use texts that are older than the snapshot the page now ships', async () => {
    const { state, deps } = await afterOneRound(refused);
    // The site was built again since, from orbit data downloaded after the stored round.
    const newer: RefreshDeps = { ...deps, snapshotAtMs: START + HOUR };
    const outcome = await runRefresh(newer);
    expect(outcome).toMatchObject({ kind: 'snapshot', reason: 'http_status', requests: 1 });
    expect(state.stored).toEqual({ requestedAtMs: LATER, files: null, filesAtMs: null });
  });

  it('falls back to the snapshot when the texts kept no longer read', async () => {
    const { state, deps } = await afterOneRound(refused);
    state.stored = { requestedAtMs: START, files: ['not', 'element', 'sets'], filesAtMs: START };
    const outcome = await runRefresh(deps);
    expect(outcome).toMatchObject({ kind: 'snapshot', reason: 'http_status', requests: 1 });
  });
});

describe('a later visit', () => {
  it('within six hours uses the stored texts, asks for nothing and keeps the date of the round', async () => {
    const { state, deps } = world();
    const first = await runRefresh(deps);
    state.requested.length = 0;
    state.written.length = 0;
    state.nowMs = START + LIVE_REFRESH_MIN_INTERVAL_MS - 1;
    const second = await runRefresh(deps);
    expect(state.requested).toEqual([]);
    expect(state.written).toEqual([]);
    expect(second).toEqual({ ...first, kind: 'stored', requests: 0 });
  });

  it('after six hours makes one round, and that round replaces the stored one', async () => {
    const { state, deps } = world();
    await runRefresh(deps);
    state.requested.length = 0;
    state.nowMs = START + LIVE_REFRESH_MIN_INTERVAL_MS;
    const second = await runRefresh(deps);
    expect(state.requested).toEqual([...REFRESH_QUERIES]);
    expect(second).toMatchObject({ kind: 'fetched', requestedAtMs: state.nowMs, requests: 3 });
    expect(state.stored).toEqual({
      requestedAtMs: state.nowMs,
      files: FILES,
      filesAtMs: state.nowMs,
    });
  });

  it('never makes more than one round in six hours, however often the page is opened', async () => {
    const { state, deps } = world();
    for (let minute = 0; minute < 6 * 60; minute += 7) {
      state.nowMs = START + minute * 60_000;
      await runRefresh(deps);
    }
    expect(state.requested).toEqual([...REFRESH_QUERIES]);
  });

  it('does not ask again for a stored round that no longer reads', async () => {
    const { state, deps } = world();
    state.stored = {
      requestedAtMs: START - HOUR,
      files: ['not', 'element', 'sets'],
      filesAtMs: START - HOUR,
    };
    const outcome = await runRefresh(deps);
    expect(outcome).toMatchObject({ kind: 'snapshot', reason: 'waiting', requests: 0 });
    expect(state.requested).toEqual([]);
  });

  it('with a stored time later than now neither asks nor uses what is stored', async () => {
    const { state, deps } = world();
    state.stored = { requestedAtMs: START + HOUR, files: FILES, filesAtMs: START + HOUR };
    const outcome = await runRefresh(deps);
    expect(outcome).toMatchObject({ kind: 'snapshot', reason: 'waiting', requests: 0 });
    expect(state.requested).toEqual([]);
  });
});

describe('a browser whose storage cannot be used', () => {
  it('asks for nothing when the stored round cannot be read', async () => {
    const { state, deps } = world();
    state.readFails = true;
    const outcome = await runRefresh(deps);
    expect(outcome).toMatchObject({ kind: 'snapshot', reason: 'no_storage', requests: 0 });
    expect(state.requested).toEqual([]);
  });

  it('asks for nothing when the round cannot be stored: an unremembered round could be repeated on every load', async () => {
    const { state, deps } = world();
    state.writeFails = true;
    const outcome = await runRefresh(deps);
    expect(outcome).toMatchObject({ kind: 'snapshot', reason: 'no_storage', requests: 0 });
    expect(state.requested).toEqual([]);
  });

  it('uses for this visit a round whose texts could not be stored at its end, and keeps the round remembered', async () => {
    const { state, deps } = world();
    const failing: RefreshDeps = {
      ...deps,
      write: () => Promise.reject(new Error('the storage is full')),
    };
    const outcome = await runRefresh(failing);
    expect(outcome).toMatchObject({ kind: 'fetched', requests: 3 });
    expect(state.stored).toEqual({ requestedAtMs: START, files: null, filesAtMs: null });
  });
});

describe('two tabs opened together', () => {
  it('make one round between them: the second finds the round of the first already stored', async () => {
    const { state, deps } = world();
    const [first, second] = await Promise.all([runRefresh(deps), runRefresh(deps)]);
    expect(first.kind).toBe('fetched');
    expect(second).toMatchObject({ kind: 'snapshot', reason: 'waiting', requests: 0 });
    expect(state.requested).toEqual([...REFRESH_QUERIES]);
  });
});
