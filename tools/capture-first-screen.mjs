// Takes pictures of the first screen in the installed Chrome, on the real
// graphics processor, and measures the frame rate at rest.
//
//   npm run build
//   npm run preview            (in another terminal; serves 127.0.0.1:4173)
//   node tools/capture-first-screen.mjs [--out captures] [--seconds 10]
//
// The pictures go to a folder git ignores. They are for a person to look at:
// no test compares pixels. The frame rate printed here is a reading, not the
// project's declared measure, which has its own script and evidence.
/* global window, document, performance, requestAnimationFrame */
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && args[at + 1] !== undefined ? args[at + 1] : fallback;
};
const OUT = resolve(import.meta.dirname, '..', option('out', 'captures'));
const SECONDS = Number(option('seconds', '10'));
const URL = option('url', 'http://127.0.0.1:4173/?probe');
const SIZES = [
  [1440, 900],
  [1280, 720],
  [1920, 1080],
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const report = { url: URL, browser: `Chrome ${browser.version()}`, sizes: [] };

for (const [width, height] of SIZES) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  const started = Date.now();
  await page.goto(URL);
  await page.waitForFunction(() => window.__constellationProbe?.live === true, null, {
    timeout: 60_000,
  });
  const liveAfterMs = Date.now() - started;
  await page.waitForFunction(
    () =>
      window.__constellationProbe?.settled === true && window.__constellationProbe.trailEnds > 0,
    null,
    { timeout: 60_000 },
  );
  await page.waitForTimeout(2500);
  const name = `stop1-${String(width)}.png`;
  await page.screenshot({ path: resolve(OUT, name) });
  const measured = await page.evaluate(
    (seconds) =>
      new Promise((done) => {
        const gaps = [];
        let last = performance.now();
        const end = last + seconds * 1000;
        const step = (now) => {
          gaps.push(now - last);
          last = now;
          if (now < end) requestAnimationFrame(step);
          else {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl2');
            const info = gl?.getExtension('WEBGL_debug_renderer_info');
            gaps.sort((a, b) => a - b);
            const total = gaps.reduce((sum, gap) => sum + gap, 0);
            done({
              frames: gaps.length,
              framesPerSecond: Math.round((gaps.length / total) * 10000) / 10,
              frameMs95: Math.round((gaps[Math.floor(gaps.length * 0.95)] ?? 0) * 10) / 10,
              frameMsLongest: Math.round((gaps[gaps.length - 1] ?? 0) * 10) / 10,
              graphics: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'not reported',
              probe: { ...window.__constellationProbe },
              sentence: document.querySelector('#s1')?.textContent?.replace(/\s+/g, ' ').trim(),
              small: document.querySelector('#rule')?.textContent,
            });
          }
        };
        requestAnimationFrame(step);
      }),
    SECONDS,
  );
  report.sizes.push({ width, height, picture: name, liveAfterMs, ...measured, problems });
  console.log(
    `${String(width)}x${String(height)}: ${String(measured.framesPerSecond)} pictures a second, ` +
      `95% of frames within ${String(measured.frameMs95)} ms, longest ${String(measured.frameMsLongest)} ms; ` +
      `${measured.graphics}; problems: ${String(problems.length)}`,
  );
  await page.close();
}

await browser.close();
await writeFile(resolve(OUT, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
