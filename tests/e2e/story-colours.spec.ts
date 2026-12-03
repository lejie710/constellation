/**
 * The colours of the second and third stops, read from the picture itself.
 *
 * The other tests read what the page hands to the picture. This one reads
 * what the picture draws: it works out, in Node, where single objects must
 * be on the screen (the orbit logic at the instant of the screenshot, through
 * the camera the page reports), and reads the colour of the pixels there. An
 * object is used only where it stands against black space, clear of the
 * Earth, with no other bright object near it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { OrbitSession } from '../../src/orbit/session.ts';
import { sceneFromEcefKm, type CameraPose } from '../../src/scene/camera-pose.ts';
import { projectorFor, projectPoint } from '../../src/scene/projection.ts';

const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');
const read = (name: string): string => readFileSync(resolve(SNAPSHOT, name), 'utf8');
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
const JUNK_KINDS = new Set(['debris', 'rocket_body', 'payload_not_working']);
const HISTORY_YEARS = read('history.csv')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => Number(line.split(',')[0]));
const FIRST_YEAR = HISTORY_YEARS[0] ?? 0;
const YEARS = HISTORY_YEARS.length;

/** A sight line counts as clear of the Earth and its air from this distance to the centre, in Earth radii. */
const CLEAR_OF_EARTH = 1.012;
/** No other bright object may be drawn within this many pixels of a sample. */
const ALONE_WITHIN_PX = 7;
/** A bright sample may have this many faint objects that near it. */
const FAINT_NEAR_AT_MOST = 2;
/**
 * Starlink flies in one crowded shell, where a satellite alone is rare: a
 * sample of it may have one other of its own near it.
 */
const PAIR_ALLOWED: ReadonlySet<string> = new Set(['pink']);
/** Colours that are also sampled in front of the Earth: nearly all of Starlink is seen there. */
const OVER_EARTH: ReadonlySet<string> = new Set(['pink']);
/** A sample is not taken this close to the edge of the picture, in pixels. */
const EDGE_PX = 6;
/** The brightest pixel is looked for this many pixels each way from where the object must be. */
const REACH_PX = 2;
/** At least this many samples of each colour, and this share of them must show it. */
const SAMPLES_AT_LEAST = 12;
const SHARE_AT_LEAST = 0.9;
/**
 * The least red a single Starlink point shows in its brightest pixel. A point
 * is 2.9 pixels across and soft (`WHOSE_POINTS`, `POINT_GLOW`, the point
 * fragment program), so its brightest pixel depends on where its centre falls
 * among the pixels: full strength on a pixel's centre, and 0.60 of it at the
 * corner of four pixels, the worst place. 0.60 of 255 is 153. Measured over
 * 40 pictures, about one Starlink point in fourteen showed between 157 and
 * 200, every one of them rose.
 */
const PINK_RED_AT_LEAST = 150;
/** Red from here up is a point at full strength: one whose centre is near a pixel's centre. */
const PINK_RED_FULL = 200;
/**
 * This share of the Starlink samples must be at full strength. Where a centre
 * falls among the pixels is chance, and about nine in ten reach it; none
 * would if Starlink were drawn weaker than the design says.
 */
const FULL_SHARE_AT_LEAST = 0.7;

type Rgb = readonly [number, number, number];
/** A colour whose samples must also, most of them, be at full strength. */
const IS_FULL: Record<string, (c: Rgb) => boolean> = {
  pink: ([r]) => r > PINK_RED_FULL,
};
/** What each colour of the design looks like in a pixel. */
const IS: Record<string, (c: Rgb) => boolean> = {
  green: ([r, g, b]) => g > 90 && g > r * 1.25 && g > b * 1.25,
  // Two Starlinks that overlap: red full, never less than blue, and not yet white. Or one
  // alone, wherever its centre falls among the pixels: rose, at no less than its least strength.
  pink: ([r, g, b]) =>
    (r > PINK_RED_FULL && r >= b && g < 245 && r > g * 1.1) ||
    (r >= PINK_RED_AT_LEAST && r > g * 1.5 && r > b * 1.15),
  blue: ([r, g, b]) => b > 100 && b > r * 1.3 && b > g,
  pale: ([r, g, b]) => Math.min(r, g, b) > 100 && Math.max(r, g, b) - Math.min(r, g, b) < 60,
  faint: ([r, g, b]) => Math.max(r, g, b) < 80,
};

interface PoseView {
  ready: boolean;
  caught: boolean;
  scrollPx: number;
  landmarksPx: number[];
  pose: CameraPose;
  look: { whose: number; history: number; junk: number; dialYear: number };
}
type Probed = Window & { __constellationProbe: { settled: boolean; story: PoseView } };

let session: OrbitSession | null = null;
let objectIds: Uint32Array = new Uint32Array(0);

