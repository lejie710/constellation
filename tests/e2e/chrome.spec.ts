/**
 * The page's own furniture, in Chrome: the name, the marker of places and
 * their addresses, and the foot: "How we know it is right" in three lines,
 * the link to the method page, the credit and the device's line.
 *
 * The page exposes what it knows of itself as `window.__constellationProbe`
 * only when its address carries `?probe`.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  creditLine,
  CREDITS_ANCHOR,
  CREDITS_LINK_WORDS,
  METHOD_HEADING,
  METHOD_PAGE,
} from '../../src/core/foot-words.ts';
import { PAGE_PLACES, PLACES_LABEL, type PlaceKey } from '../../src/core/page-places.ts';
import { formatCount, formatUtcDate } from '../../src/core/phrases.ts';
import { PROOF_HEADING, proofSummary, type ProofFigures } from '../../src/core/proof-words.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

/**
 * The places this page has: the fifth, Ask, exists once the page has the section of the
 * questions, which is read here from the page's own source.
 */
const HAS_ASK = readFileSync(resolve(ROOT, 'index.html'), 'utf8').includes(' id="ask"');
const PLACES_HERE: readonly PlaceKey[] = PAGE_PLACES.map((place) => place.key).filter(
  (key) => key !== 'ask' || HAS_ASK,
);

/** A place is reached when the page rests within this many pixels of it. */
const AT_PLACE_PX = 2;

interface ChromeView {
  current: PlaceKey | null;
  targetsPx: Partial<Record<PlaceKey, number>>;
  held: boolean;
}
interface ProbeView {
  live: boolean;
  problems: string[];
  story: { ready: boolean; caught: boolean; numbers: { drawn: number } | null };
  chrome: ChromeView | null;
}
type Probed = Window & { __constellationProbe?: ProbeView };

const chromeOf = (page: Page): Promise<ChromeView> =>
  page.evaluate(() => {
    const chrome = (window as Probed).__constellationProbe?.chrome;
    if (!chrome) throw new Error('The page has no marker of places');
    return { current: chrome.current, targetsPx: { ...chrome.targetsPx }, held: chrome.held };
  });

const untilReady = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => (window as Probed).__constellationProbe?.story.ready === true,
    null,
    { timeout: 60_000 },
  );
};

const untilFoot = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => {
      const foot = document.getElementById('foot');
      return foot !== null && !foot.hidden && foot.querySelector('#foot-device')?.textContent;
    },
    null,
    { timeout: 60_000 },
  );
};

/** Scrolls the page and waits until the picture has caught up and the marker says `place`. */
const scrollToPlace = async (page: Page, positionPx: number, place: PlaceKey): Promise<void> => {
  await page.evaluate((y) => {
    window.scrollTo(0, y);
  }, positionPx);
  await page.waitForFunction(
    (expected) => (window as Probed).__constellationProbe?.chrome?.current === expected,
    place,
  );
};

const untilAt = async (page: Page, positionPx: number): Promise<void> => {
  await page.waitForFunction(
    ([y, within]) => Math.abs(window.scrollY - (y ?? 0)) <= (within ?? 0),
    [positionPx, AT_PLACE_PX],
    { timeout: 20_000 },
  );
};

const current = (page: Page): Promise<string | null> =>
  page.evaluate(
    () =>
      document.querySelector<HTMLAnchorElement>('#places a[aria-current]')?.dataset.place ?? null,
  );

