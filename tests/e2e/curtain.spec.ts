/**
 * The opening curtain of the built site, in Chrome: a dark ground with the
 * name, a progress line and one line of words over the first screen, from the
 * first paint until the points are ready or 4 seconds have passed.
 *
 * What is held here: it covers the sentence without changing the page under
 * it, it never traps a visitor, it is not put up where a visit does not begin
 * at the first screen, and its words say only what the page has been told.
 */
import { chromium, expect, test, type Page } from '@playwright/test';
import {
  CURTAIN_CAP_MS,
  CURTAIN_FIRST_LINE,
  CURTAIN_NO_FLASH_MS,
} from '../../src/core/curtain-words.ts';
import { roundedThousands } from '../../src/core/phrases.ts';

const LIVE_SENTENCE = /^\s*Right\s+now,\s+[\d,]+\s+objects\s+are\s+above\s+Penang\.\s*$/;
const WAITING_SENTENCE = /^\s*Right\s+now,\s+objects\s+are\s+above\s+Penang\.\s*$/;
const RULE_LINE = 'The lit points are more than 10° above the horizon.';
const NO_OBJECTS_LINE = 'Their number could not be computed here. Reloading the page may help.';
const DATA_LINE = 'Reading the orbit data.';

/** What the page's own watcher has noted of the curtain, in milliseconds from the start of the visit. */
interface CurtainLog {
  /** When the curtain was put up, and whether anything of the page's body had been read by then. */
  upMs: number | null;
  bodyReadWhenUp: boolean | null;
  /** When it began to leave, and whether it was cut. */
  liftedMs: number | null;
  cut: boolean;
  /** When the points were ready. */
  liveMs: number | null;
  /** Whether the curtain was up at the browser's first paint. */
  upAtFirstPaint: boolean | null;
  /** Every line of words the curtain has carried, in order, and the progress line's shares. */
  lines: string[];
  shares: number[];
}

/** Runs in the page before anything else: notes what happens to the curtain and when. */
function watch(): void {
  const log: CurtainLog = {
    upMs: null,
    bodyReadWhenUp: null,
    liftedMs: null,
    cut: false,
    liveMs: null,
    upAtFirstPaint: null,
    lines: [],
    shares: [],
  };
  (window as unknown as { __curtainLog: CurtainLog }).__curtainLog = log;
  const note = (): void => {
    const root = document.documentElement as HTMLElement | null;
    if (root === null) return;
    // One reading of the clock for everything seen in this look: what the page did in one
    // task is noted at one moment.
    const now = performance.now();
    const has = (name: string): boolean => root.classList.contains(name);
    if (has('has-curtain') && log.upMs === null) {
      log.upMs = now;
      log.bodyReadWhenUp = document.body !== null;
    }
    if (has('curtain-lifted') && log.liftedMs === null) {
      log.liftedMs = now;
      log.cut = has('curtain-cut');
    }
    if (has('is-live') && log.liveMs === null) log.liveMs = now;
    // The line a screen reader is given: the one span of the words that is not on its way out.
    const said = [...document.querySelectorAll('#curtain-words > span:not([aria-hidden])')];
    const line = said.map((each) => (each.textContent ?? '').trim()).join(' | ');
    if (line !== '' && log.lines[log.lines.length - 1] !== line) log.lines.push(line);
    const fill = document.getElementById('curtain-fill');
    const share = Number(/scaleX\(([\d.]+)\)/.exec(fill?.style.transform ?? '')?.[1] ?? Number.NaN);
    if (!Number.isNaN(share) && log.shares[log.shares.length - 1] !== share) log.shares.push(share);
  };
  new MutationObserver(note).observe(document, {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
  new PerformanceObserver((list) => {
    if (list.getEntries().some((entry) => entry.name === 'first-paint')) {
      log.upAtFirstPaint ??= document.documentElement.classList.contains('has-curtain');
    }
  }).observe({ type: 'paint', buffered: true });
}

const log = (page: Page): Promise<CurtainLog> =>
  page.evaluate(() => ({
    ...(window as unknown as { __curtainLog: CurtainLog }).__curtainLog,
  }));

interface Cover {
  /** The ground's computed style: whether it exists, how opaque it is, whether it is visible. */
  ground: boolean;
  opacity: number;
  visible: boolean;
  /** What a pointer on the sentence would touch: the curtain, or the page under it. */
  touched: 'curtain' | 'page';
  /** Whether the curtain's own block is laid out. */
  block: boolean;
}

const cover = (page: Page): Promise<Cover> =>
  page.evaluate(() => {
    const ground = getComputedStyle(document.documentElement, '::before');
    const sentence = document.getElementById('s1')?.getBoundingClientRect();
    const at =
      sentence === undefined
        ? null
        : document.elementFromPoint(sentence.left + 20, sentence.top + sentence.height / 2);
    return {
      ground: ground.content !== 'none',
      opacity: Number(ground.opacity),
      visible: ground.visibility !== 'hidden',
      touched:
        at === document.documentElement || at?.closest('#curtain') != null ? 'curtain' : 'page',
      block:
        getComputedStyle(document.getElementById('curtain') ?? document.body).display !== 'none',
    };
  });

/** Holds back every request that matches until the returned function is called. */
const hold = async (page: Page, pattern: string): Promise<() => void> => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route(pattern, async (route) => {
    await held;
    await route.continue();
  });
  return release;
};

/**
 * Takes the cap out of the way, for a test that is about something else. Three pages load at
 * once here, and the points can then take longer than 4 seconds; a test of what the curtain
 * does before its cap would fail for that alone. The cap has its own tests, which keep it.
 * The cap is two things, the first script's timer and the moment the style sheet's animations
 * begin: the timer is not set, and the moment is named an hour away before that script runs.
 */
const withoutCap = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const real = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, ms?: number, ...rest: unknown[]) =>
      String(handler).includes('curtain-lifted')
        ? 0
        : real(handler, ms, ...rest)) as typeof window.setTimeout;
    new MutationObserver((_, observer) => {
      const root = document.documentElement as HTMLElement | null;
      if (root === null) return;
      root.style.setProperty('--curtain-lifts', '3600000ms');
      observer.disconnect();
    }).observe(document, { childList: true });
  });
};

