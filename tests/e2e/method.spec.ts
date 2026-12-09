/**
 * The method page, in Chrome: plain text written when the site is built.
 * It asks for nothing of the globe, states the figures of the evidence
 * files, reads without JavaScript, and is laid out for a desk, a phone and
 * paper.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { METHOD_HEADING, METHOD_PAGE } from '../../src/core/foot-words.ts';
import {
  measureWords,
  METHOD_SECTIONS,
  RULE_ITEMS,
  ruleParagraphs,
  snapshotNote,
  utcDay,
  type MethodFigures,
} from '../../src/core/method-words.ts';
import { MIN_ELEVATION_DEG } from '../../src/core/observer-geometry.ts';
import { formatCount } from '../../src/core/phrases.ts';
import { PROOF_NOTE, proofLines, type ProofFigures } from '../../src/core/proof-words.ts';
import { PUBLISHED_AT } from '../../src/core/published.ts';
import type { SnapshotMeta } from '../../src/core/snapshot.ts';
import { dayText } from '../../src/core/story-words.ts';
import { TICKER_MIN_GAP_MS } from '../../src/core/ticker.ts';
import { HORIZON_RING } from '../../src/scene/constants.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));
const proof = readJson('src/generated/proof.json') as ProofFigures;
const method = readJson('src/generated/method.json') as MethodFigures;
const meta = readJson('data/snapshot/meta.json') as SnapshotMeta;
const ADDRESS = `./${METHOD_PAGE}`;

/** Every file under a folder of the repository, as paths with forward slashes, sorted. */
const filesUnder = (folder: string): string[] =>
  readdirSync(resolve(ROOT, folder), { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory() ? filesUnder(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
    )
    .sort();

/** What a page asked for and what went wrong on it. */
const watch = (page: Page): { paths: string[]; outside: string[]; errors: string[] } => {
  const seen = { paths: [] as string[], outside: [] as string[], errors: [] as string[] };
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname === '127.0.0.1') seen.paths.push(url.pathname);
    else if (url.protocol !== 'data:') seen.outside.push(request.url());
  });
  page.on('requestfailed', (request) => seen.errors.push(`failed: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) {
      seen.errors.push(`${String(response.status())}: ${response.url()}`);
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      seen.errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => seen.errors.push(error.message));
  return seen;
};

const textOf = async (page: Page, selector: string): Promise<string> =>
  ((await page.locator(selector).textContent()) ?? '').replace(/\s+/g, ' ').trim();

test.describe('the method page', () => {
  test('asks for its own text, one style sheet and its typefaces, and nothing of the globe', async ({
    page,
  }) => {
    const seen = watch(page);
    await page.goto(ADDRESS);
    await expect(page.locator('h1')).toHaveText(METHOD_HEADING);
    await page.evaluate(() => document.fonts.ready);
    // Scrolled to its end, so that anything asked for late is asked for.
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await page.waitForLoadState('networkidle');
    expect(seen.outside).toEqual([]);
    expect(seen.errors).toEqual([]);
    const kinds = seen.paths.map((path) => {
      if (path.endsWith(`/${METHOD_PAGE}`)) return 'page';
      if (/\/assets\/method-[^/]+\.css$/.test(path)) return 'style';
      if (/\/fonts\/[^/]+\.woff2$/.test(path)) return 'typeface';
      if (/\/favicon[^/]*\.(svg|png)$/.test(path)) return 'icon';
      return `other: ${path}`;
    });
    expect(kinds.filter((kind) => kind.startsWith('other'))).toEqual([]);
    expect(kinds.filter((kind) => kind === 'page')).toHaveLength(1);
    expect(kinds.filter((kind) => kind === 'style')).toHaveLength(1);
    // No script, no worker, no data, no picture of the Earth, no database.
    for (const path of seen.paths) {
      expect(path).not.toMatch(/\.js$|\.wasm$|worker|\/data\/|\/earth\/|\/stills\/|\.csv$|\.json$/);
    }
    expect(await page.evaluate(() => document.scripts.length)).toBe(0);
    expect(await page.evaluate(() => document.querySelectorAll('canvas').length)).toBe(0);
  });

  test('has a title, a description and link-preview tags of its own, and a picture only once the site has an address', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    await expect(page).toHaveTitle('Constellation | How These Numbers Are Counted');
    const tag = (selector: string): Promise<string | null> =>
      page.locator(selector).getAttribute('content');
    expect(await tag('meta[name="description"]')).toMatch(/^Every rule behind the numbers/);
    expect(await tag('meta[property="og:title"]')).toBe(
      'Constellation | How These Numbers Are Counted',
    );
    expect(await tag('meta[property="og:site_name"]')).toBe('Constellation');
    if (PUBLISHED_AT.siteUrl === null) {
      await expect(page.locator('meta[property="og:image"], meta[property="og:url"]')).toHaveCount(
        0,
      );
    } else {
      expect(await tag('meta[property="og:url"]')).toBe(`${PUBLISHED_AT.siteUrl}${METHOD_PAGE}`);
    }
  });

  test('begins with the name, which leads home, a title and a list of its five parts with their addresses', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    await expect(page.locator('#wordmark')).toHaveAttribute(
      'aria-label',
      'Constellation, to the main page',
    );
    const contents = page.getByRole('navigation', { name: 'On this page' });
    const links = await contents
      .locator('a')
      .evaluateAll((all) => all.map((link) => [link.textContent, link.getAttribute('href')]));
    expect(links).toEqual(METHOD_SECTIONS.map((part) => [part.title, `#${part.key}`]));
    for (const part of METHOD_SECTIONS) {
      await expect(page.locator(`section#${part.key} > h2`)).toHaveText(part.title);
    }
    // An address with a part in it opens there.
    await contents.locator('a[href="#credits"]').click();
    await expect(page).toHaveURL(/#credits$/);
    await expect(page.locator('#credits-title')).toBeInViewport();
    await page.locator('#wordmark').click();
    await page.waitForURL((url) => !url.pathname.endsWith(METHOD_PAGE));
    await expect(page.locator('#s1')).toBeVisible();
  });

  test('states the three subjects of the proof in full, with the figures of the evidence files', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    const lines = proofLines(proof);
    const ids = ['right-orbit', 'right-station', 'right-pipeline'];
    for (const [index, line] of lines.entries()) {
      await expect(page.locator(`#${ids[index] ?? ''} h3`)).toHaveText(line.title);
      expect(await textOf(page, `#${ids[index] ?? ''} > p`)).toBe(line.text);
      expect(
        await page.locator(`#${ids[index] ?? ''} .files code`).allTextContents(),
        line.title,
      ).toEqual(line.links.map((link) => link.path));
    }
    await expect(page.locator('#right .note')).toHaveText(PROOF_NOTE);

    // The same figures, read here from the evidence files themselves.
    const cases = readJson('evidence/orbit-model/cases.json') as {
      site_code_path: { totals: { cases: number; passed: number; missedCases: number[] } };
    };
    const { totals } = cases.site_code_path;
    const orbit = await textOf(page, '#right-orbit > p');
    expect(orbit).toContain(`${String(totals.passed)} of ${String(totals.cases)} came out within`);
    for (const missed of totals.missedCases) expect(orbit).toContain(String(missed));
    if (totals.missedCases.length > 0) expect(orbit).toMatch(/\bmiss(es)?\b/);

    const station = await textOf(page, '#right-station > p');
    const counted = proof.station.days.filter((day) => day.counted);
    let samples = 0;
    let largest = 0;
    for (const day of counted) {
      const record = readJson(`evidence/station/${day.date}.json`) as {
        computation: { samples: { difference_km: number }[] };
      };
      samples += record.computation.samples.length;
      largest = Math.max(largest, ...record.computation.samples.map((s) => s.difference_km));
    }
    if (counted.length < 3) {
      expect(station).toContain(`${String(counted.length)} of 3 days so far: not complete.`);
    } else {
      expect(station).toContain(`All ${String(counted.length)} days are in:`);
      expect(station).not.toContain('not complete');
    }
    if (counted.length > 0) {
      expect(station).toContain(`${formatCount(samples)} samples`);
      expect(station).toContain(`the largest difference ${largest.toFixed(1)} km`);
    }
    // The amendment and its cost: what was removed, what had been seen, and the age of NASA's file.
    expect(station).toContain('One condition of the rule was amended on');
    expect(station).toContain('it was removed after the first run gave no sample under it');
    expect(station).toContain('A comparison outside the measure had been seen by then');
    expect(station).toMatch(/The counted samples lie \d+ to \d+ hours after NASA’s file was made/);

    const repeat = readJson('evidence/pipeline/repeatability.json') as {
      files_compared: number;
      differences_between_runs: number;
    };
    const accounting = readJson('evidence/pipeline/accounting.json') as {
      element_sets: { rows_read: number; rows_kept: number; unaccounted: number };
    };
    const pipeline = await textOf(page, '#right-pipeline > p');
    expect(repeat.differences_between_runs).toBe(0);
    expect(pipeline).toContain(`All ${String(repeat.files_compared)} of its output files`);
    expect(pipeline).toContain(
      `Of ${formatCount(accounting.element_sets.rows_read)} element sets read, ${formatCount(accounting.element_sets.rows_kept)} are kept`,
    );
    expect(accounting.element_sets.unaccounted).toBe(0);
    expect(pipeline).toContain('No row is unaccounted for.');
  });

  test('states every rule, composed from the snapshot’s counts with their date', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    const dataDay = utcDay(method.snapshot.elementsRetrievedUtc);
    const catalogueDay = dayText(method.snapshot.catalogueThroughDay);
    await expect(page.locator('#snapshot-note')).toHaveText(snapshotNote(dataDay, catalogueDay));
    const rules = ruleParagraphs({
      counts: meta.counts,
      snapshot: method.snapshot,
      catalogueDay,
      lastLaunchDay: dayText(method.snapshot.lastLaunchDay),
      dataDay,
      minElevationDeg: MIN_ELEVATION_DEG,
      ringAltitudeKm: HORIZON_RING.altitudeKm,
      tickerMinGapMs: TICKER_MIN_GAP_MS,
      grid: proof.grid,
      database: method.database,
    });
    expect(await page.locator('#rules .item h3').allTextContents()).toEqual(
      RULE_ITEMS.map((rule) => rule.title),
    );
    for (const rule of RULE_ITEMS) {
      expect(await textOf(page, `#rule-${rule.key} > p`), rule.key).toBe(rules[rule.key]);
    }
    // The manifest's own figures, read here from the file.
    const drawn = await textOf(page, '#rule-drawn > p');
    expect(drawn).toContain(`holds ${formatCount(meta.counts.drawn)} objects`);
    expect(drawn).toContain(`lists ${formatCount(meta.counts.in_earth_orbit)} objects`);
    expect(await textOf(page, '#rule-location > p')).toContain(
      `${formatCount(meta.outputs['cities.csv']?.rows ?? -1)} places`,
    );
    // No count of this second is stated here, and the sentence that was taken out stays out.
    const all = await textOf(page, '#method');
    expect(all).not.toMatch(/above Penang now|have no computable position this second/);
    expect(all).not.toContain('There is no text box');
    expect(all).not.toMatch(/undefined|NaN/);
  });

  test('states what was measured with what it was measured on, a miss as a miss', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    const measured = measureWords(method);
    expect(await page.locator('#measured .item h3').allTextContents()).toEqual(
      measured.map((each) => each.title),
    );
    for (const each of measured) {
      const item = page.locator(`#measured-${each.key}`);
      expect(await textOf(page, `#measured-${each.key} > p:first-of-type`), each.key).toBe(
        each.text,
      );
      expect(await item.locator('.cases li').allTextContents()).toEqual(
        each.cases.map((one) => one.text),
      );
      await expect(item.locator('.cases li[data-miss]')).toHaveCount(
        each.cases.filter((one) => one.miss).length,
      );
      await expect(item.locator('p.on').first()).toHaveText(each.on);
      await expect(item.locator('.files code')).toHaveText(each.evidence);
    }

    // The same figures, read here from the evidence files themselves.
    const desk = readJson('evidence/frame-rate/desktop.json') as {
      passes: boolean;
      system: string;
      browser: string;
      runs: { cases: Record<string, { picturesPerSecond: number }> }[];
    };
    const lowest = Math.min(
      ...desk.runs.flatMap((run) => Object.values(run.cases).map((one) => one.picturesPerSecond)),
    );
    const frames = await textOf(page, '#measured-frames-desk');
    expect(frames).toContain(`The lowest case drew ${String(lowest)} pictures a second`);
    expect(frames).toContain(desk.passes ? 'Met in all' : 'A miss:');
    expect(frames).toContain(desk.system);
    expect(frames).toContain(desk.browser);

    const paint = readJson('evidence/first-paint/report.json') as {
      limits: { throttled: { earthMs: number; pointsMs: number } };
      cases: {
        throttled: boolean;
        curtainShownRuns: number;
        worstSentenceMs: number;
        worstEarthMs: number;
        worstPointsMs: number;
        worstPointsLiveMs: number;
      }[];
    };
    const lines = await page.locator('#measured-paint-desk .cases li').allTextContents();
    expect(lines).toHaveLength(paint.cases.length);
    for (const [index, each] of paint.cases.entries()) {
      const line = lines[index] ?? '';
      expect(line).toContain(`points moving after ${formatCount(each.worstPointsMs)} ms`);
      if (!each.throttled) {
        // Where the curtain was still up when the page was live, the line says when that was.
        expect(line.includes('under the opening curtain')).toBe(
          each.curtainShownRuns > 0 && each.worstPointsLiveMs < each.worstPointsMs,
        );
        continue;
      }
      // The sentence and the Earth share one limit, and each is judged in its own words.
      const judged = (ms: number, limit: number): string =>
        `${formatCount(ms)} ms (${ms > limit ? 'a miss' : 'within'})`;
      const { earthMs, pointsMs } = paint.limits.throttled;
      expect(line).toContain(
        `the sentence readable after ${judged(each.worstSentenceMs, earthMs)}`,
      );
      expect(line).toContain(`the Earth fully shown after ${judged(each.worstEarthMs, earthMs)}`);
      expect(line).toContain(`points moving after ${judged(each.worstPointsMs, pointsMs)}`);
      const miss =
        each.worstSentenceMs > earthMs ||
        each.worstEarthMs > earthMs ||
        each.worstPointsMs > pointsMs;
      expect(line.endsWith(miss ? 'a miss.' : 'within the limits.')).toBe(true);
    }
    // The measurement of the published site is pointed to, with whether it had the curtain.
    const live = readJson('evidence/first-paint/live.json') as {
      cases: { runs: { curtainShown?: boolean }[] }[];
    };
    const withCurtain = live.cases.some((each) => each.runs.some((run) => run.curtainShown));
    const localPaint = await textOf(page, '#measured-paint-desk');
    expect(localPaint).toContain('evidence/first-paint/live.md');
    expect(localPaint.includes('With the curtain it has not been measured.')).toBe(!withCurtain);
    expect(await textOf(page, '#measured-frames-phone')).toContain(
      'This is not a measurement on a phone',
    );
  });

  test('names every evidence file, as a link only once the repository has a public address', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    const onDisk = filesUnder('evidence');
    expect(onDisk.length).toBeGreaterThan(20);
    expect(await page.locator('#evidence .paths code').allTextContents()).toEqual(onDisk);
    const named = await page.locator('#method .files code, #credits code').allTextContents();
    for (const path of named) {
      expect(readFileSync(resolve(ROOT, path)).length, path).toBeGreaterThan(0);
    }
    if (PUBLISHED_AT.repositoryFilesUrl === null) {
      await expect(page.locator('#method a:has(code)')).toHaveCount(0);
    } else {
      const hrefs = await page
        .locator('#evidence .paths a')
        .evaluateAll((all) => all.map((link) => link.getAttribute('href')));
      expect(hrefs).toEqual(
        onDisk.map((path) => `${PUBLISHED_AT.repositoryFilesUrl ?? ''}${path}`),
      );
    }
  });

  test('credits every source with its terms and the days of its download, the libraries and the typefaces', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    const sources = readJson('data/raw/sources.json') as {
      publishers: Record<string, { terms: string }>;
    };
    const credits = await textOf(page, '#credits');
    for (const [publisher, { terms }] of Object.entries(sources.publishers)) {
      expect(credits).toContain(publisher);
      expect(credits).toContain(terms.replace(/\s+/g, ' '));
    }
    const packages = readJson('package.json') as { dependencies: Record<string, string> };
    for (const [name, version] of Object.entries(packages.dependencies)) {
      expect(credits).toContain(`${name} ${version}, `);
    }
    for (const typeface of ['Newsreader', 'Sofia Sans', 'Cascadia Mono']) {
      expect(credits).toContain(typeface);
    }
    expect(credits).toContain('SIL Open Font Licence 1.1');
    expect(credits).toContain('NASA does not endorse this site');
    expect(credits).toContain('No analytics, no cookies and no tracker.');
    expect(credits).toContain(
      `Orbit data downloaded ${utcDay(meta.elements_retrieved_utc)}; catalogue of ${dayText(method.snapshot.catalogueThroughDay)}.`,
    );
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the method page is all there: its text, its parts and their addresses', async ({
    page,
  }) => {
    await page.goto(ADDRESS);
    await expect(page.locator('h1')).toHaveText(METHOD_HEADING);
    await expect(page.locator('#rules .item')).toHaveCount(RULE_ITEMS.length);
    await expect(page.locator('#right .item')).toHaveCount(3);
    await expect(page.locator('#evidence .paths li')).toHaveCount(method.evidence.length);
    await expect(page.locator('#rule-drawn > p')).toContainText(
      `holds ${formatCount(meta.counts.drawn)} objects`,
    );
    await page.locator('nav.contents a[href="#measured"]').click();
    await expect(page).toHaveURL(/#measured$/);
    await expect(page.locator('#measured-title')).toBeInViewport();
  });

  test('the main page offers the method page under its one sentence', async ({ page }) => {
    await page.goto('./');
    const link = page.locator('#without-script-method');
    await expect(link).toBeVisible();
    await expect(link).toHaveText(METHOD_HEADING);
    await link.click();
    await page.waitForURL(/\/method\.html$/);
    await expect(page.locator('h1')).toHaveText(METHOD_HEADING);
  });
});

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}
const boxOf = (page: Page, selector: string): Promise<Box> =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      };
    });

