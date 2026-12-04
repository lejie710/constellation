import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SNAPSHOT_FILES } from '../core/snapshot.ts';
import { csvFromElementColumns } from './element-columns.ts';
import { OrbitSession } from './session.ts';

const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');
const read = (name: string): string => readFileSync(resolve(SNAPSHOT, name), 'utf8');
const US = '\u001f';

describe('element sets written column by column', () => {
  it('rebuild the shipped CSV character for character', () => {
    expect(csvFromElementColumns(read(SNAPSHOT_FILES.elementColumns))).toBe(
      read(SNAPSHOT_FILES.elements),
    );
  });

  it('are read row by row from the columns', () => {
    expect(csvFromElementColumns(`id,name\n1${US}2${US}3\nA${US}B${US}C\n`)).toBe(
      'id,name\n1,A\n2,B\n3,C\n',
    );
  });

  it('quote a field with a comma or a quote the way the CSV does', () => {
    expect(csvFromElementColumns(`id,name\n1${US}2\nBETA, GAMMA${US}SAY "HI"\n`)).toBe(
      'id,name\n1,"BETA, GAMMA"\n2,"SAY ""HI"""\n',
    );
  });

  it('of no rows give the header alone', () => {
    expect(csvFromElementColumns('a,b\n\n\n')).toBe('a,b\n');
  });

  it('refuse a file that is not of the form', () => {
    expect(() => csvFromElementColumns(`a,b\n1${US}2\n3${US}4`)).toThrow(/end with a newline/);
    expect(() => csvFromElementColumns(`a,b\n1${US}2\n`)).toThrow(/must have 3 lines/);
    expect(() => csvFromElementColumns(`a,b\n1${US}2\n3\n`)).toThrow(/same length/);
  });
});

describe('the worker’s logic, given the column-by-column file', () => {
  it('loads the same objects as from the CSV', () => {
    const fromCsv = new OrbitSession().handle({
      type: 'load',
      elementsCsv: read(SNAPSHOT_FILES.elements),
    });
    const fromColumns = new OrbitSession().handle({
      type: 'loadColumns',
      elementColumns: read(SNAPSHOT_FILES.elementColumns),
    });
    expect(fromColumns?.response.type).toBe('loaded');
    expect(fromColumns?.response).toEqual(fromCsv?.response);
  });

  it('answers a file that is not of the form with an error, not an exception', () => {
    const reply = new OrbitSession().handle({ type: 'loadColumns', elementColumns: 'nonsense' });
    expect(reply?.response.type).toBe('error');
  });
});
