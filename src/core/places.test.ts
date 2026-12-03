import { describe, expect, it } from 'vitest';
import { coordinateWords, placeAt, placeWords, readPlaceGrid } from './places.ts';
import type { PlaceGridFile } from './snapshot.ts';

/** A grid of 4 rows by 8 columns, 45 degrees a cell: land in the north-east, sea across the south. */
const FILE: PlaceGridFile = {
  cell_degrees: 45,
  columns: 8,
  rows: 4,
  names: ['', 'Northland', 'Wide Sea'],
  kinds: ['', 'country', 'marine'],
  row_runs: ['0 0', '0 0 4 1 6 0', '0 2', '0 2 7 0'],
};

describe('the place under a point', () => {
  const grid = readPlaceGrid(FILE);

  it('is the name of the cell the point falls in', () => {
    expect(placeAt(grid, 20, 10)).toEqual({ name: 'Northland', kind: 'country' });
    expect(placeAt(grid, 20, 89)).toEqual({ name: 'Northland', kind: 'country' });
    expect(placeAt(grid, -20, -100)).toEqual({ name: 'Wide Sea', kind: 'marine' });
  });

  it('is nothing where the grid names no place', () => {
    expect(placeAt(grid, 80, 0)).toBeNull();
    expect(placeAt(grid, 20, -10)).toBeNull();
    expect(placeAt(grid, 20, 91)).toBeNull();
    expect(placeAt(grid, -80, 170)).toBeNull();
  });

  it('takes the run that begins at or before the column, at both ends of a row', () => {
    expect(placeAt(grid, -80, -180)).toEqual({ name: 'Wide Sea', kind: 'marine' });
    expect(placeAt(grid, -80, 134.9)).toEqual({ name: 'Wide Sea', kind: 'marine' });
    expect(placeAt(grid, -80, 135.1)).toBeNull();
  });

  it('wraps a longitude and keeps the poles in the grid', () => {
    expect(placeAt(grid, 20, 370)).toEqual({ name: 'Northland', kind: 'country' });
    expect(placeAt(grid, -20, 180)).toEqual({ name: 'Wide Sea', kind: 'marine' });
    expect(placeAt(grid, -90, 0)).toEqual({ name: 'Wide Sea', kind: 'marine' });
    expect(placeAt(grid, 90, 0)).toBeNull();
  });

  it('is nothing for a point that is not on the Earth', () => {
    expect(placeAt(grid, NaN, 0)).toBeNull();
    expect(placeAt(grid, 0, Infinity)).toBeNull();
    expect(placeAt(grid, 91, 0)).toBeNull();
  });

  it('refuses a file that is not a grid of the agreed form', () => {
    expect(() => readPlaceGrid({ ...FILE, rows: 5 })).toThrow();
    expect(() => readPlaceGrid({ ...FILE, row_runs: ['0 0', '1 1', '0 2', '0 2'] })).toThrow();
    expect(() => readPlaceGrid({ ...FILE, row_runs: ['0 0', '0 x', '0 2', '0 2'] })).toThrow();
    expect(() => readPlaceGrid({ ...FILE, kinds: [''] })).toThrow();
  });
});

describe('a place in words', () => {
  const sea = (name: string): string => placeWords({ name, kind: 'marine' });
  const land = (name: string): string => placeWords({ name, kind: 'country' });

  it('keeps the name as the source writes it', () => {
    expect(land('Malaysia')).toBe('Malaysia');
    expect(sea('Hudson Bay')).toBe('Hudson Bay');
    expect(sea('Río de la Plata')).toBe('Río de la Plata');
  });

  it('adds the article where English wants it', () => {
    expect(sea('Andaman Sea')).toBe('the Andaman Sea');
    expect(sea('Strait of Malacca')).toBe('the Strait of Malacca');
    expect(sea('Gulf of Mexico')).toBe('the Gulf of Mexico');
    expect(land('United Kingdom')).toBe('the United Kingdom');
    expect(land('Philippines')).toBe('the Philippines');
    expect(land('United States of America')).toBe('the United States of America');
    expect(land('Ivory Coast')).toBe('the Ivory Coast');
  });

  it('does not add it where the patterns would be wrong', () => {
    expect(sea('Cook Inlet')).toBe('Cook Inlet');
    expect(land('South Georgia and the Islands')).toBe('South Georgia and the Islands');
    expect(land('France')).toBe('France');
  });

  it('sets a name written in capitals like the others', () => {
    expect(sea('INDIAN OCEAN')).toBe('the Indian Ocean');
    expect(sea('SOUTHERN OCEAN')).toBe('the Southern Ocean');
  });

  it('keeps an article the name brings, in lower case', () => {
    expect(land('The Bahamas')).toBe('the Bahamas');
  });

  it('writes a point without a place as latitude and longitude', () => {
    expect(coordinateWords(-10.12, 142.44)).toBe('10.1° S, 142.4° E');
    expect(coordinateWords(51.5, -0.13)).toBe('51.5° N, 0.1° W');
  });
});
