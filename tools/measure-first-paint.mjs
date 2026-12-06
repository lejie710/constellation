/* global window, document, performance, MutationObserver, URL, fetch */
// Measures the first paint of the built site as the declared measure states it
// and writes evidence/first-paint/report.md and report.json.
//
//   npm run build
//   node tools/measure-first-paint.mjs [--runs 3] [--phone] [--out <folder>]
//   node tools/measure-first-paint.mjs --live <address of the published site>
//
// With --live nothing is served here: the published site is loaded from its
// own host, throttled and unthrottled, and the result is written as live.md
// and live.json. The browser is started so that it can find no host but that
// one, which keeps the page's own refresh from reaching the publisher of the
// elements during a measurement. Every request of the page and of its workers
// is watched: another host that was asked for is listed, and one that answered
// ends the measurement as an error.
//
// With --phone the same measurement is made in Chrome's emulation of a phone
// (a window of 430 by 932, three device pixels for each CSS pixel, touch) with
// the lighter picture, and written beside the first as phone.md and phone.json.
// It is this machine's processor and graphics behind a phone's window, not a
// phone. With --out the reports go to another folder, for a trial that is not
// evidence.
//
// The measure, written down before this script existed: from a cold cache on a
// connection throttled to 1.6 megabits a second with 150 ms delay, the first
// sentence and the picture of the Earth within 3 seconds and points moving
// within 10 seconds; on an unthrottled connection, points moving within 3
// seconds. A result outside a limit is written as a miss.
//
// What is measured, in milliseconds from the start of the navigation:
//   sentence  the browser's first contentful paint: the sentence is in the page itself
//   earth     the Earth, drawn from its pictures, fully shown: the canvas has ended its fade-in.
//             The moment the fade begins is recorded beside it and is not what is judged
//   points    the first picture with every object placed by the orbit worker
//
// The site is served by this script on 127.0.0.1 from dist/, with its text
// files compressed beforehand. Which compression a host uses decides the
// result, so each is measured: gzip at level 6 (what a host that compresses as
// it serves does by default), gzip at level 9 and brotli at quality 11 (what a
// host can serve when the files are compressed ahead of time), and none.
// Chrome runs headless on the machine's graphics processor; the throttle is
// the browser's own network emulation.
import { createServer } from 'node:http';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';
import { arch, cpus, release, type } from 'node:os';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = resolve(ROOT, 'dist');
const args = process.argv.slice(2);
const PHONE = args.includes('--phone');
const OUT = resolve(
  ROOT,
  args.includes('--out') ? (args[args.indexOf('--out') + 1] ?? '') : 'evidence/first-paint',
);
const WINDOW = PHONE ? { width: 430, height: 932 } : { width: 1440, height: 900 };
const LIVE = args.includes('--live') ? (args[args.indexOf('--live') + 1] ?? '') : null;
if (LIVE !== null && !(LIVE.startsWith('https://') && LIVE.endsWith('/'))) {
  throw new Error('--live needs an https address that ends in a slash.');
}
const LIVE_HOST = LIVE === null ? null : new URL(LIVE).hostname;
const NAME = LIVE !== null ? (PHONE ? 'live-phone' : 'live') : PHONE ? 'phone' : 'report';
const RUNS = args.includes('--runs') ? Number(args[args.indexOf('--runs') + 1]) || 3 : 3;

const LIMITS = { throttled: { earthMs: 3000, pointsMs: 10000 }, unthrottled: { pointsMs: 3000 } };
const THROTTLE = { megabitsPerSecond: 1.6, delayMs: 150 };
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.csv', '.json', '.svg', '.txt', '.map']);

async function filesUnder(folder) {
  const found = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) found.push(...(await filesUnder(path)));
    else found.push(path);
  }
  return found;
}

