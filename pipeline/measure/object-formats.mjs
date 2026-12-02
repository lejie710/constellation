// Measures six ways of shipping the drawn objects to the page, so that the
// choice of format rests on numbers:
//
//   csv               data/snapshot/elements.csv + data/snapshot/drawn.csv, as shipped
//   csv-ten-columns   the ten columns the orbit model and the labels read, as CSV
//   text-columns      the same ten columns written one column after another
//   text-columns-all  all seventeen columns written one column after another
//   json-columns      one JSON document holding one array per column
//   binary            one file of typed arrays and a block of names
//
// The first four copy every field as the text the publisher wrote; the last
// two print or store the numbers again. The three text candidates other than
// the shipped one are measured with drawn.csv beside them, as the shipped one is.
//
// For each it records the size as stored, with gzip and with brotli, and the
// time Node takes to turn the bytes into the arrays of numbers the orbit
// model needs. It also checks that every candidate decodes to bit-identical
// numbers in the columns it carries, so the comparison is between equal contents.
//
// Run from the repository root:  node pipeline/measure/object-formats.mjs
// Writes evidence/pipeline/object-format.json and object-format.md.

import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { TextDecoder } from 'node:util';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { arch, availableParallelism, release, type } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMAND = 'node pipeline/measure/object-formats.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const snapshot = join(root, 'data', 'snapshot');
const evidence = join(root, 'evidence', 'pipeline');
// The connection speed of the declared first-paint measure, in megabits a second.
const THROTTLED_MBIT_S = 1.6;
const WARM_UP_RUNS = 5;
const TIMED_RUNS = 25;

// The fields of an element set that are numbers for the orbit model.
const NUMBER_FIELDS = [
  'MEAN_MOTION',
  'ECCENTRICITY',
  'INCLINATION',
  'RA_OF_ASC_NODE',
  'ARG_OF_PERICENTER',
  'MEAN_ANOMALY',
  'BSTAR',
  'MEAN_MOTION_DOT',
  'MEAN_MOTION_DDOT',
];
const CLASSES = [
  'payload_working',
  'payload_not_working',
  'payload_status_not_recorded',
  'rocket_body',
  'debris',
  'unknown',
];

/** Milliseconds since 1970 of an epoch written as ISO 8601 without a zone, which is UTC. */
function epochMs(text) {
  const wholeSeconds = Date.parse(`${text.slice(0, 19)}Z`);
  const fraction = text.length > 19 ? Number(`0${text.slice(19)}`) : 0;
  return wholeSeconds + fraction * 1000;
}

/** The decoded form every candidate must produce. */
function emptyObjects(count) {
  return {
    count,
    noradId: new Uint32Array(count),
    epochMs: new Float64Array(count),
    numbers: Object.fromEntries(NUMBER_FIELDS.map((name) => [name, new Float64Array(count)])),
    revAtEpoch: new Uint32Array(count),
    elementSetNo: new Uint16Array(count),
    classIndex: new Uint8Array(count),
    starlink: new Uint8Array(count),
    launchYear: new Uint16Array(count),
    name: new Array(count),
    objectId: new Array(count),
  };
}

// --- candidate 1: the two CSV files as shipped -------------------------------

function decodeCsv(elementsBytes, drawnBytes) {
  const lines = new TextDecoder().decode(elementsBytes).split('\n');
  const header = lines[0].split(',');
  const at = Object.fromEntries(header.map((name, index) => [name, index]));
  const count = lines.length - 2; // a header and a final empty piece
  const out = emptyObjects(count);
  const numberAt = NUMBER_FIELDS.map((name) => at[name]);
  for (let i = 0; i < count; i += 1) {
    const field = lines[i + 1].split(',');
    out.name[i] = field[at.OBJECT_NAME];
    out.objectId[i] = field[at.OBJECT_ID];
    out.noradId[i] = Number(field[at.NORAD_CAT_ID]);
    out.epochMs[i] = epochMs(field[at.EPOCH]);
    out.revAtEpoch[i] = Number(field[at.REV_AT_EPOCH]);
    out.elementSetNo[i] = Number(field[at.ELEMENT_SET_NO]);
    for (let k = 0; k < NUMBER_FIELDS.length; k += 1) {
      out.numbers[NUMBER_FIELDS[k]][i] = Number(field[numberAt[k]]);
    }
  }
  const drawn = new TextDecoder().decode(drawnBytes).split('\n');
  for (let i = 0; i < count; i += 1) {
    const field = drawn[i + 1].split(',');
    out.classIndex[i] = CLASSES.indexOf(field[1]);
    out.starlink[i] = field[2] === 'Starlink' ? 1 : 0;
    out.launchYear[i] = Number(field[3]);
  }
  return out;
}