/**
 * Opens the page with reduced motion (so the camera stands still), scrolls
 * to a share of the way between two landmarks and returns the picture's
 * pixels at chosen objects: `expects` names the colour each object must
 * have, or null for an object that is left out.
 */
async function coloursAt(
  browser: Browser,
  landmark: number,
  share: number,
  expects: (what: { kind: string; operator: string; year: number }) => string | null,
): Promise<{ name: string; samples: number; right: number; full: number; wrong: string[] }[]> {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page: Page = await context.newPage();
  await page.goto('./?probe');
  await page.waitForFunction(
    () => {
      const probe = (window as unknown as Partial<Probed>).__constellationProbe;
      return probe?.story.ready === true && probe.settled;
    },
    null,
    { timeout: 80_000 },
  );
  await page.evaluate(
    ([from, part]) => {
      const marks = (window as unknown as Probed).__constellationProbe.story.landmarksPx;
      const start = marks[from] ?? 0;
      window.scrollTo(0, Math.round(start + part * ((marks[from + 1] ?? start) - start)));
    },
    [landmark, share] as const,
  );
  await page.waitForFunction(() => {
    const { story } = (window as unknown as Probed).__constellationProbe;
    return story.caught && Math.abs(story.scrollPx - window.scrollY) < 1;
  });
  // Only the picture: the words, the labels and the shade over the canvas are put away.
  await page.addStyleTag({
    content: '.story, .chrome, .pin, .credit, .stage__shade { visibility: hidden !important; }',
  });
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => Date.now());
  const png = await page.screenshot({ type: 'png' });
  const after = await page.evaluate(() => Date.now());
  const pose = await page.evaluate(
    () => (window as unknown as Probed).__constellationProbe.story.pose,
  );
  const size = page.viewportSize() ?? { width: 0, height: 0 };

  // ---- where every object must be, from the orbit logic outside the page
  if (session === null) {
    session = new OrbitSession();
    const loaded = session.handle({ type: 'load', elementsCsv: read('elements.csv') })?.response;
    if (loaded?.type !== 'loaded') throw new Error('The orbit logic did not load the element sets');
    objectIds = loaded.noradIds;
  }
  const reply = session.handle({ type: 'frame', timeMs: (before + after) / 2 })?.response;
  if (reply?.type !== 'frame') throw new Error('The orbit logic gave no frame');
  const projector = projectorFor(pose, size.width, size.height);
  const [camX, camY, camZ] = pose.position;
  const at = { x: 0, y: 0, visible: false };
  const drawn: { x: number; y: number; colour: string; clear: boolean }[] = [];
  for (let i = 0; i < objectIds.length; i++) {
    if (reply.placed[i] !== 1) continue;
    const what = WHAT.get(objectIds[i] ?? -1);
    if (what === undefined) throw new Error('An object has no row in drawn.csv');
    const colour = expects(what);
    if (colour === null) continue;
    const [x, y, z] = sceneFromEcefKm(
      reply.positionsEcefKm[i * 3] ?? Number.NaN,
      reply.positionsEcefKm[i * 3 + 1] ?? Number.NaN,
      reply.positionsEcefKm[i * 3 + 2] ?? Number.NaN,
    );
    projectPoint(projector, x, y, z, at);
    if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) continue;
    // How near the line of sight through the object passes to the Earth's centre.
    const dx = x - camX;
    const dy = y - camY;
    const dz = z - camZ;
    const length = Math.hypot(dx, dy, dz);
    const cx = camY * dz - camZ * dy;
    const cy = camZ * dx - camX * dz;
    const cz = camX * dy - camY * dx;
    // Starlink is read in front of the Earth as well: its colour is full strength, and the dim Earth behind it does not change what it is.
    const clear =
      Math.hypot(cx, cy, cz) / length > CLEAR_OF_EARTH || (OVER_EARTH.has(colour) && at.visible);
    drawn.push({ x: at.x, y: at.y, colour, clear });
  }
  // ---- the samples: clear of the Earth, inside the picture, alone among other colours
  const cell = ALONE_WITHIN_PX;
  const grid = new Map<number, number[]>();
  const key = (x: number, y: number): number =>
    Math.floor(x / cell) * 100_000 + Math.floor(y / cell);
  drawn.forEach((object, index) => {
    const k = key(object.x, object.y);
    const list = grid.get(k);
    if (list === undefined) grid.set(k, [index]);
    else list.push(index);
  });
  const samples: { x: number; y: number; colour: string }[] = [];
  for (const object of drawn) {
    if (!object.clear) continue;
    if (
      object.x < EDGE_PX ||
      object.y < EDGE_PX ||
      object.x > size.width - EDGE_PX ||
      object.y > size.height - EDGE_PX
    )
      continue;
    // Points add up where they overlap, so a bright sample has no other bright point near it
    // and few faint ones, and a faint sample has no bright point near it.
    let alone = true;
    let faintNear = 0;
    let sameNear = 0;
    for (let gx = -1; gx <= 1 && alone; gx++) {
      for (let gy = -1; gy <= 1 && alone; gy++) {
        for (const other of grid.get(key(object.x + gx * cell, object.y + gy * cell)) ?? []) {
          const near = drawn[other];
          if (near === undefined || near === object) continue;
          if (Math.hypot(near.x - object.x, near.y - object.y) >= ALONE_WITHIN_PX) continue;
          if (near.colour === object.colour && PAIR_ALLOWED.has(object.colour)) {
            if (++sameNear > 1) alone = false;
          } else if (near.colour !== 'faint') alone = false;
          else if (object.colour !== 'faint' && ++faintNear > FAINT_NEAR_AT_MOST) alone = false;
          if (!alone) break;
        }
      }
    }
    if (alone) samples.push({ x: object.x, y: object.y, colour: object.colour });
  }
  // ---- the pixels, read in the browser from the screenshot
  const pixels = await page.evaluate(
    async ([data, places, reach]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext('2d');
      if (pen === null) throw new Error('No canvas to read the screenshot with');
      pen.drawImage(image, 0, 0);
      const all = pen.getImageData(0, 0, image.width, image.height);
      return places.map(([x, y]) => {
        let best: [number, number, number] = [0, 0, 0];
        for (let px = Math.round(x) - reach; px <= Math.round(x) + reach; px++) {
          for (let py = Math.round(y) - reach; py <= Math.round(y) + reach; py++) {
            if (px < 0 || py < 0 || px >= all.width || py >= all.height) continue;
            const o = (py * all.width + px) * 4;
            const c: [number, number, number] = [
              all.data[o] ?? 0,
              all.data[o + 1] ?? 0,
              all.data[o + 2] ?? 0,
            ];
            if (c[0] + c[1] + c[2] > best[0] + best[1] + best[2]) best = c;
          }
        }
        return best;
      });
    },
    [png.toString('base64'), samples.map((s) => [s.x, s.y] as const), REACH_PX] as const,
  );
  await context.close();

  const names = [...new Set(samples.map((s) => s.colour))].sort();
  return names.map((name) => {
    const wrong: string[] = [];
    let count = 0;
    let right = 0;
    let full = 0;
    samples.forEach((sample, index) => {
      if (sample.colour !== name) return;
      count++;
      const pixel = pixels[index] ?? [0, 0, 0];
      if (IS_FULL[name]?.(pixel) !== false) full++;
      if (IS[name]?.(pixel) === true) right++;
      else if (wrong.length < 5)
        wrong.push(
          `${String(Math.round(sample.x))},${String(Math.round(sample.y))}: ${pixel.join(' ')}`,
        );
    });
    return { name, samples: count, right, full, wrong };
  });
}

