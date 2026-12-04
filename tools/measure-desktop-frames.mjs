/* global window, performance, requestAnimationFrame, setTimeout, fetch, document */
// Measures the declared frame rate of the full picture at a desk and writes
// evidence/frame-rate/desktop.md and desktop.json.
//
//   npm run build
//   node tools/measure-desktop-frames.mjs [--runs 3] [--out <folder>]
//
// The declared measure: in Chrome at 1440 by 900 with all objects drawn, at
// least 50 pictures a second on average, at rest and during a scripted scroll
// of the whole page, with 95 percent of frames no longer than 34 ms. A case
// outside either figure is written as a miss.
//
// What it is measured on: the installed Chrome, headless, on this machine's
// graphics processor, one device pixel for each CSS pixel, the page's own
// choice of picture for such a window (the full one). A headless browser has
// no window on a screen: its frames are paced by the browser's own 60 a
// second clock, not by a display, and nothing else is drawn beside the page.
// A run in a window on a screen is not taken by this script.
//
// Each run is a new visit. At rest: five seconds at each resting place, after
// the page has caught up with the scroll. The scroll: the whole page from the
// top to the foot and back, 24 pixels at every animation frame. Animation
// frames and pictures really drawn are counted apart.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { arch, cpus, release, type } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const OUT = resolve(ROOT, value('--out') ?? 'evidence/frame-rate');
const RUNS = Number(value('--runs') ?? 3);
const PORT = Number(value('--port') ?? 4188);
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const WINDOW = { width: 1440, height: 900 };
const TARGET_FPS = 50;
const FRAME_LIMIT_MS = 34;
const TARGET_SHARE = 95;
const REST_MS = 5000;
const STEP_PX = 24;
const QUESTION = 'working_launched_since';

/** The resting places of the story, as a landmark and a share of the way to the next one. */
const STORY_PLACES = [
  { key: 'whose', name: 'Whose the working satellites are', landmark: 1, share: 0.5 },
  { key: 'dial', name: 'The year dial, part of the way', landmark: 3, share: 0.5 },
  { key: 'today', name: 'The year dial at today', landmark: 4, share: 0.5 },
  { key: 'junk', name: 'The junk', landmark: 6, share: 0.5 },
];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const round1 = (number) => Math.round(number * 10) / 10;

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
    const seen = { gaps: [], last: performance.now(), on: true };
    seen.startMs = seen.last;
    seen.startPictures = window.__constellationProbe.pictures;
    const tick = (now) => {
      if (!seen.on) return;
      seen.gaps.push(now - seen.last);
      seen.last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.__frames = seen;
  });
/** Stops counting and gives what was seen. */
const end = (page) =>
  page.evaluate(() => {
    const seen = window.__frames;
    seen.on = false;
    return {
      seconds: (performance.now() - seen.startMs) / 1000,
      pictures: window.__constellationProbe.pictures - seen.startPictures,
      gaps: seen.gaps,
      level: window.__constellationProbe.render.level,
    };
  });

/** The figures of one case from its frame times. */
function figures(seen) {
  const frames = seen.gaps.length;
  const within = seen.gaps.filter((gap) => gap <= FRAME_LIMIT_MS).length;
  const picturesPerSecond = round1(seen.pictures / seen.seconds);
  // The share is cut, not rounded: 94.96 percent must not read as 95.
  const withinShare = frames === 0 ? 0 : Math.floor((within / frames) * 1000) / 10;
  return {
    seconds: round1(seen.seconds),
    frames,
    framesPerSecond: round1(frames / seen.seconds),
    picturesPerSecond,
    framesWithinLimit: within,
    withinSharePercent: withinShare,
    longestFrameMs: round1(Math.max(0, ...seen.gaps)),
    level: seen.level,
    passes: picturesPerSecond >= TARGET_FPS && withinShare >= TARGET_SHARE,
  };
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
    resolve(ROOT, 'dist'),
  ],
  { cwd: ROOT, stdio: 'ignore' },
);

