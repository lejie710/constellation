/**
 * Reads `drawn.csv`: what each drawn object is. The file is one row per
 * object in the order of `elements.csv`; the picture needs each object's
 * class at the index the orbit worker gave it, so the rows are matched to
 * the worker's catalogue numbers and never assumed to line up.
 */
import { DRAWN_COLUMNS } from '../core/snapshot.ts';
import { isJunk, STORY_GROUP, storyGroup } from '../core/story-words.ts';
import { OBJECT_CLASSES, type ObjectClass } from '../core/types.ts';

/** The columns of `drawn.csv` as arrays, one entry per row. */
export interface DrawnObjects {
  readonly noradIds: Uint32Array;
  /** The place of each object's class in `OBJECT_CLASSES`. */
  readonly classCodes: Uint8Array;
  readonly launchYears: Uint16Array;
  /** The operator the pipeline named, or an empty text. */
  readonly operators: readonly string[];
}

const HEADER = DRAWN_COLUMNS.join(',');

/** A field as it was before the CSV writer quoted it: outer quotes off, doubled quotes single. */
function unquoted(field: string): string {
  if (field.length < 2 || !field.startsWith('"') || !field.endsWith('"')) return field;
  return field.slice(1, -1).replaceAll('""', '"');
}

/**
 * `drawn.csv` text to arrays. Throws on a header that is not the contract's,
 * on a row without four fields, on a number that is not a whole number and
 * on a class the contract does not name: a file the page cannot read is a
 * fault to show, not to draw around.
 */
export function parseDrawnCsv(text: string): DrawnObjects {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  if (lines[0] !== HEADER) {
    throw new Error(`drawn.csv must begin with "${HEADER}"`);
  }
  const count = lines.length - 1;
  const noradIds = new Uint32Array(count);
  const classCodes = new Uint8Array(count);
  const launchYears = new Uint16Array(count);
  const operators: string[] = new Array<string>(count);
  const codeOf = new Map<string, number>(OBJECT_CLASSES.map((name, code) => [name, code]));
  for (let row = 0; row < count; row++) {
    const line = lines[row + 1] ?? '';
    const first = line.indexOf(',');
    const second = line.indexOf(',', first + 1);
    const last = line.lastIndexOf(',');
    if (first < 0 || second < 0 || last <= second) {
      throw new Error(`drawn.csv line ${String(row + 2)} does not have four fields`);
    }
    const id = line.slice(0, first);
    const year = line.slice(last + 1);
    const code = codeOf.get(line.slice(first + 1, second));
    if (!/^\d+$/.test(id) || !/^\d{4}$/.test(year)) {
      throw new Error(`drawn.csv line ${String(row + 2)} has a number that is not a whole number`);
    }
    if (code === undefined) {
      throw new Error(`drawn.csv line ${String(row + 2)} names a class the contract does not`);
    }
    noradIds[row] = Number(id);
    classCodes[row] = code;
    launchYears[row] = Number(year);
    operators[row] = unquoted(line.slice(second + 1, last));
  }
  return { noradIds, classCodes, launchYears, operators };
}

/** The outcome of matching the file's rows to the worker's objects. */
export interface ClassesByObject {
  /** One class code per object of the worker, in the worker's order. */
  readonly classCodes: Uint8Array;
  /** Objects of the worker that the file has no row for. They are given `fallbackCode`. */
  readonly missing: number;
}

/**
 * The class of each of the worker's objects, by catalogue number. An object
 * without a row keeps `fallbackCode` and is counted, so the page can say so.
 */
export function classesByObject(
  objectIds: Uint32Array,
  drawn: DrawnObjects,
  fallbackCode: number,
): ClassesByObject {
  const rowOf = new Map<number, number>();
  for (let row = 0; row < drawn.noradIds.length; row++) rowOf.set(drawn.noradIds[row] ?? 0, row);
  const classCodes = new Uint8Array(objectIds.length);
  let missing = 0;
  for (let i = 0; i < objectIds.length; i++) {
    const row = rowOf.get(objectIds[i] ?? 0);
    if (row === undefined) {
      classCodes[i] = fallbackCode;
      missing++;
    } else {
      classCodes[i] = drawn.classCodes[row] ?? fallbackCode;
    }
  }
  return { classCodes, missing };
}

/** The class a code stands for. */
export function classOfCode(code: number): ObjectClass | undefined {
  return OBJECT_CLASSES[code];
}

/** What the story's colours need of each of the worker's objects, in the worker's order. */
export interface StoryAttributes {
  /** One group per object: a value of `STORY_GROUP`. */
  readonly groups: Uint8Array;
  /** 1 where the catalogue records the object as one of the three junk kinds. */
  readonly junk: Uint8Array;
  /** The year each object was launched. */
  readonly launchYears: Uint16Array;
  /** Objects of the worker that the file has no row for. */
  readonly missing: number;
}

/**
 * The group, the junk mark and the launch year of each of the worker's
 * objects, by catalogue number. An object without a row belongs to
 * "everything else", is not junk, and is given `fallbackYear`; it is counted,
 * so the page can say so.
 */
export function storyAttributesByObject(
  objectIds: Uint32Array,
  drawn: DrawnObjects,
  fallbackYear: number,
): StoryAttributes {
  const rowByNumber = new Map<number, number>();
  for (let row = 0; row < drawn.noradIds.length; row++) rowByNumber.set(drawn.noradIds[row] ?? 0, row);
  const groups = new Uint8Array(objectIds.length).fill(STORY_GROUP.rest);
  const junk = new Uint8Array(objectIds.length);
  const launchYears = new Uint16Array(objectIds.length).fill(fallbackYear);
  let missing = 0;
  for (let i = 0; i < objectIds.length; i++) {
    const row = rowByNumber.get(objectIds[i] ?? 0);
    if (row === undefined) {
      missing++;
      continue;
    }
    const code = drawn.classCodes[row] ?? -1;
    groups[i] = storyGroup(code, drawn.operators[row] ?? '');
    junk[i] = isJunk(code) ? 1 : 0;
    launchYears[i] = drawn.launchYears[row] ?? fallbackYear;
  }
  return { groups, junk, launchYears, missing };
}
