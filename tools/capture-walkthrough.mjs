/**
 * Takes the pictures the walkthrough shows, from the application's own page.
 *
 *   npm run build
 *   node tools/capture-walkthrough.mjs
 *   node tools/capture-walkthrough.mjs --only=00-opening
 *
 * It serves the built site on the loopback address, opens it in the Chrome
 * installed on the machine, waits until the points are placed and the larger
 * pictures of the Earth are drawn, and goes through the page as a visitor
 * does: it scrolls to each resting place, presses the page's own buttons, and
 * photographs the window, words included. The pictures, in page order:
 *
 *   docs/walkthrough/00-opening-1440x900.png      the opening curtain, before the first screen
 *   docs/walkthrough/01-now-1440x900.png          the first screen
 *   docs/walkthrough/02-whose-1440x900.png        the second stop
 *   docs/walkthrough/03-dial-1980-1440x900.png    the year dial at 1980
 *   docs/walkthrough/04-dial-last-1440x900.png    the year dial at its last year
 *   docs/walkthrough/05-junk-1440x900.png         the junk
 *   docs/walkthrough/06-dashboard-1440x900.png    the dashboard
 *   docs/walkthrough/07-station-1440x900.png      the space station picked
 *   docs/walkthrough/08-ask-1440x900.png          one question answered
 *   docs/walkthrough/09-foot-1440x900.png         the foot of the page
 *   docs/walkthrough/10-method-1440x900.png       method.html
 *   docs/walkthrough/11-phone-now-430x932.png     the first screen, emulated phone
 *   docs/walkthrough/12-phone-dashboard-430x932.png  the dashboard, emulated phone
 *
 * and writes docs/walkthrough/images.json: the instant each was made, the
 * browser, and each file's size and SHA-256. The phone pictures are Chrome's
 * emulation of a phone on this machine (430 by 932, two device pixels for
 * each CSS pixel, touch), not a phone. Motion is reduced, so the camera does
 * not move while a picture is taken. The address carries ?probe, which is how
 * the tool reads where each place rests and when the page is ready. No state
 * is written into the page: every picture is reached by an address, a scroll
 * position or a press. For the opening alone the file of orbit data is held
 * back for three seconds, as a slow connection holds it, so that the curtain
 * stands long enough to be photographed with its second line of words.
 *
 * With --only=<names> only the pictures whose file names begin with one of the
 * names, separated by commas, are taken; the others and their entries in the
 * record stay as they are, each with the instant it was made. A picture taken
 * by another browser version than the record names carries its own.
 *
 * Nothing is requested from any network: a request to any other host than
 * the loopback address is refused, and the tool then ends with an error
 * before it writes another picture or the record. Optional: --port=<number>,
 * and --bypass-lock, which is handed to the preview server so that it starts
 * beside another preview of this project.
 */
/* global window, document, performance, setTimeout, fetch */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'docs/walkthrough');
const option = (name) =>
  process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
const PORT = Number(option('port') ?? 4189);
/** The beginnings of the file names to take; null takes every picture. */
const ONLY =
  option('only')
    ?.split(',')
    .filter((name) => name !== '') ?? null;
const wanted = (file) => ONLY === null || ONLY.some((name) => file.startsWith(name));
/** The pictures in page order, by the group of steps that reaches them. */
const PICTURES = {
  opening: ['00-opening-1440x900.png'],
  desk: [
    '01-now-1440x900.png',
    '02-whose-1440x900.png',
    '03-dial-1980-1440x900.png',
    '04-dial-last-1440x900.png',
    '05-junk-1440x900.png',
    '06-dashboard-1440x900.png',
    '07-station-1440x900.png',
    '08-ask-1440x900.png',
    '09-foot-1440x900.png',
  ],
  method: ['10-method-1440x900.png'],
  phone: ['11-phone-now-430x932.png', '12-phone-dashboard-430x932.png'],
};
const ORDER = Object.values(PICTURES).flat();
const anyOf = (group) => PICTURES[group].some(wanted);
if (!ORDER.some(wanted)) throw new Error(`--only names no picture: ${String(option('only'))}`);
/** How long the file of orbit data is held back for the opening, and the curtain's own cap. */
const OPENING_HOLD_MS = 3000;
const CURTAIN_CAP_MS = 4000;
const BASE = `http://127.0.0.1:${String(PORT)}/`;
const PHONE_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const PHONE = {
  viewport: { width: 430, height: 932 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  userAgent: PHONE_AGENT,
};

/** The year the dial is photographed at, and the question that is pressed. */
const DIAL_YEAR = 1980;
const QUESTION = 'largest_debris_cloud';
const SHORTCUT = 'The space station';

// The dial's first year and how many years it has, from the snapshot, to find the middle of a year.
const HISTORY_YEARS = readFileSync(resolve(ROOT, 'data/snapshot/history.csv'), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => Number(line.split(',')[0]));
const FIRST_YEAR = HISTORY_YEARS[0];
const YEARS = HISTORY_YEARS.length;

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
    ...(process.argv.includes('--bypass-lock') ? ['--bypass-lock'] : []),
  ],
  { cwd: ROOT, stdio: 'ignore' },
);

