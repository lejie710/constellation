/* global window, performance, requestAnimationFrame, setTimeout, fetch, document */
// Measures how many pictures a second the lighter picture draws in Chrome's
// emulation of a phone, with the processor slowed, and writes
// evidence/phone/frame-rate.md and frame-rate.json.
//
//   npm run build
//   node tools/measure-phone-frames.mjs [--rates 1,4,6] [--out <folder>]
//   node tools/measure-phone-frames.mjs --words-only
//
// With --words-only nothing is measured: frame-rate.md is written again from
// the figures kept in frame-rate.json, which stays as it is.
//
// The declared target of the lighter picture is at least 30 pictures a second
// (TARGET_FPS in src/core/device-level.ts). A case under it is written as a
// miss. The declared case is the processor slowed four times; a greater
// factor is a harsher case than the declared one, and a figure under the
// target there is written as a miss in that harsher case.
//
// What it is measured on, and what that cannot say: the installed Chrome,
// headless, on this machine's graphics processor; a window of 430 by 932 with
// three device pixels for each CSS pixel and touch; the page's own choice of
// picture for such a window (the lighter one); the processor slowed by the
// DevTools protocol (Emulation.setCPUThrottlingRate), which slows the page's
// main thread. The graphics processor is not slowed at all, and a phone's is
// where a full-screen picture costs most; whether the protocol slows the
// worker that computes the positions is not known here. No figure this script
// writes is a measurement on a real phone.
//
// For each rate: five seconds at rest on the first screen, at the dashboard
// and at the questions with an answer lit; then the whole page scrolled by
// touch, a finger dragged up the picture again and again to the foot and back,
// once with a drag of 500 pixels and once more with a longer, quicker one.
// Animation frames and pictures really drawn are counted apart: the lightest
// picture leaves frames out on purpose.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { arch, cpus, release, type } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const OUT = resolve(ROOT, value('--out') ?? 'evidence/phone');
const RATES = (value('--rates') ?? '1,4,6').split(',').map(Number);
const PORT = Number(value('--port') ?? 4187);
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const WINDOW = { width: 430, height: 932 };
const TARGET_FPS = 30;
/** The factor of the declared case: the processor slowed this many times. */
const DECLARED_RATE = 4;
const WORDS_ONLY = args.includes('--words-only');
const REST_MS = 5000;
/** One drag of the finger: this far, in this many steps, then lifted. */
const DRAG = { fromY: 720, toY: 220, steps: 12, pauseMs: 16 };
/** A longer, quicker drag, measured after the first: a reader hurrying through the page. */
const QUICK = { fromY: 780, toY: 180, steps: 12, pauseMs: 8 };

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

/** Starts counting animation frames and pictures in the page. */
const begin = (page) =>
  page.evaluate(() => {
    const seen = { frames: 0, longest: 0, over34: 0, last: performance.now(), on: true };
    seen.startMs = seen.last;
    seen.startPictures = window.__constellationProbe.pictures;
    const tick = (now) => {
      if (!seen.on) return;
      const gap = now - seen.last;
      seen.last = now;
      seen.frames++;
      if (gap > seen.longest) seen.longest = gap;
      if (gap > 34) seen.over34++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.__frames = seen;
  });
/** Stops counting and gives the rates. */
const end = (page) =>
  page.evaluate(() => {
    const seen = window.__frames;
    seen.on = false;
    const seconds = (performance.now() - seen.startMs) / 1000;
    const probe = window.__constellationProbe;
    return {
      seconds: Math.round(seconds * 10) / 10,
      framesPerSecond: Math.round((seen.frames / seconds) * 10) / 10,
      picturesPerSecond: Math.round(((probe.pictures - seen.startPictures) / seconds) * 10) / 10,
      longestFrameMs: Math.round(seen.longest),
      framesOver34Ms: seen.over34,
      level: probe.render.level,
      pixelRatio: probe.render.pixelRatio,
      canvas: `${String(document.getElementById('picture').width)} x ${String(document.getElementById('picture').height)}`,
    };
  });

const server = WORDS_ONLY
  ? undefined
  : spawn(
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
        resolve(ROOT, 'dist'),
      ],
      { cwd: ROOT, stdio: 'ignore' },
    );

