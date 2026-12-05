/**
 * The mark at the place observed from, read from the picture itself, on the
 * built site, in Chrome: a ring with a dot, drawn whole or not at all.
 *
 * The mark is one flat disc that faces the camera, and the ground under it
 * is round. Seen at a slant, in a view where one pixel covers many
 * kilometres, the ground on one side of the disc is nearer the camera than
 * the disc is. The ground must not cut the ring there. And when the place is
 * on the far side of the Earth, the mark must not be drawn through it.
 *
 * The test works out where the mark must be on the screen from the camera
 * the page reports, and reads the pixels there: the dot at the centre, and
 * sixteen directions round the ring.
 */
import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_OBSERVER } from '../../src/core/observer-geometry.ts';
import { sceneFromGeodetic, type CameraPose } from '../../src/scene/camera-pose.ts';
import { OBSERVER_MARKER } from '../../src/scene/constants.ts';
import { hiddenByEarth, projectorFor, projectPoint } from '../../src/scene/projection.ts';

interface Probed {
  __constellationProbe: {
    settled: boolean;
    problems: string[];
    story: { ready: boolean; caught: boolean; landmarksPx: number[]; pose: CameraPose };
    ask: { show: number } | null;
    askTouch: { active: boolean; dragging: boolean } | null;
  };
}

/** Directions round the ring that are read. */
const DIRECTIONS = 16;
/**
 * The ring's radius as a share of half the mark's size: where the mark's
 * fragment program draws the ring at full strength.
 */
const RING_AT = 0.48;
/**
 * A pixel this bright in every channel is the mark, whose colour is
 * `OBSERVER_MARKER.colour`, a pale cream. The dark Earth, the sea and the
 * land round the place are far below it. A white point that happens to cross
 * the mark is as bright, and can only make a direction read as drawn.
 */
const MARK_AT_LEAST = { r: 190, g: 180, b: 150 } as const;
/** The brightest pixel is looked for this many device pixels each way from where a sample must be. */
const REACH_PX = 1;

const PHONE_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

/** The place of the mark in the scene: the observer's place, lifted as the scene lifts it. */
const MARK_AT = sceneFromGeodetic(
  DEFAULT_OBSERVER.latitudeDeg,
  DEFAULT_OBSERVER.longitudeDeg,
  DEFAULT_OBSERVER.heightKm,
).map((value) => value * OBSERVER_MARKER.lift) as [number, number, number];

const pose = (page: Page): Promise<CameraPose> =>
  page.evaluate(() => (window as unknown as Probed).__constellationProbe.story.pose);

/**
 * Photographs the picture alone and reads it where the mark must be. Returns
 * whether the dot at the centre is drawn, which directions of the ring are
 * not, in degrees, and whether the Earth stands between the camera and the place.
 */
async function markSeen(page: Page): Promise<{ dot: boolean; open: number[]; hidden: boolean }> {
  const before = await pose(page);
  const png = await page.screenshot({ type: 'png' });
  const camera = await pose(page);
  // The camera stood still while the picture was taken, so the picture is of this camera.
  expect(camera.position).toEqual(before.position);
  const size = page.viewportSize() ?? { width: 0, height: 0 };
  const at = projectPoint(projectorFor(camera, size.width, size.height), ...MARK_AT, {
    x: 0,
    y: 0,
    visible: false,
  });
  expect(Number.isFinite(at.x) && Number.isFinite(at.y)).toBe(true);
  const radiusPx = (OBSERVER_MARKER.sizePx / 2) * RING_AT;
  const places = [{ x: at.x, y: at.y }];
  for (let k = 0; k < DIRECTIONS; k++) {
    const angle = (k / DIRECTIONS) * 2 * Math.PI;
    places.push({ x: at.x + radiusPx * Math.cos(angle), y: at.y + radiusPx * Math.sin(angle) });
  }
  const drawn = await page.evaluate(
    async ({ data, wanted, cssWidth, reach, least }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const pen = canvas.getContext('2d');
      if (pen === null) throw new Error('No canvas to read the screenshot with');
      pen.drawImage(image, 0, 0);
      const ratio = image.width / cssWidth;
      return wanted.map(({ x, y }) => {
        // A pixel's centre is half a pixel from its corner.
        const px = Math.floor(x * ratio);
        const py = Math.floor(y * ratio);
        const pixels = pen.getImageData(px - reach, py - reach, reach * 2 + 1, reach * 2 + 1).data;
        for (let k = 0; k < pixels.length; k += 4) {
          if (
            (pixels[k] ?? 0) >= least.r &&
            (pixels[k + 1] ?? 0) >= least.g &&
            (pixels[k + 2] ?? 0) >= least.b
          ) {
            return true;
          }
        }
        return false;
      });
    },
    {
      data: png.toString('base64'),
      wanted: places,
      cssWidth: size.width,
      reach: REACH_PX,
      least: MARK_AT_LEAST,
    },
  );
  const open: number[] = [];
  for (let k = 0; k < DIRECTIONS; k++) {
    if (drawn[k + 1] !== true) open.push((k / DIRECTIONS) * 360);
  }
  return {
    dot: drawn[0] === true,
    open,
    hidden: hiddenByEarth(camera.position, ...MARK_AT),
  };
}

