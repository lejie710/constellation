/**
 * The place's label at the dashboard, on the built site, in Chrome: it steps
 * aside when the nearest object's ring lands on it, and goes back to the
 * right of its mark once that place is well clear.
 *
 * Which object is nearest, and where it is drawn, is the sky's business. The
 * test therefore looks for a sky in which the ring is well clear of the label
 * and not to the left of the mark, then makes the label large enough to lie
 * under the ring, and small again. The rule itself is held by the unit tests
 * of `src/scene/label-side.ts`; this holds that the page obeys it.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  LABEL_SIDES,
  LABEL_STEPS_ASIDE,
  labelOffset,
  ringOnLabel,
  type LabelBox,
  type LabelPoint,
  type LabelSide,
} from '../../src/scene/label-side.ts';

interface Probed {
  __constellationProbe: {
    dash: {
      ready: boolean;
      active: boolean;
      where: 'home' | 'visitor';
      gliding: boolean;
      placeLabel: {
        side: LabelSide;
        mark: LabelPoint;
        box: LabelBox;
        ring: LabelPoint | null;
      } | null;
    } | null;
    problems: string[];
  };
}

/** Places to observe from, tried in turn until the ring stands where the test needs it. */
const PLACES = [
  { latitude: 5.4, longitude: 100.3 },
  { latitude: 51.5, longitude: -0.1 },
  { latitude: -23.5, longitude: -46.6 },
  { latitude: 35.7, longitude: 139.7 },
  { latitude: 40.7, longitude: -74 },
  { latitude: -33.9, longitude: 151.2 },
  { latitude: 19.4, longitude: -99.1 },
  { latitude: 28.6, longitude: 77.2 },
  { latitude: -1.3, longitude: 36.8 },
  { latitude: 47.6, longitude: -122.3 },
  { latitude: 30, longitude: 31.2 },
  { latitude: -34.6, longitude: -58.4 },
  { latitude: 55.8, longitude: 37.6 },
  { latitude: 1.3, longitude: 103.8 },
  { latitude: 13.8, longitude: 100.5 },
  { latitude: -6.2, longitude: 106.8 },
  { latitude: 25, longitude: 55.3 },
  { latitude: 37.6, longitude: 127 },
  { latitude: 45.5, longitude: -73.6 },
  { latitude: -26.2, longitude: 28 },
] as const;

const WELL_CLEAR_PX = LABEL_STEPS_ASIDE.marginPx * LABEL_STEPS_ASIDE.returnFactor;

/** The label as the page last placed it, with where its element really is. */
const label = (page: Page) =>
  page.evaluate(() => {
    const dash = (window as unknown as Probed).__constellationProbe.dash;
    const placed = dash?.placeLabel ?? null;
    const transform = document.getElementById('pin-place')?.style.transform ?? '';
    const numbers = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(transform);
    return placed === null || numbers === null
      ? null
      : { ...placed, at: { x: Number(numbers[1]), y: Number(numbers[2]) } };
  });

/** Waits until the view rests on the place observed from and the label has been placed there. */
const rested = (page: Page, where: 'home' | 'visitor'): Promise<unknown> =>
  page.waitForFunction(
    (wanted) => {
      const dash = (window as unknown as Partial<Probed>).__constellationProbe?.dash;
      return (
        dash?.ready === true &&
        dash.active &&
        dash.where === wanted &&
        !dash.gliding &&
        dash.placeLabel !== null &&
        !document.getElementById('dash')?.classList.contains('is-settling')
      );
    },
    where,
    { timeout: 80_000 },
  );

