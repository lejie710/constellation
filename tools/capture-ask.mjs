/**
 * Takes pictures of "Ask the catalogue" for looking at: the section at rest,
 * each of its six answers, and one answer with its SQL shown, at three
 * window sizes.
 *
 * It serves a built site on the loopback address, opens it in the Chrome
 * installed on the machine, and saves one picture per state and window size
 * into `captures/`, which is not committed. `captures/ask-report.json` lists
 * the pictures, what each answer said, every address the pages asked for
 * that was not the loopback address, and what the pages wrote to the console.
 *
 * Run `npm run build` first, then: node tools/capture-ask.mjs
 * Optional: --size=1440 for one window size only; --dist=<folder> for a
 * build in another folder; --port=<number>.
 */
/* global window, document, setTimeout, fetch, URL */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'captures');
const option = (name) =>
  process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
const PORT = Number(option('port') ?? 4183);
const DIST = resolve(ROOT, option('dist') ?? 'dist');
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const ONLY = option('size');
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
].filter((size) => ONLY === undefined || String(size.width) === ONLY);
const QUESTIONS = [
  'starlink_share',
  'working_launched_since',
  'junk_share',
  'largest_debris_cloud',
  'oldest_in_orbit',
  'this_year_up_and_down',
];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function untilServed() {
  for (let i = 0; i < 400; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {
      // not up yet
    }
    await sleep(200);
  }
  throw new Error('The preview server did not start');
}

const server = spawn(
  process.execPath,
  [
    resolve(ROOT, 'node_modules/vite/bin/vite.js'),
    'preview',
    '--host',
    '127.0.0.1',
    '--port',
    String(PORT),
    '--strictPort',
    '--outDir',
    DIST,
  ],
  { cwd: ROOT, stdio: 'ignore' },
);

const report = { pictures: [], answers: {}, outside: [], console: [] };
mkdirSync(OUT, { recursive: true });
try {
  await untilServed();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const size of SIZES) {
    const page = await browser.newPage({ viewport: size });
    page.on('request', (request) => {
      if (new URL(request.url()).hostname !== '127.0.0.1') report.outside.push(request.url());
    });
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') {
        report.console.push(`${String(size.width)}: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => report.console.push(`${String(size.width)}: ${error.message}`));
    const shot = async (name) => {
      const file = `ask-${name}-${String(size.width)}.png`;
      await page.screenshot({ path: resolve(OUT, file) });
      report.pictures.push(file);
    };
    await page.goto(`${BASE}?probe`);
    await page.waitForFunction(() => window.__constellationProbe?.ask != null, null, {
      timeout: 60_000,
    });
    await page.evaluate(() => {
      const section = document.getElementById('ask');
      const mark = document.getElementById('m-ask1');
      window.scrollTo(0, section.offsetTop + mark.offsetTop);
    });
    await page.waitForFunction(
      () => window.__constellationProbe.ask.show === 1 && window.__constellationProbe.ask.ready,
      null,
      { timeout: 60_000 },
    );
    await sleep(2500);
    await shot('rest');
    for (const id of QUESTIONS) {
      await page.click(`.ask__q[data-q="${id}"]`);
      try {
        await page.waitForFunction(
          (question) => window.__constellationProbe.ask.shown?.id === question,
          id,
          { timeout: 30_000 },
        );
      } catch (error) {
        // An answer that never came: say what the page said about it before stopping.
        console.log(
          JSON.stringify(
            await page.evaluate(() => ({
              problems: window.__constellationProbe.problems,
              sentence: document.getElementById('ask-sentence').textContent,
              open: window.__constellationProbe.ask.open,
            })),
          ),
          report.console,
        );
        throw error;
      }
      await sleep(2500);
      await shot(id);
      const shown = await page.evaluate(() => {
        const { sentence, line, lights, litNoradIds } = window.__constellationProbe.ask.shown;
        return { sentence, line, lights: lights.length, lit: litNoradIds.length };
      });
      report.answers[`${id}-${String(size.width)}`] = shown;
      if (id === 'working_launched_since') {
        await page.click('#ask-sql-btn');
        await sleep(400);
        await shot('sql');
        report.answers[`sql-${String(size.width)}`] = await page.evaluate(() => ({
          engine: document.getElementById('ask-meta').textContent,
          blockHeight: document.getElementById('ask-block').offsetHeight,
          window: window.innerHeight,
        }));
        await page.click('#ask-sql-btn');
      }
    }
    await page.close();
  }
  await browser.close();
} finally {
  server.kill();
}
writeFileSync(resolve(OUT, 'ask-report.json'), `${JSON.stringify(report, null, 1)}\n`);
console.log(JSON.stringify(report, null, 1));
