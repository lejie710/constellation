/**
 * The dashboard's camera, as plain numbers: the first screen's window over
 * the observer, turned by a drag, or kept over an object it follows.
 *
 * The scene only ever receives a pose. Everything here is a function from a
 * state of the view to a pose, so the drag, the limits at the poles, the
 * coasting after a release and the view of a followed object are tested
 * without a canvas.
 */
import {
  blendPoses,
  sceneFromGeodetic,
  windowOffsets,
  type CameraPose,
  type Triple,
} from './camera-pose.ts';
import { SCENE_UNIT_KM, STOP_ONE_VIEW, type WindowView } from './constants.ts';

/** The dashboard moves the first screen's picture a little right and down, so its left margin lies over open sea. */
export const DASHBOARD_SHIFT = { x: 0.085, y: 0.02 } as const;

/** An object the camera keeps in view: the ground under it, and its distance from the Earth's centre in Earth radii. */
export interface Followed {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly radius: number;
}

/** Where the dashboard's window is, relative to home over the observer. */
export interface ViewState {
  /** Degrees the window has been turned north and east of home by dragging. */
  readonly turnedLatitudeDeg: number;
  readonly turnedLongitudeDeg: number;
  readonly follow: Followed | null;
}

/** The view at home: over the observer, following nothing. */
export const HOME_VIEW: ViewState = { turnedLatitudeDeg: 0, turnedLongitudeDeg: 0, follow: null };

/** The view counts as away from home once it is turned further than this, in degrees. */
export const AWAY_FROM_HOME_DEG = 0.05;

/** True when a way home should be offered. */
export function isAway(view: ViewState): boolean {
  return (
    view.follow !== null ||
    Math.abs(view.turnedLatitudeDeg) > AWAY_FROM_HOME_DEG ||
    Math.abs(view.turnedLongitudeDeg) > AWAY_FROM_HOME_DEG
  );
}

/** How the camera stands when it follows an object. */
export const FOLLOW = {
  /** The camera stays at least this many Earth radii further out than the object. */
  clearance: 0.8,
  /** Seen from far out, the Earth fills at most these shares of the picture's height and width. */
  earthHeightShare: 0.55,
  earthWidthShare: 0.8,
  /** The field of view never narrows below this, in degrees. */
  minFovDeg: 12,
  /** Neither the camera nor the ground it looks at goes nearer a pole than this latitude. */
  poleLatitudeDeg: 85,
} as const;

/** How fast the shown pose goes to the wanted one, per second: gliding, and under a dragging pointer. */
export const GLIDE_RATE = 2.2;
export const DRAG_FOLLOW_RATE = 26;
/** After a release the globe coasts to rest at this rate per second, and rests below this many degrees a second. */
export const COAST_RATE = 3.6;
export const COAST_STOPS_DEG_S = 0.4;
/** The speed the globe is let go with is the last moves, smoothed at this rate per second. */
export const RELEASE_SMOOTHING_RATE = 14;
/** East-west turning is not divided by less than this cosine, so a drag near a pole does not spin the globe. */
const MIN_COS_LATITUDE = 0.35;

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));
const wrapDeg = (value: number): number => ((((value + 180) % 360) + 360) % 360) - 180;

/**
 * The room the window has to turn north and south from home over a
 * latitude, as the least and greatest turn: the camera and the ground it
 * looks at both stay short of the poles.
 */
export function latitudeRoom(observerLatitudeDeg: number): readonly [min: number, max: number] {
  const offsets = windowOffsets(STOP_ONE_VIEW);
  const low = Math.min(offsets.position.latitudeDeg, offsets.target.latitudeDeg);
  const high = Math.max(offsets.position.latitudeDeg, offsets.target.latitudeDeg);
  return [
    Math.min(0, -FOLLOW.poleLatitudeDeg - (observerLatitudeDeg + low)),
    Math.max(0, FOLLOW.poleLatitudeDeg - (observerLatitudeDeg + high)),
  ];
}

