/**
 * The rules for asking the publisher for newer orbit data, each stated here
 * once. The code that fetches (`src/data/live-refresh.ts`) and the orbit
 * worker's reload decide nothing themselves: they call these functions.
 *
 * The publisher updates its files a few times a day, asks that a client
 * download a file once per update and not retry, and refuses an address that
 * asks again. So: the snapshot draws first; one round of three requests in
 * six hours for a browser at most; the three one after another; after any
 * failure no further request for the rest of the visit, nor on a reload
 * within the six hours; and a round that did not succeed whole is not used.
 * What an earlier round brought whole stays in use until a later round
 * succeeds, as long as it is newer than the snapshot.
 */
import { MS_PER_HOUR, parseUtcTimestamp } from './time.ts';
import { ELEMENT_SET_COLUMNS, type EpochMs } from './types.ts';

/** The shortest time between two rounds of requests for orbit data by one browser. */
export const LIVE_REFRESH_MIN_INTERVAL_MS = 6 * MS_PER_HOUR;

/**
 * The three documented queries the snapshot was built from, in the order the
 * pipeline reads them, in CSV. They are asked for one after another in this
 * order; the order is also the reading order of the duplicate rule.
 * `data/raw/sources.json` records the same three addresses.
 */
export const REFRESH_QUERIES = [
  'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv',
  'https://celestrak.org/NORAD/elements/gp.php?NAME=DEB&FORMAT=csv',
  'https://celestrak.org/NORAD/elements/gp.php?NAME=R%2FB&FORMAT=csv',
] as const;

/** The address parameter that decides whether newer orbit data is asked for. */
export const DATA_PARAMETER = 'data';
/** Its value that asks for the refresh where it is off by default. */
export const DATA_LIVE = 'live';
/** Its value that keeps the page on its snapshot. */
export const DATA_SNAPSHOT = 'snapshot';

/**
 * How each request of a round is sent, as the options of `fetch`. No copy
 * the browser may hold is taken for the publisher's answer; no cookie, no
 * credential and no address of the page travel with the request; and a
 * redirect is not followed. A redirect would be a second request for one
 * answer, sent before the page has seen any status, and the rule is that
 * anything but a whole success ends the round after one request.
 */
export const REQUEST_OPTIONS = {
  cache: 'no-store',
  credentials: 'omit',
  referrerPolicy: 'no-referrer',
  redirect: 'error',
} as const;

/** True for the names a browser gives the machine it runs on. */
export function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '[::1]' ||
    hostname === '::1' ||
    /^127(\.\d{1,3}){3}$/.test(hostname)
  );
}

/**
 * True for a host that is not a public address: the machine itself under any
 * of its names, and an address of a private network. A page served from one
 * is somebody working on it, and every machine of that network reaches the
 * publisher through one shared address.
 */
export function isPrivateHost(hostname: string): boolean {
  if (isLoopbackHost(hostname)) return true;
  const name = hostname.toLowerCase();
  if (name.endsWith('.localhost') || name === '0.0.0.0' || name === '[::]' || name === '::') {
    return true;
  }
  const parts = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(name);
  if (parts === null) return false;
  const first = Number(parts[1]);
  const second = Number(parts[2]);
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 169 && second === 254)
  );
}

/**
 * Whether this page asks for newer orbit data at all.
 *
 * `data=snapshot` in the address: never. `data=live`: yes. With neither: yes
 * for a built page served from a public address, and no for the development
 * server and for any page served from the machine it is read on or from a
 * private network. Such a page is somebody working on it or a test of it,
 * and the publisher counts every request against that network address.
 */
export function refreshWanted(page: {
  /** The value of the `data` parameter of the address, or `null` without one. */
  readonly parameter: string | null;
  /** True for a built page, false for the development server. */
  readonly production: boolean;
  readonly hostname: string;
}): boolean {
  if (page.parameter === DATA_SNAPSHOT) return false;
  if (page.parameter === DATA_LIVE) return true;
  return page.production && !isPrivateHost(page.hostname);
}

