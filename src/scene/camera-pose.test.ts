import { describe, expect, it } from 'vitest';
import { WGS84_SEMI_MAJOR_AXIS_KM, WGS84_SEMI_MINOR_AXIS_KM } from '../core/geodesy.ts';
import {
  abovePose,
  blendPoses,
  openingHeightFactor,
  sceneFromEcefKm,
  sceneFromGeodetic,
  windowPose,
  type Triple,
} from './camera-pose.ts';
import { OPENING, STOP_ONE_VIEW, WHOLE_EARTH_VIEW } from './constants.ts';

const R = WGS84_SEMI_MAJOR_AXIS_KM;
const length = (v: Triple): number => Math.hypot(v[0], v[1], v[2]);
/** Equal to within rounding, and without telling 0 from -0. */
const near = (a: Triple, b: Triple): boolean =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-12;

describe('the scene frame', () => {
  it('puts latitude 0 longitude 0 on +X, the north pole on +Y and longitude 90 east on -Z', () => {
    expect(near(sceneFromEcefKm(R, 0, 0), [1, 0, 0])).toBe(true);
    expect(near(sceneFromEcefKm(0, 0, R), [0, 1, 0])).toBe(true);
    expect(near(sceneFromEcefKm(0, R, 0), [0, 0, -1])).toBe(true);
  });

  it('places a point of the ground on the ellipsoid, not on a sphere', () => {
    const equator = sceneFromGeodetic(0, 0, 0);
    expect(equator[0]).toBeCloseTo(1, 12);
    const pole = sceneFromGeodetic(90, 0, 0);
    expect(pole[1]).toBeCloseTo(WGS84_SEMI_MINOR_AXIS_KM / R, 9);
  });
});

describe('the first screen: a window in orbit', () => {
  it('stands 5,600 km above the ground south-west of Penang and looks at the ground', () => {
    const pose = windowPose(STOP_ONE_VIEW);
    expect(length(pose.position)).toBeCloseTo(1.878, 2);
    expect(length(pose.target)).toBeCloseTo(1, 2);
    // South of the equator, and east of the Greenwich meridian by more than 90 degrees.
    expect(pose.position[1]).toBeLessThan(0);
    expect(pose.position[0]).toBeLessThan(0);
    expect(pose.position[2]).toBeLessThan(0);
    expect(pose.fovDeg).toBe(38);
    expect(pose.up).toEqual([0, 1, 0]);
    expect([pose.shiftX, pose.shiftY]).toEqual([0, 0]);
  });

  it('is further out by the height factor, over the same ground', () => {
    const near = windowPose(STOP_ONE_VIEW);
    const far = windowPose(STOP_ONE_VIEW, OPENING.startFactor);
    expect(length(far.position)).toBeCloseTo(2.492, 2);
    expect(far.target).toEqual(near.target);
    const cosine =
      (near.position[0] * far.position[0] +
        near.position[1] * far.position[1] +
        near.position[2] * far.position[2]) /
      (length(near.position) * length(far.position));
    expect(cosine).toBeGreaterThan(0.99999);
  });
});

describe('the opening move', () => {
  it('starts further out and ends exactly at the designed height', () => {
    expect(openingHeightFactor(0, false)).toBe(OPENING.startFactor);
    expect(openingHeightFactor(OPENING.seconds, false)).toBe(1);
    expect(openingHeightFactor(100, false)).toBe(1);
  });

  it('is quick at first and long in settling', () => {
    expect(openingHeightFactor(OPENING.seconds / 2, false)).toBeCloseTo(1.04375, 10);
    let last = openingHeightFactor(0, false);
    for (let s = 0.5; s <= OPENING.seconds; s += 0.5) {
      const next = openingHeightFactor(s, false);
      expect(next).toBeLessThanOrEqual(last);
      last = next;
    }
  });

  it('does not happen with reduced motion', () => {
    expect(openingHeightFactor(0, true)).toBe(1);
    expect(openingHeightFactor(2, true)).toBe(1);
  });
});

describe('the whole Earth', () => {
  it('puts the camera straight above the place, looking at the centre', () => {
    expect(near(abovePose(0, 0, 7.7, 19).position, [7.7, 0, 0])).toBe(true);
    const east = abovePose(0, 90, 2, 19).position;
    expect(east[0]).toBeCloseTo(0, 12);
    expect(east[2]).toBeCloseTo(-2, 12);
    const pose = abovePose(5.4141, 100.3288, WHOLE_EARTH_VIEW.distance, 19, 0.195);
    expect(length(pose.position)).toBeCloseTo(7.7, 12);
    expect(pose.target).toEqual([0, 0, 0]);
    expect(pose.shiftX).toBe(0.195);
  });
});

describe('blending two poses by a scroll value', () => {
  const a = windowPose(STOP_ONE_VIEW);
  const b = abovePose(5.4141, 100.3288, 7.7, 19, 0.195);

  it('is the first pose at 0 and the second at 1, and outside that range', () => {
    expect(blendPoses(a, b, 0)).toBe(a);
    expect(blendPoses(a, b, -1)).toBe(a);
    expect(blendPoses(a, b, 1)).toBe(b);
    expect(blendPoses(a, b, 2)).toBe(b);
  });

  it('goes round the Earth: half way, the distance is the geometric mean', () => {
    const half = blendPoses(a, b, 0.5);
    expect(length(half.position)).toBeCloseTo(
      Math.sqrt(length(a.position) * length(b.position)),
      10,
    );
    expect(half.fovDeg).toBeCloseTo((38 + 19) / 2, 10);
    expect(half.shiftX).toBeCloseTo(0.0975, 10);
    expect(length(half.up)).toBeCloseTo(1, 10);
  });

  it('never takes the camera under the ground on the way', () => {
    for (let t = 0; t <= 1; t += 0.05) {
      expect(length(blendPoses(a, b, t).position)).toBeGreaterThan(1.8);
    }
  });
});
