/**
 * The first screen of the built site, in Chrome: it loads cleanly, the orbit
 * worker runs in a browser, the sentence carries the worker's own count, the
 * page keeps moving, and the layout stands where the design puts it.
 *
 * The page exposes what it knows of itself as `window.__constellationProbe`
 * only when its address carries `?probe`; an ordinary visit has no such
 * object.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, expect, test, type Page } from '@playwright/test';
import { formatCount, roundedThousands } from '../../src/core/phrases.ts';
import type { SnapshotMeta } from '../../src/core/snapshot.ts';
import { OrbitSession } from '../../src/orbit/session.ts';

const META = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../data/snapshot/meta.json'), 'utf8'),
) as SnapshotMeta;

/** The sentence once its number is known, and before. Line breaks in the page's source do not matter. */
const LIVE_SENTENCE = /^\s*Right\s+now,\s+[\d,]+\s+objects\s+are\s+above\s+Penang\.\s*$/;
const WAITING_SENTENCE = /^\s*Right\s+now,\s+objects\s+are\s+above\s+Penang\.\s*$/;

interface ProbeView {
  picture: boolean;
  live: boolean;
  objects: number;
  frames: number;
  frameTimeMs: number;
  aboveCount: number;
  placedCount: number;
  pictures: number;
  settled: boolean;
  trailEnds: number;
  problems: string[];
}

const probe = (page: Page): Promise<ProbeView> =>
  page.evaluate(() => ({
    ...(window as unknown as { __constellationProbe: ProbeView }).__constellationProbe,
  }));

const untilLive = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () =>
      (window as unknown as { __constellationProbe?: ProbeView }).__constellationProbe?.live ===
      true,
    null,
    { timeout: 60_000 },
  );
};

const untilSettled = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () =>
      (window as unknown as { __constellationProbe?: ProbeView }).__constellationProbe?.settled ===
      true,
    null,
    { timeout: 60_000 },
  );
};

test('the page loads with no error and asks for nothing outside its own address', async ({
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

  await page.goto('./?probe');
  await untilLive(page);
  await untilSettled(page);
  // Long enough for what follows the first picture: the classes, the large pictures, the trails.
  await expect
    .poll(async () => (await probe(page)).trailEnds, { timeout: 60_000 })
    .toBeGreaterThan(0);

  expect(failures).toEqual([]);
  expect(outside).toEqual([]);
  expect((await probe(page)).problems).toEqual([]);
});

test('the page carries the agreed title and a description computed from the snapshot', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Constellation | What Is Over Penang Right Now');
  const description = `About ${roundedThousands(META.counts.drawn)} objects in orbit, where each one is this second, seen from Penang.`;
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', description);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    'content',
    description,
  );
});

test('an ordinary visit has no probe', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#count')).not.toBeEmpty({ timeout: 60_000 });
  expect(await page.evaluate(() => '__constellationProbe' in window)).toBe(false);
});

