/**
 * The second and third stops of the built site, in Chrome: whose the working
 * satellites are, the year dial, and the junk.
 *
 * The page's own figures cannot prove themselves, so every number is counted
 * again here, in Node, from the snapshot's files and the orbit logic run at
 * the instant the page says its counts are for. The layout is held against
 * `story-design.json`: where the settled design puts each block at three
 * window sizes.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { formatCount, formatUtcDate, fractionPhrase } from '../../src/core/phrases.ts';
import type { SnapshotMeta } from '../../src/core/snapshot.ts';
import { OrbitSession } from '../../src/orbit/session.ts';

const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');
const read = (name: string): string => readFileSync(resolve(SNAPSHOT, name), 'utf8');
const META = JSON.parse(read('meta.json')) as SnapshotMeta;

// ---- the snapshot, read here without the page's readers
const HISTORY = read('history.csv')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => line.split(','))
  .map((fields) => ({
    year: Number(fields[0]),
    through: fields[1] ?? '',
    inOrbit: Number(fields[2]) + Number(fields[3]),
  }));
const FIRST_YEAR = HISTORY[0]?.year ?? 0;
const LAST_YEAR = HISTORY[HISTORY.length - 1]?.year ?? 0;
const YEARS = LAST_YEAR - FIRST_YEAR + 1;
/** The catalogue's last day, as the page writes a date. */
const CATALOGUE_DAY = formatUtcDate(
  Date.parse(`${HISTORY[HISTORY.length - 1]?.through ?? ''}T00:00:00Z`),
);
const WHAT = new Map(
  read('drawn.csv')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
    .map((fields) => [
      Number(fields[0]),
      { kind: fields[1] ?? '', operator: fields[2] ?? '', year: Number(fields[3]) },
    ]),
);
const JUNK_KINDS = new Set(['debris', 'rocket_body', 'payload_not_working']);
const CATALOGUE_JUNK =
  META.counts.in_earth_orbit_by_class.debris +
  META.counts.in_earth_orbit_by_class.rocket_body +
  META.counts.in_earth_orbit_by_class.payload_not_working;

/** The landmarks of the page, as `storyLandmarksPx` lists them. */
const MARK = {
  top: 0,
  travelEnd: 1,
  leaveStart: 2,
  dialStart: 3,
  dialEnd: 4,
  turnStart: 5,
  turnEnd: 6,
  homeStart: 7,
  homeEnd: 8,
  end: 9,
} as const;

interface StoryView {
  ready: boolean;
  scrollPx: number;
  caught: boolean;
  landmarksPx: number[];
  travel: number;
  leave: number;
  dial: number;
  turn: number;
  look: { whose: number; history: number; junk: number; fresh: number; dialYear: number };
  shows: {
    cue: number;
    whose: number;
    fill: number;
    arrival: number;
    count: number;
    junk: number;
  };
  year: number;
  pose: { position: number[]; fovDeg: number; shiftX: number };
  numbers: {
    timeMs: number;
    drawn: number;
    working: number;
    starlink: number;
    junk: number;
    sinceYear: number;
    since: number;
    launchedBy: number[];
  } | null;
}
interface ProbeView {
  settled: boolean;
  problems: string[];
  frames: number;
  story: StoryView;
}
type Probed = Window & { __constellationProbe: ProbeView };

// ---- the orbit logic, run outside the page
let session: OrbitSession | null = null;
let objectIds: Uint32Array = new Uint32Array(0);
/** What is drawn at an instant, counted from the snapshot with the worker's logic. */
function recount(timeMs: number): {
  drawn: number;
  working: number;
  starlink: number;
  junk: number;
  launchedBy: (year: number) => number;
  since: { year: number; count: number };
} {
  if (session === null) {
    session = new OrbitSession();
    const loaded = session.handle({ type: 'load', elementsCsv: read('elements.csv') })?.response;
    if (loaded?.type !== 'loaded') throw new Error('The orbit logic did not load the element sets');
    objectIds = loaded.noradIds;
  }
  const reply = session.handle({ type: 'frame', timeMs })?.response;
  if (reply?.type !== 'frame') throw new Error('The orbit logic gave no frame');
  let drawn = 0;
  let working = 0;
  let starlink = 0;
  let junk = 0;
  const all = new Map<number, number>();
  const workingIn = new Map<number, number>();
  for (let i = 0; i < objectIds.length; i++) {
    if (reply.placed[i] !== 1) continue;
    const what = WHAT.get(objectIds[i] ?? -1);
    if (what === undefined) throw new Error('An object has no row in drawn.csv');
    drawn++;
    all.set(what.year, (all.get(what.year) ?? 0) + 1);
    if (JUNK_KINDS.has(what.kind)) junk++;
    if (what.kind !== 'payload_working') continue;
    working++;
    workingIn.set(what.year, (workingIn.get(what.year) ?? 0) + 1);
    if (what.operator === 'Starlink') starlink++;
  }
  let count = 0;
  let year = LAST_YEAR;
  for (; year >= FIRST_YEAR; year--) {
    count += workingIn.get(year) ?? 0;
    if (count * 2 >= working) break;
  }
  return {
    drawn,
    working,
    starlink,
    junk,
    launchedBy: (through) => {
      let sum = 0;
      for (const [launched, objects] of all) if (launched <= through) sum += objects;
      return sum;
    },
    since: { year, count },
  };
}

