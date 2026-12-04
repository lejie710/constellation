import { describe, expect, it } from 'vitest';
import {
  ASK_HOME,
  ASK_HOME_RATE,
  askDegreesPerPixel,
  askHomed,
  askIsAway,
  askTurned,
} from './ask-view.ts';
import { ASK_POLE_LATITUDE_DEG, askPose } from './camera-pose.ts';
import { ASK_VIEW } from './constants.ts';

describe("the questions' globe, turned", () => {
  it('adds a drag to the turn and wraps the longitude', () => {
    expect(askTurned(ASK_HOME, 10, 20, 5)).toEqual({ latitudeDeg: 10, longitudeDeg: 20 });
    expect(askTurned({ latitudeDeg: 0, longitudeDeg: 170 }, 0, 20, 5).longitudeDeg).toBeCloseTo(
      -170,
      9,
    );
  });

  it('keeps the camera clear of both poles', () => {
    const observer = 5.4;
    const north = askTurned(ASK_HOME, 500, 0, observer);
    expect(observer + ASK_VIEW.latitudeDeg + north.latitudeDeg).toBeCloseTo(
      ASK_POLE_LATITUDE_DEG,
      9,
    );
    const south = askTurned(ASK_HOME, -500, 0, observer);
    expect(observer + ASK_VIEW.latitudeDeg + south.latitudeDeg).toBeCloseTo(
      -ASK_POLE_LATITUDE_DEG,
      9,
    );
  });

  it('is away only once it has really been turned', () => {
    expect(askIsAway(ASK_HOME)).toBe(false);
    expect(askIsAway({ latitudeDeg: 0.04, longitudeDeg: -0.04 })).toBe(false);
    expect(askIsAway({ latitudeDeg: 0, longitudeDeg: 0.06 })).toBe(true);
    expect(askIsAway({ latitudeDeg: -0.06, longitudeDeg: 0 })).toBe(true);
  });
});

describe("the questions' way back", () => {
  it('glides home at its rate and arrives exactly', () => {
    const turn = { latitudeDeg: 10, longitudeDeg: -40 };
    const next = askHomed(turn, 0.1, false);
    expect(next.latitudeDeg).toBeCloseTo(10 * Math.exp(-ASK_HOME_RATE * 0.1), 9);
    expect(next.longitudeDeg).toBeCloseTo(-40 * Math.exp(-ASK_HOME_RATE * 0.1), 9);
    let view = turn;
    for (let frame = 0; frame < 600 && view !== ASK_HOME; frame++) {
      view = askHomed(view, 1 / 60, false);
    }
    expect(view).toBe(ASK_HOME);
  });

  it('is one cut with reduced motion', () => {
    expect(askHomed({ latitudeDeg: 30, longitudeDeg: 120 }, 0.016, true)).toBe(ASK_HOME);
  });
});

describe("a drag on the questions' globe", () => {
  it('turns the ground under the pointer by the height of the camera above it', () => {
    const pose = askPose(5.4, 100.3, 0, 0);
    expect(askDegreesPerPixel(pose, 900)).toBeCloseTo(
      (ASK_VIEW.fovDeg / 900) * (ASK_VIEW.distance - 1),
      6,
    );
  });
});
