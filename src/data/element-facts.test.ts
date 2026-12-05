import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ELEMENT_COLUMNS_SEPARATOR,
  SNAPSHOT_FILES,
  type SnapshotMeta,
  type SnapshotOutput,
} from '../core/snapshot.ts';
import { parseElementsCsv } from '../orbit/elements-csv.ts';
import { checkElementFiles, elementFacts } from './element-facts.ts';

interface Row {
  readonly name: string;
  readonly id: string;
  readonly motion: string;
}
const fields = (values: readonly string[]): string => values.join(ELEMENT_COLUMNS_SEPARATOR);
/** The first file of some rows, with only the columns this reader uses. */
const orbitFile = (rows: readonly Row[]): string =>
  [
    'MEAN_MOTION,NORAD_CAT_ID',
    fields(rows.map((row) => row.motion)),
    fields(rows.map((row) => row.id)),
    '',
  ].join('\n');
/** The second file of the same rows. */
const otherFile = (rows: readonly Row[]): string =>
  [
    'OBJECT_NAME,OBJECT_ID',
    fields(rows.map((row) => row.name)),
    fields(rows.map(() => '0')),
    '',
  ].join('\n');

const ROWS: readonly Row[] = [
  { name: 'ISS (ZARYA)', id: '25544', motion: '15.5' },
  { name: 'MEASAT 3D', id: '52904', motion: '1.0027' },
  { name: 'A, B', id: '7', motion: '2' },
];

describe('names and periods of the worker’s objects', () => {
  it('are matched by catalogue number, in the worker’s order', () => {
    const facts = elementFacts(
      orbitFile(ROWS),
      otherFile(ROWS),
      new Uint32Array([52904, 7, 25544]),
    );
    expect(facts.names).toEqual(['MEASAT 3D', 'A, B', 'ISS (ZARYA)']);
    expect(facts.periodMinutes[0]).toBeCloseTo(1440 / 1.0027, 9);
    expect(facts.periodMinutes[1]).toBe(720);
    expect(facts.periodMinutes[2]).toBeCloseTo(1440 / 15.5, 9);
  });

  it('leave an object the file has no row for without a name or a period', () => {
    const facts = elementFacts(orbitFile(ROWS), otherFile(ROWS), new Uint32Array([99]));
    expect(facts.names).toEqual(['']);
    expect(facts.periodMinutes[0]).toBeNaN();
  });

  it('take the first row of a catalogue number, as the worker does', () => {
    const twice: readonly Row[] = [
      { name: 'FIRST', id: '5', motion: '10' },
      { name: 'SECOND', id: '5', motion: '12' },
    ];
    expect(elementFacts(orbitFile(twice), otherFile(twice), new Uint32Array([5])).names).toEqual([
      'FIRST',
    ]);
  });

  it('refuse a text without the columns', () => {
    expect(() => elementFacts('A,B\n1\n2\n', otherFile(ROWS), new Uint32Array([1]))).toThrow();
    expect(() => elementFacts(orbitFile(ROWS), 'A,B\n1\n2\n', new Uint32Array([1]))).toThrow();
  });

  it('refuse two files that do not hold the same rows, so no name goes to another object', () => {
    expect(() =>
      elementFacts(orbitFile(ROWS), otherFile(ROWS.slice(1)), new Uint32Array([7])),
    ).toThrow(/same rows/);
  });

  it('give every object of the snapshot the name elements.csv gives it', () => {
    const folder = resolve(import.meta.dirname, '../../data/snapshot');
    const read = (name: string): string => readFileSync(resolve(folder, name), 'utf8');
    const rows = parseElementsCsv(read(SNAPSHOT_FILES.elements)).rows;
    const ids = Uint32Array.from(rows, (row) => Number(row.NORAD_CAT_ID));
    const facts = elementFacts(
      read(SNAPSHOT_FILES.elementOrbit),
      read(SNAPSHOT_FILES.elementOther),
      ids,
    );
    expect(facts.names.length).toBeGreaterThan(20_000);
    expect(facts.names).toEqual(rows.map((row) => row.OBJECT_NAME));
  });
});

describe('the two element files, before a name is read', () => {
  /** A manifest's entries for the two files, as the pipeline would list these texts. */
  const listed = (orbit: string, other: string): Record<string, SnapshotOutput> => {
    const entry = (text: string): SnapshotOutput => ({
      bytes: Buffer.byteLength(text),
      rows: ROWS.length,
      sha256: createHash('sha256').update(text).digest('hex'),
    });
    return {
      [SNAPSHOT_FILES.elementOrbit]: entry(orbit),
      [SNAPSHOT_FILES.elementOther]: entry(other),
    };
  };
  const outputs = listed(orbitFile(ROWS), otherFile(ROWS));

  it('pass when both are the files the manifest lists', async () => {
    await expect(
      checkElementFiles(orbitFile(ROWS), otherFile(ROWS), outputs),
    ).resolves.toBeUndefined();
  });

  it('are refused when the names are another snapshot’s, although the rows are as many', async () => {
    const reordered = [ROWS[1], ROWS[0], ROWS[2]] as readonly Row[];
    // Read alone, the two texts would give the first object the second one's name.
    expect(
      elementFacts(orbitFile(ROWS), otherFile(reordered), new Uint32Array([25544])).names,
    ).toEqual(['MEASAT 3D']);
    await expect(
      checkElementFiles(orbitFile(ROWS), otherFile(reordered), outputs),
    ).rejects.toThrow(/elements\.other\.txt is not the file the manifest lists/);
  });

  it('are refused when the first file is another snapshot’s', async () => {
    const moved = ROWS.map((row) => ({ ...row, motion: '3' }));
    await expect(checkElementFiles(orbitFile(moved), otherFile(ROWS), outputs)).rejects.toThrow(
      /elements\.orbit\.txt is not the file the manifest lists/,
    );
  });

  it('are refused when they do not hold the same rows, or lack a column, or are not listed', async () => {
    await expect(
      checkElementFiles(orbitFile(ROWS), otherFile(ROWS.slice(1)), outputs),
    ).rejects.toThrow(/same rows/);
    await expect(checkElementFiles(orbitFile(ROWS), 'A,B\n1\n2\n', outputs)).rejects.toThrow(
      /no column OBJECT_NAME/,
    );
    await expect(checkElementFiles(orbitFile(ROWS), otherFile(ROWS), {})).rejects.toThrow(
      /does not list/,
    );
  });

  it('pass for the snapshot as the pipeline wrote it', async () => {
    const folder = resolve(import.meta.dirname, '../../data/snapshot');
    const read = (name: string): string => readFileSync(resolve(folder, name), 'utf8');
    const meta = JSON.parse(read(SNAPSHOT_FILES.meta)) as SnapshotMeta;
    await expect(
      checkElementFiles(
        read(SNAPSHOT_FILES.elementOrbit),
        read(SNAPSHOT_FILES.elementOther),
        meta.outputs,
      ),
    ).resolves.toBeUndefined();
  });
});