const untilLive = async (page: Page): Promise<void> => {
  await expect(page.locator('html')).toHaveClass(/is-live/, { timeout: 60_000 });
};
const untilLifted = async (page: Page): Promise<void> => {
  await expect(page.locator('html')).toHaveClass(/curtain-lifted/, { timeout: 60_000 });
};
/** The curtain has gone altogether: its fade has ended, and nothing of it is laid over the page. */
const untilGone = async (page: Page): Promise<void> => {
  await expect
    .poll(async () => {
      const now = await cover(page);
      return now.ground && now.visible;
    })
    .toBe(false);
  await expect(page.locator('#curtain')).toBeHidden();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(watch);
});

test('the curtain is up from the first paint and covers the sentence, which a screen reader still gets', async ({
  page,
}) => {
  const release = await hold(page, '**/data/elements.orbit.txt');
  await withoutCap(page);
  await page.goto('./?probe');
  const root = page.locator('html');
  await expect(root).toHaveClass(/has-curtain/);

  // The name as the header draws it, with its amber point, the line, and the first words.
  const curtain = page.locator('#curtain');
  await expect(curtain).toBeVisible();
  await expect(curtain.locator('.curtain__name svg')).toBeVisible();
  expect(await curtain.locator('.curtain__name svg').innerHTML()).toBe(
    await page.locator('#wordmark svg').innerHTML(),
  );
  await expect(curtain.locator('.curtain__track')).toBeVisible();
  const words = page.locator('#curtain-words');
  await expect(words).toHaveAttribute('role', 'status');
  expect((await log(page)).lines[0]).toBe(CURTAIN_FIRST_LINE);

  // It was put up before anything of the body was read, and was there at the first paint.
  const noted = await log(page);
  expect(noted.bodyReadWhenUp).toBe(false);
  await expect.poll(async () => (await log(page)).upAtFirstPaint).toBe(true);

  // The dark ground is over the whole window: a pointer on the sentence touches the curtain.
  const now = await cover(page);
  expect(now).toMatchObject({ ground: true, visible: true, touched: 'curtain', block: true });
  expect(now.opacity).toBeGreaterThan(0.99);
  const inside = await page.evaluate(() => ({
    x: 0,
    y: 0,
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  }));
  expect(await curtain.boundingBox()).toEqual(inside);
  // The name stands at the middle of the window, the line under it as wide as the name.
  const name = await curtain.locator('.curtain__name svg').boundingBox();
  const track = await curtain.locator('.curtain__track').boundingBox();
  expect(Math.abs((name?.x ?? 0) + (name?.width ?? 0) / 2 - inside.width / 2)).toBeLessThan(1);
  expect(track?.width).toBeCloseTo(name?.width ?? 0, 0);
  expect(track?.y ?? 0).toBeGreaterThan((name?.y ?? 0) + (name?.height ?? 0));

  // Under it the page is whole: the heading, its waiting number, the small line.
  const sentence = page.getByRole('heading', { level: 1 });
  await expect(sentence).toHaveText(WAITING_SENTENCE);
  await expect(page.locator('#count')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#rule')).toHaveText(RULE_LINE);
  await expect(page.locator('main')).not.toHaveAttribute('aria-hidden');
  expect(await page.locator('main').evaluate((main) => (main as HTMLElement).inert)).toBe(false);
  // Nothing of the curtain takes the keyboard.
  expect(await curtain.locator('a, button, [tabindex]').count()).toBe(0);

  release();
  await untilLive(page);
});

test('the curtain lifts when the points are ready, with its line full, and leaves the page as it is', async ({
  page,
}) => {
  await withoutCap(page);
  await page.goto('./?probe');
  await untilLive(page);
  await untilLifted(page);
  const noted = await log(page);
  // It lifts with the points, not after a wait of its own.
  expect(noted.liftedMs ?? 0).toBeGreaterThanOrEqual(noted.liveMs ?? Infinity);
  expect((noted.liftedMs ?? 0) - (noted.liveMs ?? 0)).toBeLessThan(100);
  expect(noted.cut).toBe(false);
  expect(noted.shares[noted.shares.length - 1]).toBe(1);

  await untilGone(page);
  expect((await cover(page)).touched).toBe('page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
  await expect(page.locator('#count')).not.toHaveAttribute('aria-busy');
  // Once gone it says nothing more to a screen reader and takes no pointer.
  await expect(page.getByRole('status').and(page.locator('#curtain-words'))).toHaveCount(0);
  await page.locator('#wordmark').click({ trial: true });
});

test('the curtain lifts at its cap when the points are held back, and the page under it is as it was', async ({
  page,
}) => {
  const release = await hold(page, '**/data/elements.orbit.txt');
  await page.goto('./?probe');
  await untilLifted(page);
  const noted = await log(page);
  expect(noted.liveMs).toBeNull();
  // 4 seconds from the start of the visit, not from when the curtain was put up.
  expect(noted.liftedMs ?? 0).toBeGreaterThanOrEqual(CURTAIN_CAP_MS - 5);
  expect(noted.liftedMs ?? Infinity).toBeLessThan(CURTAIN_CAP_MS + 1500);
  expect(noted.cut).toBe(false);
  // The line was never full: the work it stands for was not done.
  expect(Math.max(...noted.shares)).toBeLessThan(1);
  expect(noted.lines[noted.lines.length - 1]).toBe(DATA_LINE);

  await untilGone(page);
  // The page as it stands today while it waits: the sentence with its number's place held
  // open, the small line, the Earth.
  expect((await cover(page)).touched).toBe('page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(WAITING_SENTENCE);
  await expect(page.locator('#count')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#rule')).toHaveText(RULE_LINE);
  await expect(page.locator('html')).toHaveClass(/has-picture/);
  await expect(page.locator('html')).not.toHaveClass(/is-live/);

  release();
  await untilLive(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
});

test('the fade at the cap is the browser’s own: it needs no timer and no script of the page', async ({
  page,
}) => {
  // The first script's timer is never set and the page's script never arrives: what is left
  // is the style sheet's animations, which a busy page cannot hold back.
  await page.addInitScript(() => {
    const real = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, ms?: number, ...rest: unknown[]) =>
      String(handler).includes('curtain-lifted')
        ? 0
        : real(handler, ms, ...rest)) as typeof window.setTimeout;
  });
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('./');
  await expect(page.locator('#curtain')).toBeVisible();
  expect((await cover(page)).opacity).toBeGreaterThan(0.99);
  // Each animation counts from the start of the visit, and begins at the cap: the name, the
  // line and the words first, then the ground, each hidden when its fade has ended.
  await expect
    .poll(() =>
      page.evaluate(() =>
        document
          .getAnimations()
          .map((each) => [
            (each as CSSAnimation).animationName,
            each.startTime,
            each.effect?.getComputedTiming().delay,
          ])
          .filter(([name]) => String(name).startsWith('curtain-'))
          .sort((a, b) => Number(a[2]) - Number(b[2])),
      ),
    )
    .toEqual([
      ['curtain-rise', 0, CURTAIN_CAP_MS],
      ['curtain-fade', 0, CURTAIN_CAP_MS + 120],
      ['curtain-gone', 0, CURTAIN_CAP_MS + 140],
      ['curtain-gone', 0, CURTAIN_CAP_MS + 500],
    ]);
  await expect
    .poll(
      async () => {
        const now = await cover(page);
        return now.ground && now.visible;
      },
      { timeout: 15_000 },
    )
    .toBe(false);
  const goneMs = await page.evaluate(() => performance.now());
  expect(goneMs).toBeGreaterThanOrEqual(CURTAIN_CAP_MS + 500);
  expect(goneMs).toBeLessThan(CURTAIN_CAP_MS + 500 + 1500);
  await expect(page.locator('#curtain')).toBeHidden();
  await expect(page.locator('html')).not.toHaveClass(/curtain-lifted/);
  expect((await cover(page)).touched).toBe('page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(WAITING_SENTENCE);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the curtain is never shown', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('#without-script')).toBeVisible();
    await expect(page.locator('html')).not.toHaveClass(/has-curtain/);
    await expect(page.locator('#curtain')).toBeHidden();
    await expect(page.locator('#curtain')).toHaveCSS('display', 'none');
  });
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the curtain neither fades nor moves: it is simply removed', async ({ page }) => {
    const release = await hold(page, '**/data/elements.orbit.txt');
    await withoutCap(page);
    await page.goto('./?probe');
    await expect(page.locator('html')).toHaveClass(/has-curtain/);
    await expect(page.locator('#curtain-words')).toContainText(DATA_LINE, { timeout: 30_000 });
    // Words change in place, and nothing of the curtain is set to move.
    await expect(page.locator('#curtain-words > span')).toHaveCount(1);
    expect(
      await page.evaluate(() => ({
        ground: getComputedStyle(document.documentElement, '::before').animationDuration,
        block: getComputedStyle(document.querySelector('.curtain__in') ?? document.body)
          .animationDuration,
        fill: getComputedStyle(document.getElementById('curtain-fill') ?? document.body)
          .transitionDuration,
        // The lift's own animations are there, as steps that take no time: none of them lasts.
        moving: document.getAnimations().filter((each) => {
          const target = (each.effect as KeyframeEffect | null)?.target ?? null;
          const lasts = Number(each.effect?.getComputedTiming().duration ?? 0) > 0;
          return (
            lasts && (target === document.documentElement || target?.closest('#curtain') != null)
          );
        }).length,
      })),
    ).toEqual({ ground: '0s', block: '0s', fill: '0s', moving: 0 });

    release();
    await untilLive(page);
    // Gone in the same moment the points are ready: no fade is left to run.
    const now = await cover(page);
    expect(now).toMatchObject({ ground: false, block: false, touched: 'page' });
    expect((await log(page)).cut).toBe(true);
  });

  test('at its cap too, it is removed with no fade', async ({ page }) => {
    await hold(page, '**/data/elements.orbit.txt');
    await page.goto('./?probe');
    await untilLifted(page);
    expect((await log(page)).liftedMs ?? 0).toBeGreaterThanOrEqual(CURTAIN_CAP_MS - 5);
    // Hidden in the next picture the browser draws, with nothing between.
    await expect.poll(async () => (await cover(page)).visible).toBe(false);
    const now = await cover(page);
    expect(now.opacity).toBe(0);
    expect(now.touched).toBe('page');
    await expect(page.locator('#curtain')).toBeHidden();
  });
});

