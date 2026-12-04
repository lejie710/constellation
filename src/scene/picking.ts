/**
 * Which drawn object a click or a tap means: the one nearest the pointer on
 * the screen, within a small radius, and never one hidden behind the Earth.
 *
 * It reads the arrays the picture was given and moves each object on along
 * its velocity exactly as the picture's shader does, so the object found is
 * the point under the pointer and not where it was at the worker's answer.
 */
import { SCENE_UNIT_KM } from './constants.ts';
import { projectPoint, type Projector, type ScreenPoint } from './projection.ts';

/** How near the pointer must be, in CSS pixels, by what is pointing. */
export const PICK_RADIUS_PX = { mouse: 14, pen: 18, touch: 26 } as const;

/**
 * An object on the far side of the Earth, seen past its edge, counts as this
 * many times further from the pointer: of two points that look alike, the
 * near one wins.
 */
export const FAR_SIDE_FACTOR = 1.5;

/** The radius for a kind of pointer; anything unknown is treated as a mouse. */
/**
 * Whether an object can be picked, or stay picked: the worker placed it at
 * its last answer. An object that has left the orbit data in use, or whose
 * element set gives no position, has nothing to ring and no path to draw.
 */
export function canBePicked(placed: ArrayLike<number>, index: number): boolean {
  return index >= 0 && placed[index] === 1;
}

export function pickRadiusPx(pointerType: string): number {
  return pointerType === 'pen' || pointerType === 'touch'
    ? PICK_RADIUS_PX[pointerType]
    : PICK_RADIUS_PX.mouse;
}

const scratch: ScreenPoint = { x: 0, y: 0, visible: false };

/**
 * The index of the object to pick at window point (`x`, `y`), or -1 when
 * none is within `withinPx`. `positionsEcefKm` and `velocitiesEcefKmS` hold
 * three numbers per object as the worker wrote them; `dtS` is how long ago
 * that was. An object that is not placed, is outside the picture or is
 * hidden by the Earth is never picked.
 */
export function nearestObject(
  projector: Projector,
  positionsEcefKm: Float32Array,
  velocitiesEcefKmS: Float32Array,
  dtS: number,
  placed: Uint8Array,
  x: number,
  y: number,
  withinPx: number,
): number {
  const camera = projector.cameraPosition;
  const cameraDistanceSquared = camera[0] ** 2 + camera[1] ** 2 + camera[2] ** 2;
  // Further from the camera than the Earth's edge is: the far side.
  const edgeSquared = Math.max(0, cameraDistanceSquared - 1);
  let best = -1;
  let bestPx = withinPx;
  for (let i = 0; i < placed.length; i++) {
    if (placed[i] !== 1) continue;
    const j = i * 3;
    // Earth-fixed kilometres to the scene frame: (x, z, -y) in Earth radii.
    const sx = ((positionsEcefKm[j] ?? NaN) + (velocitiesEcefKmS[j] ?? 0) * dtS) / SCENE_UNIT_KM;
    const sy =
      ((positionsEcefKm[j + 2] ?? NaN) + (velocitiesEcefKmS[j + 2] ?? 0) * dtS) / SCENE_UNIT_KM;
    const sz =
      -((positionsEcefKm[j + 1] ?? NaN) + (velocitiesEcefKmS[j + 1] ?? 0) * dtS) / SCENE_UNIT_KM;
    if (!projectPoint(projector, sx, sy, sz, scratch).visible) continue;
    let distancePx = Math.hypot(scratch.x - x, scratch.y - y);
    if (distancePx >= bestPx) continue;
    const fromCameraSquared = (sx - camera[0]) ** 2 + (sy - camera[1]) ** 2 + (sz - camera[2]) ** 2;
    if (fromCameraSquared > edgeSquared) distancePx *= FAR_SIDE_FACTOR;
    if (distancePx < bestPx) {
      bestPx = distancePx;
      best = i;
    }
  }
  return best;
}

/** A press becomes a drag once the pointer has travelled this far, in CSS pixels; a drag never picks. */
export const DRAG_STARTS_PX = { mouse: 5, pen: 5, touch: 12 } as const;
/** A press held longer than this, in milliseconds, is not a click. */
export const CLICK_WITHIN_MS = 800;

/** Whether a press that ended is a click: it did not travel and was not held. */
export function isClick(travelledPx: number, heldMs: number, pointerType: string): boolean {
  const limit =
    pointerType === 'pen' || pointerType === 'touch'
      ? DRAG_STARTS_PX[pointerType]
      : DRAG_STARTS_PX.mouse;
  return travelledPx <= limit && heldMs <= CLICK_WITHIN_MS;
}