/** What the fetching code knows when it asks whether it may fetch. */
export interface RefreshState {
  /** When this visitor's browser last sent a request, whatever the outcome; `null` if never. */
  readonly lastRequestMs: EpochMs | null;
  /** True once any request of this visit ended in anything but success. */
  readonly failedThisVisit: boolean;
}

/**
 * Whether a request for orbit data may be sent now. No, after a failure in
 * this visit; no, until a full interval has passed since the last request;
 * no, when the stored time is in the future (a clock that was set back is not
 * a licence to fetch on every load).
 */
export function mayRefresh(state: RefreshState, nowMs: EpochMs): boolean {
  if (state.failedThisVisit) return false;
  if (state.lastRequestMs === null) return true;
  return nowMs - state.lastRequestMs >= LIVE_REFRESH_MIN_INTERVAL_MS;
}

/**
 * What a browser keeps between visits: when its last round of requests
 * began; the three texts of the last round that succeeded whole, in the
 * order of {@link REFRESH_QUERIES}; and when that round began, which is the
 * date of those texts. `files` and `filesAtMs` are `null` while no round has
 * succeeded. A round that fails leaves the texts of an earlier one in place.
 * Nothing else is kept, and nothing about the visitor.
 */
export interface StoredRound {
  readonly requestedAtMs: EpochMs;
  readonly files: readonly string[] | null;
  readonly filesAtMs: EpochMs | null;
}

/** True when a value read back from storage has the shape of a {@link StoredRound}. */
export function isStoredRound(value: unknown): value is StoredRound {
  if (typeof value !== 'object' || value === null) return false;
  const round = value as { requestedAtMs?: unknown; files?: unknown; filesAtMs?: unknown };
  if (typeof round.requestedAtMs !== 'number' || !Number.isFinite(round.requestedAtMs)) {
    return false;
  }
  if (round.files === null) return round.filesAtMs === null;
  return (
    Array.isArray(round.files) &&
    round.files.length === REFRESH_QUERIES.length &&
    round.files.every((file) => typeof file === 'string') &&
    typeof round.filesAtMs === 'number' &&
    Number.isFinite(round.filesAtMs) &&
    // Texts cannot be newer than the last round that was asked for.
    round.filesAtMs <= round.requestedAtMs
  );
}

/**
 * Whether the texts a browser holds may be used: there are some, the round
 * that brought them began after the snapshot's own orbit data was downloaded
 * (texts older than the snapshot are older than what the page already
 * draws), and it did not begin in the future (a clock that was set back says
 * nothing true about their age).
 */
export function storedDataUsable(
  stored: StoredRound | null,
  nowMs: EpochMs,
  snapshotAtMs: EpochMs,
): boolean {
  return (
    stored !== null &&
    stored.files !== null &&
    stored.filesAtMs !== null &&
    stored.filesAtMs > snapshotAtMs &&
    stored.filesAtMs <= nowMs
  );
}

/**
 * What to do at the start of a visit. `request`: no round is stored, or the
 * last one began a full interval ago. `use_stored`: the interval has not
 * passed and the browser holds texts that may be used
 * ({@link storedDataUsable}); they are used and nothing is requested.
 * `wait`: the interval has not passed, or the stored time is in the future,
 * and there are no such texts; the page stays on its snapshot.
 */
export function refreshPlan(
  stored: StoredRound | null,
  nowMs: EpochMs,
  snapshotAtMs: EpochMs,
): 'use_stored' | 'request' | 'wait' {
  if (mayRefresh({ lastRequestMs: stored?.requestedAtMs ?? null, failedThisVisit: false }, nowMs)) {
    return 'request';
  }
  return storedDataUsable(stored, nowMs, snapshotAtMs) ? 'use_stored' : 'wait';
}

/**
 * A fetched file is plausible when it holds at least this share, and at most
 * this multiple, of the rows the snapshot's file of the same query held. A
 * page of an error, an answer to another query, or a body that lost more
 * than a fifth of its rows is outside it; the growth of the catalogue over
 * the years a snapshot may be in use is inside it. The lower bound is close
 * to the whole because a body cut between two rows reads as a shorter file
 * and nothing else can tell it from one: none of the three queries is
 * expected to lose a fifth of its objects while a snapshot is in use.
 */
