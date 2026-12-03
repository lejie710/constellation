/**
 * The questions' globe as a visitor can touch it, on the built site, in Chrome.
 *
 * The dashboard's tests hold picking and dragging at the dashboard. These hold
 * the same unit at its second screen: a real click picks, beside the
 * questions and beside a lit answer; a drag turns the Earth and picks
 * nothing; Escape lets the object go before it closes the answer; and
 * leaving the section clears what was picked and brings the view home.
 */
import { expect, test, type Page } from '@playwright/test';
import { ASK_CONTROLS, type QuestionId } from '../../src/core/answer-words.ts';
import { pathLine, pickedParts, type PickedFacts } from '../../src/core/dashboard-words.ts';

interface Picked {
  index: number;
  noradId: number;
  facts: PickedFacts | null;
  periodMinutes: number;
  pathPoints: number;
  ring: { x: number; y: number } | null;
}
interface Probed {
  __constellationProbe: {
    objects: number;
    problems: string[];
    ask: { open: QuestionId | null; shown: { id: QuestionId } | null; show: number } | null;
    askTouch: {
      active: boolean;
      picked: Picked | null;
      turn: { latitudeDeg: number; longitudeDeg: number };
      away: boolean;
      dragging: boolean;
      homing: boolean;
      screenOf(index: number): { x: number; y: number; visible: boolean };
    } | null;
  };
}

const QUESTION: QuestionId = 'oldest_in_orbit';

/** The files of what lets a picture be touched: none may be asked for before the first points. */
const TOUCH_FILES = /\/assets\/(?:picture-touch|questions-touch)[^/]*\.js$/;

/** Opens the page, scrolls to where the section rests, and waits until its globe can be touched. */
async function openAsk(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  // No float and no coasting: an object is where the test last saw it.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?probe');
  await page.waitForFunction(
    () => {
      const probe = (window as unknown as Partial<Probed>).__constellationProbe;
      return probe?.ask != null && probe.askTouch != null;
    },
    null,
    { timeout: 80_000 },
  );
  await toSection(page);
}