// ---- driving the page
const open = async (page: Page): Promise<void> => {
  await page.goto('./?probe');
  await page.waitForFunction(
    () => {
      const probe = (window as unknown as Partial<Probed>).__constellationProbe;
      return probe?.story.ready === true && probe.settled;
    },
    null,
    { timeout: 80_000 },
  );
};

/** Waits until the picture has caught up with the scroll and two more frames are drawn. */
const untilCaught = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => {
      const { story } = (window as unknown as Probed).__constellationProbe;
      return story.caught && Math.abs(story.scrollPx - window.scrollY) < 1;
    },
    null,
    { timeout: 30_000 },
  );
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            done();
          });
        });
      }),
  );
};

/** Scrolls to a share of the way from one landmark to the next. */
const goTo = async (page: Page, landmark: number, share = 0): Promise<void> => {
  await page.evaluate(
    ([from, part]) => {
      const marks = (window as unknown as Probed).__constellationProbe.story.landmarksPx;
      const start = marks[from] ?? 0;
      window.scrollTo(0, Math.round(start + part * ((marks[from + 1] ?? start) - start)));
    },
    [landmark, share] as const,
  );
  await untilCaught(page);
};

/** The words and the state of the page, read in one step so that they belong together. */
const look = (page: Page) =>
  page.evaluate(() => {
    const text = (selector: string): string =>
      (document.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const shown = (selector: string): number =>
      Number(getComputedStyle(document.querySelector(selector) as Element).opacity);
    const { story, problems } = (window as unknown as Probed).__constellationProbe;
    return {
      story: JSON.parse(JSON.stringify(story)) as StoryView,
      problems: [...problems],
      scrollY: window.scrollY,
      whose: text('#s2'),
      whoseKey: text('#whose-pinned .legend'),
      whoseSmall: text('#whose-how'),
      year: text('#dial-year'),
      count: text('#dial-count'),
      curveHead: text('#curve-head'),
      curveValue: text('#curve-value'),
      ticks: text('#curve-ticks'),
      since: text('#s3a'),
      junk: text('#s3b'),
      junkKey: text('#beat-junk .legend'),
      junkSmall: text('#junk-how'),
      opacity: {
        cue: shown('#cue'),
        whose: shown('#whose-pinned'),
        fill: shown('#beat-fill'),
        arrival: shown('#fill-arrival'),
        count: shown('#dial-count'),
        junk: shown('#beat-junk'),
        ringLabel: shown('#pin-ring'),
        clock: shown('#clock'),
        place: shown('#pin-place'),
      },
    };
  });
type Look = Awaited<ReturnType<typeof look>>;

/**
 * Reads the page until what it shows agrees with `agrees`, a few times at
 * most: a new answer of the worker can land between the page's two steps of
 * writing, and the next frame settles it. The last reading is returned either
 * way, for the test to assert on.
 */
const settledLook = async (page: Page, agrees: (seen: Look) => boolean): Promise<Look> => {
  let seen = await look(page);
  for (let attempt = 0; attempt < 6 && !agrees(seen); attempt++) {
    await page.waitForTimeout(120);
    seen = await look(page);
  }
  return seen;
};

const numbersOf = (seen: Look): NonNullable<StoryView['numbers']> => {
  if (seen.story.numbers === null) throw new Error('The page has no counts yet');
  return seen.story.numbers;
};

test.describe('stop 2, whose they are', () => {
  test('states the share of Starlink among the working satellites drawn this second, with a three-part key', async ({
    page,
  }) => {
    await open(page);
    await goTo(page, MARK.travelEnd, 0.5);
    const expected = (seen: Look): string => {
      const now = recount(numbersOf(seen).timeMs);
      return `${fractionPhrase(now.starlink, now.working)} working satellites belong to one network: Starlink.`;
    };
    const seen = await settledLook(page, (candidate) => candidate.whose === expected(candidate));
    const now = recount(numbersOf(seen).timeMs);

    expect(seen.whose).toBe(expected(seen));
    expect(seen.whoseKey).toBe(
      `Starlink ${formatCount(now.starlink)} other working satellites ${formatCount(now.working - now.starlink)} everything else drawn, faint ${formatCount(now.drawn - now.working)}`,
    );
    expect(seen.whoseSmall).toBe('Counted by name: names beginning STARLINK.');
    // One sentence, one small line, one key: no owner list and nothing else in the block.
    expect(await page.locator('#whose-pinned .words > *').count()).toBe(3);

    // The three parts of the key are every object drawn, and the page's own counts are these.
    expect(numbersOf(seen)).toMatchObject({
      drawn: now.drawn,
      working: now.working,
      starlink: now.starlink,
    });
    expect(now.drawn).toBeGreaterThan(META.counts.drawn - 50);
  });

  test('switches the colours to whose, and lets the ring, its label, the trails’ amber and the clock go', async ({
    page,
  }) => {
    await open(page);
    const before = await look(page);
    expect(before.story.look).toMatchObject({ whose: 0, history: 0, junk: 0 });
    expect(before.opacity).toMatchObject({ cue: 1, whose: 0, ringLabel: 1, clock: 1 });

    await goTo(page, MARK.travelEnd, 0.5);
    await expect(page.locator('#clock')).toHaveCSS('opacity', '0');
    const seen = await look(page);
    expect(seen.story.look).toMatchObject({ whose: 1, history: 0, junk: 0 });
    expect(seen.story.shows).toMatchObject({ cue: 0, whose: 1, fill: 0, junk: 0 });
    expect(seen.opacity).toMatchObject({ cue: 0, whose: 1, fill: 0, junk: 0, ringLabel: 0 });
    // The whole Earth: the camera is far out, looking at the centre, moved right for the words.
    expect(Math.hypot(...seen.story.pose.position)).toBeCloseTo(7.7, 3);
    expect(seen.story.pose.fovDeg).toBe(19);
    expect(seen.story.pose.shiftX).toBe(0.195);
    // The place label has followed the observer and is on the screen.
    expect(seen.opacity.place).toBe(1);
    const place = await page.locator('#pin-place').boundingBox();
    const size = page.viewportSize();
    expect(place?.x ?? 0).toBeGreaterThan((size?.width ?? 0) / 2);
    expect((place?.y ?? 0) + (place?.height ?? 0)).toBeLessThan(size?.height ?? 0);
  });
});

test.describe('stop 3, the year dial', () => {
  test('turns the year with the scroll and counts the objects launched by each year', async ({
    page,
  }) => {
    await open(page);
    // The curve and its heading are written once.
    await goTo(page, MARK.dialStart, 0);
    const start = await look(page);
    expect(start.year).toBe(String(FIRST_YEAR));
    expect(start.curveHead).toBe(
      'Satellites and rocket bodies in Earth orbit at the end of each year',
    );
    expect(start.ticks.startsWith(String(FIRST_YEAR))).toBe(true);
    expect(start.ticks.endsWith(String(LAST_YEAR))).toBe(true);
    expect(start.story.look).toMatchObject({ whose: 1, history: 1, junk: 0 });
    expect(start.opacity).toMatchObject({ whose: 0, fill: 1, arrival: 0, count: 1 });

    for (const share of [
      0,
      0.2,
      (1990 - FIRST_YEAR + 0.5) / YEARS,
      0.6,
      0.9,
      (YEARS - 0.5) / YEARS,
    ]) {
      await goTo(page, MARK.dialStart, share);
      const pixel = (await look(page)).story.dial;
      // The year for the pixel the scroll really stands on: every year has the same length.
      const year = Math.min(LAST_YEAR, Math.floor(FIRST_YEAR + pixel * YEARS));
      const line = (seen: Look): string => {
        const now = recount(numbersOf(seen).timeMs);
        const launched = now.launchedBy(year);
        const lead =
          launched === 0
            ? `None of the ${formatCount(now.drawn)} objects drawn`
            : launched === now.drawn
              ? `All ${formatCount(now.drawn)} objects drawn`
              : `${formatCount(launched)} of the ${formatCount(now.drawn)} objects drawn`;
        return `${lead} ${year === LAST_YEAR ? `had been launched by ${CATALOGUE_DAY}, the date of the catalogue.` : `had been launched by the end of ${String(year)}.`}`;
      };
      const seen = await settledLook(page, (candidate) => candidate.count === line(candidate));
      expect(Math.abs(pixel - share)).toBeLessThan(0.001);
      expect(seen.year).toBe(String(year));
      expect(seen.story.year).toBe(year);
      expect(seen.count).toBe(line(seen));
      expect(seen.story.look.dialYear).toBeCloseTo(FIRST_YEAR + pixel * YEARS, 6);
      expect(seen.curveValue).toBe(formatCount(HISTORY[year - FIRST_YEAR]?.inOrbit ?? -1));
    }
    // The catalogue's last day, as the manifest dates it: the last decay or launch on file.
    const { last_decay: lastDecay, last_launch: lastLaunch } = META.catalogue_dates;
    expect(HISTORY[HISTORY.length - 1]?.through).toBe(
      lastDecay > lastLaunch ? lastDecay : lastLaunch,
    );
  });

  test('moves the marker along the curve to the dial’s year', async ({ page }) => {
    await open(page);
    const markerX = (): Promise<number> =>
      page.evaluate(() => {
        const plot = (document.querySelector('#curve-svg') as Element).getBoundingClientRect();
        const mark = (document.querySelector('#curve-mark') as Element).getBoundingClientRect();
        return (mark.left - plot.left) / plot.width;
      });
    for (const year of [FIRST_YEAR, 1980, 2010, LAST_YEAR]) {
      await goTo(page, MARK.dialStart, (year - FIRST_YEAR + 0.5) / YEARS);
      await expect
        .poll(markerX, { timeout: 10_000 })
        .toBeCloseTo((year - FIRST_YEAR) / (YEARS - 1), 2);
    }
  });

  test('at the last year, says how recently most working satellites were launched, in the count line’s place', async ({
    page,
  }) => {
    await open(page);
    await goTo(page, MARK.dialEnd, 0.5);
    const expected = (seen: Look): string => {
      const now = recount(numbersOf(seen).timeMs);
      return `${fractionPhrase(now.since.count, now.working)} working satellites drawn here were launched since ${String(now.since.year)}.`;
    };
    const seen = await settledLook(page, (candidate) => candidate.since === expected(candidate));
    const now = recount(numbersOf(seen).timeMs);
    expect(seen.since).toBe(expected(seen));
    expect(numbersOf(seen)).toMatchObject({ sinceYear: now.since.year, since: now.since.count });
    expect(now.since.count * 2).toBeGreaterThanOrEqual(now.working);
    expect(seen.year).toBe(String(LAST_YEAR));
    // One sentence and one small line: the count line has given way, the curve's heading stays.
    expect(seen.opacity).toMatchObject({ fill: 1, arrival: 1, count: 0, whose: 0, junk: 0 });
    expect(seen.story.look).toMatchObject({ history: 1, junk: 0, fresh: 0 });
  });
});

test.describe('stop 3, the junk', () => {
  test('counts the three kinds over everything catalogued in Earth orbit, and keys what is drawn', async ({
    page,
  }) => {
    await open(page);
    await goTo(page, MARK.turnEnd, 0.5);
    const key = (seen: Look): string => {
      const now = recount(numbersOf(seen).timeMs);
      return `those three kinds, drawn ${formatCount(now.junk)} everything else drawn, faint ${formatCount(now.drawn - now.junk)}`;
    };
    const seen = await settledLook(page, (candidate) => candidate.junkKey === key(candidate));
    expect(seen.junk).toBe(
      `${fractionPhrase(CATALOGUE_JUNK, META.counts.in_earth_orbit, 'whole')} everything tracked in orbit is debris, spent rocket bodies, or satellites that no longer work.`,
    );
    expect(seen.junkKey).toBe(key(seen));
    expect(seen.junkSmall).toBe(
      `${formatCount(CATALOGUE_JUNK)} of the ${formatCount(META.counts.in_earth_orbit)} objects catalogued in Earth orbit.`,
    );
    expect(seen.story.look).toMatchObject({ whose: 1, history: 1, junk: 1 });
    expect(seen.opacity).toMatchObject({ whose: 0, fill: 0, junk: 1 });
    // The three kinds are named in green in the sentence itself.
    expect(await page.locator('#s3b .num--junk').allTextContents()).toEqual([
      'debris',
      'spent rocket bodies',
      'satellites that no longer work',
    ]);
  });

  test('rests until the way home begins: the dashboard follows the junk', async ({ page }) => {
    await open(page);
    await goTo(page, MARK.homeStart, 0);
    const seen = await look(page);
    const rested = seen.story.landmarksPx[MARK.homeStart] ?? 0;
    expect(seen.scrollY).toBe(rested);
    expect(rested).toBeGreaterThan(seen.story.landmarksPx[MARK.turnEnd] ?? 0);
    expect(seen.opacity).toMatchObject({ junk: 1, fill: 0, whose: 0, cue: 0 });
    // The dashboard's section is the next one after the third stop's; the page goes on below it.
    expect(await page.locator('#how + section').getAttribute('id')).toBe('overhead');
  });
});

test('scrolling to the end and back returns exactly to the first screen', async ({ page }) => {
  await open(page);
  const state = (seen: Look): unknown => ({
    look: seen.story.look,
    shows: seen.story.shows,
    pose: seen.story.pose,
    stretches: [seen.story.travel, seen.story.leave, seen.story.dial, seen.story.turn],
  });
  /** With what the reader sees of it: used where nothing is fading. */
  const told = (seen: Look): unknown => ({ state: state(seen), opacity: seen.opacity });
  const top = await look(page);
  const places: [number, number][] = [
    [MARK.travelEnd, 0.5],
    [MARK.dialStart, 0.4],
    [MARK.dialEnd, 0.5],
    [MARK.turnEnd, 0.5],
  ];
  // With no float, each place can be compared on the way down and on the way back.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const down: unknown[] = [];
  for (const [landmark, share] of places) {
    await goTo(page, landmark, share);
    down.push(state(await look(page)));
  }
  await goTo(page, MARK.end, 0);
  const back: unknown[] = [];
  for (const [landmark, share] of [...places].reverse()) {
    await goTo(page, landmark, share);
    back.push(state(await look(page)));
  }
  expect(back.reverse()).toEqual(down);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await goTo(page, MARK.top, 0);
  await expect(page.locator('#clock')).toHaveCSS('opacity', '1');
  const again = await look(page);
  expect(again.scrollY).toBe(0);
  expect(told(again)).toEqual(told(top));
  expect(again.story.look).toMatchObject({ whose: 0, history: 0, junk: 0 });
  expect(again.opacity).toMatchObject({ cue: 1, ringLabel: 1, whose: 0, fill: 0, junk: 0 });
});

test.describe('the keyboard', () => {
  /** Presses a key and waits until the page has stopped scrolling and the picture has caught up. */
  const press = async (page: Page, key: string): Promise<void> => {
    await page.keyboard.press(key);
    let last = -1;
    await expect
      .poll(
        async () => {
          const now = await page.evaluate(() => window.scrollY);
          const still = now === last;
          last = now;
          return still;
        },
        { timeout: 15_000, intervals: [250] },
      )
      .toBe(true);
    await untilCaught(page);
  };

  for (const key of ['Space', 'PageDown']) {
    test(`${key} lands on words at every press, from the top to the end`, async ({ page }) => {
      await open(page);
      const landed: Look[] = [];
      // Eight presses reach the junk; the ninth goes on to the dashboard, which has its own test.
      for (let presses = 0; presses < 8; presses++) {
        await press(page, key);
        landed.push(await look(page));
      }
      // One press: the second stop, complete.
      expect(landed[0]?.opacity).toMatchObject({ whose: 1, cue: 0, fill: 0 });
      expect(landed[0]?.story.look.whose).toBe(1);
      // Every landing place shows one block of words in full, and never two.
      for (const seen of landed) {
        const full = [seen.opacity.whose, seen.opacity.fill, seen.opacity.junk].filter(
          (value) => value === 1,
        );
        expect(full).toHaveLength(1);
      }
      // The presses pass through the dial, rest on the last year with its sentence, and end on the junk.
      expect(landed.some((seen) => seen.story.dial > 0 && seen.story.dial < 1)).toBe(true);
      expect(
        landed.some((seen) => seen.opacity.arrival === 1 && seen.year === String(LAST_YEAR)),
      ).toBe(true);
      const last = landed[landed.length - 1];
      expect(last?.opacity.junk).toBe(1);
      expect(last?.scrollY).toBeLessThan(last?.story.landmarksPx[MARK.homeStart] ?? 0);
    });
  }
});

test.describe('with reduced motion', () => {
  const reduced = async (browser: Browser): Promise<Page> => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await open(page);
    return page;
  };

  test('each change is one cut where no words show, and the camera does not float', async ({
    browser,
  }) => {
    const page = await reduced(browser);
    const top = await look(page);

    // The cue leaves with the first scroll, long before the cut: it never rides up to the ring's label.
    for (const share of [0.2, 0.4, 0.45]) {
      await goTo(page, MARK.top, share);
      await expect(page.locator('#cue')).toHaveCSS('opacity', '0');
      expect((await look(page)).opacity.ringLabel).toBe(1);
    }

    // The travel: nothing has moved before the cut; everything has arrived after it.
    await goTo(page, MARK.top, 0.5);
    const before = await look(page);
    expect(before.story.pose).toEqual(top.story.pose);
    expect(before.story.look.whose).toBe(0);
    expect(before.story.shows).toMatchObject({ whose: 0, fill: 0, junk: 0 });
    await goTo(page, MARK.top, 0.6);
    await expect(page.locator('#whose-pinned')).toHaveCSS('opacity', '1');
    const after = await look(page);
    expect(after.story.look.whose).toBe(1);
    expect(Math.hypot(...after.story.pose.position)).toBeCloseTo(7.7, 9);

    // At rest the camera stands still.
    await page.waitForTimeout(700);
    expect((await look(page)).story.pose).toEqual(after.story.pose);

    // Stop 2 leaves in one cut.
    await goTo(page, MARK.leaveStart, 0.25);
    expect((await look(page)).story).toMatchObject({
      look: { whose: 1, history: 0 },
      shows: { whose: 1, fill: 0 },
    });
    await goTo(page, MARK.leaveStart, 0.35);
    expect((await look(page)).story).toMatchObject({
      look: { history: 1 },
      shows: { whose: 0, fill: 1 },
    });

    // The turn to the junk is one cut, half-way.
    await goTo(page, MARK.turnStart, 0.45);
    expect((await look(page)).story).toMatchObject({
      look: { junk: 0 },
      shows: { fill: 1, junk: 0 },
    });
    await goTo(page, MARK.turnStart, 0.55);
    expect((await look(page)).story).toMatchObject({
      look: { junk: 1 },
      shows: { fill: 0, junk: 1 },
    });
    await page.context().close();
  });

  test('the dial still follows the scroll, and nothing just lit stands out', async ({
    browser,
  }) => {
    const page = await reduced(browser);
    const camera: number[][] = [];
    for (const year of [1960, 1975, 1990, 2005, 2020]) {
      await goTo(page, MARK.dialStart, (year - FIRST_YEAR + 0.5) / YEARS);
      const seen = await look(page);
      expect(seen.year).toBe(String(year));
      expect(seen.story.look.fresh).toBe(0);
      camera.push(seen.story.pose.position);
    }
    // The camera does not travel across the dial.
    for (const position of camera) expect(position).toEqual(camera[0]);
    await page.context().close();
  });
});

