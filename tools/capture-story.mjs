/**
 * Takes pictures of the second and third stops for looking at, and measures
 * the frame rate of a scripted scroll through both.
 *
 * It serves the built site on the loopback address, opens it in the Chrome
 * installed on the machine with the graphics card in use, scrolls to each
 * resting place and saves one picture per place and window size into
 * `captures/`, which is not committed. `captures/story-report.json` lists the
 * pictures, the graphics renderer the browser named, and the frame times.
 *
 * Run `npm run build` first, then: node tools/capture-story.mjs
 */
/* global window, document, performance, requestAnimationFrame, setTimeout, fetch */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'captures');
const PORT = 4179;
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];

// The dial's first year and how many years it has, from the snapshot, to find the middle of 1990.
const HISTORY_YEARS = readFileSync(resolve(ROOT, 'data/snapshot/history.csv'), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => Number(line.split(',')[0]));
const FIRST_YEAR = HISTORY_YEARS[0];
const YEARS = HISTORY_YEARS.length;

/**
 * The resting places, as a landmark of the page and a share of the way to the
 * next one (see `storyLandmarksPx`): 1 is the end of the travel, 4 the end of
 * the dial, 6 the end of the turn.
 */
const PLACES = [
  { name: 'stop2', landmark: 1, share: 0.5 },
  { name: 'y1990', landmark: 3, share: (1990.5 - FIRST_YEAR) / YEARS },
  { name: 'today', landmark: 4, share: 0.5 },
  { name: 'junk', landmark: 6, share: 0.5 },
];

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
  ],
  { cwd: ROOT, stdio: 'ignore' },
);

const report = { pictures: [], renderer: '', scroll: [] };
let browser;
try {
  await untilServed();
  mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  for (const size of SIZES) {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
    await page.goto(`${BASE}?probe`);
    await page.waitForFunction(() => window.__constellationProbe?.story.ready === true, null, {
      timeout: 120_000,
    });
    await page.waitForFunction(() => window.__constellationProbe?.settled === true, null, {
      timeout: 120_000,
    });
    report.renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'not stated';
    });
    for (const place of PLACES) {
      await page.evaluate(({ landmark, share }) => {
        const marks = window.__constellationProbe.story.landmarksPx;
        window.scrollTo(0, marks[landmark] + share * (marks[landmark + 1] - marks[landmark]));
      }, place);
      await page.waitForFunction(() => window.__constellationProbe.story.caught, null, {
        timeout: 30_000,
      });
      await sleep(1500);
      const file = `${place.name}-${String(size.width)}.png`;
      await page.screenshot({ path: resolve(OUT, file) });
      report.pictures.push(file);
    }

    // A scripted scroll from the top to the end and back, a wheel step every frame.
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1200);
    const frames = await page.evaluate(async () => {
      const end = document.documentElement.scrollHeight - window.innerHeight;
      const times = [];
      const stepPx = 24;
      let last = performance.now();
      const run = (direction) =>
        new Promise((done) => {
          const tick = (now) => {
            times.push(now - last);
            last = now;
            const next = window.scrollY + direction * stepPx;
            window.scrollTo(0, next);
            if ((direction > 0 && next >= end) || (direction < 0 && next <= 0)) done();
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      await run(1);
      await run(-1);
      return times.slice(1);
    });
    const sorted = [...frames].sort((a, b) => a - b);
    const total = frames.reduce((sum, ms) => sum + ms, 0);
    report.scroll.push({
      width: size.width,
      height: size.height,
      frames: frames.length,
      framesPerSecond: Math.round((frames.length * 10000) / total) / 10,
      medianFrameMs: Math.round((sorted[Math.floor(sorted.length / 2)] ?? 0) * 10) / 10,
      worstFrameMs: Math.round((sorted[sorted.length - 1] ?? 0) * 10) / 10,
      framesOver34Ms: frames.filter((ms) => ms > 34).length,
    });
    await page.close();
  }
  writeFileSync(resolve(OUT, 'story-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server.kill();
}
