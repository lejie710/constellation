/**
 * Reader of the published station trajectory: a CCSDS Orbit Ephemeris Message
 * (OEM, version 2.0) in its plain-text form, one segment, as NASA publishes
 * it for the International Space Station.
 *
 * The reader is strict. A line it does not understand stops it with the line
 * number, because a silently skipped line could be a state vector or a note
 * about a manoeuvre.
 */
import type { EpochMs, Vector3 } from '../../src/core/types.ts';
import { parseUtc } from './utc.ts';

/** One state vector of the file. */
export interface OemState {
  /** The time exactly as printed in the file. */
  readonly timeText: string;
  readonly timeMs: EpochMs;
  /** Position in kilometres, in the file's reference frame. */
  readonly positionKm: Vector3;
  /** Velocity in kilometres per second, in the file's reference frame. */
  readonly velocityKmS: Vector3;
}

/** The file as read. */
export interface OemFile {
  /** `KEY = value` lines before the metadata block. */
  readonly header: Readonly<Record<string, string>>;
  /** `KEY = value` lines between META_START and META_STOP. */
  readonly metadata: Readonly<Record<string, string>>;
  /** Every COMMENT line, in file order, without the word COMMENT. */
  readonly comments: readonly string[];
  readonly states: readonly OemState[];
}

const KEY_VALUE = /^([A-Z_]+)\s*=\s*(.*)$/;

/** Reads the text of an OEM file. Throws on anything unexpected. */
export function parseOem(text: string): OemFile {
  const header: Record<string, string> = {};
  const metadata: Record<string, string> = {};
  const comments: string[] = [];
  const states: OemState[] = [];
  let where: 'header' | 'metadata' | 'data' = 'header';
  let metadataBlocks = 0;

  const lines = text.split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    const fail = (why: string): never => {
      throw new Error(`trajectory file, line ${index + 1}: ${why}: "${raw}"`);
    };
    if (line === '') continue;
    if (line === 'COMMENT' || line.startsWith('COMMENT ')) {
      comments.push(line.slice('COMMENT'.length).trim());
      continue;
    }
    if (line === 'META_START') {
      metadataBlocks += 1;
      if (metadataBlocks > 1) fail('a second segment, which this reader does not handle');
      where = 'metadata';
      continue;
    }
    if (line === 'META_STOP') {
      if (where !== 'metadata') fail('META_STOP without META_START');
      where = 'data';
      continue;
    }
    if (where === 'data') {
      const fields = line.split(/\s+/);
      if (fields.length !== 7) fail('expected a time and six numbers');
      const numbers = fields.slice(1).map(Number);
      if (numbers.some((value) => !Number.isFinite(value))) fail('a value is not a number');
      let timeMs = 0;
      try {
        timeMs = parseUtc(fields[0] ?? '');
      } catch {
        fail('the time cannot be read');
      }
      const previous = states[states.length - 1];
      if (previous && !(timeMs > previous.timeMs)) fail('times are not increasing');
      const [x, y, z, vx, vy, vz] = numbers as [number, number, number, number, number, number];
      states.push({
        timeText: fields[0] ?? '',
        timeMs,
        positionKm: { x, y, z },
        velocityKmS: { x: vx, y: vy, z: vz },
      });
      continue;
    }
    const pair = KEY_VALUE.exec(line);
    if (!pair) return fail('expected KEY = value');
    const target = where === 'header' ? header : metadata;
    const key = pair[1] ?? '';
    if (key in target) fail('the key appears twice');
    target[key] = (pair[2] ?? '').trim();
  }

  if (where !== 'data') throw new Error('trajectory file: no metadata block was closed');
  if (states.length === 0) throw new Error('trajectory file: no state vector');
  return { header, metadata, comments, states };
}

/**
 * What the comparison relies on in the file's header. Each entry is the key,
 * where it sits, and the value the comparison was written for.
 */
