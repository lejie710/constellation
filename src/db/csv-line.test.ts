import { describe, expect, it } from 'vitest';
import { csvFields } from './csv-line.ts';

describe('one line of CSV', () => {
  it('keeps an empty field as empty text', () => {
    expect(csvFields('1,SL-1 R/B,,0,')).toEqual(['1', 'SL-1 R/B', '', '0', '']);
  });

  it('reads a quoted field with a comma and a doubled quote in it', () => {
    expect(csvFields('7,"A, B ""C""",x')).toEqual(['7', 'A, B "C"', 'x']);
  });
});