test.describe('a visit on which the points are ready very soon', () => {
  test('a repeat visit: a curtain that stood too briefly to be read never fades', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilLive(page);
    // The second visit has every file in the browser's cache.
    await page.reload();
    await untilLive(page);
    await untilLifted(page);
    const noted = await log(page);
    const stoodMs = (noted.liftedMs ?? 0) - (noted.upMs ?? 0);
    expect(noted.cut).toBe(stoodMs < CURTAIN_NO_FLASH_MS);
    await untilGone(page);
  });

  test('ready inside the threshold: the curtain is cut, with no full line and no fade', async ({
    page,
  }) => {
    // No machine here has its points ready within the threshold, so the page's clock is made
    // to run at a hundredth of its speed: by that clock the points are ready a few
    // milliseconds after the curtain went up.
    await page.addInitScript(() => {
      const real = performance.now.bind(performance);
      performance.now = () => real() / 100;
    });
    await withoutCap(page);
    await page.goto('./?probe');
    await untilLive(page);
    const now = await cover(page);
    expect(now).toMatchObject({ ground: false, block: false, touched: 'page' });
    const noted = await log(page);
    expect(noted.cut).toBe(true);
    expect((noted.liftedMs ?? Infinity) - (noted.upMs ?? 0)).toBeLessThan(CURTAIN_NO_FLASH_MS);
    expect(Math.max(...noted.shares)).toBeLessThan(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
  });
});

