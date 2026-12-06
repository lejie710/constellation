/**
 * The refresh of the orbit data, in a real browser.
 *
 * No test here reaches the publisher. Every request that is not for the
 * page's own address is taken by an interceptor: one of the three queries is
 * answered from texts made here, anything else is refused and listed, and
 * every test requires that list to be empty. The browser is also started
 * unable to find any outside host at all, so a request the interceptor
 * missed would fail and not leave the machine.
 *
 * The texts are the repository's own raw files with a few rows changed, so
 * that a refresh makes a difference that can be counted: three objects
 * taken out, one given an element set that cannot be used, one added that
 * the snapshot does not hold, and sixty that stand still above Penang moved
 * to the far side of the Earth.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { formatCount, formatUtcDate } from '../../src/core/phrases.ts';
import {
  LIVE_REFRESH_MIN_INTERVAL_MS,
  REFRESH_QUERIES,
  type JoinCounts,
} from '../../src/core/refresh.ts';
import type { SnapshotAccounting, SnapshotMeta } from '../../src/core/snapshot.ts';
import { parseUtcTimestamp } from '../../src/core/time.ts';
import { runRefresh } from '../../src/data/live-refresh.ts';
import { REFRESH_STORE } from '../../src/data/refresh-store.ts';
import type { OrbitResponse } from '../../src/orbit/protocol.ts';
import { OrbitSession } from '../../src/orbit/session.ts';

// Chrome is told that no host but the page's own exists.
test.use({
  launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] },
});

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');
const accounting = JSON.parse(read('data/snapshot/accounting.json')) as SnapshotAccounting;
const meta = JSON.parse(read('data/snapshot/meta.json')) as SnapshotMeta;
const snapshotElements = read('data/snapshot/elements.csv');
const SNAPSHOT_ROWS = accounting.inputs.map((input) => input.rows_read);
const SNAPSHOT_DAY = formatUtcDate(parseUtcTimestamp(meta.elements_retrieved_utc) ?? Number.NaN);
const SNAPSHOT_CREDIT = `CelesTrak data, ${SNAPSHOT_DAY}.`;
const STATION = 25544;
/** The objects of the dashboard's shortcuts: never among the rows a test changes. */
const LEFT_ALONE = new Set([STATION, 48274, 20580, 52904]);
/** How many objects standing above Penang the changed texts move below its horizon. */
const MOVED = 60;
/** A catalogue number no catalogue row has. */
const NOT_CATALOGUED = 987654321;

/** The catalogue number of a row: the sixth field from the end, whatever commas a name holds. */
const numberOf = (line: string): number => Number(line.split(',').at(-6));
const rowsOf = (text: string): string[] => text.split(/\r?\n/).filter((line) => line !== '');

function frameOf(session: OrbitSession, timeMs: number): Extract<OrbitResponse, { type: 'frame' }> {
  const reply = session.handle({ type: 'frame', timeMs });
  if (reply?.response.type !== 'frame') throw new Error('The session did not answer a frame');
  return reply.response;
}

const snapshotIds: number[] = rowsOf(snapshotElements).slice(1).map(numberOf);
const drawnBySnapshot = new Set(snapshotIds);

/**
 * The three texts a refresh is answered with, and what changing them must
 * do, counted here with sets and with nothing of the page's own join.
 */
