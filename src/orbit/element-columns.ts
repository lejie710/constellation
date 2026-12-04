/**
 * Reads the element sets written column by column (`elements.columns.txt`)
 * back into the publisher's CSV text.
 *
 * The file holds exactly the fields of `elements.csv`: a first line with the
 * column names, then one line per column with the field of every row. It
 * exists because it arrives sooner: fields of one column are alike, so a
 * server compresses them further. Nothing is parsed or printed again here.
 * The CSV text is rebuilt character for character and handed to the one
 * reader of element sets, so a snapshot and a live refresh are still read by
 * the same code.
 */
import { ELEMENT_COLUMNS_SEPARATOR } from '../core/snapshot.ts';

/** A field as CSV writes it: in quotes only when it holds a comma or a quote. */
function csvField(field: string): string {
  return field.includes(',') || field.includes('"') ? `"${field.replaceAll('"', '""')}"` : field;
}

/**
 * The CSV text of a column-by-column file. Throws when the file is not of
 * that form: no final newline, a number of lines other than one per column
 * and one for the names, or columns of different lengths.
 */
export function csvFromElementColumns(text: string): string {
  const lines = text.split('\n');
  if (lines.pop() !== '') {
    throw new Error('A column-by-column file must end with a newline');
  }
  const header = lines[0] ?? '';
  const names = header.split(',');
  if (lines.length !== names.length + 1) {
    throw new Error(
      `A column-by-column file of ${String(names.length)} columns must have ${String(names.length + 1)} lines, got ${String(lines.length)}`,
    );
  }
  const columns = lines.slice(1).map((line) => line.split(ELEMENT_COLUMNS_SEPARATOR));
  const rows = columns[0]?.length ?? 0;
  // A file of no rows holds one empty field per column.
  const empty = columns.every((column) => column.length === 1 && column[0] === '');
  if (columns.some((column) => column.length !== rows)) {
    throw new Error('The columns of a column-by-column file must all have the same length');
  }
  const out: string[] = [header];
  if (!empty) {
    const fields = new Array<string>(columns.length);
    for (let row = 0; row < rows; row++) {
      for (let at = 0; at < columns.length; at++) fields[at] = csvField(columns[at]?.[row] ?? '');
      out.push(fields.join(','));
    }
  }
  out.push('');
  return out.join('\n');
}