const CASES = [
  { key: 'first', name: 'First screen, at rest' },
  ...STORY_PLACES.map((place) => ({ key: place.key, name: `${place.name}, at rest` })),
  { key: 'dashboard', name: 'Dashboard, at rest' },
  { key: 'answer', name: 'Questions with an answer lit, at rest' },
  { key: 'foot', name: 'Foot of the page, at rest' },
  { key: 'scrollDown', name: 'Scripted scroll, top to foot' },
  { key: 'scrollUp', name: 'Scripted scroll, foot to top' },
];

const runs = [];
let browserName;
let graphics = '';
let objects = 0;
let pageHeight = 0;
try {
  await untilServed();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  browserName = `Chrome ${browser.version()}`;
  for (let number = 1; number <= RUNS; number++) {
    const context = await browser.newContext({ viewport: WINDOW, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(`${BASE}?probe`);
    await page.waitForFunction(
      () =>
        window.__constellationProbe?.story?.ready === true &&
        window.__constellationProbe.dash?.ready === true &&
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
    const run = {
      run: number,
      startedAs: await page.evaluate(() => window.__constellationProbe.render.level),
      canvas: await page.evaluate(() => {
        const canvas = document.getElementById('picture');
        return `${String(canvas.width)} x ${String(canvas.height)}`;
      }),
      cases: {},
    };
    const rest = async () => {
      await sleep(1500);
      await begin(page);
      await sleep(REST_MS);
      return figures(await end(page));
    };
    const to = async (y) => {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForFunction(() => window.__constellationProbe.story.caught, null, {
        timeout: 60_000,
      });
    };
    run.cases.first = await rest();
    for (const place of STORY_PLACES) {
      const y = await page.evaluate(({ landmark, share }) => {
        const marks = window.__constellationProbe.story.landmarksPx;
        return marks[landmark] + share * (marks[landmark + 1] - marks[landmark]);
      }, place);
      await to(y);
      run.cases[place.key] = await rest();
    }
    await to(await page.evaluate(() => window.__constellationProbe.story.landmarksPx[8] ?? 0));
    await page.waitForFunction(() => window.__constellationProbe.dash.active === true, null, {
      timeout: 60_000,
    });
    run.cases.dashboard = await rest();
    await to(
      await page.evaluate(
        () =>
          document.getElementById('ask').offsetTop + document.getElementById('m-ask1').offsetTop,
      ),
    );
    await page.waitForFunction(
      () => window.__constellationProbe.ask.show === 1 && window.__constellationProbe.ask.ready,
      null,
      { timeout: 120_000 },
    );
    await page.click(`.ask__q[data-q="${QUESTION}"]`);
    await page.waitForFunction((id) => window.__constellationProbe.ask.shown?.id === id, QUESTION, {
      timeout: 120_000,
    });
    run.cases.answer = await rest();
    await page.click('#ask-clear');
    pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    await to(pageHeight - WINDOW.height);
    run.cases.foot = await rest();
    await to(0);
    await sleep(1500);
    // The whole page, a step at every animation frame, to the foot and then back to the top.
    const scroll = async (direction) => {
      await begin(page);
      const reached = await page.evaluate(
        ({ by, step }) =>
          new Promise((done) => {
            const last = document.documentElement.scrollHeight - window.innerHeight;
            const tick = () => {
              const next = Math.min(last, Math.max(0, window.scrollY + by * step));
              window.scrollTo(0, next);
              if ((by > 0 && next >= last) || (by < 0 && next <= 0)) done(next);
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
        { by: direction, step: STEP_PX },
      );
      const measured = figures(await end(page));
      measured.reachedPx = Math.round(reached);
      return measured;
    };
    run.cases.scrollDown = await scroll(1);
    run.cases.scrollUp = await scroll(-1);
    run.endedAs = await page.evaluate(() => window.__constellationProbe.render.level);
    run.passes =
      run.startedAs === 'full' &&
      run.endedAs === 'full' &&
      CASES.every(({ key }) => run.cases[key].passes);
    runs.push(run);
    console.log(JSON.stringify(run));
    await context.close();
  }
  await browser.close();
} finally {
  server.kill();
}

const misses = runs.flatMap((run) =>
  CASES.filter(({ key }) => !run.cases[key].passes).map(
    ({ key, name }) =>
      `run ${String(run.run)}, ${name}: ${String(run.cases[key].picturesPerSecond)} pictures a second, ${String(run.cases[key].withinSharePercent)} percent of frames within ${String(FRAME_LIMIT_MS)} ms`,
  ),
);
const allFull = runs.every((run) => run.startedAs === 'full' && run.endedAs === 'full');
const passes = runs.length > 0 && runs.every((run) => run.passes);
const report = {
  made_by: `node tools/measure-desktop-frames.mjs --runs ${String(RUNS)}`,
  measured_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  system: `${type()} ${release()}, ${arch()}, ${String(cpus().length)} logical processors`,
  browser: `${browserName}, headless, a window of ${String(WINDOW.width)} by ${String(WINDOW.height)}, one device pixel for each CSS pixel`,
  graphics,
  headless: true,
  headed_run: 'not taken',
  objects,
  page_height_px: pageHeight,
  scroll_step_px_per_frame: STEP_PX,
  rest_seconds: REST_MS / 1000,
  passes_when: {
    pictures_per_second_at_least: TARGET_FPS,
    percent_of_frames_no_longer_than_limit_at_least: TARGET_SHARE,
    frame_limit_ms: FRAME_LIMIT_MS,
    in: 'every case of every run',
  },
  passes,
  misses,
  runs,
};
const cell = (measured) =>
  `${String(measured.picturesPerSecond)}, ${String(measured.withinSharePercent)}%, ${String(measured.longestFrameMs)} ms${measured.passes ? '' : ' (MISS)'}`;
const text = `# The full picture at a desk: pictures a second

Written by \`${report.made_by}\`.

- Measured: ${report.measured_utc}
- System: ${report.system}
- Browser: ${report.browser}; graphics: ${report.graphics}
- Objects drawn: ${report.objects.toLocaleString('en-US')}
- Picture: ${allFull ? 'the full one at the start and the end of every run' : 'NOT the full one in every run: see the JSON'}; canvas ${runs[0]?.canvas ?? 'not read'} pixels
- Page: ${String(report.page_height_px)} pixels high

**The run is headless.** The browser has no window on a screen: its frames are paced by its own clock of 60 a second, not by a display, and nothing else is drawn beside the page. **A run in a window on a screen was not taken**: on this machine it would open a window on the desktop in use, and no virtual display is installed. So these figures say what the page costs the processor and the graphics processor in this browser; they do not show the page on a display. One machine, one browser.

Passes when, in every case of every run: at least ${String(TARGET_FPS)} pictures a second on average, and at least ${String(TARGET_SHARE)} percent of animation frames no longer than ${String(FRAME_LIMIT_MS)} ms. Both figures were written down before the measurement.

**Result: ${passes ? `met in all ${String(runs.length)} runs` : 'MISSED'}.**${misses.length === 0 ? '' : ` Outside the figures: ${misses.join('; ')}.`}

Each cell: pictures really drawn a second on average, the share of animation frames no longer than ${String(FRAME_LIMIT_MS)} ms, the longest frame.

| Case | ${runs.map((run) => `Run ${String(run.run)}`).join(' | ')} |
|---|${runs.map(() => '---').join('|')}|
${CASES.map(({ key, name }) => `| ${name} | ${runs.map((run) => cell(run.cases[key])).join(' | ')} |`).join('\n')}

Each run is a new visit. "At rest" is ${String(REST_MS / 1000)} seconds, begun a second and a half after the page has caught up with the scroll. The scripted scroll moves the page ${String(STEP_PX)} pixels at every animation frame from the top to the foot (${runs.map((run) => `${String(run.cases.scrollDown.seconds)} s`).join(', ')}) and back (${runs.map((run) => `${String(run.cases.scrollUp.seconds)} s`).join(', ')}); it sets the scroll position itself, so it is not a wheel or a finger. The share of frames is cut to a tenth of a percent, not rounded up. Dragging the globe and following a picked object are not in this measure. The counts of frames and the seconds of each case are in \`desktop.json\`.
`;
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, 'desktop.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(resolve(OUT, 'desktop.md'), text);
console.log(text);
process.exit(passes ? 0 : 1);