mkdirSync(OUT, { recursive: true });
const record = { made_by: 'node tools/capture-walkthrough.mjs', browser: '', files: [] };
const outside = [];
let browser;

/** A window of the given kind that asks no host but the loopback address. */
async function newWindow(kind) {
  const context = await browser.newContext({ ...kind, reducedMotion: 'reduce' });
  await context.route(
    (url) => url.hostname !== '127.0.0.1',
    (route) => {
      outside.push(route.request().url());
      return route.abort();
    },
  );
  return context;
}

/** Photographs the window and notes the picture in the record. A picture that is not wanted is left as it is. */
async function shot(page, kind, file, what) {
  if (!ORDER.includes(file)) throw new Error(`${file} is not in the list of pictures`);
  if (!wanted(file)) return;
  if (outside.length > 0) {
    throw new Error(`The page asked another host: ${outside.join(', ')}`);
  }
  const made = new Date().toISOString();
  const bytes = await page.screenshot({ type: 'png' });
  writeFileSync(resolve(OUT, file), bytes);
  record.files.push({
    file,
    what,
    made_utc: made,
    window: kind.viewport,
    device_pixels_per_css_pixel: kind.deviceScaleFactor,
    bytes: bytes.length,
    sha256: sha256(bytes),
  });
  console.log(`${file}  ${String(bytes.length)} bytes`);
}

/** Opens an address of the page and waits for the points and the larger pictures of the Earth. */
async function openPage(context, address, whole) {
  const page = await context.newPage();
  await page.goto(BASE + address);
  await page.waitForFunction(
    (everything) => {
      const probe = window.__constellationProbe;
      if (probe === undefined || !(probe.trailEnds > 0)) return false;
      if (!everything) return true;
      return probe.story.ready === true && probe.dash?.ready === true && probe.ask != null;
    },
    whole,
    { timeout: 120_000 },
  );
  // The larger pictures of the Earth are in by now on the loopback address; a moment for them to be drawn.
  await sleep(6000);
  return page;
}

/** Scrolls to a landmark of the story and a share of the way to the next, and waits for the page to arrive. */
async function scrollToLandmark(page, landmark, share) {
  await page.evaluate(
    ({ from, part }) => {
      const marks = window.__constellationProbe.story.landmarksPx;
      window.scrollTo(0, marks[from] + part * (marks[from + 1] - marks[from]));
    },
    { from: landmark, part: share },
  );
  await page.waitForFunction(() => window.__constellationProbe.story.caught, null, {
    timeout: 30_000,
  });
  await sleep(3000);
}