/** Every colour asked for has enough samples, and nearly all of them show it. */
const expectColours = (
  found: Awaited<ReturnType<typeof coloursAt>>,
  names: readonly string[],
): void => {
  expect(found.map((f) => f.name)).toEqual([...names].sort());
  for (const colour of found) {
    expect(colour.samples, `samples of ${colour.name}`).toBeGreaterThanOrEqual(SAMPLES_AT_LEAST);
    expect(
      colour.right / colour.samples,
      `${colour.name}: ${String(colour.right)} of ${String(colour.samples)}; not: ${colour.wrong.join(' | ')}`,
    ).toBeGreaterThanOrEqual(SHARE_AT_LEAST);
    expect(
      colour.full / colour.samples,
      `${colour.name} at full strength: ${String(colour.full)} of ${String(colour.samples)}`,
    ).toBeGreaterThanOrEqual(FULL_SHARE_AT_LEAST);
  }
};

test('at stop 2 the picture draws Starlink pink, other working satellites blue and the rest faint', async ({
  browser,
}) => {
  const found = await coloursAt(browser, 1, 0.5, (what) =>
    what.kind !== 'payload_working' ? 'faint' : what.operator === 'Starlink' ? 'pink' : 'blue',
  );
  expectColours(found, ['pink', 'blue', 'faint']);
});

test('on the dial the picture lights an object launched by the year and leaves a later one dark', async ({
  browser,
}) => {
  // The middle of 1990: a year either side is left out.
  const year = 1990;
  const found = await coloursAt(browser, 3, (year - FIRST_YEAR + 0.5) / YEARS, (what) =>
    what.year < year ? 'pale' : what.year > year ? 'faint' : null,
  );
  expectColours(found, ['pale', 'faint']);
});

test('at the junk the picture draws exactly the three kinds green and the rest faint', async ({
  browser,
}) => {
  const found = await coloursAt(browser, 6, 0.5, (what) =>
    JUNK_KINDS.has(what.kind) ? 'green' : 'faint',
  );
  expectColours(found, ['green', 'faint']);
});
