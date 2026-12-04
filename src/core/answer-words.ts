/**
 * The words of "Ask the catalogue": each answer as one sentence, composed
 * from nothing but the row its query returned, and the small lines under it.
 *
 * Nothing in a sentence is typed in except the words. Every figure, and every
 * word that depends on a figure (a plural, a share put into words), comes
 * from the row. A row that lacks a column the sentence needs is a fault and
 * throws; it is never papered over with a default.
 */
import { fractionAlone, formatCount } from './phrases.ts';
import { dayText, STARLINK_NAME_PREFIX } from './story-words.ts';

/** A value a query can return. */
export type AnswerValue = string | number | null;

/** The first row of an answer, by column name. */
export type AnswerRow = Readonly<Record<string, AnswerValue>>;

/** The questions the page offers, by the name of their SQL file. */
export const QUESTION_IDS = [
  'starlink_share',
  'working_launched_since',
  'junk_share',
  'largest_debris_cloud',
  'oldest_in_orbit',
  'this_year_up_and_down',
] as const;
export type QuestionId = (typeof QUESTION_IDS)[number];

/** The three questions that are the story's own sentences, in the story's order. */
export const STORY_QUESTIONS: readonly QuestionId[] = [
  'starlink_share',
  'working_launched_since',
  'junk_share',
];

/** What each further question's button says. */
export const FURTHER_QUESTIONS: Readonly<Partial<Record<QuestionId, string>>> = {
  largest_debris_cloud: 'Which single object left the most debris still in orbit?',
  oldest_in_orbit: 'What is the oldest thing still in orbit?',
  this_year_up_and_down: 'How many went up this year, and how many came down?',
};

/** The section's name and its opening sentence. */
export const ASK_TITLE = 'Ask the catalogue';
export const ASK_INVITATION =
  'The sentences above are queries. Press one, and the catalogue answers it again.';

/** One stretch of an answer: `turnsOn` marks the figure or name the sentence turns on. */
export interface AnswerPart {
  readonly text: string;
  readonly turnsOn: boolean;
}

const plain = (text: string): AnswerPart => ({ text, turnsOn: false });
const figure = (text: string): AnswerPart => ({ text, turnsOn: true });

/** A whole number of zero or more from a row, or a fault. */
function count(row: AnswerRow, column: string): number {
  const value = row[column];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new TypeError(`The answer's column "${column}" is not a count: ${String(value)}`);
  }
  return value;
}

/** A text that is not empty from a row, or a fault. */
function text(row: AnswerRow, column: string): string {
  const value = row[column];
  if (typeof value !== 'string' || value === '') {
    throw new TypeError(`The answer's column "${column}" is not a text: ${String(value)}`);
  }
  return value;
}

const many = (n: number, one: string, more: string): string => (n === 1 ? one : more);

/** A day written `YYYY-MM-DD` without its year: "29 November". */
export function dayAndMonth(isoDay: string): string {
  const whole = dayText(isoDay);
  return whole.slice(0, whole.lastIndexOf(' '));
}

/** The catalogue writes a piece of debris as its parent's name followed by this. */
export const DEBRIS_NAME_ENDING = ' DEB';