/** The ground a line of words keeps round itself, in CSS pixels: a press there is on the words. */
export const WORDS_GROUND = { sidePx: 3, upDownPx: 5 } as const;

/** The edges of a box on the screen, in CSS pixels. */
export interface ScreenBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** True when the point is on a line of words, or within the ground the line keeps round itself. */
export function onWordsGround(box: ScreenBox, x: number, y: number): boolean {
  return (
    x >= box.left - WORDS_GROUND.sidePx &&
    x <= box.right + WORDS_GROUND.sidePx &&
    y >= box.top - WORDS_GROUND.upDownPx &&
    y <= box.bottom + WORDS_GROUND.upDownPx
  );
}

/** The keyboard steps through the objects in rows of this many CSS pixels, left to right, top to bottom. */
export const STEP_ROW_PX = 56;

/** One object the keyboard can step to: its index and where the picture draws it. */
export interface StepPlace {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

/**
 * The order the arrow keys step in: the objects on the picture in rows, as a
 * page is read, so each step goes to a neighbour the eye can find; those not
 * on the picture come last, in the order given.
 */
export function stepOrder(places: readonly StepPlace[]): number[] {
  const seen = places
    .filter((place) => place.visible)
    .map((place) => [place.index, Math.floor(place.y / STEP_ROW_PX), place.x] as const)
    .sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
  return [
    ...seen.map((entry) => entry[0]),
    ...places.filter((place) => !place.visible).map((place) => place.index),
  ];
}

/**
 * The object one step on from `pickedIndex` in `order`, or -1 when the order
 * is empty. With nothing picked, or something outside the order, a step
 * forward begins at the first and a step back at the last; the order wraps.
 */
export function steppedTo(
  order: readonly number[],
  pickedIndex: number,
  direction: 1 | -1,
): number {
  if (order.length === 0) return -1;
  const at = pickedIndex < 0 ? -1 : order.indexOf(pickedIndex);
  const next =
    at < 0
      ? direction === 1
        ? 0
        : order.length - 1
      : (at + direction + order.length) % order.length;
  return order[next] ?? -1;
}

/** A globe let go within this long of its last move, in milliseconds, coasts; held still first, it stays. */
export const COAST_IF_MOVED_WITHIN_MS = 80;

/** Whether a drag that ended lets the globe coast: not when cancelled, not with reduced motion. */
export function coastsOnRelease(
  sinceLastMoveMs: number,
  cancelled: boolean,
  reducedMotion: boolean,
): boolean {
  return !cancelled && !reducedMotion && sinceLastMoveMs < COAST_IF_MOVED_WITHIN_MS;
}

/**
 * On a phone the picked object's sentence lies over the top of the picture. An object whose
 * ring is within `nearPx` of the sentence's box, above or below, would be under its own words:
 * the sentence then goes to the bottom of the picture. It comes back once the ring is `leftPx`
 * clear of where the sentence stood at the top, or when the object has come down under the
 * sentence at the bottom. CSS pixels.
 */
export const SENTENCE_CLEAR = { nearPx: 26, leftPx: 70 } as const;

/** Where a picked object's sentence stands on a phone, and where it stood at the top. */
export interface SentencePlace {
  /** The sentence is at the bottom of the picture. */
  readonly low: boolean;
  /** The sentence's box when it was last at the top; null before it was measured. */
  readonly topBox: { readonly top: number; readonly bottom: number } | null;
}
/** The sentence at the top, not yet measured. */
export const SENTENCE_AT_TOP: SentencePlace = { low: false, topBox: null };

/**
 * Where the sentence goes next, from where it is, the ring's height on the screen and the
 * sentence's box as it stands now, all in the same coordinates.
 */
export function sentencePlace(
  now: SentencePlace,
  ringY: number,
  box: { readonly top: number; readonly bottom: number },
): SentencePlace {
  const { nearPx, leftPx } = SENTENCE_CLEAR;
  const under = ringY > box.top - nearPx && ringY < box.bottom + nearPx;
  if (!now.low) return { low: under, topBox: { top: box.top, bottom: box.bottom } };
  const left =
    now.topBox !== null && (ringY < now.topBox.top - leftPx || ringY > now.topBox.bottom + leftPx);
  return left || under ? { low: false, topBox: now.topBox } : now;
}