// --- candidates that keep the publisher's text ----------------------------------
// Ten columns: what the orbit model's propagation reads, plus the name and the
// catalogue number. Not carried: the object identifier, the two mean motion
// derivatives, the ephemeris type, the classification, the element set number
// and the revolution number.

const TEN_COLUMNS = [
  'OBJECT_NAME',
  'EPOCH',
  'MEAN_MOTION',
  'ECCENTRICITY',
  'INCLINATION',
  'RA_OF_ASC_NODE',
  'ARG_OF_PERICENTER',
  'MEAN_ANOMALY',
  'NORAD_CAT_ID',
  'BSTAR',
];
// Between two fields of one column: a character no field contains.
const UNIT_SEPARATOR = String.fromCharCode(31);

/** The data rows of elements.csv as arrays of text, with the header's column positions. */
function elementRows(elementsBytes) {
  const lines = new TextDecoder().decode(elementsBytes).split('\n');
  const header = lines[0].split(',');
  return {
    header,
    at: Object.fromEntries(header.map((name, index) => [name, index])),
    rows: lines.slice(1, -1).map((line) => line.split(',')),
  };
}

/** The named columns as CSV: a header line, then one line per object. */
function encodeCsvColumns(elementsBytes, names) {
  const { at, rows } = elementRows(elementsBytes);
  const lines = [names.join(','), ...rows.map((row) => names.map((n) => row[at[n]]).join(','))];
  return Buffer.from(`${lines.join('\n')}\n`);
}

/** The named columns one after another: a header line, then one line per column. */
function encodeTextColumns(elementsBytes, names) {
  const { at, rows } = elementRows(elementsBytes);
  const lines = [
    names.join(','),
    ...names.map((n) => rows.map((row) => row[at[n]]).join(UNIT_SEPARATOR)),
  ];
  return Buffer.from(`${lines.join('\n')}\n`);
}

/** Fills the decoded form from a function that gives the text of one field of one object. */
function fillFromText(count, names, textOf, drawnBytes) {
  const out = emptyObjects(count);
  const has = (name) => names.includes(name);
  for (let i = 0; i < count; i += 1) {
    out.name[i] = textOf('OBJECT_NAME', i);
    out.noradId[i] = Number(textOf('NORAD_CAT_ID', i));
    out.epochMs[i] = epochMs(textOf('EPOCH', i));
    if (has('OBJECT_ID')) out.objectId[i] = textOf('OBJECT_ID', i);
    if (has('REV_AT_EPOCH')) out.revAtEpoch[i] = Number(textOf('REV_AT_EPOCH', i));
    if (has('ELEMENT_SET_NO')) out.elementSetNo[i] = Number(textOf('ELEMENT_SET_NO', i));
  }
  for (const name of NUMBER_FIELDS) {
    if (!has(name)) continue;
    const column = out.numbers[name];
    for (let i = 0; i < count; i += 1) column[i] = Number(textOf(name, i));
  }
  const drawn = new TextDecoder().decode(drawnBytes).split('\n');
  for (let i = 0; i < count; i += 1) {
    const field = drawn[i + 1].split(',');
    out.classIndex[i] = CLASSES.indexOf(field[1]);
    out.starlink[i] = field[2] === 'Starlink' ? 1 : 0;
    out.launchYear[i] = Number(field[3]);
  }
  return out;
}

function decodeCsvColumns(bytes, drawnBytes) {
  const lines = new TextDecoder().decode(bytes).split('\n');
  const names = lines[0].split(',');
  const at = Object.fromEntries(names.map((name, index) => [name, index]));
  const rows = lines.slice(1, -1).map((line) => line.split(','));
  return fillFromText(rows.length, names, (name, i) => rows[i][at[name]], drawnBytes);
}

function decodeTextColumns(bytes, drawnBytes) {
  const lines = new TextDecoder().decode(bytes).split('\n');
  const names = lines[0].split(',');
  const columns = Object.fromEntries(
    names.map((name, index) => [name, lines[index + 1].split(UNIT_SEPARATOR)]),
  );
  const count = columns.NORAD_CAT_ID.length;
  return fillFromText(count, names, (name, i) => columns[name][i], drawnBytes);
}

// --- candidate: one JSON document of column arrays -----------------------------

