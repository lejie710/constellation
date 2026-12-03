/**
 * "Ask the catalogue" on the built site, in Chrome.
 *
 * The page's answers cannot prove themselves. Each is compared here with the
 * answer the pipeline wrote with Python's SQLite from the same SQL text
 * (`data/snapshot/answers.json`), each sentence is composed again in Node
 * from that row, and the set of objects an answer lights is worked out again
 * from the snapshot's files.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  answerSentence,
  ASK_INVITATION,
  engineLine,
  firstRow,
  FURTHER_QUESTIONS,
  litLine,
  notAQueryLine,
  QUESTION_IDS,
  STORY_QUESTIONS,
  type AnswerValue,
  type QuestionId,
} from '../../src/core/answer-words.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const SNAPSHOT = resolve(ROOT, 'data/snapshot');
const read = (name: string): string => readFileSync(resolve(SNAPSHOT, name), 'utf8');
const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

interface PipelineAnswer {
  id: string;
  columns: string[];
  rows: AnswerValue[][];
  lights?: { objects: number; with_elements: number; numbers_sha256: string };
}
const ANSWERS = new Map(
  (JSON.parse(read('answers.json')) as { answers: PipelineAnswer[] }).answers.map((answer) => [
    answer.id,
    answer,
  ]),
);
const pipelineAnswer = (id: QuestionId): PipelineAnswer & { lights: object } => {
  const found = ANSWERS.get(id);
  if (found?.lights === undefined) throw new Error(`answers.json has no entry for ${id}`);
  return found as PipelineAnswer & { lights: object };
};
/** The catalogue numbers that have an element set: the objects the globe can draw. */
const WITH_ELEMENTS = new Set(
  read('drawn.csv')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => Number(line.split(',')[0])),
);
/** The questions whose answers do not depend on what is drawn this second. */
const FIXED: readonly QuestionId[] = [
  'junk_share',
  'largest_debris_cloud',
  'oldest_in_orbit',
  'this_year_up_and_down',
];

/** Files that belong to the questions: none may be asked for before the first points. */
const ASK_FILES = /\/assets\/(?:ask|open-catalogue-db|catalogue\.worker|sql-wasm)[^/]*$/;
const DATABASE_FILES = /\/assets\/(?:catalogue\.worker|sql-wasm)[^/]*$|\/data\/catalogue\.csv$/;

/**
 * Reading the globe for the junk's green at 1440 by 900. At rest no pixel
 * should be green; a handful is allowed for the Earth's own picture. With the
 * junk lit, more than twelve thousand points are drawn, about half of them on
 * the near side: far more green pixels than this floor.
 */
const GREEN_AT_REST_AT_MOST = 150;
const GREEN_WHEN_LIT_AT_LEAST = 3000;

interface Shown {
  id: QuestionId;
  sentence: string;
  line: string;
  columns: string[];
  rows: AnswerValue[][];
  lights: number[];
  litNoradIds: number[];
  noPosition: number;
  notDrawn: number[];
  elapsedMs: number;
}
interface AskView {
  ready: boolean;
  engine: string;
  version: string;
  catalogueRows: number;
  open: QuestionId | null;
  shown: Shown | null;
  show: number;
}
interface ProbeView {
  live: boolean;
  problems: string[];
  ask: AskView | null;
  story: {
    landmarksPx: number[];
    numbers: { working: number; starlink: number; since: number; sinceYear: number } | null;
  };
}
const probe = (page: Page): Promise<ProbeView> =>
  page.evaluate(
    () => (window as unknown as { __constellationProbe: ProbeView }).__constellationProbe,
  );

/** Opens the page and scrolls to where the section rests. */
async function openAsk(page: Page, address = './?probe'): Promise<void> {
  await page.goto(address);
  await expect.poll(async () => (await probe(page)).ask !== null, { timeout: 60_000 }).toBe(true);
  await page.evaluate(() => {
    const section = document.getElementById('ask');
    const mark = document.getElementById('m-ask1');
    if (section === null || mark === null) throw new Error('The page has no section of questions');
    window.scrollTo(0, section.offsetTop + mark.offsetTop);
  });
  await expect.poll(async () => (await probe(page)).ask?.show, { timeout: 60_000 }).toBe(1);
}