test.describe('the curtain never traps a visitor', () => {
  test('the element sets do not arrive: it lifts at once and the page’s own words are seen', async ({
    page,
  }) => {
    await page.route('**/data/elements.orbit.txt', (route) => route.abort());
    // With no cap, only the page's own word that it has nothing more to wait for lifts it.
    await withoutCap(page);
    await page.goto('./?probe');
    await expect(page.locator('html')).toHaveClass(/no-objects/, { timeout: 30_000 });
    await expect(page.locator('html')).toHaveClass(/curtain-lifted/, { timeout: 1000 });
    const noted = await log(page);
    expect(noted.liveMs).toBeNull();
    expect(Math.max(...noted.shares)).toBeLessThan(1);
    await untilGone(page);
    expect((await cover(page)).touched).toBe('page');
    await expect(page.locator('#rule')).toHaveText(NO_OBJECTS_LINE);
  });

  test('the orbit worker’s script does not arrive: the same', async ({ page }) => {
    await page.route('**/assets/propagate.worker-*.js', (route) => route.abort());
    await withoutCap(page);
    await page.goto('./?probe');
    await expect(page.locator('html')).toHaveClass(/no-objects/, { timeout: 30_000 });
    await expect(page.locator('html')).toHaveClass(/curtain-lifted/, { timeout: 1000 });
    await untilGone(page);
    await expect(page.locator('#rule')).toHaveText(NO_OBJECTS_LINE);
  });

  test('the page’s script does not arrive: it comes down at its cap by itself', async ({
    page,
  }) => {
    await page.route('**/assets/index-*.js', (route) => route.abort());
    await page.goto('./');
    await expect(page.locator('html')).toHaveClass(/has-curtain/);
    await untilLifted(page);
    const noted = await log(page);
    expect(noted.liftedMs ?? 0).toBeGreaterThanOrEqual(CURTAIN_CAP_MS - 5);
    expect(noted.lines).toEqual([CURTAIN_FIRST_LINE]);
    expect(noted.shares).toEqual([]);
    await untilGone(page);
    expect((await cover(page)).touched).toBe('page');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(WAITING_SENTENCE);
  });

  test('the small pictures of the Earth do not arrive: the words move on, and it lifts with the points', async ({
    page,
  }) => {
    await page.route('**/earth/*.jpg', (route) => route.abort());
    await withoutCap(page);
    await page.goto('./?probe');
    await untilLive(page);
    await untilGone(page);
    const noted = await log(page);
    expect(noted.lines.slice(0, 2)).toEqual([CURTAIN_FIRST_LINE, DATA_LINE]);
    await expect(page.locator('html')).not.toHaveClass(/has-picture/);
  });

  test('the still pictures: it never waits for a picture of the Earth, and lifts with the number', async ({
    page,
  }) => {
    const release = await hold(page, '**/data/elements.orbit.txt');
    const pictures = Promise.all([
      page.waitForResponse('**/earth/day-1024.jpg'),
      page.waitForResponse('**/earth/night-1024.jpg'),
    ]);
    await withoutCap(page);
    await page.goto('./?probe&picture=still');
    await expect(page.locator('html')).toHaveClass(/has-curtain/);
    // No moving picture is drawn, so there are four steps and not five: the small pictures of
    // the Earth, which are fetched all the same, add none when they have arrived.
    await pictures;
    await expect(page.locator('#curtain-words')).toContainText(DATA_LINE);
    await page.waitForTimeout(300);
    expect((await log(page)).shares).toEqual([0.25]);
    release();
    await untilLive(page);
    await untilGone(page);
    const noted = await log(page);
    expect(noted.shares).toEqual([0.25, 0.5, 0.75, 1]);
    expect(noted.lines[1]).toBe(DATA_LINE);
    await expect(page.locator('html')).toHaveClass(/no-picture/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
    expect((await cover(page)).touched).toBe('page');
  });

  test('a curtain that fails is taken down, and the page computes its objects all the same', async ({
    page,
  }) => {
    // The call the curtain changes its words with is made to fail.
    await page.addInitScript(() => {
      Element.prototype.animate = () => {
        throw new Error('animate is not available');
      };
    });
    await withoutCap(page);
    await page.goto('./?probe');
    await untilLive(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
    await expect(page.locator('html')).toHaveClass(/has-stage/);
    await expect(page.locator('html')).toHaveClass(/has-picture/);
    await expect(page.locator('html')).not.toHaveClass(/no-objects/);
    await expect(page.locator('#rule')).toHaveText(RULE_LINE);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __constellationProbe: { problems: string[] } })
            .__constellationProbe.problems,
      ),
    ).toEqual([]);
    // The curtain itself is simply gone.
    const noted = await log(page);
    expect(noted.cut).toBe(true);
    expect(noted.liftedMs ?? Infinity).toBeLessThan(noted.liveMs ?? 0);
    expect(await cover(page)).toMatchObject({ ground: false, block: false, touched: 'page' });
  });

  test('the keyboard is moved into the page before the page’s script has arrived: the page is shown at once', async ({
    page,
  }) => {
    const release = await hold(page, '**/assets/index-*.js');
    await withoutCap(page);
    await page.goto('./?probe', { waitUntil: 'commit' });
    await expect(page.locator('#curtain')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.locator('#wordmark')).toBeFocused();
    // The script is still held: the first script of the page has lifted the curtain.
    await expect(page.locator('html')).toHaveClass(/curtain-lifted/, { timeout: 1000 });
    await untilGone(page);
    expect((await cover(page)).touched).toBe('page');
    expect((await log(page)).shares).toEqual([]);

    release();
    await untilLive(page);
    // The script, once it has arrived, puts nothing back over the page.
    const noted = await log(page);
    expect(noted.shares).toEqual([]);
    expect(noted.lines).toEqual([CURTAIN_FIRST_LINE]);
    expect(await cover(page)).toMatchObject({ visible: false, touched: 'page' });
    await expect(page.locator('#wordmark')).toBeFocused();
  });

  test('the page is scrolled before its script has arrived: the same', async ({ page }) => {
    const release = await hold(page, '**/assets/index-*.js');
    await withoutCap(page);
    await page.goto('./?probe', { waitUntil: 'commit' });
    await expect(page.locator('#curtain')).toBeVisible();
    await page.mouse.wheel(0, 400);
    await expect(page.locator('html')).toHaveClass(/curtain-lifted/, { timeout: 1000 });
    await untilGone(page);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    release();
    await untilLive(page);
    expect(await cover(page)).toMatchObject({ visible: false, touched: 'page' });
  });

  test('a visitor who scrolls away from the first screen is shown the page at once', async ({
    page,
  }) => {
    const release = await hold(page, '**/data/elements.orbit.txt');
    await withoutCap(page);
    await page.goto('./?probe');
    await expect(page.locator('#curtain-words')).toContainText(DATA_LINE, { timeout: 30_000 });
    expect((await log(page)).liftedMs).toBeNull();
    await page.mouse.wheel(0, 400);
    await untilLifted(page);
    await untilGone(page);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    release();
  });

  test('a visitor who moves the keyboard into the page is shown what has the focus', async ({
    page,
  }) => {
    const release = await hold(page, '**/data/elements.orbit.txt');
    await withoutCap(page);
    await page.goto('./?probe');
    await expect(page.locator('#curtain-words')).toContainText(DATA_LINE, { timeout: 30_000 });
    await page.keyboard.press('Tab');
    await expect(page.locator('#wordmark')).toBeFocused();
    await untilLifted(page);
    await untilGone(page);
    release();
  });
});