/** Every file of dist/, read once, with its compressed forms. */
async function loadSite() {
  const site = new Map();
  for (const path of await filesUnder(DIST)) {
    const bytes = await readFile(path);
    const extension = extname(path);
    const url = `/${relative(DIST, path).replaceAll('\\', '/')}`;
    const entry = { type: TYPES[extension] ?? 'application/octet-stream', none: bytes };
    if (COMPRESSIBLE.has(extension)) {
      entry.gzip6 = gzipSync(bytes, { level: 6 });
      entry.gzip9 = gzipSync(bytes, { level: 9 });
      entry.br = brotliCompressSync(bytes, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
      });
    }
    site.set(url, entry);
  }
  return site;
}

function serve(site, encoding) {
  const sent = [];
  const server = createServer((request, response) => {
    const path = (request.url ?? '/').split('?')[0];
    const entry = site.get(path === '/' ? '/index.html' : path);
    if (entry === undefined) {
      response.writeHead(404).end();
      return;
    }
    const body = entry[encoding] ?? entry.none;
    const headers = { 'Content-Type': entry.type, 'Content-Length': body.length };
    if (entry[encoding] !== undefined && encoding !== 'none')
      headers['Content-Encoding'] = encoding === 'br' ? 'br' : 'gzip';
    sent.push({ path, bytes: body.length });
    response.writeHead(200, headers).end(body);
  });
  return new Promise((done) => {
    server.listen(0, '127.0.0.1', () => {
      done({
        server,
        sent,
        url: `http://127.0.0.1:${String(server.address().port)}/?probe${PHONE ? '&picture=lighter' : ''}`,
      });
    });
  });
}

/** Runs in the page before anything else: notes when each state of the page begins. */
function watch() {
  window.__firstPaint = {};
  const note = () => {
    const marks = window.__firstPaint;
    const root = document.documentElement;
    if (root === null) return;
    if (root.classList.contains('has-picture') && marks.earthBegins === undefined) {
      marks.earthBegins = performance.now();
      // The Earth counts from when it is fully shown: the canvas's own opacity, read every picture.
      const canvas = document.querySelector('#picture');
      const shown = () => {
        if (canvas !== null && Number(window.getComputedStyle(canvas).opacity) >= 0.99) {
          marks.earth = performance.now();
        } else {
          window.requestAnimationFrame(shown);
        }
      };
      shown();
    }
    if (root.classList.contains('is-live') && marks.points === undefined) {
      marks.points = performance.now();
    }
  };
  // The document has no root element yet when this runs, so the whole document is watched.
  new MutationObserver(note).observe(document, {
    attributes: true,
    subtree: true,
    attributeFilter: ['class'],
  });
}

