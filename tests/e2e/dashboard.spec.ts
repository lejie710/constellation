/**
 * The dashboard of the built site, in Chrome.
 *
 * The page's own figures cannot prove themselves, so every number is counted
 * again here, in Node, from the snapshot's files and the orbit logic run at
 * the instant the page says its counts are for. What the visitor can do to
 * the picture is done with real clicks, drags and key presses.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  bothCountsLine,
  nearestParts,
  pathLine,
  pickedSentence,
  SHORTCUTS,
  type PickedFacts,
} from '../../src/core/dashboard-words.ts';
import { DEFAULT_OBSERVER } from '../../src/core/observer-geometry.ts';
import { formatCount } from '../../src/core/phrases.ts';
import type { Observer } from '../../src/core/types.ts';
import { OrbitSession } from '../../src/orbit/session.ts';
import type { CameraPose } from '../../src/scene/camera-pose.ts';

const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');
const read = (name: string): string => readFileSync(resolve(SNAPSHOT, name), 'utf8');

// ---- the snapshot, read here without the page's readers
const WHAT = new Map(
  read('drawn.csv')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
    .map((fields) => [
      Number(fields[0]),
      { kind: fields[1] ?? '', operator: fields[2] ?? '', year: Number(fields[3]) },
    ]),
);
const NAMES = new Map(
  read('elements.csv')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
    .filter((fields) => fields.length === 17)
    .map((fields) => [Number(fields[11]), fields[0] ?? '']),
);
const KIND_WORDS: Record<string, string> = {
  payload_working: 'working satellites',
  rocket_body: 'rocket bodies',
  debris: 'debris',
  payload_not_working: 'satellites recorded as not working',
  payload_status_not_recorded: 'satellites with no status recorded',
  unknown: 'objects of no identified type',
};
const LONDON: Observer = { latitudeDeg: 51.5074, longitudeDeg: -0.1278, heightKm: 0 };
const SAO_PAULO: Observer = { latitudeDeg: -23.5505, longitudeDeg: -46.6333, heightKm: 0 };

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
  return { frame: reply, ids: made.ids, session: made.session };
}

// ---- driving the page
interface DashView {
  ready: boolean;
  active: boolean;
  where: string;
  location: string;
  timeMs: number;
  above: number;
  both: { timeMs: number; visitor: number; home: number; city: string; cityKm: number } | null;
  nearest: { index: number; noradId: number; name: string; rangeKm: number } | null;
  overhead: {
    above: number;
    starlink: number;
    kinds: { kind: string; count: number }[];
    strip: { key: string; count: number }[];
  } | null;
  station: {
    pass: { state: string; riseMs?: number | null; setMs?: number | null };
    line: string;
  } | null;
  ticker: { noradId: number; type: string; timeMs: number; words: string }[];
  picked: {
    index: number;
    noradId: number;
    shortcut: number | null;
    following: boolean;
    facts: PickedFacts | null;
    periodMinutes: number;
    pathPoints: number;
    ring: { x: number; y: number } | null;
  } | null;
  view: { turnedLatitudeDeg: number; turnedLongitudeDeg: number; follow: object | null };
  away: boolean;
  dragging: boolean;
  gliding: boolean;
  placesLoaded: boolean;
  citiesLoaded: boolean;
  screenOf(index: number): { x: number; y: number; visible: boolean };
  indexOf(noradId: number): number;
}
interface ProbeView {
  objects: number;
  problems: string[];
  direct: boolean;
  dash: DashView | null;
  story: {
    pose: CameraPose;
    caught: boolean;
    shows: { dash: number };
    landmarksPx: number[];
    ringLabel: { shown: boolean; fromRingPx: number } | null;
  };
}
type Probed = Window & { __constellationProbe: ProbeView };

const DIRECT = './?probe&view=dashboard';

/** Opens an address and waits until the dashboard is the screen at rest, with its numbers written. */
const open = async (page: Page, address = DIRECT): Promise<void> => {
  await page.goto(address);
  await page.waitForFunction(
    () => (window as unknown as Partial<Probed>).__constellationProbe?.dash?.ready === true,
    null,
    { timeout: 80_000 },
  );
  if (!address.includes('view=dashboard')) {
    await page.evaluate(() => {
      // The dashboard at rest is where the way home ends: the page goes on below it.
      window.scrollTo(
        0,
        (window as unknown as Probed).__constellationProbe.story.landmarksPx[8] ?? 0,
      );
    });
  }
  await page.waitForFunction(
    () => {
      const dash = (window as unknown as Probed).__constellationProbe.dash;
      return dash?.active === true && dash.placesLoaded && dash.citiesLoaded;
    },
    null,
    { timeout: 60_000 },
  );
};