test('the sentence is on the page before any data, with the number’s place held open', async ({
  page,
}) => {
  // The element sets are held back: the page must already read as a sentence.
  let release: () => void = () => undefined;
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route('**/data/elements.orbit.txt', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('./?probe');
  const sentence = page.getByRole('heading', { level: 1 });
  await expect(sentence).toBeVisible();
  await expect(sentence).toHaveText(WAITING_SENTENCE);
  const slot = await page.locator('#count').boundingBox();
  expect(slot?.width ?? 0).toBeGreaterThan(60);
  await expect(page.locator('#rule')).toHaveText(
    'The lit points are more than 10° above the horizon.',
  );
  // The still picture and its labels do not wait for the element sets either.
  await expect(page.locator('html')).toHaveClass(/has-picture/, { timeout: 30_000 });
  await expect(page.locator('#pin-place')).toContainText('Penang');
  expect((await probe(page)).live).toBe(false);

  const before = await sentence.boundingBox();
  release();
  await untilLive(page);
  await expect(sentence).toHaveText(LIVE_SENTENCE);
  const after = await sentence.boundingBox();
  // The number arrives without moving the sentence.
  expect(after?.height).toBe(before?.height);
  expect(after?.y).toBe(before?.y);
});

test('the small pictures of the Earth are asked for by the page itself, before its script has arrived, and once', async ({
  page,
}) => {
  // The first script is held back: whatever is asked for meanwhile, the page itself asked for.
  let release: () => void = () => undefined;
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route('**/assets/index-*.js', async (route) => {
    await held;
    await route.continue();
  });
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  const pictures = (): string[] =>
    asked
      .filter((path) => path.includes('/earth/'))
      .map((path) => path.slice(path.lastIndexOf('/') + 1))
      .sort();
  await page.goto('./?probe', { waitUntil: 'commit' });
  await expect.poll(pictures, { timeout: 30_000 }).toEqual(['day-1024.jpg', 'night-1024.jpg']);
  // Nothing of the element sets is asked for until the script runs.
  expect(asked.filter((path) => path.includes('/data/'))).toEqual([]);
  release();
  await expect(page.locator('html')).toHaveClass(/has-picture/, { timeout: 30_000 });
  await untilLive(page);
  // The script drew the Earth from the pictures already asked for: neither was asked for again.
  expect(pictures().filter((name) => name.includes('1024'))).toEqual([
    'day-1024.jpg',
    'night-1024.jpg',
  ]);
});

test('the first points wait for the orbit columns alone; the names are asked for after them', async ({
  page,
}) => {
  // The second element file is held back: the points must move without it.
  let release: () => void = () => undefined;
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route('**/data/elements.other.txt', async (route) => {
    await held;
    await route.continue();
  });
  const asked: string[] = [];
  /** For the request of the second element file: whether the first points were already drawn. */
  const afterPoints: Promise<boolean>[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (!path.includes('/data/elements.')) return;
    asked.push(path.slice(path.lastIndexOf('/') + 1));
    if (path.endsWith('elements.other.txt')) {
      afterPoints.push(page.evaluate(() => document.documentElement.classList.contains('is-live')));
    }
  });
  await page.goto('./?probe');
  await untilLive(page);
  expect((await probe(page)).objects).toBe(META.counts.drawn);
  await expect.poll(() => afterPoints.length, { timeout: 30_000 }).toBe(1);
  expect(await Promise.all(afterPoints)).toEqual([true]);
  // The first picture asked for one element file, and never for the whole CSV.
  expect(asked).toEqual(['elements.orbit.txt', 'elements.other.txt']);
  // While the names are held back the page blames nothing and waits with what needs them.
  const waiting = await page.evaluate(() => {
    const state = (
      window as unknown as { __constellationProbe: { dash: unknown; problems: string[] } }
    ).__constellationProbe;
    return { dash: state.dash === null, problems: state.problems };
  });
  expect(waiting).toEqual({ dash: true, problems: [] });
  release();
  // With the names the dashboard is written.
  await page.waitForFunction(
    () =>
      (window as unknown as { __constellationProbe: { dash: unknown } }).__constellationProbe
        .dash !== null,
    null,
    { timeout: 60_000 },
  );
  expect((await probe(page)).problems).toEqual([]);
});

test('the orbit worker runs in the browser and the sentence states its own count', async ({
  page,
}) => {
  await page.goto('./?probe');
  await untilLive(page);

  const first = await probe(page);
  expect(first.objects).toBe(META.counts.drawn);
  expect(first.placedCount).toBeGreaterThan(META.counts.drawn - 50);
  expect(first.aboveCount).toBeGreaterThan(0);
  expect(first.aboveCount).toBeLessThan(first.placedCount);

  // The number on the page and the worker's count, read at the same moment.
  const read = await page.evaluate(() => ({
    shown: document.querySelector('#count')?.textContent,
    counted: (window as unknown as { __constellationProbe: ProbeView }).__constellationProbe
      .aboveCount,
  }));
  expect(read.shown).toBe(formatCount(read.counted));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
});