const SENTENCES: Readonly<Record<QuestionId, (row: AnswerRow) => AnswerPart[]>> = {
  starlink_share(row) {
    const starlink = count(row, 'starlink_drawn');
    const working = count(row, 'working_drawn');
    if (working === 0) return [plain('No working satellite is drawn this second.')];
    return [
      plain(`${fractionAlone(starlink, working)}: `),
      figure(formatCount(starlink)),
      plain(
        ` of the ${formatCount(working)} working satellites drawn have a name beginning ${STARLINK_NAME_PREFIX}.`,
      ),
    ];
  },
  working_launched_since(row) {
    const since = count(row, 'launched_since');
    const working = count(row, 'working_drawn');
    if (working === 0) return [plain('No working satellite is drawn this second.')];
    return [
      plain(`${fractionAlone(since, working)}: `),
      figure(formatCount(since)),
      plain(
        ` of the ${formatCount(working)} working satellites drawn were launched since ${String(count(row, 'since_year'))}.`,
      ),
    ];
  },
  junk_share(row) {
    const junk = count(row, 'junk');
    const all = count(row, 'in_earth_orbit');
    if (all === 0) return [plain('The catalogue holds nothing in Earth orbit.')];
    return [
      plain(`${fractionAlone(junk, all, 'whole')}: `),
      figure(formatCount(junk)),
      plain(
        ` of the ${formatCount(all)} objects tracked in Earth orbit are debris (${formatCount(count(row, 'debris'))}), ` +
          `rocket bodies (${formatCount(count(row, 'rocket_bodies'))}) or satellites that no longer work (${formatCount(count(row, 'not_working'))}).`,
      ),
    ];
  },
  largest_debris_cloud(row) {
    const pieces = count(row, 'pieces_in_orbit');
    const all = count(row, 'all_debris_in_orbit');
    const name = text(row, 'object_name');
    const parent = name.endsWith(DEBRIS_NAME_ENDING)
      ? name.slice(0, -DEBRIS_NAME_ENDING.length)
      : name;
    const percent = Math.round((pieces / all) * 100);
    return [
      figure(parent),
      plain(
        `, launched in ${text(row, 'launch_date').slice(0, 4)}, left ${formatCount(pieces)} ${many(pieces, 'piece', 'pieces')} of debris still in orbit: ` +
          `${String(percent)} percent of all ${formatCount(all)}.`,
      ),
    ];
  },
  oldest_in_orbit(row) {
    const years = count(row, 'full_years_up');
    return [
      figure(text(row, 'object_name')),
      plain(
        `, launched on ${dayText(text(row, 'launch_date'))}, is the oldest thing still in orbit: ${formatCount(years)} ${many(years, 'year', 'years')} up.`,
      ),
    ];
  },
  this_year_up_and_down(row) {
    const up = count(row, 'went_up');
    return [
      figure(formatCount(up)),
      plain(
        ` ${many(up, 'object', 'objects')} went up in ${String(count(row, 'year'))}, to ${dayAndMonth(text(row, 'counted_to'))}, and ${formatCount(count(row, 'came_down'))} came down.`,
      ),
    ];
  },
};

/** Said when a query returns no row at all. */
export const NO_ROW_SENTENCE = 'The catalogue returned nothing.';

/** The answer to a question as the parts of one sentence, from the first row its query returned. */
export function answerParts(id: QuestionId, row: AnswerRow | null): AnswerPart[] {
  return row === null ? [plain(NO_ROW_SENTENCE)] : SENTENCES[id](row);
}

/** The same sentence as one text. */
export function answerSentence(id: QuestionId, row: AnswerRow | null): string {
  return answerParts(id, row)
    .map((part) => part.text)
    .join('');
}

/** The first row of a result by column name, or null when there is none. */
export function firstRow(
  columns: readonly string[],
  rows: readonly (readonly AnswerValue[])[],
): AnswerRow | null {
  const first = rows[0];
  if (first === undefined) return null;
  const row: Record<string, AnswerValue> = {};
  columns.forEach((column, k) => {
    row[column] = first[k] ?? null;
  });
  return row;
}

/** What an answer's objects are called in the line under it; empty where "of them" is meant. */
const LIT_WORDS: Readonly<Record<QuestionId, string>> = {
  starlink_share: '',
  working_launched_since: '',
  junk_share: '',
  largest_debris_cloud: 'pieces',
  oldest_in_orbit: '',
  this_year_up_and_down: 'that went up and are still in orbit',
};

/** How many of an answer's objects the picture has this second, and why not the rest. */
export interface LitCount {
  /** Objects the answer is about. */
  readonly total: number;
  /** Of those, drawn this second and lit. */
  readonly lit: number;
  /** Of those, with orbit data but no position that could be computed this second. */
  readonly noPosition: number;
}

const NOT_IN_DATA = 'not in the public orbit data this page uses';
const NO_POSITION = 'no computable position this second';

