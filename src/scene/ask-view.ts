/**
 * The view of the questions' globe once a visitor has turned it: how far the
 * whole Earth stands turned from its own place, as plain numbers.
 *
 * The questions' camera looks at the Earth's centre from `ASK_VIEW`'s
 * distance, so a drag turns the Earth under it. The camera stays as clear of
 * the poles as `askPose` keeps it, and the way back is a glide, or a cut with
 * reduced motion.
 */
import { ASK_POLE_LATITUDE_DEG, type CameraPose } from './camera-pose.ts';
import { ASK_VIEW } from './constants.ts';
import { AWAY_FROM_HOME_DEG } from './dashboard-view.ts';

/** Degrees the questions' Earth has been turned north and east of its own place. */
export interface AskTurn {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
}

export const ASK_HOME: AskTurn = { latitudeDeg: 0, longitudeDeg: 0 };

/** How fast the questions' Earth turns home, as a rate per second. */
export const ASK_HOME_RATE = 3.2;
/** Nearer home than this, in degrees, the way back is complete. */
export const ASK_HOME_REACHED_DEG = 0.02;

const wrapDeg = (value: number): number => ((((value + 180) % 360) + 360) % 360) - 180;

/** True when the view is far enough from its own place for the way back to be offered. */
export function askIsAway(turn: AskTurn): boolean {
  return (
    Math.abs(turn.latitudeDeg) > AWAY_FROM_HOME_DEG ||
    Math.abs(turn.longitudeDeg) > AWAY_FROM_HOME_DEG
  );
}

/**
 * The view turned on by a drag. The camera's latitude, which is the
 * observer's plus `ASK_VIEW`'s plus the turn, stays within the poles' limit.
 */
export function askTurned(
  turn: AskTurn,
  latitudeDeg: number,
  longitudeDeg: number,
  observerLatitudeDeg: number,
): AskTurn {
  const base = observerLatitudeDeg + ASK_VIEW.latitudeDeg;
  return {
    latitudeDeg: Math.max(
      Math.min(0, -ASK_POLE_LATITUDE_DEG - base),
      Math.min(Math.max(0, ASK_POLE_LATITUDE_DEG - base), turn.latitudeDeg + latitudeDeg),
    ),
    longitudeDeg: wrapDeg(turn.longitudeDeg + longitudeDeg),
  };
}

/** The view one frame nearer home; exactly home once near enough, and at once when `cut`. */
export function askHomed(turn: AskTurn, dtS: number, cut: boolean): AskTurn {
  const keep = cut ? 0 : Math.exp(-ASK_HOME_RATE * Math.max(0, dtS));
  const next = { latitudeDeg: turn.latitudeDeg * keep, longitudeDeg: turn.longitudeDeg * keep };
  return Math.abs(next.latitudeDeg) < ASK_HOME_REACHED_DEG &&
    Math.abs(next.longitudeDeg) < ASK_HOME_REACHED_DEG
    ? ASK_HOME
    : next;
}

/**
 * Degrees the Earth turns under one CSS pixel of drag: the picture's degrees
 * per pixel at the camera's height above the ground, so the ground follows
 * the pointer.
 */
export function askDegreesPerPixel(pose: CameraPose, heightPx: number): number {
  const fromCentre = Math.hypot(pose.position[0], pose.position[1], pose.position[2]);
  return (pose.fovDeg / Math.max(1, heightPx)) * Math.max(0.2, fromCentre - 1);
}