function encodeJson(objects) {
  const columns = {
    noradId: Array.from(objects.noradId),
    name: objects.name,
    objectId: objects.objectId,
    epochMs: Array.from(objects.epochMs),
    revAtEpoch: Array.from(objects.revAtEpoch),
    elementSetNo: Array.from(objects.elementSetNo),
    classIndex: Array.from(objects.classIndex),
    starlink: Array.from(objects.starlink),
    launchYear: Array.from(objects.launchYear),
  };
  for (const name of NUMBER_FIELDS) columns[name] = Array.from(objects.numbers[name]);
  return Buffer.from(JSON.stringify({ classes: CLASSES, count: objects.count, columns }));
}

function decodeJson(bytes) {
  const { count, columns } = JSON.parse(new TextDecoder().decode(bytes));
  const out = emptyObjects(count);
  out.noradId.set(columns.noradId);
  out.epochMs.set(columns.epochMs);
  out.revAtEpoch.set(columns.revAtEpoch);
  out.elementSetNo.set(columns.elementSetNo);
  out.classIndex.set(columns.classIndex);
  out.starlink.set(columns.starlink);
  out.launchYear.set(columns.launchYear);
  out.name = columns.name;
  out.objectId = columns.objectId;
  for (const name of NUMBER_FIELDS) out.numbers[name].set(columns[name]);
  return out;
}

// --- candidate 3: typed arrays in one binary file ------------------------------
// Layout, little-endian: count (uint32), length of the text block (uint32),
// then the columns in the order below, widest first so each is aligned, then
// the names and designators as UTF-8 lines.

function encodeBinary(objects) {
  const text = Buffer.from(`${objects.name.join('\n')}\n${objects.objectId.join('\n')}`, 'utf8');
  const parts = [
    new Uint32Array([objects.count, text.length]),
    objects.epochMs,
    ...NUMBER_FIELDS.map((name) => objects.numbers[name]),
    objects.noradId,
    objects.revAtEpoch,
    objects.elementSetNo,
    objects.launchYear,
    objects.classIndex,
    objects.starlink,
  ];
  return Buffer.concat([
    ...parts.map((part) => Buffer.from(part.buffer, part.byteOffset, part.byteLength)),
    text,
  ]);
}

function decodeBinary(bytes) {
  // A copy into a fresh buffer, as a browser's fetch gives one, so views are aligned.
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const [count, textLength] = new Uint32Array(buffer, 0, 2);
  const out = emptyObjects(count);
  let offset = 8;
  const take = (Type) => {
    const view = new Type(buffer, offset, count);
    offset += count * Type.BYTES_PER_ELEMENT;
    return view;
  };
  out.epochMs = take(Float64Array);
  for (const name of NUMBER_FIELDS) out.numbers[name] = take(Float64Array);
  out.noradId = take(Uint32Array);
  out.revAtEpoch = take(Uint32Array);
  out.elementSetNo = take(Uint16Array);
  out.launchYear = take(Uint16Array);
  out.classIndex = take(Uint8Array);
  out.starlink = take(Uint8Array);
  const lines = new TextDecoder().decode(new Uint8Array(buffer, offset, textLength)).split('\n');
  out.name = lines.slice(0, count);
  out.objectId = lines.slice(count);
  return out;
}

// --- measuring -----------------------------------------------------------------

/** Whether two decoded forms agree, bit for bit, in the columns named (all when none is named). */
function sameObjects(a, b, names = null) {
  const sameArray = (x, y) =>
    x.length === y.length && x.every((value, i) => Object.is(value, y[i]));
  const has = (name) => names === null || names.includes(name);
  return (
    a.count === b.count &&
    sameArray(a.noradId, b.noradId) &&
    sameArray(a.epochMs, b.epochMs) &&
    NUMBER_FIELDS.every((name) => !has(name) || sameArray(a.numbers[name], b.numbers[name])) &&
    (!has('REV_AT_EPOCH') || sameArray(a.revAtEpoch, b.revAtEpoch)) &&
    (!has('ELEMENT_SET_NO') || sameArray(a.elementSetNo, b.elementSetNo)) &&
    sameArray(a.classIndex, b.classIndex) &&
    sameArray(a.starlink, b.starlink) &&
    sameArray(a.launchYear, b.launchYear) &&
    sameArray(a.name, b.name) &&
    (!has('OBJECT_ID') || sameArray(a.objectId, b.objectId))
  );
}

function sizes(buffers) {
  const sum = (measure) => buffers.reduce((total, buffer) => total + measure(buffer), 0);
  return {
    bytes: sum((b) => b.length),
    gzip_bytes: sum((b) => gzipSync(b, { level: 9 }).length),
    brotli_bytes: sum(
      (b) =>
        brotliCompressSync(b, {
          params: {
            [constants.BROTLI_PARAM_QUALITY]: 11,
            [constants.BROTLI_PARAM_SIZE_HINT]: b.length,
          },
        }).length,
    ),
  };
}

