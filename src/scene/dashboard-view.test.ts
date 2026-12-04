import { describe, expect, it } from 'vitest';
import { DEFAULT_OBSERVER } from '../core/observer-geometry.ts';
import { windowPose, windowViewOver } from './camera-pose.ts';
import { STOP_ONE_VIEW } from './constants.ts';
import {
  coasted,
  COAST_STOPS_DEG_S,
  dashboardPose,
  DASHBOARD_SHIFT,
  degreesPerPixel,
  dragTurn,
  FOLLOW,
  GLIDE_RATE,
  glided,
  HOME_VIEW,
  isAway,
  latitudeRoom,
  releasedFollow,
  turned,
} from './dashboard-view.ts';

const HOME = DEFAULT_OBSERVER;
const home = dashboardPose(HOME.latitudeDeg, HOME.longitudeDeg, HOME_VIEW, 1.6);
const latitudeOf = (p: readonly [number, number, number]): number =>
  (Math.asin(p[1] / Math.hypot(p[0], p[1], p[2])) * 180) / Math.PI;

describe('the dashboard at home', () => {
  it('is the first screen’s window, moved a little right and down', () => {
    const first = windowPose(STOP_ONE_VIEW);
    expect(home.position).toEqual(first.position);
    expect(home.target).toEqual(first.target);
    expect(home.fovDeg).toBe(first.fovDeg);
    expect(home.up).toEqual([0, 1, 0]);
    expect([home.shiftX, home.shiftY]).toEqual([DASHBOARD_SHIFT.x, DASHBOARD_SHIFT.y]);
  });

  it('is the same window over a visitor’s own place', () => {
    const london = dashboardPose(51.5, -0.13, HOME_VIEW, 1.6);
    const over = windowPose(windowViewOver(STOP_ONE_VIEW, 51.5, -0.13));
    for (let axis = 0; axis < 3; axis++) {
      expect(london.position[axis]).toBeCloseTo(over.position[axis] ?? NaN, 12);
      expect(london.target[axis]).toBeCloseTo(over.target[axis] ?? NaN, 12);
    }
  });

  it('is not away until it is turned or follows something', () => {
    expect(isAway(HOME_VIEW)).toBe(false);
    expect(isAway({ ...HOME_VIEW, turnedLongitudeDeg: 0.04 })).toBe(false);
    expect(isAway({ ...HOME_VIEW, turnedLongitudeDeg: 0.06 })).toBe(true);
    expect(isAway({ ...HOME_VIEW, turnedLatitudeDeg: -1 })).toBe(true);
    expect(isAway({ ...HOME_VIEW, follow: { latitudeDeg: 0, longitudeDeg: 0, radius: 1.1 } })).toBe(
      true,
    );
  });
});

describe('dragging the globe', () => {
  it('turns the window against the pointer east and west, and with it north and south', () => {
    const turn = dragTurn(10, 4, 0.1, 0);
    expect(turn.longitudeDeg).toBeCloseTo(-1);
    expect(turn.latitudeDeg).toBeCloseTo(0.4);
  });

  it('turns further east and west at a high latitude, but never without limit', () => {
    expect(dragTurn(10, 0, 0.1, 60).longitudeDeg).toBeCloseTo(-2);
    expect(dragTurn(10, 0, 0.1, 89).longitudeDeg).toBeCloseTo(-1 / 0.35);
  });

  it('spans more degrees for each pixel the further the camera is from the ground', () => {
    const near = degreesPerPixel(home, 900);
    const far = degreesPerPixel(
      dashboardPose(
        0,
        0,
        { ...HOME_VIEW, follow: { latitudeDeg: 0, longitudeDeg: 0, radius: 6.6 } },
        1.6,
      ),
      900,
    );
    expect(near).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(near / 4);
    expect(degreesPerPixel(home, 450)).toBeCloseTo(near * 2);
  });

  it('stops short of the poles and goes all the way round', () => {
    const [min, max] = latitudeRoom(HOME.latitudeDeg);
    expect(turned(HOME_VIEW, 500, 0, HOME.latitudeDeg).turnedLatitudeDeg).toBe(max);
    expect(turned(HOME_VIEW, -500, 0, HOME.latitudeDeg).turnedLatitudeDeg).toBe(min);
    expect(turned(HOME_VIEW, 0, 190, HOME.latitudeDeg).turnedLongitudeDeg).toBeCloseTo(-170);
    expect(turned(HOME_VIEW, 0, 720, HOME.latitudeDeg).turnedLongitudeDeg).toBeCloseTo(0);
  });

  it('keeps the camera and the ground it looks at inside the limit at both ends', () => {
    const [min, max] = latitudeRoom(HOME.latitudeDeg);
    for (const turn of [min, max]) {
      const pose = dashboardPose(
        HOME.latitudeDeg,
        HOME.longitudeDeg,
        { ...HOME_VIEW, turnedLatitudeDeg: turn },
        1.6,
      );
      expect(Math.abs(latitudeOf(pose.position))).toBeLessThanOrEqual(FOLLOW.poleLatitudeDeg + 0.2);
      expect(Math.abs(latitudeOf(pose.target))).toBeLessThanOrEqual(FOLLOW.poleLatitudeDeg + 0.2);
      expect(pose.up).toEqual([0, 1, 0]);
    }
    expect(max).toBeGreaterThan(60);
    expect(min).toBeLessThan(-60);
  });

  it('lets go of a followed object when it turns', () => {
    const following = { ...HOME_VIEW, follow: { latitudeDeg: 10, longitudeDeg: 20, radius: 1.06 } };
    expect(turned(following, 1, 1, 0).follow).toBeNull();
  });

  it('coasts a little after a release and comes to rest', () => {
    let rate: ReturnType<typeof coasted> = { latitudeDegS: 0, longitudeDegS: 40 };
    let steps = 0;
    let travelled = 0;
    while (rate !== null && steps < 10_000) {
      travelled += rate.longitudeDegS / 60;
      rate = coasted(rate, 1 / 60);
      steps++;
    }
    expect(rate).toBeNull();
    expect(steps).toBeGreaterThan(30);
    expect(steps).toBeLessThan(180);
    expect(travelled).toBeGreaterThan(5);
    expect(travelled).toBeLessThan(15);
    expect(coasted({ latitudeDegS: 0, longitudeDegS: COAST_STOPS_DEG_S / 2 }, 0.016)).toBeNull();
  });
});