function makeFixtures(): {
  files: string[];
  removed: number[];
  unusable: number;
  /** Objects above Penang in the snapshot that the changed texts put below its horizon. */
  moved: number[];
  expected: JoinCounts;
} {
  const raw = accounting.inputs.map((input) => rowsOf(read(input.path)));
  const seen = new Map<number, number>();
  for (const file of raw)
    for (const line of file.slice(1)) seen.set(numberOf(line), (seen.get(numberOf(line)) ?? 0) + 1);
  // Objects that are placed now and stay so: well above the air, so that taking one out is seen in the count.
  const session = new OrbitSession();
  session.handle({ type: 'load', elementsCsv: snapshotElements });
  const now = frameOf(session, Date.now());
  const high = new Set(snapshotIds.filter((_, i) => (now.altitudeKm[i] ?? 0) > 700));
  const candidates = (file: string[]): number[] =>
    file
      .slice(1)
      .map(numberOf)
      .filter((id) => seen.get(id) === 1 && high.has(id) && !LEFT_ALONE.has(id));
  const [first, second, broken] = candidates(raw[0] ?? []);
  const [third] = candidates(raw[1] ?? []);
  if (first === undefined || second === undefined || broken === undefined || third === undefined) {
    throw new Error('The raw files hold no rows to change');
  }
  const removed = [first, second, third];
  // Objects that turn with the Earth and stand well above Penang's horizon: half a revolution
  // further on they stand over the other side of the Earth, and stay there.
  const standing = new Set(
    snapshotIds.filter(
      (id, i) => (now.elevationDeg[i] ?? 0) > 25 && seen.get(id) === 1 && !LEFT_ALONE.has(id),
    ),
  );
  const moved: number[] = [];
  const sample = (raw[0] ?? []).find((line) => numberOf(line) === first) ?? '';
  const added = sample.split(',');
  added[added.length - 6] = String(NOT_CATALOGUED);
  const active = (raw[0] ?? [])
    .filter((line) => !removed.includes(numberOf(line)))
    .map((line) => {
      const fields = line.split(',');
      const revolutionsPerDay = Number(fields.at(-14));
      if (
        moved.length < MOVED &&
        standing.has(numberOf(line)) &&
        Math.abs(revolutionsPerDay - 1.0027) < 0.001 &&
        Number(fields.at(-13)) < 0.001
      ) {
        moved.push(numberOf(line));
        fields[fields.length - 9] = ((Number(fields.at(-9)) + 180) % 360).toFixed(4);
        return fields.join(',');
      }
      if (numberOf(line) !== broken) return line;
      // An eccentricity of 1.5 is no closed orbit: the row reads as CSV and cannot be used.
      fields[fields.length - 13] = '1.5';
      return fields.join(',');
    });
  active.push(added.join(','));
  const debris = (raw[1] ?? []).filter((line) => !removed.includes(numberOf(line)));
  const files = [active, debris, raw[2] ?? []].map((lines) => `${lines.join('\r\n')}\r\n`);

  const fresh = new Set(files.flatMap((text) => rowsOf(text).slice(1).map(numberOf)));
  const both = snapshotIds.filter((id) => fresh.has(id)).length;
  return {
    files,
    removed,
    unusable: broken,
    moved,
    expected: {
      inData: fresh.size,
      drawn: both - 1,
      unusable: 1,
      notInSnapshot: [...fresh].filter((id) => !drawnBySnapshot.has(id)).length,
      withdrawn: snapshotIds.length - both,
    },
  };
}

const fixtures = makeFixtures();

/** What the page must compute after the refresh, from the same code run here on the same texts. */
async function refreshedSession(): Promise<OrbitSession> {
  const outcome = await runRefresh({
    now: () => Date.now(),
    exchange: (next) => {
      next(null);
      return Promise.resolve(null);
    },
    write: () => Promise.resolve(),
    snapshotRows: SNAPSHOT_ROWS,
    snapshotAtMs: 0,
    fetchText: (url) =>
      Promise.resolve({
        status: 200,
        text:
          fixtures.files[REFRESH_QUERIES.indexOf(url as (typeof REFRESH_QUERIES)[number])] ?? '',
      }),
  });
  if (outcome.kind !== 'fetched') throw new Error(JSON.stringify(outcome));
  const session = new OrbitSession();
  session.handle({ type: 'load', elementsCsv: snapshotElements });
  session.handle({ type: 'reload', elementsCsv: outcome.elementsCsv });
  return session;
}

interface DataSeen {
  done: boolean;
  source: string;
  atMs: number;
  outcome: string;
  detail: string;
  requests: number;
  begunAtFrames: number;
  counts: JoinCounts | null;
}

interface Seen {
  live: boolean;
  settled: boolean;
  objects: number;
  frames: number;
  frameTimeMs: number;
  placedCount: number;
  aboveCount: number;
  /** The number in the first sentence, as the page shows it at the same moment. */
  countText: string;
  problems: string[];
  data: DataSeen;
  story: { numbers: { timeMs: number; drawn: number } | null };
  dash: { picked: { noradId: number } | null; crossings: number } | null;
}

const seen = (page: Page): Promise<Seen> =>
  page.evaluate(() => {
    const probe = (window as unknown as { __constellationProbe: Seen }).__constellationProbe;
    return {
      live: probe.live,
      settled: probe.settled,
      objects: probe.objects,
      frames: probe.frames,
      frameTimeMs: probe.frameTimeMs,
      placedCount: probe.placedCount,
      aboveCount: probe.aboveCount,
      countText: document.getElementById('count')?.textContent ?? '',
      problems: probe.problems,
      data: probe.data,
      story: { numbers: probe.story.numbers },
      dash:
        probe.dash === null ? null : { picked: probe.dash.picked, crossings: probe.dash.crossings },
    };
  });

/** Waits until this visit's refresh has ended, however it ended. */
const untilDone = async (page: Page): Promise<DataSeen> => {
  await page.waitForFunction(
    () =>
      (window as unknown as { __constellationProbe?: Seen }).__constellationProbe?.data.done ===
      true,
    undefined,
    { timeout: 80_000 },
  );
  return (await seen(page)).data;
};

/** Waits for an answer of the worker that was asked for after `after` answers. */
const untilFramesPast = (page: Page, after: number): Promise<unknown> =>
  page.waitForFunction(
    (count) =>
      ((window as unknown as { __constellationProbe?: Seen }).__constellationProbe?.frames ?? 0) >
      count,
    after + 1,
    { timeout: 30_000 },
  );

type Answer =
  | { status: number; body: string }
  /** The request does not complete: the address is blocked. */
  | 'blocked';

