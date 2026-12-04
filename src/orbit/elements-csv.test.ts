import { describe, expect, it } from 'vitest';
import { ELEMENT_SET_COLUMNS } from '../core/types.ts';
import { snapshotElementsCsv } from '../../tests/unit/orbit-fixtures.ts';
import { parseElementsCsv, splitCsvLine } from './elements-csv.ts';

const HEADER = ELEMENT_SET_COLUMNS.join(',');
const ROW =
  'CALSPHERE 1,1964-063C,2026-11-30T18:34:30.789408,13.76781929,.0027909,90.2246,75.6460,146.9693,18.0927,0,U,900,999,9434,.43412E-3,.437E-5,0';

describe('splitCsvLine', () => {
  it('splits on commas', () => {
    expect(splitCsvLine('a,b,,d')).toEqual(['a', 'b', '', 'd']);
  });

  it('keeps a comma inside quotes and reads a doubled quote as one', () => {
    expect(splitCsvLine('"DEB, PIECE ""A""",x')).toEqual(['DEB, PIECE "A"', 'x']);
  });

  it('refuses a line whose quote is left open', () => {
    expect(splitCsvLine('"open,x')).toBeNull();
  });
});

describe('parseElementsCsv', () => {
  it('reads rows as text, with either line ending', () => {
    for (const end of ['\n', '\r\n']) {
      const parsed = parseElementsCsv(`${HEADER}${end}${ROW}${end}`);
      expect(parsed.malformedLines).toEqual([]);
      expect(parsed.rows).toHaveLength(1);
      expect(parsed.rows[0]?.OBJECT_NAME).toBe('CALSPHERE 1');
      // Text, not a number: nothing is parsed and printed again.
      expect(parsed.rows[0]?.ECCENTRICITY).toBe('.0027909');
      expect(parsed.rows[0]?.MEAN_MOTION_DDOT).toBe('0');
    }
  });

  it('refuses a file whose header is not the published one', () => {
    expect(() => parseElementsCsv(`${HEADER.replace('EPOCH', 'EPOCH_UTC')}\n${ROW}\n`)).toThrow(
      /Not an element-set file/,
    );
    expect(() => parseElementsCsv('<html>Too many requests</html>')).toThrow();
    expect(() => parseElementsCsv('')).toThrow();
  });

  it('reports a line with the wrong number of fields by its line number, and reads the rest', () => {
    const parsed = parseElementsCsv(`${HEADER}\n${ROW}\nbroken,line\n${ROW}\n`);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.malformedLines).toEqual([3]);
  });

  it('reads every line of the snapshot', () => {
    const text = snapshotElementsCsv();
    const lines = text.split('\n').filter((line) => line !== '');
    const parsed = parseElementsCsv(text);
    expect(parsed.malformedLines).toEqual([]);
    expect(parsed.rows.length).toBe(lines.length - 1);
    expect(parsed.rows.length).toBeGreaterThan(10_000);
  });
});
