/**
 * From one published element set to a record the orbit model can propagate.
 * This is the single place where the text of an element set becomes numbers.
 *
 * The orbit model is SGP4 (with its deep-space part, SDP4), as published in
 * Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3",
 * AIAA 2006-6753, in the orbit library's implementation of that code. The
 * element sets are mean elements fitted for this model and are meaningless
 * to any other.
 */
import { json2satrec, type OMMJsonObject, type SatRec } from 'satellite.js';
import { MINUTES_PER_DAY, parseUtcTimestamp, SECONDS_PER_DAY } from '../core/time.ts';
import type { ElementSetRow, EpochMs } from '../core/types.ts';

/**
 * The model's operation mode. `a` reproduces the behaviour of the code the
 * element sets are produced with, as far as it is publicly understood; `i`
 * is a variant with smoother behaviour for some deep-space orbits. The
 * published verification cases were produced in mode `a` with the WGS 72
 * constants (which the library has built in), so this mode is the one the
 * cases verify. `docs/orbit.md`, section 5, shows what the other mode gives.
 */
export const OPERATION_MODE = 'a';

/** One object ready to be propagated. */
export interface OrbitRecord {
  /** Catalogue number. Numbers of six digits are ordinary values here. */
  readonly noradId: number;
  /** Epoch of the element set, with its microseconds as a fraction of a millisecond. */
  readonly epochMs: EpochMs;
  /** Mean motion as published, in revolutions per day. */
  readonly meanMotionRevPerDay: number;
  /** The model's own state. Opaque to everything but `propagate.ts`. */
  readonly satrec: SatRec;
}

/** Why a row did not become a record. */
export type RecordFailure =
  /** A field is missing, is not a number where one is needed, or is out of its range. */
  | { readonly reason: 'unreadable'; readonly detail: string }
  /** The fields are readable but the model reports an error at the epoch itself. */
  | { readonly reason: 'model_error'; readonly modelError: number };

export type RecordResult =
  | { readonly ok: true; readonly record: OrbitRecord }
  | ({ readonly ok: false; readonly noradId: number | null } & RecordFailure);

/** A number written as text, or `null` when the text is empty or is not a finite number. */
function readNumber(text: string): number | null {
  if (text.trim() === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

const NUMERIC_FIELDS = [
  'MEAN_MOTION',
  'ECCENTRICITY',
  'INCLINATION',
  'RA_OF_ASC_NODE',
  'ARG_OF_PERICENTER',
  'MEAN_ANOMALY',
  'BSTAR',
  'MEAN_MOTION_DOT',
  'MEAN_MOTION_DDOT',
] as const satisfies readonly (keyof ElementSetRow)[];

/**
 * Builds the record of one element set.
 *
 * Checked before the model sees the row: the catalogue number is a whole
 * number of one to nine digits; the epoch is a UTC timestamp (an epoch later
 * than now is normal and is not checked against the clock); the nine orbital
 * fields are numbers; the mean motion is positive; the eccentricity is at
 * least 0 and below 1; the inclination is 0 to 180 degrees; the ephemeris
 * type is 0, the only one this model is for. A row that fails is reported
 * with the reason and is never repaired.
 */
export function buildRecord(row: ElementSetRow): RecordResult {
  const idText = row.NORAD_CAT_ID.trim();
  const noradId = /^\d{1,9}$/.test(idText) ? Number(idText) : null;
  const fail = (detail: string): RecordResult => ({
    ok: false,
    noradId,
    reason: 'unreadable',
    detail,
  });
  if (noradId === null)
    return fail(`NORAD_CAT_ID is not a catalogue number: "${row.NORAD_CAT_ID}"`);

  const epochMs = parseUtcTimestamp(row.EPOCH.trim());
  if (epochMs === null) return fail(`EPOCH is not a UTC timestamp: "${row.EPOCH}"`);

  for (const name of NUMERIC_FIELDS) {
    if (readNumber(row[name]) === null) return fail(`${name} is not a number: "${row[name]}"`);
  }
  const meanMotion = Number(row.MEAN_MOTION);
  const eccentricity = Number(row.ECCENTRICITY);
  const inclination = Number(row.INCLINATION);
  if (!(meanMotion > 0)) return fail(`MEAN_MOTION is not positive: "${row.MEAN_MOTION}"`);
  if (!(eccentricity >= 0 && eccentricity < 1)) {
    return fail(`ECCENTRICITY is not from 0 to below 1: "${row.ECCENTRICITY}"`);
  }
  if (!(inclination >= 0 && inclination <= 180)) {
    return fail(`INCLINATION is not from 0 to 180: "${row.INCLINATION}"`);
  }
  const ephemerisType = row.EPHEMERIS_TYPE.trim();
  if (ephemerisType !== '0' && ephemerisType !== '') {
    return fail(`EPHEMERIS_TYPE is not 0: "${row.EPHEMERIS_TYPE}"`);
  }

  const fields: OMMJsonObject = {
    OBJECT_NAME: row.OBJECT_NAME,
    OBJECT_ID: row.OBJECT_ID,
    EPOCH: row.EPOCH.trim(),
    MEAN_MOTION: row.MEAN_MOTION,
    ECCENTRICITY: row.ECCENTRICITY,
    INCLINATION: row.INCLINATION,
    RA_OF_ASC_NODE: row.RA_OF_ASC_NODE,
    ARG_OF_PERICENTER: row.ARG_OF_PERICENTER,
    MEAN_ANOMALY: row.MEAN_ANOMALY,
    NORAD_CAT_ID: idText,
    ELEMENT_SET_NO: row.ELEMENT_SET_NO,
    BSTAR: row.BSTAR,
    MEAN_MOTION_DOT: row.MEAN_MOTION_DOT,
    MEAN_MOTION_DDOT: row.MEAN_MOTION_DDOT,
  };
  const satrec = json2satrec(fields, OPERATION_MODE);
  // Initialising the model evaluates it once at the epoch and leaves its error there.
  if ((satrec.error as number) !== 0) {
    return { ok: false, noradId, reason: 'model_error', modelError: satrec.error };
  }
  return { ok: true, record: { noradId, epochMs, meanMotionRevPerDay: meanMotion, satrec } };
}

/** The time of one revolution in seconds, from the published mean motion. */
export function revolutionPeriodS(record: OrbitRecord): number {
  return SECONDS_PER_DAY / record.meanMotionRevPerDay;
}

/** The time of one revolution in minutes, from the published mean motion. */
export function revolutionPeriodMin(record: OrbitRecord): number {
  return MINUTES_PER_DAY / record.meanMotionRevPerDay;
}
