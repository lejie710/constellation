/**
 * The element-set file fetched for the comparison: the publisher's CSV form
 * with exactly one object in it, the station. The text is read by the site's
 * own reader of that format, so the comparison and the site cannot read the
 * same file differently.
 */
import { parseElementsCsv } from '../../src/orbit/elements-csv.ts';
import type { ElementSetRow, EpochMs } from '../../src/core/types.ts';
import { parseUtc } from './utc.ts';

/** The station's catalogue number. */
export const STATION_NORAD_CAT_ID = '25544';

/** Reads the one row for `noradCatId` out of an element-set CSV text. */
export function readElementSet(csvText: string, noradCatId: string): ElementSetRow {
  const parsed = parseElementsCsv(csvText);
  if (parsed.malformedLines.length > 0) {
    throw new Error(
      `element-set file: line(s) ${parsed.malformedLines.join(', ')} do not have 17 fields`,
    );
  }
  const rows = parsed.rows.filter((row) => row.NORAD_CAT_ID === noradCatId);
  const row = rows[0];
  if (rows.length !== 1 || !row) {
    throw new Error(`element-set file: expected one row for ${noradCatId}, found ${rows.length}`);
  }
  return row;
}

/**
 * Reads a file that must hold the station and nothing else, as a
 * single-object query returns it.
 */
export function readStationOnlyFile(csvText: string): ElementSetRow {
  const parsed = parseElementsCsv(csvText);
  if (parsed.rows.length + parsed.malformedLines.length !== 1) {
    throw new Error(
      `element-set file: expected one object, found ${parsed.rows.length + parsed.malformedLines.length}`,
    );
  }
  return readElementSet(csvText, STATION_NORAD_CAT_ID);
}

/** The epoch of an element set as an instant, to the microsecond it is printed with. */
export function elementSetEpochMs(row: ElementSetRow): EpochMs {
  return parseUtc(row.EPOCH);
}
