/**
 * The saved pair of files the tests and the can-it-fail demonstration use: a
 * real, partial copy of the trajectory file and the station's element set of
 * the same day from the snapshot the site ships. No network.
 */
import { readFileSync } from 'node:fs';
import { ELEMENT_SET_COLUMNS } from '../../src/core/types.ts';
import { readElementSet, STATION_NORAD_CAT_ID } from './element-set.ts';
import { inRepository } from './record.ts';

export const FIXTURE_TRAJECTORY = 'verification/station/fixtures/iss_oem_first_12001_bytes.txt';
export const FIXTURE_ELEMENT_SETS = 'data/snapshot/elements.csv';

/**
 * The fixture's text up to its last complete line. The saved copy is a byte
 * range of the publisher's file, so its final line is cut short; a whole file
 * is never trimmed like this.
 */
export function fixtureTrajectoryText(): string {
  const text = readFileSync(inRepository(FIXTURE_TRAJECTORY), 'utf8');
  return text.slice(0, text.lastIndexOf('\n') + 1);
}

/** A one-object element-set file holding the station's row of the snapshot. */
export function fixtureElementSetText(): string {
  const text = readFileSync(inRepository(FIXTURE_ELEMENT_SETS), 'utf8');
  const row = readElementSet(text, STATION_NORAD_CAT_ID);
  const line = ELEMENT_SET_COLUMNS.map((name) => row[name]).join(',');
  return `${ELEMENT_SET_COLUMNS.join(',')}\r\n${line}\r\n`;
}