test.describe('the marker of places', () => {
  test('is a navigation landmark with a label, built from the list of places, each a real link with its own address', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilReady(page);
    const nav = page.getByRole('navigation', { name: PLACES_LABEL });
    await expect(nav).toBeVisible();
    const shown = await nav.locator('li:not([hidden]) a').evaluateAll((links) =>
      links.map((link) => ({
        name: link.textContent,
        href: link.getAttribute('href'),
      })),
    );
    // The fifth place appears with the section of the questions; until then there are four.
    const expected = PAGE_PLACES.filter((place) => PLACES_HERE.includes(place.key));
    expect(shown).toEqual(expected.map((place) => ({ name: place.name, href: `#${place.key}` })));
    expect(await current(page)).toBe('now');
    await expect(nav.locator('a[aria-current]')).toHaveAttribute('aria-current', 'location');
  });

  test('shows its names when the pointer is on it and when the keyboard is, and not otherwise', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilReady(page);
    const name = page.locator('#places a[data-place="whose"] span');
    await expect(name).toHaveCSS('opacity', '0');
    await page.hover('#places');
    await expect(name).toHaveCSS('opacity', '1');
    await page.mouse.move(200, 400);
    await expect(name).toHaveCSS('opacity', '0');
    await page.locator('#places a[data-place="how"]').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(name).toHaveCSS('opacity', '1');
  });

  test('is reached by Tab after the name, place by place in the page’s order', async ({ page }) => {
    await page.goto('./?probe');
    await untilReady(page);
    const focused = (): Promise<string> =>
      page.evaluate(() => {
        const active = document.activeElement;
        return active instanceof HTMLAnchorElement
          ? (active.dataset.place ?? active.id)
          : (active?.tagName ?? '');
      });
    await page.keyboard.press('Tab');
    expect(await focused()).toBe('wordmark');
    for (const place of PLACES_HERE) {
      await page.keyboard.press('Tab');
      expect(await focused()).toBe(place);
    }
  });

  test('the foot’s two links take focus only while the foot is on screen', async ({ page }) => {
    await page.goto('./?probe');
    await untilReady(page);
    await untilFoot(page);
    // From the top: the name, the places, and then nothing of the foot. The page does not move.
    for (let press = 0; press < 3 + PLACES_HERE.length; press++) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => document.activeElement?.closest('#foot') != null),
        `press ${String(press + 1)}`,
      ).toBe(false);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    }
    // Nor can a script or a reader's tool put the focus there from here.
    expect(
      await page.evaluate(() => {
        document.getElementById('method-link')?.focus();
        return document.activeElement?.id ?? '';
      }),
    ).not.toBe('method-link');
    // At the page's end they take it, one after the other.
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await expect(page.locator('#credit')).toHaveCSS('opacity', '0');
    await page.locator('#method-link').focus();
    await expect(page.locator('#method-link')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#foot-credit a')).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/method\.html#credits$/);
  });

  test('follows the scroll, and the address follows it without adding to the history', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilReady(page);
    // A page opened without a place in its address keeps it bare until the reader moves.
    expect(await page.evaluate(() => window.location.hash)).toBe('');
    const before = await page.evaluate(() => window.history.length);
    const { targetsPx } = await chromeOf(page);
    for (const place of [...PLACES_HERE.slice(1), 'now'] as const) {
      await scrollToPlace(page, targetsPx[place] ?? -1, place);
      expect(await current(page)).toBe(place);
      await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`#${place}`);
    }
    expect(await page.evaluate(() => window.history.length)).toBe(before);
    expect(await page.evaluate(() => window.location.search)).toBe('?probe');
  });

  test('a press on a near place scrolls there, and on a far one arrives there too', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilReady(page);
    const { targetsPx } = await chromeOf(page);
    await page.hover('#places');
    await page.click('#places a[data-place="whose"]');
    await untilAt(page, targetsPx.whose ?? -1);
    expect(await current(page)).toBe('whose');
    expect(await page.evaluate(() => window.location.hash)).toBe('#whose');
    // The dashboard is many windows away: the page goes dark for a moment and comes back there.
    await page.click('#places a[data-place="overhead"]');
    await untilAt(page, targetsPx.overhead ?? -1);
    await expect.poll(() => current(page)).toBe('overhead');
    await expect(page.locator('#veil')).not.toHaveClass(/is-on/);
    // The name is the way back to the top.
    await page.click('#wordmark');
    await untilAt(page, 0);
    await expect.poll(() => current(page)).toBe('now');
  });

  test('with reduced motion a press is a cut', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./?probe');
    await untilReady(page);
    const { targetsPx } = await chromeOf(page);
    await page.click('#places a[data-place="how"]', { force: true });
    expect(
      Math.abs((await page.evaluate(() => window.scrollY)) - (targetsPx.how ?? -1)),
    ).toBeLessThanOrEqual(AT_PLACE_PX);
  });
});