async function toSection(page: Page): Promise<void> {
  await page.evaluate(() => {
    const section = document.getElementById('ask');
    const mark = document.getElementById('m-ask1');
    if (section === null || mark === null) throw new Error('The page has no section of questions');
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
}

const state = (page: Page) =>
  page.evaluate(() => {
    const probe = (window as unknown as Probed).__constellationProbe;
    const touch = probe.askTouch;
    if (touch === null || probe.ask === null) throw new Error('The questions are not on the page');
    const text = (id: string): string =>
      (document.getElementById(id)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const seen = (id: string): boolean => {
      const found = document.getElementById(id);
      return found !== null && found.getClientRects().length > 0;
    };
    return {
      picked: touch.picked,
      turn: touch.turn,
      away: touch.away,
      homing: touch.homing,
      open: probe.ask.open,
      pickShown: seen('ask-pick'),
      pickLine: text('ask-pick-line'),
      pickPath: text('ask-pick-path'),
      pickClear: text('ask-pick-clear'),
      answerClear: text('ask-clear'),
      answerShown: seen('ask-sentence'),
      storyShown: seen('ask-story'),
      moreShown: seen('ask-more'),
      noteShown: seen('ask-note'),
      backShown: seen('ask-back'),
      backWords: text('ask-back'),
      ringOn: document.querySelector('#ask-block .w-ring.is-on') !== null,
      hasPick: document.getElementById('ask-block')?.classList.contains('has-pick') === true,
      focus: document.activeElement?.id ?? '',
      problems: probe.problems,
    };
  });

/**
 * The whole Earth is crowded: an object counts as alone when no other is this near, in pixels.
 * A click on the object itself still means that object, the nearest to the pointer.
 */
const CROWDED_WITHIN_PX = 5;

/** A drawn object alone on the questions' globe: nothing else within reach of a click, and no words over it. */
const loneObject = (page: Page) =>
  page.evaluate((near) => {
    const probe = (window as unknown as Probed).__constellationProbe;
    const touch = probe.askTouch;
    if (touch === null) return null;
    const points: { index: number; x: number; y: number }[] = [];
    for (let i = 0; i < probe.objects; i++) {
      const at = touch.screenOf(i);
      if (at.visible) points.push({ index: i, x: at.x, y: at.y });
    }
    for (const candidate of points) {
      if (candidate.x < window.innerWidth * 0.5 || candidate.x > window.innerWidth - 260) continue;
      if (candidate.y < 120 || candidate.y > window.innerHeight - 140) continue;
      const under = document.elementFromPoint(candidate.x, candidate.y);
      if (under === null || under.id !== 'ask-block') continue;
      const crowded = points.some(
        (other) =>
          other.index !== candidate.index &&
          Math.hypot(other.x - candidate.x, other.y - candidate.y) < near,
      );
      if (!crowded) return candidate;
    }
    return null;
  }, CROWDED_WITHIN_PX);

/** A point of the globe's block with no words over it and no object within reach of a click. */
const emptySpot = (page: Page) =>
  page.evaluate(() => {
    const probe = (window as unknown as Probed).__constellationProbe;
    const touch = probe.askTouch;
    if (touch === null) return null;
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i < probe.objects; i++) {
      const at = touch.screenOf(i);
      if (at.visible) points.push({ x: at.x, y: at.y });
    }
    for (let y = 100; y < window.innerHeight - 100; y += 10) {
      for (let x = window.innerWidth - 40; x > window.innerWidth * 0.45; x -= 10) {
        if (document.elementFromPoint(x, y)?.id !== 'ask-block') continue;
        if (!points.some((other) => Math.hypot(other.x - x, other.y - y) < 20)) return { x, y };
      }
    }
    return null;
  });

/** Clicks a lone object and waits for its sentence. */
async function pick(page: Page): Promise<{ index: number; x: number; y: number }> {
  const target = await loneObject(page);
  if (target === null) throw new Error('No object stands alone on the globe');
  await page.mouse.click(target.x, target.y);
  await page.waitForFunction(
    () =>
      (window as unknown as Probed).__constellationProbe.askTouch?.picked?.facts != null &&
      document.getElementById('ask-pick')?.hidden === false,
    null,
    { timeout: 30_000 },
  );
  return target;
}

const nothingPicked = (page: Page): Promise<unknown> =>
  page.waitForFunction(
    () => (window as unknown as Probed).__constellationProbe.askTouch?.picked === null,
    null,
    { timeout: 15_000 },
  );

async function answer(page: Page, id: QuestionId): Promise<void> {
  await page.click(`.ask__q[data-q="${id}"]`);
  await page.waitForFunction(
    (wanted) => (window as unknown as Probed).__constellationProbe.ask?.shown?.id === wanted,
    id,
    { timeout: 60_000 },
  );
}

test.describe("the questions' globe", () => {
  test('asks for nothing of the unit before the first points', async ({ page }) => {
    /** For each request of the unit's files: whether the first points were already drawn. */
    const own: Promise<{ url: string; live: boolean }>[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (!TOUCH_FILES.test(url)) return;
      own.push(
        page.evaluate(
          (address) => ({
            url: address,
            live: document.documentElement.classList.contains('is-live'),
          }),
          url,
        ),
      );
    });
    await page.goto('./?probe');
    await page.waitForFunction(
      () => (window as unknown as Partial<Probed>).__constellationProbe?.askTouch != null,
      null,
      { timeout: 80_000 },
    );
    const requests = await Promise.all(own);
    // The unit and the questions' side of it: two scripts.
    expect(requests.length).toBeGreaterThanOrEqual(2);
    for (const request of requests) expect(request, request.url).toMatchObject({ live: true });
  });

  test('picks the object under a real click, and its sentence takes the place of the questions', async ({
    page,
  }) => {
    await openAsk(page);
    const before = await state(page);
    expect(before.picked).toBeNull();
    expect(before.pickShown).toBe(false);
    expect([before.storyShown, before.noteShown, before.moreShown]).toEqual([true, true, true]);

    const target = await pick(page);
    const seen = await state(page);
    const facts = seen.picked?.facts ?? null;
    if (seen.picked === null || facts === null) throw new Error('Nothing is picked');
    expect(seen.picked.index).toBe(target.index);
    // The sentence and its small line are the dashboard's own, composed from the same facts.
    expect(seen.pickLine).toBe(pickedParts(facts).join(''));
    expect(seen.pickPath).toBe(pathLine(seen.picked.periodMinutes, facts.stays));
    expect(seen.picked.pathPoints).toBe(289);
    expect(seen.pickShown).toBe(true);
    expect(seen.hasPick).toBe(true);
    // One thing at a time in the instrument's place: the questions cannot be pressed.
    expect([seen.storyShown, seen.noteShown, seen.moreShown]).toEqual([false, false, false]);
    // With no answer open the control is the one "Clear" on the screen.
    expect(seen.pickClear).toBe(ASK_CONTROLS.clear);
    expect(seen.answerShown).toBe(false);
    // The fine ring is on the object.
    expect(seen.ringOn).toBe(true);
    const ring = seen.picked.ring;
    if (ring === null) throw new Error('The ring is not on the picture');
    expect(Math.hypot(ring.x - target.x, ring.y - target.y)).toBeLessThan(6);

    // A click on empty space lets it go, and the questions are back.
    const empty = await emptySpot(page);
    if (empty === null) throw new Error('No empty place on the globe');
    await page.mouse.click(empty.x, empty.y);
    await nothingPicked(page);
    const after = await state(page);
    expect(after.pickShown).toBe(false);
    expect(after.hasPick).toBe(false);
    expect(after.ringOn).toBe(false);
    expect([after.storyShown, after.noteShown, after.moreShown]).toEqual([true, true, true]);
    expect(after.problems).toEqual([]);
  });

  test('picks beside a lit answer, where its control reads "Clear this object" and the answer keeps its own "Clear"', async ({
    page,
  }) => {
    await openAsk(page);
    await answer(page, QUESTION);
    await pick(page);
    const seen = await state(page);
    expect(seen.open).toBe(QUESTION);
    // The answer stays lit at the top; the picked object's sentence stands where the questions were.
    expect(seen.answerShown).toBe(true);
    expect(seen.pickShown).toBe(true);
    expect([seen.storyShown, seen.moreShown]).toEqual([false, false]);
    expect(seen.pickClear).toBe(ASK_CONTROLS.clearObject);
    expect(seen.pickClear).toBe('Clear this object');
    expect(seen.answerClear).toBe('Clear');

    // The keyboard follows the eye: the answer's two controls, the object's, then the picture.
    await page.locator('#ask-sql-btn').focus();
    const order: string[] = [];
    for (let step = 0; step < 3; step++) {
      await page.keyboard.press('Tab');
      order.push((await state(page)).focus);
    }
    expect(order).toEqual(['ask-clear', 'ask-pick-clear', 'ask-keys']);

    // The object's control lets the object go and leaves the answer open. A press is not
    // taken in the first moments after a pick, so that the tap that picked cannot also clear.
    await page.waitForTimeout(500);
    await page.click('#ask-pick-clear');
    await nothingPicked(page);
    const after = await state(page);
    expect(after.open).toBe(QUESTION);
    expect(after.answerShown).toBe(true);
    expect(after.answerClear).toBe('Clear');
    expect(after.storyShown).toBe(true);

    // The answer's own "Clear" is unchanged: it closes the answer.
    await page.click('#ask-clear');
    expect((await state(page)).open).toBeNull();
    expect((await state(page)).pickClear).toBe('Clear');
    expect((await state(page)).problems).toEqual([]);
  });

  test('a drag turns the Earth and picks nothing, and the way back brings it home', async ({
    page,
  }) => {
    await openAsk(page);
    const target = await loneObject(page);
    if (target === null) throw new Error('No object stands alone on the globe');
    // The press begins on an object a click would pick.
    await page.mouse.move(target.x, target.y);
    await page.mouse.down();
    await page.mouse.move(target.x - 80, target.y + 15, { steps: 8 });
    await page.mouse.move(target.x - 160, target.y + 30, { steps: 8 });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.askTouch?.dragging === true,
    );
    await page.mouse.up();
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.askTouch?.away === true,
    );
    const turned = await state(page);
    expect(turned.picked).toBeNull();
    expect(turned.pickShown).toBe(false);
    // Dragged to the left, the Earth has turned to the east under the camera.
    expect(turned.turn.longitudeDeg).toBeGreaterThan(5);
    expect(turned.backShown).toBe(true);
    expect(turned.backWords).toBe('Back to Penang');
    // By the keyboard the way back comes straight after the picture.
    await page.locator('#ask-keys').focus();
    await page.keyboard.press('Tab');
    expect((await state(page)).focus).toBe('ask-back');

    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const touch = (window as unknown as Probed).__constellationProbe.askTouch;
      return touch !== null && !touch.away && !touch.homing;
    });
    const home = await state(page);
    expect(home.turn).toEqual({ latitudeDeg: 0, longitudeDeg: 0 });
    expect(home.backShown).toBe(false);
    // The button is gone: the keyboard's place is the picture again.
    expect(home.focus).toBe('ask-keys');
    expect(home.problems).toEqual([]);
  });

  test('Escape lets the picked object go first and closes the answer next, and the arrows step from the picture', async ({
    page,
  }) => {
    await openAsk(page);
    await answer(page, QUESTION);
    await pick(page);
    // The keyboard is inside the section, where Escape closes an answer.
    await page.locator('#ask-sql-btn').focus();
    await page.keyboard.press('Escape');
    await nothingPicked(page);
    const first = await state(page);
    expect(first.open).toBe(QUESTION);
    expect(first.answerShown).toBe(true);
    await page.locator('#ask-sql-btn').focus();
    await page.keyboard.press('Escape');
    const second = await state(page);
    expect(second.open).toBeNull();
    expect(second.picked).toBeNull();

    // From the picture the arrows step through the objects above the observer.
    await page.locator('#ask-keys').focus();
    await expect(page.locator('#ask-keys span')).toHaveText(
      'Left and right arrows step through the objects above Penang.',
    );
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.askTouch?.picked?.facts != null,
      null,
      { timeout: 30_000 },
    );
    const stepped = await state(page);
    expect(stepped.picked?.facts?.above).toBe(true);
    const was = stepped.picked?.index;
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(
      (index) => {
        const picked = (window as unknown as Probed).__constellationProbe.askTouch?.picked;
        return picked != null && picked.index !== index && picked.facts !== null;
      },
      was,
      { timeout: 30_000 },
    );
    await page.keyboard.press('Escape');
    await nothingPicked(page);
    expect((await state(page)).problems).toEqual([]);
  });

  test('scrolling away and back clears what was picked and finds the view at home', async ({
    page,
  }) => {
    await openAsk(page);
    // Turn the Earth, then pick on the turned view.
    await page.mouse.move(1000, 300);
    await page.mouse.down();
    await page.mouse.move(900, 320, { steps: 8 });
    await page.mouse.move(820, 330, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.askTouch?.away === true,
    );
    await pick(page);
    expect((await state(page)).backShown).toBe(true);

    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await page.waitForFunction(
      () => (window as unknown as Probed).__constellationProbe.ask?.show === 0,
      null,
      { timeout: 60_000 },
    );
    const left = await state(page);
    expect(left.picked).toBeNull();
    expect(left.turn).toEqual({ latitudeDeg: 0, longitudeDeg: 0 });

    await toSection(page);
    const back = await state(page);
    expect(back.picked).toBeNull();
    expect(back.pickShown).toBe(false);
    expect(back.hasPick).toBe(false);
    expect(back.away).toBe(false);
    expect(back.backShown).toBe(false);
    expect([back.storyShown, back.noteShown, back.moreShown]).toEqual([true, true, true]);
    expect(back.problems).toEqual([]);
  });
});