export const PLAUSIBLE_ROWS = { leastShare: 0.8, mostMultiple: 2 } as const;

/** Whether `rows` is a plausible number of rows for a query whose snapshot file held `snapshotRows`. */
export function isPlausibleRowCount(rows: number, snapshotRows: number): boolean {
  return (
    rows >= PLAUSIBLE_ROWS.leastShare * snapshotRows &&
    rows <= PLAUSIBLE_ROWS.mostMultiple * snapshotRows
  );
}

/**
 * The one form of an epoch: `YYYY-MM-DDTHH:MM:SS.ffffff`. The pipeline reads
 * no other (`pipeline/sql/rules/unreadable.sql`), and because there is one
 * form, comparing two epochs as text compares the instants.
 */
const EPOCH_FORM = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}$/;

/** True for an epoch in the one fixed form that is also a real date and time. */
export function isReadableEpoch(text: string): boolean {
  return EPOCH_FORM.test(text) && parseUtcTimestamp(text) !== null;
}

/** One row of a fetched file, as the duplicate rule and the join need it. */
export interface FetchedRow {
  readonly noradId: number;
  /** The epoch as text, in the one fixed form. */
  readonly epoch: string;
  /** The row as the publisher wrote it, without its line ending. */
  readonly line: string;
}

/** A fetched body as the expected CSV, or why it is not. */
export type CheckedFile =
  | { readonly ok: true; readonly rows: readonly FetchedRow[] }
  | { readonly ok: false; readonly reason: string };

const HEADER = ELEMENT_SET_COLUMNS.join(',');
const EPOCH_AT = ELEMENT_SET_COLUMNS.indexOf('EPOCH');
const NUMBER_AT = ELEMENT_SET_COLUMNS.indexOf('NORAD_CAT_ID');

/**
 * The fields of one line, or `null` when a quote is left open. A field may be
 * wrapped in double quotes, inside which a comma is text and a doubled quote
 * is one quote.
 */
function fieldsOf(line: string): string[] | null {
  if (!line.includes('"')) return line.split(',');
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
 * Checks that a fetched body is the expected CSV, whole: its first line is
 * exactly the seventeen published column names; every row has seventeen
 * fields, a catalogue number that is a whole number and an epoch in the one
 * fixed form; the text ends with a line ending, as every file of the
 * publisher does, so a body cut inside its last row is not taken for a
 * whole one; and the number of rows is plausible against the snapshot's
 * file of the same query. A body that fails any of these is refused as a
 * whole: no row of it is used, and nothing is repaired.
 */
export function checkElementFile(text: string, snapshotRows: number): CheckedFile {
  const lines = text.split(/\r?\n/);
  const first = lines[0] ?? '';
  // A byte order mark is not part of the header's text.
  const header = first.charCodeAt(0) === 0xfeff ? first.slice(1) : first;
  if (header !== HEADER) {
    return { ok: false, reason: 'the first line is not the seventeen published column names' };
  }
  if (!text.endsWith('\n')) {
    return { ok: false, reason: 'the text does not end with a line ending' };
  }
  const rows: FetchedRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (line === '') continue;
    const fields = fieldsOf(line);
    if (fields?.length !== ELEMENT_SET_COLUMNS.length) {
      return { ok: false, reason: `line ${String(i + 1)} does not have seventeen fields` };
    }
    const number = fields[NUMBER_AT] ?? '';
    if (!/^\d{1,9}$/.test(number)) {
      return {
        ok: false,
        reason: `line ${String(i + 1)} has a catalogue number that is not a whole number`,
      };
    }
    const epoch = fields[EPOCH_AT] ?? '';
    if (!isReadableEpoch(epoch)) {
      return { ok: false, reason: `line ${String(i + 1)} has an epoch that cannot be read` };
    }
    rows.push({ noradId: Number(number), epoch, line });
  }
  if (!isPlausibleRowCount(rows.length, snapshotRows)) {
    return {
      ok: false,
      reason: `${String(rows.length)} rows is not a plausible number beside the snapshot's ${String(snapshotRows)}`,
    };
  }
  return { ok: true, rows };
}

