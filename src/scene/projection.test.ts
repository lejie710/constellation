import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { abovePose, blendPoses, windowPose, type CameraPose } from './camera-pose.ts';
import { CAMERA_FAR, CAMERA_NEAR, STOP_ONE_VIEW } from './constants.ts';
import {
  destination,
  hiddenByEarth,
  projectorFor,
  projectPoint,
  type ScreenPoint,
} from './projection.ts';

const fresh = (): ScreenPoint => ({ x: 0, y: 0, visible: false });
const facing: CameraPose = {
  position: [0, 0, 5],
  target: [0, 0, 0],
  up: [0, 1, 0],
  fovDeg: 60,
  shiftX: 0,
  shiftY: 0,
};

describe('projecting a place to the window', () => {
  const projector = projectorFor(facing, 800, 600);

  it('puts what the camera looks at in the middle of the picture', () => {
    const p = projectPoint(projector, 0, 0, 1, fresh());
    expect(p.x).toBeCloseTo(400, 6);
    expect(p.y).toBeCloseTo(300, 6);
    expect(p.visible).toBe(true);
  });

  it('puts a place to the right on the right and a place above higher up', () => {
    const right = projectPoint(projector, 1.2, 0, 0, fresh());
    expect(right.x).toBeCloseTo(524.7, 1);
    expect(right.y).toBeCloseTo(300, 6);
    expect(right.visible).toBe(true);
    const above = projectPoint(projector, 0, 1.2, 0, fresh());
    expect(above.x).toBeCloseTo(400, 6);
    expect(above.y).toBeCloseTo(175.3, 1);
  });

  it('hides a place on the far side of the Earth', () => {
    const p = projectPoint(projector, 0, 0, -1, fresh());
    expect(p.x).toBeCloseTo(400, 6);
    expect(p.visible).toBe(false);
  });

  it('hides a place behind the camera and one outside the picture', () => {
    expect(projectPoint(projector, 0, 0, 6, fresh()).visible).toBe(false);
    expect(projectPoint(projector, 30, 0, 0, fresh()).visible).toBe(false);
  });

  it('moves with the picture when the picture is shifted', () => {
    const shifted = projectorFor({ ...facing, shiftX: 0.1, shiftY: -0.05 }, 800, 600);
    const p = projectPoint(shifted, 0, 0, 1, fresh());
    expect(p.x).toBeCloseTo(480, 6);
    expect(p.y).toBeCloseTo(270, 6);
  });

  it('writes into the point it is given', () => {
    const out = fresh();
    expect(projectPoint(projector, 0, 0, 1, out)).toBe(out);
  });
});

describe('the line of sight', () => {
  it('is cut by the Earth for a place beyond it, not for a place on the near side or beside it', () => {
    expect(hiddenByEarth([0, 0, 5], 0, 0, -1.5)).toBe(true);
    expect(hiddenByEarth([0, 0, 5], 0, 0, 1)).toBe(false);
    expect(hiddenByEarth([0, 0, 5], 1.5, 0, -1)).toBe(false);
  });
});

describe('agreement with the drawing library', () => {
  // The labels are placed by this module and the canvas is drawn by the library's camera:
  // the two must give the same pixel for the same place.
  const poses: CameraPose[] = [
    windowPose(STOP_ONE_VIEW),
    windowPose(STOP_ONE_VIEW, 1.7),
    blendPoses(windowPose(STOP_ONE_VIEW), abovePose(5.4141, 100.3288, 7.7, 19), 0.4),
  ];
  const places: [number, number, number][] = [
    [-0.178, 0.094, -0.979],
    [-0.3, 0.3, -1.0],
    [0.1, -0.2, -1.4],
    [-0.5, 0.6, -0.9],
  ];

  it.each([
    [1440, 900],
    [1280, 720],
    [430, 932],
  ])('gives the same pixel at %i by %i', (width, height) => {
    for (const pose of poses) {
      const camera = new PerspectiveCamera(pose.fovDeg, width / height, CAMERA_NEAR, CAMERA_FAR);
      camera.position.set(...pose.position);
      camera.up.set(...pose.up);
      camera.lookAt(...pose.target);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const projector = projectorFor(pose, width, height);
      for (const place of places) {
        const theirs = new Vector3(...place).project(camera);
        const mine = projectPoint(projector, ...place, fresh());
        expect(mine.x).toBeCloseTo((theirs.x * 0.5 + 0.5) * width, 3);
        expect(mine.y).toBeCloseTo((-theirs.y * 0.5 + 0.5) * height, 3);
      }
    }
  });
});

describe('a place along a bearing', () => {
  it('goes east along the equator and north along a meridian', () => {
    const east = destination(0, 0, 90, 10);
    expect(east.latitudeDeg).toBeCloseTo(0, 9);
    expect(east.longitudeDeg).toBeCloseTo(10, 9);
    const north = destination(0, 0, 0, 10);
    expect(north.latitudeDeg).toBeCloseTo(10, 9);
    expect(north.longitudeDeg).toBeCloseTo(0, 9);
  });

  it('puts the ring label west of Penang, a little south', () => {
    const at = destination(5.4141, 100.3288, 262, 14.6);
    expect(at.longitudeDeg).toBeLessThan(100.3288 - 14);
    expect(at.latitudeDeg).toBeLessThan(5.4141);
    expect(at.latitudeDeg).toBeGreaterThan(2);
  });
});
