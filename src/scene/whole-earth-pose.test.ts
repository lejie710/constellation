import { describe, expect, it } from 'vitest';
import { abovePose, wholeEarthPose, type Triple } from './camera-pose.ts';
import { HISTORY_TRAVEL, WHOLE_EARTH_FLOAT, WHOLE_EARTH_VIEW } from './constants.ts';

const LAT = 5.4141;
const LON = 100.3288;
const NONE = { leave: 0, dial: 0, turn: 0 };
const length = (v: Triple): number => Math.hypot(v[0], v[1], v[2]);

describe('the whole-Earth pose of the story', () => {
  it('is straight above the observer before the third stop, with no float', () => {
    expect(wholeEarthPose(LAT, LON, NONE, 0, 123)).toEqual(
      abovePose(
        LAT,
        LON,
        WHOLE_EARTH_VIEW.distance,
        WHOLE_EARTH_VIEW.fovDeg,
        WHOLE_EARTH_VIEW.shiftX,
      ),
    );
  });

  it('adds up the third stop’s steps, and steps back to make room for the dial', () => {
    const end = wholeEarthPose(LAT, LON, { leave: 1, dial: 1, turn: 1 }, 0, 0);
    const { leave, dial, turn } = HISTORY_TRAVEL;
    expect(end).toEqual(
      abovePose(
        LAT + leave.latitudeDeg + dial.latitudeDeg + turn.latitudeDeg,
        LON + leave.longitudeDeg + dial.longitudeDeg + turn.longitudeDeg,
        WHOLE_EARTH_VIEW.distance + leave.distance + dial.distance + turn.distance,
        WHOLE_EARTH_VIEW.fovDeg,
        WHOLE_EARTH_VIEW.shiftX,
      ),
    );
    expect(length(end.position)).toBeCloseTo(9.8, 9);
    const half = wholeEarthPose(LAT, LON, { leave: 1, dial: 0.5, turn: 0 }, 0, 0);
    expect(length(half.position)).toBeCloseTo(7.7 + 1.3 + 0.2, 9);
  });

  it('keeps the observer on the near side at every step', () => {
    for (const shares of [NONE, { leave: 1, dial: 0, turn: 0 }, { leave: 1, dial: 1, turn: 1 }]) {
      const pose = wholeEarthPose(LAT, LON, shares, 0, 0);
      const observer = abovePose(LAT, LON, 1, 19).position;
      const facing =
        (pose.position[0] * observer[0] +
          pose.position[1] * observer[1] +
          pose.position[2] * observer[2]) /
        length(pose.position);
      // The cosine of the angle between the camera and the observer, seen from the centre:
      // above one half the observer is within 60 degrees of the middle of the disc.
      expect(facing).toBeGreaterThan(0.5);
    }
  });

  it('floats by at most its settled angles, and not at all when no float is asked for', () => {
    const quarter = WHOLE_EARTH_FLOAT.latitudePeriodS / 4;
    const floated = wholeEarthPose(LAT, LON, NONE, 1, quarter);
    const still = wholeEarthPose(LAT, LON, NONE, 0, quarter);
    expect(floated).not.toEqual(still);
    expect(length(floated.position)).toBeCloseTo(length(still.position), 12);
    // At a quarter of the latitude's period the camera is at its furthest north.
    expect(
      Math.asin(floated.position[1] / WHOLE_EARTH_VIEW.distance) * (180 / Math.PI),
    ).toBeCloseTo(LAT + WHOLE_EARTH_FLOAT.latitudeDeg, 6);
    // Half the float is half the angle.
    const halved = wholeEarthPose(LAT, LON, NONE, 0.5, quarter);
    expect(Math.asin(halved.position[1] / WHOLE_EARTH_VIEW.distance) * (180 / Math.PI)).toBeCloseTo(
      LAT + WHOLE_EARTH_FLOAT.latitudeDeg / 2,
      6,
    );
  });
});