/** The page's left and right margin: 4.4 percent of the window's width, between 28 and 84 pixels. */
const edgePx = (width: number): number => Math.min(84, Math.max(28, 0.044 * width));

/** How a paragraph is set: its type size, its lines and the average number of characters on a full line. */
const setting = (page: Page, selector: string): Promise<{ fontPx: number; perLine: number }> =>
  page
    .locator(selector)
    .first()
    .evaluate((paragraph) => {
      const style = getComputedStyle(paragraph);
      const lines = Math.round(
        paragraph.getBoundingClientRect().height / parseFloat(style.lineHeight),
      );
      const length = (paragraph.textContent ?? '').length;
      // The last line is on average half full.
      return { fontPx: parseFloat(style.fontSize), perLine: length / Math.max(1, lines - 0.5) };
    });

for (const size of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]) {
  test(`at ${String(size.width)} by ${String(size.height)} each part’s title stands beside its text, which is set to about 70 characters a line`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto(ADDRESS);
    await page.evaluate(() => document.fonts.ready);
    const edge = edgePx(size.width);
    // The name where the main page has it; the title under it on the same edge, in the serif.
    const name = await boxOf(page, '#wordmark');
    const title = await boxOf(page, 'h1');
    expect(Math.abs(name.left - edge)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(title.left - edge)).toBeLessThanOrEqual(0.5);
    expect(title.top).toBeGreaterThan(name.bottom + 24);
    await expect(page.locator('h1')).toHaveCSS('font-family', /Newsreader/);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(1, 2, 7)');
    // The contents in one row; the first part begins inside the first window.
    const links = await page
      .locator('nav.contents a')
      .evaluateAll((all) => all.map((link) => Math.round(link.getBoundingClientRect().top)));
    expect(new Set(links).size).toBe(1);
    // A part: its title on the page's edge, its text to the right of it, beginning on the same line.
    const partTitle = await boxOf(page, '#rules > h2');
    const first = await boxOf(page, '#rules > .note');
    expect(Math.abs(partTitle.left - edge)).toBeLessThanOrEqual(0.5);
    expect(first.left).toBeGreaterThan(partTitle.right);
    expect(Math.abs(first.top - partTitle.top)).toBeLessThan(24);
    const text = await boxOf(page, '#rule-drawn > p');
    expect(Math.abs(text.left - first.left)).toBeLessThanOrEqual(0.5);
    expect(text.right).toBeLessThanOrEqual(size.width - edge + 0.5);
    // Reading text: 16 pixels or more, about 70 characters a line.
    const set = await setting(page, '#rule-pick > p');
    expect(set.fontPx).toBeGreaterThanOrEqual(16);
    expect(set.perLine).toBeGreaterThan(58);
    expect(set.perLine).toBeLessThan(80);
    // Hairlines, no cards: a part has a rule above it and no ground of its own.
    const dress = await page.locator('#rules').evaluate((part) => {
      const style = getComputedStyle(part);
      const item = getComputedStyle(part.querySelector('.item') ?? part);
      return {
        ruleAbovePx: parseFloat(style.borderTopWidth),
        ground: item.backgroundColor,
        frame: parseFloat(item.borderLeftWidth) + parseFloat(item.borderTopWidth),
      };
    });
    expect(dress).toEqual({ ruleAbovePx: 1, ground: 'rgba(0, 0, 0, 0)', frame: 0 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}

test('at a phone’s width the method page is one column, its contents a finger’s targets', async ({
  page,
}) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto(ADDRESS);
  await page.evaluate(() => document.fonts.ready);
  /** The main page's margin on a phone, `--edge` in `public/phone.css`. */
  const edge = 18;
  const name = await boxOf(page, '#wordmark svg');
  expect(Math.round(name.left)).toBe(edge);
  expect(name.top).toBeGreaterThanOrEqual(12);
  const title = await boxOf(page, 'h1');
  expect(title.top).toBeGreaterThan(name.bottom + 16);
  // The contents: one under another, each row 44 pixels or more.
  const rows = await page.locator('nav.contents a').evaluateAll((all) =>
    all.map((link) => {
      const rect = link.getBoundingClientRect();
      return { top: Math.round(rect.top), height: rect.height, left: Math.round(rect.left) };
    }),
  );
  expect(rows).toHaveLength(METHOD_SECTIONS.length);
  for (const [index, row] of rows.entries()) {
    expect(row.height).toBeGreaterThanOrEqual(44);
    expect(row.left).toBe(edge);
    if (index > 0) expect(row.top).toBeGreaterThan(rows[index - 1]?.top ?? Infinity);
  }
  // A part's title above its text, both on the page's edge and inside it.
  const partTitle = await boxOf(page, '#rules > h2');
  const text = await boxOf(page, '#rule-drawn > p');
  expect(Math.round(partTitle.left)).toBe(edge);
  expect(Math.round(text.left)).toBe(edge);
  expect(text.top).toBeGreaterThan(partTitle.bottom);
  expect(text.right).toBeLessThanOrEqual(430 - edge + 0.5);
  const set = await setting(page, '#rule-pick > p');
  expect(set.fontPx).toBeGreaterThanOrEqual(16);
  expect(set.perLine).toBeLessThan(70);
  // A long file name breaks and does not push the page wider than the window.
  const paths = await page
    .locator('#evidence .paths li')
    .evaluateAll((all) => Math.max(...all.map((path) => path.getBoundingClientRect().right)));
  expect(paths).toBeLessThanOrEqual(430 - edge + 0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('on paper the method page is dark words on white, in one column, without its way back', async ({
  page,
}) => {
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.goto(ADDRESS);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('#rule-drawn > p')).toHaveCSS('color', 'rgb(34, 34, 34)');
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(0, 0, 0)');
  // A file's name is as dark as the words round it, not the screen's pale ink.
  await expect(page.locator('#right-orbit code').first()).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('footer.end')).toBeHidden();
  const partTitle = await boxOf(page, '#rules > h2');
  const text = await boxOf(page, '#rule-drawn > p');
  expect(text.top).toBeGreaterThan(partTitle.bottom);
  await expect(page.locator('#rules > h2')).toHaveCSS('position', 'static');
});