/** Presses a question and waits for its answer. */
async function ask(page: Page, id: QuestionId): Promise<Shown> {
  await page.click(`.ask__q[data-q="${id}"]`);
  await expect
    .poll(async () => (await probe(page)).ask?.shown?.id ?? null, { timeout: 60_000 })
    .toBe(id);
  const shown = (await probe(page)).ask?.shown;
  if (shown === null || shown === undefined) throw new Error('The answer went away');
  return shown;
}

test.describe('Ask the catalogue', () => {
  test('nothing of the questions is asked for before the first points, and the database only when the section is reached', async ({
    page,
  }) => {
    // Two waits of up to a minute each: the test's own limit covers both.
    test.setTimeout(180_000);
    const asked: string[] = [];
    /** For each request of the section's own files: whether the first points were already drawn. */
    const own: Promise<{ url: string; live: boolean }>[] = [];
    page.on('request', (request) => {
      const url = request.url();
      asked.push(url);
      if (ASK_FILES.test(url) || DATABASE_FILES.test(url)) {
        own.push(
          page.evaluate(
            (address) => ({
              url: address,
              live: document.documentElement.classList.contains('is-live'),
            }),
            url,
          ),
        );
      }
    });
    await page.goto('./?probe');
    // The section's script arrives after the first picture; the database's files do not, yet.
    await expect.poll(async () => (await probe(page)).ask !== null, { timeout: 60_000 }).toBe(true);
    await page.waitForTimeout(1500);
    expect(asked.filter((url) => DATABASE_FILES.test(url))).toEqual([]);
    expect((await probe(page)).ask?.ready).toBe(false);
    // Reaching the section builds it.
    await page.evaluate(() => {
      const section = document.getElementById('ask');
      const mark = document.getElementById('m-ask1');
      window.scrollTo(0, (section?.offsetTop ?? 0) + (mark?.offsetTop ?? 0));
    });
    await expect.poll(async () => (await probe(page)).ask?.ready, { timeout: 60_000 }).toBe(true);
    expect(asked.filter((url) => DATABASE_FILES.test(url)).length).toBe(3);
    const requests = await Promise.all(own);
    expect(requests.filter((request) => ASK_FILES.test(request.url)).length).toBeGreaterThan(2);
    for (const request of requests) expect(request, request.url).toMatchObject({ live: true });
    // Nothing was asked of any address but the page's own.
    expect(asked.filter((url) => new URL(url).hostname !== '127.0.0.1')).toEqual([]);
    expect((await probe(page)).problems).toEqual([]);
  });

  test('the section opens with its invitation, the story’s three sentences, the line about the count, and three further questions', async ({
    page,
  }) => {
    await openAsk(page);
    await expect(page.locator('.ask__lead')).toHaveText(ASK_INVITATION);
    await expect(page.locator('#ask-answer')).toBeHidden();
    const sentence = async (id: string): Promise<string> =>
      ((await page.locator(`#${id}`).textContent()) ?? '').replace(/\s+/g, ' ').trim();
    const labels = await page.locator('.ask__q').allTextContents();
    expect(labels).toEqual([
      await sentence('s2'),
      await sentence('s3a'),
      await sentence('s3b'),
      ...QUESTION_IDS.filter((id) => !STORY_QUESTIONS.includes(id)).map(
        (id) => FURTHER_QUESTIONS[id],
      ),
    ]);
    expect(labels[0]).toMatch(/working satellites belong to one network: Starlink\.$/);
    await expect(page.locator('#ask-note')).toHaveText(notAQueryLine('Penang', 1000));
    // Buttons only: no text box, no slider.
    expect(
      await page.locator('#ask-block input, #ask-block textarea, #ask-block select').count(),
    ).toBe(0);
  });

  for (const id of FIXED) {
    test(`${id}: the row, the sentence and the lit objects equal the pipeline’s`, async ({
      page,
    }) => {
      await openAsk(page);
      const shown = await ask(page, id);
      const expected = pipelineAnswer(id);
      expect(shown.columns).toEqual(expected.columns);
      expect(shown.rows).toEqual(expected.rows);
      expect(shown.sentence).toBe(answerSentence(id, firstRow(expected.columns, expected.rows)));
      await expect(page.locator('#ask-sentence')).toHaveText(shown.sentence);
      // The objects the answer is about: the same numbers the pipeline got.
      expect(shown.lights).toHaveLength(expected.lights?.objects ?? -1);
      expect(sha256(shown.lights.map((number) => `${String(number)}\n`).join(''))).toBe(
        expected.lights?.numbers_sha256,
      );
      // Lit: those of them with an element set, less what had no position that second.
      const notDrawn = new Set(shown.notDrawn);
      const lit = shown.lights.filter((n) => WITH_ELEMENTS.has(n) && !notDrawn.has(n));
      expect([...shown.litNoradIds].sort((a, b) => a - b)).toEqual(lit);
      const noPosition = shown.lights.filter((n) => notDrawn.has(n)).length;
      expect(shown.noPosition).toBe(noPosition);
      expect(lit.length + noPosition).toBe(expected.lights?.with_elements);
      const line = litLine(id, { total: shown.lights.length, lit: lit.length, noPosition });
      expect(shown.line).toBe(line);
      await expect(page.locator('#ask-drawn')).toHaveText(line);
    });
  }

  test('the story’s two counted sentences return the story’s own numbers, counting what is drawn that second', async ({
    page,
  }) => {
    await openAsk(page);
    // The story counts again every second; the answer and the story are read until they are of one second.
    await expect(async () => {
      await page.keyboard.press('Escape');
      const starlink = await ask(page, 'starlink_share');
      const numbers = (await probe(page)).story.numbers;
      if (numbers === null) throw new Error('The story has no numbers yet');
      const row = firstRow(starlink.columns, starlink.rows);
      expect(row?.starlink_drawn).toBe(numbers.starlink);
      expect(row?.working_drawn).toBe(numbers.working);
      expect(starlink.sentence).toBe(answerSentence('starlink_share', row));
      expect(starlink.lights).toHaveLength(numbers.starlink);
      expect(starlink.litNoradIds).toHaveLength(numbers.starlink);
      expect(starlink.line).toBe(
        litLine('starlink_share', {
          total: numbers.starlink,
          lit: numbers.starlink,
          noPosition: 0,
        }),
      );
      // With every object placed, the row is the pipeline's to the last digit.
      if (starlink.notDrawn.length === 0) {
        expect(starlink.rows).toEqual(pipelineAnswer('starlink_share').rows);
      }
    }).toPass({ timeout: 60_000 });
    await expect(async () => {
      await page.keyboard.press('Escape');
      const since = await ask(page, 'working_launched_since');
      const numbers = (await probe(page)).story.numbers;
      if (numbers === null) throw new Error('The story has no numbers yet');
      expect(since.rows).toEqual([[numbers.sinceYear, numbers.since, numbers.working]]);
      expect(since.sentence).toBe(
        answerSentence('working_launched_since', firstRow(since.columns, since.rows)),
      );
      expect(since.litNoradIds).toHaveLength(numbers.since);
      if (since.notDrawn.length === 0) {
        expect(since.rows).toEqual(pipelineAnswer('working_launched_since').rows);
      }
    }).toPass({ timeout: 60_000 });
    // "drawn" in the database is what the globe draws: every lit object has an element set.
    const shown = (await probe(page)).ask?.shown;
    expect(
      shown?.litNoradIds.every((n) => WITH_ELEMENTS.has(n) && !shown.notDrawn.includes(n)),
    ).toBe(true);
  });

  test('once the database is built the foot states its rows and engine, and the credits name its library', async ({
    page,
  }) => {
    await openAsk(page);
    const paragraph = (key: string): Promise<string> =>
      page.evaluate(
        (name) => document.querySelector(`#foot p[data-f="${name}"]`)?.textContent ?? '',
        key,
      );
    await expect.poll(() => paragraph('sources'), { timeout: 60_000 }).toContain('sql.js');
    await ask(page, 'starlink_share');
    const view = (await probe(page)).ask;
    if (view === null) throw new Error('The section went away');
    expect(view.catalogueRows).toBe(71_478);
    await expect
      .poll(() => paragraph('questions'), { timeout: 60_000 })
      .toContain(
        `from the public catalogue: ${view.catalogueRows.toLocaleString('en-US')} rows, ${view.engine} ${view.version}. `,
      );
  });

  for (const key of ['Space', 'PageDown']) {
    test(`from the dashboard at rest one press of ${key} lands on the questions complete`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('./?probe');
      await expect
        .poll(async () => (await probe(page)).ask !== null, { timeout: 60_000 })
        .toBe(true);
      // Where the keyboard's own presses from the top land on the dashboard: 7 percent of a
      // window past the start of its rest (nine presses of seven eighths of a window each).
      await page.evaluate(() => {
        const marks = (window as unknown as { __constellationProbe: ProbeView })
          .__constellationProbe.story.landmarksPx;
        window.scrollTo(0, Math.round((marks[8] ?? 0) + 0.07 * window.innerHeight));
      });
      await expect.poll(async () => (await probe(page)).ask?.show, { timeout: 30_000 }).toBe(0);
      await expect(page.locator('#dash')).toHaveCSS('opacity', '1');
      await page.locator('body').press(key);
      await expect.poll(async () => (await probe(page)).ask?.show, { timeout: 30_000 }).toBe(1);
      await expect(page.locator('#dash')).toHaveCSS('opacity', '0');
    });
  }

  test('an answer with nothing drawable says so and lights nothing', async ({ page }) => {
    await openAsk(page);
    const shown = await ask(page, 'oldest_in_orbit');
    expect(shown.lights).toHaveLength(1);
    expect(WITH_ELEMENTS.has(shown.lights[0] ?? -1)).toBe(false);
    expect(shown.litNoradIds).toEqual([]);
    await expect(page.locator('#ask-drawn')).toHaveText(
      'It cannot be drawn: it is not in the public orbit data this page uses.',
    );
  });

  test('one answer at a time: another replaces it; the same button, Clear and Escape remove it', async ({
    page,
  }) => {
    await openAsk(page);
    await ask(page, 'junk_share');
    await expect(page.locator('.ask__lead')).toBeHidden();
    await expect(page.locator('.ask__q[aria-pressed="true"]')).toHaveCount(1);
    await ask(page, 'largest_debris_cloud');
    await expect(page.locator('.ask__q[aria-pressed="true"]')).toHaveAttribute(
      'data-q',
      'largest_debris_cloud',
    );
    await expect(page.locator('#ask-sentence')).toContainText('FENGYUN 1C');
    // The same button again.
    await page.click('.ask__q[data-q="largest_debris_cloud"]');
    await expect(page.locator('#ask-answer')).toBeHidden();
    await expect(page.locator('.ask__lead')).toBeVisible();
    expect((await probe(page)).ask?.shown).toBeNull();
    // Clear, which gives the keyboard back to the question.
    await ask(page, 'junk_share');
    await page.click('#ask-clear');
    await expect(page.locator('#ask-answer')).toBeHidden();
    await expect(page.locator('.ask__q[data-q="junk_share"]')).toBeFocused();
    // Escape.
    await ask(page, 'junk_share');
    await page.keyboard.press('Escape');
    await expect(page.locator('#ask-answer')).toBeHidden();
    await expect(page.locator('.ask__q[aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('.ask__q[data-q="junk_share"]')).toBeFocused();
  });

  test('Show the SQL reveals the file’s own text and the engine line, and the other questions step out', async ({
    page,
  }) => {
    await openAsk(page);
    for (const id of QUESTION_IDS) {
      const shown = await ask(page, id);
      await expect(page.locator('#ask-sql')).toBeHidden();
      await page.click('#ask-sql-btn');
      await expect(page.locator('#ask-sql-btn')).toHaveText('Hide the SQL');
      await expect(page.locator('#ask-sql-btn')).toHaveAttribute('aria-expanded', 'true');
      const file = readFileSync(resolve(ROOT, 'pipeline/sql/questions', `${id}.sql`), 'utf8');
      expect(await page.locator('#ask-sql-text').textContent()).toBe(
        file.replaceAll('\r\n', '\n').trim(),
      );
      const view = (await probe(page)).ask;
      expect(view?.engine).toBe('SQLite');
      expect(view?.catalogueRows).toBe(read('catalogue.csv').trim().split('\n').length - 1);
      await expect(page.locator('#ask-meta')).toHaveText(
        engineLine('SQLite', view?.version ?? '', view?.catalogueRows ?? 0, shown.elapsedMs),
      );
      // Only the pressed question is left of the list, so the block is never taller than the window.
      await expect(page.locator('.ask__q:visible')).toHaveCount(1);
      await expect(page.locator('#ask-note')).toBeHidden();
      const fits = await page.evaluate(
        () => (document.getElementById('ask-block')?.offsetHeight ?? 0) <= window.innerHeight,
      );
      expect(fits).toBe(true);
      await page.click('#ask-sql-btn');
      await expect(page.locator('.ask__q:visible')).toHaveCount(6);
      await page.keyboard.press('Escape');
    }
  });

  test('the keyboard goes from the pressed question to Show the SQL, to Clear, to the next question, and back', async ({
    page,
  }) => {
    await openAsk(page);
    await page.locator('.ask__q[data-q="working_launched_since"]').focus();
    await page.keyboard.press('Enter');
    await expect
      .poll(async () => (await probe(page)).ask?.shown?.id ?? null, { timeout: 60_000 })
      .toBe('working_launched_since');
    await page.keyboard.press('Tab');
    await expect(page.locator('#ask-sql-btn')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#ask-clear')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.ask__q[data-q="junk_share"]')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#ask-clear')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#ask-sql-btn')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.ask__q[data-q="working_launched_since"]')).toBeFocused();
    // Space on a question answers it too.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Space');
    await expect
      .poll(async () => (await probe(page)).ask?.shown?.id ?? null, { timeout: 60_000 })
      .toBe('working_launched_since');
  });

  test('an answer is seen on the globe: its objects take its colour, and Clear takes it away again', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAsk(page);
    /** How many pixels of the picture's right half are clearly the junk's green. */
    const greenPixels = async (): Promise<number> => {
      const png = await page.screenshot({ type: 'png' });
      return page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const pen = canvas.getContext('2d');
        if (pen === null) throw new Error('No canvas to read the screenshot with');
        pen.drawImage(image, 0, 0);
        const from = Math.floor(image.width / 2);
        const pixels = pen.getImageData(from, 0, image.width - from, image.height).data;
        let green = 0;
        for (let k = 0; k < pixels.length; k += 4) {
          const r = pixels[k] ?? 0;
          const g = pixels[k + 1] ?? 0;
          const b = pixels[k + 2] ?? 0;
          if (g > 140 && g > r * 1.4 && g > b * 1.2) green++;
        }
        return green;
      }, png.toString('base64'));
    };
    // At rest every point is faint dust: nothing on the globe is green.
    expect(await greenPixels()).toBeLessThan(GREEN_AT_REST_AT_MOST);
    const shown = await ask(page, 'junk_share');
    expect(shown.litNoradIds.length).toBeGreaterThan(10_000);
    // About half of the lit objects are on the near side; each covers several pixels.
    await expect.poll(greenPixels, { timeout: 30_000 }).toBeGreaterThan(GREEN_WHEN_LIT_AT_LEAST);
    await page.click('#ask-clear');
    await expect.poll(greenPixels, { timeout: 30_000 }).toBeLessThan(GREEN_AT_REST_AT_MOST);
  });

  test('with reduced motion the section arrives by a cut and answers the same, with no pulse', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openAsk(page);
    const shown = await ask(page, 'largest_debris_cloud');
    const expected = pipelineAnswer('largest_debris_cloud');
    expect(shown.rows).toEqual(expected.rows);
    expect(shown.sentence).toBe(
      answerSentence('largest_debris_cloud', firstRow(expected.columns, expected.rows)),
    );
    expect(shown.litNoradIds.length).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.ask__lead')).toBeVisible();
  });

  test('on the direct address of the dashboard the questions are below it and answer the same', async ({
    page,
  }) => {
    await openAsk(page, './?view=dashboard&probe');
    const labels = await page.locator('.ask__q').allTextContents();
    expect(labels).toHaveLength(6);
    expect(labels[0]).toMatch(/working satellites belong to one network: Starlink\.$/);
    expect(labels[2]).toMatch(/^\S.* everything tracked in orbit is debris/);
    const shown = await ask(page, 'this_year_up_and_down');
    expect(shown.rows).toEqual(pipelineAnswer('this_year_up_and_down').rows);
    expect((await probe(page)).problems).toEqual([]);
  });

  test('away from the section nothing of it can be pressed, and leaving it lets the answer go', async ({
    page,
  }) => {
    await openAsk(page);
    await ask(page, 'junk_share');
    await page.evaluate(() => {
      window.scrollTo(0, (document.getElementById('ask')?.offsetTop ?? 0) - 10);
    });
    await expect.poll(async () => (await probe(page)).ask?.show, { timeout: 30_000 }).toBe(0);
    const view = (await probe(page)).ask;
    expect(view?.open).toBeNull();
    expect(view?.shown).toBeNull();
    expect(await page.evaluate(() => document.getElementById('ask-block')?.inert)).toBe(true);
  });
});

