/**
 * Takes the pictures the README shows, from the application's own page.
 *
 *   npm run build
 *   node tools/capture-readme.mjs
 *
 * It serves the built site on the loopback address, opens it in the Chrome
 * installed on the machine, waits until the points are placed and the larger
 * pictures of the Earth are drawn, and photographs the window as a visitor
 * sees it, words included:
 *
 *   docs/images/first-screen-1440x900.png   the first screen at a desk
 *   docs/images/dashboard-1440x900.png      the dashboard by its direct address
 *   docs/images/phone-430x932.png           the first screen in an emulated phone
 *
 * and writes docs/images/images.json: the instant each was made, the browser,
 * and each file's size and SHA-256. The phone picture is Chrome's emulation
 * of a phone on this machine (430 by 932, two device pixels for each CSS
 * pixel, touch), not a phone. Motion is reduced, so the camera does not move
 * while the picture is taken.
 *
 * Nothing is requested from any network. Optional: --port=<number>.
 */
/* global window, setTimeout, fetch */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'docs/images');
const option = (name) =>
  process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
const PORT = Number(option('port') ?? 4188);
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const PHONE_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const SHOTS = [
  {
    file: 'first-screen-1440x900.png',
    what: 'The first screen at a desk',
    address: '?probe',
    context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    dashboard: false,
  },
  {
    file: 'dashboard-1440x900.png',
    what: 'The dashboard by its direct address',
    address: '?probe&view=dashboard',
    context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    dashboard: true,
  },
  {
    file: 'phone-430x932.png',
    what: 'The first screen in an emulated phone, not a phone',
    address: '?probe',
    context: {
      viewport: { width: 430, height: 932 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      userAgent: PHONE_AGENT,
    },
    dashboard: false,
  },
];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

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
  ],
  { cwd: ROOT, stdio: 'ignore' },
);

mkdirSync(OUT, { recursive: true });
const record = { made_by: 'node tools/capture-readme.mjs', browser: '', files: [] };
try {
  await untilServed();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
  });
  record.browser = `Chrome ${browser.version()}, headless`;
  for (const shot of SHOTS) {
    const context = await browser.newContext({ ...shot.context, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(BASE + shot.address);
    await page.waitForFunction(
      (dashboard) => {
        const probe = window.__constellationProbe;
        if (probe === undefined || !(probe.trailEnds > 0)) return false;
        return dashboard ? probe.dash?.ready === true : true;
      },
      shot.dashboard,
      { timeout: 120_000 },
    );
    // The larger pictures of the Earth are in by now on the loopback address; a moment for them to be drawn.
    await sleep(6000);
    const made = new Date().toISOString();
    const bytes = await page.screenshot({ type: 'png' });
    writeFileSync(resolve(OUT, shot.file), bytes);
    record.files.push({
      file: shot.file,
      what: shot.what,
      made_utc: made,
      window: shot.context.viewport,
      device_pixels_per_css_pixel: shot.context.deviceScaleFactor,
      bytes: bytes.length,
      sha256: sha256(bytes),
    });
    console.log(`${shot.file}  ${String(bytes.length)} bytes`);
    await context.close();
  }
  await browser.close();
  writeFileSync(resolve(OUT, 'images.json'), `${JSON.stringify(record, null, 2)}\n`);
  console.log('-> docs/images/images.json');
} finally {
  server.kill();
}