test.describe('an address with a place in it', () => {
  for (const place of PLACES_HERE) {
    test(`#${place} opens the page at that place and keeps the address`, async ({ page }) => {
      await page.goto(`./?probe#${place}`);
      await untilReady(page);
      const { targetsPx } = await chromeOf(page);
      await untilAt(page, targetsPx[place] ?? -1);
      await expect.poll(() => current(page)).toBe(place);
      expect(await page.evaluate(() => window.location.hash)).toBe(`#${place}`);
      const problems = await page.evaluate(
        () => (window as Probed).__constellationProbe?.problems ?? [],
      );
      expect(problems).toEqual([]);
    });
  }

  test('lets go of the place as soon as the reader moves', async ({ page }) => {
    await page.goto('./?probe#whose');
    await untilReady(page);
    const { targetsPx } = await chromeOf(page);
    await untilAt(page, targetsPx.whose ?? -1);
    await page.mouse.move(600, 400);
    await page.mouse.wheel(0, -2000);
    await untilAt(page, 0);
    await expect.poll(() => current(page)).toBe('now');
  });

  test('an address that names no place opens at the top and stays as it is', async ({ page }) => {
    await page.goto('./?probe#nowhere');
    await untilReady(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await page.evaluate(() => window.location.hash)).toBe('#nowhere');
  });

  test('the direct address of the dashboard keeps working, with the story’s places as links to the story', async ({
    page,
  }) => {
    await page.goto('./?view=dashboard&probe#overhead');
    await page.waitForFunction(() => document.getElementById('dash')?.hidden === false, null, {
      timeout: 60_000,
    });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect.poll(() => current(page)).toBe('overhead');
    expect(await page.evaluate(() => window.location.search)).toBe('?view=dashboard&probe');
    const links = await page
      .locator('#places li:not([hidden]) a')
      .evaluateAll((all) =>
        all.map((link) => [(link as HTMLAnchorElement).dataset.place, link.getAttribute('href')]),
      );
    const path = await page.evaluate(() => window.location.pathname);
    expect(links.slice(0, 4)).toEqual([
      ['now', `${path}#now`],
      ['whose', `${path}#whose`],
      ['how', `${path}#how`],
      ['overhead', '#overhead'],
    ]);
    await expect(page.locator('#wordmark')).toHaveAttribute('href', '#overhead');
  });
});