/**
 * Only the picture: the labels and the shade over the canvas are put away, and the
 * words too unless the test goes on to touch the picture.
 */
const pictureAlone = (page: Page, wordsToo: boolean): Promise<unknown> =>
  page.addStyleTag({
    content: `${wordsToo ? '.story, .chrome, ' : ''}.pin, .credit, .stage__shade { visibility: hidden !important; }`,
  });

/** Opens the page with reduced motion, so the camera stands still, and waits for the story. */
async function opened(page: Page): Promise<void> {
  await page.goto('./?probe');
  await page.waitForFunction(
    () => {
      const probe = (window as unknown as Partial<Probed>).__constellationProbe;
      return probe?.story.ready === true && probe.settled;
    },
    null,
    { timeout: 80_000 },
  );
}

test.describe('the mark at the place observed from', () => {
  test('is a whole ring with its dot at the junk, where the place is seen at a slant', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await opened(page);
    await page.evaluate(() => {
      const marks = (window as unknown as Probed).__constellationProbe.story.landmarksPx;
      const start = marks[6] ?? 0;
      window.scrollTo(0, Math.round(start + 0.5 * ((marks[7] ?? start) - start)));
    });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.story.caught,
    );
    await pictureAlone(page, true);
    await page.waitForTimeout(600);
    const seen = await markSeen(page);
    expect(seen.hidden).toBe(false);
    expect(seen.dot, 'the dot is where the test reads it').toBe(true);
    expect(seen.open, 'directions of the ring that are not drawn, in degrees').toEqual([]);
    await context.close();
  });

  test('is a whole ring beside the questions, and is not drawn once its place is behind the Earth', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await opened(page);
    await page.waitForFunction(
      () => {
        const probe = (window as unknown as Probed).__constellationProbe;
        return probe.ask !== null && probe.askTouch !== null;
      },
      null,
      { timeout: 80_000 },
    );
    await page.evaluate(() => {
      const section = document.getElementById('ask');
      const mark = document.getElementById('m-ask1');
      if (section === null || mark === null)
        throw new Error('The page has no section of questions');
      window.scrollTo(0, section.offsetTop + mark.offsetTop);
    });
    await page.waitForFunction(
      () => {
        const probe = (window as unknown as Probed).__constellationProbe;
        return probe.ask?.show === 1 && probe.askTouch?.active === true;
      },
      null,
      { timeout: 60_000 },
    );
    await pictureAlone(page, false);
    await page.waitForTimeout(600);
    const whole = await markSeen(page);
    expect(whole.hidden).toBe(false);
    expect(whole.dot, 'the dot is where the test reads it').toBe(true);
    expect(whole.open, 'directions of the ring that are not drawn, in degrees').toEqual([]);

    // Turn the Earth, a drag at a time, until the place has gone round to the far side.
    const size = page.viewportSize() ?? { width: 0, height: 0 };
    const fromX = Math.round(size.width * 0.72);
    const y = Math.round(size.height * 0.5);
    let behind = false;
    for (let drag = 0; drag < 12 && !behind; drag++) {
      await page.mouse.move(fromX, y);
      await page.mouse.down();
      await page.mouse.move(fromX - 120, y, { steps: 6 });
      await page.mouse.move(fromX - 240, y, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(300);
      const camera = await pose(page);
      const fromCentre = Math.hypot(...camera.position);
      // Well behind: the place is further from the camera than the Earth's centre is.
      behind =
        hiddenByEarth(camera.position, ...MARK_AT) &&
        Math.hypot(
          MARK_AT[0] - camera.position[0],
          MARK_AT[1] - camera.position[1],
          MARK_AT[2] - camera.position[2],
        ) > fromCentre;
    }
    expect(behind, 'the place was turned to the far side').toBe(true);
    await page.waitForTimeout(600);
    const gone = await markSeen(page);
    expect(gone.hidden).toBe(true);
    expect(gone.dot, 'the dot is drawn through the Earth').toBe(false);
    expect(gone.open.length, 'directions of the ring not drawn, of sixteen').toBeGreaterThanOrEqual(
      DIRECTIONS - 2,
    );
    expect(
      await page.evaluate(() => (window as unknown as Probed).__constellationProbe.problems),
    ).toEqual([]);
    await context.close();
  });

  test('is a whole ring with its dot on the first screen of a phone', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 430, height: 932 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      userAgent: PHONE_AGENT,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await opened(page);
    await pictureAlone(page, true);
    await page.waitForTimeout(600);
    const seen = await markSeen(page);
    expect(seen.hidden).toBe(false);
    expect(seen.dot, 'the dot is where the test reads it').toBe(true);
    expect(seen.open, 'directions of the ring that are not drawn, in degrees').toEqual([]);
    await context.close();
  });
});