/**
 * The layout, against the settled design: the column's left edge and width,
 * where its first line and its last line stand, and the size of the serif
 * sentence, each as that design states it.
 */
const clamp = (low: number, value: number, high: number): number =>
  Math.min(high, Math.max(low, value));
const DESIGN = {
  edgePx: (width: number): number => clamp(28, 0.044 * width, 84),
  topPx: (height: number): number => clamp(30, 0.062 * height, 76),
  footPx: (height: number): number => clamp(22, 0.036 * height, 40),
  columnPx: (width: number): number => Math.min(0.41 * width, 800),
  sentencePx: (width: number): number => clamp(27, 0.0295 * width, 56) * 0.955,
  questionPx: (width: number): number => clamp(15, 0.0122 * width, 22) * 0.955,
} as const;

for (const size of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]) {
  test(`the section is laid out as designed at ${String(size.width)} by ${String(size.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openAsk(page);
    const measure = (): Promise<{
      column: { left: number; width: number };
      titleTop: number;
      lastBottom: number;
      sentencePx: number;
      questionPx: number;
      blockHeight: number;
      textRight: number;
    }> =>
      page.evaluate(() => {
        const box = (selector: string): DOMRect => {
          const found = document.querySelector(selector);
          if (found === null) throw new Error(`The page has no ${selector}`);
          return found.getBoundingClientRect();
        };
        const column = box('.ask__col');
        const questions = [...document.querySelectorAll('.ask__q')];
        const last = questions[questions.length - 1]?.getBoundingClientRect();
        const sentence = document.querySelector('.ask.has-answer .ask__sentence, .ask__lead');
        return {
          column: { left: column.left, width: column.width },
          titleTop: box('.ask__title').top,
          lastBottom: last?.bottom ?? 0,
          sentencePx: parseFloat(getComputedStyle(sentence ?? document.body).fontSize),
          questionPx: parseFloat(getComputedStyle(questions[0] ?? document.body).fontSize),
          blockHeight: box('#ask-block').height,
          textRight: Math.max(...questions.map((q) => q.getBoundingClientRect().right)),
        };
      });
    const rest = await measure();
    expect(rest.column.left).toBeCloseTo(DESIGN.edgePx(size.width), 0);
    expect(rest.column.width).toBeCloseTo(DESIGN.columnPx(size.width), 0);
    expect(rest.titleTop).toBeCloseTo(DESIGN.topPx(size.height), 0);
    expect(rest.lastBottom).toBeCloseTo(size.height - DESIGN.footPx(size.height), 0);
    expect(rest.sentencePx).toBeCloseTo(DESIGN.sentencePx(size.width), 1);
    expect(rest.questionPx).toBeCloseTo(DESIGN.questionPx(size.width), 1);
    expect(rest.blockHeight).toBe(size.height);
    // The words keep to the left of the middle: the Earth has the right.
    expect(rest.textRight).toBeLessThan(size.width / 2);
    // With the longest answer open nothing is pushed off the window.
    await ask(page, 'junk_share');
    const answered = await measure();
    expect(answered.blockHeight).toBe(size.height);
    expect(answered.lastBottom).toBeCloseTo(size.height - DESIGN.footPx(size.height), 0);
    expect(answered.sentencePx).toBeCloseTo(DESIGN.sentencePx(size.width), 1);
    const clear = await page.evaluate(() => {
      const controls = document.querySelector('.ask__ctl')?.getBoundingClientRect();
      const list = document.querySelector('#ask-story')?.getBoundingClientRect();
      return (list?.top ?? 0) - (controls?.bottom ?? 0);
    });
    expect(clear).toBeGreaterThan(0);
  });
}