try {
  await untilServed();
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
  });
  record.browser = `Chrome ${browser.version()}, headless`;

  const desk = await newWindow(DESK);

  // The opening: the curtain over the first screen, with the file of orbit data held back.
  if (anyOf('opening')) {
    const opening = await desk.newPage();
    await opening.route('**/data/elements.orbit.txt', async (route) => {
      await sleep(OPENING_HOLD_MS);
      await route.continue();
    });
    await opening.goto(`${BASE}?probe`, { waitUntil: 'commit' });
    const standing = () => {
      const root = document.documentElement;
      return (
        root.classList.contains('has-curtain') &&
        !root.classList.contains('curtain-lifted') &&
        document.getElementById('curtain-words')?.textContent.trim() === 'Reading the orbit data.'
      );
    };
    await opening.waitForFunction(standing, null, { timeout: CURTAIN_CAP_MS });
    await opening.evaluate(() => document.fonts.ready);
    await shot(
      opening,
      DESK,
      '00-opening-1440x900.png',
      'The opening curtain, with the file of orbit data held back for three seconds',
    );
    // The picture is of a curtain that stood: it was still up, and before its cap, once taken.
    const after = {
      up: await opening.evaluate(standing),
      ms: await opening.evaluate(() => performance.now()),
    };
    if (!after.up || after.ms >= CURTAIN_CAP_MS) {
      throw new Error('The curtain had begun to leave before its picture was taken');
    }
    await opening.close();
  }

  // One visitor at a desk, from the top of the page to its foot.
  if (anyOf('desk')) {
    const page = await openPage(desk, '?probe', true);
    await shot(page, DESK, '01-now-1440x900.png', 'The first screen: now, over Penang');

    await scrollToLandmark(page, 1, 0.5);
    await shot(page, DESK, '02-whose-1440x900.png', 'The second stop: whose they are');

    await scrollToLandmark(page, 3, (DIAL_YEAR + 0.5 - FIRST_YEAR) / YEARS);
    await shot(
      page,
      DESK,
      `03-dial-${String(DIAL_YEAR)}-1440x900.png`,
      `The third stop with the year dial at ${String(DIAL_YEAR)}`,
    );

    await scrollToLandmark(page, 4, 0.5);
    await shot(
      page,
      DESK,
      '04-dial-last-1440x900.png',
      'The third stop with the year dial at rest on its last year, with its sentence',
    );

    await scrollToLandmark(page, 6, 0.5);
    await shot(
      page,
      DESK,
      '05-junk-1440x900.png',
      'The third stop at the present, the junk in green',
    );

    await page.evaluate(() => {
      // The dashboard at rest is where the way home ends.
      window.scrollTo(0, Math.ceil(window.__constellationProbe.story.landmarksPx[8]));
    });
    await page.waitForFunction(() => window.__constellationProbe.dash.active === true, null, {
      timeout: 60_000,
    });
    await sleep(6000);
    await shot(page, DESK, '06-dashboard-1440x900.png', 'The dashboard, reached by scrolling');

    await page.getByRole('button', { name: SHORTCUT, exact: true }).click();
    await page.waitForFunction(() => window.__constellationProbe.dash.picked?.facts != null, null, {
      timeout: 20_000,
    });
    await sleep(6000);
    await shot(
      page,
      DESK,
      '07-station-1440x900.png',
      'The dashboard with the space station picked by its shortcut and its path drawn',
    );
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await sleep(3000);

    await page.evaluate(() => {
      const section = document.getElementById('ask');
      const mark = document.getElementById('m-ask1');
      window.scrollTo(0, section.offsetTop + mark.offsetTop);
    });
    await page.waitForFunction(
      () => window.__constellationProbe.ask.show === 1 && window.__constellationProbe.ask.ready,
      null,
      { timeout: 60_000 },
    );
    await sleep(2500);
    await page.click(`.ask__q[data-q="${QUESTION}"]`);
    await page.waitForFunction(
      (question) => window.__constellationProbe.ask.shown?.id === question,
      QUESTION,
      { timeout: 30_000 },
    );
    await sleep(4000);
    await shot(
      page,
      DESK,
      '08-ask-1440x900.png',
      'Ask the catalogue with one question pressed and its answer lit on the globe',
    );
    await page.keyboard.press('Escape');

    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight - window.innerHeight);
    });
    await page.waitForFunction(() => document.getElementById('foot').hidden === false, null, {
      timeout: 30_000,
    });
    await sleep(3000);
    await shot(page, DESK, '09-foot-1440x900.png', 'The foot of the page with its proof lines');
    await page.close();
  }

  if (anyOf('method')) {
    const method = await desk.newPage();
    await method.goto(`${BASE}method.html`);
    await method.evaluate(() => document.fonts.ready);
    await sleep(1000);
    await shot(method, DESK, '10-method-1440x900.png', 'The top of the method page, method.html');
  }
  await desk.close();

  // The same page in an emulated phone.
  if (anyOf('phone')) {
    const phone = await newWindow(PHONE);
    const first = await openPage(phone, '?probe', false);
    await shot(
      first,
      PHONE,
      '11-phone-now-430x932.png',
      'The first screen in an emulated phone, not a phone',
    );
    await first.close();
    const dash = await openPage(phone, '?probe&view=dashboard', false);
    await dash.waitForFunction(() => window.__constellationProbe.dash?.active === true, null, {
      timeout: 120_000,
    });
    await sleep(3000);
    await shot(
      dash,
      PHONE,
      '12-phone-dashboard-430x932.png',
      'The dashboard by its direct address in an emulated phone, not a phone',
    );
    await phone.close();
  }

  if (outside.length > 0) {
    throw new Error(`The page asked another host: ${outside.join(', ')}`);
  }
  // Where only some pictures were taken, the others keep their entries, and the record keeps
  // the browser it names: a picture another version took says so itself.
  const recordFile = resolve(OUT, 'images.json');
  if (ONLY !== null && existsSync(recordFile)) {
    const kept = JSON.parse(readFileSync(recordFile, 'utf8'));
    const taken = record.files.map((one) =>
      record.browser === kept.browser ? one : { ...one, browser: record.browser },
    );
    const files = [
      ...kept.files.filter((old) => !taken.some((one) => one.file === old.file)),
      ...taken,
    ].sort((a, b) => ORDER.indexOf(a.file) - ORDER.indexOf(b.file));
    record.browser = kept.browser;
    record.files = files;
  }
  writeFileSync(recordFile, `${JSON.stringify(record, null, 2)}\n`);
  console.log('-> docs/walkthrough/images.json');
} finally {
  await browser?.close();
  server.kill();
}
