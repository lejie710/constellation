/**
 * The words of the first screen that are computed: the one small line under
 * the sentence, the two lines of the ring's label, the observer's clock and
 * the credit. The sentence itself is in the page; its number is printed with
 * `formatCount`.
 */
import { formatCount, formatUtcDate } from './phrases.ts';
import { MS_PER_HOUR } from './time.ts';
import type { EpochMs } from './types.ts';

/** Penang keeps Malaysian time: eight hours ahead of UTC, all year. */
export const PENANG_UTC_OFFSET_HOURS = 8;

/**
 * The share of the objects outside the picture above which the small line
 * says "most" instead of a number: more than half.
 */
export const MOST_SHARE = 0.5;

/**
 * The share of the objects outside the picture that must be higher than the
 * camera for the small line to add "higher up": more than nine in ten.
 */
export const HIGHER_UP_SHARE = 0.9;

/** What the first screen's picture shows of the objects above the observer. */
export interface WindowCount {
  /** Objects above the horizon rule. */
  readonly above: number;
  /** Of those, the ones not visible in the picture. */
  readonly outside: number;
  /** Of the ones not visible, those higher above the ground than the camera. */
  readonly higher: number;
}

/**
 * The one small line of the first screen. It always states the rule; when
 * the picture has been counted it adds how many of the lit points the
 * picture does not show, and where they are when nearly all are higher than
 * the camera. `window` is `null` until the picture has been counted.
 */
export function ruleLine(minElevationDeg: number, window: WindowCount | null): string {
  const rule = `The lit points are more than ${String(minElevationDeg)}° above the horizon.`;
  if (window === null || window.outside === 0) return rule;
  const many =
    window.outside > MOST_SHARE * window.above
      ? 'Most are outside this window'
      : `${formatCount(window.outside)} are outside this window`;
  const where = window.higher > HIGHER_UP_SHARE * window.outside ? ', higher up.' : '.';
  return `${rule} ${many}${where}`;
}

/**
 * The small line when the objects could not be computed: the element sets or
 * the orbit worker did not arrive. The sentence then stands without its
 * number, which is still true, and this line says why.
 */
export function noObjectsLine(): string {
  return 'Their number could not be computed here. Reloading the page may help.';
}

/**
 * The small line when the browser cannot draw the picture: there are no lit
 * points to speak of, so it states the rule of the number and says that the
 * picture is missing.
 */
export function ruleLineWithoutPicture(minElevationDeg: number): string {
  return `Each is more than ${String(minElevationDeg)}° above the horizon. This browser cannot draw the picture.`;
}

/** The two lines of the label on the horizon ring. */
export function ringLabel(
  minElevationDeg: number,
  altitudeKm: number,
): readonly [first: string, second: string] {
  return [
    `${String(minElevationDeg)}° above the horizon,`,
    `for an object ${formatCount(altitudeKm)} km up`,
  ];
}

/**
 * The time of day at a place a fixed number of hours from UTC, as
 * `HH:MM:SS` on a 24-hour clock.
 */
export function formatClock(timeMs: EpochMs, utcOffsetHours: number): string {
  if (!Number.isFinite(timeMs)) {
    throw new RangeError(`An instant must be a number, got ${String(timeMs)}`);
  }
  const shifted = new Date(timeMs + utcOffsetHours * MS_PER_HOUR);
  const two = (value: number): string => String(value).padStart(2, '0');
  return `${two(shifted.getUTCHours())}:${two(shifted.getUTCMinutes())}:${two(shifted.getUTCSeconds())}`;
}

/** The date of the orbit data a page is drawing from. */
export interface OrbitDataDate {
  /** `snapshot`: the files the page shipped with. `refresh`: element sets fetched by this browser. */
  readonly source: 'snapshot' | 'refresh';
  /** When that data was downloaded. */
  readonly atMs: EpochMs;
}

/** Whole hours from `atMs` to `nowMs`, never below zero. */
export function hoursSince(atMs: EpochMs, nowMs: EpochMs): number {
  return Math.max(0, Math.floor((nowMs - atMs) / MS_PER_HOUR));
}

/** A refresh older than this many hours is stated by its day, like a snapshot. */
export const REFRESH_AGE_IN_HOURS_BELOW = 24;

/**
 * The date of the page's orbit data in words, the one place it is worded:
 * the day a snapshot was downloaded ("1 December 2026"), or the age of
 * element sets this browser fetched ("under an hour old", "1 hour old",
 * "5 hours old"), and their day once they are a day old.
 */
export function dataDateWords(data: OrbitDataDate, nowMs: EpochMs): string {
  if (data.source === 'snapshot') return formatUtcDate(data.atMs);
  const hours = hoursSince(data.atMs, nowMs);
  if (hours >= REFRESH_AGE_IN_HOURS_BELOW) return formatUtcDate(data.atMs);
  if (hours === 0) return 'under an hour old';
  return `${formatCount(hours)} ${hours === 1 ? 'hour' : 'hours'} old`;
}

/**
 * The credit in the corner of the picture: whose data it is and its date,
 * as {@link dataDateWords} words it.
 */
export function dataCredit(data: OrbitDataDate, nowMs: EpochMs): string {
  return `CelesTrak data, ${dataDateWords(data, nowMs)}.`;
}

/** When the still pictures were made, in the page's own time: "2 December 2026 at 11:01, Penang time". */
export function stillMadeWords(madeMs: EpochMs): string {
  const local = madeMs + PENANG_UTC_OFFSET_HOURS * MS_PER_HOUR;
  return `${formatUtcDate(local)} at ${formatClock(madeMs, PENANG_UTC_OFFSET_HOURS).slice(0, 5)}, Penang time`;
}

/**
 * The first screen's small line where still pictures stand in for the moving
 * one: it says what the picture is and that the numbers are not the picture's.
 */
export function stillLine(madeMs: EpochMs | null): string {
  return madeMs === null
    ? 'A still picture. The numbers are computed now.'
    : `A still picture, made ${stillMadeWords(madeMs)}. The numbers are computed now.`;
}

/** The one sentence of the page with JavaScript switched off: no number can be computed there. */
export const WITHOUT_SCRIPT_LINE =
  'With JavaScript switched off, only this still picture can be shown.';
