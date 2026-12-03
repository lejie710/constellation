/**
 * Camera poses as plain numbers: where the camera stands, what it looks at,
 * and how one pose is blended into another. No drawing library is used here,
 * so every pose the page shows can be computed and tested without a canvas.
 *
 * The scene frame: one unit is one Earth radius, the Earth does not turn, and
 * Earth-fixed kilometres (x, y, z) become scene (x, z, -y) / radius, so the
 * north pole is +Y.
 */
import { geodeticToEcef } from '../core/geodesy.ts';
import { DEFAULT_OBSERVER } from '../core/observer-geometry.ts';
import {
  ASK_VIEW,
  HISTORY_TRAVEL,
  OPENING,
  SCENE_UNIT_KM,
  WHOLE_EARTH_FLOAT,
  WHOLE_EARTH_VIEW,
  type CameraStep,
  type ViewPoint,
  type WindowView,
} from './constants.ts';

/** Three numbers: x, y, z in the scene frame. */
export type Triple = readonly [number, number, number];

/** Everything the camera needs for one picture. */
export interface CameraPose {
  /** Where the camera stands, in Earth radii. */
  readonly position: Triple;
  /** The point it looks at. */
  readonly target: Triple;
  /** Which way is up in the picture; a unit vector. */
  readonly up: Triple;
  /** Vertical field of view in degrees. */
  readonly fovDeg: number;
  /** The picture moved right and down by these shares of its width and height. */
  readonly shiftX: number;
  readonly shiftY: number;
}

const NORTH: Triple = [0, 1, 0];

/** Earth-fixed kilometres to the scene frame. */
export function sceneFromEcefKm(x: number, y: number, z: number): Triple {
  return [x / SCENE_UNIT_KM, z / SCENE_UNIT_KM, -y / SCENE_UNIT_KM];
}

/** A place given by latitude, longitude and height, in the scene frame. */
export function sceneFromGeodetic(
  latitudeDeg: number,
  longitudeDeg: number,
  heightKm: number,
): Triple {
  const p = geodeticToEcef(latitudeDeg, longitudeDeg, heightKm);
  return sceneFromEcefKm(p.x, p.y, p.z);
}

const scenePoint = (p: ViewPoint, heightFactor = 1): Triple =>
  sceneFromGeodetic(p.latitudeDeg, p.longitudeDeg, p.heightKm * heightFactor);

/**
 * The pose of a window in orbit. `heightFactor` multiplies the camera's
 * height above the ground: 1 is the view as designed, more is further out.
 */
export function windowPose(view: WindowView, heightFactor = 1): CameraPose {
  return {
    position: scenePoint(view.position, heightFactor),
    target: scenePoint(view.target),
    up: NORTH,
    fovDeg: view.fovDeg,
    shiftX: 0,
    shiftY: 0,
  };
}

/** No camera and no ground it looks at goes nearer a pole than this latitude, in degrees. */
const WINDOW_POLE_LATITUDE_DEG = 85;

/**
 * A window's view as offsets from the page's own place: how far north and
 * east of the observer the camera stands and looks. The first screen's view
 * is settled as a view of Penang; over any other observer the same window is
 * these offsets from that observer.
 */
export function windowOffsets(view: WindowView): WindowView {
  const from = (p: ViewPoint): ViewPoint => ({
    latitudeDeg: p.latitudeDeg - DEFAULT_OBSERVER.latitudeDeg,
    longitudeDeg: p.longitudeDeg - DEFAULT_OBSERVER.longitudeDeg,
    heightKm: p.heightKm,
  });
  return { position: from(view.position), target: from(view.target), fovDeg: view.fovDeg };
}

/**
 * The same window over another observer. Over the page's own place it is
 * the view itself, to the last digit.
 */
export function windowViewOver(
  view: WindowView,
  latitudeDeg: number,
  longitudeDeg: number,
): WindowView {
  if (
    latitudeDeg === DEFAULT_OBSERVER.latitudeDeg &&
    longitudeDeg === DEFAULT_OBSERVER.longitudeDeg
  ) {
    return view;
  }
  const offsets = windowOffsets(view);
  const over = (p: ViewPoint): ViewPoint => ({
    latitudeDeg: Math.max(
      -WINDOW_POLE_LATITUDE_DEG,
      Math.min(WINDOW_POLE_LATITUDE_DEG, latitudeDeg + p.latitudeDeg),
    ),
    longitudeDeg: longitudeDeg + p.longitudeDeg,
    heightKm: p.heightKm,
  });
  return { position: over(offsets.position), target: over(offsets.target), fovDeg: view.fovDeg };
}

/**
 * The pose of a camera straight above a place, `distance` Earth radii from
 * the Earth's centre, looking at the centre: the whole Earth.
 */
export function abovePose(
  latitudeDeg: number,
  longitudeDeg: number,
  distance: number,
  fovDeg: number,
  shiftX = 0,
  shiftY = 0,
): CameraPose {
  const lat = (latitudeDeg * Math.PI) / 180;
  const lon = (longitudeDeg * Math.PI) / 180;
  return {
    position: [
      Math.cos(lat) * Math.cos(lon) * distance,
      Math.sin(lat) * distance,
      -Math.cos(lat) * Math.sin(lon) * distance,
    ],
    target: [0, 0, 0],
    up: NORTH,
    fovDeg,
    shiftX,
    shiftY,
  };
}

/**
 * The whole-Earth pose of the story: above the observer, moved on by the
 * third stop's steps and floating a little about that point.
 *
 * `shares` says how far the camera has gone along each step of
 * `HISTORY_TRAVEL`, 0 to 1; the steps add up. `floatShare` is how much of the
 * float is applied, 0 to 1 (none for a visitor who asked for reduced motion),
 * and `seconds` is the clock the float runs on.
 */
