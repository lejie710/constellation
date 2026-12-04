/**
 * The dashboard's data as the pipeline actually wrote it: the four shortcuts
 * are objects of the snapshot, and the city list and the place grid are read
 * by the site's own readers and answer for places whose answer is known.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nearestCity, parseCitiesCsv } from '../../src/core/cities.ts';
import { SHORTCUTS, STATION_NORAD_ID } from '../../src/core/dashboard-words.ts';
import { DEFAULT_OBSERVER } from '../../src/core/observer-geometry.ts';
import { placeAt, placeWords, readPlaceGrid } from '../../src/core/places.ts';
import { SNAPSHOT_FILES, type PlaceGridFile, type SnapshotMeta } from '../../src/core/snapshot.ts';
import { parseDrawnCsv } from '../../src/data/drawn-csv.ts';
import { OBJECT_CLASSES } from '../../src/core/types.ts';

const snapshot = (name: string): string =>
  readFileSync(resolve(import.meta.dirname, '../../data/snapshot', name), 'utf8');

describe('the four shortcuts in the snapshot', () => {
  const names = new Map<number, string>();
  for (const line of snapshot(SNAPSHOT_FILES.elements).split('\n').slice(1)) {
    const fields = line.split(',');
    // The catalogue number is the twelfth field; a name with a comma would be quoted and is none of these four.
    if (fields.length === 17) names.set(Number(fields[11]), fields[0] ?? '');
  }
  const drawn = parseDrawnCsv(snapshot(SNAPSHOT_FILES.drawn));
  const rowOf = new Map<number, number>(Array.from(drawn.noradIds, (id, row) => [id, row]));

  it('are drawn objects with the names the catalogue gives them', () => {
    expect(SHORTCUTS.map((shortcut) => names.get(shortcut.noradId))).toEqual([
      'ISS (ZARYA)',
      'CSS (TIANHE)',
      'HST',
      'MEASAT 3D',
    ]);
  });

  it('are working satellites by the catalogue, launched in the years the sentences say', () => {
    for (const shortcut of SHORTCUTS) {
      const row = rowOf.get(shortcut.noradId);
      expect(row, String(shortcut.noradId)).toBeDefined();
      expect(OBJECT_CLASSES[drawn.classCodes[row ?? -1] ?? -1]).toBe('payload_working');
    }
    expect(
      SHORTCUTS.map((shortcut) => drawn.launchYears[rowOf.get(shortcut.noradId) ?? -1]),
    ).toEqual([1998, 2021, 1990, 2022]);
  });

  it('has the space station of the fourth note as its first', () => {
    expect(SHORTCUTS[0]?.noradId).toBe(STATION_NORAD_ID);
  });
});

describe('the city list as shipped', () => {
  const cities = parseCitiesCsv(snapshot(SNAPSHOT_FILES.cities));
  const meta = JSON.parse(snapshot(SNAPSHOT_FILES.meta)) as SnapshotMeta;

  it('has the rows the manifest counts, largest first', () => {
    expect(cities).toHaveLength(meta.outputs[SNAPSHOT_FILES.cities]?.rows ?? -1);
    for (let i = 1; i < cities.length; i++) {
      expect(cities[i]?.population ?? 0).toBeLessThanOrEqual(cities[i - 1]?.population ?? 0);
    }
  });

  it('finds a sensible city for places whose city is known', () => {
    expect(nearestCity(cities, 51.5074, -0.1278)?.city.name).toBe('London');
    expect(nearestCity(cities, -23.5505, -46.6333)?.city.name).toBe('São Paulo');
    expect(nearestCity(cities, 35.6762, 139.6503)?.city.name).toBe('Tokyo');
    const home = nearestCity(cities, DEFAULT_OBSERVER.latitudeDeg, DEFAULT_OBSERVER.longitudeDeg);
    expect(home?.city.country).toBe('Malaysia');
    expect(home?.distanceKm).toBeLessThan(50);
  });
});

describe('the place grid as shipped', () => {
  const file = JSON.parse(snapshot(SNAPSHOT_FILES.places)) as PlaceGridFile;
  const grid = readPlaceGrid(file);
  const meta = JSON.parse(snapshot(SNAPSHOT_FILES.meta)) as SnapshotMeta;
  const over = (latitudeDeg: number, longitudeDeg: number): string => {
    const place = placeAt(grid, latitudeDeg, longitudeDeg);
    return place === null ? '' : placeWords(place);
  };

  it('is a tenth of a degree a cell over the whole Earth, with the runs the manifest counts', () => {
    expect([grid.rows, grid.columns, grid.cellDeg]).toEqual([1800, 3600, 0.1]);
    expect(grid.runs.length / 2).toBe(meta.outputs[SNAPSHOT_FILES.places]?.rows);
    expect(meta.geography_inputs).toHaveLength(3);
  });

  it('names the country or the sea under places whose answer is known', () => {
    expect(over(51.5074, -0.1278)).toBe('the United Kingdom');
    expect(over(-23.5505, -46.6333)).toBe('Brazil');
    expect(over(3.139, 101.6869)).toBe('Malaysia');
    expect(over(10, 95)).toBe('the Andaman Sea');
    expect(over(0, 90)).toBe('the Indian Ocean');
    expect(over(0, -30)).toBe('the South Atlantic Ocean');
    expect(over(-85, 0)).toBe('Antarctica');
  });

  it('gives every name of the grid words that keep the name whole', () => {
    for (let id = 1; id < grid.names.length; id++) {
      const name = grid.names[id] ?? '';
      const kind = grid.kinds[id];
      if (kind !== 'country' && kind !== 'marine') throw new Error(`kind of ${name}`);
      const words = placeWords({ name, kind });
      expect(words.toLowerCase().endsWith(name.toLowerCase().replace(/^the /, ''))).toBe(true);
    }
  });
});
