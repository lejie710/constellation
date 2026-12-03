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