async function run(browser, site, encoding, throttled) {
  const local = LIVE === null ? await serve(site, encoding) : null;
  const url = local?.url ?? `${LIVE}?probe${PHONE ? '&picture=lighter' : ''}`;
  const context = await browser.newContext(
    PHONE
      ? { viewport: WINDOW, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
      : { viewport: WINDOW },
  );
  const page = await context.newPage();
  await page.addInitScript(watch);
  const session = await context.newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled', { cacheDisabled: true });
  // From the published host, the bytes are the length the host declared for each body it sent.
  const asked = new Map();
  // Other hosts are watched on the context and not on the page's session: the request for newer
  // elements is made by a worker, and the page's session does not report a worker's requests.
  const elsewhere = new Set();
  const answeredElsewhere = new Set();
  const otherHost = (address) => {
    if (LIVE_HOST === null || !address.startsWith('http')) return null;
    const host = new URL(address).hostname;
    return host === LIVE_HOST ? null : host;
  };
  context.on('request', (request) => {
    const host = otherHost(request.url());
    if (host !== null) elsewhere.add(host);
  });
  context.on('response', (response) => {
    const host = otherHost(response.url());
    if (host !== null) answeredElsewhere.add(host);
  });
  session.on('Network.requestWillBeSent', (event) => {
    asked.set(event.requestId, { url: event.request.url });
  });
  session.on('Network.responseReceived', (event) => {
    const one = asked.get(event.requestId);
    if (one === undefined) return;
    const headers = Object.fromEntries(
      Object.entries(event.response.headers).map(([name, value]) => [name.toLowerCase(), value]),
    );
    one.encoding = headers['content-encoding'] ?? 'none';
    if (headers['content-length'] !== undefined) one.bytes = Number(headers['content-length']);
  });
  if (throttled) {
    const bytesPerSecond = (THROTTLE.megabitsPerSecond * 1_000_000) / 8;
    await session.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: THROTTLE.delayMs,
      downloadThroughput: bytesPerSecond,
      uploadThroughput: bytesPerSecond,
    });
  }
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(
    () => window.__firstPaint?.points !== undefined && window.__firstPaint.earth !== undefined,
    null,
    { timeout: 60_000 },
  );
  // One more picture, so the mark is of points on screen and not of a class name.
  const result = await page.evaluate(
    () =>
      new Promise((done) => {
        const paint = performance
          .getEntriesByType('paint')
          .find((entry) => entry.name === 'first-contentful-paint');
        const graphics = (() => {
          const gl = document.createElement('canvas').getContext('webgl2');
          const info = gl?.getExtension('WEBGL_debug_renderer_info');
          return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'not reported';
        })();
        done({
          sentenceMs: Math.round(paint?.startTime ?? Number.NaN),
          earthBeginsMs: Math.round(window.__firstPaint.earthBegins),
          earthMs: Math.round(window.__firstPaint.earth),
          pointsMs: Math.round(window.__firstPaint.points),
          askedBeforePoints: performance
            .getEntriesByType('resource')
            .filter((entry) => entry.startTime < window.__firstPaint.points)
            .map((entry) => new URL(entry.name).pathname),
          objects: window.__constellationProbe.objects,
          graphics,
        });
      }),
  );
  /** What the page is known to ask for after the points, and so is left out of the bytes before them. */
  const later = (path) =>
    path.includes('4096') || path.endsWith('drawn.csv') || path.endsWith('elements.other.txt');
  // The figure is only true while those files really are asked for afterwards: the browser's own
  // record of when each request began is held against the moment of the points.
  const early = result.askedBeforePoints.filter(later);
  delete result.askedBeforePoints;
  if (early.length > 0) {
    throw new Error(
      `Asked for before the points, and counted as after them: ${early.join(', ')}. The bytes before the points would be understated.`,
    );
  }
  if (local !== null) {
    const firstPicture = local.sent.filter(
      (file) => !later(file.path) && !file.path.endsWith('.map'),
    );
    result.bytesBeforePoints = firstPicture.reduce((sum, file) => sum + file.bytes, 0);
  } else {
    const fromHost = [...asked.values()]
      .filter((one) => one.url.startsWith('http') && new URL(one.url).hostname === LIVE_HOST)
      .map((one) => ({ ...one, path: new URL(one.url).pathname }));
    const firstPicture = fromHost.filter((one) => !later(one.path) && !one.path.endsWith('.map'));
    // The browser reports no answer on this session for a worker's script, or for a file still
    // on its way when the points showed; the host is asked for the length of each of those.
    for (const one of firstPicture.filter((file) => file.bytes === undefined)) {
      const answer = await fetch(one.url, {
        method: 'HEAD',
        headers: { 'Accept-Encoding': 'gzip' },
      });
      const length = answer.headers.get('content-length');
      if (!answer.ok || length === null) {
        throw new Error(`No length declared by the host for ${one.path}.`);
      }
      one.bytes = Number(length);
    }
    result.bytesBeforePoints = firstPicture.reduce((sum, one) => sum + one.bytes, 0);
    result.elementsEncoding =
      fromHost.find((one) => one.path.endsWith('elements.orbit.txt'))?.encoding ?? 'not asked for';
    result.askedElsewhereAndNotReached = [...elsewhere].sort();
  }
  await context.close();
  if (local !== null) await new Promise((done) => local.server.close(done));
  // Thrown here and not where it was heard, so that it ends the measurement.
  if (answeredElsewhere.size > 0) {
    throw new Error(
      `Another host answered during the measurement: ${[...answeredElsewhere].sort().join(', ')}. The browser was to find no host but ${String(LIVE_HOST)}.`,
    );
  }
  return result;
}