/**
 * The view after the window has been turned by a number of degrees. North
 * and south stop at the room; east and west go round.
 */
export function turned(
  view: ViewState,
  latitudeDeg: number,
  longitudeDeg: number,
  observerLatitudeDeg: number,
): ViewState {
  const [min, max] = latitudeRoom(observerLatitudeDeg);
  return {
    turnedLatitudeDeg: clamp(view.turnedLatitudeDeg + latitudeDeg, min, max),
    turnedLongitudeDeg: wrapDeg(view.turnedLongitudeDeg + longitudeDeg),
    follow: null,
  };
}

/**
 * Degrees of turn for one CSS pixel of drag: what one pixel spans at the
 * ground the camera looks at. `heightPx` is the picture's height.
 */
export function degreesPerPixel(pose: CameraPose, heightPx: number): number {
  const distance = Math.hypot(
    pose.position[0] - pose.target[0],
    pose.position[1] - pose.target[1],
    pose.position[2] - pose.target[2],
  );
  return (pose.fovDeg / Math.max(1, heightPx)) * Math.max(0.2, distance);
}

/**
 * The turn a drag of (`dxPx`, `dyPx`) asks for, in degrees north and east.
 * The ground follows the pointer: dragging right turns the window west,
 * dragging down turns it north. North stays up.
 */
export function dragTurn(
  dxPx: number,
  dyPx: number,
  degPerPx: number,
  latitudeDeg: number,
): { readonly latitudeDeg: number; readonly longitudeDeg: number } {
  const cos = Math.max(MIN_COS_LATITUDE, Math.cos((latitudeDeg * Math.PI) / 180));
  return { latitudeDeg: dyPx * degPerPx, longitudeDeg: (-dxPx * degPerPx) / cos };
}

/** A turning speed in degrees a second, north and east. */
export interface TurnRate {
  readonly latitudeDegS: number;
  readonly longitudeDegS: number;
}

/** The speed after `dtS` seconds of coasting, or `null` once the globe rests. */
export function coasted(rate: TurnRate, dtS: number): TurnRate | null {
  const keep = Math.exp(-COAST_RATE * dtS);
  const next = {
    latitudeDegS: rate.latitudeDegS * keep,
    longitudeDegS: rate.longitudeDegS * keep,
  };
  return Math.hypot(next.latitudeDegS, next.longitudeDegS) < COAST_STOPS_DEG_S ? null : next;
}

/**
 * The view a followed object is handed back to when a drag takes over: the
 * window over the same ground, so the picture does not jump.
 */
export function releasedFollow(
  view: ViewState,
  observerLatitudeDeg: number,
  observerLongitudeDeg: number,
): ViewState {
  if (view.follow === null) return view;
  const [min, max] = latitudeRoom(observerLatitudeDeg);
  return {
    turnedLatitudeDeg: clamp(view.follow.latitudeDeg - observerLatitudeDeg, min, max),
    turnedLongitudeDeg: wrapDeg(view.follow.longitudeDeg - observerLongitudeDeg),
    follow: null,
  };
}

const at = (latitudeDeg: number, longitudeDeg: number, heightKm: number): Triple =>
  sceneFromGeodetic(
    clamp(latitudeDeg, -FOLLOW.poleLatitudeDeg, FOLLOW.poleLatitudeDeg),
    longitudeDeg,
    heightKm,
  );

/**
 * The pose the dashboard wants: the first screen's window over the
 * observer, turned by the view; or, following an object, the same window
 * kept over the ground under it. For a low object that is the home window
 * moved there. For a high one the camera stays further out than the object
 * and stands straight above it, and its view narrows so the Earth still
 * fills the picture: seen from the side, a satellite far out would not
 * appear over the ground it is over. `aspect` is the picture's width over
 * its height. `home` is the window at home and `shift` how far the picture is
 * moved: the first screen's window and the dashboard's shift on a desk, the
 * tall window with no shift on a phone.
 */