/** The dashboard's words and state, read in one step so that they belong together. */
const look = (page: Page) =>
  page.evaluate(() => {
    const text = (selector: string): string =>
      (document.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const box = (selector: string): number[] => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return r === undefined ? [] : [r.left, r.top, r.right, r.bottom].map((n) => Math.round(n));
    };
    const probe = (window as unknown as Probed).__constellationProbe;
    return {
      dash: JSON.parse(JSON.stringify(probe.dash)) as DashView,
      pose: JSON.parse(JSON.stringify(probe.story.pose)) as CameraPose,
      problems: [...probe.problems],
      sentence: text('.w-sentence'),
      both: text('.w-small'),
      locButton: text('.w-btn--loc'),
      locNote: text('.w-locnote'),
      go: Array.from(document.querySelectorAll('.w-go__btn'), (b) => b.textContent ?? ''),
      nearest: text('.w-note--nearest .w-line'),
      station: text('.w-note--station .w-line'),
      caveat: text('.w-note--station .w-read'),
      caption: text('.w-ticker .w-read'),
      ticks: Array.from(document.querySelectorAll('.w-tick'), (li) =>
        (li.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ),
      kindsHead: text('.w-kinds .w-read'),
      kinds: Array.from(document.querySelectorAll('.w-kinds__list li'), (li) =>
        (li.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ),
      strip: Array.from(document.querySelectorAll<HTMLElement>('.w-kinds__strip i'), (i) => [
        i.dataset.kind ?? '',
        Number(i.style.flexGrow),
      ]),
      more: text('.w-more'),
      pick: text('.w-pick__line'),
      pickPath: text('.w-pick__path span'),
      pickShown: document.querySelector('.w-pick')?.hasAttribute('hidden') === false,
      live: text('.w-live'),
      story: text('.credit a'),
      pinName: text('#pin-name'),
      backShown: document.querySelector('.w-back')?.hasAttribute('hidden') === false,
      back: text('.w-back'),
      boxes: {
        left: box('.w-left'),
        sentence: box('.w-sentence'),
        loc: box('.w-loc'),
        go: box('.w-go'),
        notes: box('.w-notes'),
        foot: box('.w-foot'),
        dome: box('.w-dome'),
        ticker: box('.w-ticker'),
        kinds: box('.w-kinds'),
        more: box('.w-more'),
      },
      stored: window.localStorage.length + window.sessionStorage.length + document.cookie.length,
      scrollY: window.scrollY,
    };
  });
type Look = Awaited<ReturnType<typeof look>>;

/** Reads until the words on the page are the ones written from the answer the probe names. */
const settled = async (page: Page): Promise<Look> => {
  let seen = await look(page);
  for (let attempt = 0; attempt < 8; attempt++) {
    const count = `Right now, ${formatCount(seen.dash.above)} objects`;
    if (seen.sentence.startsWith(count) && seen.dash.overhead?.above === seen.dash.above) break;
    await page.waitForTimeout(120);
    seen = await look(page);
  }
  return seen;
};

const picked = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => (window as unknown as Probed).__constellationProbe.dash?.picked?.facts != null,
    null,
    { timeout: 20_000 },
  );
};

