/**
 * Reads the coefficient table out of the saved C source of the IAU 1980
 * nutation routine. Used by the generator of the table and by the test that
 * holds the generated table to the reference.
 */
export function readNutationRows(source: string): number[][] {
  const start = source.indexOf('} x[] = {');
  const end = source.indexOf('};', start);
  if (start < 0 || end < 0) throw new Error('nutation table not found in the reference source');
  const rows: number[][] = [];
  for (const match of source.slice(start, end).matchAll(/\{([^{}]+)\}/g)) {
    const numbers = (match[1] ?? '').split(',').map((text) => Number(text.trim()));
    if (numbers.length !== 9 || numbers.some((value) => !Number.isFinite(value))) {
      throw new Error(`unreadable row in the reference source: ${match[0]}`);
    }
    rows.push(numbers);
  }
  return rows;
}