test('a window that changes size keeps the reader’s place in the story', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  await goTo(page, MARK.dialStart, (1990 - FIRST_YEAR + 0.5) / YEARS);
  expect((await look(page)).year).toBe('1990');

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect
    .poll(async () => (await look(page)).story.landmarksPx[MARK.travelEnd], { timeout: 10_000 })
    .toBe(765);
  await untilCaught(page);
  const taller = await look(page);
  expect(taller.year).toBe('1990');
  expect(taller.story.dial).toBeCloseTo((1990 - FIRST_YEAR + 0.5) / YEARS, 2);

  // And a resting place stays that resting place when the window shrinks again.
  await goTo(page, MARK.turnEnd, 0.5);
  await page.setViewportSize({ width: 1100, height: 640 });
  await expect
    .poll(async () => (await look(page)).story.landmarksPx[MARK.travelEnd], { timeout: 10_000 })
    .toBe(544);
  await untilCaught(page);
  const smaller = await look(page);
  expect(smaller.opacity.junk).toBe(1);
  const marks = smaller.story.landmarksPx;
  expect(smaller.scrollY).toBeGreaterThan(marks[MARK.turnEnd] ?? 0);
  expect(smaller.scrollY).toBeLessThan(marks[MARK.end] ?? 0);
});

