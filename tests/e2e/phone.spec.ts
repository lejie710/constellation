/**
 * The page on a phone, the lighter picture and the still pictures, on the
 * built site.
 *
 * The phone is Chrome's emulation of one: a window of a phone's size, three
 * device pixels for each CSS pixel, touch, and a phone's user-agent string.
 * The engine is still Chrome's and the graphics are this machine's, so these
 * tests hold the layout, the words, the numbers and what a finger does. They
 * do not show how a real phone's browser behaves: its bar, its safe areas
 * and its speed are not here. Chrome reports no safe areas, so the layout
 * tests give the page's own custom properties a tall phone's values.
 *
 * Every number is counted again in Node from the snapshot, with the orbit
 * logic and none of the page's own readers, at the instant of the page's
 * answer.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  chromium,
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { SIDEWAYS_LINE } from '../../src/core/device-level.ts';
import { bothCountsLine } from '../../src/core/dashboard-words.ts';
import { METHOD_HEADING } from '../../src/core/foot-words.ts';
import { DEFAULT_OBSERVER } from '../../src/core/observer-geometry.ts';
import { formatCount } from '../../src/core/phrases.ts';
import { WITHOUT_SCRIPT_LINE } from '../../src/core/stop-one-words.ts';
import type { Observer } from '../../src/core/types.ts';
import { OrbitSession } from '../../src/orbit/session.ts';

const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');
const read = (name: string): string => readFileSync(resolve(SNAPSHOT, name), 'utf8');

/** A phone's user-agent string. The page never reads it; it is here so that the emulation is whole. */
const PHONE_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const PHONES = [
  { width: 430, height: 932 },
  { width: 390, height: 844 },
] as const;
/** A tall phone's safe areas held upright, in CSS pixels, standing in for the ones Chrome does not report. */
const SAFE = { top: 59, bottom: 34 } as const;
const SAFE_AREAS = `html:root { --safe-t: ${String(SAFE.top)}px; --safe-b: ${String(SAFE.bottom)}px; }`;
/** The serif's fitting factor, `--serif-fit` in `src/styles/fonts.css`. */
const SERIF_FIT = 0.955;
/** The smallest side of anything a finger presses, in CSS pixels. */
const TAP_PX = 44;
/** The cue at the foot of the dashboard's first screen. */
const CUE = '.w-first .w-more--notes';
/** The most that is left of the first screen's words when the first note reaches the cue. */
const WORDS_LEFT_AT_CUE = 0.35;
/** Long enough for the questions' room to have been measured again, in milliseconds. */
const SETTLE_MS = 900;
const LONDON: Observer = { latitudeDeg: 51.5074, longitudeDeg: -0.1278, heightKm: 0 };

// ---- the snapshot, read here without the page's readers
const WHAT = new Map(
  read('drawn.csv')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
    .map((fields) => [Number(fields[0]), { kind: fields[1] ?? '', operator: fields[2] ?? '' }]),
);
const JUNK_KINDS = new Set(['debris', 'rocket_body', 'payload_not_working']);
const LAST_YEAR = Number(read('history.csv').trim().split('\n').pop()?.split(',')[0]);

// ---- the orbit logic, run outside the page
const sessions = new Map<string, { session: OrbitSession; ids: Uint32Array }>();
function sky(observer: Observer, timeMs: number) {
  const key = `${String(observer.latitudeDeg)},${String(observer.longitudeDeg)}`;
  let made = sessions.get(key);
  if (made === undefined) {
    const session = new OrbitSession();
    const loaded = session.handle({ type: 'load', elementsCsv: read('elements.csv') })?.response;
    if (loaded?.type !== 'loaded') throw new Error('The orbit logic did not load the element sets');
    session.handle({ type: 'observer', observer });
    made = { session, ids: loaded.noradIds };
    sessions.set(key, made);
  }
  const reply = made.session.handle({ type: 'frame', timeMs })?.response;
  if (reply?.type !== 'frame') throw new Error('The orbit logic gave no frame');
  return { frame: reply, ids: made.ids };
}
/** What is drawn at an instant, by kind, counted from the snapshot. */
function recount(timeMs: number) {
  const { frame, ids } = sky(DEFAULT_OBSERVER, timeMs);
  let drawn = 0;
  let working = 0;
  let starlink = 0;
  let junk = 0;
  for (let i = 0; i < ids.length; i++) {
    if (frame.placed[i] !== 1) continue;
    const what = WHAT.get(ids[i] ?? -1);
    if (what === undefined) throw new Error('An object has no row in drawn.csv');
    drawn++;
    if (JUNK_KINDS.has(what.kind)) junk++;
    if (what.kind !== 'payload_working') continue;
    working++;
    if (what.operator === 'Starlink') starlink++;
  }
  return { drawn, working, starlink, junk, above: frame.aboveCount };
}

// ---- driving the page
interface ProbeView {
  live: boolean;
  settled: boolean;
  objects: number;
  frames: number;
  frameTimeMs: number;
  aboveCount: number;
  placedCount: number;
  pictures: number;
  trailEnds: number;
  problems: string[];
  askHand: number;
  story: {
    ready: boolean;
    caught: boolean;
    scrollPx: number;
    landmarksPx: number[];
    dial: number;
    year: number;
    numbers: {
      timeMs: number;
      drawn: number;
      working: number;
      starlink: number;
      junk: number;
      launchedBy: number[];
    } | null;
  };
  dash: {
    ready: boolean;
    active: boolean;
    where: string;
    timeMs: number;
    above: number;
    both: { timeMs: number; visitor: number; home: number; city: string; cityKm: number } | null;
    nearest: { index: number; noradId: number; rangeKm: number } | null;
    picked: { index: number; noradId: number; ring: { x: number; y: number } | null } | null;
    view: { turnedLatitudeDeg: number; turnedLongitudeDeg: number };
    dragging: boolean;
    away: boolean;
    screenOf(index: number): { x: number; y: number; visible: boolean };
  } | null;
  ask: {
    ready: boolean;
    show: number;
    shown: { id: string; litNoradIds: number[]; lights: number[] } | null;
  } | null;
  render: {
    level: string;
    reason: string;
    pixelRatio: number;
    intervalMs: number;
    trailSegments: number;
    layout: string;
    sideways: boolean;
    zones: Record<'whose' | 'dial' | 'junk', { centreYPx: number; diameterPx: number }> | null;
    askZone: { centreYPx: number; diameterPx: number } | null;
    still: string | null;
  };
}
type Probed = Window & { __constellationProbe: ProbeView };
const MARK = { travelEnd: 1, dialStart: 3, dialEnd: 4, turnEnd: 6, homeEnd: 8 } as const;

const probe = (page: Page): Promise<ProbeView> =>
  page.evaluate(() => {
    const seen = (window as unknown as Probed).__constellationProbe;
    return JSON.parse(JSON.stringify(seen)) as ProbeView;
  });

const phoneContext = (
  browser: Browser,
  size: { width: number; height: number },
  more: Parameters<Browser['newContext']>[0] = {},
): Promise<BrowserContext> =>
  browser.newContext({
    viewport: size,
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
    userAgent: PHONE_AGENT,
    ...more,
  });

const outsideRequests = (page: Page): string[] => {
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol !== 'data:' && url.protocol !== 'blob:' && url.hostname !== '127.0.0.1') {
      outside.push(request.url());
    }
  });
  return outside;
};
const errorsOf = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
};

