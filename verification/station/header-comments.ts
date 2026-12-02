/**
 * What the trajectory file's COMMENT lines say, and above all whether they
 * list a manoeuvre.
 *
 * An element set knows nothing of a burn that comes after it was made, so a
 * comparison taken after a listed manoeuvre would measure the manoeuvre and
 * not the orbit model. The publisher lists coming events in the header as
 * comment lines. Every comment line is sorted into exactly one of:
 *
 *  - known: a line whose form is known and says nothing about an event;
 *  - event: a row of the event table, with its time and velocity change;
 *  - unrecognised: anything else.
 *
 * An unrecognised line is never passed over: the run that meets one is not
 * counted until a person has read the line (see docs/station.md).
 *
 * The forms of the known lines were read from a saved copy of the file
 * (fixtures/). The form of the event table was not in that copy, which
 * listed no event. It is written here from the publisher's usual layout and
 * has not been checked against a file that lists an event, so it is held to
 * the rule above: a row that does not fit exactly is unrecognised.
 */
import type { EpochMs } from '../../src/core/types.ts';

/** A row of the header's event table. */
export interface HeaderEvent {
  /** The comment line as printed. */
  readonly line: string;
  readonly name: string;
  /** Time of ignition as printed: day of year and time, `DDD:HH:MM:SS.sss`. */
  readonly timeText: string;
  readonly timeMs: EpochMs;
  /** Velocity change in metres per second as printed. */
  readonly deltaVMS: number;
  /** True when the velocity change is not zero: the station's orbit changes. */
  readonly isManoeuvre: boolean;
}

export interface HeaderComments {
  readonly known: readonly string[];
  readonly events: readonly HeaderEvent[];
  readonly unrecognised: readonly string[];
}

/** Lines that carry no event. Each pattern must match the whole line. */
const KNOWN_LINES: readonly RegExp[] = [
  /^$/,
  /^Source: This file was produced by the TOPO office within FOD at JSC\.$/,
  /^Units are in kg and m\^2$/,
  /^MASS=\d+(\.\d+)?$/,
  /^DRAG_AREA=\d+(\.\d+)?$/,
  /^DRAG_COEFF=\d+(\.\d+)?$/,
  /^SOLAR_RAD_AREA=\d+(\.\d+)?$/,
  /^SOLAR_RAD_COEFF=\d+(\.\d+)?$/,
  /^Orbits start at the ascending node epoch$/,
  /^ISS (first|last) asc\. node ?: EPOCH = \S+ \$ ORBIT = \d+ \$ LAN\(DEG\) = -?\d+(\.\d+)?$/,
];

/** Lines that frame the event table and carry no event themselves. */
const TABLE_FRAME_LINES: readonly RegExp[] = [
  /^Begin sequence of events$/,
  /^End sequence of events$/,
  /^TRAJECTORY EVENT SUMMARY:$/,
  /^[=-]{10,}$/,
  /^\|.*\|$/,
  // The second line of a row: the same values in imperial units, in brackets.
  /^(\(\s*-?\d+(\.\d+)?\s*\)\s*)+$/,
];

const EVENT_ROW = /^(\S.*?)\s+(\d{3}):(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)((?:\s+-?\d+(?:\.\d+)?)+)$/;

const DAY_MS = 86_400_000;

/**
 * The instant of a `DDD:HH:MM:SS` time. The year is not printed: it is the
 * one year that puts the time inside the file's own span, with a margin of
 * thirty days; none or more than one gives no instant.
 */
function dayOfYearTimeMs(
  dayOfYear: number,
  hour: number,
  minute: number,
  second: number,
  spanStartMs: EpochMs,
  spanStopMs: EpochMs,
): EpochMs | undefined {
  if (dayOfYear < 1 || dayOfYear > 366 || hour > 23 || minute > 59 || second >= 61) {
    return undefined;
  }
  const firstYear = new Date(spanStartMs).getUTCFullYear() - 1;
  const lastYear = new Date(spanStopMs).getUTCFullYear() + 1;
  const fits: EpochMs[] = [];
  for (let year = firstYear; year <= lastYear; year += 1) {
    const timeMs =
      Date.UTC(year, 0, 1) +
      (dayOfYear - 1) * DAY_MS +
      hour * 3_600_000 +
      minute * 60_000 +
      second * 1000;
    if (new Date(timeMs).getUTCFullYear() !== year) continue;
    if (timeMs >= spanStartMs - 30 * DAY_MS && timeMs <= spanStopMs + 30 * DAY_MS) {
      fits.push(timeMs);
    }
  }
  return fits.length === 1 ? fits[0] : undefined;
}

/**
 * Sorts the file's comment lines. `spanStartMs` and `spanStopMs` are the
 * first and last usable times of the file, used to give an event its year.
 */
export function readHeaderComments(
  comments: readonly string[],
  spanStartMs: EpochMs,
  spanStopMs: EpochMs,
): HeaderComments {
  const known: string[] = [];
  const events: HeaderEvent[] = [];
  const unrecognised: string[] = [];

  for (const comment of comments) {
    const line = comment.trim();
    if (KNOWN_LINES.some((pattern) => pattern.test(line))) {
      known.push(comment);
      continue;
    }
    if (TABLE_FRAME_LINES.some((pattern) => pattern.test(line))) {
      known.push(comment);
      continue;
    }
    const row = EVENT_ROW.exec(line);
    if (row) {
      const values = (row[6] ?? '').trim().split(/\s+/).map(Number);
      // The columns after the time are the velocity change and the two orbit
      // heights, with the orbit number before them when the table carries it.
      const deltaVMS =
        values.length === 3 ? values[0] : values.length === 4 ? values[1] : undefined;
      const timeMs = dayOfYearTimeMs(
        Number(row[2]),
        Number(row[3]),
        Number(row[4]),
        Number(row[5]),
        spanStartMs,
        spanStopMs,
      );
      if (deltaVMS !== undefined && timeMs !== undefined) {
        events.push({
          line: comment,
          name: (row[1] ?? '').trim(),
          timeText: `${row[2]}:${row[3]}:${row[4]}:${row[5]}`,
          timeMs,
          deltaVMS,
          isManoeuvre: deltaVMS !== 0,
        });
        continue;
      }
    }
    unrecognised.push(comment);
  }
  return { known, events, unrecognised };
}