/**
 * The small line under an answer: how many of its objects are drawn and lit,
 * and for the rest each reason with its own count. With `picture` false
 * there is no globe to light them on, and the line says what it can.
 */
export function litLine(id: QuestionId, counts: LitCount, picture = true): string {
  const { total, lit, noPosition } = counts;
  const absent = total - lit - noPosition;
  if (![total, lit, noPosition, absent].every((value) => Number.isInteger(value) && value >= 0)) {
    throw new RangeError('The counts of lit objects do not add up');
  }
  if (total === 0) return '';
  const rest =
    noPosition === 0
      ? `the rest are ${NOT_IN_DATA}.`
      : absent === 0
        ? `the rest have ${NO_POSITION}.`
        : `of the rest, ${formatCount(noPosition)} ${many(noPosition, 'has', 'have')} ${NO_POSITION} and ${formatCount(absent)} ${many(absent, 'is', 'are')} ${NOT_IN_DATA}.`;
  const whyOne = noPosition === 1 ? `it has ${NO_POSITION}.` : `it is ${NOT_IN_DATA}.`;
  const words = LIT_WORDS[id] === '' ? '' : `${LIT_WORDS[id]} `;
  if (!picture) {
    const line =
      total === 1
        ? lit === 1
          ? 'It has a position now.'
          : whyOne.charAt(0).toUpperCase() + whyOne.slice(1)
        : lit === total
          ? `All ${formatCount(total)} ${words}have a position now.`
          : lit === 0
            ? `None of the ${formatCount(total)} has a position now: ${rest}`
            : `${formatCount(lit)} of the ${formatCount(total)} ${words}have a position now; ${rest}`;
    return lit > 0
      ? `${line} Without a moving picture ${many(lit, 'it', 'they')} cannot be lit on the globe.`
      : line;
  }
  if (total === 1) return lit === 1 ? 'It is on the globe, lit.' : `It cannot be drawn: ${whyOne}`;
  if (lit === 0) return `None of the ${formatCount(total)} can be drawn: ${rest}`;
  if (lit === total) return `All ${formatCount(total)} ${words}are drawn here, lit.`;
  return `${formatCount(lit)} of the ${formatCount(total)} ${words}are drawn here, lit; ${rest}`;
}

/** The line shown with the SQL: which engine ran it, over how many rows, in how long. */
export function engineLine(
  engine: string,
  version: string,
  catalogueRows: number,
  elapsedMs: number,
): string {
  const time = elapsedMs < 1 ? 'under 1' : formatCount(Math.round(elapsedMs));
  return `${engine} ${version} in this browser, ${formatCount(catalogueRows)} catalogue rows, ${time} ms.`;
}

/** Why the first screen's count is not among the questions; the interval is the page's own. */
export function notAQueryLine(where: string, intervalMs: number): string {
  const seconds = intervalMs / 1000;
  const every = seconds === 1 ? 'every second' : `every ${String(seconds)} seconds`;
  return `The count over ${where} is not a query: it is computed from the orbits ${every}.`;
}

/** What stands in the answer's place while it is being made. */
export const ASK_WAITING = {
  building: 'Building the database in this browser…',
  running: 'Running the query…',
  unavailable: 'The catalogue database could not start here.',
  failed: 'That query did not run.',
  unworded: 'The answer could not be put into words.',
} as const;

/** The two controls under an answer. */
export const ASK_CONTROLS = {
  showSql: 'Show the SQL',
  hideSql: 'Hide the SQL',
  clear: 'Clear',
  /** What the picked object's control reads beside an open answer, which has a "Clear" of its own. */
  clearObject: 'Clear this object',
} as const;

/**
 * What the control that lets a picked object go reads: "Clear", or "Clear this
 * object" while an answer is open, so that no two controls on the screen have
 * one name.
 */
export const pickedClearWord = (answerOpen: boolean): string =>
  answerOpen ? ASK_CONTROLS.clearObject : ASK_CONTROLS.clear;