test('the place label steps aside when the nearest object’s ring lands on it, and returns once it is clear', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({
    // A large window: the nearest object, a few hundred kilometres up, is then drawn far enough
    // from the mark for the label's own place to be well clear of its ring in most skies.
    viewport: { width: 2560, height: 1440 },
    permissions: ['geolocation'],
    geolocation: PLACES[0],
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('./?probe&view=dashboard');
  await rested(page, 'home');

  // Find a sky in which the ring is well clear of the label and not to the left of the mark.
  let found: NonNullable<Awaited<ReturnType<typeof label>>> | null = null;
  for (let turn = 0; turn < PLACES.length && found === null; turn++) {
    if (turn > 0) {
      const place = PLACES[turn];
      if (place === undefined) break;
      if (
        (await page.evaluate(
          () => (window as unknown as Probed).__constellationProbe.dash?.where,
        )) === 'visitor'
      ) {
        await page.locator('.w-btn--loc').click();
        await rested(page, 'home');
      }
      await context.setGeolocation(place);
      await page.locator('.w-btn--loc').click();
      await rested(page, 'visitor');
    }
    const seen = await label(page);
    if (seen === null || seen.ring === null) continue;
    // Everywhere the label stands as the rule says, and where the page says it stands.
    const offset = labelOffset(seen.side, seen.box);
    expect(Math.abs(seen.at.x - (seen.mark.x + offset.x))).toBeLessThanOrEqual(1);
    expect(Math.abs(seen.at.y - (seen.mark.y + offset.y))).toBeLessThanOrEqual(1);
    // The ring is not on it, unless no side is free of the ring.
    if (ringOnLabel(seen.side, seen.mark, seen.ring, seen.box)) {
      for (const side of LABEL_SIDES) {
        expect(ringOnLabel(side, seen.mark, seen.ring, seen.box), side).toBe(true);
      }
    }
    const right = seen.ring.x - seen.mark.x;
    if (
      seen.side === 'right' &&
      right > -4 &&
      right < 400 &&
      !ringOnLabel('right', seen.mark, seen.ring, seen.box, WELL_CLEAR_PX + 8)
    ) {
      found = seen;
    }
  }
  if (found === null || found.ring === null) {
    throw new Error('In none of the skies tried did the ring stand clear of the label');
  }

  // A label this large, on the right of its mark, lies under the ring; below the mark it does not.
  const dx = found.ring.x - found.mark.x;
  const dy = found.ring.y - found.mark.y;
  const widthPx = Math.round(Math.max(found.box.widthPx + 60, dx * 2));
  const heightPx = Math.round(Math.max(60, (Math.abs(dy) + 30) / 0.35));
  const large: LabelBox = { widthPx, heightPx, rightOffsetPx: found.box.rightOffsetPx };
  expect(ringOnLabel('right', found.mark, found.ring, large)).toBe(true);
  expect(ringOnLabel('below', found.mark, found.ring, large)).toBe(false);
  const style = await page.addStyleTag({
    content: `#pin-place { box-sizing: border-box; width: ${String(widthPx)}px; height: ${String(heightPx)}px; }`,
  });
  await page.waitForFunction(
    () => (window as unknown as Probed).__constellationProbe.dash?.placeLabel?.side === 'below',
    null,
    { timeout: 20_000 },
  );
  const aside = await label(page);
  if (aside === null || aside.ring === null) throw new Error('The label was not placed');
  expect(aside.box.widthPx).toBe(widthPx);
  // It stands below its mark, centred under it, and the ring is not on it there.
  const below = labelOffset('below', aside.box);
  expect(below).toEqual({ x: -widthPx / 2, y: heightPx + LABEL_STEPS_ASIDE.gapPx });
  expect(Math.abs(aside.at.x - (aside.mark.x + below.x))).toBeLessThanOrEqual(1);
  expect(Math.abs(aside.at.y - (aside.mark.y + below.y))).toBeLessThanOrEqual(1);
  expect(ringOnLabel('below', aside.mark, aside.ring, aside.box)).toBe(false);

  // Small again, its own place is clear by more than two and a half margins: it goes back.
  await style.evaluate((node) => {
    (node as Element).remove();
  });
  await page.waitForFunction(
    () => (window as unknown as Probed).__constellationProbe.dash?.placeLabel?.side === 'right',
    null,
    { timeout: 20_000 },
  );
  const back = await label(page);
  if (back === null) throw new Error('The label was not placed');
  expect(back.box.widthPx).toBeLessThan(widthPx);
  expect(Math.abs(back.at.x - (back.mark.x + back.box.rightOffsetPx))).toBeLessThanOrEqual(1);
  expect(Math.abs(back.at.y - back.mark.y)).toBeLessThanOrEqual(1);
  expect(
    await page.evaluate(() => (window as unknown as Probed).__constellationProbe.problems),
  ).toEqual([]);
  await context.close();
});
