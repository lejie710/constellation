import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SnapshotMeta } from '../core/snapshot.ts';
import { OBJECT_CLASSES } from '../core/types.ts';
import { classesByObject, classOfCode, parseDrawnCsv } from './drawn-csv.ts';

const HEADER = 'norad_cat_id,object_class,operator,launch_year';
const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');

describe('reading drawn.csv', () => {
  it('reads each column into an array, one entry per row', () => {
    const drawn = parseDrawnCsv(
      `${HEADER}\n12,rocket_body,,1959\n25544,payload_working,,1998\n44714,payload_working,Starlink,2019\n`,
    );
    expect([...drawn.noradIds]).toEqual([12, 25544, 44714]);
    expect([...drawn.classCodes].map(classOfCode)).toEqual([
      'rocket_body',
      'payload_working',
      'payload_working',
    ]);
    expect([...drawn.launchYears]).toEqual([1959, 1998, 2019]);
    expect(drawn.operators).toEqual(['', '', 'Starlink']);
  });

  it('keeps a comma inside an operator name', () => {
    const drawn = parseDrawnCsv(`${HEADER}\n7,debris,"A, B",2001\n`);
    expect(drawn.operators).toEqual(['A, B']);
    expect([...drawn.launchYears]).toEqual([2001]);
  });

  it('undoes the doubled quotes of a quoted operator name', () => {
    const drawn = parseDrawnCsv(`${HEADER}\n7,debris,"A ""B"", C",2001\n`);
    expect(drawn.operators).toEqual(['A "B", C']);
  });

  it('refuses a row of three fields, which would otherwise lose its operator', () => {
    expect(() => parseDrawnCsv(`${HEADER}\n25544,payload_working,1998\n`)).toThrow(
      /line 2 does not have four fields/,
    );
  });

  it('refuses a file whose header is not the contract', () => {
    expect(() => parseDrawnCsv('norad_cat_id,object_class\n12,debris\n')).toThrow(/must begin with/);
  });

  it('refuses a row with too few fields, a number that is not one, and an unknown class', () => {
    expect(() => parseDrawnCsv(`${HEADER}\n12,debris\n`)).toThrow(/line 2/);
    expect(() => parseDrawnCsv(`${HEADER}\n12,debris,,1959\nx,debris,,1959\n`)).toThrow(/line 3/);
    expect(() => parseDrawnCsv(`${HEADER}\n12,debris,,59\n`)).toThrow(/whole number/);
    expect(() => parseDrawnCsv(`${HEADER}\n12,satellite,,1959\n`)).toThrow(/class/);
  });

  it('reads the shipped file: every drawn object, with the classes the manifest counts', () => {
    const drawn = parseDrawnCsv(readFileSync(resolve(SNAPSHOT, 'drawn.csv'), 'utf8'));
    const meta = JSON.parse(readFileSync(resolve(SNAPSHOT, 'meta.json'), 'utf8')) as SnapshotMeta;
    expect(drawn.noradIds).toHaveLength(meta.counts.drawn);
    const counted = OBJECT_CLASSES.map(() => 0);
    for (const code of drawn.classCodes) counted[code] = (counted[code] ?? 0) + 1;
    OBJECT_CLASSES.forEach((name, code) => {
      expect(counted[code]).toBe(meta.counts.drawn_by_class[name]);
    });
  });
});

describe('matching the rows to the worker’s objects', () => {
  const drawn = parseDrawnCsv(
    `${HEADER}\n12,rocket_body,,1959\n16,debris,,1958\n47,payload_working,,1960\n`,
  );

  it('goes by catalogue number, not by position', () => {
    const matched = classesByObject(Uint32Array.of(47, 12), drawn, 5);
    expect([...matched.classCodes].map(classOfCode)).toEqual(['payload_working', 'rocket_body']);
    expect(matched.missing).toBe(0);
  });

  it('counts an object the file has no row for, and gives it the fallback', () => {
    const matched = classesByObject(Uint32Array.of(12, 99), drawn, 4);
    expect([...matched.classCodes]).toEqual([3, 4]);
    expect(matched.missing).toBe(1);
  });
});