export const EXPECTED_STATION_FIELDS: readonly {
  readonly block: 'header' | 'metadata';
  readonly key: string;
  readonly value: string;
}[] = [
  { block: 'header', key: 'CCSDS_OEM_VERS', value: '2.0' },
  { block: 'header', key: 'ORIGINATOR', value: 'NASA/JSC/FOD/TOPO' },
  { block: 'metadata', key: 'OBJECT_NAME', value: 'ISS' },
  { block: 'metadata', key: 'OBJECT_ID', value: '1998-067-A' },
  { block: 'metadata', key: 'CENTER_NAME', value: 'EARTH' },
  { block: 'metadata', key: 'REF_FRAME', value: 'EME2000' },
  { block: 'metadata', key: 'TIME_SYSTEM', value: 'UTC' },
];

/**
 * Every key the trajectory file carries, as it was when the comparison was
 * written. A key that is not here is how the publisher would announce a
 * change of meaning (a frame epoch, another interpolation, other units), so
 * it is reported and the run stops.
 */
export const KNOWN_STATION_KEYS: {
  readonly header: readonly string[];
  readonly metadata: readonly string[];
} = {
  header: ['CCSDS_OEM_VERS', 'CREATION_DATE', 'ORIGINATOR'],
  metadata: [
    'OBJECT_NAME',
    'OBJECT_ID',
    'CENTER_NAME',
    'REF_FRAME',
    'TIME_SYSTEM',
    'START_TIME',
    'USEABLE_START_TIME',
    'USEABLE_STOP_TIME',
    'STOP_TIME',
  ],
};

/** The header times the comparison reads, by where each sits. */
const STATION_TIME_KEYS: readonly {
  readonly block: 'header' | 'metadata';
  readonly key: string;
}[] = [
  { block: 'header', key: 'CREATION_DATE' },
  { block: 'metadata', key: 'USEABLE_START_TIME' },
  { block: 'metadata', key: 'USEABLE_STOP_TIME' },
];

/** The times the comparison reads from the header, as instants. */
export interface StationFileTimes {
  readonly creationMs: EpochMs;
  readonly usableStartMs: EpochMs;
  readonly usableStopMs: EpochMs;
}

/**
 * Checks that the file is the station trajectory the comparison was written
 * for: the object, centre, frame and time system it expects, no key it does
 * not know, and header times that can be read. Returns every difference
 * found; an empty list means the file is as expected.
 */
export function stationFileProblems(file: OemFile): string[] {
  const problems: string[] = [];
  for (const { block, key, value } of EXPECTED_STATION_FIELDS) {
    const found = (block === 'header' ? file.header : file.metadata)[key];
    if (found === undefined) problems.push(`${key} is missing`);
    else if (found.toUpperCase() !== value) problems.push(`${key} is "${found}", not "${value}"`);
  }
  for (const block of ['header', 'metadata'] as const) {
    for (const key of Object.keys(file[block])) {
      if (!KNOWN_STATION_KEYS[block].includes(key)) {
        problems.push(
          `${key} is a key this comparison does not know ("${file[block][key] ?? ''}")`,
        );
      }
    }
  }
  for (const { block, key } of STATION_TIME_KEYS) {
    const found = file[block][key];
    if (found === undefined) {
      problems.push(`${key} is missing`);
      continue;
    }
    try {
      parseUtc(found);
    } catch {
      problems.push(`${key} cannot be read as a UTC date and time: "${found}"`);
    }
  }
  return problems;
}

/** Reads the header's times. Call after {@link stationFileProblems} returned nothing. */
export function stationFileTimes(file: OemFile): StationFileTimes {
  return {
    creationMs: parseUtc(file.header['CREATION_DATE'] ?? ''),
    usableStartMs: parseUtc(file.metadata['USEABLE_START_TIME'] ?? ''),
    usableStopMs: parseUtc(file.metadata['USEABLE_STOP_TIME'] ?? ''),
  };
}