const cases = [];
let browserName;
let graphics = '';
let objects = 0;
try {
  if (!WORDS_ONLY) {
    await untilServed();
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
    });
    browserName = `Chrome ${browser.version()}`;
    for (const rate of RATES) {
      const context = await browser.newContext({
        viewport: WINDOW,
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      const client = await context.newCDPSession(page);
      await page.goto(`${BASE}?probe`);
      await page.waitForFunction(
        () =>
          window.__constellationProbe?.dash?.ready === true &&
          window.__constellationProbe.ask != null &&
          window.__constellationProbe.settled,
        null,
        { timeout: 120_000 },
      );
      graphics = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        const info = gl?.getExtension('WEBGL_debug_renderer_info');
        const text = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
        const software = /swiftshader|llvmpipe|software|basic render/i.test(text);
        return `${software ? 'software rendering' : 'the machine’s graphics processor'}${/d3d11|direct3d ?11/i.test(text) ? ', through Direct3D 11' : ''}`;
      });
      objects = await page.evaluate(() => window.__constellationProbe.placedCount);
      await client.send('Emulation.setCPUThrottlingRate', { rate });
      const row = {
        rate,
        startedAs: await page.evaluate(() => window.__constellationProbe.render.level),
      };
      const rest = async () => {
        await sleep(1500);
        await begin(page);
        await sleep(REST_MS);
        return end(page);
      };
      const to = async (y) => {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForFunction(() => window.__constellationProbe.story.caught, null, {
          timeout: 60_000,
        });
      };
      row.firstScreen = await rest();
      const places = await page.evaluate(() => {
        const top = (id) => document.getElementById(id).offsetTop;
        return {
          dashboard: top('overhead') + top('m-home1') + 20,
          ask: top('ask') + top('m-ask1'),
          end: document.documentElement.scrollHeight - window.innerHeight,
        };
      });
      await to(places.dashboard);
      row.dashboard = await rest();
      await to(places.ask);
      await page.waitForFunction(() => window.__constellationProbe.ask.show === 1, null, {
        timeout: 60_000,
      });
      await page.locator('.ask__q[data-q="working_launched_since"]').tap();
      await page.waitForFunction(
        () => window.__constellationProbe.ask.shown?.id === 'working_launched_since',
        null,
        { timeout: 120_000 },
      );
      row.answerLit = await rest();
      await page.locator('#ask-clear').tap();
      await to(0);
      await sleep(1000);
      // The whole page by touch: a finger dragged up the picture until the foot, then down until the top.
      const drag = async (fromY, toY, how = DRAG) => {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: 215, y: fromY }],
        });
        for (let step = 1; step <= how.steps; step++) {
          await client.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: 215, y: fromY + ((toY - fromY) * step) / how.steps }],
          });
          await sleep(how.pauseMs);
        }
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      const scrollY = () => page.evaluate(() => window.scrollY);
      await begin(page);
      for (let i = 0; i < 200 && (await scrollY()) < places.end - 4; i++)
        await drag(DRAG.fromY, DRAG.toY);
      row.scrollDown = await end(page);
      row.scrollDown.reachedPx = await scrollY();
      row.scrollDown.endPx = places.end;
      await begin(page);
      for (let i = 0; i < 200 && (await scrollY()) > 4; i++) await drag(DRAG.toY, DRAG.fromY);
      row.scrollUp = await end(page);
      row.scrollUp.reachedPx = await scrollY();
      row.beforeQuick = await page.evaluate(() => window.__constellationProbe.render.level);
      // The same again with the longer, quicker drag.
      await begin(page);
      for (let i = 0; i < 200 && (await scrollY()) < places.end - 4; i++)
        await drag(QUICK.fromY, QUICK.toY, QUICK);
      row.quickDown = await end(page);
      row.quickDown.reachedPx = await scrollY();
      await begin(page);
      for (let i = 0; i < 200 && (await scrollY()) > 4; i++)
        await drag(QUICK.toY, QUICK.fromY, QUICK);
      row.quickUp = await end(page);
      row.quickUp.reachedPx = await scrollY();
      row.endedAs = await page.evaluate(() => window.__constellationProbe.render.level);
      cases.push(row);
      console.log(JSON.stringify(row));
      await context.close();
    }
    await browser.close();
  }
} finally {
  server?.kill();
}

const kept = WORDS_ONLY
  ? JSON.parse(readFileSync(resolve(OUT, 'frame-rate.json'), 'utf8'))
  : undefined;
if (kept !== undefined) cases.push(...kept.cases);
const report = kept ?? {
  made_by: `node tools/measure-phone-frames.mjs --rates ${RATES.join(',')}`,
  measured_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  system: `${type()} ${release()}, ${arch()}, ${String(cpus().length)} logical processors`,
  browser: `${browserName}, headless, emulating a phone: a window of ${String(WINDOW.width)} by ${String(WINDOW.height)}, three device pixels for each CSS pixel, touch`,
  graphics,
  objects,
  target_pictures_per_second: TARGET_FPS,
  cases,
};
const verdict = (measured) =>
  `${String(measured.picturesPerSecond)} (${measured.picturesPerSecond >= TARGET_FPS ? 'within' : 'MISS'})`;
const line = (row) =>
  `| ${String(row.rate)}x | ${row.startedAs}, ${row.endedAs} | ${row.firstScreen.canvas} | ${verdict(row.firstScreen)} | ${verdict(row.dashboard)} | ${verdict(row.answerLit)} | ` +
  `${verdict(row.scrollDown)}, ${String(row.scrollDown.framesPerSecond)} frames, longest ${String(row.scrollDown.longestFrameMs)} ms | ` +
  `${verdict(row.scrollUp)}, ${String(row.scrollUp.framesPerSecond)} frames, longest ${String(row.scrollUp.longestFrameMs)} ms |`;
