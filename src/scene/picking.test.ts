import { describe, expect, it } from 'vitest';
import { abovePose } from './camera-pose.ts';
import { SCENE_UNIT_KM } from './constants.ts';
import {
  CLICK_WITHIN_MS,
  FAR_SIDE_FACTOR,
  isClick,
  nearestObject,
  PICK_RADIUS_PX,
  pickRadiusPx,
  canBePicked,
} from './picking.ts';
import { projectorFor, projectPoint } from './projection.ts';

const WIDTH = 1000;
const HEIGHT = 800;
/** A camera on the +x axis of the Earth-fixed frame, five radii out, looking at the centre. */
const projector = projectorFor(abovePose(0, 0, 5, 40), WIDTH, HEIGHT);

/** Earth-fixed kilometres of a point given in Earth radii. */
const km = (x: number, y: number, z: number): number[] =>
  [x, y, z].map((value) => value * SCENE_UNIT_KM);
const screen = (x: number, y: number, z: number): { x: number; y: number } => {
  const out = { x: 0, y: 0, visible: false };
  // Earth-fixed (x, y, z) is scene (x, z, -y).
  projectPoint(projector, x, z, -y, out);
  return out;
};
const pick = (
  objects: number[][],
  x: number,
  y: number,
  options: { withinPx?: number; placed?: number[]; velocities?: number[][]; dtS?: number } = {},
): number =>
  nearestObject(
    projector,
    new Float32Array(objects.flat()),
    new Float32Array((options.velocities ?? objects.map(() => [0, 0, 0])).flat()),
    options.dtS ?? 0,
    new Uint8Array(options.placed ?? objects.map(() => 1)),
    x,
    y,
    options.withinPx ?? PICK_RADIUS_PX.mouse,
  );

describe('picking the object under the pointer', () => {
  const near = km(1.2, 0.1, 0.1);
  const other = km(1.2, -0.4, 0.3);

  it('finds the object drawn at the point', () => {
    const at = screen(1.2, 0.1, 0.1);
    expect(pick([other, near], at.x, at.y)).toBe(1);
    expect(pick([other, near], at.x + 5, at.y - 5)).toBe(1);
  });

  it('finds nothing further off than the radius', () => {
    const at = screen(1.2, 0.1, 0.1);
    expect(pick([near], at.x + PICK_RADIUS_PX.mouse + 1, at.y)).toBe(-1);
    expect(pick([near], at.x + PICK_RADIUS_PX.mouse - 1, at.y)).toBe(0);
  });

  it('takes the nearer of two within the radius', () => {
    const a = screen(1.2, 0.1, 0.1);
    const second = km(1.2, 0.11, 0.1);
    const b = screen(1.2, 0.11, 0.1);
    expect(pick([near, second], a.x + (b.x - a.x) * 0.2, a.y)).toBe(0);
    expect(pick([near, second], a.x + (b.x - a.x) * 0.8, a.y)).toBe(1);
  });

  it('never picks an object hidden behind the Earth', () => {
    const hidden = km(-1.2, 0.05, 0.05);
    const at = screen(-1.2, 0.05, 0.05);
    expect(pick([hidden], at.x, at.y)).toBe(-1);
  });

  it('never picks an object that is not placed', () => {
    const at = screen(1.2, 0.1, 0.1);
    expect(pick([near], at.x, at.y, { placed: [0] })).toBe(-1);
    expect(pick([[NaN, NaN, NaN]], at.x, at.y)).toBe(-1);
  });

  it('prefers the near side to an object seen past the Earth’s edge', () => {
    // Two objects that look the same distance from the pointer, one beyond the Earth.
    const front = km(1.5, 1.3, 0);
    const beyond = km(-1.5, 1.44, 0);
    const a = screen(1.5, 1.3, 0);
    const b = screen(-1.5, 1.44, 0);
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const wide = Math.hypot(a.x - b.x, a.y - b.y);
    expect(pick([beyond, front], middle.x, middle.y, { withinPx: wide })).toBe(1);
    // The far one is still picked when it alone is under the pointer.
    expect(pick([beyond, front], b.x, b.y, { withinPx: 4 })).toBe(0);
    expect(FAR_SIDE_FACTOR).toBeGreaterThan(1);
  });

  it('looks for the object where the picture has moved it to', () => {
    const moved = screen(1.2, 0.3, 0.1);
    const velocity = [[0, (0.2 * SCENE_UNIT_KM) / 10, 0]];
    expect(pick([near], moved.x, moved.y, { velocities: velocity, dtS: 10 })).toBe(0);
    expect(pick([near], moved.x, moved.y, { velocities: velocity, dtS: 0 })).toBe(-1);
  });

  it('gives a finger a wider radius than a pen, and a pen a wider one than a mouse', () => {
    expect(pickRadiusPx('mouse')).toBe(14);
    expect(pickRadiusPx('pen')).toBe(18);
    expect(pickRadiusPx('touch')).toBe(26);
    expect(pickRadiusPx('')).toBe(14);
  });
});

describe('what can be picked', () => {
  it('is an object the worker placed at its last answer, and no other', () => {
    const placed = Uint8Array.of(1, 0, 1);
    expect(canBePicked(placed, 0)).toBe(true);
    expect(canBePicked(placed, 2)).toBe(true);
    // Not placed: it left the orbit data in use, or its element set gives no position.
    expect(canBePicked(placed, 1)).toBe(false);
    // No such object.
    expect(canBePicked(placed, -1)).toBe(false);
    expect(canBePicked(placed, 3)).toBe(false);
  });
});

describe('a click', () => {
  it('is a press that did not travel and was not held', () => {
    expect(isClick(0, 100, 'mouse')).toBe(true);
    expect(isClick(5, 100, 'mouse')).toBe(true);
    expect(isClick(6, 100, 'mouse')).toBe(false);
    expect(isClick(2, CLICK_WITHIN_MS + 1, 'mouse')).toBe(false);
  });

  it('allows a fingertip to roll further than a mouse slips', () => {
    expect(isClick(10, 100, 'touch')).toBe(true);
    expect(isClick(13, 100, 'touch')).toBe(false);
    expect(isClick(10, 100, 'pen')).toBe(false);
  });
});