/**
 * How the picture was drawn, without the name of any maker or product: the
 * measure depends on whether a graphics processor did the work and through
 * which interface, not on whose it is.
 */
function graphicsKind(renderer) {
  const text = String(renderer);
  const software = /swiftshader|llvmpipe|software|basic render/i.test(text);
  const through = /direct3d ?11|d3d11/i.test(text)
    ? 'Direct3D 11'
    : /direct3d|d3d/i.test(text)
      ? 'Direct3D'
      : /vulkan/i.test(text)
        ? 'Vulkan'
        : /metal/i.test(text)
          ? 'Metal'
          : /opengl/i.test(text)
            ? 'OpenGL'
            : 'an interface not reported';
  return `${software ? 'software rendering' : 'the machine\u2019s graphics processor'}, through ${through}`;
}

const NAMES = {
  gzip6: 'gzip, level 6',
  gzip9: 'gzip, level 9',
  br: 'brotli, quality 11',
  none: 'none',
};

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const verdict = (value, limit) => (value <= limit ? 'within' : 'MISS');

const site = LIVE === null ? await loadSite() : null;
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--use-angle=d3d11',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    ...(LIVE === null ? [] : [`--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ${LIVE_HOST}`]),
  ],
});
const cases = [];
for (const [encoding, throttled] of LIVE === null
  ? [
      ['gzip6', true],
      ['gzip9', true],
      ['br', true],
      ['none', true],
      ['gzip6', false],
    ]
  : [
      ['live', true],
      ['live', false],
    ]) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const one = await run(browser, site, encoding, throttled);
    one.graphics = graphicsKind(one.graphics);
    runs.push(one);
  }
  if (LIVE !== null) NAMES.live = `the host's own: ${runs[0].elementsEncoding}`;
  const row = {
    compression: NAMES[encoding],
    throttled,
    runs,
    sentenceMs: median(runs.map((r) => r.sentenceMs)),
    earthBeginsMs: median(runs.map((r) => r.earthBeginsMs)),
    earthMs: median(runs.map((r) => r.earthMs)),
    pointsMs: median(runs.map((r) => r.pointsMs)),
    worstPointsMs: Math.max(...runs.map((r) => r.pointsMs)),
    worstEarthMs: Math.max(...runs.map((r) => r.earthMs)),
    bytesBeforePoints: runs[0].bytesBeforePoints,
  };
  cases.push(row);
  console.log(
    `${NAMES[encoding]}${throttled ? ', throttled' : ', unthrottled'}: sentence ${String(row.sentenceMs)} ms, ` +
      `Earth ${String(row.earthMs)} ms, points ${String(row.pointsMs)} ms (worst ${String(row.worstPointsMs)})`,
  );
}
const browserName = `Chrome ${browser.version()}`;
await browser.close();

const report = {
  made_by: `node tools/measure-first-paint.mjs${LIVE === null ? '' : ` --live ${LIVE}`}${PHONE ? ' --phone' : ''}`,
  ...(LIVE === null
    ? {}
    : {
        address: LIVE,
        other_hosts_watched_for: 'the page and its workers',
        asked_elsewhere_and_not_reached: [
          ...new Set(
            cases.flatMap((row) => row.runs.flatMap((r) => r.askedElsewhereAndNotReached)),
          ),
        ].sort(),
      }),
  measured_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  system: `${type()} ${release()}, ${arch()}, ${String(cpus().length)} logical processors`,
  browser: PHONE
    ? `${browserName}, headless, emulating a phone: a window of ${String(WINDOW.width)} by ${String(WINDOW.height)}, three device pixels for each CSS pixel, touch, the lighter picture`
    : `${browserName}, headless, 1440 by 900`,
  graphics: cases[0].runs[0].graphics,
  throttle: THROTTLE,
  limits: LIMITS,
  runs_per_case: RUNS,
  objects: cases[0].runs[0].objects,
  cases,
};
const line = (row) => {
  const limits = row.throttled ? LIMITS.throttled : LIMITS.unthrottled;
  const earth = row.throttled
    ? `${String(row.worstEarthMs)} (${verdict(row.worstEarthMs, limits.earthMs)})`
    : String(row.worstEarthMs);
  return (
    `| ${row.compression} | ${row.throttled ? 'yes' : 'no'} | ${row.bytesBeforePoints.toLocaleString('en-US')} | ` +
    `${String(row.sentenceMs)} | ${String(row.earthBeginsMs)} | ${String(row.earthMs)} | ${earth} | ${String(row.pointsMs)} | ` +
    `${String(row.worstPointsMs)} (${verdict(row.worstPointsMs, limits.pointsMs)}) |`
  );
};
const how =
  LIVE === null
    ? `The built site was served on 127.0.0.1 with its text files compressed beforehand (gzip level 6, gzip level 9, brotli quality 11, or not at all) and loaded with a cold cache, ${String(RUNS)} times for each case.`
    : `The published site at ${LIVE} was loaded from its own host with a cold cache, ${String(RUNS)} times for each case. The browser was started so that it could find no other host, and every request of the page and of its workers was watched: ${
        report.asked_elsewhere_and_not_reached.length === 0
          ? 'nothing was asked for elsewhere before the measurement ended.'
          : `${report.asked_elsewhere_and_not_reached.join(', ')} was asked for and not reached, so the page ran on the elements it ships with.`
      }`;
