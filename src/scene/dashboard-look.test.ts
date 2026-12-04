import { describe, expect, it } from 'vitest';
import { OBJECT_CLASSES } from '../core/types.ts';
import { ABOVE_POINT, HORIZON_RING, REST_POINT_BY_CLASS, TRAILS } from './constants.ts';
import { DASHBOARD_REST_POINT, emptyPointLook, pointLookAt } from './dashboard-look.ts';

const at = (name: (typeof OBJECT_CLASSES)[number]): number => OBJECT_CLASSES.indexOf(name);

describe('the look of the picture between the first screen and the dashboard', () => {
  it('is that of the first screen at share 0', () => {
    const look = pointLookAt(0, emptyPointLook());
    expect(look.restOpacity).toEqual(OBJECT_CLASSES.map((n) => REST_POINT_BY_CLASS[n].opacity));
    expect(look.restSizePx).toEqual(OBJECT_CLASSES.map((n) => REST_POINT_BY_CLASS[n].sizePx));
    expect(look.aboveSizePx).toBe(ABOVE_POINT.sizePx);
    expect(look.ringOpacity).toBe(HORIZON_RING.opacity);
    expect(look.trailsOpacity).toBe(TRAILS.opacity);
  });

  it('is the settled look of the dashboard at share 1: fainter, finer dust', () => {
    const look = pointLookAt(1, emptyPointLook());
    expect(look.restOpacity[at('payload_working')]).toBe(0.55);
    expect(look.restSizePx[at('payload_working')]).toBe(2.4);
    expect(look.restOpacity[at('rocket_body')]).toBe(0.5);
    expect(look.restSizePx[at('rocket_body')]).toBe(2.2);
    expect(look.restOpacity[at('debris')]).toBe(0.45);
    expect(look.restSizePx[at('debris')]).toBe(2);
    expect(look.aboveSizePx).toBe(5);
    expect(look.ringOpacity).toBe(0.8);
    expect(look.trailsOpacity).toBe(0.4);
    for (const name of OBJECT_CLASSES) {
      expect(DASHBOARD_REST_POINT[name].opacity).toBeLessThan(REST_POINT_BY_CLASS[name].opacity);
      expect(DASHBOARD_REST_POINT[name].sizePx).toBeLessThan(REST_POINT_BY_CLASS[name].sizePx);
    }
  });

  it('goes evenly from one to the other and no further', () => {
    const half = pointLookAt(0.5, emptyPointLook());
    expect(half.restOpacity[at('payload_working')]).toBeCloseTo(0.7, 10);
    expect(half.aboveSizePx).toBeCloseTo(5.1, 10);
    expect(pointLookAt(2, emptyPointLook())).toEqual(pointLookAt(1, emptyPointLook()));
    expect(pointLookAt(-1, emptyPointLook())).toEqual(pointLookAt(0, emptyPointLook()));
  });
});
