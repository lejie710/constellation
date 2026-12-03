import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SnapshotMeta } from '../core/snapshot.ts';
import { parseHistoryCsv } from './history-csv.ts';

const HEADER =
  'year,through_date,payloads_in_earth_orbit,rocket_bodies_in_earth_orbit,payloads_launched,rocket_bodies_launched';
const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');

describe('reading history.csv', () => {
  it('adds payloads and rocket bodies in orbit for each year', () => {
    const history = parseHistoryCsv(
      `${HEADER}\n1957,1957-12-31,2,0,2,1\n1958,1958-12-31,5,1,8,2\n1959,1959-06-30,9,4,3,3\n`,
    );
    expect(history.firstYear).toBe(1957);
    expect(history.lastYear).toBe(1959);
    expect(history.inOrbit).toEqual([2, 6, 13]);
    expect(history.lastThroughDate).toBe('1959-06-30');
  });

  it('refuses another header, a short row, a broken count and a missing year', () => {
    expect(() => parseHistoryCsv('year,count\n1957,2\n1958,3\n')).toThrow(/must begin with/);
    expect(() => parseHistoryCsv(`${HEADER}\n1957,1957-12-31,2,0,2\n1958,1958-12-31,5,1,8,2\n`)).toThrow(
      /six fields/,
    );
    expect(() =>
      parseHistoryCsv(`${HEADER}\n1957,1957-12-31,2.5,0,2,1\n1958,1958-12-31,5,1,8,2\n`),
    ).toThrow(/whole number/);
    expect(() =>
      parseHistoryCsv(`${HEADER}\n1957,1957-12-31,2,0,2,1\n1959,1959-12-31,5,1,8,2\n`),
    ).toThrow(/does not follow/);
    expect(() => parseHistoryCsv(`${HEADER}\n1957,1957-12-31,2,0,2,1\n`)).toThrow(/two years/);
  });

  it('reads the snapshot’s file: every year from the first launch to the catalogue’s last', () => {
    const meta = JSON.parse(readFileSync(resolve(SNAPSHOT, 'meta.json'), 'utf8')) as SnapshotMeta;
    const history = parseHistoryCsv(readFileSync(resolve(SNAPSHOT, 'history.csv'), 'utf8'));
    expect(history.firstYear).toBe(Number(meta.catalogue_dates.first_launch.slice(0, 4)));
    expect(history.lastYear).toBe(Number(meta.catalogue_dates.last_launch.slice(0, 4)));
    expect(history.inOrbit).toHaveLength(history.lastYear - history.firstYear + 1);
    // The last year's count is today's: every payload and rocket body in Earth orbit.
    const byClass = meta.counts.in_earth_orbit_by_class;
    expect(history.inOrbit[history.inOrbit.length - 1]).toBe(
      byClass.payload_working +
        byClass.payload_not_working +
        byClass.payload_status_not_recorded +
        byClass.rocket_body,
    );
  });
});