/** One element set per object, and how many copies were merged away. */
export interface OnePerObject {
  /** The kept rows, by catalogue number as a number, smallest first: the order of `elements.csv`. */
  readonly kept: readonly FetchedRow[];
  /** Rows read, over all files. */
  readonly rowsRead: number;
  /** Copies merged into the one kept: rows read less rows kept. */
  readonly merged: number;
}

/**
 * The duplicate rule, as the pipeline states it in
 * `pipeline/sql/rules/duplicate.sql`: where one catalogue number has more
 * than one element set, the newest epoch is kept; between equal epochs the
 * first file in reading order and then the earlier row is kept, and every
 * other copy is merged into it.
 *
 * `files` are the rows of each file in reading order. Epochs are compared as
 * text, which compares the instants because {@link checkElementFile} lets
 * through one form only.
 */
export function keepOnePerObject(files: readonly (readonly FetchedRow[])[]): OnePerObject {
  const best = new Map<number, FetchedRow>();
  let rowsRead = 0;
  for (const rows of files) {
    for (const row of rows) {
      rowsRead++;
      const held = best.get(row.noradId);
      // Files and rows arrive in reading order, so an equal epoch never replaces the copy held.
      if (held === undefined || row.epoch > held.epoch) best.set(row.noradId, row);
    }
  }
  const kept = [...best.values()].sort((a, b) => a.noradId - b.noradId);
  return { kept, rowsRead, merged: rowsRead - kept.length };
}

/** The kept rows as one element-set CSV text, in the snapshot's own form: line feeds, one final newline. */
export function elementsCsvOf(kept: readonly FetchedRow[]): string {
  return `${HEADER}\n${kept.map((row) => row.line).join('\n')}${kept.length > 0 ? '\n' : ''}`;
}

/** What joining fresh element sets to the snapshot's objects counted. */
export interface JoinCounts {
  /** Objects in the fresh data, after the duplicate rule. */
  readonly inData: number;
  /** Of those, the objects the snapshot draws and whose fresh element set can be used: these are drawn. */
  readonly drawn: number;
  /** Objects the snapshot draws whose fresh element set cannot be used: not drawn. */
  readonly unusable: number;
  /** Objects in the fresh data that the snapshot does not draw: nothing says what they are, so they are not drawn. */
  readonly notInSnapshot: number;
  /** Objects the snapshot draws that are no longer in the data: no longer drawn. */
  readonly withdrawn: number;
}

/**
 * Joins fresh element sets to the snapshot's objects by catalogue number.
 *
 * What an object is (its kind, its operator, its launch year) comes from the
 * snapshot's files and from nowhere else. So an object of the fresh data is
 * drawn only when the snapshot draws it too; one the snapshot does not draw
 * is counted and not drawn; one that has left the data is no longer drawn.
 * The answer keeps the snapshot's order: entry `i` says whether the object
 * `snapshotIds[i]` is in the fresh data with a usable element set.
 */
export function joinToSnapshot(
  snapshotIds: ArrayLike<number>,
  freshIds: Iterable<number>,
  isUsable: (noradId: number) => boolean,
): { readonly drawn: Uint8Array; readonly counts: JoinCounts } {
  const fresh = new Set(freshIds);
  const drawn = new Uint8Array(snapshotIds.length);
  let drawnCount = 0;
  let unusable = 0;
  let withdrawn = 0;
  for (let i = 0; i < snapshotIds.length; i++) {
    const noradId = snapshotIds[i] ?? -1;
    if (!fresh.has(noradId)) withdrawn++;
    else if (!isUsable(noradId)) unusable++;
    else {
      drawn[i] = 1;
      drawnCount++;
    }
  }
  return {
    drawn,
    counts: {
      inData: fresh.size,
      drawn: drawnCount,
      unusable,
      notInSnapshot: fresh.size - drawnCount - unusable,
      withdrawn,
    },
  };
}
