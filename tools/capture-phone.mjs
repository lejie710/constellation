/**
 * Takes pictures of the phone layout for looking at: every resting place of
 * the page at three phone sizes, the page with still pictures at a phone's
 * and a desk's size, and a phone held sideways.
 *
 * The phone is Chrome's emulation of one: the window's size, three device
 * pixels for each CSS pixel, touch, and a phone's user-agent string. The
 * engine is Chrome's and the graphics are this machine's. Chrome reports no
 * safe areas, so with --notch the tool stands in for a phone's by giving the
 * page's own custom properties the values of a tall phone held upright
 * (59 px at the top, 34 px at the bottom); without it they are 0.
 *
 * It serves a built site on the loopback address and saves the pictures into
 * `captures/`, which is not committed, with `captures/phone-report.json`:
 * the pictures, each place's words, every address asked for that was not the
 * loopback address, and what the pages wrote to the console.
 *
 * Run `npm run build` first, then: node tools/capture-phone.mjs
 * Optional: --size=430 for one size; --notch; --picture=lighter (or full,
 * lightest, still) to force a level; --dist=<folder>; --port=<number>.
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
const flag = (name) => process.argv.includes(`--${name}`);
const PORT = Number(option('port') ?? 4185);
const DIST = resolve(ROOT, option('dist') ?? 'dist');
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const ONLY = option('size');
const PICTURE = option('picture') ?? 'lighter';
const NOTCH = flag('notch');
/** A phone's user-agent string. The page never reads it; it is here so the emulation is whole. */
const PHONE_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const PHONES = [
  { width: 430, height: 932 },
  { width: 390, height: 844 },
  { width: 360, height: 780 },
].filter((size) => ONLY === undefined || String(size.width) === ONLY);
const SAFE_AREAS = 'html:root { --safe-t: 59px; --safe-b: 34px; }';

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

const report = {
  picture: PICTURE,
  notch: NOTCH,
  pictures: [],
  places: {},
  outside: [],
  console: [],
};
mkdirSync(OUT, { recursive: true });

/** The scroll position of each resting place, read from the page's own marks. */
const placesOf = (page) =>
  page.evaluate(() => {
    const top = (id) => document.getElementById(id).offsetTop;
    const how = top('how');
    return {
      stop1: 0,
      stop2: top('whose') + top('arrive'),
      first: how + top('m-dial0'),
      today: how + top('m-dial1') + 40,
      junk: how + top('m-junk1') + 40,
      dashboard: top('overhead') + top('m-home1') + 20,
      notes:
        document.querySelector('.w-rest') === null
          ? null
          : Math.round(
              document.querySelector('.w-rest').getBoundingClientRect().top +
                window.scrollY +
                0.2 * window.innerHeight -
                120,
            ),
      ask: top('ask') + top('m-ask1'),
      foot: document.documentElement.scrollHeight - window.innerHeight,
    };
  });

async function watch(page, label) {
  page.on('request', (request) => {
    if (new URL(request.url()).hostname !== '127.0.0.1') report.outside.push(request.url());
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      report.console.push(`${label}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => report.console.push(`${label}: ${error.message}`));
}

async function tour(page, label, still) {
  const shot = async (name) => {
    const file = `phone-${name}-${label}.png`;
    await page.screenshot({ path: resolve(OUT, file) });
    report.pictures.push(file);
    report.places[`${name}-${label}`] = await page.evaluate(() => ({
      render: document.documentElement.dataset.render,
      layout: document.documentElement.dataset.layout,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      scroll: Math.round(window.scrollY),
    }));
  };
  await page.goto(`${BASE}?probe&picture=${PICTURE}`);
  if (NOTCH) await page.addStyleTag({ content: SAFE_AREAS });
  await page.waitForFunction(
    () =>
      window.__constellationProbe?.dash?.ready === true && window.__constellationProbe.ask != null,
    null,
    { timeout: 90_000 },
  );
  await sleep(still ? 1500 : 6500);
  const places = await placesOf(page);
  for (const [name, y] of Object.entries(places)) {
    if (y === null) continue;
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await page.waitForFunction(() => window.__constellationProbe.story.caught, null, {
      timeout: 30_000,
    });
    await sleep(name === 'stop1' ? 500 : 2600);
    await shot(name);
    if (name === 'ask') {
      await page.locator('.ask__q[data-q="working_launched_since"]').click();
      await page.waitForFunction(
        () => window.__constellationProbe.ask.shown?.id === 'working_launched_since',
        null,
        { timeout: 60_000 },
      );
      await sleep(2600);
      await shot('answer');
      await page.locator('#ask-clear').click();
    }
  }
}

try {
  await untilServed();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const size of PHONES) {
    const context = await browser.newContext({
      viewport: size,
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
      userAgent: PHONE_AGENT,
    });
    const page = await context.newPage();
    const label = `${String(size.width)}${PICTURE === 'still' ? '-still' : ''}`;
    await watch(page, label);
    await tour(page, label, PICTURE === 'still');
    await context.close();
  }
  if (ONLY === undefined || ONLY === 'sideways') {
    const context = await browser.newContext({
      viewport: { width: 932, height: 430 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
      userAgent: PHONE_AGENT,
    });
    const page = await context.newPage();
    await watch(page, 'sideways');
    await page.goto(`${BASE}?probe&picture=${PICTURE}`);
    await page.waitForFunction(() => window.__constellationProbe?.live === true, null, {
      timeout: 90_000,
    });
    await sleep(6500);
    await page.screenshot({ path: resolve(OUT, 'phone-sideways.png') });
    report.pictures.push('phone-sideways.png');
    await context.close();
  }
  if (ONLY === undefined || ONLY === 'desk-still') {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await watch(page, 'desk-still');
    const picture = PICTURE;
    report.picture = `${picture} (and still at 1440)`;
    await page.goto(`${BASE}?probe&picture=still`);
    await page.waitForFunction(
      () =>
        window.__constellationProbe?.dash?.ready === true &&
        window.__constellationProbe.ask != null,
      null,
      { timeout: 90_000 },
    );
    await sleep(1500);
    const places = await placesOf(page);
    for (const [name, y] of Object.entries(places)) {
      if (y === null) continue;
      await page.evaluate((to) => window.scrollTo(0, to), y);
      await sleep(2200);
      const file = `desk-still-${name}-1440.png`;
      await page.screenshot({ path: resolve(OUT, file) });
      report.pictures.push(file);
    }
    await page.close();
  }
  await browser.close();
} finally {
  server.kill();
}
writeFileSync(resolve(OUT, 'phone-report.json'), `${JSON.stringify(report, null, 1)}\n`);
console.log(JSON.stringify(report, null, 1));
