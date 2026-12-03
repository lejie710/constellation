/**
 * One line of a CSV file into its fields, as RFC 4180 writes them: a field
 * may be quoted, and a quote inside a quoted field is written twice.
 */
export function csvFields(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let k = 0; k < line.length; k++) {
    const ch = line.charAt(k);
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (line.charAt(k + 1) === '"') {
        field += '"';
        k++;
      } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      fields.push(field);
      field = '';
    } else field += ch;
  }
  fields.push(field);
  return fields;
}
