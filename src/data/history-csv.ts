/**
 * Reads `history.csv`: payloads and rocket bodies in Earth orbit at the end
 * of each year. The year dial takes its first and last year, the curve and
 * the catalogue's last day from this file.
 */
import { HISTORY_COLUMNS } from '../core/snapshot.ts';

/** The columns of `history.csv` the page uses, one entry per year. */
export interface YearlyHistory {
  readonly firstYear: number;
  readonly lastYear: number;
  /** The last day the last year's counts run to, `YYYY-MM-DD`: the catalogue's last day. */
  readonly lastThroughDate: string;
  /** Payloads plus rocket bodies in Earth orbit at the end of each year. */
  readonly inOrbit: readonly number[];
}

const HEADER = HISTORY_COLUMNS.join(',');
const YEAR = HISTORY_COLUMNS.indexOf('year');
const THROUGH = HISTORY_COLUMNS.indexOf('through_date');
const PAYLOADS = HISTORY_COLUMNS.indexOf('payloads_in_earth_orbit');
const ROCKET_BODIES = HISTORY_COLUMNS.indexOf('rocket_bodies_in_earth_orbit');

/**
 * `history.csv` text to arrays. Throws on a header that is not the
 * contract's, on a row without its six fields, on a count that is not a whole
 * number and on a year that does not follow the year before: the dial gives
 * every year the same scroll, so a missing year would shift all the others.
 */
export function parseHistoryCsv(text: string): YearlyHistory {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  if (lines[0] !== HEADER) throw new Error(`history.csv must begin with "${HEADER}"`);
  if (lines.length < 3) throw new Error('history.csv must hold at least two years');
  const inOrbit: number[] = [];
  let firstYear = 0;
  let lastThroughDate = '';
  for (let row = 1; row < lines.length; row++) {
    const fields = (lines[row] ?? '').split(',');
    if (fields.length !== HISTORY_COLUMNS.length) {
      throw new Error(`history.csv line ${String(row + 1)} does not have six fields`);
    }
    const year = fields[YEAR] ?? '';
    const payloads = fields[PAYLOADS] ?? '';
    const rocketBodies = fields[ROCKET_BODIES] ?? '';
    const through = fields[THROUGH] ?? '';
    if (!/^\d{4}$/.test(year) || !/^\d+$/.test(payloads) || !/^\d+$/.test(rocketBodies)) {
      throw new Error(
        `history.csv line ${String(row + 1)} has a number that is not a whole number`,
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(through)) {
      throw new Error(`history.csv line ${String(row + 1)} has no day its counts run to`);
    }
    if (row === 1) firstYear = Number(year);
    else if (Number(year) !== firstYear + row - 1) {
      throw new Error(`history.csv line ${String(row + 1)} does not follow the year before it`);
    }
    inOrbit.push(Number(payloads) + Number(rocketBodies));
    lastThroughDate = through;
  }
  return { firstYear, lastYear: firstYear + inOrbit.length - 1, lastThroughDate, inOrbit };
}