/** What the interceptor saw of one browser context. */
interface Wire {
  /** The publisher's addresses asked for, in order. */
  asked: string[];
  /** The headers each of those requests carried. */
  headers: Record<string, string>[];
  /** Requests for anything else outside the page's own address. None is ever allowed through. */
  outside: string[];
  /** What the page had drawn when the first of the publisher's addresses was asked for. */
  atFirstRequest: Seen | null;
  /** What the page had drawn when the first file of the refresh's own script was asked for. */
  atRefreshScript: Seen | null;
  /** Requests under way to the publisher at once, at most. */
  mostAtOnce: number;
  /** When set, the publisher's first answer waits for it. */
  hold: Promise<void> | null;
}

const CSV_HEADERS = {
  'access-control-allow-origin': '*',
  'content-type': 'text/csv; charset=utf-8',
};

/**
 * Takes every request of the context. The page's own address goes through;
 * the three queries are answered by `answer`; anything else is refused.
 */
async function intercept(
  context: BrowserContext,
  answer: (query: number, wire: Wire) => Answer = (query) => ({
    status: 200,
    body: fixtures.files[query] ?? '',
  }),
): Promise<Wire> {
  const wire: Wire = {
    asked: [],
    headers: [],
    outside: [],
    atFirstRequest: null,
    atRefreshScript: null,
    mostAtOnce: 0,
    hold: null,
  };
  let underWay = 0;
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === '127.0.0.1') {
      if (/refresh/.test(url.pathname) && wire.atRefreshScript === null) {
        const page = context.pages()[0];
        if (page !== undefined) wire.atRefreshScript = await seen(page).catch(() => null);
      }
      await route.continue();
      return;
    }
    const query = REFRESH_QUERIES.indexOf(request.url() as (typeof REFRESH_QUERIES)[number]);
    if (query < 0 || request.method() !== 'GET') {
      wire.outside.push(`${request.method()} ${request.url()}`);
      await route.abort('blockedbyclient');
      return;
    }
    wire.asked.push(request.url());
    wire.headers.push(await request.allHeaders());
    underWay++;
    wire.mostAtOnce = Math.max(wire.mostAtOnce, underWay);
    if (wire.asked.length === 1) {
      const page = context.pages()[0];
      if (page !== undefined) wire.atFirstRequest = await seen(page).catch(() => null);
      if (wire.hold !== null) await wire.hold;
    }
    const given = answer(query, wire);
    underWay--;
    if (given === 'blocked') await route.abort('blockedbyclient');
    else await route.fulfill({ status: given.status, headers: CSV_HEADERS, body: given.body });
  });
  return wire;
}

interface Stored {
  databases: (string | undefined)[];
  stores: string[];
  keys: unknown[];
  record: { requestedAtMs: number; files: string[] | null; filesAtMs: number | null } | null;
  recordKeys: string[];
  local: number;
  session: number;
  cookie: string;
  caches: string[];
}

/** Everything the browser keeps for the page's address. */
const stored = (page: Page): Promise<Stored> =>
  page.evaluate(async (names) => {
    const databases = (await indexedDB.databases()).map((database) => database.name);
    const result: Stored = {
      databases,
      stores: [],
      keys: [],
      record: null,
      recordKeys: [],
      local: window.localStorage.length,
      session: window.sessionStorage.length,
      cookie: document.cookie,
      caches: await caches.keys(),
    };
    if (!databases.includes(names.database)) return result;
    const request = indexedDB.open(names.database);
    const database = await new Promise<IDBDatabase>((done, failed) => {
      request.onsuccess = () => {
        done(request.result);
      };
      request.onerror = () => {
        failed(new Error('The database did not open'));
      };
    });
    result.stores = Array.from(database.objectStoreNames);
    const store = database.transaction(names.store).objectStore(names.store);
    const got = <T>(asked: IDBRequest<T>): Promise<T> =>
      new Promise<T>((done) => {
        asked.onsuccess = () => {
          done(asked.result);
        };
      });
    result.keys = await got(store.getAllKeys());
    result.record = (await got(store.get(names.key))) as Stored['record'];
    result.recordKeys = result.record === null ? [] : Object.keys(result.record);
    database.close();
    return result;
  }, REFRESH_STORE);

/** Moves the stored round's time, and the time of its texts, back, as if that long had passed. */
const age = (page: Page, byMs: number): Promise<void> =>
  page.evaluate(
    async ({ names, by }) => {
      const request = indexedDB.open(names.database);
      const database = await new Promise<IDBDatabase>((done) => {
        request.onsuccess = () => {
          done(request.result);
        };
      });
      const transaction = database.transaction(names.store, 'readwrite');
      const store = transaction.objectStore(names.store);
      const asked = store.get(names.key);
      await new Promise<void>((done) => {
        asked.onsuccess = () => {
          const record = asked.result as {
            requestedAtMs: number;
            files: string[] | null;
            filesAtMs: number | null;
          };
          store.put(
            {
              requestedAtMs: record.requestedAtMs - by,
              files: record.files,
              filesAtMs: record.filesAtMs === null ? null : record.filesAtMs - by,
            },
            names.key,
          );
        };
        transaction.oncomplete = () => {
          done();
        };
      });
      database.close();
    },
    { names: REFRESH_STORE, by: byMs },
  );