test('a scroll through both stops and back makes no error and asks for nothing outside the page’s own address', async ({
  page,
}) => {
  const failures: string[] = [];
  const outside: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => failures.push(`page: ${error.message}`));
  page.on('requestfailed', (request) => failures.push(`request: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) failures.push(`${String(response.status())}: ${response.url()}`);
  });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol !== 'data:' && url.protocol !== 'blob:' && url.hostname !== '127.0.0.1') {
      outside.push(request.url());
    }
  });
  await open(page);
  // A wheel's worth of scroll every frame, down to the end and back to the top.
  await page.evaluate(async () => {
    const end = document.documentElement.scrollHeight - window.innerHeight;
    const run = (direction: number): Promise<void> =>
      new Promise((done) => {
        const tick = (): void => {
          const next = window.scrollY + direction * 60;
          window.scrollTo(0, next);
          if ((direction > 0 && next >= end) || (direction < 0 && next <= 0)) done();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    await run(1);
    await run(-1);
  });
  await untilCaught(page);
  const seen = await look(page);
  expect(seen.scrollY).toBe(0);
  expect(failures).toEqual([]);
  expect(outside).toEqual([]);
  expect(seen.problems).toEqual([]);
});

test('without the yearly history the first screen stays whole, the later words stay away and the page says why', async ({
  page,
}) => {
  await page.route('**/data/history.csv', (route) => route.abort());
  await page.goto('./?probe');
  await page.waitForFunction(
    () => ((window as unknown as Partial<Probed>).__constellationProbe?.problems.length ?? 0) > 0,
    null,
    { timeout: 80_000 },
  );
  await expect(page.locator('#count')).not.toBeEmpty();
  await goTo(page, MARK.travelEnd, 0.5);
  const seen = await look(page);
  expect(seen.problems).toHaveLength(1);
  expect(seen.problems[0]).toContain('The later screens could not be written');
  // No sentence without its number, and no point lit by a year the page does not have.
  expect(seen.opacity).toMatchObject({ whose: 0, fill: 0, junk: 0 });
  expect(seen.story.look).toMatchObject({ whose: 0, history: 0 });
  expect(seen.story.ready).toBe(false);
  // The sentences that need a number are not there to be read at all: not by eye, not by a
  // screen reader, not by a search of the page.
  await expectNoUntoldSentence(page);
});

/** The fixed words of the three sentences that are false or empty without their numbers. */
const UNTOLD = [
  'working satellites belong to one network',
  'working satellites drawn here were launched since',
  'everything tracked in orbit is',
  'those three kinds, drawn',
] as const;
const expectNoUntoldSentence = async (page: Page): Promise<void> => {
  const body = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
  for (const words of UNTOLD) expect(body).not.toContain(words);
  for (const id of ['s2', 's3a', 's3b']) {
    await expect(page.locator(`#${id}`)).toBeHidden();
  }
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
};

test('a story that arrives after the reader comes in over a moment, and no sentence stands before its number', async ({
  page,
}) => {
  // What each object is arrives late: the reader is at stop 2 before it.
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/data/drawn.csv', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('./?probe');
  await page.waitForFunction(
    () => (window as unknown as Partial<Probed>).__constellationProbe?.settled === true,
    null,
    { timeout: 80_000 },
  );
  await goTo(page, MARK.travelEnd, 0.5);
  const before = await look(page);
  expect(before.story.ready).toBe(false);
  expect(before.story.shows.whose).toBe(1);
  expect(before.opacity.whose).toBe(0);
  expect(before.story.look).toMatchObject({ whose: 0, history: 0 });
  await expectNoUntoldSentence(page);

  release();
  // Part-way in: the words and the colours are between nothing and full, in the same frame.
  const coming = await page.waitForFunction(
    () => {
      const { story } = (window as unknown as Probed).__constellationProbe;
      const arrived = (story as unknown as { arrived: number }).arrived;
      if (!(arrived > 0.05 && arrived < 0.95)) return null;
      return {
        arrived,
        colours: story.look.whose,
        words: Number(getComputedStyle(document.querySelector('#whose-pinned') as Element).opacity),
      };
    },
    null,
    { timeout: 30_000 },
  );
  const part = await coming.jsonValue();
  expect(part?.words).toBeGreaterThan(0);
  expect(part?.words).toBeLessThan(1);
  expect(part?.colours).toBeGreaterThan(0);
  expect(part?.colours).toBeLessThan(1);

  await page.waitForFunction(
    () => (window as unknown as Probed).__constellationProbe.story.ready,
    null,
    { timeout: 30_000 },
  );
  const after = await look(page);
  expect(after.opacity.whose).toBe(1);
  expect(after.story.look.whose).toBe(1);
  // The story's three; the dashboard's own sentence joins them when its numbers are written.
  await expect(page.locator('#whose, #how').getByRole('heading', { level: 2 })).toHaveCount(3);
  expect(after.problems).toEqual([]);
});

// ---- the layout, against the settled design
interface Design {
  landmarksPx: number[];
  places: Record<string, Record<string, [number, number, number, number]>>;
  fontPx: { sentence: number; year: number; small: number; key: number };
}
const DESIGN = JSON.parse(
  readFileSync(resolve(import.meta.dirname, 'story-design.json'), 'utf8'),
) as Record<string, Design>;
const SELECTOR: Record<string, string> = {
  s2: '#s2',
  legend2: '#whose-pinned .legend',
  how2: '#whose-how',
  year: '.dial__year',
  count: '.dial__count',
  head: '.curve__head',
  svg: '#curve-svg',
  mark: '#curve-mark',
  ticks: '#curve-ticks',
  s3a: '#s3a',
  s3b: '#s3b',
  legend3: '#beat-junk .legend',
  how3: '#junk-how',
  place: '#pin-place',
  credit: '#credit',
};
/** Where each picture of the design was taken: a landmark and a share of the way to the next. */
const DESIGN_PLACES: Record<string, [number, number]> = {
  stop2: [MARK.travelEnd, 0.5],
  y1990: [MARK.dialStart, (1990 - FIRST_YEAR + 0.5) / YEARS],
  today: [MARK.dialEnd, 0.5],
  junk: [MARK.turnEnd, 0.5],
};
const WITHIN_PX = 3;

for (const [size, design] of Object.entries(DESIGN)) {
  test(`the layout of both stops stands where the design puts it at ${size}`, async ({
    browser,
  }) => {
    const [width, height] = size.split('x').map(Number);
    const context = await browser.newContext({
      viewport: { width: width ?? 0, height: height ?? 0 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await open(page);
    await page.evaluate(() => document.fonts.ready);

    // The lengths of scroll are the design's, to the pixel.
    // The last landmark is the page's end, which is not the story's: what follows the dashboard
    // is as long as its own text.
    expect((await look(page)).story.landmarksPx.slice(0, MARK.end)).toEqual(
      design.landmarksPx.slice(0, MARK.end),
    );

    for (const [place, boxes] of Object.entries(design.places)) {
      const [landmark, share] = DESIGN_PLACES[place] ?? [0, 0];
      await goTo(page, landmark, share);
      // The marker and the fading blocks have a moment to arrive.
      await page.waitForTimeout(600);
      const measured = await page.evaluate((selectors) => {
        const out: Record<string, number[]> = {};
        for (const [name, selector] of Object.entries(selectors)) {
          const box = (document.querySelector(selector) as Element).getBoundingClientRect();
          out[name] = [box.left, box.top, box.right, box.bottom];
        }
        return out;
      }, SELECTOR);
      for (const [name, box] of Object.entries(boxes)) {
        const here = measured[name] ?? [];
        for (let side = 0; side < 4; side++) {
          expect(
            Math.abs((here[side] ?? Number.NaN) - (box[side] ?? 0)),
            `${place}: ${name}, side ${String(side)}`,
          ).toBeLessThanOrEqual(WITHIN_PX);
        }
      }
    }

    const fonts = await page.evaluate(() => {
      const px = (selector: string): number =>
        Number.parseFloat(getComputedStyle(document.querySelector(selector) as Element).fontSize);
      return {
        sentence: px('#s2'),
        year: px('.dial__year'),
        small: px('#whose-how'),
        key: px('#whose-pinned .legend'),
        sentences: [px('#s3a'), px('#s3b')],
        pageWidth: document.documentElement.scrollWidth,
        windowWidth: document.documentElement.clientWidth,
      };
    });
    expect(Math.abs(fonts.sentence - design.fontPx.sentence)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(fonts.year - design.fontPx.year)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(fonts.small - design.fontPx.small)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(fonts.key - design.fontPx.key)).toBeLessThanOrEqual(0.5);
    expect(fonts.sentences).toEqual([fonts.sentence, fonts.sentence]);
    expect(fonts.pageWidth).toBe(fonts.windowWidth);
    await context.close();
  });
}
