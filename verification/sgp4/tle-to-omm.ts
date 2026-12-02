/**
 * Turns a two-line element set into the seventeen fields of the published
 * CSV form, as text.
 *
 * Why this exists. The published verification cases are two-line element
 * sets; the site never reads that form, it reads the CSV fields. To run the
 * cases through the site's own code, each case is first rewritten in the
 * form the site reads. The rewriting is done on the text, digit for digit,
 * with no number passing through floating point, so that it cannot move a
 * value:
 *
 * | Field | Two-line form | CSV form | How |
 * | --- | --- | --- | --- |
 * | Epoch | two-digit year, day of year with eight decimals (`00179.78495062`) | `2000-06-27T18:50:19.733568` | Years 57 to 99 are 19xx, 00 to 56 are 20xx (the format's own rule). One hundred-millionth of a day is exactly 864 microseconds, so the day fraction becomes a whole number of microseconds by whole-number arithmetic |
 * | B*, second derivative of mean motion | implied decimal point and exponent (` 28098-4`) | `0.28098E-4` | The same digits with the point and the `E` written out |
 * | Eccentricity | implied decimal point (`1859667`) | `0.1859667` | The same digits after `0.` |
 * | Angles, mean motion, first derivative | plain decimals | the same text, trimmed | Copied |
 * | Catalogue number | five characters (`00005`) | `5` | Leading zeros removed |
 *
 * What the conversion cannot show: that the publisher's own CSV and its own
 * two-line form of the same element set agree. That is the publisher's
 * conversion, not this one.
 */
import type { ElementSetRow } from '../../src/core/types.ts';

const MICROSECONDS_PER_HUNDRED_MILLIONTH_DAY = 864n;

/** Characters `from` to `to` of a line, counted from 1 as the format's documentation counts them. */
function columns(line: string, from: number, to: number): string {
  return line.slice(from - 1, to);
}

/**
 * The epoch of a two-line element set (`yyddd.dddddddd`) as a UTC timestamp
 * with six decimals of a second. Exact: no rounding takes place.
 */
export function tleEpochToTimestamp(field: string): string {
  const match = /^(\d{2})(\d{3})\.(\d{8})$/.exec(field);
  if (!match) throw new Error(`Not a two-line epoch: "${field}"`);
  const twoDigitYear = Number(match[1]);
  const year = twoDigitYear < 57 ? 2000 + twoDigitYear : 1900 + twoDigitYear;
  const dayOfYear = Number(match[2]);
  if (dayOfYear < 1 || dayOfYear > 366) throw new Error(`Not a day of the year: "${field}"`);
  // Day 1 is 1 January, so day n is n - 1 days after the start of the year.
  const dayStartMs = Date.UTC(year, 0, dayOfYear);
  const microsecondsIntoDay = BigInt(match[3] ?? '0') * MICROSECONDS_PER_HUNDRED_MILLIONTH_DAY;
  const wholeMs = dayStartMs + Number(microsecondsIntoDay / 1000n);
  const microsecondsBeyondMs = microsecondsIntoDay % 1000n;
  const toTheMillisecond = new Date(wholeMs).toISOString().slice(0, 23);
  return `${toTheMillisecond}${String(microsecondsBeyondMs).padStart(3, '0')}`;
}

/**
 * A field with an implied decimal point and exponent, such as ` 28098-4`,
 * `-13525-3` or ` 00000+0`, as ordinary text: `0.28098E-4`.
 */
export function impliedDecimalToText(field: string): string {
  const match = /^([ +-])(\d{5})([+-])(\d)$/.exec(field);
  if (!match) throw new Error(`Not an implied-decimal field: "${field}"`);
  const sign = match[1] === '-' ? '-' : '';
  return `${sign}0.${match[2] ?? ''}E${match[3] ?? ''}${match[4] ?? ''}`;
}

/**
 * The two lines of an element set as one row of the published CSV form.
 * `line2` may carry more text after column 69 (the verification file does);
 * it is not read. The object's name is not part of the two lines and is left
 * empty.
 */
export function tleToElementSetRow(line1: string, line2: string): ElementSetRow {
  if (!line1.startsWith('1 ') || !line2.startsWith('2 ')) {
    throw new Error('Not the two lines of an element set');
  }
  if (columns(line1, 3, 7) !== columns(line2, 3, 7)) {
    throw new Error('The two lines carry different catalogue numbers');
  }
  const catalogueNumber = columns(line1, 3, 7).trim();
  if (!/^\d+$/.test(catalogueNumber)) {
    throw new Error(`Not a numeric catalogue number: "${catalogueNumber}"`);
  }
  const eccentricityDigits = columns(line2, 27, 33);
  if (!/^\d{7}$/.test(eccentricityDigits)) {
    throw new Error(`Not an eccentricity field: "${eccentricityDigits}"`);
  }
  return {
    OBJECT_NAME: '',
    OBJECT_ID: columns(line1, 10, 17).trim(),
    EPOCH: tleEpochToTimestamp(columns(line1, 19, 32)),
    MEAN_MOTION: columns(line2, 53, 63).trim(),
    ECCENTRICITY: `0.${eccentricityDigits}`,
    INCLINATION: columns(line2, 9, 16).trim(),
    RA_OF_ASC_NODE: columns(line2, 18, 25).trim(),
    ARG_OF_PERICENTER: columns(line2, 35, 42).trim(),
    MEAN_ANOMALY: columns(line2, 44, 51).trim(),
    EPHEMERIS_TYPE: columns(line1, 63, 63).trim() || '0',
    CLASSIFICATION_TYPE: columns(line1, 8, 8),
    NORAD_CAT_ID: String(Number(catalogueNumber)),
    ELEMENT_SET_NO: columns(line1, 65, 68).trim(),
    REV_AT_EPOCH: columns(line2, 64, 68).trim(),
    BSTAR: impliedDecimalToText(columns(line1, 54, 61)),
    MEAN_MOTION_DOT: columns(line1, 34, 43).trim(),
    MEAN_MOTION_DDOT: impliedDecimalToText(columns(line1, 45, 52)),
  };
}

/** One row as a line of CSV, in the published column order. No field of an element set needs quoting. */
export function elementSetRowToCsvLine(
  row: ElementSetRow,
  columnsInOrder: readonly string[],
): string {
  return columnsInOrder
    .map((name) => {
      const value = (row as unknown as Record<string, string>)[name] ?? '';
      if (/[",\r\n]/.test(value)) throw new Error(`Field ${name} would need quoting: "${value}"`);
      return value;
    })
    .join(',');
}
