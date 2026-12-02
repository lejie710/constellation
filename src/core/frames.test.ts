import { describe, expect, it } from 'vitest';
import { EARTH_ROTATION_RATE_RAD_S, temeToEcef } from './frames.ts';

const QUARTER_TURN = Math.PI / 2;

describe('temeToEcef', () => {
  it('leaves the position alone when sidereal time is zero', () => {
    const state = temeToEcef(
      { position: { x: 7000, y: 100, z: -50 }, velocity: { x: 0, y: 7.5, z: 1 } },
      0,
    );
    expect(state.position).toEqual({ x: 7000, y: 100, z: -50 });
  });

  it('turns the position backwards by sidereal time: the Earth has turned forwards under it', () => {
    // A quarter turn of the Earth: what was over the inertial x axis is now over longitude 90 west.
    const state = temeToEcef(
      { position: { x: 7000, y: 0, z: 300 }, velocity: { x: 0, y: 0, z: 0 } },
      QUARTER_TURN,
    );
    expect(state.position.x).toBeCloseTo(0, 9);
    expect(state.position.y).toBeCloseTo(-7000, 9);
    expect(state.position.z).toBe(300);
  });

  it('keeps the distance from the centre', () => {
    const state = temeToEcef(
      { position: { x: 1234, y: -5678, z: 4321 }, velocity: { x: 0, y: 0, z: 0 } },
      1.2345,
    );
    expect(Math.hypot(state.position.x, state.position.y, state.position.z)).toBeCloseTo(
      Math.hypot(1234, -5678, 4321),
      9,
    );
  });

  it('gives no velocity to a point that turns with the Earth', () => {
    // In the inertial frame a point fixed to the Earth at radius r on the equator moves at rate * r.
    const r = 42_164;
    for (const gmst of [0, 0.7, QUARTER_TURN, 4]) {
      const state = temeToEcef(
        {
          position: { x: r * Math.cos(gmst), y: r * Math.sin(gmst), z: 0 },
          velocity: {
            x: -EARTH_ROTATION_RATE_RAD_S * r * Math.sin(gmst),
            y: EARTH_ROTATION_RATE_RAD_S * r * Math.cos(gmst),
            z: 0,
          },
        },
        gmst,
      );
      expect(state.position.x).toBeCloseTo(r, 6);
      expect(Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z)).toBeLessThan(1e-12);
    }
  });

  it('makes an object at rest in space move westwards over the ground', () => {
    const state = temeToEcef(
      { position: { x: 7000, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 } },
      0,
    );
    expect(state.velocity.y).toBeCloseTo(-EARTH_ROTATION_RATE_RAD_S * 7000, 12);
    expect(state.velocity.x).toBeCloseTo(0, 12);
  });

  it('uses the rotation rate of one turn in a sidereal day', () => {
    expect((2 * Math.PI) / EARTH_ROTATION_RATE_RAD_S).toBeCloseTo(86_164.1, 0);
  });
});
