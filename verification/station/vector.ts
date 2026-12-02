/** Small vector helpers for positions and velocities held as {x, y, z}. */
import type { Vector3 } from '../../src/core/types.ts';

export function subtract(a: Vector3, b: Vector3): Vector3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function dot(a: Vector3, b: Vector3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a: Vector3, b: Vector3): Vector3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function length(a: Vector3): number {
  return Math.hypot(a.x, a.y, a.z);
}

export function unit(a: Vector3): Vector3 {
  const size = length(a);
  if (!(size > 0)) throw new Error('a zero vector has no direction');
  return { x: a.x / size, y: a.y / size, z: a.z / size };
}