/** Opens the page and waits until the whole page is written. */
const open = async (page: Page, address: string): Promise<void> => {
  await page.goto(address);
  await page.waitForFunction(
    () => {
      const seen = (window as unknown as Partial<Probed>).__constellationProbe;
      return seen?.dash?.ready === true && seen.ask != null && (seen.story.ready || seen.live);
    },
    null,
    { timeout: 85_000 },
  );
};
const untilCaught = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => {
      const { story } = (window as unknown as Probed).__constellationProbe;
      return story.caught && Math.abs(story.scrollPx - window.scrollY) < 1;
    },
    null,
    { timeout: 30_000 },
  );
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            done();
          });
        });
      }),
  );
};
const scrollTo = async (page: Page, y: number): Promise<void> => {
  await page.evaluate((to) => {
    window.scrollTo(0, to);
  }, y);
  await untilCaught(page);
};
const goTo = async (page: Page, landmark: number, extraPx = 0): Promise<void> => {
  const marks = (await probe(page)).story.landmarksPx;
  await scrollTo(page, Math.round((marks[landmark] ?? 0) + extraPx));
};
const toAsk = async (page: Page): Promise<void> => {
  const y = await page.evaluate(() => {
    const section = document.getElementById('ask');
    const mark = document.getElementById('m-ask1');
    if (section === null || mark === null) throw new Error('The page has no section of questions');
    return section.offsetTop + mark.offsetTop;
  });
  await scrollTo(page, y);
  await expect.poll(async () => (await probe(page)).ask?.show, { timeout: 60_000 }).toBe(1);
};
/** A box of an element in the window, in CSS pixels. */
const box = (page: Page, selector: string) =>
  page.evaluate((query) => {
    const found = document.querySelector(query);
    if (found === null) throw new Error(`The page has no ${query}`);
    const rect = found.getBoundingClientRect();
    const style = getComputedStyle(found);
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
      fontPx: parseFloat(style.fontSize),
      opacity: Number(style.opacity),
      display: style.display,
      text: (found.textContent ?? '').replace(/\s+/g, ' ').trim(),
    };
  }, selector);
/** Nothing is wider than the window, and nothing scrolls sideways. */
const expectNoSidewaysScroll = async (page: Page): Promise<void> => {
  const wide = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    window: window.innerWidth,
    x: window.scrollX,
  }));
  expect(wide.page).toBeLessThanOrEqual(wide.window);
  expect(wide.x).toBe(0);
};
/** Every control now on screen that a finger can press is at least 44 px on each side. */
const expectTapTargets = async (page: Page, selector: string, atLeast = 1): Promise<void> => {
  const sizes = await page.evaluate(
    (query) =>
      [...document.querySelectorAll<HTMLElement>(query)]
        .filter((control) => control.offsetParent !== null)
        .map((control) => {
          const rect = control.getBoundingClientRect();
          return { width: rect.width, height: rect.height, what: control.textContent };
        }),
    selector,
  );
  expect(sizes.length).toBeGreaterThanOrEqual(atLeast);
  for (const size of sizes) {
    expect(size.height, String(size.what)).toBeGreaterThanOrEqual(TAP_PX);
    expect(size.width, String(size.what)).toBeGreaterThanOrEqual(TAP_PX);
  }
};