test.describe('how we know it is right', () => {
  const figures = readJson('src/generated/proof.json') as ProofFigures;

  test('ends the main page with three lines, each a figure and one sentence, from the evidence files', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    await expect(page.locator('#foot-title')).toHaveText(PROOF_HEADING);
    const items = page.locator('#proof .proof__line');
    const lines = proofSummary(figures);
    await expect(items).toHaveCount(3);
    for (const [index, line] of lines.entries()) {
      await expect(items.nth(index).locator('.proof__figure')).toHaveText(line.figure);
      await expect(items.nth(index).locator('.proof__words')).toHaveText(line.sentence);
      // Read as it is written: one sentence, the figure first.
      await expect(items.nth(index).locator('p')).toHaveText(`${line.figure} ${line.sentence}`);
    }

    // The same figures, read here from the evidence files themselves.
    const cases = readJson('evidence/orbit-model/cases.json') as {
      site_code_path: { totals: { cases: number; passed: number; missedCases: number[] } };
    };
    const { totals } = cases.site_code_path;
    const orbit = (await items.nth(0).locator('p').textContent()) ?? '';
    expect(orbit).toContain(
      `${String(totals.passed)} of ${String(totals.cases)} published test cases of the orbit model pass`,
    );
    const missed = totals.missedCases.length;
    if (missed > 0) {
      expect(orbit).toContain(`; ${String(missed)} ${missed === 1 ? 'is a miss' : 'are misses'}.`);
    } else expect(orbit).not.toContain('miss');

    const station = (await items.nth(1).locator('p').textContent()) ?? '';
    const counted = figures.station.days.filter((day) => day.counted);
    let largest = 0;
    for (const day of counted) {
      const record = readJson(`evidence/station/${day.date}.json`) as {
        computation: { samples: { difference_km: number }[] };
      };
      largest = Math.max(largest, ...record.computation.samples.map((s) => s.difference_km));
    }
    const summary = readFileSync(resolve(ROOT, 'evidence/station/summary.md'), 'utf8');
    // The summary's own statement changes its words once every day is counted.
    if (counted.length < 3) {
      expect(summary).toContain(`${String(counted.length)} of 3 days collected`);
    } else {
      expect(summary).toMatch(
        new RegExp(
          `\\*\\*${String(counted.length)} days and \\d+ samples collected; (MISS|PASS): `,
        ),
      );
    }
    expect(station.startsWith(`${String(counted.length)} of 3 days of comparison`)).toBe(true);
    expect(station).toContain('NASA’s published trajectory');
    if (counted.length < 3) expect(station).toContain('so far, not complete');
    else expect(station).not.toContain('not complete');
    if (counted.length > 0) {
      expect(station).toContain(`largest difference ${largest.toFixed(1)} km`);
    }

    const repeat = readJson('evidence/pipeline/repeatability.json') as {
      differences_between_runs: number;
    };
    const accounting = readJson('evidence/pipeline/accounting.json') as {
      element_sets: { unaccounted: number; catalogue: { unaccounted: number } };
    };
    const pipeline = (await items.nth(2).locator('p').textContent()) ?? '';
    const unaccounted =
      accounting.element_sets.unaccounted + accounting.element_sets.catalogue.unaccounted;
    expect(unaccounted).toBe(0);
    expect(repeat.differences_between_runs).toBe(0);
    expect(pipeline).toBe('0 rows unaccounted for; the pipeline gives identical output twice.');
  });

  test('then one link to the method page, the short credit and what this device is showing', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    const link = page.locator('#method-link');
    await expect(link).toHaveText(METHOD_HEADING);
    await expect(link).toHaveAttribute('href', METHOD_PAGE);

    // The credit states the day of the data in use: the snapshot's, on a page that has fetched nothing.
    const meta = readJson('data/snapshot/meta.json') as { elements_retrieved_utc: string };
    const dataDay = formatUtcDate(Date.parse(meta.elements_retrieved_utc));
    const credit = page.locator('#foot-credit');
    await expect(credit).toHaveText(`${creditLine(dataDay)} ${CREDITS_LINK_WORDS}`);
    await expect(credit).toContainText('CelesTrak');
    await expect(credit).toContainText('NASA Earth Observatory');
    await expect(credit.locator('a')).toHaveAttribute('href', `${METHOD_PAGE}#${CREDITS_ANCHOR}`);

    // Everything else has left the main page: two links, and no evidence file named.
    await expect(page.locator('#foot a')).toHaveCount(2);
    await expect(page.locator('#foot code')).toHaveCount(0);
    await expect(page.locator('#foot h3')).toHaveCount(0);

    // The device's line counts the same objects as the story, the second they are counted.
    await expect
      .poll(async () => {
        const drawn = await page.evaluate(
          () => (window as Probed).__constellationProbe?.story.numbers?.drawn ?? -1,
        );
        const text = (await page.locator('#foot-device').textContent()) ?? '';
        return text.includes(`all ${formatCount(drawn)} objects with a position are drawn`);
      })
      .toBe(true);
    await expect(page.locator('#foot-device')).toContainText('This device is showing');
    // The last line stands apart under a hairline.
    const device = await page.locator('#foot-device').evaluate((line) => {
      const style = getComputedStyle(line);
      return {
        ruleAbovePx: parseFloat(style.borderTopWidth),
        roomAbovePx: parseFloat(style.paddingTop),
      };
    });
    expect(device.ruleAbovePx).toBe(1);
    expect(device.roomAbovePx).toBeGreaterThanOrEqual(8);
  });

  test('the link opens the method page, and its name leads back', async ({ page }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await page.locator('#method-link').click();
    await page.waitForURL(/\/method\.html$/);
    await expect(page.locator('h1')).toHaveText(METHOD_HEADING);
    await page.locator('#wordmark').click();
    await page.waitForURL((url) => !url.pathname.endsWith(METHOD_PAGE));
    await expect(page.locator('#s1')).toBeVisible();
  });

  test('the credit’s link opens the method page at its credits', async ({ page }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await page.locator('#foot-credit a').click();
    await page.waitForURL(/\/method\.html#credits$/);
    await expect(page.locator('#credits-title')).toBeInViewport();
  });
});

