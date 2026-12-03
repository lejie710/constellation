import { describe, expect, it } from 'vitest';
import { ELEMENT_COLUMNS_SEPARATOR } from '../core/snapshot.ts';
import { ELEMENT_SET_COLUMNS } from '../core/types.ts';
import { elementFacts } from './element-facts.ts';

/** A column-by-column file of three rows, with only the columns this reader uses filled in. */
const file = (rows: { name: string; id: string; motion: string }[]): string => {
  const column = (name: string): string =>
    rows
      .map((row) =>
        name === 'OBJECT_NAME'
          ? row.name
          : name === 'NORAD_CAT_ID'
            ? row.id
            : name === 'MEAN_MOTION'
              ? row.motion
              : '0',
      )
      .join(ELEMENT_COLUMNS_SEPARATOR);
  return [ELEMENT_SET_COLUMNS.join(','), ...ELEMENT_SET_COLUMNS.map(column), ''].join('\n');
};

const TEXT = file([
  { name: 'ISS (ZARYA)', id: '25544', motion: '15.5' },
  { name: 'MEASAT 3D', id: '52904', motion: '1.0027' },
  { name: 'A, B', id: '7', motion: '2' },
]);

describe('names and periods of the worker’s objects', () => {
  it('are matched by catalogue number, in the worker’s order', () => {
    const facts = elementFacts(TEXT, new Uint32Array([52904, 7, 25544]));
    expect(facts.names).toEqual(['MEASAT 3D', 'A, B', 'ISS (ZARYA)']);
    expect(facts.periodMinutes[0]).toBeCloseTo(1440 / 1.0027, 9);
    expect(facts.periodMinutes[1]).toBe(720);
    expect(facts.periodMinutes[2]).toBeCloseTo(1440 / 15.5, 9);
  });

  it('leave an object the file has no row for without a name or a period', () => {
    const facts = elementFacts(TEXT, new Uint32Array([99]));
    expect(facts.names).toEqual(['']);
    expect(facts.periodMinutes[0]).toBeNaN();
  });

  it('take the first row of a catalogue number, as the worker does', () => {
    const twice = file([
      { name: 'FIRST', id: '5', motion: '10' },
      { name: 'SECOND', id: '5', motion: '12' },
    ]);
    expect(elementFacts(twice, new Uint32Array([5])).names).toEqual(['FIRST']);
  });

  it('refuse a text without the columns', () => {
    expect(() => elementFacts('A,B\n1\n2\n', new Uint32Array([1]))).toThrow();
  });
});