test.describe('where a visit does not begin at the first screen', () => {
  for (const [what, address] of [
    ['the dashboard’s own address', './?probe&view=dashboard'],
    ['an address that names the questions', './?probe#ask'],
    ['an address that names the second stop', './?probe#whose'],
  ] as const) {
    test(`${what}: no curtain is put up`, async ({ page }) => {
      await page.goto(address);
      await untilLive(page);
      const noted = await log(page);
      expect(noted.upMs).toBeNull();
      expect(noted.upAtFirstPaint).toBe(false);
      expect(await cover(page)).toMatchObject({ ground: false, block: false });
    });
  }

  test('the method page has no curtain', async ({ page }) => {
    await page.goto('./method.html');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.locator('#curtain, .curtain').count()).toBe(0);
    await expect(page.locator('html')).not.toHaveClass(/has-curtain/);
  });
});

test.describe('a reload of a page that was left away from its top', () => {
  test('scrolled a little within the first screen: no curtain is put up, so none is painted and cut', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilLive(page);
    await untilGone(page);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    // Still the first screen's address: nothing in it says the page is not at its top.
    expect(new URL(page.url()).hash).toBe('');

    await page.reload();
    await untilLive(page);
    const noted = await log(page);
    expect(noted.upMs).toBeNull();
    expect(noted.upAtFirstPaint).toBe(false);
    expect(noted.liftedMs).toBeNull();
    expect(await cover(page)).toMatchObject({ ground: false, block: false, touched: 'page' });
    // The browser has brought the visitor back to where they were.
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    // Back at the top, the next reload begins at the first screen again, under its curtain.
    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect
      .poll(() =>
        page.evaluate(() => (history.state as { curtainAway?: boolean } | null)?.curtainAway),
      )
      .toBe(false);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/has-curtain/);
    expect((await log(page)).upMs).not.toBeNull();
    await untilLive(page);
  });
});

