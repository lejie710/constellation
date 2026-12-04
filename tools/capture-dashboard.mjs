/**
 * Takes pictures of the dashboard's states for looking at, and measures its
 * frame rate at rest, while the globe is dragged and while the camera
 * follows an object.
 *
 * It serves the built site on the loopback address, opens it in the Chrome
 * installed on the machine with the graphics card in use, and saves one
 * picture per state and window size into `captures/`, which is not
 * committed. `captures/dashboard-report.json` lists the pictures, the
 * graphics renderer the browser named, the frame times, every address the
 * pages asked for that was not the loopback address, and what the pages
 * wrote to the console.
 *
 * Run `npm run build` first, then: node tools/capture-dashboard.mjs
 * Optional: --size=1440 for one window size only.
 */
/* global window, document, performance, requestAnimationFrame, setTimeout, fetch */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'captures');
const PORT = 4181;
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const ONLY = process.argv.find((argument) => argument.startsWith('--size='))?.slice(7);
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
].filter((size) => ONLY === undefined || String(size.width) === ONLY);
const LONDON = { latitude: 51.5074, longitude: -0.1278 };
const SHORTCUTS = [
  { name: 'station', label: 'The space station' },
  { name: 'css', label: 'China’s space station' },
  { name: 'hubble', label: 'Hubble' },
  { name: 'measat', label: 'MEASAT 3D' },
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

const report = { pictures: [], renderer: '', frameRates: [], elsewhere: [], console: [] };
let browser;

/** A page that notes what it asks for and what it says. */
async function open(context, address) {
  const page = await context.newPage();
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(BASE) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      report.elsewhere.push(url);
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      report.console.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => report.console.push(`error: ${error.message}`));
  await page.goto(address);
  await page.waitForFunction(() => window.__constellationProbe?.dash?.ready === true, null, {
    timeout: 120_000,
  });
  return page;
}

/** Scrolls to the dashboard and waits until it is the screen at rest. */
async function toDashboard(page) {
  await page.evaluate(() => {
    // The dashboard at rest is where the way home ends: the page goes on below it.
    window.scrollTo(0, window.__constellationProbe.story.landmarksPx[8] ?? 0);
  });
  await page.waitForFunction(() => window.__constellationProbe.dash.active === true, null, {
    timeout: 60_000,
  });
}

async function shot(page, name, size) {
  const file = `dashboard-${name}-${String(size.width)}.png`;
  await page.screenshot({ path: resolve(OUT, file) });
  report.pictures.push(file);
}

/** The frame rate over a few seconds, as the page's own animation frames. */
async function frameRate(page, what, size, seconds = 5) {
  const frames = await page.evaluate(
    (ms) =>
      new Promise((done) => {
        const times = [];
        let last = performance.now();
        const start = last;
        const tick = (now) => {
          times.push(now - last);
          last = now;
          if (now - start >= ms) done(times.slice(1));
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    seconds * 1000,
  );
  const total = frames.reduce((sum, ms) => sum + ms, 0);
  const sorted = [...frames].sort((a, b) => a - b);
  report.frameRates.push({
    what,
    width: size.width,
    height: size.height,
    frames: frames.length,
    framesPerSecond: Math.round((frames.length * 10000) / total) / 10,
    worstFrameMs: Math.round((sorted[sorted.length - 1] ?? 0) * 10) / 10,
    framesOver34Ms: frames.filter((ms) => ms > 34).length,
  });
}

/** A point of the picture with an object above the observer under it and no words over it. */
async function objectToClick(page) {
  return page.evaluate(() => {
    const probe = window.__constellationProbe;
    const dash = probe.dash;
    let best = null;
    for (let i = 0; i < probe.objects; i += 7) {
      const at = dash.screenOf(i);
      if (!at.visible) continue;
      const under = document.elementFromPoint(at.x, at.y);
      if (under === null || under.closest('#stage') === null) continue;
      const fromCentre = Math.hypot(
        at.x - window.innerWidth * 0.62,
        at.y - window.innerHeight * 0.5,
      );
      if (best === null || fromCentre < best.fromCentre) best = { x: at.x, y: at.y, fromCentre };
    }
    return best;
  });
}

try {
  await untilServed();
  mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  for (const size of SIZES) {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1 });
    let page = await open(context, `${BASE}?probe`);
    report.renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'not stated';
    });

    // At rest, reached by scrolling.
    await toDashboard(page);
    await sleep(6000);
    await shot(page, 'rest', size);
    await frameRate(page, 'at rest', size);

    // An object picked by a real click.
    const target = await objectToClick(page);
    if (target !== null) {
      await page.mouse.click(target.x, target.y);
      await page.waitForFunction(
        () => window.__constellationProbe.dash.picked?.facts != null,
        null,
        {
          timeout: 20_000,
        },
      );
      await sleep(1200);
      await shot(page, 'picked', size);
      await page.keyboard.press('Escape');
    }

    // The globe dragged with the mouse, then let go.
    const from = { x: size.width * 0.66, y: size.height * 0.45 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    const dragging = frameRate(page, 'while dragging', size, 4);
    for (let step = 1; step <= 220; step++) {
      await page.mouse.move(from.x - step * 1.4, from.y + Math.sin(step / 30) * 60);
      await sleep(16);
    }
    await dragging;
    await sleep(300);
    await page.mouse.up();
    await sleep(1500);
    await shot(page, 'dragged', size);
    await page.getByRole('button', { name: /^Back to/ }).click();
    await sleep(3500);

    // The four shortcuts: fly, pick, follow.
    for (const shortcut of SHORTCUTS) {
      await page.getByRole('button', { name: shortcut.label, exact: true }).click();
      await page.waitForFunction(
        () => window.__constellationProbe.dash.picked?.facts != null,
        null,
        { timeout: 20_000 },
      );
      await sleep(5000);
      if (shortcut.name === 'station') await frameRate(page, 'following the space station', size);
      await shot(page, shortcut.name, size);
      await page.getByRole('button', { name: 'Clear', exact: true }).click();
      await sleep(3000);
    }
    await page.close();

    // The direct address.
    page = await open(context, `${BASE}?probe&view=dashboard`);
    await page.waitForFunction(() => window.__constellationProbe.dash.active === true, null, {
      timeout: 60_000,
    });
    await sleep(6000);
    await shot(page, 'direct', size);
    await page.close();
    await context.close();

    // A visitor who shares a location, and one who does not.
    const away = await browser.newContext({
      viewport: size,
      deviceScaleFactor: 1,
      geolocation: LONDON,
      permissions: ['geolocation'],
    });
    page = await open(away, `${BASE}?probe&view=dashboard`);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await page.waitForFunction(() => window.__constellationProbe.dash.both !== null, null, {
      timeout: 30_000,
    });
    await sleep(6000);
    await shot(page, 'away', size);
    await away.close();

    const denied = await browser.newContext({
      viewport: size,
      deviceScaleFactor: 1,
      permissions: [],
    });
    page = await open(denied, `${BASE}?probe&view=dashboard`);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await page.waitForFunction(() => window.__constellationProbe.dash.location !== 'asking', null, {
      timeout: 30_000,
    });
    await sleep(3000);
    await shot(page, 'denied', size);
    await denied.close();
  }
  writeFileSync(resolve(OUT, 'dashboard-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server.kill();
}
