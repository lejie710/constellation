import { describe, expect, it } from 'vitest';
import { groundDistanceKm, nearestCity, parseCitiesCsv } from './cities.ts';

const TEXT = [
  'name,country,latitude,longitude,population',
  'London,United Kingdom,51.4999,-0.1167,8567000',
  'São Paulo,Brazil,-23.5587,-46.6250,18845000',
  '"Washington, D.C.",United States of America,38.8995,-77.0094,4338000',
  'George Town,Malaysia,5.4136,100.3294,2500000',
  '',
].join('\n');

describe('the list of cities', () => {
  it('is read row by row, a quoted name keeping its comma', () => {
    const cities = parseCitiesCsv(TEXT);
    expect(cities).toHaveLength(4);
    expect(cities[2]).toEqual({
      name: 'Washington, D.C.',
      country: 'United States of America',
      latitudeDeg: 38.8995,
      longitudeDeg: -77.0094,
      population: 4338000,
    });
  });

  it('refuses another header and a row that is not a city', () => {
    expect(() => parseCitiesCsv('name,lat\nX,1\n')).toThrow();
    expect(() =>
      parseCitiesCsv('name,country,latitude,longitude,population\nX,Y,north,2,3\n'),
    ).toThrow();
    expect(() => parseCitiesCsv('name,country,latitude,longitude,population\nX,Y,1,2\n')).toThrow();
  });
});

describe('the distance between two places on the ground', () => {
  it('is a quarter of the way round between the equator and a pole', () => {
    expect(groundDistanceKm(0, 0, 90, 0)).toBeCloseTo((Math.PI / 2) * 6371.0088, 6);
  });

  it('is nothing from a place to itself and the same both ways', () => {
    expect(groundDistanceKm(5.4, 100.3, 5.4, 100.3)).toBe(0);
    expect(groundDistanceKm(51.5, -0.1, -23.5, -46.6)).toBeCloseTo(
      groundDistanceKm(-23.5, -46.6, 51.5, -0.1),
      9,
    );
  });

  it('is about 9,470 km from London to São Paulo', () => {
    expect(groundDistanceKm(51.4999, -0.1167, -23.5587, -46.625)).toBeGreaterThan(9400);
    expect(groundDistanceKm(51.4999, -0.1167, -23.5587, -46.625)).toBeLessThan(9550);
  });

  it('crosses the line where east meets west the short way', () => {
    expect(groundDistanceKm(0, 179.5, 0, -179.5)).toBeCloseTo((Math.PI / 180) * 6371.0088, 6);
  });
});

describe('the nearest city', () => {
  const cities = parseCitiesCsv(TEXT);

  it('is the one the least distance away', () => {
    expect(nearestCity(cities, 51.5074, -0.1278)?.city.name).toBe('London');
    expect(nearestCity(cities, -23.55, -46.63)?.city.name).toBe('São Paulo');
    expect(nearestCity(cities, 5.4141, 100.3288)?.city.name).toBe('George Town');
  });

  it('comes with its distance', () => {
    const found = nearestCity(cities, 51.5074, -0.1278);
    expect(found?.distanceKm).toBeGreaterThan(0.5);
    expect(found?.distanceKm).toBeLessThan(2);
  });

  it('is the earlier of two equally near, and nothing for an empty list', () => {
    const twins = parseCitiesCsv(
      'name,country,latitude,longitude,population\nFirst,X,0.0000,10.0000,9\nSecond,X,0.0000,-10.0000,8\n',
    );
    expect(nearestCity(twins, 0, 0)?.city.name).toBe('First');
    expect(nearestCity([], 0, 0)).toBeNull();
  });
});