const LIVE = './?probe&data=live';

test.describe('newer orbit data', () => {
  test('arrives whole: the drawn count and the date change exactly as computed from the same texts', async ({
    context,
    page,
  }) => {
    const wire = await intercept(context);
    const before = Date.now();
    await page.goto(LIVE);
    const data = await untilDone(page);

    // One round: the three queries, once each, in order, never two at once.
    expect(wire.asked).toEqual([...REFRESH_QUERIES]);
    expect(wire.mostAtOnce).toBe(1);
    expect(data.outcome).toBe('fetched');
    expect(data.requests).toBe(3);
    expect(data.source).toBe('refresh');
    expect(data.atMs).toBeGreaterThanOrEqual(before);
    expect(data.atMs).toBeLessThanOrEqual(Date.now());

    // The join, as counted here with sets: three objects fewer, one unusable, one unknown more.
    expect(data.counts).toEqual(fixtures.expected);
    expect(fixtures.expected.withdrawn).toBe(3);
    expect(fixtures.expected.drawn).toBe(meta.counts.drawn - 4);
    // Unknown to the snapshot: the rows the pipeline dropped for what the catalogue says, and the one added here.
    expect(fixtures.expected.notInSnapshot).toBe(
      1 +
        accounting.rules
          .filter((rule) =>
            ['not_in_catalogue', 'decayed', 'docked', 'not_in_earth_orbit'].includes(rule.id),
          )
          .reduce((sum, rule) => sum + rule.rows, 0),
    );

    // An answer computed from the new element sets, against the same computation here.
    await untilFramesPast(page, (await seen(page)).frames);
    const now = await seen(page);
    const refreshed = frameOf(await refreshedSession(), now.frameTimeMs);
    const snapshot = new OrbitSession();
    snapshot.handle({ type: 'load', elementsCsv: snapshotElements });
    const old = frameOf(snapshot, now.frameTimeMs);
    expect(now.placedCount).toBe(refreshed.placedCount);
    expect(now.aboveCount).toBe(refreshed.aboveCount);
    expect(now.countText).toBe(formatCount(refreshed.aboveCount));
    // The four objects were placed from the snapshot and are not now: the count is four lower.
    expect(old.placedCount - refreshed.placedCount).toBe(4);
    expect(now.objects).toBe(meta.counts.drawn);

    // Every sentence that counts what is drawn counts it from the same answer.
    await page.waitForFunction(
      (timeMs) =>
        ((window as unknown as { __constellationProbe: Seen }).__constellationProbe.story.numbers
          ?.timeMs ?? 0) >= timeMs,
      now.frameTimeMs,
    );
    const later = await seen(page);
    const laterFrame = frameOf(await refreshedSession(), later.story.numbers?.timeMs ?? 0);
    expect(later.story.numbers?.drawn).toBe(laterFrame.placedCount);

    // The credit states the date of the element sets in use: fetched within the hour.
    await expect(page.locator('#credit')).toHaveText('CelesTrak data, under an hour old.');
    expect(now.problems).toEqual([]);
    expect(wire.outside).toEqual([]);
  });

  test('asks for nothing before the first points and the first settled picture', async ({
    context,
    page,
  }) => {
    const wire = await intercept(context);
    await page.goto(LIVE);
    await untilDone(page);
    for (const at of [wire.atRefreshScript, wire.atFirstRequest]) {
      expect(at).not.toBeNull();
      expect(at?.live).toBe(true);
      expect(at?.settled).toBe(true);
      expect(at?.frames).toBeGreaterThanOrEqual(1);
      expect(at?.placedCount).toBeGreaterThan(0);
      expect(at?.data.source).toBe('snapshot');
    }
    expect((await seen(page)).data.begunAtFrames).toBeGreaterThanOrEqual(1);
    expect(wire.outside).toEqual([]);
  });

  test('keeps only the fetched texts and the time of the round, and nothing about the visitor', async ({
    context,
    page,
  }) => {
    const wire = await intercept(context);
    const before = Date.now();
    await page.goto(LIVE);
    await untilDone(page);
    const kept = await stored(page);
    expect(kept.databases).toEqual([REFRESH_STORE.database]);
    expect(kept.stores).toEqual([REFRESH_STORE.store]);
    expect(kept.keys).toEqual([REFRESH_STORE.key]);
    expect(kept.recordKeys).toEqual(['requestedAtMs', 'files', 'filesAtMs']);
    expect(kept.record?.files).toEqual(fixtures.files);
    expect(kept.record?.requestedAtMs).toBeGreaterThanOrEqual(before);
    expect(kept.record?.requestedAtMs).toBeLessThanOrEqual(Date.now());
    expect(kept.record?.filesAtMs).toBe(kept.record?.requestedAtMs);
    // Nothing else is kept anywhere.
    expect(kept.local + kept.session).toBe(0);
    expect(kept.cookie).toBe('');
    expect(kept.caches).toEqual([]);
    // The requests carried nothing of the visitor either: no cookie, no credential, no address of the page.
    expect(wire.asked).toHaveLength(3);
    expect(wire.headers).toHaveLength(3);
    for (const headers of wire.headers) {
      expect(headers.cookie).toBeUndefined();
      expect(headers.authorization).toBeUndefined();
      expect(headers.referer).toBeUndefined();
    }
    expect(wire.outside).toEqual([]);
  });

  test('is asked for once in six hours, however often the page is reloaded or visited again', async ({
    context,
    page,
  }) => {
    // Seven visits in a row take over a minute alone: a wait of the suite, not a declared tolerance.
    test.setTimeout(180_000);
    const wire = await intercept(context);
    await page.goto(LIVE);
    expect((await untilDone(page)).outcome).toBe('fetched');
    const firstRound = (await stored(page)).record?.requestedAtMs ?? 0;

    // Reloaded twice, then visited again in a new tab: the stored texts are used and nothing is asked.
    for (let reload = 0; reload < 2; reload++) {
      await page.reload();
      const data = await untilDone(page);
      expect(data.outcome).toBe('stored');
      expect(data.requests).toBe(0);
      expect(data.atMs).toBe(firstRound);
      expect(data.counts).toEqual(fixtures.expected);
    }
    const again = await context.newPage();
    await again.goto(LIVE);
    expect((await untilDone(again)).outcome).toBe('stored');
    await again.close();
    expect(wire.asked).toEqual([...REFRESH_QUERIES]);

    // Just short of six hours later: still nothing is asked, and the credit states the age.
    await age(page, LIVE_REFRESH_MIN_INTERVAL_MS - 60_000);
    await page.reload();
    expect((await untilDone(page)).outcome).toBe('stored');
    await expect(page.locator('#credit')).toHaveText('CelesTrak data, 5 hours old.');
    expect(wire.asked).toHaveLength(3);

    // Six hours after the round began: one round more, and only one.
    await age(page, 60_000);
    await page.reload();
    const fresh = await untilDone(page);
    expect(fresh.outcome).toBe('fetched');
    expect(wire.asked).toEqual([...REFRESH_QUERIES, ...REFRESH_QUERIES]);
    expect((await stored(page)).record?.requestedAtMs).toBeGreaterThan(firstRound);
    await page.reload();
    expect((await untilDone(page)).outcome).toBe('stored');
    expect(wire.asked).toHaveLength(6);
    expect(wire.outside).toEqual([]);
  });

  test('a refusal of the second request leaves the snapshot in use, and nothing more is asked in the visit or after a reload', async ({
    context,
    page,
  }) => {
    const wire = await intercept(context, (query) =>
      query === 1
        ? { status: 403, body: 'Forbidden' }
        : { status: 200, body: fixtures.files[query] ?? '' },
    );
    await page.goto(LIVE);
    const data = await untilDone(page);
    expect(data.outcome).toBe('http_status');
    expect(data.detail).toBe('request 2 was answered 403');
    expect(wire.asked).toEqual([REFRESH_QUERIES[0], REFRESH_QUERIES[1]]);

    // The first file arrived whole and is not used: the page computes from its snapshot.
    expect(data.source).toBe('snapshot');
    expect(data.counts).toBeNull();
    await untilFramesPast(page, (await seen(page)).frames);
    const now = await seen(page);
    const snapshot = new OrbitSession();
    snapshot.handle({ type: 'load', elementsCsv: snapshotElements });
    expect(now.placedCount).toBe(frameOf(snapshot, now.frameTimeMs).placedCount);
    await expect(page.locator('#credit')).toHaveText(SNAPSHOT_CREDIT);
    expect(now.problems).toEqual([]);

    // The round is remembered without data.
    const kept = await stored(page);
    expect(kept.record?.files).toBeNull();
    expect(kept.record?.filesAtMs).toBeNull();
    expect(kept.recordKeys).toEqual(['requestedAtMs', 'files', 'filesAtMs']);

    // Later in the visit, and after a reload, nothing more is asked.
    await untilFramesPast(page, now.frames + 2);
    expect(wire.asked).toHaveLength(2);
    await page.reload();
    const reloaded = await untilDone(page);
    expect(reloaded.outcome).toBe('waiting');
    expect(reloaded.requests).toBe(0);
    await expect(page.locator('#credit')).toHaveText(SNAPSHOT_CREDIT);
    expect(wire.asked).toHaveLength(2);
    expect(wire.outside).toEqual([]);
  });

  test('a body that is not the expected CSV is refused, and no second request follows it', async ({
    context,
    page,
  }) => {
    const wire = await intercept(context, () => ({
      status: 200,
      body: '<!DOCTYPE html><html><body><p>Too many requests.</p></body></html>',
    }));
    await page.goto(LIVE);
    const data = await untilDone(page);
    expect(data.outcome).toBe('not_the_expected_csv');
    expect(data.detail).toContain('file 1');
    expect(data.source).toBe('snapshot');
    expect(wire.asked).toEqual([REFRESH_QUERIES[0]]);
    await expect(page.locator('#credit')).toHaveText(SNAPSHOT_CREDIT);
    expect((await stored(page)).record?.files).toBeNull();
    await page.reload();
    expect((await untilDone(page)).outcome).toBe('waiting');
    expect(wire.asked).toHaveLength(1);
    expect((await seen(page)).problems).toEqual([]);
    expect(wire.outside).toEqual([]);
  });

  test('a cut-off body is refused: a file with far fewer rows than the snapshot’s is not plausible', async ({
    context,
    page,
  }) => {
    const whole = fixtures.files[0] ?? '';
    const wire = await intercept(context, () => ({
      status: 200,
      body: whole.slice(0, whole.indexOf('\r\n', whole.length / 4) + 2),
    }));
    await page.goto(LIVE);
    const data = await untilDone(page);
    expect(data.outcome).toBe('not_the_expected_csv');
    expect(data.detail).toContain('not a plausible number');
    expect(wire.asked).toEqual([REFRESH_QUERIES[0]]);
    expect(wire.outside).toEqual([]);
  });

  test('with the data site blocked the page uses its bundled snapshot and shows the snapshot’s date', async ({
    context,
    page,
  }) => {
    const wire = await intercept(context, () => 'blocked');
    await page.goto(LIVE);
    const data = await untilDone(page);
    expect(data.outcome).toBe('network');
    expect(data.source).toBe('snapshot');
    expect(data.atMs).toBe(parseUtcTimestamp(meta.elements_retrieved_utc));
    // One request was tried and failed; it is not tried again.
    expect(wire.asked).toEqual([REFRESH_QUERIES[0]]);

    // The page is whole: the sentence has its number, computed from the snapshot, and the date is the snapshot's.
    await untilFramesPast(page, (await seen(page)).frames);
    const now = await seen(page);
    const snapshot = new OrbitSession();
    snapshot.handle({ type: 'load', elementsCsv: snapshotElements });
    const frame = frameOf(snapshot, now.frameTimeMs);
    expect(now.placedCount).toBe(frame.placedCount);
    expect(now.aboveCount).toBe(frame.aboveCount);
    expect(now.countText).toBe(formatCount(frame.aboveCount));
    await expect(page.locator('#credit')).toHaveText(SNAPSHOT_CREDIT);
    expect(now.problems).toEqual([]);

    await page.reload();
    expect((await untilDone(page)).outcome).toBe('waiting');
    await expect(page.locator('#credit')).toHaveText(SNAPSHOT_CREDIT);
    expect(wire.asked).toHaveLength(1);
    expect(wire.outside).toEqual([]);
  });

  test('replaces the element sets without moving the reader or letting go of a picked object', async ({
    context,
    page,
  }) => {
    const wire = await intercept(context);
    let release: () => void = () => undefined;
    wire.hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./?probe&view=dashboard&data=live');
    // The first request is under way and held; meanwhile the reader picks the space station.
    await expect.poll(() => wire.asked.length, { timeout: 80_000 }).toBe(1);
    await page.locator('.w-go__btn').first().click();
    await expect
      .poll(async () => (await seen(page)).dash?.picked?.noradId ?? 0, { timeout: 30_000 })
      .toBe(STATION);
    const before = await page.evaluate(() => ({
      scrollY: window.scrollY,
      height: document.documentElement.scrollHeight,
    }));
    // The page is watched while the data changes: no answer may come back without objects.
    await page.evaluate(() => {
      const watch = { least: Infinity, objects: new Set<number>() };
      (window as unknown as { __watch: typeof watch }).__watch = watch;
      const probe = (window as unknown as { __constellationProbe: Seen }).__constellationProbe;
      window.setInterval(() => {
        watch.least = Math.min(watch.least, probe.placedCount);
        watch.objects.add(probe.objects);
      }, 20);
    });
    const crossingsBefore = (await seen(page)).dash?.crossings ?? 0;
    release();
    const data = await untilDone(page);
    expect(data.outcome).toBe('fetched');
    await untilFramesPast(page, (await seen(page)).frames + 1);
    const end = await seen(page);

    // Sixty objects that stood above the horizon are below it in the new data. They moved with
    // their data and did not set: the count of crossings holds the sky's own few, not these sixty.
    expect(fixtures.moved).toHaveLength(MOVED);
    const snapshot = new OrbitSession();
    snapshot.handle({ type: 'load', elementsCsv: snapshotElements });
    const old = frameOf(snapshot, end.frameTimeMs);
    const fresh = frameOf(await refreshedSession(), end.frameTimeMs);
    const wentBelow = fixtures.moved.filter((id) => {
      const i = snapshotIds.indexOf(id);
      return old.above[i] === 1 && fresh.above[i] === 0;
    });
    expect(wentBelow).toHaveLength(MOVED);
    expect((end.dash?.crossings ?? 0) - crossingsBefore).toBeLessThan(MOVED - 20);

    const after = await page.evaluate(() => {
      const watch = (window as unknown as { __watch: { least: number; objects: Set<number> } })
        .__watch;
      return {
        scrollY: window.scrollY,
        height: document.documentElement.scrollHeight,
        least: watch.least,
        objects: Array.from(watch.objects),
      };
    });
    expect(after.scrollY).toBe(before.scrollY);
    expect(after.height).toBe(before.height);
    // Every answer drew nearly all objects, before and after: never an empty picture between the two.
    expect(after.least).toBeGreaterThanOrEqual(fixtures.expected.drawn - 200);
    expect(after.objects).toEqual([meta.counts.drawn]);
    expect((await seen(page)).dash?.picked?.noradId).toBe(STATION);
    expect((await seen(page)).problems).toEqual([]);
    expect(wire.outside).toEqual([]);
  });

  test('lets go of a picked object that leaves the data, and its shortcut can no longer be pressed', async ({
    context,
    page,
  }) => {
    const HUBBLE = 20580;
    // The same texts, without the one row of the object the reader has picked.
    const without = fixtures.files.map((text) => {
      const lines = rowsOf(text);
      return `${lines.filter((line, i) => i === 0 || numberOf(line) !== HUBBLE).join('\r\n')}\r\n`;
    });
    expect(without.join('').length).toBeLessThan(fixtures.files.join('').length);
    const wire = await intercept(context, (query) => ({ status: 200, body: without[query] ?? '' }));
    let release: () => void = () => undefined;
    wire.hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./?probe&view=dashboard&data=live');
    await expect.poll(() => wire.asked.length, { timeout: 80_000 }).toBe(1);
    const hubble = page.getByRole('button', { name: 'Hubble' });
    const station = page.getByRole('button', { name: 'The space station', exact: true });
    await expect(hubble).toBeEnabled();
    await expect(hubble).toHaveAttribute('title', 'HST in the catalogue');
    await hubble.click();
    await expect
      .poll(async () => (await seen(page)).dash?.picked?.noradId ?? 0, { timeout: 30_000 })
      .toBe(HUBBLE);
    await expect(page.locator('.w-pick')).toBeVisible();
    await expect(page.locator('.w-pick__line')).toContainText('Hubble');

    release();
    const data = await untilDone(page);
    expect(data.outcome).toBe('fetched');
    expect(data.counts?.withdrawn).toBe(fixtures.expected.withdrawn + 1);
    await untilFramesPast(page, (await seen(page)).frames + 1);

    // The object has no position any more: it is let go, its sentence is gone, nothing is ringed.
    const after = await seen(page);
    expect(after.dash?.picked).toBeNull();
    await expect(page.locator('.w-pick')).toBeHidden();
    await expect(page.locator('.w-ring.is-on')).toHaveCount(0);
    await expect(hubble).toHaveAttribute('aria-pressed', 'false');
    // Its shortcut cannot be pressed and says why; the others are as they were.
    await expect(hubble).toBeDisabled();
    await expect(hubble).toHaveAttribute('title', 'HST has no position in the orbit data in use');
    await expect(station).toBeEnabled();

    // No path is asked for an object that is gone: several answers later nothing has gone wrong.
    await untilFramesPast(page, after.frames + 3);
    expect((await seen(page)).problems).toEqual([]);
    await station.click();
    await expect
      .poll(async () => (await seen(page)).dash?.picked?.noradId ?? 0, { timeout: 30_000 })
      .toBe(STATION);
    expect((await seen(page)).problems).toEqual([]);
    expect(wire.outside).toEqual([]);
  });

  test('a round that is refused leaves the data of an earlier round in use, stated by its age', async ({
    context,
    page,
  }) => {
    let refuse = false;
    const wire = await intercept(context, (query) =>
      refuse
        ? { status: 403, body: 'Forbidden' }
        : { status: 200, body: fixtures.files[query] ?? '' },
    );
    await page.goto(LIVE);
    expect((await untilDone(page)).outcome).toBe('fetched');
    const firstRound = (await stored(page)).record?.requestedAtMs ?? 0;
    expect((await stored(page)).record?.filesAtMs).toBe(firstRound);

    // Seven hours later the publisher refuses: one request, and the earlier texts stay in use.
    const sevenHours = LIVE_REFRESH_MIN_INTERVAL_MS + 60 * 60 * 1000;
    await age(page, sevenHours);
    refuse = true;
    const before = Date.now();
    await page.reload();
    const data = await untilDone(page);
    expect(data.outcome).toBe('kept');
    expect(data.detail).toBe('request 1 was answered 403');
    expect(data.requests).toBe(1);
    expect(data.source).toBe('refresh');
    expect(data.atMs).toBe(firstRound - sevenHours);
    expect(data.counts).toEqual(fixtures.expected);
    expect(wire.asked).toEqual([...REFRESH_QUERIES, REFRESH_QUERIES[0]]);
    await expect(page.locator('#credit')).toHaveText('CelesTrak data, 7 hours old.');
    expect((await seen(page)).problems).toEqual([]);

    // The refused round is remembered beside the texts it did not replace.
    const kept = await stored(page);
    expect(kept.recordKeys).toEqual(['requestedAtMs', 'files', 'filesAtMs']);
    expect(kept.record?.files).toEqual(fixtures.files);
    expect(kept.record?.filesAtMs).toBe(firstRound - sevenHours);
    expect(kept.record?.requestedAtMs).toBeGreaterThanOrEqual(before);

    // A reload within six hours asks for nothing and uses the same texts.
    await page.reload();
    const reloaded = await untilDone(page);
    expect(reloaded.outcome).toBe('stored');
    expect(reloaded.requests).toBe(0);
    expect(reloaded.atMs).toBe(firstRound - sevenHours);
    await expect(page.locator('#credit')).toHaveText('CelesTrak data, 7 hours old.');
    expect(wire.asked).toHaveLength(4);
    expect(wire.outside).toEqual([]);
  });
});

