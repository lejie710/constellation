import { describe, expect, it } from 'vitest';
import {
  ecefToGeodetic,
  geodeticToEcef,
  WGS84_ECCENTRICITY_SQUARED,
  WGS84_SEMI_MAJOR_AXIS_KM,
  WGS84_SEMI_MINOR_AXIS_KM,
} from './geodesy.ts';

describe('the WGS 84 ellipsoid', () => {
  it('has the derived values the standard prints', () => {
    // NIMA TR8350.2, table 3.3: semi-minor axis 6 356 752.3142 m, e squared 6.694 379 990 14 x 10^-3.
    expect(WGS84_SEMI_MINOR_AXIS_KM).toBeCloseTo(6356.7523142, 7);
    expect(WGS84_ECCENTRICITY_SQUARED).toBeCloseTo(6.69437999014e-3, 13);
  });
});

describe('geodeticToEcef', () => {
  it('puts latitude 0 longitude 0 on the x axis and longitude 90 east on the y axis', () => {
    const origin = geodeticToEcef(0, 0, 0);
    expect(origin.x).toBeCloseTo(WGS84_SEMI_MAJOR_AXIS_KM, 9);
    expect(origin.y).toBeCloseTo(0, 9);
    expect(origin.z).toBeCloseTo(0, 9);
    const east = geodeticToEcef(0, 90, 0);
    expect(east.x).toBeCloseTo(0, 9);
    expect(east.y).toBeCloseTo(WGS84_SEMI_MAJOR_AXIS_KM, 9);
  });

  it('puts the north pole on the z axis at the polar radius, and height straight up', () => {
    const pole = geodeticToEcef(90, 0, 0);
    expect(Math.hypot(pole.x, pole.y)).toBeLessThan(1e-9);
    expect(pole.z).toBeCloseTo(WGS84_SEMI_MINOR_AXIS_KM, 9);
    expect(geodeticToEcef(90, 0, 2).z).toBeCloseTo(WGS84_SEMI_MINOR_AXIS_KM + 2, 9);
    expect(geodeticToEcef(-90, 0, 0).z).toBeCloseTo(-WGS84_SEMI_MINOR_AXIS_KM, 9);
  });

  it('puts west longitudes at negative y and south latitudes at negative z', () => {
    expect(geodeticToEcef(0, -90, 0).y).toBeLessThan(0);
    expect(geodeticToEcef(-45, 0, 0).z).toBeLessThan(0);
  });
});

describe('ecefToGeodetic', () => {
  it('returns to the place it came from within a millimetre, at every height the page meets', () => {
    let worstKm = 0;
    for (const latitude of [-90, -89.999, -60, -5.4141, 0, 5.4141, 45, 80, 89.999, 90]) {
      for (const longitude of [-179.9, -100.3288, 0, 100.3288, 180]) {
        for (const height of [-0.4, 0, 8.8, 400, 2000, 20_200, 35_786, 400_000]) {
          const p = geodeticToEcef(latitude, longitude, height);
          const back = ecefToGeodetic(p.x, p.y, p.z);
          const q = geodeticToEcef(back.latitudeDeg, back.longitudeDeg, back.heightKm);
          worstKm = Math.max(worstKm, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
          expect(back.heightKm).toBeCloseTo(height, 6);
          expect(back.latitudeDeg).toBeCloseTo(latitude, 8);
        }
      }
    }
    expect(worstKm).toBeLessThan(1e-6);
  });

  it('measures height from the ellipsoid, not from a sphere', () => {
    // Over a pole the surface is 21.385 km nearer the centre than at the equator.
    expect(ecefToGeodetic(0, 0, WGS84_SEMI_MAJOR_AXIS_KM).heightKm).toBeCloseTo(
      WGS84_SEMI_MAJOR_AXIS_KM - WGS84_SEMI_MINOR_AXIS_KM,
      9,
    );
    expect(ecefToGeodetic(WGS84_SEMI_MAJOR_AXIS_KM, 0, 0).heightKm).toBeCloseTo(0, 9);
  });

  it('gives a longitude from -180 to 180', () => {
    expect(ecefToGeodetic(-7000, -1, 0).longitudeDeg).toBeLessThan(-179);
    expect(ecefToGeodetic(-7000, 1, 0).longitudeDeg).toBeGreaterThan(179);
  });
});
