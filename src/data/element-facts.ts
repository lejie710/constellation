/**
 * What the page itself reads from the element sets: each object's name and
 * the time of one revolution, for the sentences about a single object. The
 * orbit itself stays the worker's business; nothing here is propagated.
 *
 * The text is `elements.columns.txt`, which the first picture has already
 * loaded: one line per column. The values are matched to the worker's
 * objects by catalogue number and never assumed to line up.
 */
import { ELEMENT_COLUMNS_SEPARATOR } from '../core/snapshot.ts';
import { MINUTES_PER_DAY } from '../core/time.ts';
import { ELEMENT_SET_COLUMNS } from '../core/types.ts';

/** Name and period of each of the worker's objects, in the worker's order. */
export interface ElementFacts {
  /** The name the publisher gives the object; empty for an object the file has no row for. */
  readonly names: readonly string[];
  /** Minutes one revolution takes, from the published mean motion; NaN where it is not known. */
  readonly periodMinutes: Float64Array;
}

/** One column of the file as its fields, by the column's published name. */
function column(lines: readonly string[], name: (typeof ELEMENT_SET_COLUMNS)[number]): string[] {
  const at = (lines[0] ?? '').split(',').indexOf(name);
  const line = at < 0 ? undefined : lines[at + 1];
  if (line === undefined) throw new Error(`The element sets have no column ${name}`);
  return line.split(ELEMENT_COLUMNS_SEPARATOR);
}

/** Reads names and periods for the objects whose catalogue numbers are `objectIds`. */
export function elementFacts(elementColumns: string, objectIds: Uint32Array): ElementFacts {
  const lines = elementColumns.split('\n');
  const ids = column(lines, 'NORAD_CAT_ID');
  const objectNames = column(lines, 'OBJECT_NAME');
  const meanMotions = column(lines, 'MEAN_MOTION');
  const rowOf = new Map<number, number>();
  // The worker uses the first row of a catalogue number; so does this.
  for (let row = ids.length - 1; row >= 0; row--) rowOf.set(Number(ids[row]), row);
  const names = new Array<string>(objectIds.length).fill('');
  const periodMinutes = new Float64Array(objectIds.length).fill(NaN);
  for (let i = 0; i < objectIds.length; i++) {
    const row = rowOf.get(objectIds[i] ?? -1);
    if (row === undefined) continue;
    names[i] = objectNames[row] ?? '';
    const revolutionsPerDay = Number(meanMotions[row]);
    if (revolutionsPerDay > 0) periodMinutes[i] = MINUTES_PER_DAY / revolutionsPerDay;
  }
  return { names, periodMinutes };
}
