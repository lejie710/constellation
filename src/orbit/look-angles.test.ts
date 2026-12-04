/**
 * The observer's sky against the orbit library's own look-angle function, on
 * real objects of the snapshot. `src/core/observer-geometry.test.ts` checks
 * the geometry on points whose direction is known; this file checks it on
 * satellites, from several places and from a height, against code that was
 * written by someone else.
 */
import { degreesToRadians, ecfToLookAngles } from 'satellite.js';
import { describe, expect, it } from 'vitest';
import { DEFAULT_OBSERVER, lookAngles, observerFrame } from '../core/observer-geometry.ts';
import type { Observer } from '../core/types.ts';
import { snapshotElementsCsv, TEST_INSTANT_MS } from '../../tests/unit/orbit-fixtures.ts';
import { propagateEcef } from './propagate.ts';
import { loadElements } from './session.ts';

const records = loadElements(snapshotElementsCsv()).records;

const OBSERVERS: readonly (Observer & { readonly name: string })[] = [
  { name: 'the default observer', ...DEFAULT_OBSERVER },
  { name: 'the default place, 5 km up', ...DEFAULT_OBSERVER, heightKm: 5 },
  { name: 'a southern place', latitudeDeg: -33.9, longitudeDeg: 18.4, heightKm: 0 },
  { name: 'a western place, 2 km up', latitudeDeg: 40.7, longitudeDeg: -74, heightKm: 2 },
  { name: 'near the date line', latitudeDeg: -17.7, longitudeDeg: 179.9, heightKm: 0 },
  { name: 'far north', latitudeDeg: 78.2, longitudeDeg: 15.6, heightKm: 0 },
];

/** The short way round between two compass directions, in degrees. */
function azimuthDifferenceDeg(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

describe('lookAngles on real objects, against the orbit library', () => {
  // Every 250th object of the snapshot: more than a hundred, in every kind of orbit.
  const sample = records.filter((_, i) => i % 250 === 0);

  it('has a sample worth the name', () => {
    expect(sample.length).toBeGreaterThan(100);
  });

  for (const observer of OBSERVERS) {
    it(`agrees on elevation, azimuth and range from ${observer.name}`, () => {
      const frame = observerFrame(observer);
      const libraryObserver = {
        latitude: degreesToRadians(observer.latitudeDeg),
        longitude: degreesToRadians(observer.longitudeDeg),
        height: observer.heightKm,
      };
      let compared = 0;
      for (const record of sample) {
        const state = propagateEcef(record, TEST_INSTANT_MS);
        if (!state.ok) continue;
        const { x, y, z } = state.position;
        const mine = lookAngles(frame, x, y, z);
        const theirs = ecfToLookAngles(libraryObserver, { x, y, z });
        const theirElevationDeg = (theirs.elevation * 180) / Math.PI;
        const theirAzimuthDeg = (theirs.azimuth * 180) / Math.PI;
        expect(Math.abs(mine.elevationDeg - theirElevationDeg)).toBeLessThan(1e-6);
        expect(Math.abs(mine.rangeKm - theirs.rangeSat)).toBeLessThan(1e-6);
        // Straight overhead the azimuth is not defined; nothing in the sample is that close.
        expect(Math.abs(mine.elevationDeg)).toBeLessThan(89.9);
        expect(azimuthDifferenceDeg(mine.azimuthDeg, theirAzimuthDeg)).toBeLessThan(1e-5);
        compared += 1;
      }
      expect(compared).toBeGreaterThan(100);
    });
  }
});