test('a shared location is neither stored nor sent, with the refresh at work', async ({
  browser,
}) => {
  // A place whose digits would be found wherever they were written.
  const place = { latitude: 48.137154, longitude: 11.576124 };
  const context = await browser.newContext({ geolocation: place, permissions: ['geolocation'] });
  const wire = await intercept(context);
  let release: () => void = () => undefined;
  wire.hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const page = await context.newPage();
  const sent: string[] = [];
  page.on('request', (request) => {
    sent.push(`${request.url()} ${request.postData() ?? ''}`);
  });
  await page.goto('./?probe&view=dashboard&data=live');
  // The location is shared while the round is still under way, so every later request and write could carry it.
  await expect.poll(() => wire.asked.length, { timeout: 80_000 }).toBe(1);
  await page.getByRole('button', { name: 'Use my location' }).click();
  await page.waitForFunction(
    () =>
      (window as unknown as { __constellationProbe: { dash: { where: string } | null } })
        .__constellationProbe.dash?.where === 'visitor',
    undefined,
    { timeout: 30_000 },
  );
  release();
  expect((await untilDone(page)).outcome).toBe('fetched');

  const kept = await stored(page);
  expect(kept.recordKeys).toEqual(['requestedAtMs', 'files', 'filesAtMs']);
  expect(kept.record?.files).toEqual(fixtures.files);
  expect(kept.databases).toEqual([REFRESH_STORE.database]);
  expect(kept.local + kept.session).toBe(0);
  expect(kept.cookie).toBe('');
  // No request, to the publisher or to the page's own address, names the place.
  expect(wire.asked).toEqual([...REFRESH_QUERIES]);
  for (const request of sent) {
    expect(request).not.toContain('48.13');
    expect(request).not.toContain('11.57');
  }
  for (const headers of wire.headers) {
    expect(JSON.stringify(headers)).not.toContain('48.13');
    expect(headers.referer).toBeUndefined();
  }
  expect(wire.outside).toEqual([]);
  await context.close();
});