export function wholeEarthPose(
  latitudeDeg: number,
  longitudeDeg: number,
  shares: { readonly leave: number; readonly dial: number; readonly turn: number },
  floatShare: number,
  seconds: number,
): CameraPose {
  const step = (of: keyof CameraStep): number =>
    HISTORY_TRAVEL.leave[of] * shares.leave +
    HISTORY_TRAVEL.dial[of] * shares.dial +
    HISTORY_TRAVEL.turn[of] * shares.turn;
  const float = (degrees: number, periodS: number): number =>
    floatShare * degrees * Math.sin((2 * Math.PI * seconds) / periodS);
  return abovePose(
    latitudeDeg +
      step('latitudeDeg') +
      float(WHOLE_EARTH_FLOAT.latitudeDeg, WHOLE_EARTH_FLOAT.latitudePeriodS),
    longitudeDeg +
      step('longitudeDeg') +
      float(WHOLE_EARTH_FLOAT.longitudeDeg, WHOLE_EARTH_FLOAT.longitudePeriodS),
    WHOLE_EARTH_VIEW.distance + step('distance'),
    WHOLE_EARTH_VIEW.fovDeg,
    WHOLE_EARTH_VIEW.shiftX,
  );
}

/**
 * The whole Earth of "Ask the catalogue": `ASK_VIEW`'s offsets from the
 * observer, floating like the story's whole Earth. The camera stays clear of
 * the poles.
 */
export function askPose(
  latitudeDeg: number,
  longitudeDeg: number,
  floatShare: number,
  seconds: number,
): CameraPose {
  const float = (degrees: number, periodS: number): number =>
    floatShare * degrees * Math.sin((2 * Math.PI * seconds) / periodS);
  const latitude =
    latitudeDeg +
    ASK_VIEW.latitudeDeg +
    float(WHOLE_EARTH_FLOAT.latitudeDeg, WHOLE_EARTH_FLOAT.latitudePeriodS);
  return abovePose(
    Math.max(-ASK_POLE_LATITUDE_DEG, Math.min(ASK_POLE_LATITUDE_DEG, latitude)),
    longitudeDeg +
      ASK_VIEW.longitudeDeg +
      float(WHOLE_EARTH_FLOAT.longitudeDeg, WHOLE_EARTH_FLOAT.longitudePeriodS),
    ASK_VIEW.distance,
    ASK_VIEW.fovDeg,
    ASK_VIEW.shiftX,
  );
}

/** The camera of "Ask the catalogue" stands no nearer a pole than this latitude, in degrees. */
export const ASK_POLE_LATITUDE_DEG = 80;

/**
 * The height factor of the opening move, `elapsedS` seconds after the picture
 * first appeared: from `OPENING.startFactor` down to 1, quickly at first and
 * long in settling, and exactly 1 from `OPENING.seconds` on. With reduced
 * motion there is no move: the factor is 1 at once.
 */
export function openingHeightFactor(elapsedS: number, reducedMotion: boolean): number {
  if (reducedMotion) return 1;
  const t = Math.min(1, Math.max(0, elapsedS / OPENING.seconds));
  return OPENING.startFactor + (1 - OPENING.startFactor) * (1 - (1 - t) ** OPENING.easePower);
}

const length = (v: Triple): number => Math.hypot(v[0], v[1], v[2]);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixTriple = (a: Triple, b: Triple, t: number): Triple => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const normalised = (v: Triple): Triple => {
  const n = length(v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};

/**
 * The pose a share `t` of the way from `a` to `b`, 0 to 1. The camera
 * travels round the Earth, not through it: its direction from the centre is
 * blended and its distance is blended on a logarithmic scale, so a move from
 * near the ground to far out does not rush at its start. The target, the up
 * direction, the field of view and the shifts are blended in a straight line.
 */
export function blendPoses(a: CameraPose, b: CameraPose, t: number): CameraPose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const distance = Math.exp(mix(Math.log(length(a.position)), Math.log(length(b.position)), t));
  const direction = normalised(mixTriple(normalised(a.position), normalised(b.position), t));
  return {
    position: [direction[0] * distance, direction[1] * distance, direction[2] * distance],
    target: mixTriple(a.target, b.target, t),
    up: normalised(mixTriple(a.up, b.up, t)),
    fovDeg: mix(a.fovDeg, b.fovDeg, t),
    shiftX: mix(a.shiftX, b.shiftX, t),
    shiftY: mix(a.shiftY, b.shiftY, t),
  };
}

/**
 * A whole-Earth pose fitted to a place in a tall frame: the camera keeps its
 * direction from the Earth's centre and its field of view, and stands as far
 * out as makes the Earth's disc `diameterPx` across in a picture `heightPx`
 * high; the picture is moved up or down so that the disc's centre is at
 * `centreYPx`, and not sideways at all. The camera must be looking at the
 * Earth's centre.
 */
export function fittedPose(
  pose: CameraPose,
  centreYPx: number,
  diameterPx: number,
  heightPx: number,
): CameraPose {
  const halfFov = (pose.fovDeg * Math.PI) / 360;
  // The disc's edge is seen at the angle whose sine is one over the distance.
  const edge = Math.atan((Math.max(1, diameterPx) / Math.max(1, heightPx)) * Math.tan(halfFov));
  const distance = 1 / Math.sin(edge);
  const direction = normalised(pose.position);
  return {
    ...pose,
    position: [direction[0] * distance, direction[1] * distance, direction[2] * distance],
    shiftX: 0,
    shiftY: (centreYPx - heightPx / 2) / Math.max(1, heightPx),
  };
}