test.describe('the foot', () => {
  test('is the page’s last screen: one window after the questions, its words clear of the name', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    await expect(page.locator('#credit')).toHaveCSS('opacity', '1');
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    // The picture is only a ground here: the fixed credit and the pinned labels step out.
    await expect(page.locator('#credit')).toHaveCSS('opacity', '0');
    await expect(page.locator('#pin-place')).toHaveCSS('opacity', '0');
    const end = await page.evaluate(() => {
      const foot = document.getElementById('foot');
      const box = (id: string): DOMRect | undefined =>
        document.getElementById(id)?.getBoundingClientRect();
      return {
        footHeight: foot?.offsetHeight ?? 0,
        footBottom: (foot?.offsetTop ?? 0) + (foot?.offsetHeight ?? 0),
        pageHeight: document.documentElement.scrollHeight,
        window: window.innerHeight,
        titleTop: box('foot-title')?.top ?? -1,
        deviceBottom: box('foot-device')?.bottom ?? -1,
        nameBottom: box('wordmark')?.bottom ?? -1,
      };
    });
    // The page ends with the foot, and the foot is one window tall: nothing of the questions is left above it.
    expect(end.footBottom).toBe(end.pageHeight);
    expect(end.footHeight).toBe(end.window);
    // All of it is on screen at the page's end, under the name's row.
    expect(end.titleTop).toBeGreaterThan(end.nameBottom + 40);
    expect(end.deviceBottom).toBeLessThan(end.window);
    await expect(page.locator('#chrome')).not.toHaveClass(/is-reading/);
    // The foot belongs to the last place of the page.
    expect(await current(page)).toBe(HAS_ASK ? 'ask' : 'overhead');
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await expect(page.locator('#credit')).toHaveCSS('opacity', '1');
  });
});

test('scrolling on below the dashboard leaves it: what was picked is let go, and it is there again on the way back', async ({
  page,
}) => {
  interface DashView {
    active: boolean;
    picked: unknown;
  }
  const dash = (): Promise<DashView | null> =>
    page.evaluate(() => {
      const seen = (window as unknown as { __constellationProbe?: { dash: DashView | null } })
        .__constellationProbe?.dash;
      return seen ? { active: seen.active, picked: seen.picked } : null;
    });
  await page.goto('./?probe#overhead');
  await untilFoot(page);
  await expect.poll(async () => (await dash())?.active, { timeout: 60_000 }).toBe(true);
  // Something to hold on to: the first shortcut's object, picked and followed.
  await page.locator('#dash button', { hasText: 'Hubble' }).click();
  await expect.poll(async () => (await dash())?.picked ?? null).not.toBeNull();
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect.poll(async () => (await dash())?.active).toBe(false);
  expect((await dash())?.picked ?? null).toBeNull();
  const { targetsPx } = await chromeOf(page);
  await page.evaluate((y) => {
    window.scrollTo(0, y);
  }, targetsPx.overhead ?? 0);
  await expect.poll(async () => (await dash())?.active).toBe(true);
  expect((await dash())?.picked ?? null).toBeNull();
});

test('the page’s furniture asks for nothing before the first points', async ({ page }) => {
  const before: string[] = [];
  let live = false;
  page.on('request', (request) => {
    if (!live) before.push(new URL(request.url()).pathname);
  });
  await page.exposeFunction('__firstPoints', () => {
    live = true;
  });
  await page.addInitScript(() => {
    const wait = (): void => {
      if (document.documentElement.classList.contains('is-live')) {
        (window as unknown as { __firstPoints: () => void }).__firstPoints();
      } else requestAnimationFrame(wait);
    };
    requestAnimationFrame(wait);
  });
  await page.goto('./?probe');
  await untilReady(page);
  await untilFoot(page);
  expect(live).toBe(true);
  // One style sheet and one script for the page, and the orbit worker: the marker and the foot add none.
  expect(before.filter((path) => path.endsWith('.css'))).toHaveLength(1);
  expect(before.filter((path) => /\/assets\/index-[^/]+\.js$/.test(path))).toHaveLength(1);
  expect(
    before.filter((path) => path.endsWith('.js') && !/\/assets\/(index|propagate)/.test(path)),
  ).toEqual([]);
  // Nothing of the foot or of the method page, no icon picture, no link-preview picture and no manifest.
  for (const path of before) {
    expect(path).not.toMatch(/foot-|\.png$|manifest|proof|method/);
  }
});

