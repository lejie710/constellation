/**
 * Tests of the conversion that lets the published verification cases, which
 * are two-line element sets, go through the code the site uses, which reads
 * the CSV fields.
 */
import { twoline2satrec } from 'satellite.js';
import { describe, expect, it } from 'vitest';
import { ELEMENT_SET_COLUMNS } from '../../src/core/types.ts';
import { buildRecord } from '../../src/orbit/record.ts';
import { parseVerificationElementSets, readReferenceFile } from '../../verification/sgp4/cases.ts';
import {
  elementSetRowToCsvLine,
  impliedDecimalToText,
  tleEpochToTimestamp,
  tleToElementSetRow,
} from '../../verification/sgp4/tle-to-omm.ts';

const LINE1 = '1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753';
const LINE2 = '2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667';

describe('tleEpochToTimestamp', () => {
  it('turns the year and the day of the year into a date, exactly', () => {
    // The paper's own output gives this epoch as 2000 6 27 18:50:19.733568.
    expect(tleEpochToTimestamp('00179.78495062')).toBe('2000-06-27T18:50:19.733568');
    expect(tleEpochToTimestamp('06001.00000000')).toBe('2006-01-01T00:00:00.000000');
    expect(tleEpochToTimestamp('06365.99999999')).toBe('2006-12-31T23:59:59.999136');
    // One hundred-millionth of a day is 864 microseconds.
    expect(tleEpochToTimestamp('06001.00000001')).toBe('2006-01-01T00:00:00.000864');
  });

  it('reads years 57 to 99 as 19xx and 00 to 56 as 20xx', () => {
    expect(tleEpochToTimestamp('57001.00000000')).toBe('1957-01-01T00:00:00.000000');
    expect(tleEpochToTimestamp('99365.50000000')).toBe('1999-12-31T12:00:00.000000');
    expect(tleEpochToTimestamp('56001.00000000')).toBe('2056-01-01T00:00:00.000000');
    expect(tleEpochToTimestamp('80230.29629788')).toBe('1980-08-17T07:06:40.136832');
  });

  it('counts day 366 of a leap year', () => {
    expect(tleEpochToTimestamp('04366.00000000')).toBe('2004-12-31T00:00:00.000000');
  });

  it('refuses a field of another shape', () => {
    expect(() => tleEpochToTimestamp('2000179.784950')).toThrow();
    expect(() => tleEpochToTimestamp('00000.00000000')).toThrow();
  });
});

describe('impliedDecimalToText', () => {
  it('writes out the decimal point and the exponent', () => {
    expect(impliedDecimalToText(' 28098-4')).toBe('0.28098E-4');
    expect(impliedDecimalToText('-13525-3')).toBe('-0.13525E-3');
    expect(impliedDecimalToText(' 00000+0')).toBe('0.00000E+0');
    expect(impliedDecimalToText(' 13519-0')).toBe('0.13519E-0');
    expect(Number(impliedDecimalToText(' 28098-4'))).toBe(0.28098e-4);
    expect(Number(impliedDecimalToText('-13525-3'))).toBe(-0.13525e-3);
  });

  it('refuses a field of another shape', () => {
    expect(() => impliedDecimalToText('28098-4')).toThrow();
    expect(() => impliedDecimalToText(' 2809x-4')).toThrow();
  });
});

describe('tleToElementSetRow', () => {
  it('gives the seventeen published fields as text', () => {
    expect(tleToElementSetRow(LINE1, LINE2)).toEqual({
      OBJECT_NAME: '',
      OBJECT_ID: '58002B',
      EPOCH: '2000-06-27T18:50:19.733568',
      MEAN_MOTION: '10.82419157',
      ECCENTRICITY: '0.1859667',
      INCLINATION: '34.2682',
      RA_OF_ASC_NODE: '348.7242',
      ARG_OF_PERICENTER: '331.7664',
      MEAN_ANOMALY: '19.3264',
      EPHEMERIS_TYPE: '0',
      CLASSIFICATION_TYPE: 'U',
      NORAD_CAT_ID: '5',
      ELEMENT_SET_NO: '475',
      REV_AT_EPOCH: '41366',
      BSTAR: '0.28098E-4',
      MEAN_MOTION_DOT: '.00000023',
      MEAN_MOTION_DDOT: '0.00000E-0',
    });
  });

  it('ignores what the verification file writes after the second line', () => {
    const longer = `${LINE2}     0.00      4320.0        360.00`;
    expect(tleToElementSetRow(LINE1, longer)).toEqual(tleToElementSetRow(LINE1, LINE2));
  });

  it('refuses lines that are not the two lines of one element set', () => {
    expect(() => tleToElementSetRow(LINE2, LINE1)).toThrow();
    expect(() => tleToElementSetRow(LINE1, LINE2.replace('00005', '00006'))).toThrow();
  });

  it('writes a row that needs no quoting', () => {
    const line = elementSetRowToCsvLine(tleToElementSetRow(LINE1, LINE2), ELEMENT_SET_COLUMNS);
    expect(line.split(',')).toHaveLength(17);
  });
});

describe('the conversion, on every published case', () => {
  const cases = parseVerificationElementSets(readReferenceFile('SGP4-VER.TLE').text);

  it("gives the model the same elements as the library's own reading of the two lines", () => {
    // What reaches the model is compared field by field. Angles, mean motion and
    // drag term must be the very same numbers; the epoch must be the same instant
    // to the precision of a Julian date (about 40 microseconds).
    expect(cases.length).toBeGreaterThan(30);
    for (const testCase of cases) {
      const fromLines = twoline2satrec(testCase.line1, testCase.line2);
      const row = tleToElementSetRow(testCase.line1, testCase.line2);
      const built = buildRecord(row);
      const satrec = built.ok ? built.record.satrec : null;
      if (satrec === null) {
        // The one case whose record is not built: the model refuses it at the epoch.
        expect(testCase.catalogueNumber).toBe(33334);
        continue;
      }
      const label = `case ${String(testCase.index)}`;
      expect(satrec.no, label).toBe(fromLines.no);
      expect(satrec.ecco, label).toBe(fromLines.ecco);
      expect(satrec.inclo, label).toBe(fromLines.inclo);
      expect(satrec.nodeo, label).toBe(fromLines.nodeo);
      expect(satrec.argpo, label).toBe(fromLines.argpo);
      expect(satrec.mo, label).toBe(fromLines.mo);
      expect(satrec.bstar, label).toBe(fromLines.bstar);
      expect(Math.abs(satrec.jdsatepoch - fromLines.jdsatepoch), label).toBeLessThan(2e-9);
    }
  });
});