function timeDecode(decode) {
  for (let i = 0; i < WARM_UP_RUNS; i += 1) decode();
  const times = [];
  for (let i = 0; i < TIMED_RUNS; i += 1) {
    const start = performance.now();
    decode();
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const round = (value) => Math.round(value * 100) / 100;
  return {
    median_ms: round(times[(TIMED_RUNS - 1) / 2]),
    fastest_ms: round(times[0]),
    slowest_ms: round(times[TIMED_RUNS - 1]),
  };
}

const elementsBytes = readFileSync(join(snapshot, 'elements.csv'));
const drawnBytes = readFileSync(join(snapshot, 'drawn.csv'));
const catalogueBytes = readFileSync(join(snapshot, 'catalogue.csv'));
const reference = decodeCsv(elementsBytes, drawnBytes);
const jsonBytes = encodeJson(reference);
const binaryBytes = encodeBinary(reference);
const allColumns = elementRows(elementsBytes).header;
const csvTenBytes = encodeCsvColumns(elementsBytes, TEN_COLUMNS);
const textTenBytes = encodeTextColumns(elementsBytes, TEN_COLUMNS);
const textAllBytes = encodeTextColumns(elementsBytes, allColumns);

const candidates = [
  {
    id: 'csv',
    what: "elements.csv in the publisher's own form plus drawn.csv, as shipped",
    files: ['elements.csv', 'drawn.csv'],
    keeps_the_publishers_text: true,
    columns_carried: allColumns.length,
    ...sizes([elementsBytes, drawnBytes]),
    decodes_to_the_same_numbers: true,
    parse: timeDecode(() => decodeCsv(elementsBytes, drawnBytes)),
  },
  {
    id: 'csv-ten-columns',
    what: 'ten of the seventeen columns as CSV, every field as the publisher wrote it, plus drawn.csv',
    files: ['(not shipped; built in memory by this script)', 'drawn.csv'],
    keeps_the_publishers_text: true,
    columns_carried: TEN_COLUMNS.length,
    ...sizes([csvTenBytes, drawnBytes]),
    decodes_to_the_same_numbers: sameObjects(
      reference,
      decodeCsvColumns(csvTenBytes, drawnBytes),
      TEN_COLUMNS,
    ),
    parse: timeDecode(() => decodeCsvColumns(csvTenBytes, drawnBytes)),
  },
  {
    id: 'text-columns',
    what: 'the same ten columns written one column after another, every field as the publisher wrote it, plus drawn.csv',
    files: ['(not shipped; built in memory by this script)', 'drawn.csv'],
    keeps_the_publishers_text: true,
    columns_carried: TEN_COLUMNS.length,
    ...sizes([textTenBytes, drawnBytes]),
    decodes_to_the_same_numbers: sameObjects(
      reference,
      decodeTextColumns(textTenBytes, drawnBytes),
      TEN_COLUMNS,
    ),
    parse: timeDecode(() => decodeTextColumns(textTenBytes, drawnBytes)),
  },
  {
    id: 'text-columns-all',
    what: 'all seventeen columns written one column after another, every field as the publisher wrote it, plus drawn.csv',
    files: ['(not shipped; built in memory by this script)', 'drawn.csv'],
    keeps_the_publishers_text: true,
    columns_carried: allColumns.length,
    ...sizes([textAllBytes, drawnBytes]),
    decodes_to_the_same_numbers: sameObjects(
      reference,
      decodeTextColumns(textAllBytes, drawnBytes),
    ),
    parse: timeDecode(() => decodeTextColumns(textAllBytes, drawnBytes)),
  },
  {
    id: 'json-columns',
    what: 'one JSON document with one array per column, numbers printed by JSON.stringify',
    files: ['(not shipped; built in memory by this script)'],
    keeps_the_publishers_text: false,
    columns_carried: allColumns.length,
    ...sizes([jsonBytes]),
    decodes_to_the_same_numbers: sameObjects(reference, decodeJson(jsonBytes)),
    parse: timeDecode(() => decodeJson(jsonBytes)),
  },
  {
    id: 'binary',
    what: 'one file of typed arrays (64-bit floats for the orbit fields) and a block of names',
    files: ['(not shipped; built in memory by this script)'],
    keeps_the_publishers_text: false,
    columns_carried: allColumns.length,
    ...sizes([binaryBytes]),
    decodes_to_the_same_numbers: sameObjects(reference, decodeBinary(binaryBytes)),
    parse: timeDecode(() => decodeBinary(binaryBytes)),
  },
];

const record = {
  command: COMMAND,
  measured_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  system: `${type()} ${release()}, ${arch()}, ${availableParallelism()} logical processors`,
  node: process.version,
  objects: reference.count,
  compression: 'gzip level 9; brotli quality 11',
  timing: `median of ${TIMED_RUNS} runs after ${WARM_UP_RUNS} warm-up runs, in Node, one thread; bytes already in memory, decompression not included`,
  candidates,
  throttled_megabits_per_second: THROTTLED_MBIT_S,
  also_shipped: {
    'elements.csv': sizes([elementsBytes]),
    'drawn.csv': sizes([drawnBytes]),
    'catalogue.csv': sizes([catalogueBytes]),
  },
};

// Transfer time alone at the rate of the declared first-paint measure: arithmetic, not a page load.
const seconds = (bytes) => Math.round((bytes * 8) / (THROTTLED_MBIT_S * 1e5)) / 10;
for (const c of candidates) {
  c.seconds_to_arrive_at_throttled_rate = {
    gzip: seconds(c.gzip_bytes),
    brotli: seconds(c.brotli_bytes),
  };
}

mkdirSync(evidence, { recursive: true });
writeFileSync(join(evidence, 'object-format.json'), `${JSON.stringify(record, null, 2)}\n`);

const n = (value) => value.toLocaleString('en-US');
const shipped = (name) => {
  const size = record.also_shipped[name];
  return `\`${name}\` ${n(size.bytes)} bytes, ${n(size.gzip_bytes)} with gzip, ${n(size.brotli_bytes)} with brotli`;
};
const lines = [
  '# Formats for the drawn objects, measured',
  '',
  `Written by \`${COMMAND}\`. ${candidates.length} ways of shipping the ${n(reference.count)} drawn objects were built from the same snapshot and measured. Each was checked to decode to bit-identical numbers and the same names in the columns it carries.`,
  '',
  `- Measured: ${record.measured_utc}`,
  `- System: ${record.system}; Node ${record.node}`,
  `- Compression: ${record.compression}`,
  `- Parse time: ${record.timing}`,
  '',
  `| Format | Publisher's text kept | Columns of 17 | Bytes | gzip | brotli | Seconds to arrive at ${THROTTLED_MBIT_S} Mbit/s, gzip | The same, brotli | Parse, median ms | Fastest ms | Slowest ms | Same numbers |`,
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...candidates.map(
    (c) =>
      `| \`${c.id}\`: ${c.what} | ${c.keeps_the_publishers_text ? 'yes' : 'no'} | ${c.columns_carried} | ${n(c.bytes)} | ${n(c.gzip_bytes)} | ${n(c.brotli_bytes)} | ${c.seconds_to_arrive_at_throttled_rate.gzip} | ${c.seconds_to_arrive_at_throttled_rate.brotli} | ${c.parse.median_ms} | ${c.parse.fastest_ms} | ${c.parse.slowest_ms} | ${c.decodes_to_the_same_numbers ? 'yes' : 'NO'} |`,
  ),
  '',
  `The seconds to arrive are arithmetic: the compressed bytes over ${THROTTLED_MBIT_S} megabits a second, the rate of the declared first-paint measure. They are not a measurement of a page load.`,
  '',
  `The ten columns of the two shorter candidates are ${TEN_COLUMNS.join(', ')}: what the orbit model's propagation reads, with the name and the catalogue number. A candidate with fewer than seventeen columns cannot fill the \`elements\` table the catalogue questions may read.`,
  '',
  `The two files of the \`csv\` row separately: ${shipped('elements.csv')}; ${shipped('drawn.csv')}.`,
  '',
  `For scale, the file the page loads only for its questions: ${shipped('catalogue.csv')}.`,
  '',
  'Not measured here: parse time in a browser or on a phone, and the time to decompress. The choice made from these numbers is recorded in `docs/decisions.md`.',
  '',
];
writeFileSync(join(evidence, 'object-format.md'), lines.join('\n'));

for (const c of candidates) {
  console.log(
    `${c.id.padEnd(17)} ${n(c.bytes).padStart(10)} bytes  gzip ${n(c.gzip_bytes).padStart(9)}  brotli ${n(c.brotli_bytes).padStart(9)}  parse ${c.parse.median_ms} ms  same numbers: ${c.decodes_to_the_same_numbers}`,
  );
}
console.log('wrote evidence/pipeline/object-format.json');
console.log('wrote evidence/pipeline/object-format.md');
if (!candidates.every((c) => c.decodes_to_the_same_numbers)) process.exit(1);
