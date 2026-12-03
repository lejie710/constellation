/**
 * Takes pictures of the page's own furniture for looking at: the name on the
 * first screen, the marker of places with its names shown, "How we know it
 * is right", the foot and the page's end.
 *
 * It serves a built copy of the site on the loopback address, opens it in
 * the Chrome installed on the machine, and saves one picture per state and
 * window size into `captures/`, which is not committed.
 * `captures/chrome-report.json` lists the pictures, where each place rests,
 * every address the pages asked for that was not the loopback address, and
 * what the pages wrote to the console.
 *
 * Run `npm run build` first, then: node tools/capture-chrome.mjs
 * Optional: --size=1440 for one window size only; --dist=<folder> to serve
 * another built copy than `dist`.
 */
/* global window, document, setTimeout, fetch */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'captures');
const PORT = 4183;
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const option = (name) =>
  process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
const ONLY = option('size');
const DIST_NAME = option('dist') ?? 'dist';
const DIST = resolve(ROOT, DIST_NAME);
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
].filter((size) => ONLY === undefined || String(size.width) === ONLY);

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function untilServed() {
  for (let i = 0; i < 100; i++) {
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

const report = { served: DIST_NAME, pictures: [], places: {}, outside: [], console: [] };
mkdirSync(OUT, { recursive: true });

try {
  await untilServed();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const size of SIZES) {
    const tag = String(size.width);
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
    page.on('request', (request) => {
      if (!request.url().startsWith(BASE) && !request.url().startsWith('data:')) {
        report.outside.push(request.url());
      }
    });
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') {
        report.console.push(`${tag}: ${message.text()}`);
      }
    });
    const shot = async (name) => {
      const file = `chrome-${name}-${tag}.png`;
      await page.screenshot({ path: resolve(OUT, file) });
      report.pictures.push(file);
    };
    const goTo = async (positionPx) => {
      await page.evaluate((y) => {
        window.scrollTo(0, y);
      }, positionPx);
      await sleep(2500);
    };

    await page.goto(`${BASE}?probe`);
    await page.waitForFunction(() => window.__constellationProbe?.story.ready === true, null, {
      timeout: 60_000,
    });
    await page.waitForFunction(() => document.getElementById('foot')?.hidden === false);
    await sleep(3500);
    await shot('name');

    await page.hover('#places');
    await sleep(400);
    await shot('places');
    await page.mouse.move(size.width / 2, size.height / 2);

    report.places[tag] = await page.evaluate(() => window.__constellationProbe?.chrome?.targetsPx);
    const marks = await page.evaluate(() => ({
      foot: document.getElementById('foot').offsetTop,
      title: Math.round(
        document.getElementById('foot-title').getBoundingClientRect().top + window.scrollY,
      ),
      end: document.documentElement.scrollHeight - window.innerHeight,
    }));
    await goTo(marks.foot);
    await shot('proof');
    await goTo(marks.title - Math.round(size.height * 0.08));
    await shot('foot');
    await goTo(marks.end);
    await shot('foot-end');
    await page.close();
  }
  await browser.close();
} finally {
  server.kill();
}

writeFileSync(resolve(OUT, 'chrome-report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(
  `${String(report.pictures.length)} pictures, ${String(report.outside.length)} addresses off the loopback, ${String(report.console.length)} console lines`,
);
