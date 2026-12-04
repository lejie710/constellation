/**
 * Reads an element-set file in the publisher's CSV form: the snapshot's
 * `elements.csv` and a live refresh are the same format, so this is the only
 * reader. Every field is kept as the text that was read; turning text into
 * numbers is `record.ts`.
 */
import { ELEMENT_SET_COLUMNS, type ElementSetRow } from '../core/types.ts';

/** The rows of an element-set file, and the lines that are not rows. */
export interface ParsedElements {
  readonly rows: readonly ElementSetRow[];
  /** Lines that do not have exactly the seventeen fields, by line number (the header is line 1). */
  readonly malformedLines: readonly number[];
}

/**
 * Splits one CSV line into fields. A field may be wrapped in double quotes,
 * inside which a comma is text and a doubled quote is one quote. Returns
 * `null` when a quote is left open.
 */
export function splitCsvLine(line: string): string[] | null {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (line[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') {
      fields.push(field);
      field = '';
    } else field += c;
  }
  if (quoted) return null;
  fields.push(field);
  return fields;
}

/**
 * Parses element-set CSV text. Lines may end in a line feed or in a carriage
 * return and a line feed; the publisher uses the second, the snapshot the
 * first. Throws when the header is not the seventeen published column names
 * in the published order, because then nothing in the file can be trusted to
 * be in its column.
 */
export function parseElementsCsv(text: string): ParsedElements {
  const lines = text.split(/\r?\n/);
  const header = lines[0] ?? '';
  const expected = ELEMENT_SET_COLUMNS.join(',');
  // A byte order mark is not part of the header's text.
  if (header.replace(/^\uFEFF/, '') !== expected) {
    throw new Error(
      `Not an element-set file: the first line is "${header.slice(0, 80)}", expected "${expected}"`,
    );
  }
  const rows: ElementSetRow[] = [];
  const malformedLines: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (line === '') continue;
    const fields = splitCsvLine(line);
    if (fields?.length !== ELEMENT_SET_COLUMNS.length) {
      malformedLines.push(i + 1);
      continue;
    }
    rows.push(
      Object.fromEntries(
        ELEMENT_SET_COLUMNS.map((name, k) => [name, fields[k] ?? '']),
      ) as unknown as ElementSetRow,
    );
  }
  return { rows, malformedLines };
}
