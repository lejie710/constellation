/**
 * The page's own furniture, in Chrome: the name, the marker of places and
 * their addresses, "How we know it is right" and the foot.
 *
 * The page exposes what it knows of itself as `window.__constellationProbe`
 * only when its address carries `?probe`.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { FOOT_HEADING, FOOT_ITEMS } from '../../src/core/foot-words.ts';
import { PAGE_PLACES, PLACES_LABEL, type PlaceKey } from '../../src/core/page-places.ts';
import { formatCount } from '../../src/core/phrases.ts';
import { PROOF_HEADING, proofLines, type ProofFigures } from '../../src/core/proof-words.ts';
import { PUBLISHED_AT } from '../../src/core/published.ts';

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
      return foot !== null && !foot.hidden && foot.querySelector('[data-f="drawn"]')?.textContent;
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

  test('prints the results of the evidence files, a miss as a miss and what is not complete as not complete', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    await expect(page.locator('#proof-title')).toHaveText(PROOF_HEADING);
    const items = page.locator('#proof .proof__item');
    const lines = proofLines(figures);
    await expect(items).toHaveCount(lines.length);
    for (const [index, line] of lines.entries()) {
      await expect(items.nth(index).locator('h3')).toHaveText(line.title);
      await expect(items.nth(index).locator('p')).toHaveText(line.text);
    }

    // The same figures, read here from the evidence files themselves.
    const cases = readJson('evidence/orbit-model/cases.json') as {
      site_code_path: { totals: { cases: number; passed: number; missedCases: number[] } };
    };
    const { totals } = cases.site_code_path;
    const orbit = (await items.nth(0).locator('p').textContent()) ?? '';
    expect(orbit).toContain(`${String(totals.passed)} of ${String(totals.cases)} came out within`);
    for (const missed of totals.missedCases) expect(orbit).toContain(String(missed));
    if (totals.missedCases.length > 0) expect(orbit).toMatch(/\bmiss(es)?\b/);

    const station = (await items.nth(1).locator('p').textContent()) ?? '';
    const counted = figures.station.days.filter((day) => day.counted);
    let samples = 0;
    let largest = 0;
    for (const day of counted) {
      const record = readJson(`evidence/station/${day.date}.json`) as {
        computation: { samples: { difference_km: number }[] };
      };
      samples += record.computation.samples.length;
      largest = Math.max(largest, ...record.computation.samples.map((s) => s.difference_km));
    }
    const summary = readFileSync(resolve(ROOT, 'evidence/station/summary.md'), 'utf8');
    expect(summary).toContain(`${String(counted.length)} of 3 days collected`);
    if (counted.length < 3) {
      expect(station).toContain(`${String(counted.length)} of 3 days so far: not complete.`);
    }
    if (counted.length > 0) {
      expect(station).toContain(`${formatCount(samples)} samples`);
      expect(station).toContain(`the largest difference ${largest.toFixed(1)} km`);
    }
    expect(station).toContain('amended');

    const repeat = readJson('evidence/pipeline/repeatability.json') as {
      files_compared: number;
      differences_between_runs: number;
    };
    const accounting = readJson('evidence/pipeline/accounting.json') as {
      element_sets: { rows_read: number; rows_kept: number; unaccounted: number };
    };
    const pipeline = (await items.nth(2).locator('p').textContent()) ?? '';
    expect(repeat.differences_between_runs).toBe(0);
    expect(pipeline).toContain(`All ${String(repeat.files_compared)} of its output files`);
    expect(pipeline).toContain(
      `Of ${formatCount(accounting.element_sets.rows_read)} element sets read, ${formatCount(accounting.element_sets.rows_kept)} are kept`,
    );
    expect(accounting.element_sets.unaccounted).toBe(0);
    expect(pipeline).toContain('No row is unaccounted for.');
  });

  test('names each evidence file, as a link only once the repository has a public address', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    const paths = proofLines(figures).flatMap((line) => line.links.map((link) => link.path));
    if (PUBLISHED_AT.repositoryFilesUrl === null) {
      await expect(page.locator('#proof a')).toHaveCount(0);
      expect(await page.locator('#proof .proof__link code').allTextContents()).toEqual(paths);
    } else {
      const hrefs = await page
        .locator('#proof a.proof__link')
        .evaluateAll((all) => all.map((link) => link.getAttribute('href')));
      expect(hrefs).toEqual(paths.map((path) => `${PUBLISHED_AT.repositoryFilesUrl ?? ''}${path}`));
    }
  });
});

test.describe('the foot', () => {
  test('has every titled paragraph written, with the count the screens show this second', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    await expect(page.locator('#foot-title')).toHaveText(FOOT_HEADING);
    expect(await page.locator('#foot .foot__item h3').allTextContents()).toEqual(
      FOOT_ITEMS.map((item) => item.title),
    );
    for (const item of FOOT_ITEMS) {
      const text = (await page.locator(`#foot [data-f="${item.key}"]`).textContent()) ?? '';
      expect(text.length, item.key).toBeGreaterThan(40);
      expect(text, item.key).not.toMatch(/undefined|NaN/);
    }
    // The foot and the story count the same objects at the same instant.
    await expect
      .poll(async () => {
        const drawn = await page.evaluate(
          () => (window as Probed).__constellationProbe?.story.numbers?.drawn ?? -1,
        );
        const text = (await page.locator('#foot [data-f="drawn"]').textContent()) ?? '';
        return text.startsWith(`${formatCount(drawn)} objects are drawn`);
      })
      .toBe(true);
    await expect(page.locator('#foot-device')).toContainText('This device is showing');
    // The last line stands apart under a hairline, in the paragraphs' reading weight.
    const device = await page.locator('#foot-device').evaluate((line) => {
      const style = getComputedStyle(line);
      return {
        weight: style.fontWeight,
        ruleAbovePx: parseFloat(style.borderTopWidth),
        roomAbovePx: parseFloat(style.paddingTop),
      };
    });
    expect(device.weight).toBe('400');
    expect(device.ruleAbovePx).toBe(1);
    expect(device.roomAbovePx).toBeGreaterThanOrEqual(9);
  });

  test('covers the picture for reading: the credit and the pinned labels step out, and come back above it', async ({
    page,
  }) => {
    await page.goto('./?probe');
    await untilFoot(page);
    await expect(page.locator('#credit')).toHaveCSS('opacity', '1');
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await expect(page.locator('#credit')).toHaveCSS('opacity', '0');
    await expect(page.locator('#pin-place')).toHaveCSS('opacity', '0');
    await expect(page.locator('#chrome')).toHaveClass(/is-reading/);
    // The foot belongs to the last place of the page.
    expect(await current(page)).toBe(HAS_ASK ? 'ask' : 'overhead');
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await expect(page.locator('#credit')).toHaveCSS('opacity', '1');
    await expect(page.locator('#chrome')).not.toHaveClass(/is-reading/);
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
  // One style sheet and one script for the page, and the orbit worker: the marker, the proof and the foot add none.
  expect(before.filter((path) => path.endsWith('.css'))).toHaveLength(1);
  expect(before.filter((path) => /\/assets\/index-[^/]+\.js$/.test(path))).toHaveLength(1);
  expect(
    before.filter((path) => path.endsWith('.js') && !/\/assets\/(index|propagate)/.test(path)),
  ).toEqual([]);
  // Nothing of the foot, no icon picture, no link-preview picture and no manifest.
  for (const path of before) {
    expect(path).not.toMatch(/foot-|\.png$|manifest|proof/);
  }
});

/**
 * The layout, as the settled design has it at three window sizes: the gap
 * between the name's drawing and the first sentence's box in pixels, and the
 * columns of the foot's grid.
 */
