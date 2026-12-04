/**
 * The refresh on the files the snapshot was built from. A browser that
 * fetched exactly the three raw files of `data/raw/celestrak/` must end with
 * exactly the objects of the snapshot: the page's statement of the duplicate
 * rule and its join are held to what the pipeline wrote, row for row.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkElementFile,
  elementsCsvOf,
  keepOnePerObject,
  type FetchedRow,
} from '../../src/core/refresh.ts';
import type { SnapshotAccounting } from '../../src/core/snapshot.ts';
import { runRefresh } from '../../src/data/live-refresh.ts';
import type { OrbitResponse } from '../../src/orbit/protocol.ts';
import { OrbitSession } from '../../src/orbit/session.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');
const accounting = JSON.parse(read('data/snapshot/accounting.json')) as SnapshotAccounting;
const rawFiles = accounting.inputs.map((input) => read(input.path));
const snapshotRows = accounting.inputs.map((input) => input.rows_read);
const snapshotElements = read('data/snapshot/elements.csv');
const rowsOfRule = (id: string) => accounting.rules.find((rule) => rule.id === id)?.rows ?? -1;

function checkedFiles(): FetchedRow[][] {
  return rawFiles.map((text, i) => {
    const file = checkElementFile(text, snapshotRows[i] ?? 0);
    if (!file.ok) throw new Error(file.reason);
    return [...file.rows];
  });
}

describe('the refresh, given the snapshot’s own raw files', () => {
  it('accepts each file and reads the rows the pipeline read', () => {
    expect(checkedFiles().map((rows) => rows.length)).toEqual(snapshotRows);
  });

  it('merges exactly the copies the pipeline’s duplicate rule merged', () => {
    const one = keepOnePerObject(checkedFiles());
    expect(one.rowsRead).toBe(accounting.rows_read);
    expect(one.merged).toBe(rowsOfRule('duplicate'));
  });

  it('keeps, for every object of the snapshot, the very line the pipeline kept', () => {
    const one = keepOnePerObject(checkedFiles());
    const drawn = new Set(
      snapshotElements
        .split('\n')
        .slice(1)
        .filter((line) => line !== '')
        .map((line) => Number(line.split(',')[11])),
    );
    expect(drawn.size).toBe(accounting.rows_kept);
    expect(elementsCsvOf(one.kept.filter((row) => drawn.has(row.noradId)))).toBe(snapshotElements);
  });

  it('draws every object of the snapshot and counts the rest as the pipeline’s rules did', async () => {
    const outcome = await runRefresh({
      now: () => Date.UTC(2026, 11, 1, 2, 0, 0),
      exchange: (next) => {
        next(null);
        return Promise.resolve(null);
      },
      write: () => Promise.resolve(),
      snapshotRows,
      snapshotAtMs: 0,
      fetchText: (url) =>
        Promise.resolve({
          status: 200,
          text: rawFiles[
            ['GROUP=active', 'NAME=DEB', 'NAME=R%2FB'].findIndex((part) => url.includes(part))
          ] as string,
        }),
    });
    if (outcome.kind !== 'fetched') throw new Error(JSON.stringify(outcome));
    const session = new OrbitSession();
    session.handle({ type: 'load', elementsCsv: snapshotElements });
    const reply = session.handle({ type: 'reload', elementsCsv: outcome.elementsCsv });
    const reloaded = reply?.response as Extract<OrbitResponse, { type: 'reloaded' }>;
    expect(reloaded.type).toBe('reloaded');
    // What the pipeline dropped after the duplicate rule is what the page cannot classify.
    const droppedByCatalogue =
      rowsOfRule('not_in_catalogue') +
      rowsOfRule('decayed') +
      rowsOfRule('docked') +
      rowsOfRule('not_in_earth_orbit');
    expect(reloaded.counts).toEqual({
      inData: accounting.rows_kept + droppedByCatalogue,
      drawn: accounting.rows_kept,
      unusable: 0,
      notInSnapshot: droppedByCatalogue,
      withdrawn: 0,
    });
  });
});
