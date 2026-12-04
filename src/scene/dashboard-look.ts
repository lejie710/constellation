/**
 * The picture's look at the dashboard.
 *
 * The first screen shows the sky for a moment; the dashboard is read for
 * minutes, with words over the picture. There the dust is fainter and finer,
 * so that the amber points and the notes stand before it, and the ring and
 * the trails are a shade quieter. The colours do not change: a point means
 * what it meant on the first screen.
 */
import { OBJECT_CLASSES, type ObjectClass } from '../core/types.ts';
import { ABOVE_POINT, HORIZON_RING, REST_POINT_BY_CLASS, TRAILS } from './constants.ts';

/** The dust at the dashboard, by what an object is: opacity from 0 to 1, diameter in CSS pixels. */
export const DASHBOARD_REST_POINT: Readonly<
  Record<ObjectClass, { readonly opacity: number; readonly sizePx: number }>
> = {
  payload_working: { opacity: 0.55, sizePx: 2.4 },
  payload_not_working: { opacity: 0.55, sizePx: 2.4 },
  payload_status_not_recorded: { opacity: 0.55, sizePx: 2.4 },
  rocket_body: { opacity: 0.5, sizePx: 2.2 },
  debris: { opacity: 0.45, sizePx: 2 },
  unknown: { opacity: 0.45, sizePx: 2 },
};
/** Diameter in CSS pixels of an object above the observer, at the dashboard. */
export const DASHBOARD_ABOVE_SIZE_PX = 5;
/** Opacity of the horizon ring at the dashboard. */
export const DASHBOARD_RING_OPACITY = 0.8;
/** Opacity of the trails at the dashboard. */
export const DASHBOARD_TRAILS_OPACITY = 0.4;

/** The values of the picture that differ between the first screen and the dashboard. */
export interface PointLook {
  /** Opacity per object class, in the order of `OBJECT_CLASSES`. */
  readonly restOpacity: number[];
  /** Diameter per object class, in the same order. */
  readonly restSizePx: number[];
  aboveSizePx: number;
  ringOpacity: number;
  trailsOpacity: number;
}

const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

/**
 * The look between the first screen's (share 0) and the dashboard's (share 1),
 * written into `out` so that a frame allocates nothing.
 */
export function pointLookAt(share: number, out: PointLook): PointLook {
  const t = Math.min(1, Math.max(0, share));
  for (let i = 0; i < OBJECT_CLASSES.length; i++) {
    const name = OBJECT_CLASSES[i];
    if (name === undefined) continue;
    const first = REST_POINT_BY_CLASS[name];
    const last = DASHBOARD_REST_POINT[name];
    out.restOpacity[i] = mix(first.opacity, last.opacity, t);
    out.restSizePx[i] = mix(first.sizePx, last.sizePx, t);
  }
  out.aboveSizePx = mix(ABOVE_POINT.sizePx, DASHBOARD_ABOVE_SIZE_PX, t);
  out.ringOpacity = mix(HORIZON_RING.opacity, DASHBOARD_RING_OPACITY, t);
  out.trailsOpacity = mix(TRAILS.opacity, DASHBOARD_TRAILS_OPACITY, t);
  return out;
}

/** A look to write into. */
export const emptyPointLook = (): PointLook => ({
  restOpacity: OBJECT_CLASSES.map(() => 0),
  restSizePx: OBJECT_CLASSES.map(() => 0),
  aboveSizePx: 0,
  ringOpacity: 0,
  trailsOpacity: 0,
});
