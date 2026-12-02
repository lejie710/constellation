/**
 * From a place in the scene to a point of the window, for the labels pinned
 * to the picture and for counting what the picture shows. The matrices are
 * built here from a camera pose with the same formulas the drawing library
 * uses, so a label lands on the pixel where the canvas draws its place.
 *
 * Matrices are sixteen numbers in column order, as WebGL takes them.
 */
import type { CameraPose, Triple } from './camera-pose.ts';
import { CAMERA_FAR, CAMERA_NEAR } from './constants.ts';

export type Matrix4 = Float64Array;

/** A point of the window in CSS pixels, and whether a label may be shown there. */
export interface ScreenPoint {
  x: number;
  y: number;
  /** False when the place is outside the picture, behind the camera or behind the Earth. */
  visible: boolean;
}

/**
 * The radius, squared and in Earth radii, inside which a line of sight counts
 * as passing through the Earth. A little under 1, so a place on the ground
 * is not hidden by the ground it stands on.
 */
export const EARTH_SHADOW_RADIUS_SQUARED = 0.998;

const cross = (a: Triple, b: Triple): Triple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Triple, b: Triple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Triple): Triple => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};

/** The matrix that takes the scene into the camera's own frame. */
export function viewMatrix(pose: CameraPose): Matrix4 {
  const eye = pose.position;
  const back = unit([eye[0] - pose.target[0], eye[1] - pose.target[1], eye[2] - pose.target[2]]);
  const right = unit(cross(pose.up, back));
  const up = cross(back, right);
  const m = new Float64Array(16);
  m[0] = right[0];
  m[1] = up[0];
  m[2] = back[0];
  m[4] = right[1];
  m[5] = up[1];
  m[6] = back[1];
  m[8] = right[2];
  m[9] = up[2];
  m[10] = back[2];
  m[12] = -dot(right, eye);
  m[13] = -dot(up, eye);
  m[14] = -dot(back, eye);
  m[15] = 1;
  return m;
}

/** The perspective matrix for a vertical field of view and a width over height. */
export function projectionMatrix(fovDeg: number, aspect: number): Matrix4 {
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  const m = new Float64Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (CAMERA_FAR + CAMERA_NEAR) / (CAMERA_NEAR - CAMERA_FAR);
  m[11] = -1;
  m[14] = (2 * CAMERA_FAR * CAMERA_NEAR) / (CAMERA_NEAR - CAMERA_FAR);
  return m;
}

/** The product `a * b` of two matrices. */
export function multiply(a: Matrix4, b: Matrix4): Matrix4 {
  const m = new Float64Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (a[k * 4 + row] ?? 0) * (b[column * 4 + k] ?? 0);
      m[column * 4 + row] = sum;
    }
  }
  return m;
}

/** What `projectPoint` needs to know about the picture. */
export interface Projector {
  /** Projection times view. */
  readonly matrix: Matrix4;
  readonly cameraPosition: Triple;
  /** Size of the picture in CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** The picture's shift right and down, in CSS pixels. */
  readonly shiftXPx: number;
  readonly shiftYPx: number;
}

/** The projector of a pose in a picture of a given size. */
export function projectorFor(pose: CameraPose, width: number, height: number): Projector {
  return {
    matrix: multiply(projectionMatrix(pose.fovDeg, width / Math.max(1, height)), viewMatrix(pose)),
    cameraPosition: pose.position,
    width,
    height,
    shiftXPx: pose.shiftX * width,
    shiftYPx: pose.shiftY * height,
  };
}

/** True when the straight line from the camera to a place passes through the Earth. */
export function hiddenByEarth(camera: Triple, x: number, y: number, z: number): boolean {
  const dx = x - camera[0];
  const dy = y - camera[1];
  const dz = z - camera[2];
  const lengthSquared = dx * dx + dy * dy + dz * dz;
  if (lengthSquared === 0) return false;
  // The point of the line of sight nearest the Earth's centre.
  const along = Math.max(
    0,
    Math.min(1, -(camera[0] * dx + camera[1] * dy + camera[2] * dz) / lengthSquared),
  );
  const cx = camera[0] + dx * along;
  const cy = camera[1] + dy * along;
  const cz = camera[2] + dz * along;
  return cx * cx + cy * cy + cz * cz < EARTH_SHADOW_RADIUS_SQUARED && along < 0.999;
}

/**
 * Where a place of the scene falls in the window. Writes into `out` and
 * returns it, so that projecting thousands of places allocates nothing.
 */
export function projectPoint(
  projector: Projector,
  x: number,
  y: number,
  z: number,
  out: ScreenPoint,
): ScreenPoint {
  const m = projector.matrix;
  const cx = (m[0] ?? 0) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0);
  const cy = (m[1] ?? 0) * x + (m[5] ?? 0) * y + (m[9] ?? 0) * z + (m[13] ?? 0);
  const cz = (m[2] ?? 0) * x + (m[6] ?? 0) * y + (m[10] ?? 0) * z + (m[14] ?? 0);
  const cw = (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 0);
  if (!(cw > 0)) {
    out.x = Number.NaN;
    out.y = Number.NaN;
    out.visible = false;
    return out;
  }
  const nz = cz / cw;
  out.x = ((cx / cw) * 0.5 + 0.5) * projector.width + projector.shiftXPx;
  out.y = ((-cy / cw) * 0.5 + 0.5) * projector.height + projector.shiftYPx;
  out.visible =
    nz > -1 &&
    nz < 1 &&
    out.x >= 0 &&
    out.x <= projector.width &&
    out.y >= 0 &&
    out.y <= projector.height &&
    !hiddenByEarth(projector.cameraPosition, x, y, z);
  return out;
}

/**
 * The place a given distance along a compass bearing from another, on a
 * sphere: where the label of the horizon ring is pinned. Angles in degrees.
 */
export function destination(
  latitudeDeg: number,
  longitudeDeg: number,
  bearingDeg: number,
  arcDeg: number,
): { latitudeDeg: number; longitudeDeg: number } {
  const rad = Math.PI / 180;
  const lat = latitudeDeg * rad;
  const arc = arcDeg * rad;
  const bearing = bearingDeg * rad;
  const lat2 = Math.asin(
    Math.sin(lat) * Math.cos(arc) + Math.cos(lat) * Math.sin(arc) * Math.cos(bearing),
  );
  const lon2 =
    longitudeDeg * rad +
    Math.atan2(
      Math.sin(bearing) * Math.sin(arc) * Math.cos(lat),
      Math.cos(arc) - Math.sin(lat) * Math.sin(lat2),
    );
  return { latitudeDeg: lat2 / rad, longitudeDeg: lon2 / rad };
}