test.describe('the page on a phone', () => {
  // A page computes every object and draws without a graphics card here; several places are visited in one test.
  test.setTimeout(240_000);

  for (const size of PHONES) {
    const name = `${String(size.width)} x ${String(size.height)}`;
    test(`at ${name} every resting place has its words where the layout puts them, and its numbers are a recount’s`, async ({
      browser,
    }) => {
      const context = await phoneContext(browser, size, { reducedMotion: 'reduce' });
      const page = await context.newPage();
      const outside = outsideRequests(page);
      const errors = errorsOf(page);
      await open(page, './?probe&picture=lighter');
      await page.addStyleTag({ content: SAFE_AREAS });
      await page.evaluate(() => {
        window.dispatchEvent(new Event('resize'));
      });
      const edge = 18;
      const top = SAFE.top + 8 + 27;
      const sentencePx = Math.min(37, Math.max(29, 0.085 * size.width)) * SERIF_FIT;

      // ---- what this device is shown
      const root = page.locator('html');
      await expect(root).toHaveAttribute('data-layout', 'phone');
      await expect(root).toHaveAttribute('data-render', 'lighter');
      let seen = await probe(page);
      expect(seen.render).toMatchObject({
        level: 'lighter',
        reason: 'asked',
        pixelRatio: 1.5,
        intervalMs: 2000,
        trailSegments: 5,
        layout: 'phone',
        sideways: false,
      });
      // The canvas draws a quarter of a 3x screen's pixels, and every object the worker placed.
      const canvas = await page.evaluate(() => {
        const picture = document.getElementById('picture') as HTMLCanvasElement;
        return { width: picture.width, cssWidth: picture.clientWidth };
      });
      expect(canvas.width).toBe(Math.round(canvas.cssWidth * 1.5));
      expect(seen.placedCount).toBe(recount(seen.frameTimeMs).drawn);

      // ---- the first screen: the name's row, the sentence under it, the cue and the credit at the bottom
      const name1 = await box(page, '#wordmark svg');
      expect(name1.left).toBeCloseTo(edge, 0);
      expect(name1.top).toBeGreaterThanOrEqual(SAFE.top);
      expect(name1.bottom).toBeLessThanOrEqual(top);
      const nav = await page.evaluate(() => {
        const marker = document.querySelector('.chrome__nav');
        if (marker === null) throw new Error('The page has no marker of places');
        const rect = marker.getBoundingClientRect();
        return {
          right: rect.right,
          top: rect.top,
          height: rect.height,
          pressable: getComputedStyle(marker).pointerEvents,
          pieces: marker.querySelectorAll('li:not([hidden]) i').length,
        };
      });
      expect(nav.pressable).toBe('none');
      expect(nav.pieces).toBe(5);
      expect(nav.right).toBeCloseTo(size.width - edge, 0);
      expect(nav.top).toBeGreaterThan(SAFE.top);
      expect(nav.top + nav.height).toBeLessThan(top);
      const sentence = await box(page, '#s1');
      expect(sentence.left).toBeCloseTo(edge, 0);
      expect(sentence.top).toBeCloseTo(top, 0);
      expect(sentence.right).toBeLessThanOrEqual(size.width - edge + 0.5);
      expect(sentence.fontPx).toBeCloseTo(sentencePx, 1);
      seen = await probe(page);
      expect(sentence.text).toMatch(/^Right now, [\d,]+ objects are above Penang\.$/);
      const count = await page.locator('#count').textContent();
      const now = await probe(page);
      // The number is one of the two answers around the moment it was read.
      expect([formatCount(recount(seen.frameTimeMs).above), formatCount(now.aboveCount)]).toContain(
        count,
      );
      expect(now.aboveCount).toBe(recount(now.frameTimeMs).above);
      const small = await box(page, '#rule');
      expect(small.fontPx).toBe(15);
      expect(small.top).toBeGreaterThan(sentence.bottom);
      const cue = await box(page, '#cue');
      const credit = await box(page, '#credit');
      expect(credit.fontPx).toBe(12);
      expect(credit.bottom).toBeCloseTo(size.height - (SAFE.bottom + 2), 0);
      expect(credit.left).toBeCloseTo(edge, 0);
      expect(cue.bottom).toBeCloseTo(size.height - (SAFE.bottom + 2) - 30, 0);
      expect(cue.left).toBeCloseTo(edge, 0);
      // The ring's label stands under the ring, centred, between the sentence and the cue.
      const ring = await box(page, '#pin-ring');
      expect(ring.top).toBeGreaterThan(small.bottom);
      expect(ring.bottom).toBeLessThan(cue.top);
      expect((ring.left + ring.right) / 2).toBeGreaterThan(0.3 * size.width);
      expect((ring.left + ring.right) / 2).toBeLessThan(0.7 * size.width);
      await expectNoSidewaysScroll(page);

      // ---- the second stop: the sentence, the key, the small line; the Earth in the room below them
      await goTo(page, MARK.travelEnd);
      seen = await probe(page);
      let numbers = seen.story.numbers;
      if (numbers === null) throw new Error('The story has no numbers');
      let counted = recount(numbers.timeMs);
      expect(numbers).toMatchObject({
        drawn: counted.drawn,
        working: counted.working,
        starlink: counted.starlink,
        junk: counted.junk,
      });
      const whose = await box(page, '#s2');
      expect(whose.top).toBeCloseTo(top, 0);
      expect(whose.left).toBeCloseTo(edge, 0);
      expect(whose.text).toMatch(/working satellites belong to one network: Starlink\.$/);
      const key = await box(page, '#whose-pinned .legend');
      expect(key.fontPx).toBe(14);
      const keys = await page.evaluate(() =>
        ['whose-net', 'whose-other', 'whose-rest'].map(
          (id) => document.getElementById(id)?.textContent ?? '',
        ),
      );
      const after = (await probe(page)).story.numbers;
      if (after === null) throw new Error('The story has no numbers');
      const either = [counted, recount(after.timeMs)];
      expect(either.map((at) => formatCount(at.starlink))).toContain(keys[0]);
      expect(either.map((at) => formatCount(at.working - at.starlink))).toContain(keys[1]);
      expect(either.map((at) => formatCount(at.drawn - at.working))).toContain(keys[2]);
      const how = await box(page, '#whose-how');
      const zones = seen.render.zones;
      if (zones === null) throw new Error('The Earth has no room measured');
      // The Earth's disc is fitted between the words and the credit, and is never wider than 82 percent of the window.
      expect(zones.whose.diameterPx).toBeLessThanOrEqual(Math.round(0.82 * size.width));
      expect(zones.whose.centreYPx - zones.whose.diameterPx / 2).toBeGreaterThan(how.bottom);
      expect(zones.whose.centreYPx + zones.whose.diameterPx / 2).toBeLessThan(credit.top);
      const place = await box(page, '#pin-name');
      expect(place.text).toBe('Penang');
      expect(Math.abs((place.top + place.bottom) / 2 - zones.whose.centreYPx)).toBeLessThan(
        zones.whose.diameterPx / 2,
      );
      await expectNoSidewaysScroll(page);

      // ---- the year dial at today: the sentence at the top, the Earth, the dial across the bottom
      await goTo(page, MARK.dialEnd, 40);
      seen = await probe(page);
      expect(seen.story.year).toBe(LAST_YEAR);
      const dial = await box(page, '#dial');
      const year = await box(page, '#dial-year');
      expect(year.text).toBe(String(LAST_YEAR));
      expect(year.fontPx).toBeCloseTo(
        Math.min(70, Math.max(54, 0.164 * size.width)) * SERIF_FIT,
        1,
      );
      expect(dial.left).toBeCloseTo(edge, 0);
      expect(dial.right).toBeCloseTo(size.width - edge, 0);
      expect(dial.bottom).toBeCloseTo(size.height - (SAFE.bottom + 2) - 30, 0);
      const arrival = await box(page, '#s3a');
      expect(arrival.top).toBeCloseTo(top, 0);
      expect(arrival.text).toMatch(/working satellites drawn here were launched since \d{4}\.$/);
      expect(zones.dial.centreYPx - zones.dial.diameterPx / 2).toBeGreaterThan(arrival.bottom);
      expect(zones.dial.centreYPx + zones.dial.diameterPx / 2).toBeLessThan(dial.top);
      await expectNoSidewaysScroll(page);

      // ---- the junk
      await goTo(page, MARK.turnEnd, 40);
      seen = await probe(page);
      numbers = seen.story.numbers;
      if (numbers === null) throw new Error('The story has no numbers');
      counted = recount(numbers.timeMs);
      expect(numbers.junk).toBe(counted.junk);
      const junk = await box(page, '#s3b');
      expect(junk.top).toBeCloseTo(top, 0);
      await expect(page.locator('#beat-junk')).toHaveCSS('opacity', '1');
      await expectNoSidewaysScroll(page);

      // ---- the dashboard's first screen: the sentence, the picture, the ticker and the cue
      await goTo(page, MARK.homeEnd, 20);
      await page.waitForFunction(
        () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
        null,
        { timeout: 30_000 },
      );
      seen = await probe(page);
      const dash = seen.dash;
      if (dash === null) throw new Error('The dashboard is not there');
      expect(dash.above).toBe(sky(DEFAULT_OBSERVER, dash.timeMs).frame.aboveCount);
      const dashSentence = await box(page, '#w-sentence');
      expect(dashSentence.top).toBeCloseTo(top, 0);
      expect(dashSentence.left).toBeCloseTo(edge, 0);
      expect(dashSentence.fontPx).toBeCloseTo(sentencePx, 1);
      expect(dashSentence.text).toMatch(/^Right now, [\d,]+ objects are above Penang\.$/);
      const ticker = await box(page, '.w-first .w-ticker');
      const more = await box(page, '.w-first .w-more--notes');
      expect(more.text).toBe('Below: more of what is overhead');
      expect(more.bottom).toBeCloseTo(size.height - (SAFE.bottom + 2) - 30, 0);
      expect(ticker.bottom).toBeCloseTo(more.bottom - 50, 0);
      expect(ticker.left).toBeCloseTo(edge, 0);
      expect(ticker.right).toBeCloseTo(size.width - edge, 0);
      // The first screen holds only these; the other elements follow in the approved order.
      const parts = await page.evaluate(() => ({
        first: [...document.querySelectorAll('.w-first > *')]
          .filter((part) => getComputedStyle(part).position !== 'fixed')
          .map((part) => part.classList[0] ?? part.tagName),
        rest: [...document.querySelectorAll('.w-rest > *')].map((part) =>
          [...part.classList].join(' '),
        ),
      }));
      expect(parts.first.slice(-4)).toEqual(['w-sentence', 'w-pick', 'w-ticker', 'w-more']);
      expect(parts.rest).toEqual([
        'w-note w-note--nearest',
        'w-note w-note--station',
        'w-go',
        'w-domerow',
        'w-kinds',
        'w-loc',
        'w-small',
        'w-more',
      ]);
      const nearest = dash.nearest;
      if (nearest === null) throw new Error('The dashboard names no nearest object');
      const { frame, ids } = sky(DEFAULT_OBSERVER, dash.timeMs);
      let best = -1;
      for (let i = 0; i < ids.length; i++) {
        if (
          frame.placed[i] === 1 &&
          (best < 0 || (frame.rangeKm[i] ?? 0) < (frame.rangeKm[best] ?? 0))
        ) {
          best = i;
        }
      }
      expect(nearest.noradId).toBe(ids[best]);
      await expectNoSidewaysScroll(page);

      // ---- the notes, scrolled up over the picture: the first screen's words have given way
      const notesY = await page.evaluate(() => {
        const rest = document.querySelector('.w-rest');
        if (rest === null) throw new Error('The dashboard has no notes');
        return Math.round(
          rest.getBoundingClientRect().top + window.scrollY + 0.2 * window.innerHeight - 110,
        );
      });
      await scrollTo(page, notesY);
      expect(
        await page.evaluate(() =>
          document.querySelector<HTMLElement>('.w-first')?.style.getPropertyValue('--words'),
        ),
      ).toBe('0');
      await expect(page.locator('#credit')).toHaveCSS('opacity', '0');
      const nearNote = await box(page, '.w-rest .w-note--nearest');
      expect(nearNote.top).toBeGreaterThanOrEqual(top);
      expect(nearNote.left).toBeCloseTo(edge, 0);
      expect(nearNote.text).toMatch(/^The nearest is .+, [\d,]+ km away\.$/);
      await expectTapTargets(page, '.w-rest button', 5);
      const loc = await box(page, '.w-rest .w-loc');
      expect(loc.text).toBe('Use my locationStays in your browser.');
      await expectNoSidewaysScroll(page);

      // ---- the questions: the invitation at the top, the Earth, the six questions at the bottom
      await toAsk(page);
      const lead = await box(page, '.ask__lead');
      expect(lead.fontPx).toBeCloseTo(
        Math.min(28, Math.max(23, 0.066 * size.width)) * SERIF_FIT,
        1,
      );
      const title = await box(page, '#ask-title');
      expect(title.top).toBeCloseTo(top, 0);
      await expectTapTargets(page, '.ask__q', 6);
      const note = await box(page, '.ask__note');
      expect(note.text).toBe(
        'The count over Penang is not a query: it is computed from the orbits every 2 seconds.',
      );
      // The last question ends above the credit (on a short phone the block's own darkening runs on to the edge).
      const bottom = await box(page, '.ask__bottom ul:last-of-type li:last-child .ask__q');
      expect(bottom.bottom).toBeLessThanOrEqual(size.height - (SAFE.bottom + 2) - 30 + 1);
      await expect.poll(async () => (await probe(page)).render.askZone !== null).toBe(true);
      await expectNoSidewaysScroll(page);

      // ---- the foot: one column, each figure above its sentence, and the device's line states the level in words
      await page.evaluate(() => {
        document.getElementById('foot-device')?.scrollIntoView({ block: 'center' });
      });
      const device = await box(page, '#foot-device');
      seen = await probe(page);
      // Two short sentences: what is lighter is a paragraph of the method page, not of the foot.
      expect(device.text).toBe(
        'This device is showing the lighter picture, because the address of this page asks for it. ' +
          `All ${formatCount(seen.placedCount)} objects with a position are still drawn and counted.`,
      );
      expect(device.fontPx).toBe(14);
      // The foot is the page's last screen and no taller than the window: its heading is on
      // screen with its last line, and the page ends there.
      const whole = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const section = document.getElementById('foot')?.getBoundingClientRect();
        const title = document.getElementById('foot-title')?.getBoundingClientRect();
        const last = document.getElementById('foot-device')?.getBoundingClientRect();
        return {
          height: section?.height ?? 0,
          titleTop: title?.top ?? -1,
          lastBottom: last?.bottom ?? Infinity,
          window: window.innerHeight,
        };
      });
      expect(whole.height).toBeLessThanOrEqual(whole.window + 1);
      expect(whole.titleTop).toBeGreaterThan(0);
      expect(whole.lastBottom).toBeLessThanOrEqual(whole.window);
      const foot = await page.evaluate(() => {
        const boxes = (selector: string): DOMRect[] =>
          [...document.querySelectorAll(selector)].map((item) => item.getBoundingClientRect());
        const figures = boxes('#proof .proof__figure');
        const words = boxes('#proof .proof__words');
        return {
          lefts: [...new Set([...figures, ...words].map((box) => Math.round(box.left)))],
          lines: figures.length,
          stacked: figures.every((figure, index) => (words[index]?.top ?? 0) >= figure.bottom),
        };
      });
      expect(foot).toEqual({ lefts: [edge], lines: 3, stacked: true });
      // The one link to the method page is a finger's target.
      const methodLink = await box(page, '#method-link');
      expect(methodLink.height).toBeGreaterThanOrEqual(TAP_PX);
      await expectNoSidewaysScroll(page);

      expect((await probe(page)).problems).toEqual([]);
      expect(errors).toEqual([]);
      expect(outside).toEqual([]);
      await context.close();
    });
  }

  test('a tap picks an object, a finger dragged on the picture scrolls the page, and the globe is not dragged', async ({
    browser,
  }) => {
    const context = await phoneContext(browser, PHONES[0], { reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = errorsOf(page);
    await open(page, './?probe&view=dashboard&picture=lighter');
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
      null,
      { timeout: 30_000 },
    );
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    // A finger put down on the picture and moved up scrolls the page: the picture takes no gesture.
    const client = await context.newCDPSession(page);
    /** A finger put down on the picture, moved and lifted: real touch events, as the browser's own scrolling takes them. */
    const drag = async (fromY: number, toY: number): Promise<void> => {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: 215, y: fromY }],
      });
      for (let step = 1; step <= 10; step++) {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: 215, y: fromY + ((toY - fromY) * step) / 10 }],
        });
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await drag(620, 320);
    await expect
      .poll(() => page.evaluate(() => window.scrollY), { timeout: 10_000 })
      .toBeGreaterThan(200);
    let seen = await probe(page);
    expect(seen.dash?.dragging).toBe(false);
    expect(seen.dash?.away).toBe(false);
    expect(seen.dash?.view).toMatchObject({ turnedLatitudeDeg: 0, turnedLongitudeDeg: 0 });
    expect(seen.dash?.picked).toBeNull();
    expect(
      await page.evaluate(
        () => getComputedStyle(document.getElementById('picture') as Element).touchAction,
      ),
    ).toBe('pan-y pinch-zoom');
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await untilCaught(page);

    // A tap on an object in the open middle of the picture picks it: its ring is where the finger was.
    const at = await page.evaluate(() => {
      const seenHere = (window as unknown as Probed).__constellationProbe;
      const dash = seenHere.dash;
      if (dash === null) throw new Error('The dashboard is not there');
      for (let i = 0; i < seenHere.objects; i++) {
        const point = dash.screenOf(i);
        if (
          point.visible &&
          point.x > 60 &&
          point.x < window.innerWidth - 60 &&
          point.y > 0.42 * window.innerHeight &&
          point.y < 0.68 * window.innerHeight
        ) {
          return { index: i, x: point.x, y: point.y };
        }
      }
      throw new Error('No object is in the middle of the picture');
    });
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.picked?.ring != null,
      null,
      { timeout: 30_000 },
    );
    seen = await probe(page);
    const ring = seen.dash?.picked?.ring;
    if (ring == null) throw new Error('The picked object has no ring');
    // A finger's reach is 26 px: the object picked is within it of the tap.
    expect(Math.hypot(ring.x - at.x, ring.y - at.y)).toBeLessThanOrEqual(26 + 2);
    // Its sentence takes the top of the picture, the count gives way, and "Clear" is a finger's size.
    const pick = await box(page, '.w-first .w-pick');
    expect(pick.top).toBeCloseTo(22 + 27, 0);
    expect(pick.text).not.toBe('');
    await expect(page.locator('#w-sentence')).toBeHidden();
    await expectTapTargets(page, '.w-first .w-pick button', 1);
    // The sentence can grow by a line while its place's name arrives, which moves the control:
    // the tap is made again if the control was no longer where it was aimed.
    await expect(async () => {
      if (((await probe(page)).dash?.picked ?? null) === null) return;
      await page.locator('.w-first .w-pick button').tap({ timeout: 2000 });
      expect((await probe(page)).dash?.picked ?? null).toBeNull();
    }).toPass({ timeout: 20_000 });
    await expect(page.locator('#w-sentence')).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  });

  test('the location flow: the control among the notes, then both counts under it, each a recount', async ({
    browser,
  }) => {
    const context = await phoneContext(browser, PHONES[0], {
      reducedMotion: 'reduce',
      geolocation: { latitude: LONDON.latitudeDeg, longitude: LONDON.longitudeDeg },
      permissions: ['geolocation'],
    });
    const page = await context.newPage();
    const outside = outsideRequests(page);
    await open(page, './?probe&view=dashboard&picture=lighter');
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
      null,
      { timeout: 30_000 },
    );
    const button = page.getByRole('button', { name: 'Use my location' });
    await button.scrollIntoViewIfNeeded();
    const before = await box(page, '.w-btn--loc');
    await button.tap();
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.both != null,
      null,
      { timeout: 30_000 },
    );
    await expect
      .poll(
        async () => {
          const both = (await probe(page)).dash?.both;
          const line = (await box(page, '.w-rest .w-small')).text;
          return (
            both != null &&
            line ===
              bothCountsLine(both.visitor, { name: both.city, distanceKm: both.cityKm }, both.home)
          );
        },
        { timeout: 20_000 },
      )
      .toBe(true);
    const both = (await probe(page)).dash?.both;
    if (both == null) throw new Error('The line of both counts is not written');
    expect(both.visitor).toBe(sky(LONDON, both.timeMs).frame.aboveCount);
    expect(both.home).toBe(sky(DEFAULT_OBSERVER, both.timeMs).frame.aboveCount);
    expect(both.city).toBe('London');
    // The line comes under the control, and the control has not moved away from the finger.
    const control = await box(page, '.w-btn--loc');
    const line = await box(page, '.w-rest .w-small');
    expect(line.top).toBeGreaterThanOrEqual(control.bottom - 20);
    expect(Math.abs(control.top - before.top)).toBeLessThanOrEqual(2);
    expect(control.height).toBeGreaterThanOrEqual(TAP_PX);
    await expectNoSidewaysScroll(page);
    expect(outside).toEqual([]);
    await context.close();
  });

  test('a question lights its answer, the questions step out for it, and Clear brings them back', async ({
    browser,
  }) => {
    const context = await phoneContext(browser, PHONES[1], { reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = errorsOf(page);
    await open(page, './?probe&picture=lighter');
    await toAsk(page);
    await expect.poll(async () => (await probe(page)).render.askZone !== null).toBe(true);
    const resting = (await probe(page)).render.askZone;
    await page.locator('.ask__q[data-q="starlink_share"]').tap();
    await expect
      .poll(async () => (await probe(page)).ask?.shown?.id ?? null, { timeout: 60_000 })
      .toBe('starlink_share');
    const shown = (await probe(page)).ask?.shown;
    if (shown == null) throw new Error('The answer went away');
    // Every object the answer names is lit, and they are the Starlink the story counted.
    const numbers = (await probe(page)).story.numbers;
    expect(shown.litNoradIds.length).toBeGreaterThan(1000);
    expect([numbers?.starlink, recount(Date.now()).starlink]).toContain(shown.litNoradIds.length);
    await expect(page.locator('.ask__bottom')).toBeHidden();
    const drawn = await box(page, '#ask-drawn');
    expect(drawn.text).toBe(`All ${formatCount(shown.litNoradIds.length)} are drawn here, lit.`);
    await expectTapTargets(page, '.ask__ctl button', 2);
    // With the questions out of the way the Earth has more room, and takes it.
    await expect
      .poll(async () => (await probe(page)).render.askZone?.diameterPx ?? 0, { timeout: 10_000 })
      .toBeGreaterThan(resting?.diameterPx ?? Infinity);
    const zone = (await probe(page)).render.askZone;
    const controls = await box(page, '.ask__ctl');
    if (zone == null) throw new Error('The Earth has no room measured');
    expect(zone.centreYPx - zone.diameterPx / 2).toBeGreaterThan(drawn.bottom);
    expect(zone.centreYPx + zone.diameterPx / 2).toBeLessThan(controls.top);
    await expectNoSidewaysScroll(page);
    await page.locator('#ask-clear').tap();
    await expect(page.locator('.ask__bottom')).toBeVisible();
    await expect.poll(async () => (await probe(page)).ask?.shown ?? null).toBeNull();
    expect(errors).toEqual([]);
    await context.close();
  });

  test('an object picked high in the picture is not under its own sentence: the sentence goes to the bottom', async ({
    browser,
  }) => {
    const context = await phoneContext(browser, PHONES[0], { reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = errorsOf(page);
    await open(page, './?probe&view=dashboard&picture=lighter');
    await page.addStyleTag({ content: SAFE_AREAS });
    await page.evaluate(() => {
      window.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
      null,
      { timeout: 30_000 },
    );
    // An object just under the count's sentence: where the picked object's sentence will lie.
    const count = await box(page, '#w-sentence');
    const at = await page.evaluate(
      ([from, to]) => {
        const seenHere = (window as unknown as Probed).__constellationProbe;
        const dash = seenHere.dash;
        if (dash === null) throw new Error('The dashboard is not there');
        for (let i = 0; i < seenHere.objects; i++) {
          const point = dash.screenOf(i);
          if (
            point.visible &&
            point.x > 60 &&
            point.x < window.innerWidth - 60 &&
            point.y > from &&
            point.y < to
          ) {
            return { index: i, x: point.x, y: point.y };
          }
        }
        throw new Error('No object is just under the sentence');
      },
      [count.bottom + 12, count.bottom + 110] as const,
    );
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.picked?.ring != null,
      null,
      { timeout: 30_000 },
    );
    await expect(page.locator('.d-window')).toHaveClass(/pick-low/, { timeout: 10_000 });
    const ring = (await probe(page)).dash?.picked?.ring;
    if (ring == null) throw new Error('The picked object has no ring');
    const pick = await box(page, '.w-first .w-pick');
    const credit = await box(page, '#credit');
    expect(pick.text).not.toBe('');
    // The ring is clear of the sentence, which now ends above the credit.
    expect(ring.y).toBeLessThan(pick.top - 10);
    expect(pick.bottom).toBeLessThanOrEqual(credit.top);
    await expectTapTargets(page, '.w-first .w-pick button', 1);
    // The ticker and the cue, where the sentence now stands, have stepped out.
    await expect
      .poll(async () => (await box(page, '.w-first > .w-ticker')).opacity, { timeout: 10_000 })
      .toBe(0);
    // Let go, the sentence's place is the top again for the next pick.
    await expect(async () => {
      if (((await probe(page)).dash?.picked ?? null) === null) return;
      await page.locator('.w-first .w-pick button').tap({ timeout: 2000 });
      expect((await probe(page)).dash?.picked ?? null).toBeNull();
    }).toPass({ timeout: 20_000 });
    await expect(page.locator('.d-window')).not.toHaveClass(/pick-low/, { timeout: 10_000 });
    expect(errors).toEqual([]);
    await context.close();
  });

  test('the notes pass under the name’s row on its own dark ground, and the first screen’s words have gone before the notes reach them', async ({
    browser,
  }) => {
    const context = await phoneContext(browser, PHONES[0], { reducedMotion: 'reduce' });
    const page = await context.newPage();
    await open(page, './?probe&view=dashboard&picture=lighter');
    await page.addStyleTag({ content: SAFE_AREAS });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
      null,
      { timeout: 30_000 },
    );
    const classes = (): Promise<string> => page.evaluate(() => document.documentElement.className);
    const ground = (): Promise<number> =>
      page.evaluate(() => {
        const row = document.querySelector('.chrome');
        return row === null ? -1 : Number(getComputedStyle(row, '::before').opacity);
      });
    const shownWords = (): Promise<number> =>
      page.evaluate(() => {
        const first = document.querySelector('.w-first');
        return first === null ? -1 : Number(getComputedStyle(first).getPropertyValue('--words'));
      });
    // At rest on the first screen nothing is under the name, and its row has no ground.
    expect(await classes()).not.toContain('notes-under');
    await expect.poll(ground).toBe(0);
    const start = await page.evaluate(() => window.scrollY);
    const cue = await box(page, CUE);
    const note = await box(page, '.w-note--nearest');
    // The first screen's words are mostly gone when the first note's words reach the cue:
    // they give way from the top edge of the notes' block, which comes up well before them.
    await scrollTo(page, Math.round(start + note.top - cue.top));
    await expect.poll(shownWords, { timeout: 10_000 }).toBeLessThanOrEqual(WORDS_LEFT_AT_CUE);
    // While any note is under the name's row, the row stands on its ground at full strength.
    const name = await box(page, '#wordmark');
    const first = await box(page, '.w-note--nearest');
    const from = await page.evaluate(() => window.scrollY);
    for (const pastPx of [10, 100, 200, 300]) {
      await scrollTo(page, Math.round(from + first.top - name.bottom + pastPx));
      await expect.poll(classes, { timeout: 10_000 }).toContain('notes-under');
      await expect.poll(ground, { timeout: 10_000 }).toBe(1);
    }
    // Back at the first screen the ground has gone again.
    await scrollTo(page, start);
    await expect.poll(classes, { timeout: 10_000 }).not.toContain('notes-under');
    await expect.poll(ground, { timeout: 10_000 }).toBe(0);
    await context.close();
  });

  test('on a short phone the SQL of every question is read in its own box, above the credit, and the Earth keeps its size', async ({
    browser,
  }) => {
    const context = await phoneContext(
      browser,
      { width: 360, height: 780 },
      { reducedMotion: 'reduce' },
    );
    const page = await context.newPage();
    const errors = errorsOf(page);
    await open(page, './?probe&picture=lighter');
    await toAsk(page);
    const ids = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.ask__q')].map((q) => q.dataset['q'] ?? ''),
    );
    expect(ids.length).toBeGreaterThanOrEqual(6);
    for (const id of ids) {
      await page.locator(`.ask__q[data-q="${id}"]`).tap();
      await expect
        .poll(async () => (await probe(page)).ask?.shown?.id ?? null, { timeout: 60_000 })
        .toBe(id);
      // The Earth takes the room the questions left; its room is read twice a second or so.
      await page.waitForTimeout(SETTLE_MS);
      const before = (await probe(page)).render.askZone;
      const controlsBefore = await box(page, '.ask__ctl');
      await page.locator('#ask-sql-btn').tap();
      await expect(page.locator('#ask-sql')).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      const credit = await box(page, '#credit');
      const text = await box(page, '#ask-sql-text');
      const engine = await box(page, '#ask-meta');
      const controls = await box(page, '.ask__ctl');
      const drawn = await box(page, '#ask-drawn');
      expect(engine.text, id).toMatch(/^SQLite /);
      expect(engine.bottom, id).toBeLessThanOrEqual(credit.top);
      expect(text.bottom, id).toBeLessThanOrEqual(engine.top + 1);
      expect(controls.top, id).toBeGreaterThanOrEqual(drawn.bottom);
      expect(controls.height, id).toBeGreaterThanOrEqual(TAP_PX);
      expect(controls.top, id).toBeLessThanOrEqual(controlsBefore.top);
      // Whatever does not fit is reached by scrolling the box itself, to its last line.
      const scroll = await page.evaluate(() => {
        const pre = document.getElementById('ask-sql-text');
        if (pre === null) throw new Error('The page has no SQL text');
        pre.scrollTop = pre.scrollHeight;
        return {
          hidden: pre.scrollHeight - pre.clientHeight,
          at: pre.scrollTop,
          overflow: getComputedStyle(pre).overflowY,
        };
      });
      expect(scroll.overflow, id).toBe('auto');
      expect(Math.abs(scroll.at - scroll.hidden), id).toBeLessThanOrEqual(1);
      // The Earth is not fitted to what the SQL leaves: it stays as the answer had it.
      expect((await probe(page)).render.askZone, id).toEqual(before);
      await expectNoSidewaysScroll(page);
      await page.locator('#ask-clear').tap();
      await expect(page.locator('.ask__bottom')).toBeVisible();
    }
    expect(errors).toEqual([]);
    await context.close();
  });

  test('held sideways it shows the first screen alone with its count and one line, and upright again the reader is where they were', async ({
    browser,
  }) => {
    const context = await phoneContext(browser, PHONES[0], { reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = errorsOf(page);
    await open(page, './?probe&picture=lighter');
    await goTo(page, MARK.dialEnd, 40);
    const before = await probe(page);
    expect(before.story.year).toBe(LAST_YEAR);

    await page.setViewportSize({ width: PHONES[0].height, height: PHONES[0].width });
    await expect
      .poll(async () => (await probe(page)).render.sideways, { timeout: 15_000 })
      .toBe(true);
    const turn = page.locator('.turn');
    await expect(turn).toBeVisible();
    await expect(turn).toHaveText(SIDEWAYS_LINE);
    await expect(page.locator('#s1')).toHaveText(
      /^\s*Right\s+now,\s+[\d,]+\s+objects\s+are\s+above\s+Penang\.\s*$/,
    );
    await expect(page.locator('#s1')).toBeInViewport();
    for (const gone of [
      '#whose',
      '#how',
      '#overhead',
      '#ask',
      '#foot',
      '#cue',
      '#rule',
      '#chrome',
    ]) {
      await expect(page.locator(gone)).toBeHidden();
    }
    // Nothing scrolls, and the count is still the worker's.
    const sideways = await page.evaluate(() => ({
      page: document.documentElement.scrollHeight,
      window: window.innerHeight,
      y: window.scrollY,
    }));
    expect(sideways.page).toBeLessThanOrEqual(sideways.window + 1);
    expect(sideways.y).toBe(0);
    const seen = await probe(page);
    expect(seen.aboveCount).toBe(recount(seen.frameTimeMs).above);
    await expectNoSidewaysScroll(page);

    await page.setViewportSize(PHONES[0]);
    await expect
      .poll(async () => (await probe(page)).render.sideways, { timeout: 15_000 })
      .toBe(false);
    await untilCaught(page);
    await expect
      .poll(async () => (await probe(page)).story.year, { timeout: 15_000 })
      .toBe(LAST_YEAR);
    const after = await probe(page);
    expect(Math.abs(after.story.scrollPx - before.story.scrollPx)).toBeLessThanOrEqual(3);
    await expect(turn).toBeHidden();
    expect(errors).toEqual([]);
    await context.close();
  });

  test('a change of the window’s height keeps the reader’s place in the story', async ({
    browser,
  }) => {
    const context = await phoneContext(browser, PHONES[0], { reducedMotion: 'reduce' });
    const page = await context.newPage();
    await open(page, './?probe&picture=lighter');
    const marks = (await probe(page)).story.landmarksPx;
    const from = marks[MARK.dialStart] ?? 0;
    await scrollTo(page, Math.round(from + 0.5 * ((marks[MARK.dialEnd] ?? from) - from)));
    const before = await probe(page);
    expect(before.story.dial).toBeGreaterThan(0.45);
    expect(before.story.dial).toBeLessThan(0.55);
    // The browser's bar shown again: the window is shorter by its height.
    await page.setViewportSize({ width: PHONES[0].width, height: PHONES[0].height - 110 });
    await expect
      .poll(async () => (await probe(page)).story.landmarksPx[MARK.dialEnd] ?? 0, {
        timeout: 15_000,
      })
      .not.toBe(marks[MARK.dialEnd]);
    await untilCaught(page);
    const after = await probe(page);
    expect(Math.abs(after.story.dial - before.story.dial)).toBeLessThan(0.01);
    expect(after.story.year).toBe(before.story.year);
    await expectNoSidewaysScroll(page);
    await context.close();
  });

  test('the lightest picture draws every object too, at one pixel a point and without trails', async ({
    browser,
  }) => {
    const context = await phoneContext(browser, PHONES[1], { reducedMotion: 'reduce' });
    const page = await context.newPage();
    await open(page, './?probe&picture=lightest');
    await expect(page.locator('html')).toHaveAttribute('data-render', 'lightest');
    const seen = await probe(page);
    expect(seen.render).toMatchObject({
      level: 'lightest',
      pixelRatio: 1,
      intervalMs: 2000,
      trailSegments: 0,
    });
    expect(seen.trailEnds).toBe(0);
    expect(seen.placedCount).toBe(recount(seen.frameTimeMs).drawn);
    expect(seen.aboveCount).toBe(recount(seen.frameTimeMs).above);
    const canvas = await page.evaluate(() => {
      const picture = document.getElementById('picture') as HTMLCanvasElement;
      return { width: picture.width, cssWidth: picture.clientWidth };
    });
    expect(canvas.width).toBe(canvas.cssWidth);
    // Answers arrive every 2 seconds, not every second.
    const first = seen.frameTimeMs;
    await expect
      .poll(async () => (await probe(page)).frameTimeMs, { timeout: 15_000 })
      .toBeGreaterThan(first);
    const second = (await probe(page)).frameTimeMs;
    await expect
      .poll(async () => (await probe(page)).frameTimeMs, { timeout: 15_000 })
      .toBeGreaterThan(second);
    expect((await probe(page)).frameTimeMs - second).toBeGreaterThanOrEqual(1900);
    await context.close();
  });
});

test.describe('still pictures', () => {
  test.setTimeout(240_000);
  const STILL_LINE =
    /^A still picture, made \d{1,2} [A-Z][a-z]+ \d{4} at \d\d:\d\d, Penang time\. The numbers are computed now\.$/;

  for (const [name, size, shape] of [
    ['a phone', PHONES[0], 'port'],
    ['a desk', { width: 1440, height: 900 }, 'desk'],
  ] as const) {
    test(`asked for on ${name}: a real picture for each place, live numbers, questions that say they cannot light, no dead control`, async ({
      browser,
    }) => {
      const context =
        shape === 'port'
          ? await phoneContext(browser, size, { reducedMotion: 'reduce' })
          : await browser.newContext({ viewport: size, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const outside = outsideRequests(page);
      const errors = errorsOf(page);
      const pictures: string[] = [];
      page.on('request', (request) => {
        const file = /\/stills\/([a-z-]+\.jpg)$/.exec(request.url())?.[1];
        if (file !== undefined) pictures.push(file);
      });
      await open(page, './?probe&picture=still');
      const root = page.locator('html');
      await expect(root).toHaveAttribute('data-render', 'still');
      await expect(root).toHaveClass(/no-picture/);
      await expect(page.locator('#rule')).toHaveText(STILL_LINE);
      /** The picture on screen: its file, and that it arrived and is shown. */
      const shownStill = () =>
        page.evaluate(() => {
          const on = document.querySelector<HTMLImageElement>('.stage__still img.is-on');
          return on === null
            ? null
            : {
                file: on.src.split('/').pop(),
                width: on.naturalWidth,
                opacity: getComputedStyle(on).opacity,
              };
        });
      await expect.poll(shownStill, { timeout: 15_000 }).toEqual({
        file: `${shape}-now.jpg`,
        width: shape === 'port' ? 864 : 1600,
        opacity: '1',
      });
      // Only the picture of the place on screen and the next one are asked for.
      expect([...new Set(pictures)].sort()).toEqual([`${shape}-now.jpg`, `${shape}-whose.jpg`]);
      // No label floats over a picture it cannot follow.
      await expect(page.locator('#pin-place')).toBeHidden();
      await expect(page.locator('#pin-ring')).toBeHidden();

      // The numbers are computed now: the count is the worker's, and it goes on changing.
      let seen = await probe(page);
      expect(seen.aboveCount).toBe(recount(seen.frameTimeMs).above);
      const firstTime = seen.frameTimeMs;
      await expect
        .poll(async () => (await probe(page)).frameTimeMs, { timeout: 15_000 })
        .toBeGreaterThan(firstTime);
      await expect(page.locator('#count')).toHaveText(/^[\d,]+$/);

      // The dial still turns with the scroll, and each place has its own picture.
      await goTo(page, MARK.travelEnd);
      await expect.poll(async () => (await shownStill())?.file).toBe(`${shape}-whose.jpg`);
      seen = await probe(page);
      const numbers = seen.story.numbers;
      if (numbers === null) throw new Error('The story has no numbers');
      expect(numbers.starlink).toBe(recount(numbers.timeMs).starlink);
      await goTo(page, MARK.dialStart);
      await expect.poll(async () => (await shownStill())?.file).toBe(`${shape}-bare.jpg`);
      await goTo(page, MARK.dialEnd, 40);
      await expect.poll(async () => (await shownStill())?.file).toBe(`${shape}-today.jpg`);
      expect((await probe(page)).story.year).toBe(LAST_YEAR);
      await expect(page.locator('#dial-year')).toHaveText(String(LAST_YEAR));
      await goTo(page, MARK.turnEnd, 40);
      await expect.poll(async () => (await shownStill())?.file).toBe(`${shape}-junk.jpg`);

      // The dashboard: its text and its small sky dome go on; what needs a moving picture is not offered.
      await goTo(page, MARK.homeEnd, 20);
      await expect.poll(async () => (await shownStill())?.file).toBe(`${shape}-dash.jpg`);
      await page.waitForFunction(
        () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
        null,
        { timeout: 30_000 },
      );
      seen = await probe(page);
      expect(seen.dash?.above).toBe(sky(DEFAULT_OBSERVER, seen.dash?.timeMs ?? 0).frame.aboveCount);
      await expect(page.locator('.w-go')).toBeHidden();
      await expect(page.locator('.w-keys')).toBeHidden();
      const dome = await page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('.w-dome__canvas');
        const context2d = canvas?.getContext('2d');
        if (canvas == null || context2d == null) return 0;
        const pixels = context2d.getImageData(0, 0, canvas.width, canvas.height).data;
        let lit = 0;
        for (let i = 3; i < pixels.length; i += 4) if ((pixels[i] ?? 0) > 0) lit++;
        return lit;
      });
      expect(dome).toBeGreaterThan(500);
      // A tap on the still picture picks nothing: there is no object in it to pick.
      // The press is made where the worker has an object now, on open picture.
      const where = await page.evaluate(() => {
        const seenHere = (window as unknown as Probed).__constellationProbe;
        const dash = seenHere.dash;
        if (dash === null) throw new Error('The dashboard is not there');
        for (let i = 0; i < seenHere.objects; i++) {
          const point = dash.screenOf(i);
          if (
            point.visible &&
            point.x > 0.45 * window.innerWidth &&
            point.x < window.innerWidth - 60 &&
            point.y > 0.42 * window.innerHeight &&
            point.y < 0.66 * window.innerHeight
          ) {
            return { x: point.x, y: point.y };
          }
        }
        throw new Error('No object is in the middle of the picture');
      });
      await page.mouse.click(where.x, where.y);
      await page.waitForTimeout(400);
      expect((await probe(page)).dash?.picked ?? null).toBeNull();
      // Every control that is shown does something: the location control is live.
      await expect(page.getByRole('button', { name: 'Use my location' })).toBeEnabled();

      // The questions run, and say that their objects cannot be lit.
      await toAsk(page);
      await expect.poll(async () => (await shownStill())?.file).toBe(`${shape}-ask.jpg`);
      await page.locator('.ask__q[data-q="starlink_share"]').click();
      await expect
        .poll(async () => (await probe(page)).ask?.shown?.id ?? null, { timeout: 60_000 })
        .toBe('starlink_share');
      await expect(page.locator('#ask-drawn')).toHaveText(
        /^All [\d,]+ have a position now\. Without a moving picture they cannot be lit on the globe\.$/,
      );
      await expect(page.locator('#ask-sentence')).toHaveText(/STARLINK/);
      await page.locator('#ask-clear').click();

      // The foot says what the device is showing, and when its pictures were made.
      await page.evaluate(() => {
        document.getElementById('foot-device')?.scrollIntoView({ block: 'center' });
      });
      await expect(page.locator('#foot-device')).toHaveText(
        /^This device is showing a still picture, because the address of this page asks for it\. The pictures were made \d{1,2} [A-Z][a-z]+ \d{4} at \d\d:\d\d, Penang time, from the [\d,]+ objects the moving page drew that second\. All [\d,]+ objects with a position now are counted, and every number is computed now, every second; nothing can be lit or moved in a still picture\.$/,
      );
      await expectNoSidewaysScroll(page);
      expect((await probe(page)).problems).toEqual([]);
      expect(errors).toEqual([]);
      expect(outside).toEqual([]);
      await context.close();
    });
  }

  test('a browser that cannot draw gets them by itself', async ({ baseURL }) => {
    const plain = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--disable-gpu', '--disable-3d-apis'],
    });
    const page = await plain.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(new URL('./?probe', baseURL).href);
    await page.waitForFunction(
      () => (window as unknown as Partial<Probed>).__constellationProbe?.live === true,
      null,
      { timeout: 60_000 },
    );
    await expect(page.locator('html')).toHaveAttribute('data-render', 'still');
    await expect(page.locator('#rule')).toHaveText(STILL_LINE);
    expect((await probe(page)).render.reason).toBe('no-webgl');
    await expect(page.locator('.stage__still img.is-on')).toHaveAttribute(
      'src',
      'stills/desk-now.jpg',
    );
    await plain.close();
  });

  test('with JavaScript off: the first still picture, one sentence and the link to the method page, no number, never a blank page', async ({
    browser,
  }) => {
    for (const [size, file] of [
      [PHONES[0], 'port-now.jpg'],
      [{ width: 1440, height: 900 }, 'desk-now.jpg'],
    ] as const) {
      const context = await browser.newContext({ viewport: size, javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto('./');
      const line = page.locator('#without-script');
      await expect(line).toBeVisible();
      await expect(line).toHaveText(WITHOUT_SCRIPT_LINE);
      // The story's words, which would stand there with their numbers missing, are not in
      // the page: the one sentence and the link to the method page, which needs no script,
      // are all a reader, a search or a screen reader finds.
      const words = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim());
      expect(words).toBe(`${WITHOUT_SCRIPT_LINE} ${METHOD_HEADING}`);
      const link = page.locator('#without-script-method');
      await expect(link).toBeVisible();
      expect((await link.boundingBox())?.y ?? 0).toBeGreaterThan(size.height / 2);
      const picture = page.locator('noscript img, body > div img').first();
      await expect(picture).toBeVisible();
      // The picture that was fetched is the one for this window's shape, and it covers the window.
      const response = await page.request.get(`./stills/${file}`);
      expect(response.ok()).toBe(true);
      const shown = await picture.boundingBox();
      expect(shown?.width).toBe(size.width);
      expect(shown?.height).toBe(size.height);
      await context.close();
    }
  });
});

test.describe('a desk after the phone work', () => {
  test('gets the full picture and the desk layout, and asks for neither the phone’s sheet nor a still picture', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const asked: string[] = [];
    page.on('request', (request) => asked.push(new URL(request.url()).pathname));
    await page.goto('./?probe');
    await page.waitForFunction(
      () => (window as unknown as Partial<Probed>).__constellationProbe?.dash?.ready === true,
      null,
      { timeout: 80_000 },
    );
    const root = page.locator('html');
    await expect(root).toHaveAttribute('data-layout', 'desktop');
    await expect(root).toHaveAttribute('data-render', 'full');
    const seen = await probe(page);
    expect(seen.render).toMatchObject({
      level: 'full',
      reason: 'none',
      intervalMs: 1000,
      trailSegments: 10,
      layout: 'desktop',
      sideways: false,
      zones: null,
    });
    expect(seen.render.pixelRatio).toBeLessThanOrEqual(2);
    expect(asked.filter((path) => /phone\.css|\/stills\/|still-/.test(path))).toEqual([]);
    expect(await page.locator('#phone-sheet').count()).toBe(0);
    // The layout facts of the first screen, as they were: the column, the margins, the cue.
    const words = await box(page, '#now .words');
    expect(words.left).toBeCloseTo(0.044 * 1440, 0);
    expect(words.width).toBeCloseTo(0.44 * 1440, 0);
    expect(words.top).toBeCloseTo(0.062 * 900, 0);
    expect((await box(page, '#s1')).fontPx).toBeCloseTo(0.041 * 1440 * SERIF_FIT, 1);
    const credit = await box(page, '#credit');
    expect(credit.right).toBeCloseTo(1440 - 0.044 * 1440, 0);
    expect(await page.locator('.d-window.is-phone').count()).toBe(0);
    expect(await page.locator('.w-first').count()).toBe(0);
    // A window made as narrow as a phone's asks for the sheet then, and takes the phone layout.
    await page.setViewportSize({ width: 430, height: 900 });
    await expect(root).toHaveAttribute('data-layout', 'phone', { timeout: 15_000 });
    await expect(page.locator('#phone-sheet')).toHaveCount(1);
    await expect
      .poll(async () => (await box(page, '#now .words')).left, { timeout: 15_000 })
      .toBe(18);
    await expect(page.locator('.d-window.is-phone .w-first')).toHaveCount(1);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(root).toHaveAttribute('data-layout', 'desktop', { timeout: 15_000 });
    await expect(page.locator('.w-first')).toHaveCount(0);
    await expect
      .poll(async () => (await box(page, '#now .words')).width)
      .toBeCloseTo(0.44 * 1440, 0);
  });
});