const DESIGNS = [
  { width: 1440, height: 900, nameToSentencePx: 24, footColumns: 3 },
  { width: 1280, height: 720, nameToSentencePx: 19, footColumns: 3 },
  { width: 1920, height: 1080, nameToSentencePx: 29, footColumns: 4 },
] as const;
/** The name's letters are set at this size: 1.3 percent of the window's width, between 17 and 24 pixels. */
const nameSizePx = (width: number): number => Math.min(24, Math.max(17, 0.013 * width));
/** The page's left and right margin: 4.4 percent of the window's width, between 28 and 84 pixels. */
const edgePx = (width: number): number => Math.min(84, Math.max(28, 0.044 * width));

for (const design of DESIGNS) {
  test(`the name, the marker and the foot stand where the design puts them at ${String(design.width)} by ${String(design.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: design.width, height: design.height });
    await page.goto('./?probe');
    await untilFoot(page);
    const box = (
      selector: string,
    ): Promise<{ left: number; right: number; top: number; bottom: number; height: number }> =>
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

    // The proof: three lines side by side between the page's margins; the foot's grid under it.
    const proofTops = await page
      .locator('#proof .proof__item')
      .evaluateAll((all) => all.map((item) => Math.round(item.getBoundingClientRect().top)));
    expect(new Set(proofTops).size).toBe(1);
    const first = await box('#proof .proof__item:first-child');
    const last = await box('#proof .proof__item:last-child');
    expect(Math.abs(first.left - edge)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(design.width - last.right - edge)).toBeLessThanOrEqual(0.5);
    const itemLefts = await page
      .locator('#foot .foot__item')
      .evaluateAll((all) => all.map((item) => Math.round(item.getBoundingClientRect().left)));
    expect(new Set(itemLefts).size).toBe(design.footColumns);
    // Reading text: at least 14 pixels, regular weight; nothing wider than the window.
    const paragraph = page.locator('#foot .foot__item p').first();
    await expect(paragraph).toHaveCSS('font-weight', '400');
    expect(
      parseFloat(await paragraph.evaluate((element) => getComputedStyle(element).fontSize)),
    ).toBeGreaterThanOrEqual(14);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}