/** A drawn object alone on the picture: nothing else within reach of a click on it, and no words over it. */
const loneObject = (page: Page) =>
  page.evaluate(() => {
    const probe = (window as unknown as Probed).__constellationProbe;
    const dash = probe.dash;
    if (dash === null) return null;
    const points: { index: number; x: number; y: number }[] = [];
    for (let i = 0; i < probe.objects; i++) {
      const at = dash.screenOf(i);
      if (at.visible) points.push({ index: i, x: at.x, y: at.y });
    }
    for (const candidate of points) {
      if (candidate.x < window.innerWidth * 0.45 || candidate.y > window.innerHeight * 0.7)
        continue;
      // Room is kept to the right of it, for a drag that ends on it.
      if (candidate.y < 60 || candidate.x > window.innerWidth - 250) continue;
      const under = document.elementFromPoint(candidate.x, candidate.y);
      if (under?.closest('#stage') == null) continue;
      const crowded = points.some(
        (other) =>
          other.index !== candidate.index &&
          Math.hypot(other.x - candidate.x, other.y - candidate.y) < 26,
      );
      if (!crowded) return candidate;
    }
    return null;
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

test.describe('the dashboard', () => {
  test('shows the same thing by scroll and by the direct link', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const scrolled = await context.newPage();
    const direct = await context.newPage();
    await Promise.all([open(scrolled, './?probe'), open(direct)]);
    const a = await settled(scrolled);
    const b = await settled(direct);
    // The same blocks in the same places.
    expect(b.boxes.sentence).toEqual(a.boxes.sentence);
    expect(b.boxes.loc).toEqual(a.boxes.loc);
    expect(b.boxes.go).toEqual(a.boxes.go);
    expect(b.boxes.foot.slice(0, 1)).toEqual(a.boxes.foot.slice(0, 1));
    expect(b.boxes.dome).toEqual(a.boxes.dome);
    expect(b.boxes.more).toEqual(a.boxes.more);
    // The same words, the numbers apart: they are of two different seconds.
    const words = (seen: Look): unknown => ({
      sentence: seen.sentence.replace(/\d[\d,]*/, 'N'),
      locButton: seen.locButton,
      locNote: seen.locNote,
      go: seen.go,
      caption: seen.caption,
      kindsHead: seen.kindsHead,
      more: seen.more,
      caveat: seen.caveat,
    });
    expect(words(b)).toEqual(words(a));
    expect(a.sentence).toMatch(/^Right now, [\d,]+ objects are above Penang\.$/);
    expect(a.locButton).toBe('Use my location');
    expect(a.locNote).toBe('Stays in your browser.');
    expect(a.go).toEqual(['The space station', 'China’s space station', 'Hubble', 'MEASAT 3D']);
    expect(a.caption).toBe('Looking up: north at the top, east on the left.');
    expect(a.kindsHead).toBe('What is overhead');
    expect(a.more).toBe('Below: ask the catalogue');
    // The same camera: the first screen's window over the observer.
    for (let axis = 0; axis < 3; axis++) {
      expect(b.pose.position[axis]).toBeCloseTo(a.pose.position[axis] ?? NaN, 9);
      expect(b.pose.target[axis]).toBeCloseTo(a.pose.target[axis] ?? NaN, 9);
    }
    // Only the direct address offers the way to the story, and has no story on the page.
    expect(b.story).toBe('See the story');
    expect(a.story).toBe('');
    await expect(direct.locator('#now')).toBeHidden();
    await expect(scrolled.locator('#beat-junk')).toHaveCSS('opacity', '0');
    expect([...a.problems, ...b.problems]).toEqual([]);
    await context.close();
  });

  test('states numbers that equal a count made in Node at the page’s own instant', async ({
    page,
  }) => {
    await open(page);
    // Long enough for the ticker to have shown a crossing.
    await page.waitForFunction(
      () => ((window as unknown as Probed).__constellationProbe.dash?.ticker.length ?? 0) > 0,
      null,
      { timeout: 40_000 },
    );
    const seen = await settled(page);
    const { frame, ids, session } = sky(DEFAULT_OBSERVER, seen.dash.timeMs);

    // 1 the count
    expect(seen.dash.above).toBe(frame.aboveCount);
    expect(seen.sentence).toBe(
      `Right now, ${formatCount(frame.aboveCount)} objects are above Penang.`,
    );

    // 5 the nearest object
    let nearest = -1;
    for (let i = 0; i < ids.length; i++) {
      if (frame.placed[i] !== 1) continue;
      if (nearest < 0 || (frame.rangeKm[i] ?? Infinity) < (frame.rangeKm[nearest] ?? Infinity)) {
        nearest = i;
      }
    }
    expect(seen.dash.nearest?.noradId).toBe(ids[nearest]);
    expect(seen.nearest).toBe(
      nearestParts(NAMES.get(ids[nearest] ?? -1) ?? '', frame.rangeKm[nearest] ?? NaN).join(''),
    );

    // 6 what is overhead
    const byKind = new Map<string, number>();
    let starlink = 0;
    for (let i = 0; i < ids.length; i++) {
      if (frame.above[i] !== 1) continue;
      const what = WHAT.get(ids[i] ?? -1);
      if (what === undefined) throw new Error('An object has no row in drawn.csv');
      byKind.set(what.kind, (byKind.get(what.kind) ?? 0) + 1);
      if (what.kind === 'payload_working' && what.operator === 'Starlink') starlink++;
    }
    const expected = Object.keys(KIND_WORDS)
      .filter((kind) => (byKind.get(kind) ?? 0) > 0)
      .map(
        (kind) =>
          `${KIND_WORDS[kind] ?? ''} ${formatCount(byKind.get(kind) ?? 0)}` +
          (kind === 'payload_working' ? `, ${formatCount(starlink)} of them Starlink` : ''),
      );
    expect(seen.kinds).toEqual(expected);
    const stripTotal = seen.strip.reduce((sum, piece) => sum + Number(piece[1]), 0);
    expect(stripTotal).toBe(frame.aboveCount);
    expect(seen.strip[0]).toEqual(['starlink', starlink]);

    // 4 the space station: the pass the worker's search finds from the same instant
    const pass = session.handle({
      type: 'pass',
      noradId: 25544,
      fromMs: seen.dash.timeMs,
    })?.response;
    if (pass?.type !== 'pass') throw new Error('The orbit logic gave no pass');
    expect(seen.dash.station?.pass.state).toBe(pass.result.found ? 'pass' : 'none');
    if (pass.result.found) {
      expect(seen.dash.station?.pass.setMs).toBe(pass.result.pass.setMs);
      if (pass.result.pass.riseMs !== null && seen.dash.station?.pass.riseMs != null) {
        expect(seen.dash.station.pass.riseMs).toBe(pass.result.pass.riseMs);
      }
      expect(seen.station).toMatch(
        /^The space station (rises above 10° in [\d:]+|is above 10° now, for another [\d:]+)\.$/,
      );
      expect(seen.caveat).toBe('A pass time, not a promise of seeing it.');
    }

    // 3 rises and sets: each line is an object that crossed the rule at its instant
    expect(seen.ticks.length).toBeGreaterThan(0);
    expect(seen.ticks.length).toBeLessThanOrEqual(3);
    for (const line of seen.dash.ticker) {
      const at = sky(DEFAULT_OBSERVER, line.timeMs);
      const before = sky(DEFAULT_OBSERVER, line.timeMs - 5000);
      const index = at.ids.indexOf(line.noradId);
      const nowAbove = at.frame.above[index];
      const wasAbove = before.frame.above[index];
      expect([wasAbove, nowAbove], line.words).toEqual(line.type === 'rise' ? [0, 1] : [1, 0]);
      expect(line.words).toMatch(/^(rose|set) [NESW]{1,3}$/);
    }
    expect(seen.problems).toEqual([]);
  });

  for (const [name, place, city] of [
    ['London', LONDON, 'London'],
    ['São Paulo', SAO_PAULO, 'São Paulo'],
  ] as const) {
    test(`with a location near ${name} states the visitor’s count, the city and Penang’s count`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        geolocation: { latitude: place.latitudeDeg, longitude: place.longitudeDeg },
        permissions: ['geolocation'],
      });
      const page = await context.newPage();
      const outside = outsideRequests(page);
      const errors = errorsOf(page);
      await open(page);
      await page.getByRole('button', { name: 'Use my location' }).click();
      await page.waitForFunction(
        () => (window as unknown as Probed).__constellationProbe.dash?.both != null,
        null,
        { timeout: 30_000 },
      );
      let seen = await look(page);
      for (
        let attempt = 0;
        attempt < 10 && !seen.both.startsWith(formatCount(seen.dash.both?.visitor ?? -1));
        attempt++
      ) {
        await page.waitForTimeout(100);
        seen = await look(page);
      }
      const both = seen.dash.both;
      if (both === null) throw new Error('The line of both counts is not written');
      // Both counts are of the same second, and each is what the orbit logic counts there.
      expect(both.visitor).toBe(sky(place, both.timeMs).frame.aboveCount);
      expect(both.home).toBe(sky(DEFAULT_OBSERVER, both.timeMs).frame.aboveCount);
      expect(both.city).toBe(city);
      expect(both.cityKm).toBeLessThan(10);
      expect(seen.both).toBe(
        bothCountsLine(both.visitor, { name: city, distanceKm: both.cityKm }, both.home),
      );
      expect(seen.sentence).toMatch(/^Right now, [\d,]+ objects are above your location\.$/);
      expect(seen.pinName).toBe('You');
      // The clock beside the place's name is Penang's own: a visitor's label is the one word.
      await expect(page.locator('#pin-place')).not.toHaveClass(/has-clock/);
      expect(seen.locButton).toBe('Back to Penang');
      expect(seen.dash.where).toBe('visitor');
      // Nothing stored, nothing sent.
      expect(seen.stored).toBe(0);
      expect(outside).toEqual([]);

      await page.getByRole('button', { name: 'Back to Penang' }).click();
      await page.waitForFunction(
        () => {
          const dash = (window as unknown as Probed).__constellationProbe.dash;
          return dash?.where === 'home' && !document.querySelector('.d-window.is-settling');
        },
        null,
        { timeout: 30_000 },
      );
      const home = await settled(page);
      expect(home.sentence).toBe(
        `Right now, ${formatCount(sky(DEFAULT_OBSERVER, home.dash.timeMs).frame.aboveCount)} objects are above Penang.`,
      );
      expect(home.both).toBe('');
      expect(home.pinName).toBe('Penang');
      await expect(page.locator('#pin-place')).toHaveClass(/has-clock/);
      expect(home.locButton).toBe('Use my location');
      expect(errors).toEqual([]);
      await context.close();
    });
  }

  test('stays on Penang with one calm line when the location is not shared', async ({
    browser,
  }) => {
    const context = await browser.newContext({ permissions: [] });
    const page = await context.newPage();
    const errors = errorsOf(page);
    await open(page);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.locator('.w-locnote')).toHaveText(
      'Location not shared. Still showing Penang.',
    );
    const seen = await settled(page);
    expect(seen.dash.where).toBe('home');
    expect(seen.dash.location).toBe('denied');
    expect(seen.locButton).toBe('Use my location');
    expect(seen.sentence).toBe(
      `Right now, ${formatCount(sky(DEFAULT_OBSERVER, seen.dash.timeMs).frame.aboveCount)} objects are above Penang.`,
    );
    expect(seen.pinName).toBe('Penang');
    expect(seen.stored).toBe(0);
    expect(errors).toEqual([]);
    await context.close();
  });

  test('picks the object under a real click, not on a drag, and lets it go on Escape', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const errors = errorsOf(page);
    await open(page);
    const target = await loneObject(page);
    if (target === null) throw new Error('No object stands alone on the picture');
    await page.mouse.click(target.x, target.y);
    await picked(page);
    const seen = await look(page);
    const chosen = seen.dash.picked;
    const facts = chosen?.facts ?? null;
    if (chosen === null || facts === null) throw new Error('Nothing is picked');
    expect(chosen.index).toBe(target.index);
    // The sentence is the one the facts compose, and the facts are the snapshot's and the orbit logic's.
    expect(seen.pick).toBe(pickedSentence(facts));
    expect(seen.live).toBe(seen.pick);
    const what = WHAT.get(chosen.noradId);
    expect(facts.name).toBe(NAMES.get(chosen.noradId));
    expect(facts.kind).toBe(what?.kind);
    expect(facts.launchYear).toBe(what?.year);
    const { frame, ids } = sky(DEFAULT_OBSERVER, seen.dash.timeMs);
    const index = ids.indexOf(chosen.noradId);
    expect(facts.above).toBe(frame.above[index] === 1);
    expect(Math.abs(facts.rangeKm - (frame.rangeKm[index] ?? NaN))).toBeLessThan(60);
    expect(seen.pickPath).toBe(pathLine(chosen.periodMinutes, facts.stays));
    expect(chosen.pathPoints).toBe(289);
    expect(chosen.following).toBe(false);
    expect(seen.pickShown).toBe(true);
    // The fine ring is on the object.
    const ring = chosen.ring;
    if (ring === null) throw new Error('The ring is not on the picture');
    expect(Math.hypot(ring.x - target.x, ring.y - target.y)).toBeLessThan(6);
    // The other notes recede while something is picked.
    await expect(page.locator('.w-notes')).toBeHidden();
    await expect(page.locator('.w-foot')).toHaveCSS('opacity', '0.34');

    await page.keyboard.press('Escape');
    await expect(page.locator('.w-pick')).toBeHidden();
    expect((await look(page)).dash.picked).toBeNull();
    await expect(page.locator('.w-notes')).toBeVisible();

    // A press that travels turns the globe and never picks, though it ends on an object.
    const again = await loneObject(page);
    if (again === null) throw new Error('No object stands alone on the picture');
    await page.mouse.move(again.x + 180, again.y + 40);
    await page.mouse.down();
    await page.mouse.move(again.x + 90, again.y + 20, { steps: 8 });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.dragging === true,
      null,
      { timeout: 10_000 },
    );
    await page.mouse.move(again.x, again.y, { steps: 8 });
    await page.waitForTimeout(200);
    await page.mouse.up();
    const dragged = await look(page);
    expect(dragged.dash.picked).toBeNull();
    expect(dragged.dash.view.turnedLongitudeDeg).toBeGreaterThan(1);
    expect(dragged.dash.away).toBe(true);
    expect(dragged.backShown).toBe(true);
    expect(dragged.back).toBe('Back to Penang');
    // North stays up.
    expect(dragged.pose.up).toEqual([0, 1, 0]);

    // The way home.
    await page.getByRole('button', { name: 'Back to Penang' }).click();
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.away === false,
    );
    await expect(page.locator('.w-back')).toBeHidden();
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.gliding === false,
      null,
      { timeout: 30_000 },
    );

    // "Clear" lets a picked object go.
    const third = await loneObject(page);
    if (third === null) throw new Error('No object stands alone on the picture');
    await page.mouse.click(third.x, third.y);
    await picked(page);
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.locator('.w-pick')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('each shortcut flies to, picks and follows its own catalogue number', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    const labels = ['The space station', 'China’s space station', 'Hubble', 'MEASAT 3D'];
    for (const [at, shortcut] of SHORTCUTS.entries()) {
      const label = labels[at] ?? '';
      await page.getByRole('button', { name: label, exact: true }).click();
      await picked(page);
      const seen = await look(page);
      const chosen = seen.dash.picked;
      expect(chosen?.noradId).toBe(shortcut.noradId);
      expect(chosen?.shortcut).toBe(shortcut.noradId);
      expect(chosen?.following).toBe(true);
      expect(seen.dash.view.follow).not.toBeNull();
      expect(seen.dash.away).toBe(true);
      // The sentence opens with the button's plain name; a station is never called a satellite.
      expect(seen.pick.startsWith(`${label.replace('’', '’')}, `)).toBe(true);
      expect(seen.pick).toMatch(
        / km from Penang\. It is (not )?in Penang's sky now, and (is )?over /,
      );
      if (!shortcut.saysKind) expect(seen.pick).not.toContain('satellite');
      else expect(seen.pick).toContain(', a working satellite launched in ');
      await expect(page.getByRole('button', { name: label, exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      if (shortcut.noradId === 52904) {
        expect(seen.pick.endsWith(', where it stays.')).toBe(true);
        expect(seen.pickPath).toMatch(
          /^It goes once round in 23 hours 56 minutes, in step with the turning Earth, so its path is a point\.$/,
        );
      } else {
        expect(seen.pickPath).toMatch(
          /^The line is where it flies in the next \d+ minutes, once round the Earth\.$/,
        );
      }
      await page.waitForTimeout(450);
      await page.getByRole('button', { name: 'Clear', exact: true }).click();
      await expect(page.locator('.w-pick')).toBeHidden();
      expect((await look(page)).dash.view.follow).toBeNull();
    }
  });

  test('a space station picked by a click reads by its plain name, never as a working satellite', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const plain = ['The space station', 'China’s space station'];
    for (const [at, label] of plain.entries()) {
      const noradId = SHORTCUTS[at]?.noradId ?? 0;
      // The shortcut brings the station into view; the click on its point then picks it with no shortcut.
      await page.getByRole('button', { name: label, exact: true }).click();
      await picked(page);
      await page.waitForTimeout(450);
      const point = await page.evaluate((id) => {
        const dash = (window as unknown as Probed).__constellationProbe.dash;
        return dash === null ? null : dash.screenOf(dash.indexOf(id));
      }, noradId);
      if (point === null || !point.visible) throw new Error('The station is not on the picture');
      await page.mouse.click(point.x, point.y);
      await page.waitForFunction((id) => {
        const now = (window as unknown as Probed).__constellationProbe.dash?.picked;
        return now?.noradId === id && now.shortcut === null && now.facts != null;
      }, noradId);
      const seen = await look(page);
      expect(seen.dash.picked?.facts?.kind).toBeNull();
      expect(seen.pick.startsWith(`${label}, launched in `)).toBe(true);
      expect(seen.pick).not.toContain('satellite');
      await page.keyboard.press('Escape');
      await expect(page.locator('.w-pick')).toBeHidden();
    }
  });

  test('cuts a flight for a visitor who asked for reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const home = (await look(page)).pose;
    await page.getByRole('button', { name: 'Hubble', exact: true }).click();
    await picked(page);
    const first = (await look(page)).pose;
    await page.waitForTimeout(400);
    const later = (await look(page)).pose;
    // The camera is already with the object: it moved from home at once, and from then only as the object flies.
    const moved = (a: CameraPose, b: CameraPose): number =>
      Math.hypot(...a.position.map((value, axis) => value - (b.position[axis] ?? 0)));
    expect(moved(first, home)).toBeGreaterThan(0.2);
    expect(moved(later, first)).toBeLessThan(0.02);
    await page.keyboard.press('Escape');
    await expect
      .poll(async () => moved((await look(page)).pose, home), { timeout: 10_000 })
      .toBeLessThan(1e-9);
  });

  test('steps through the objects overhead with the arrow keys, announcing each', async ({
    page,
  }) => {
    await open(page);
    await page.locator('.w-keys').focus();
    await expect(page.locator('.w-keys__hint')).toHaveText(
      'Left and right arrows step through the objects above Penang.',
    );
    await page.keyboard.press('ArrowRight');
    await picked(page);
    const one = await look(page);
    expect(one.dash.picked?.facts?.above).toBe(true);
    expect(one.live).toBe(one.pick);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((before) => {
      const now = (window as unknown as Probed).__constellationProbe.dash?.picked;
      return now?.facts != null && now.index !== before;
    }, one.dash.picked?.index ?? -1);
    const two = await look(page);
    expect(two.dash.picked?.facts?.above).toBe(true);
    expect(two.live).toBe(two.pick);
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(
      (before) => (window as unknown as Probed).__constellationProbe.dash?.picked?.index === before,
      one.dash.picked?.index ?? -1,
    );
    await page.keyboard.press('Escape');
    await expect(page.locator('.w-pick')).toBeHidden();
  });

  test('is restored by scrolling to the top and back, and is reached by the keyboard’s own scrolling', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, './?probe');
    const rest = await look(page);
    expect(rest.dash.active).toBe(true);
    // Pick, then turn the globe.
    await page.getByRole('button', { name: 'Hubble', exact: true }).click();
    await picked(page);
    await page.mouse.move(900, 300);
    await page.mouse.down();
    await page.mouse.move(700, 330, { steps: 10 });
    await page.mouse.up();
    expect((await look(page)).dash.away).toBe(true);

    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await page.waitForFunction(() => {
      const probe = (window as unknown as Probed).__constellationProbe;
      return probe.story.caught && window.scrollY === 0 && probe.dash?.active === false;
    });
    const top = await look(page);
    expect(top.dash.picked).toBeNull();
    expect(top.dash.away).toBe(false);
    await expect(page.locator('#dash')).toHaveCSS('opacity', '0');
    await expect(page.locator('.w-back')).toBeHidden();

    await page.evaluate(() => {
      // The dashboard at rest is where the way home ends: the page goes on below it.
      window.scrollTo(
        0,
        (window as unknown as Probed).__constellationProbe.story.landmarksPx[8] ?? 0,
      );
    });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
    );
    await page.waitForTimeout(300);
    const back = await look(page);
    expect(back.dash.picked).toBeNull();
    expect(back.dash.away).toBe(false);
    expect(back.pickShown).toBe(false);
    for (let axis = 0; axis < 3; axis++) {
      expect(back.pose.position[axis]).toBeCloseTo(rest.pose.position[axis] ?? NaN, 9);
      expect(back.pose.target[axis]).toBeCloseTo(rest.pose.target[axis] ?? NaN, 9);
    }
    // The same blocks in the same places. The notes are live text of two different seconds and
    // may take another line, so their bottom edge, and their column's, is not compared.
    const placed = (boxes: Look['boxes']): unknown => ({
      ...boxes,
      left: boxes.left.slice(0, 3),
      notes: boxes.notes.slice(0, 3),
    });
    expect(placed(back.boxes)).toEqual(placed(rest.boxes));
    await expect(page.locator('#dash')).toHaveCSS('opacity', '1');

    // From the junk's rest, one press of Space lands on the dashboard in full.
    await page.evaluate(() => {
      const marks = (window as unknown as Probed).__constellationProbe.story.landmarksPx;
      window.scrollTo(
        0,
        Math.round(((marks[6] ?? 0) + (marks[7] ?? 0)) / 2 + 0.4 * window.innerHeight),
      );
    });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.story.caught,
    );
    await page.locator('body').press('Space');
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
      null,
      { timeout: 20_000 },
    );
    await expect(page.locator('#dash')).toHaveCSS('opacity', '1');
    await expect(page.locator('#beat-junk')).toHaveCSS('opacity', '0');
  });

  test('keeps the ring’s label on the ring’s line, or does not show it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    const label = () =>
      page.evaluate(() => {
        const probe = (window as unknown as Probed).__constellationProbe;
        return {
          ring: probe.story.ringLabel,
          off: document.querySelector('#pin-ring')?.classList.contains('is-off') === true,
          gliding: probe.dash?.gliding === true,
        };
      });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.gliding === false,
      null,
      { timeout: 30_000 },
    );
    // At rest it is shown, a little inside the ring.
    const rest = await label();
    expect(rest.ring?.shown).toBe(true);
    expect(rest.off).toBe(false);
    expect(rest.ring?.fromRingPx).toBeGreaterThan(0);
    expect(rest.ring?.fromRingPx).toBeLessThanOrEqual(140);
    // A drag to the left takes the ring's left edge under the notes: the label, which keeps
    // clear of the notes, would be left standing far from its line, so it steps out.
    await page.mouse.move(1060, 300);
    await page.mouse.down();
    await page.mouse.move(900, 300, { steps: 10 });
    await page.mouse.move(740, 300, { steps: 10 });
    const during = await label();
    await page.mouse.up();
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.gliding === false,
      null,
      { timeout: 30_000 },
    );
    for (const seen of [during, await label()]) {
      if (seen.ring === null) throw new Error('The ring’s label is not placed at the dashboard');
      expect(seen.off).toBe(!seen.ring.shown);
      if (seen.ring.shown) expect(seen.ring.fromRingPx).toBeLessThanOrEqual(140);
    }
    const turned = await label();
    expect(turned.ring?.fromRingPx).toBeGreaterThan(140);
    expect(turned.off).toBe(true);
  });

  test('picks an object seen in the empty part of a block of words', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    // An object that a block of the dashboard lies over, well clear of every word and control,
    // with no other object within reach of the click.
    const target = await page.evaluate(() => {
      const probe = (window as unknown as Probed).__constellationProbe;
      const dash = probe.dash;
      const block = document.querySelector('#dash');
      if (dash === null || block === null) return null;
      const words: DOMRect[] = [];
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        if ((node.nodeValue ?? '').trim() === '') continue;
        range.selectNodeContents(node);
        words.push(...range.getClientRects());
      }
      const points: { index: number; x: number; y: number }[] = [];
      for (let i = 0; i < probe.objects; i++) {
        const at = dash.screenOf(i);
        if (at.visible) points.push({ index: i, x: at.x, y: at.y });
      }
      for (const candidate of points) {
        const under = document.elementFromPoint(candidate.x, candidate.y);
        if (under === null || !block.contains(under)) continue;
        if (under.closest('#stage, .w-keys, button, a, canvas, input, .w-kinds__strip') !== null)
          continue;
        const nearWords = words.some(
          (box) =>
            candidate.x > box.left - 12 &&
            candidate.x < box.right + 12 &&
            candidate.y > box.top - 12 &&
            candidate.y < box.bottom + 12,
        );
        if (nearWords) continue;
        const crowded = points.some(
          (other) =>
            other.index !== candidate.index &&
            Math.hypot(other.x - candidate.x, other.y - candidate.y) < 9,
        );
        if (!crowded) return { ...candidate, block: under.className };
      }
      return null;
    });
    if (target === null) throw new Error('No object stands alone in the empty part of a block');
    await page.mouse.click(target.x, target.y);
    await picked(page);
    expect((await look(page)).dash.picked?.index).toBe(target.index);
    // A press on the words themselves is not a press on the picture.
    await page.keyboard.press('Escape');
    const words = await page.locator('.w-note--nearest .w-line').boundingBox();
    if (words === null) throw new Error('The nearest note is not on the page');
    await page.mouse.click(words.x + 20, words.y + words.height / 2);
    await page.waitForTimeout(400);
    expect((await look(page)).dash.picked).toBeNull();
  });

  test('draws the nearest object larger and paler than its neighbours', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.gliding === false,
      null,
      { timeout: 30_000 },
    );
    // The overlay's own pixel at the nearest object, read in the frame that drew it.
    const pixel = await page.evaluate(
      () =>
        new Promise<number[] | null>((done) => {
          requestAnimationFrame(() => {
            const dash = (window as unknown as Probed).__constellationProbe.dash;
            const canvas = document.querySelector<HTMLCanvasElement>('#dash canvas.w-path');
            const nearest = dash?.nearest ?? null;
            if (dash == null || canvas === null || nearest === null) {
              done(null);
              return;
            }
            const at = dash.screenOf(nearest.index);
            const ratio = canvas.width / canvas.getBoundingClientRect().width;
            const data = canvas
              .getContext('2d')
              ?.getImageData(Math.round(at.x * ratio), Math.round(at.y * ratio), 1, 1).data;
            done(data === undefined || !at.visible ? null : Array.from(data));
          });
        }),
    );
    if (pixel === null) throw new Error('The nearest object is not on the picture');
    // Pale, not amber: the blue channel of amber is 77.
    expect(pixel[3]).toBeGreaterThan(200);
    expect(pixel[2]).toBeGreaterThan(180);
  });

  test('cannot be reached with Tab until it is the screen at rest', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./?probe');
    await page.waitForFunction(
      () => (window as unknown as Partial<Probed>).__constellationProbe?.dash?.ready === true,
      null,
      { timeout: 80_000 },
    );
    for (let press = 0; press < 8; press++) {
      await page.keyboard.press('Tab');
      const focus = await page.evaluate(() => {
        const active = document.activeElement;
        let opacity = 1;
        for (let at: Element | null = active; at !== null; at = at.parentElement) {
          opacity *= Number(getComputedStyle(at).opacity);
        }
        return {
          inDashboard: active?.closest('#dash') != null,
          opacity,
          scrollY: window.scrollY,
        };
      });
      // Focus never goes to a control of the dashboard, which is not shown here, never to
      // anything that cannot be seen, and the page does not move under the reader.
      expect(focus.inDashboard).toBe(false);
      expect(focus.opacity).toBeGreaterThan(0);
      expect(focus.scrollY).toBe(0);
    }
    // At rest the same controls take focus.
    await page.evaluate(() => {
      // The dashboard at rest is where the way home ends: the page goes on below it.
      window.scrollTo(
        0,
        (window as unknown as Probed).__constellationProbe.story.landmarksPx[8] ?? 0,
      );
    });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.dash?.active === true,
      null,
      { timeout: 60_000 },
    );
    await page.locator('.w-btn--loc').focus();
    expect(await page.evaluate(() => document.activeElement?.closest('#dash') != null)).toBe(true);

    // And a reader who has been there and goes back to the top cannot reach them again from there.
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await page.waitForFunction(() => {
      const probe = (window as unknown as Probed).__constellationProbe;
      return probe.story.caught && window.scrollY === 0 && probe.dash?.active === false;
    });
    expect(await page.evaluate(() => document.activeElement?.closest('#dash') != null)).toBe(false);
    for (let press = 0; press < 8; press++) {
      await page.keyboard.press('Tab');
      const focus = await page.evaluate(() => ({
        inDashboard: document.activeElement?.closest('#dash') != null,
        scrollY: window.scrollY,
      }));
      expect(focus.inDashboard).toBe(false);
      expect(focus.scrollY).toBe(0);
    }
  });

  test('asks for nothing of its own before the first points, and for its data only when reached', async ({
    page,
  }) => {
    const asked: string[] = [];
    /** For each request of the dashboard's own files: whether the first points were already drawn. */
    const afterPoints: Promise<{ url: string; live: boolean; hidden: boolean }>[] = [];
    page.on('request', (request) => {
      const url = request.url();
      asked.push(url);
      if (/assets\/dashboard-|data\/(cities\.csv|places\.json)/.test(url)) {
        afterPoints.push(
          page.evaluate(
            (address) => ({
              url: address,
              live: document.documentElement.classList.contains('is-live'),
              hidden: document.querySelector('#dash')?.hasAttribute('hidden') === true,
            }),
            url,
          ),
        );
      }
    });
    await page.goto('./?probe');
    // Until its numbers are written the dashboard's block is not there to be read.
    await expect(page.locator('#dash')).toBeHidden();
    await page.waitForFunction(
      () => (window as unknown as Partial<Probed>).__constellationProbe?.dash?.ready === true,
      null,
      { timeout: 80_000 },
    );
    const own = await Promise.all(afterPoints);
    expect(own.length).toBeGreaterThan(0);
    for (const request of own) expect(request, request.url).toMatchObject({ live: true });
    // Its script was asked for while its block was still marked hidden.
    expect(own.find((request) => request.url.endsWith('.js'))?.hidden).toBe(true);
    expect(await page.locator('#dash').getAttribute('hidden')).toBeNull();
    expect(await page.locator('.w-n').textContent()).toMatch(/^[\d,]+$/);
    // At the top of the story the city list and the place grid have not been asked for.
    const data = (): string[] =>
      asked.filter((url) => /data\/(cities\.csv|places\.json)/.test(url));
    expect(data()).toEqual([]);
    await page.evaluate(() => {
      // The dashboard at rest is where the way home ends: the page goes on below it.
      window.scrollTo(
        0,
        (window as unknown as Probed).__constellationProbe.story.landmarksPx[8] ?? 0,
      );
    });
    await page.waitForFunction(
      () => {
        const dash = (window as unknown as Probed).__constellationProbe.dash;
        return dash?.placesLoaded === true && dash.citiesLoaded;
      },
      null,
      { timeout: 60_000 },
    );
    expect(data()).toHaveLength(2);
  });

  // The settled design's values: where each block of the dashboard stands, by the window's size.
  const clamp = (low: number, value: number, high: number): number =>
    Math.max(low, Math.min(high, value));
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1920, 1080],
  ] as const) {
    test(`holds the settled layout at ${String(width)} by ${String(height)}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page);
      const seen = await settled(page);
      const edge = clamp(28, 0.044 * width, 84);
      const top = clamp(30, 0.062 * height, 76);
      const foot = clamp(22, 0.036 * height, 40);
      const credit = clamp(200, 0.155 * width, 300);
      const dome = clamp(150, 0.225 * height, 250);
      const near = (value: number | undefined, wanted: number): void => {
        expect(Math.abs((value ?? NaN) - wanted)).toBeLessThanOrEqual(1.5);
      };
      const { boxes } = seen;
      // The sentence, top left, in the column the first screen's sentence stands in.
      near(boxes.left[0], edge);
      near(boxes.left[1], top);
      near((boxes.left[2] ?? 0) - (boxes.left[0] ?? 0), Math.min(0.4 * width, 860));
      near(boxes.sentence[1], top);
      // The two notes, in a narrower column under the row of names.
      near((boxes.notes[2] ?? 0) - (boxes.notes[0] ?? 0), clamp(340, 0.3 * width, 560));
      expect(boxes.go[1]).toBeGreaterThan(boxes.loc[3] ?? Infinity - 1);
      expect(boxes.notes[1]).toBeGreaterThan(boxes.go[3] ?? Infinity);
      // The bottom row: the dome, the ticker and the strip, stopping short of the credit's corner.
      near(boxes.foot[0], edge);
      near(boxes.foot[3], height - foot);
      near(boxes.foot[2], width - edge - credit);
      near((boxes.dome[2] ?? 0) - (boxes.dome[0] ?? 0), dome);
      near((boxes.dome[3] ?? 0) - (boxes.dome[1] ?? 0), dome);
      expect(boxes.ticker[0]).toBeGreaterThan(boxes.dome[2] ?? Infinity);
      expect(boxes.kinds[0]).toBeGreaterThan(boxes.ticker[2] ?? Infinity);
      expect(boxes.kinds[2]).toBeLessThanOrEqual((boxes.foot[2] ?? 0) + 1);
      near(boxes.more[2], width - edge);
      // Nothing of the left column reaches the bottom row, and nothing leaves the window.
      expect(boxes.notes[3]).toBeLessThan(boxes.foot[1] ?? 0);
      for (const box of Object.values(boxes)) {
        expect(box[0]).toBeGreaterThanOrEqual(0);
        expect(box[1]).toBeGreaterThanOrEqual(0);
        expect(box[2]).toBeLessThanOrEqual(width);
        expect(box[3]).toBeLessThanOrEqual(height);
      }
      // The sentence is set like the first screen's, and the three usual kinds keep one row.
      const sizes = await page.evaluate(() => ({
        sentence: getComputedStyle(document.querySelector('.w-sentence') as Element).fontSize,
        first: getComputedStyle(document.querySelector('#s1') as Element).fontSize,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(sizes.sentence).toBe(sizes.first);
      expect(sizes.scrollWidth).toBeLessThanOrEqual(width);
      expect(seen.problems).toEqual([]);
    });
  }
});
