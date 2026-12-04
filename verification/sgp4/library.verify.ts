/**
 * Preconditions of the orbit-model verification. This file does not verify the
 * orbit model: it checks that the pinned library is the one the notices name
 * and that it can take an element set in the published CSV form, which is the
 * path the site uses. The published verification cases are added beside it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { json2satrec, propagate, type OMMJsonObject } from 'satellite.js';
import { describe, expect, it } from 'vitest';
import { ELEMENT_SET_COLUMNS } from '../../src/core/types.ts';

const root = resolve(import.meta.dirname, '../..');

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(resolve(root, path), 'utf8'));
}

describe('the orbit library', () => {
  it('is installed at the version pinned in package.json', () => {
    const wanted = (readJson('package.json') as { dependencies: Record<string, string> })
      .dependencies['satellite.js'];
    const installed = (readJson('node_modules/satellite.js/package.json') as { version: string })
      .version;
    expect(wanted).toMatch(/^\d+\.\d+\.\d+$/);
    expect(installed).toBe(wanted);
  });

  it('reads the first element set of the snapshot and places the object', () => {
    const [header, first] = readFileSync(resolve(root, 'data/snapshot/elements.csv'), 'utf8').split(
      /\r?\n/,
    );
    expect(header).toBe(ELEMENT_SET_COLUMNS.join(','));

    const values = (first ?? '').split(',');
    expect(values).toHaveLength(ELEMENT_SET_COLUMNS.length);
    const row = Object.fromEntries(ELEMENT_SET_COLUMNS.map((name, i) => [name, values[i]]));

    const record = json2satrec(row as unknown as OMMJsonObject);
    const epoch = new Date(`${String(row['EPOCH'])}Z`);
    const state = propagate(record, epoch);

    expect(state).not.toBeNull();
    const position = state?.position;
    expect(position).toBeDefined();
    if (position) {
      const radiusKm = Math.hypot(position.x, position.y, position.z);
      // Any Earth orbit lies between the surface and far beyond the Moon's distance.
      expect(radiusKm).toBeGreaterThan(6378);
      expect(radiusKm).toBeLessThan(1_000_000);
    }
  });
});
