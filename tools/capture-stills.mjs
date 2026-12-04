/**
 * Makes the still pictures the page shows where it cannot draw the moving
 * one: photographs of this page's own picture, for each resting place, in
 * two shapes.
 *
 *   npm run build
 *   node tools/capture-stills.mjs
 *
 * It serves the built site on the loopback address, opens it in the Chrome
 * installed on the machine, goes to each resting place, hides everything
 * but the picture (the words, the labels, the darkening behind the words)
 * and photographs the canvas. The pictures are saved as JPEG in
 * `public/stills/`, and `public/stills/stills.json` records the instant they
 * were made, how many objects the page drew then and how many were above the
 * observer, each file's size and SHA-256, and the browser. The page reads
 * that record and says when its still pictures were made.
 *
 * The desk shape is 1600 x 1000. The tall shape is 864 x 1872, composed at
 * 360 x 780, the narrowest phone the layout is made for, so the Earth clears
 * the words on every wider phone too. Both are taken with the full picture.
 *
 * Nothing is requested from any network. Another browser version or another
 * graphics card can give other bytes, so the pictures are committed and the
 * record says what made them. Optional: --port=<number>, --dist=<folder>.
 */
/* global window, document, setTimeout, fetch */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'public/stills');
const option = (name) =>
  process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
const PORT = Number(option('port') ?? 4186);
const DIST = resolve(ROOT, option('dist') ?? 'dist');
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const QUALITY = 84;
const SHAPES = [
  { key: 'desk', viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 },
  { key: 'port', viewport: { width: 360, height: 780 }, deviceScaleFactor: 2.4 },
];
/** The picture alone: no words, no labels, no darkening behind words. */
const PICTURE_ALONE = `
  .story, .chrome, .credit, .pin, .stage__shade, .chrome__veil { visibility: hidden !important; }
  .stage__picture { transition: none !important; }
`;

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
    '--outDir',
    DIST,
  ],
  { cwd: ROOT, stdio: 'ignore' },
);

mkdirSync(OUT, { recursive: true });
const record = {
  made_by: 'node tools/capture-stills.mjs',
  browser: '',
  made_ms: 0,
  drawn: 0,
  above: 0,
  jpeg_quality: QUALITY,
  shapes: {},
  places: ['now', 'whose', 'bare', 'today', 'junk', 'dash', 'ask'],
  files: [],
};
try {
  await untilServed();
  // The graphics card is used where there is one, so the pictures are the page as a visitor sees it.
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
  });
  record.browser = `Chrome ${browser.version()}`;
  for (const shape of SHAPES) {
    const context = await browser.newContext({
      viewport: shape.viewport,
      deviceScaleFactor: shape.deviceScaleFactor,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto(`${BASE}?probe&picture=full`);
    await page.waitForFunction(
      () =>
        window.__constellationProbe?.dash?.ready === true &&
        window.__constellationProbe.story.ready &&
        window.__constellationProbe.trailEnds > 0,
      null,
      { timeout: 120_000 },
    );
    // The larger pictures of the Earth are in by now on the loopback address; a moment for them to be drawn.
    await sleep(4000);
    await page.addStyleTag({ content: PICTURE_ALONE });
    const places = await page.evaluate(() => {
      const top = (id) => document.getElementById(id).offsetTop;
      const how = top('how');
      return {
        now: 0,
        whose: top('whose') + top('arrive'),
        bare: how + top('m-dial0'),
        today: how + top('m-dial1') + 40,
        junk: how + top('m-junk1') + 40,
        dash: top('overhead') + top('m-home1') + 20,
        ask: top('ask') + top('m-ask1'),
      };
    });
    record.shapes[shape.key] = {
      width: Math.round(shape.viewport.width * shape.deviceScaleFactor),
      height: Math.round(shape.viewport.height * shape.deviceScaleFactor),
      composed_at: shape.viewport,
    };
    for (const place of record.places) {
      await page.evaluate((to) => window.scrollTo(0, to), places[place]);
      await page.waitForFunction(() => window.__constellationProbe.story.caught, null, {
        timeout: 30_000,
      });
      await sleep(1800);
      if (shape.key === 'desk' && place === 'now') {
        const seen = await page.evaluate(() => ({
          timeMs: window.__constellationProbe.frameTimeMs,
          drawn: window.__constellationProbe.placedCount,
          above: window.__constellationProbe.aboveCount,
        }));
        record.made_ms = seen.timeMs;
        record.drawn = seen.drawn;
        record.above = seen.above;
      }
      const name = `${shape.key}-${place}.jpg`;
      const bytes = await page.screenshot({ type: 'jpeg', quality: QUALITY });
      writeFileSync(resolve(OUT, name), bytes);
      record.files.push({
        path: `public/stills/${name}`,
        bytes: bytes.length,
        sha256: sha256(bytes),
      });
    }
    await context.close();
  }
  await browser.close();
} finally {
  server.kill();
}
record.bytes = record.files.reduce((sum, file) => sum + file.bytes, 0);
writeFileSync(resolve(OUT, 'stills.json'), `${JSON.stringify(record, null, 2)}\n`);
console.log(JSON.stringify(record, null, 2));
