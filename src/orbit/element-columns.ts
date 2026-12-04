/**
 * Reads the element sets written column by column (`elements.orbit.txt` and
 * `elements.other.txt`) back into the publisher's CSV text.
 *
 * The two files hold exactly the fields of `elements.csv` and share no
 * column. Each has a first line with its column names, then one line per
 * column with the field of every row. They exist because they arrive sooner:
 * fields of one column are alike, so a server compresses them further, and
 * the first file holds only what an orbit is computed from, so the first
 * picture waits for fewer bytes. Nothing is parsed or printed again here. The
 * CSV text is rebuilt character for character and handed to the one reader
 * of element sets, so a snapshot and a live refresh are still read by the
 * same code.
 *
 * Given the first file alone, the text is the CSV with the columns of the
 * second file empty in every row. The orbit model reads none of those, so the
 * records built from that text are the records built from `elements.csv`.
 */
import { ELEMENT_COLUMNS_SEPARATOR } from '../core/snapshot.ts';
import { ELEMENT_SET_COLUMNS } from '../core/types.ts';

/** A field as CSV writes it: in quotes only when it holds a comma or a quote. */
function csvField(field: string): string {
  return field.includes(',') || field.includes('"') ? `"${field.replaceAll('"', '""')}"` : field;
}

/** One column-by-column file: its column names and, for each, the field of every row. */
export interface ElementColumns {
  readonly names: readonly string[];
  readonly columns: readonly (readonly string[])[];
  /** Rows the file holds; 0 for a file whose columns are all one empty field. */
  readonly rows: number;
}

/**
 * The columns of a column-by-column file. Throws when the file is not of
 * that form: no final newline, a number of lines other than one per column
 * and one for the names, or columns of different lengths.
 */
export function readElementColumns(text: string): ElementColumns {
  const lines = text.split('\n');
  if (lines.pop() !== '') {
    throw new Error('A column-by-column file must end with a newline');
  }
  const names = (lines[0] ?? '').split(',');
  if (lines.length !== names.length + 1) {
    throw new Error(
      `A column-by-column file of ${String(names.length)} columns must have ${String(names.length + 1)} lines, got ${String(lines.length)}`,
    );
  }
  const columns = lines.slice(1).map((line) => line.split(ELEMENT_COLUMNS_SEPARATOR));
  const length = columns[0]?.length ?? 0;
  if (columns.some((column) => column.length !== length)) {
    throw new Error('The columns of a column-by-column file must all have the same length');
  }
  // A file of no rows holds one empty field per column.
  const empty = columns.every((column) => column.length === 1 && column[0] === '');
  return { names, columns, rows: empty ? 0 : length };
}

/**
 * The element-set CSV text of one or more column-by-column files that
 * together hold columns of an element set: the seventeen published column
 * names, then one line per row. A column that none of the files holds is
 * empty in every row. Throws when a file is not of the form, when a column
 * is not one of the seventeen or is held twice, or when the files do not
 * hold the same number of rows.
 */
export function csvFromElementColumns(...texts: readonly string[]): string {
  const files = texts.map(readElementColumns);
  const rows = files[0]?.rows ?? 0;
  const held = new Map<string, readonly string[]>();
  for (const file of files) {
    if (file.rows !== rows) {
      throw new Error(
        `Column-by-column files of one table must hold the same rows, got ${String(rows)} and ${String(file.rows)}`,
      );
    }
    file.names.forEach((name, at) => {
      if (!(ELEMENT_SET_COLUMNS as readonly string[]).includes(name)) {
        throw new Error(`"${name.slice(0, 80)}" is not a column of an element set`);
      }
      if (held.has(name)) throw new Error(`The column ${name} is held twice`);
      held.set(name, file.columns[at] ?? []);
    });
  }
  const ordered = ELEMENT_SET_COLUMNS.map((name) => held.get(name));
  const out: string[] = [ELEMENT_SET_COLUMNS.join(',')];
  const fields = new Array<string>(ordered.length);
  for (let row = 0; row < rows; row++) {
    for (let at = 0; at < ordered.length; at++) fields[at] = csvField(ordered[at]?.[row] ?? '');
    out.push(fields.join(','));
  }
  out.push('');
  return out.join('\n');
}