/**
 * The layout, as the settled design has it at three window sizes: the gap
 * between the name's drawing and the first sentence's box in pixels.
 */
const DESIGNS = [
  { width: 1440, height: 900, nameToSentencePx: 24 },
  { width: 1280, height: 720, nameToSentencePx: 19 },
  { width: 1920, height: 1080, nameToSentencePx: 29 },
] as const;
/** The name's letters are set at this size: 1.3 percent of the window's width, between 17 and 24 pixels. */
const nameSizePx = (width: number): number => Math.min(24, Math.max(17, 0.013 * width));
/** The page's left and right margin: 4.4 percent of the window's width, between 28 and 84 pixels. */
const edgePx = (width: number): number => Math.min(84, Math.max(28, 0.044 * width));

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  height: number;
}
const boxOf = (page: Page, selector: string): Promise<Box> =>
  page.locator(selector).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      height: rect.height,
    };
  });
const boxesOf = (page: Page, selector: string): Promise<Box[]> =>
  page.locator(selector).evaluateAll((all) =>
    all.map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        height: rect.height,
      };
    }),
  );

for (const design of DESIGNS) {
  test(`the name, the marker and the foot stand where the design puts them at ${String(design.width)} by ${String(design.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: design.width, height: design.height });
    await page.goto('./?probe');
    await untilFoot(page);
    const box = (selector: string): Promise<Box> => boxOf(page, selector);
    const edge = edgePx(design.width);

    // The name: on the sentence's left edge, in the top margin, its drawing 0.9 of its type size tall.
    const name = await box('#wordmark');
    const drawing = await box('#wordmark svg');
    const sentence = await box('#s1');
    expect(Math.abs(name.left - edge)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(drawing.height - 0.9 * nameSizePx(design.width))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(sentence.top - drawing.bottom - design.nameToSentencePx)).toBeLessThanOrEqual(
      1.5,
    );
    await expect(page.locator('#wordmark')).toHaveCSS('color', 'rgba(244, 238, 227, 0.8)');

    // The marker: on the right edge, centred on the window's height, one row of 26 pixels a place.
    const nav = await box('#places');
    const rows = await page.locator('#places li:not([hidden])').count();
    expect(Math.abs(nav.right - design.width)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(nav.top + nav.height / 2 - design.height / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(nav.height - 26 * rows)).toBeLessThanOrEqual(0.5);
    // The current place's mark is the longer one.
    const marks = await page
      .locator('#places li:not([hidden]) i')
      .evaluateAll((all) => all.map((mark) => Math.round(mark.getBoundingClientRect().width)));
    expect(marks[0]).toBe(24);
    expect(new Set(marks.slice(1))).toEqual(new Set([11]));

    // The foot, at the page's end: its title and three lines on the page's left edge, one under
    // another; the figures in a column of their own, so the three sentences begin on one edge.
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const title = await box('#foot-title');
    expect(Math.abs(title.left - edge)).toBeLessThanOrEqual(0.5);
    await expect(page.locator('#foot-title')).toHaveCSS('font-family', /Newsreader/);
    const lines = await boxesOf(page, '#proof .proof__line');
    expect(lines).toHaveLength(3);
    for (const [index, line] of lines.entries()) {
      expect(Math.abs(line.left - edge)).toBeLessThanOrEqual(0.5);
      expect(line.top).toBeGreaterThanOrEqual(
        index === 0 ? title.bottom : (lines[index - 1]?.bottom ?? 0) - 0.5,
      );
    }
    const figures = await boxesOf(page, '#proof .proof__figure');
    const words = await boxesOf(page, '#proof .proof__words');
    expect(new Set(figures.map((each) => Math.round(each.left)))).toEqual(
      new Set([Math.round(edge)]),
    );
    expect(new Set(words.map((each) => Math.round(each.left))).size).toBe(1);
    for (const [index, figure] of figures.entries()) {
      // A figure and its sentence share a row, the sentence to the figure's right.
      expect(words[index]?.left ?? 0).toBeGreaterThan(figure.right);
      expect(words[index]?.top ?? 0).toBeLessThan(figure.bottom);
    }
    // No cards: a line has no ground and no frame but the hairline above it.
    const dress = await page
      .locator('#proof .proof__line')
      .first()
      .evaluate((line) => {
        const style = getComputedStyle(line);
        return {
          ground: style.backgroundColor,
          ruleAbovePx: parseFloat(style.borderTopWidth),
          radius: style.borderTopLeftRadius,
          sides: parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth),
        };
      });
    expect(dress).toEqual({ ground: 'rgba(0, 0, 0, 0)', ruleAbovePx: 1, radius: '0px', sides: 0 });
    // The figure is the serif of the sentences; the words are reading text: 14 pixels or more, regular weight.
    await expect(page.locator('#proof .proof__figure').first()).toHaveCSS(
      'font-family',
      /Newsreader/,
    );
    const sentenceWords = page.locator('#proof .proof__words').first();
    await expect(sentenceWords).toHaveCSS('font-weight', '400');
    expect(
      parseFloat(await sentenceWords.evaluate((element) => getComputedStyle(element).fontSize)),
    ).toBeGreaterThanOrEqual(14);
    // The whole foot is on screen at the page's end, in this order, and nothing is wider than the window.
    const link = await box('#method-link');
    const credit = await box('#foot-credit');
    const device = await box('#foot-device');
    expect(link.top).toBeGreaterThan(lines[2]?.bottom ?? Infinity);
    expect(credit.top).toBeGreaterThan(link.bottom);
    expect(device.top).toBeGreaterThanOrEqual(credit.bottom);
    expect(device.bottom).toBeLessThan(design.height);
    expect(title.top).toBeGreaterThan(name.bottom);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}

test('at a phone’s width the foot is one column: each figure above its sentence, the link a finger’s target', async ({
  page,
}) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto('./?probe');
  await untilFoot(page);
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  /** The page's margin on a phone, `--edge` in `public/phone.css`. */
  const edge = 18;
  const title = await boxOf(page, '#foot-title');
  expect(Math.round(title.left)).toBe(edge);
  const figures = await boxesOf(page, '#proof .proof__figure');
  const words = await boxesOf(page, '#proof .proof__words');
  expect(figures).toHaveLength(3);
  for (const [index, figure] of figures.entries()) {
    expect(Math.round(figure.left)).toBe(edge);
    expect(Math.round(words[index]?.left ?? -1)).toBe(edge);
    expect(words[index]?.top ?? 0).toBeGreaterThanOrEqual(figure.bottom);
    expect(words[index]?.right ?? Infinity).toBeLessThanOrEqual(430 - edge + 0.5);
  }
  const sentenceWords = page.locator('#proof .proof__words').first();
  expect(
    parseFloat(await sentenceWords.evaluate((element) => getComputedStyle(element).fontSize)),
  ).toBeGreaterThanOrEqual(14);
  const link = await boxOf(page, '#method-link');
  expect(link.height).toBeGreaterThanOrEqual(44);
  const device = await boxOf(page, '#foot-device');
  expect(
    parseFloat(
      await page.locator('#foot-device').evaluate((line) => getComputedStyle(line).fontSize),
    ),
  ).toBeGreaterThanOrEqual(13);
  // The page ends a short way after the device's line, and nothing is wider than the window.
  const end = await page.evaluate(() => ({
    bottom: document.documentElement.scrollHeight - window.scrollY,
    fits: document.documentElement.scrollWidth <= window.innerWidth,
  }));
  expect(end.bottom - device.bottom).toBeLessThan(80);
  expect(end.bottom - device.bottom).toBeGreaterThan(8);
  expect(end.fits).toBe(true);
});
