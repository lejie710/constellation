/**
 * Reading and writing instants in UTC. Every instant in this folder is a
 * number of milliseconds since 1970-01-01T00:00:00Z, which may carry a
 * fraction: an element-set epoch is published to the microsecond.
 */
import type { EpochMs } from '../../src/core/types.ts';

const UTC_TEXT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?Z?$/;

/** Reads `YYYY-MM-DDTHH:MM:SS[.fraction][Z]` as UTC. Refuses anything else. */
export function parseUtc(text: string): EpochMs {
  const match = UTC_TEXT.exec(text.trim());
  if (!match) throw new Error(`not a UTC date and time: "${text}"`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const wholeMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const back = new Date(wholeMs);
  // Date.UTC rolls an impossible date over (30 February becomes 2 March): refuse it instead.
  if (
    back.getUTCFullYear() !== year ||
    back.getUTCMonth() !== month - 1 ||
    back.getUTCDate() !== day ||
    back.getUTCHours() !== hour ||
    back.getUTCMinutes() !== minute ||
    back.getUTCSeconds() !== second
  ) {
    throw new Error(`not a real UTC date and time: "${text}"`);
  }
  return wholeMs + Number(match[7] ?? '0') * 1000;
}

/** Writes an instant as `YYYY-MM-DDTHH:MM:SS.mmmZ`. */
export function formatUtc(timeMs: EpochMs): string {
  return new Date(Math.round(timeMs)).toISOString();
}

/** The UTC calendar date of an instant, `YYYY-MM-DD`. */
export function utcDate(timeMs: EpochMs): string {
  return formatUtc(timeMs).slice(0, 10);
}
