import { describe, expect, it } from 'vitest';
import type { ElementSetRow } from '../core/types.ts';
import { SAMPLE_ROW, snapshotElementsCsv } from '../../tests/unit/orbit-fixtures.ts';
import { parseElementsCsv } from './elements-csv.ts';
import { buildRecord, OPERATION_MODE, revolutionPeriodMin, revolutionPeriodS } from './record.ts';

const withField = (name: keyof ElementSetRow, value: string): ElementSetRow => ({
  ...SAMPLE_ROW,
  [name]: value,
});

describe('buildRecord', () => {
  it('builds a record from the published fields', () => {
    const result = buildRecord(SAMPLE_ROW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.record.noradId).toBe(99001);
    expect(result.record.meanMotionRevPerDay).toBe(15.5);
    expect(revolutionPeriodMin(result.record)).toBeCloseTo(1440 / 15.5, 12);
    expect(revolutionPeriodS(result.record)).toBeCloseTo(86400 / 15.5, 9);
  });

  it('uses the operation mode the published cases were produced in', () => {
    expect(OPERATION_MODE).toBe('a');
    const result = buildRecord(SAMPLE_ROW);
    expect(result.ok && result.record.satrec.operationmode).toBe('a');
  });

  it('keeps the epoch to the microsecond, read as UTC', () => {
    const result = buildRecord(SAMPLE_ROW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const wholeSecond = Date.UTC(2026, 10, 30, 18, 34, 30);
    expect(Math.abs(result.record.epochMs - wholeSecond - 789.408)).toBeLessThan(0.0003);
    // The model's own epoch is the same instant, as a Julian date.
    expect(result.record.satrec.jdsatepoch).toBeCloseTo(
      result.record.epochMs / 86_400_000 + 2440587.5,
      8,
    );
  });

  it('takes a catalogue number of six digits as it is', () => {
    const result = buildRecord(withField('NORAD_CAT_ID', '100002'));
    expect(result.ok && result.record.noradId).toBe(100_002);
  });

  it('takes an epoch in the future: nothing compares it with the clock', () => {
    const result = buildRecord(withField('EPOCH', '2099-01-01T00:00:00.000000'));
    expect(result.ok).toBe(true);
  });

  it('refuses a row it cannot read, with the reason, and does not repair it', () => {
    const cases: [keyof ElementSetRow, string, RegExp][] = [
      ['NORAD_CAT_ID', '', /NORAD_CAT_ID/],
      ['NORAD_CAT_ID', 'A0001', /NORAD_CAT_ID/],
      ['EPOCH', '2026-11-30', /EPOCH/],
      ['EPOCH', '', /EPOCH/],
      ['MEAN_MOTION', '', /MEAN_MOTION/],
      ['MEAN_MOTION', '0', /MEAN_MOTION is not positive/],
      ['MEAN_MOTION', '-1', /MEAN_MOTION is not positive/],
      ['ECCENTRICITY', '1', /ECCENTRICITY/],
      ['ECCENTRICITY', '-0.1', /ECCENTRICITY/],
      ['INCLINATION', '181', /INCLINATION/],
      ['BSTAR', 'abc', /BSTAR/],
      ['MEAN_ANOMALY', 'NaN', /MEAN_ANOMALY/],
      ['RA_OF_ASC_NODE', 'Infinity', /RA_OF_ASC_NODE/],
      ['EPHEMERIS_TYPE', '4', /EPHEMERIS_TYPE/],
    ];
    for (const [name, value, message] of cases) {
      const result = buildRecord(withField(name, value));
      expect(result.ok, `${name}=${value}`).toBe(false);
      if (result.ok) continue;
      expect(result.reason).toBe('unreadable');
      if (result.reason === 'unreadable') expect(result.detail).toMatch(message);
    }
  });

  it('keeps the catalogue number of a refused row when it could be read', () => {
    const refused = buildRecord(withField('ECCENTRICITY', '2'));
    expect(!refused.ok && refused.noradId).toBe(99001);
    const noNumber = buildRecord(withField('NORAD_CAT_ID', 'x'));
    expect(!noNumber.ok && noNumber.noradId).toBeNull();
  });

  it('reports a model error at the epoch instead of a record', () => {
    // Readable fields the model itself refuses: case 31 of the published verification file.
    const result = buildRecord({
      ...SAMPLE_ROW,
      EPOCH: '2006-06-23T20:35:47.504544',
      MEAN_MOTION: '0.00001000',
      ECCENTRICITY: '0.5602877',
      INCLINATION: '68.4714',
      RA_OF_ASC_NODE: '236.1303',
      ARG_OF_PERICENTER: '123.7484',
      MEAN_ANOMALY: '302.5767',
      BSTAR: '0.10000E-3',
      MEAN_MOTION_DOT: '.00000620',
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toBe('model_error');
    expect(!result.ok && result.reason === 'model_error' && result.modelError).toBe(3);
  });

  it('builds a record from every row of the snapshot', () => {
    const rows = parseElementsCsv(snapshotElementsCsv()).rows;
    const failed = rows.filter((row) => !buildRecord(row).ok);
    expect(failed.map((row) => row.NORAD_CAT_ID)).toEqual([]);
    expect(rows.some((row) => Number(row.NORAD_CAT_ID) > 99_999)).toBe(true);
  });
});
