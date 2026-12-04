import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ELEMENT_ORBIT_COLUMNS, SNAPSHOT_FILES } from '../core/snapshot.ts';
import { ELEMENT_SET_COLUMNS } from '../core/types.ts';
import { TEST_INSTANT_MS } from '../../tests/unit/orbit-fixtures.ts';
import { csvFromElementColumns, readElementColumns } from './element-columns.ts';
import { propagateTeme } from './propagate.ts';
import { loadElements, OrbitSession } from './session.ts';

const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');
const read = (name: string): string => readFileSync(resolve(SNAPSHOT, name), 'utf8');
const US = '\u001f';
const HEADER = ELEMENT_SET_COLUMNS.join(',');
/** A CSV line of the seventeen columns with only the named ones filled in. */
const line = (fields: Readonly<Record<string, string>>): string =>
  ELEMENT_SET_COLUMNS.map((name) => fields[name] ?? '').join(',');
const inOrbitFile = (name: string): boolean =>
  (ELEMENT_ORBIT_COLUMNS as readonly string[]).includes(name);

describe('element sets written column by column', () => {
  it('rebuild the shipped CSV character for character from the two files together', () => {
    const orbit = read(SNAPSHOT_FILES.elementOrbit);
    const other = read(SNAPSHOT_FILES.elementOther);
    expect(csvFromElementColumns(orbit, other)).toBe(read(SNAPSHOT_FILES.elements));
    // Which of the two is named first changes nothing.
    expect(csvFromElementColumns(other, orbit)).toBe(read(SNAPSHOT_FILES.elements));
  });

  it('are two files that share no column and hold every column between them', () => {
    const orbit = readElementColumns(read(SNAPSHOT_FILES.elementOrbit));
    const other = readElementColumns(read(SNAPSHOT_FILES.elementOther));
    expect(orbit.names).toEqual(ELEMENT_SET_COLUMNS.filter(inOrbitFile));
    expect(other.names).toEqual(ELEMENT_SET_COLUMNS.filter((name) => !inOrbitFile(name)));
    expect(orbit.names).not.toContain('OBJECT_NAME');
    expect(other.rows).toBe(orbit.rows);
  });

  it('are read row by row from the columns', () => {
    expect(csvFromElementColumns(`NORAD_CAT_ID,BSTAR\n1${US}2${US}3\nA${US}B${US}C\n`)).toBe(
      [
        HEADER,
        line({ NORAD_CAT_ID: '1', BSTAR: 'A' }),
        line({ NORAD_CAT_ID: '2', BSTAR: 'B' }),
        line({ NORAD_CAT_ID: '3', BSTAR: 'C' }),
        '',
      ].join('\n'),
    );
  });

  it('leave a column no file holds empty in every row', () => {
    expect(csvFromElementColumns(`NORAD_CAT_ID\n7${US}8\n`)).toBe(
      [HEADER, line({ NORAD_CAT_ID: '7' }), line({ NORAD_CAT_ID: '8' }), ''].join('\n'),
    );
  });

  it('quote a field with a comma or a quote the way the CSV does', () => {
    expect(
      csvFromElementColumns(`NORAD_CAT_ID\n1${US}2\n`, `OBJECT_NAME\nBETA, GAMMA${US}SAY "HI"\n`),
    ).toBe(
      [
        HEADER,
        line({ OBJECT_NAME: '"BETA, GAMMA"', NORAD_CAT_ID: '1' }),
        line({ OBJECT_NAME: '"SAY ""HI"""', NORAD_CAT_ID: '2' }),
        '',
      ].join('\n'),
    );
  });

  it('of no rows give the header alone', () => {
    expect(csvFromElementColumns('NORAD_CAT_ID,BSTAR\n\n\n')).toBe(`${HEADER}\n`);
  });

  it('refuse a file that is not of the form', () => {
    expect(() => csvFromElementColumns(`EPOCH,BSTAR\n1${US}2\n3${US}4`)).toThrow(
      /end with a newline/,
    );
    expect(() => csvFromElementColumns(`EPOCH,BSTAR\n1${US}2\n`)).toThrow(/must have 3 lines/);
    expect(() => csvFromElementColumns(`EPOCH,BSTAR\n1${US}2\n3\n`)).toThrow(/same length/);
  });

  it('refuse a column that is not of an element set, a column held twice and files of different rows', () => {
    expect(() => csvFromElementColumns(`id\n1${US}2\n`)).toThrow(/not a column of an element set/);
    expect(() => csvFromElementColumns(`EPOCH\n1${US}2\n`, `EPOCH\n1${US}2\n`)).toThrow(
      /held twice/,
    );
    expect(() => csvFromElementColumns(`EPOCH\n1${US}2\n`, `BSTAR\n1${US}2${US}3\n`)).toThrow(
      /the same rows/,
    );
  });
});

