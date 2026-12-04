/**
 * The place under a point of the Earth: a country, or else a sea.
 *
 * The pipeline writes a grid over the whole Earth (`places.json`), one cell
 * every tenth of a degree, each named by the place its centre lies in. Here
 * the grid is read once into typed arrays, a lookup is one binary search in
 * one row, and a name is put into words: as the dataset writes it, with
 * "the" where English wants it.
 */
import type { PlaceGridFile } from './snapshot.ts';

/** What kind of place a name is. */
export type PlaceKind = 'country' | 'marine';

/** A place the grid names. */
export interface Place {
  readonly name: string;
  readonly kind: PlaceKind;
}

/** The grid, ready for lookups. */
export interface PlaceGrid {
  readonly cellDeg: number;
  readonly columns: number;
  readonly rows: number;
  readonly names: readonly string[];
  readonly kinds: readonly string[];
  /** For each row, where its runs begin in `runs`; one more entry than there are rows. */
  readonly rowStart: Uint32Array;
  /** Two numbers per run: the column it begins at, and the number of its name (0 is no name). */
  readonly runs: Uint16Array;
}

/**
 * Reads the grid file. Throws when the file is not of the agreed form: a
 * grid the page cannot read is a fault to show, not to guess around.
 */
export function readPlaceGrid(file: PlaceGridFile): PlaceGrid {
  if (
    !Number.isSafeInteger(file.rows) ||
    !Number.isSafeInteger(file.columns) ||
    !(file.cell_degrees > 0) ||
    file.row_runs.length !== file.rows ||
    file.names.length !== file.kinds.length
  ) {
    throw new Error('places.json is not a grid of the agreed form');
  }
  const rowStart = new Uint32Array(file.rows + 1);
  const perRow = file.row_runs.map((line) => line.split(' '));
  let total = 0;
  for (let row = 0; row < file.rows; row++) {
    rowStart[row] = total;
    const parts = perRow[row] ?? [];
    if (parts.length < 2 || parts.length % 2 !== 0 || parts[0] !== '0') {
      throw new Error(`places.json row ${String(row)} is not a list of runs from column 0`);
    }
    total += parts.length / 2;
  }
  rowStart[file.rows] = total;
  const runs = new Uint16Array(total * 2);
  let at = 0;
  for (const parts of perRow) {
    for (const part of parts) {
      const value = Number(part);
      if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error('places.json holds a run that is not a whole number');
      }
      runs[at++] = value;
    }
  }
  return {
    cellDeg: file.cell_degrees,
    columns: file.columns,
    rows: file.rows,
    names: file.names,
    kinds: file.kinds,
    rowStart,
    runs,
  };
}

/**
 * The place whose cell holds a point, or `null` where the grid names none
 * (or the point is not a place on the Earth). Rows run from the north pole
 * down, columns from longitude -180 eastwards; a longitude of any size is
 * wrapped.
 */
export function placeAt(grid: PlaceGrid, latitudeDeg: number, longitudeDeg: number): Place | null {
  if (!Number.isFinite(latitudeDeg) || !Number.isFinite(longitudeDeg)) return null;
  if (Math.abs(latitudeDeg) > 90) return null;
  const row = Math.min(grid.rows - 1, Math.max(0, Math.floor((90 - latitudeDeg) / grid.cellDeg)));
  const east = (((longitudeDeg + 180) % 360) + 360) % 360;
  const column = Math.min(grid.columns - 1, Math.floor(east / grid.cellDeg));
  // The last run of the row that begins at or before the column.
  let low = grid.rowStart[row] ?? 0;
  let high = (grid.rowStart[row + 1] ?? 0) - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((grid.runs[middle * 2] ?? 0) <= column) low = middle;
    else high = middle - 1;
  }
  const id = grid.runs[low * 2 + 1] ?? 0;
  const name = grid.names[id] ?? '';
  const kind = grid.kinds[id];
  if (id === 0 || name === '' || (kind !== 'country' && kind !== 'marine')) return null;
  return { name, kind };
}

// "over the Andaman Sea", "over Hudson Bay", "over Malaysia", "over the Philippines". The name
// is the dataset's own; only the article is decided here, by these patterns and by a short list
// of names the patterns get wrong.
const SEA_WITH_THE =
  /(Ocean|Sea|Gulf|Strait|Straits|Channel|Passage|Passages|Bight|Reef|River|Sound|Inlet|Seas)$|^(Gulf|Bay|Sea|Strait|Straits) of /i;
const SEA_WITHOUT_THE = /^(The |Golfo|Golfe|Bah|Río|Bo Hai)/i;
const LAND_WITH_THE =
  /^(United|Republic|Democratic|Federated|Central African|Czech|Dominican|Russian|British|French Southern|Northern Mariana)\b|(Islands|Territory|Territories|Emirates)$|^(Philippines|Netherlands|Bahamas|Maldives|Seychelles|Comoros|Gambia|Vatican)$/;
/** Where the patterns are wrong: true is "the", false is none. */
const ARTICLE_BY_NAME: Readonly<Record<string, boolean>> = {
  'Isle of Man': true,
  'Ivory Coast': true,
  'Siachen Glacier': true,
  'South Georgia and the Islands': false,
  'Heard Island and McDonald Islands': false,
  'Ashmore and Cartier Islands': false,
  'Cook Inlet': false,
  'Viscount Melville Sound': false,
};

/**
 * A place's name as it is said after "over": the dataset's own name, with
 * "the" where English wants it. Two oceans are written in capitals in the
 * dataset; they are set like the others. A name that brings its own article
 * keeps it, in lower case, because it is said in the middle of a sentence.
 */
export function placeWords(place: Place): string {
  let name = place.name;
  if (name === name.toUpperCase() && /[A-Z]{3}/.test(name)) {
    name = name.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  }
  if (name.startsWith('The ')) return `the ${name.slice(4)}`;
  const listed = ARTICLE_BY_NAME[name];
  const the =
    listed ??
    (place.kind === 'marine'
      ? SEA_WITH_THE.test(name) && !SEA_WITHOUT_THE.test(name)
      : LAND_WITH_THE.test(name));
  return the ? `the ${name}` : name;
}

/** A point as latitude and longitude in words, for where the grid names no place: "10.1° S, 142.4° E". */
export function coordinateWords(latitudeDeg: number, longitudeDeg: number): string {
  const part = (value: number, positive: string, negative: string): string =>
    `${Math.abs(value).toFixed(1)}° ${value >= 0 ? positive : negative}`;
  return `${part(latitudeDeg, 'N', 'S')}, ${part(longitudeDeg, 'E', 'W')}`;
}