export function dashboardPose(
  observerLatitudeDeg: number,
  observerLongitudeDeg: number,
  view: ViewState,
  aspect: number,
  home: WindowView = STOP_ONE_VIEW,
  shift: { readonly x: number; readonly y: number } = DASHBOARD_SHIFT,
): CameraPose {
  const offsets = windowOffsets(home);
  const base = { up: [0, 1, 0] as Triple, shiftX: shift.x, shiftY: shift.y };
  if (view.follow === null) {
    const latitude = observerLatitudeDeg + view.turnedLatitudeDeg;
    const longitude = observerLongitudeDeg + view.turnedLongitudeDeg;
    return {
      ...base,
      position: at(
        latitude + offsets.position.latitudeDeg,
        longitude + offsets.position.longitudeDeg,
        offsets.position.heightKm,
      ),
      target: at(
        latitude + offsets.target.latitudeDeg,
        longitude + offsets.target.longitudeDeg,
        offsets.target.heightKm,
      ),
      fovDeg: home.fovDeg,
    };
  }
  const followed = view.follow;
  const homeDistance = 1 + offsets.position.heightKm / SCENE_UNIT_KM;
  const distance = Math.max(homeDistance, followed.radius + FOLLOW.clearance);
  // How far to the side of the object the camera stands, as a share of the home window's own
  // offsets: all of it for a low object, next to none for a high one.
  const side = Math.min(
    1,
    ((homeDistance / distance) ** 6 * (distance - followed.radius)) / (homeDistance - 1),
  );
  const disc = 2 * Math.asin(1 / distance);
  const fitDeg =
    (Math.max(
      disc / FOLLOW.earthHeightShare,
      2 * Math.atan(Math.tan(disc / FOLLOW.earthWidthShare / 2) / Math.max(0.1, aspect)),
    ) *
      180) /
    Math.PI;
  return {
    ...base,
    position: at(
      followed.latitudeDeg + offsets.position.latitudeDeg * side,
      followed.longitudeDeg + offsets.position.longitudeDeg * side,
      (distance - 1) * SCENE_UNIT_KM,
    ),
    target: at(
      followed.latitudeDeg + offsets.target.latitudeDeg * side,
      followed.longitudeDeg + offsets.target.longitudeDeg * side,
      offsets.target.heightKm + (followed.radius - 1) * SCENE_UNIT_KM * 0.5 * (1 - side),
    ),
    fovDeg: Math.max(FOLLOW.minFovDeg, Math.min(home.fovDeg, fitDeg)),
  };
}

/** Two poses nearer than this, in Earth radii and in degrees of view, are the same pose. */
const SAME_POSE = 1e-5;

/**
 * The shown pose a step of `dtS` seconds nearer the wanted one: quickly at
 * first, slowly in arriving, round the Earth and never through it. `rate` is
 * `GLIDE_RATE` or, under a dragging pointer, `DRAG_FOLLOW_RATE`. With
 * `cut` (a visitor who asked for reduced motion) the wanted pose is taken at
 * once.
 */
export function glided(
  shown: CameraPose,
  wanted: CameraPose,
  rate: number,
  dtS: number,
  cut: boolean,
): CameraPose {
  if (cut) return wanted;
  const next = blendPoses(shown, wanted, 1 - Math.exp(-rate * Math.max(0, dtS)));
  const off =
    Math.abs(next.position[0] - wanted.position[0]) +
    Math.abs(next.position[1] - wanted.position[1]) +
    Math.abs(next.position[2] - wanted.position[2]) +
    Math.abs(next.target[0] - wanted.target[0]) +
    Math.abs(next.target[1] - wanted.target[1]) +
    Math.abs(next.target[2] - wanted.target[2]) +
    Math.abs(next.fovDeg - wanted.fovDeg);
  return off < SAME_POSE ? wanted : next;
}