const text = `# First paint, measured${LIVE === null ? '' : ' on the published site'}

Written by \`${report.made_by}\`. ${how}

- Measured: ${report.measured_utc}
- System: ${report.system}
- Browser: ${report.browser}; graphics: ${report.graphics}
- Throttle: the browser's network emulation, ${String(THROTTLE.megabitsPerSecond)} megabits a second down and up, ${String(THROTTLE.delayMs)} ms delay
- Element sets loaded: ${report.objects.toLocaleString('en-US')}

The limits, written down before the measurement: throttled, the sentence and the picture of the Earth within ${String(LIMITS.throttled.earthMs)} ms and points moving within ${String(LIMITS.throttled.pointsMs)} ms; unthrottled, points moving within ${String(LIMITS.unthrottled.pointsMs)} ms. A case is judged by its slowest run.

| Compression | Throttled | Bytes sent before the points | Sentence, median ms | Earth begins to show, median ms | Earth fully shown, median ms | Earth fully shown, slowest ms | Points, median ms | Points, slowest ms |
|---|---|---|---|---|---|---|---|---|
${cases.map(line).join('\n')}

Times are from the start of the navigation. "Sentence" is the browser's first contentful paint; the sentence is in the page itself. "Earth begins to show" is the moment the page has drawn the Earth from its pictures and starts to fade the canvas in; "Earth fully shown" is the moment that fade has ended, and it is the one judged. ${LIVE === null ? 'Gzip at level 6 is what a host does when it compresses as it serves; level 9 and brotli at quality 11 need files compressed ahead of time. ' : 'The compression named is what the host answered with for the elements file. '}"Points" is the moment the first answer of the orbit worker has been handed to the picture. "Bytes sent before the points" ${LIVE === null ? '' : 'is the sum of the lengths the host declared for the bodies it sent, compressed where it compressed them, and '}leaves out what the page asks for afterwards: the large pictures of the Earth, \`drawn.csv\` and \`elements.other.txt\`.

${
  PHONE
    ? 'This is not a measurement on a phone: the window, the pixel ratio and the touch input are a phone\u2019s, and the processor, the graphics and the browser engine are this machine\u2019s. Not measured here: a real phone, a real slow connection, a host\u2019s own compression settings, and a second machine.'
    : LIVE !== null
      ? 'The throttle is laid over this machine\u2019s own connection to the host, so the real connection adds its own delay to every figure, and a run on another day or network will differ. Not measured here: a real slow connection, a phone, and a second machine.'
      : "Not measured here: a real slow connection, a phone, a host's own compression settings, and a second machine."
}
`;
await mkdir(OUT, { recursive: true });
await writeFile(resolve(OUT, `${NAME}.json`), `${JSON.stringify(report, null, 2)}\n`);
await writeFile(resolve(OUT, `${NAME}.md`), text);