test('the page keeps moving: new answers from the worker, a clock that advances, new pictures', async ({
  page,
}) => {
  await page.goto('./?probe');
  await untilLive(page);
  const first = await probe(page);
  const clock = await page.locator('#clock').textContent();
  expect(clock).toMatch(/^\d\d:\d\d:\d\d$/);

  await expect
    .poll(async () => (await probe(page)).frames, { timeout: 20_000 })
    .toBeGreaterThan(first.frames + 2);
  const later = await probe(page);
  expect(later.frameTimeMs).toBeGreaterThan(first.frameTimeMs + 1500);
  expect(later.pictures).toBeGreaterThan(first.pictures);
  expect(later.picture).toBe(true);
  await expect(page.locator('#clock')).not.toHaveText(clock ?? '');
});

test('the credit names the source and the day the data was downloaded', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#credit')).toHaveText(/^CelesTrak data, \d{1,2} [A-Z][a-z]+ \d{4}\.$/);
});

test.describe('the opening move', () => {
  const placeLabel = (page: Page): Promise<string> =>
    page.evaluate(() => document.querySelector<HTMLElement>('#pin-place')?.style.transform ?? '');

  test('brings the camera in over a few seconds', async ({ page }) => {
    await page.goto('./?probe');
    await expect(page.locator('html')).toHaveClass(/has-picture/, { timeout: 30_000 });
    const early = await placeLabel(page);
    expect((await probe(page)).settled).toBe(false);
    await untilSettled(page);
    expect(await placeLabel(page)).not.toBe(early);
  });

  test('does not happen with reduced motion, and nothing else moves by itself', async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('./?probe');
    await expect(page.locator('html')).toHaveClass(/has-picture/, { timeout: 30_000 });
    // Settled from the first picture on: the camera is where it will stay.
    await expect.poll(async () => (await probe(page)).settled).toBe(true);
    const early = await placeLabel(page);
    expect(early).toMatch(/^translate\(/);
    await page.waitForTimeout(1500);
    expect(await placeLabel(page)).toBe(early);
    const animations = await page.evaluate(() => ({
      cue: getComputedStyle(document.querySelector('.cue__line') as Element, '::after')
        .animationName,
      picture: getComputedStyle(document.querySelector('#picture') as Element).transitionDuration,
    }));
    expect(animations.cue).toBe('none');
    expect(animations.picture).toBe('0s');
    await context.close();
  });
});

test('scrolling leaves the first screen: the ring’s label goes and the clock steps out', async ({
  page,
}) => {
  await page.goto('./?probe');
  await untilSettled(page);
  const ring = page.locator('#pin-ring');
  await expect(ring).toHaveCSS('opacity', '1');
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect(ring).toHaveCSS('opacity', '0');
  await expect(page.locator('#pin-place')).not.toHaveClass(/has-clock/);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await expect(ring).toHaveCSS('opacity', '1');
  await expect(page.locator('#pin-place')).toHaveClass(/has-clock/);
});

/**
 * Where the design puts the sentence, by window size: left edge, top edge and
 * font size in CSS pixels. The sentence stands in two lines at all three.
 */
const DESIGN = [
  { width: 1440, height: 900, left: 63.4, top: 55.8, fontPx: 56.4 },
  { width: 1280, height: 720, left: 56.3, top: 44.6, fontPx: 50.1 },
  { width: 1920, height: 1080, left: 84, top: 67, fontPx: 72.6 },
] as const;
const WITHIN_PX = 2;