describe('following an object', () => {
  const low = { latitudeDeg: -30, longitudeDeg: 150, radius: 1.065 };
  const high = { latitudeDeg: 0, longitudeDeg: 91.5, radius: 6.61 };

  it('is the home window moved over the ground, for an object at the ground', () => {
    const low = { latitudeDeg: -30, longitudeDeg: 150, radius: 1 };
    const pose = dashboardPose(
      HOME.latitudeDeg,
      HOME.longitudeDeg,
      { ...HOME_VIEW, follow: low },
      1.6,
    );
    const moved = dashboardPose(low.latitudeDeg, low.longitudeDeg, HOME_VIEW, 1.6);
    for (let axis = 0; axis < 3; axis++) {
      expect(pose.position[axis]).toBeCloseTo(moved.position[axis] ?? NaN, 9);
      expect(pose.target[axis]).toBeCloseTo(moved.target[axis] ?? NaN, 9);
    }
    expect(pose.fovDeg).toBe(STOP_ONE_VIEW.fovDeg);
  });

  it('keeps the home window’s height and view for an object in a low orbit', () => {
    const pose = dashboardPose(
      HOME.latitudeDeg,
      HOME.longitudeDeg,
      { ...HOME_VIEW, follow: low },
      1.6,
    );
    expect(Math.hypot(...pose.position)).toBeCloseTo(Math.hypot(...home.position), 2);
    expect(pose.fovDeg).toBe(STOP_ONE_VIEW.fovDeg);
  });

  it('stands further out than a high object, nearly straight above it, with the Earth still in the picture', () => {
    const pose = dashboardPose(
      HOME.latitudeDeg,
      HOME.longitudeDeg,
      { ...HOME_VIEW, follow: high },
      1.6,
    );
    const distance = Math.hypot(...pose.position);
    expect(distance).toBeGreaterThanOrEqual(high.radius + FOLLOW.clearance - 1e-9);
    expect(Math.abs(latitudeOf(pose.position) - high.latitudeDeg)).toBeLessThan(0.5);
    expect(pose.fovDeg).toBeGreaterThanOrEqual(FOLLOW.minFovDeg);
    expect(pose.fovDeg).toBeLessThan(STOP_ONE_VIEW.fovDeg);
    // The Earth's disc, as an angle, is no more than the share of the picture's height allowed.
    const discDeg = (2 * Math.asin(1 / distance) * 180) / Math.PI;
    expect(discDeg / pose.fovDeg).toBeLessThanOrEqual(FOLLOW.earthHeightShare + 1e-9);
  });

  it('is handed back to a dragged window over the same ground', () => {
    const back = releasedFollow({ ...HOME_VIEW, follow: low }, HOME.latitudeDeg, HOME.longitudeDeg);
    expect(back.follow).toBeNull();
    expect(back.turnedLatitudeDeg).toBeCloseTo(low.latitudeDeg - HOME.latitudeDeg);
    expect(back.turnedLongitudeDeg).toBeCloseTo(low.longitudeDeg - HOME.longitudeDeg);
    expect(releasedFollow(HOME_VIEW, 0, 0)).toBe(HOME_VIEW);
  });
});

describe('gliding to a pose', () => {
  const away = dashboardPose(
    HOME.latitudeDeg,
    HOME.longitudeDeg,
    { ...HOME_VIEW, turnedLongitudeDeg: 60 },
    1.6,
  );

  it('goes part of the way in a frame and arrives in the end', () => {
    const step = glided(home, away, GLIDE_RATE, 1 / 60, false);
    expect(step).not.toEqual(home);
    expect(step).not.toEqual(away);
    let shown = home;
    for (let frame = 0; frame < 60 * 12; frame++)
      shown = glided(shown, away, GLIDE_RATE, 1 / 60, false);
    expect(shown).toBe(away);
  });

  it('never goes through the Earth on the way', () => {
    const far = dashboardPose(
      HOME.latitudeDeg,
      HOME.longitudeDeg,
      { ...HOME_VIEW, turnedLongitudeDeg: 170 },
      1.6,
    );
    let shown = home;
    for (let frame = 0; frame < 600; frame++) {
      shown = glided(shown, far, GLIDE_RATE, 1 / 60, false);
      expect(Math.hypot(...shown.position)).toBeGreaterThan(1.5);
    }
  });

  it('cuts for a visitor who asked for reduced motion', () => {
    expect(glided(home, away, GLIDE_RATE, 1 / 60, true)).toBe(away);
  });
});
