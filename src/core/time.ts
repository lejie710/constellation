/**
 * Time. Every instant in this project is a number of milliseconds since
 * 1970-01-01T00:00:00Z ({@link EpochMs}), in UTC. No function here reads the
 * clock, the visitor's time zone or the locale, so the same input gives the
 * same output on every machine.
 *
 * An instant may carry a fraction of a millisecond: an element set's epoch is
 * published to the microsecond and is kept that way.
 */
import type { EpochMs } from './types.ts';

export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;
export const SECONDS_PER_DAY = 86_400;
export const MINUTES_PER_DAY = 1440;

/** The Julian date of 1970-01-01T00:00:00Z. */
export const JULIAN_DATE_OF_UNIX_EPOCH = 2_440_587.5;

/** The Julian date of the epoch J2000.0, 2000-01-01T12:00:00. */
export const JULIAN_DATE_OF_J2000 = 2_451_545.0;

/** J2000.0 as an instant: 2000-01-01T12:00:00Z. */
export const J2000_EPOCH_MS: EpochMs =
  (JULIAN_DATE_OF_J2000 - JULIAN_DATE_OF_UNIX_EPOCH) * MS_PER_DAY;

/** Days in a Julian century. */
export const DAYS_PER_JULIAN_CENTURY = 36_525;

/**
 * The Julian date of an instant.
 *
 * A Julian date near the present is about 2.46 million days, which a double
 * holds to about 40 microseconds. Use it for display and for comparing with
 * other software; for arithmetic use differences of {@link EpochMs}, which
 * are exact to well under a microsecond.
 */
export function julianDate(timeMs: EpochMs): number {
  return timeMs / MS_PER_DAY + JULIAN_DATE_OF_UNIX_EPOCH;
}

/** Julian centuries from J2000.0 to an instant, computed without passing through a Julian date. */
export function julianCenturiesSinceJ2000(timeMs: EpochMs): number {
  return (timeMs - J2000_EPOCH_MS) / (MS_PER_DAY * DAYS_PER_JULIAN_CENTURY);
}

/**
 * Greenwich mean sidereal time in radians, from 0 up to but not including a
 * full turn: the angle from the x axis of the frame the orbit model works in
 * to the Earth-fixed x axis (longitude 0).
 *
 * This is the 1982 expression (Aoki and others, 1982, as printed in Vallado,
 * "Fundamentals of Astrodynamics and Applications", equation 3-45), which is
 * the one the orbit model's own reference code uses, so that the frame is
 * turned by the same angle the model assumes. `src/orbit` has a test that it
 * agrees with the orbit library's function.
 *
 * The expression wants UT1. UTC is passed instead; `frames.ts` says how
 * large that is.
 */
export function greenwichSiderealTimeRad(timeMs: EpochMs): number {
  const t = julianCenturiesSinceJ2000(timeMs);
  const seconds =
    67_310.548_41 +
    (876_600 * 3600 + 8_640_184.812_866) * t +
    0.093_104 * t * t -
    6.2e-6 * t * t * t;
  const turn = 2 * Math.PI;
  // 86,400 seconds of sidereal time are one turn.
  const angle = (((seconds % SECONDS_PER_DAY) / SECONDS_PER_DAY) * turn) % turn;
  return angle < 0 ? angle + turn : angle;
}

const UTC_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?Z?$/;

/**
 * Reads a timestamp of the form `2026-11-30T18:34:30.789408`, with or without
 * a final `Z`, as UTC. Returns `null` for anything else.
 *
 * The publisher writes an element set's epoch in this form without a zone
 * letter. `new Date(text)` would read such text as local time, so it is not
 * used. Digits beyond the millisecond are kept as a fraction of a millisecond.
 * A second of 60 (a leap second) is refused: the publisher does not write one,
 * and this project's time scale has no place for it.
 */
export function parseUtcTimestamp(text: string): EpochMs | null {
  const match = UTC_TIMESTAMP.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return null;
  const wholeMs = Date.UTC(year, month - 1, day, hour, minute, second);
  // Date.UTC rolls an impossible day (30 February) into the next month and
  // reads a year below 100 as 19xx. Both are refused by reading the date back.
  const back = new Date(wholeMs);
  if (
    back.getUTCFullYear() !== year ||
    back.getUTCMonth() !== month - 1 ||
    back.getUTCDate() !== day
  ) {
    return null;
  }
  const fraction = match[7];
  return fraction === undefined ? wholeMs : wholeMs + Number(`0.${fraction}`) * MS_PER_SECOND;
}

/** An instant as `2026-11-30T18:34:30Z`: UTC, to the whole second, rounded down. */
export function formatUtcTimestamp(timeMs: EpochMs): string {
  const wholeSecondMs = Math.floor(timeMs / MS_PER_SECOND) * MS_PER_SECOND;
  return `${new Date(wholeSecondMs).toISOString().slice(0, 19)}Z`;
}