test.describe('where a visit does begin at the first screen', () => {
  for (const [what, address] of [
    ['an address that names the first screen', './?probe#now'],
    ['the lighter picture', './?probe&picture=lighter'],
    ['an ordinary visit, with no probe', './'],
  ] as const) {
    test(`${what}: the curtain is put up and lifts with the points`, async ({ page }) => {
      await withoutCap(page);
      await page.goto(address);
      await expect(page.locator('html')).toHaveClass(/has-curtain/);
      await untilLive(page);
      await untilGone(page);
      const noted = await log(page);
      expect(noted.upAtFirstPaint).toBe(true);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
  }
});

test.describe('the words and the line follow what the page has been told', () => {
  test('each stage is said once, in order, and the number is the number that was read', async ({
    page,
  }) => {
    await withoutCap(page);
    await page.goto('./?probe');
    await untilLive(page);
    const objects = await page.evaluate(
      () =>
        (window as unknown as { __constellationProbe: { objects: number } }).__constellationProbe
          .objects,
    );
    const noted = await log(page);
    expect(noted.lines).toEqual([
      CURTAIN_FIRST_LINE,
      DATA_LINE,
      `Computing where about ${roundedThousands(objects)} objects are this second.`,
    ]);
    // The line fills by whole steps of five, never goes back, and is full at the end.
    expect(noted.shares[0]).toBe(0.2);
    expect(noted.shares[noted.shares.length - 1]).toBe(1);
    expect([...noted.shares].sort((a, b) => a - b)).toEqual(noted.shares);
    for (const share of noted.shares) expect([0.2, 0.4, 0.6, 0.8, 1]).toContain(share);
  });

  test('the words do not move on while the picture of the Earth is held back', async ({ page }) => {
    const releaseEarth = await hold(page, '**/earth/*-1024.jpg');
    const releaseData = await hold(page, '**/data/elements.orbit.txt');
    // The page has not finished loading while its pictures are held, so the visit is not waited for.
    await withoutCap(page);
    await page.goto('./?probe', { waitUntil: 'commit' });
    // The page's script has arrived: one step of five.
    await expect.poll(async () => (await log(page)).shares).toEqual([0.2]);
    expect((await log(page)).lines).toEqual([CURTAIN_FIRST_LINE]);

    releaseEarth();
    await expect(page.locator('html')).toHaveClass(/has-picture/, { timeout: 30_000 });
    await expect.poll(async () => (await log(page)).lines).toEqual([CURTAIN_FIRST_LINE, DATA_LINE]);
    expect((await log(page)).shares).toEqual([0.2, 0.4]);
    // One line is given to a screen reader at a time.
    await expect(page.locator('#curtain-words > span:not([aria-hidden])')).toHaveCount(1);

    releaseData();
    await untilLive(page);
    // The file, its reading and the points each end in their own turn: a step of the line each.
    expect((await log(page)).shares).toEqual([0.2, 0.4, 0.6, 0.8, 1]);
  });
});

test.describe('with forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('the progress line is still drawn: its track and its fill are not the ground’s colour', async ({
    page,
  }) => {
    const release = await hold(page, '**/data/elements.orbit.txt');
    await withoutCap(page);
    await page.goto('./?probe');
    await expect(page.locator('#curtain-words')).toContainText(DATA_LINE, { timeout: 30_000 });
    const colours = await page.evaluate(() => {
      const of = (selector: string): string =>
        getComputedStyle(document.querySelector(selector) ?? document.body).backgroundColor;
      return {
        active: matchMedia('(forced-colors: active)').matches,
        ground: getComputedStyle(document.documentElement, '::before').backgroundColor,
        track: of('.curtain__track'),
        fill: of('.curtain__fill'),
      };
    });
    expect(colours.active).toBe(true);
    expect(colours.track).not.toBe(colours.ground);
    expect(colours.fill).not.toBe(colours.ground);
    expect(colours.fill).not.toBe(colours.track);
    for (const colour of [colours.track, colours.fill]) {
      expect(colour).toMatch(/^rgb\(/);
    }
    release();
    await untilLive(page);
  });
});

test.describe('where no moving picture can be drawn', () => {
  test('without WebGL the line has four steps too, and the curtain lifts with the number', async ({
    baseURL,
  }) => {
    // A Chrome of its own, started without a graphics processor and without 3D drawing.
    const plain = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--disable-gpu', '--disable-3d-apis'],
    });
    const page = await plain.newPage();
    await page.addInitScript(watch);
    await withoutCap(page);
    await page.goto(new URL('./?probe', baseURL).href);
    await expect(page.locator('html')).toHaveClass(/has-curtain/);
    await untilLive(page);
    await untilGone(page);
    await expect(page.locator('html')).toHaveClass(/no-picture/);
    const noted = await log(page);
    expect(noted.shares).toEqual([0.25, 0.5, 0.75, 1]);
    expect(noted.lines[1]).toBe(DATA_LINE);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LIVE_SENTENCE);
    await plain.close();
  });
});
