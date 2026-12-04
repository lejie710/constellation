/**
 * Shared by the tests of `src/orbit`: the element sets of the snapshot the
 * site ships, and a fixed instant near their epochs. Not imported by anything
 * the site runs.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ElementSetRow } from '../../src/core/types.ts';

const ROOT = resolve(import.meta.dirname, '../..');

/**
 * `data/snapshot/elements.csv` as text: every object the site draws, as the
 * data pipeline wrote it. The tests that need real objects read this file, so
 * they exercise the orbit code on exactly what the page loads.
 */
export function snapshotElementsCsv(): string {
  return readFileSync(resolve(ROOT, 'data/snapshot/elements.csv'), 'utf8');
}

/** A few hours after most epochs of the snapshot's element sets. */
export const TEST_INSTANT_MS = Date.UTC(2026, 11, 1, 2, 0, 0);

/** The catalogue number of the International Space Station. */
export const STATION_ID = 25544;

/** A plausible element set in low orbit, for tests that change one field. */
export const SAMPLE_ROW: ElementSetRow = {
  OBJECT_NAME: 'SAMPLE',
  OBJECT_ID: '2020-001A',
  EPOCH: '2026-11-30T18:34:30.789408',
  MEAN_MOTION: '15.50000000',
  ECCENTRICITY: '.0005000',
  INCLINATION: '51.6400',
  RA_OF_ASC_NODE: '75.6460',
  ARG_OF_PERICENTER: '146.9693',
  MEAN_ANOMALY: '18.0927',
  EPHEMERIS_TYPE: '0',
  CLASSIFICATION_TYPE: 'U',
  NORAD_CAT_ID: '99001',
  ELEMENT_SET_NO: '999',
  REV_AT_EPOCH: '9434',
  BSTAR: '.43412E-3',
  MEAN_MOTION_DOT: '.437E-5',
  MEAN_MOTION_DDOT: '0',
};

/**
 * An object in its last revolution: the first of the published verification
 * cases that decays (object 28872, perigee below the surface), in the CSV
 * form. Its position falls below any orbit about 45 minutes after its epoch
 * and the model reports decay about 55 minutes after it.
 */
export const DECAYING_ROW: ElementSetRow = {
  OBJECT_NAME: 'DECAYING',
  OBJECT_ID: '2005-037B',
  EPOCH: '2005-11-29T00:28:58.939104',
  MEAN_MOTION: '16.46015938',
  ECCENTRICITY: '0.0303955',
  INCLINATION: '96.4736',
  RA_OF_ASC_NODE: '157.9986',
  ARG_OF_PERICENTER: '244.0492',
  MEAN_ANOMALY: '110.6523',
  EPHEMERIS_TYPE: '0',
  CLASSIFICATION_TYPE: 'U',
  NORAD_CAT_ID: '28872',
  ELEMENT_SET_NO: '153',
  REV_AT_EPOCH: '1070',
  BSTAR: '0.24476E-3',
  MEAN_MOTION_DOT: '.25992681',
  MEAN_MOTION_DDOT: '0.00000E-0',
};