test('two tabs opened together make one round between them', async ({ context }) => {
  const wire = await intercept(context);
  const [one, two] = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all([one.goto(LIVE), two.goto(LIVE)]);
  const outcomes = (await Promise.all([untilDone(one), untilDone(two)])).map(
    (data) => data.outcome,
  );
  // One of them asked. The other found that round stored: under way, or already complete.
  expect(outcomes.filter((outcome) => outcome === 'fetched')).toHaveLength(1);
  expect(outcomes.filter((outcome) => outcome === 'waiting' || outcome === 'stored')).toHaveLength(
    1,
  );
  expect(wire.asked).toEqual([...REFRESH_QUERIES]);
  expect(wire.outside).toEqual([]);
});

test.describe('a page that is not to refresh', () => {
  for (const [name, address] of [
    ['with data=snapshot in its address', './?probe&data=snapshot'],
    ['served from the machine it is read on, with no parameter', './?probe'],
  ] as const) {
    test(`${name} asks for nothing and stores nothing`, async ({ context, page }) => {
      const wire = await intercept(context);
      await page.goto(address);
      const data = await untilDone(page);
      expect(data.outcome).toBe('off');
      expect(data.source).toBe('snapshot');
      // Well past the moment a refresh would have begun.
      await untilFramesPast(page, (await seen(page)).frames + 2);
      expect(wire.asked).toEqual([]);
      expect(wire.outside).toEqual([]);
      const kept = await stored(page);
      expect(kept.databases).toEqual([]);
      expect(kept.local + kept.session).toBe(0);
      expect(kept.cookie).toBe('');
      await expect(page.locator('#credit')).toHaveText(SNAPSHOT_CREDIT);
      expect((await seen(page)).problems).toEqual([]);
    });
  }
});