const quickLine = (row) =>
  `| ${String(row.rate)}x | ${row.beforeQuick}, ${row.endedAs} | ` +
  `${verdict(row.quickDown)}, ${String(row.quickDown.framesPerSecond)} frames, longest ${String(row.quickDown.longestFrameMs)} ms | ` +
  `${verdict(row.quickUp)}, ${String(row.quickUp.framesPerSecond)} frames, longest ${String(row.quickUp.longestFrameMs)} ms |`;
const CASE_NAMES = (row) => [
  ['first screen at rest', row.firstScreen],
  ['dashboard at rest', row.dashboard],
  ['an answer lit, at rest', row.answerLit],
  ['whole page by touch, down', row.scrollDown],
  ['whole page by touch, up', row.scrollUp],
  ['quicker drag, down', row.quickDown],
  ['quicker drag, up', row.quickUp],
];
const missesOf = (rows) =>
  rows.flatMap((row) =>
    CASE_NAMES(row)
      .filter(([, measured]) => measured.picturesPerSecond < TARGET_FPS)
      .map(
        ([what, measured]) =>
          `${String(row.rate)}x, ${what}: ${String(measured.picturesPerSecond)}`,
      ),
  );
const misses = missesOf(cases);
const declaredRows = cases.filter((row) => row.rate === DECLARED_RATE);
const harsherRows = cases.filter((row) => row.rate > DECLARED_RATE);
const declaredMisses = missesOf(declaredRows);
const lowestDeclared = declaredRows
  .flatMap((row) => CASE_NAMES(row))
  .reduce(
    (lowest, each) =>
      lowest === null || each[1].picturesPerSecond < lowest[1].picturesPerSecond ? each : lowest,
    null,
  );
const declaredWords =
  declaredRows.length === 0
    ? `**The declared case**, the processor slowed ${String(DECLARED_RATE)} times, was not measured in this run.`
    : `**The declared case is ${String(DECLARED_RATE)}x**, the processor slowed ${String(DECLARED_RATE)} times. As it measured: ${
        declaredMisses.length === 0
          ? `every figure is within the target, at rest and while scrolling; the lowest is ${String(lowestDeclared[1].picturesPerSecond)} pictures a second (${lowestDeclared[0]})`
          : `MISSED, under the target in ${declaredMisses.join('; ')}`
      }.`;
const harsherMisses = missesOf(harsherRows);
const harsherWords =
  harsherRows.length === 0
    ? ''
    : ` **${harsherRows.map((row) => `${String(row.rate)}x`).join(' and ')} is a harsher case than the declared one**, measured to see where the lighter picture gives way. ${
        harsherMisses.length === 0
          ? 'No figure of it is under the target.'
          : `Its figures under the target (${harsherMisses.join('; ')}) are misses, in that harsher case: they are reported as misses and are not a miss of the declared case.`
      }`;
const text = `# The lighter picture: pictures a second in an emulated phone

Written by \`${report.made_by}\`.

- Measured: ${report.measured_utc}
- System: ${report.system}
- Browser: ${report.browser}; graphics: ${report.graphics}
- Objects drawn: ${report.objects.toLocaleString('en-US')}
- Processor: slowed by the DevTools protocol by the factor in the first column (1x is not slowed)

**This is not a measurement on a real phone.** The window, the pixel ratio and the touch input are a phone's; the processor, the graphics processor and the browser engine are this machine's. The protocol slows the page's main thread; the graphics processor is not slowed at all, and a phone's is where a full-screen picture costs most. Whether the protocol slows the worker that computes the positions is not known here. The display is the headless browser's own.

The target, written down before the measurement: at least ${String(TARGET_FPS)} pictures a second. Each figure is pictures really drawn a second, not animation frames; the scroll columns add the animation frames a second and the longest frame.

| Processor | Picture at the start and the end | Canvas, pixels | First screen at rest | Dashboard at rest | An answer lit, at rest | Whole page by touch, down | Whole page by touch, up |
|---|---|---|---|---|---|---|---|
${cases.map(line).join('\n')}

The whole page once more, by a longer and quicker drag, in the same visit and after the cases above:

| Processor | Picture at the start and the end | Quicker drag, down | Quicker drag, up |
|---|---|---|---|
${cases.map(quickLine).join('\n')}

${misses.length === 0 ? 'No case is under the target.' : `**Under the target:** ${misses.join('; ')}.`}

${declaredWords}${harsherWords}

"At rest" is ${String(REST_MS / 1000)} seconds. "By touch" is a finger put on the picture, dragged ${String(Math.abs(DRAG.toY - DRAG.fromY))} pixels and lifted, again and again, from the top of the page to its foot and back, with ${String(DRAG.pauseMs)} milliseconds between its ${String(DRAG.steps)} steps. The quicker drag is ${String(Math.abs(QUICK.toY - QUICK.fromY))} pixels with ${String(QUICK.pauseMs)} milliseconds between its ${String(QUICK.steps)} steps. Following a picked object and scrolling the notes with an object picked are not measured here. Where the picture at the end differs from the picture at the start, the page measured itself under its own limit and stepped down while it was being measured.
`;
mkdirSync(OUT, { recursive: true });
if (!WORDS_ONLY)
  writeFileSync(resolve(OUT, 'frame-rate.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(resolve(OUT, 'frame-rate.md'), text);
console.log(text);