for (const design of DESIGN) {
  test(`the layout stands where the design puts it at ${String(design.width)} by ${String(design.height)}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: design.width, height: design.height },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto('./?probe');
    await untilLive(page);
    await page.evaluate(() => document.fonts.ready);

    const facts = await page.evaluate(() => {
      const box = (
        selector: string,
      ): { left: number; top: number; right: number; bottom: number } => {
        const r = (document.querySelector(selector) as Element).getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      };
      const sentence = document.querySelector('#s1') as HTMLElement;
      const style = getComputedStyle(sentence);
      return {
        sentence: box('#s1'),
        fontPx: Number.parseFloat(style.fontSize),
        lineHeightPx: Number.parseFloat(style.lineHeight),
        fontFamily: style.fontFamily,
        digits: getComputedStyle(document.querySelector('#count') as Element).fontVariantNumeric,
        small: box('#rule'),
        place: box('#pin-place'),
        placeOpacity: getComputedStyle(document.querySelector('#pin-place') as Element).opacity,
        ring: box('#pin-ring'),
        ringOpacity: getComputedStyle(document.querySelector('#pin-ring') as Element).opacity,
        cue: box('.cue'),
        credit: box('#credit'),
        name: box('.chrome__name svg'),
        pageWidth: document.documentElement.scrollWidth,
        windowWidth: document.documentElement.clientWidth,
      };
    });

    // The sentence: position, size, face, and two lines.
    expect(Math.abs(facts.sentence.left - design.left)).toBeLessThanOrEqual(WITHIN_PX);
    expect(Math.abs(facts.sentence.top - design.top)).toBeLessThanOrEqual(WITHIN_PX);
    expect(Math.abs(facts.fontPx - design.fontPx)).toBeLessThanOrEqual(0.5);
    expect(facts.fontFamily).toContain('Newsreader');
    expect(
      Math.abs(facts.sentence.bottom - facts.sentence.top - 2 * facts.lineHeightPx),
    ).toBeLessThanOrEqual(WITHIN_PX);
    expect(facts.digits).toContain('tabular-nums');

    // The small line under it, the name above it, on the same left edge.
    expect(facts.small.top).toBeGreaterThan(facts.sentence.bottom);
    expect(Math.abs(facts.small.left - design.left)).toBeLessThanOrEqual(WITHIN_PX);
    expect(Math.abs(facts.name.left - design.left)).toBeLessThanOrEqual(WITHIN_PX);
    expect(facts.name.bottom).toBeLessThan(facts.sentence.top);

    // The labels are on screen and shown; the ring's label is left of the place label.
    for (const label of [facts.place, facts.ring]) {
      expect(label.left).toBeGreaterThanOrEqual(0);
      expect(label.top).toBeGreaterThanOrEqual(0);
      expect(label.right).toBeLessThanOrEqual(design.width);
      expect(label.bottom).toBeLessThanOrEqual(design.height);
    }
    expect(facts.placeOpacity).toBe('1');
    expect(facts.ringOpacity).toBe('1');
    expect(facts.ring.right).toBeLessThan(facts.place.left);
    // The words do not reach the place label, so the sentence is never printed over it.
    expect(facts.sentence.bottom).toBeLessThan(facts.place.top);

    // The cue bottom left, the credit bottom right, on one baseline; nothing wider than the window.
    expect(Math.abs(facts.cue.left - design.left)).toBeLessThanOrEqual(WITHIN_PX);
    expect(Math.abs(design.width - facts.credit.right - design.left)).toBeLessThanOrEqual(
      WITHIN_PX,
    );
    expect(Math.abs(facts.cue.bottom - facts.credit.bottom)).toBeLessThanOrEqual(WITHIN_PX);
    expect(facts.credit.bottom).toBeLessThan(design.height);
    expect(facts.pageWidth).toBe(facts.windowWidth);
    await context.close();
  });
}

test('nothing moves when the typefaces arrive late', async ({ page }) => {
  await page.route('**/fonts/*.woff2', async (route) => {
    await new Promise((done) => setTimeout(done, 4000));
    await route.continue();
  });
  // Not waiting for the page's load event, which itself waits for the typefaces.
  await page.goto('./?probe', { waitUntil: 'commit' });
  const sentence = page.getByRole('heading', { level: 1 });
  const small = page.locator('#rule');
  await expect(sentence).toBeVisible();
  // The small line is written by the script; on a busy machine that is a moment after the sentence.
  await expect(small).not.toBeEmpty();
  const before = { sentence: await sentence.boundingBox(), small: await small.boundingBox() };
  expect(await page.evaluate(() => document.fonts.check('400 20px Newsreader'))).toBe(false);
  await page.evaluate(() => document.fonts.ready);
  await expect
    .poll(() => page.evaluate(() => document.fonts.check('400 20px Newsreader')), {
      timeout: 15_000,
    })
    .toBe(true);
  const after = { sentence: await sentence.boundingBox(), small: await small.boundingBox() };
  // The same lines at the same height: the block of words does not change its place or its height.
  expect(after.sentence?.y).toBe(before.sentence?.y);
  expect(after.sentence?.height).toBe(before.sentence?.height);
  expect(after.small?.y).toBe(before.small?.y);
  expect(after.small?.height).toBe(before.small?.height);
});

test('the number in the sentence is what the orbit logic gives outside the page, at the same instant', async ({
  page,
}) => {
  // The page's own figures cannot prove themselves: a stale or recomputed number would agree
  // with them. So the worker's logic is run here, in Node, on the canonical element sets, at the
  // instant the page says its answer is for, and the sentence must show that count.
  const session = new OrbitSession();
  session.handle({
    type: 'load',
    elementsCsv: readFileSync(
      resolve(import.meta.dirname, '../../data/snapshot/elements.csv'),
      'utf8',
    ),
  });
  const countAt = (timeMs: number): number => {
    const reply = session.handle({ type: 'frame', timeMs })?.response;
    if (reply?.type !== 'frame') throw new Error('The orbit logic gave no frame');
    return reply.aboveCount;
  };
  // Text and instant are written in one step of the page, so one read sees a matching pair.
  const read = (): Promise<{ shown: string; timeMs: number; frames: number }> =>
    page.evaluate(() => {
      const state = (window as unknown as { __constellationProbe: ProbeView }).__constellationProbe;
      return {
        shown: document.querySelector('#count')?.textContent ?? '',
        timeMs: state.frameTimeMs,
        frames: state.frames,
      };
    });

  await page.goto('./?probe');
  await untilLive(page);
  const first = await read();
  expect(first.shown).toBe(formatCount(countAt(first.timeMs)));

  // And again after several more answers: the number shown is the newest answer's, not an older one.
  let last = first;
  for (let round = 0; round < 4; round++) {
    await expect
      .poll(async () => (await read()).frames, { timeout: 20_000 })
      .toBeGreaterThan(last.frames + 1);
    last = await read();
    expect(last.shown).toBe(formatCount(countAt(last.timeMs)));
  }
  expect(last.timeMs).toBeGreaterThan(first.timeMs + 4000);
});

test('the cue fades as soon as the reader scrolls, and is back at the top', async ({ page }) => {
  await page.goto('./?probe');
  await untilLive(page);
  const cue = page.locator('#cue');
  await expect(cue).toHaveCSS('opacity', '1');
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect(cue).toHaveCSS('opacity', '0');
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await expect(cue).toHaveCSS('opacity', '1');
});

test.describe('when something does not arrive', () => {
  const WITHOUT_NUMBER = /^\s*Right\s+now,\s+objects\s+are\s+above\s+Penang\.\s*$/;
  const NO_OBJECTS_LINE = 'Their number could not be computed here. Reloading the page may help.';

  test('the element sets: the sentence stands without a number and the page says why', async ({
    page,
  }) => {
    await page.route('**/data/elements.orbit.txt', (route) => route.abort());
    await page.goto('./?probe');
    await expect(page.locator('html')).toHaveClass(/no-objects/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(WITHOUT_NUMBER);
    await expect(page.locator('#rule')).toHaveText(NO_OBJECTS_LINE);
    const count = page.locator('#count');
    await expect(count).not.toHaveAttribute('aria-busy');
    // No line is left where the number would stand, and the ring's label has nothing to explain.
    await expect(count).toBeHidden();
    await expect(page.locator('#pin-ring')).toHaveCSS('opacity', '0');
    // The Earth is still there, and still settles in.
    await expect(page.locator('html')).toHaveClass(/has-picture/, { timeout: 30_000 });
    await untilSettled(page);
    const state = await probe(page);
    expect(state.live).toBe(false);
    expect(state.problems.join('\n')).toMatch(/The objects could not be computed/);
  });

  test('the element sets, answered with an error: the same state', async ({ page }) => {
    await page.route('**/data/elements.orbit.txt', (route) =>
      route.fulfill({ status: 404, body: 'not here' }),
    );
    await page.goto('./?probe');
    await expect(page.locator('html')).toHaveClass(/no-objects/, { timeout: 30_000 });
    await expect(page.locator('#rule')).toHaveText(NO_OBJECTS_LINE);
  });

  test('the orbit worker’s script: the page does not wait for ever', async ({ page }) => {
    await page.route('**/assets/propagate.worker-*.js', (route) => route.abort());
    await page.goto('./?probe');
    await expect(page.locator('html')).toHaveClass(/no-objects/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(WITHOUT_NUMBER);
    await expect(page.locator('#rule')).toHaveText(NO_OBJECTS_LINE);
    await expect(page.locator('#count')).not.toHaveAttribute('aria-busy');
    expect((await probe(page)).problems.join('\n')).toMatch(/orbit worker/);
  });

  test('what each object is: the page stays live, keeps its trails and blames nothing else', async ({
    page,
  }) => {
    await page.route('**/data/drawn.csv', (route) => route.abort());
    await page.goto('./?probe');
    await untilLive(page);
    await expect
      .poll(async () => (await probe(page)).trailEnds, { timeout: 60_000 })
      .toBeGreaterThan(0);
    await expect(page.locator('html')).not.toHaveClass(/no-objects/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
    const problems = (await probe(page)).problems;
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^What each object is did not arrive/);
  });

  // The names of the objects, in the second element file. Whether the file does not arrive or
  // arrives as another file than the manifest lists, the outcome is the same and is said once.
  interface Later {
    dash: unknown;
    ask: unknown;
    askTouch: unknown;
    story: { ready: boolean };
  }
  const later = (page: Page): Promise<Later> =>
    page.evaluate(() => {
      const state = (window as unknown as { __constellationProbe: Later }).__constellationProbe;
      return {
        dash: state.dash,
        ask: state.ask === null ? null : true,
        askTouch: state.askTouch,
        story: { ready: state.story.ready },
      };
    });
  /** The page without names: live, the questions written without a globe to touch, no dashboard. */
  const withoutNames = async (page: Page, address: string, said: RegExp): Promise<void> => {
    const dashboardScript = page.waitForResponse(/assets\/dashboard-[^/]*\.js$/, {
      timeout: 60_000,
    });
    await page.goto(address);
    await untilLive(page);
    await expect
      .poll(async () => (await probe(page)).trailEnds, { timeout: 60_000 })
      .toBeGreaterThan(0);
    await expect(page.locator('html')).not.toHaveClass(/no-objects/);
    await dashboardScript;
    await expect.poll(async () => (await later(page)).ask, { timeout: 60_000 }).toBe(true);
    // The story comes in over a moment after its files arrive: a wait of the suite, not a tolerance.
    await expect.poll(async () => (await later(page)).story.ready, { timeout: 60_000 }).toBe(true);
    expect(await later(page)).toEqual({
      dash: null,
      ask: true,
      askTouch: null,
      story: { ready: true },
    });
    await expect(page.locator('#dash')).toBeHidden();
    const problems = (await probe(page)).problems;
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(said);
  };

  test('the names of the objects: the page stays live, says so once and writes no part that names an object', async ({
    page,
  }) => {
    await page.route('**/data/elements.other.txt', (route) => route.abort());
    await withoutNames(page, './?probe', /^The names of the objects did not arrive/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
  });

  test('the names of the objects, at the dashboard’s own address: the same outcome, and the questions below are still written', async ({
    page,
  }) => {
    await page.route('**/data/elements.other.txt', (route) => route.abort());
    await withoutNames(page, './?view=dashboard&probe', /^The names of the objects did not arrive/);
  });

  test('names that are not those of the manifest: two names changed places, and no part reads a name', async ({
    page,
  }) => {
    // The same rows and the same length, so only the comparison with the manifest can notice.
    await page.route('**/data/elements.other.txt', async (route) => {
      const response = await route.fetch();
      const lines = (await response.text()).split('\n');
      const names = (lines[1] ?? '').split('\u001f');
      const second = names.findIndex((name) => name !== names[0]);
      expect(second).toBeGreaterThan(0);
      [names[0], names[second]] = [names[second] ?? '', names[0] ?? ''];
      lines[1] = names.join('\u001f');
      await route.fulfill({ response, body: lines.join('\n') });
    });
    await withoutNames(
      page,
      './?probe',
      /^The names of the objects are not those of the objects drawn: elements\.other\.txt is not the file the manifest lists/,
    );
  });

  test('a names file that holds fewer rows: the same outcome, and the questions are still written', async ({
    page,
  }) => {
    await page.route('**/data/elements.other.txt', (route) =>
      route.fulfill({ contentType: 'text/plain', body: 'OBJECT_NAME\nONE\u001fTWO\n' }),
    );
    await withoutNames(
      page,
      './?probe',
      /^The names of the objects are not those of the objects drawn: The two element files do not hold the same rows/,
    );
  });

  test('the larger pictures of the Earth: the page stays live with the small ones', async ({
    page,
  }) => {
    await page.route('**/earth/*-4096.jpg', (route) => route.abort());
    await page.goto('./?probe');
    await untilLive(page);
    await expect
      .poll(async () => (await probe(page)).trailEnds, { timeout: 60_000 })
      .toBeGreaterThan(0);
    await expect(page.locator('html')).toHaveClass(/has-picture/);
    await expect(page.locator('html')).not.toHaveClass(/no-objects/);
    await expect
      .poll(async () => (await probe(page)).problems.length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    for (const line of (await probe(page)).problems) {
      expect(line).toMatch(/^The larger pictures of the Earth did not arrive/);
    }
  });

  test('the small pictures of the Earth: no class claims a picture of the Earth that is not drawn', async ({
    page,
  }) => {
    await page.route('**/earth/*-1024.jpg', (route) => route.abort());
    await page.route('**/earth/*-4096.jpg', (route) => route.abort());
    await page.goto('./?probe');
    await untilLive(page);
    // The points are shown on a plain Earth; `has-picture` is kept for the Earth's own pictures.
    await expect(page.locator('html')).toHaveClass(/has-stage/);
    await expect(page.locator('html')).not.toHaveClass(/has-picture/);
  });

  test('WebGL: the words and the number stay, no label floats over nothing, and the page says so', async ({
    baseURL,
  }) => {
    // A Chrome of its own, started without a graphics processor and without 3D drawing.
    const plain = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--disable-gpu', '--disable-3d-apis'],
    });
    const page = await plain.newPage();
    await page.goto(new URL('./?probe', baseURL).href);
    await untilLive(page);
    const root = page.locator('html');
    await expect(root).toHaveClass(/no-picture/);
    await expect(root).not.toHaveClass(/has-picture/);
    await expect(root).not.toHaveClass(/has-stage/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
    // Still pictures of the globe stand in, and the small line says what they are and when they were made.
    await expect(page.locator('#rule')).toHaveText(
      /^A still picture, made \d{1,2} [A-Z][a-z]+ \d{4} at \d\d:\d\d, Penang time\. The numbers are computed now\.$/,
    );
    await expect(root).toHaveAttribute('data-render', 'still');
    await expect(page.locator('#pin-place')).toHaveCSS('opacity', '0');
    await expect(page.locator('#pin-ring')).toHaveCSS('opacity', '0');
    expect((await probe(page)).picture).toBe(false);
    await plain.close();
  });
});

test('the ring’s label comes up with the picture, not ahead of it', async ({ page }) => {
  await page.goto('./?probe');
  await expect(page.locator('html')).toHaveClass(/has-stage/, { timeout: 30_000 });
  // Read at once: the label is still fading in, by the same rule as the place label.
  const early = await page.evaluate(() => ({
    ring: getComputedStyle(document.querySelector('#pin-ring') as Element).transitionDuration,
    place: getComputedStyle(document.querySelector('#pin-place') as Element).transitionDuration,
    labelsIn: document.documentElement.classList.contains('labels-in'),
  }));
  expect(early.labelsIn).toBe(false);
  expect(early.ring).toBe(early.place);
  expect(early.ring).not.toBe('0s');
  // Afterwards it follows the scroll with no delay.
  await expect(page.locator('html')).toHaveClass(/labels-in/, { timeout: 10_000 });
  await expect(page.locator('#pin-ring')).toHaveCSS('transition-duration', '0s');
});
