/**
 * What the page itself reads from the element sets: each object's name and
 * the time of one revolution, for the sentences about a single object. The
 * orbit itself stays the worker's business; nothing here is propagated.
 *
 * The texts are the two column-by-column files: `elements.orbit.txt`, which
 * the first picture has already loaded, for the catalogue numbers and the
 * mean motions, and `elements.other.txt`, which follows the first points, for
 * the names. The two hold the same rows in the same order, and nothing in the
 * second says which row is which: a name is found by its row's place in the
 * first. `checkElementFiles` is therefore run before the names are used, so
 * that two files of different snapshots never give a name to another object.
 * The values are matched to the worker's objects by catalogue number and
 * never assumed to line up with them.
 */
import {
  ELEMENT_COLUMNS_SEPARATOR,
  SNAPSHOT_FILES,
  type SnapshotOutput,
} from '../core/snapshot.ts';
import { MINUTES_PER_DAY } from '../core/time.ts';
import { ELEMENT_SET_COLUMNS } from '../core/types.ts';

/** Name and period of each of the worker's objects, in the worker's order. */
export interface ElementFacts {
  /** The name the publisher gives the object; empty for an object the file has no row for. */
  readonly names: readonly string[];
  /** Minutes one revolution takes, from the published mean motion; NaN where it is not known. */
  readonly periodMinutes: Float64Array;
}

/** One column of a file as its fields, by the column's published name. */
function column(lines: readonly string[], name: (typeof ELEMENT_SET_COLUMNS)[number]): string[] {
  const at = (lines[0] ?? '').split(',').indexOf(name);
  const line = at < 0 ? undefined : lines[at + 1];
  if (line === undefined) throw new Error(`The element sets have no column ${name}`);
  return line.split(ELEMENT_COLUMNS_SEPARATOR);
}

/** Refuses two columns of different lengths: the two files then do not hold the same rows. */
function sameRows(ids: readonly string[], objectNames: readonly string[]): void {
  if (objectNames.length !== ids.length) {
    throw new Error(
      `The two element files do not hold the same rows: ${String(ids.length)} catalogue numbers, ${String(objectNames.length)} names`,
    );
  }
}

/** The SHA-256 of a text's UTF-8 bytes, in lower-case hexadecimal, as the manifest writes it. */
async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Holds the two element files to each other and to the manifest, before a
 * name is read from the second: both have their columns, both hold the same
 * number of rows, and each is byte for byte the file the manifest lists.
 * Rejects with what is wrong otherwise. The two files are asked for seconds
 * apart, so a snapshot published between the two requests, or a cache that
 * kept one of them, could hand the page one file of each; the row count alone
 * would not notice two snapshots of equal length.
 *
 * Where the browser offers no digest (a page not served over a secure
 * connection), the comparison with the manifest is left out and the rest
 * still holds.
 */
export async function checkElementFiles(
  elementOrbit: string,
  elementOther: string,
  outputs: Readonly<Record<string, SnapshotOutput>>,
): Promise<void> {
  const ids = column(elementOrbit.split('\n'), 'NORAD_CAT_ID');
  const objectNames = column(elementOther.split('\n'), 'OBJECT_NAME');
  sameRows(ids, objectNames);
  if (typeof crypto === 'undefined' || typeof crypto.subtle === 'undefined') return;
  const files = [
    [SNAPSHOT_FILES.elementOrbit, elementOrbit],
    [SNAPSHOT_FILES.elementOther, elementOther],
  ] as const;
  for (const [name, text] of files) {
    const listed = outputs[name]?.sha256;
    if (listed === undefined) throw new Error(`The manifest does not list ${name}`);
    if ((await sha256Hex(text)) !== listed) {
      throw new Error(`${name} is not the file the manifest lists`);
    }
  }
}

/**
 * Reads names and periods for the objects whose catalogue numbers are
 * `objectIds`. Throws when a text lacks its column, or when the two texts do
 * not hold the same number of rows: a name is then never given to another
 * row's object.
 */
export function elementFacts(
  elementOrbit: string,
  elementOther: string,
  objectIds: Uint32Array,
): ElementFacts {
  const orbitLines = elementOrbit.split('\n');
  const ids = column(orbitLines, 'NORAD_CAT_ID');
  const meanMotions = column(orbitLines, 'MEAN_MOTION');
  const objectNames = column(elementOther.split('\n'), 'OBJECT_NAME');
  sameRows(ids, objectNames);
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