describe('the worker’s logic, given the first column-by-column file alone', () => {
  it('loads the same objects as from the CSV', () => {
    const fromCsv = new OrbitSession().handle({
      type: 'load',
      elementsCsv: read(SNAPSHOT_FILES.elements),
    });
    const fromColumns = new OrbitSession().handle({
      type: 'loadColumns',
      elementColumns: read(SNAPSHOT_FILES.elementOrbit),
    });
    expect(fromColumns?.response.type).toBe('loaded');
    expect(fromColumns?.response).toEqual(fromCsv?.response);
  });

  it('builds the same records and places every object at the same numbers, bit for bit', () => {
    const fromCsv = loadElements(read(SNAPSHOT_FILES.elements));
    const fromOrbit = loadElements(csvFromElementColumns(read(SNAPSHOT_FILES.elementOrbit)));
    expect(fromOrbit.records.length).toBe(fromCsv.records.length);
    expect(fromOrbit.records.length).toBeGreaterThan(20_000);
    expect(fromOrbit.rejected).toEqual(fromCsv.rejected);
    expect(fromOrbit.malformedLines).toEqual(fromCsv.malformedLines);
    /** The eight bytes of each number, so that two zeros of different sign differ. */
    const bits = (values: readonly number[]): string =>
      Buffer.from(Float64Array.from(values).buffer).toString('hex');
    /** A value written out with every number as its eight bytes. */
    const written = (value: unknown): string =>
      JSON.stringify(value, (_, field: unknown) =>
        typeof field === 'number' ? bits([field]) : field,
      );
    let placed = 0;
    let different = 0;
    for (let i = 0; i < fromCsv.records.length; i++) {
      const a = fromCsv.records[i];
      const b = fromOrbit.records[i];
      if (a === undefined || b === undefined) throw new Error('a record is missing');
      const stateA = propagateTeme(a, TEST_INSTANT_MS);
      const stateB = propagateTeme(b, TEST_INSTANT_MS);
      if (stateA.ok) placed++;
      if (
        a.noradId !== b.noradId ||
        bits([a.epochMs, a.meanMotionRevPerDay]) !== bits([b.epochMs, b.meanMotionRevPerDay]) ||
        // The model's own state, every field of it: nothing of a record comes from a column
        // the first file does not hold.
        written(a.satrec) !== written(b.satrec) ||
        written(stateA) !== written(stateB)
      ) {
        different++;
      }
    }
    expect(placed).toBeGreaterThan(20_000);
    expect(different).toBe(0);
  });

  it('answers a frame with the same bytes as from the CSV', () => {
    const answer = (session: OrbitSession): string[] => {
      const reply = session.handle({ type: 'frame', timeMs: TEST_INSTANT_MS });
      return (reply?.transfer ?? []).map((buffer) => Buffer.from(buffer).toString('base64'));
    };
    const csv = new OrbitSession();
    csv.handle({ type: 'load', elementsCsv: read(SNAPSHOT_FILES.elements) });
    const columns = new OrbitSession();
    columns.handle({ type: 'loadColumns', elementColumns: read(SNAPSHOT_FILES.elementOrbit) });
    const fromColumns = answer(columns);
    expect(fromColumns.length).toBeGreaterThan(0);
    expect(fromColumns).toEqual(answer(csv));
  });

  it('answers a file that is not of the form with an error, not an exception', () => {
    const reply = new OrbitSession().handle({ type: 'loadColumns', elementColumns: 'nonsense' });
    expect(reply?.response.type).toBe('error');
  });
});
