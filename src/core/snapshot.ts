/**
 * The contract between the data pipeline and the site: which files the
 * pipeline writes into `data/snapshot/` and what each holds. Types and names
 * only. The prose form of this contract, with the rules for bytes and order,
 * is docs/interfaces.md, section 2; the two must change together.
 * `tests/unit/snapshot-contract.test.ts` holds this file to the snapshot the
 * pipeline actually wrote.
 */
import type { ElementSetRow, ObjectClass } from './types.ts';

/** Version of this contract. Raised whenever a file, column or field changes meaning. */
export const SNAPSHOT_SCHEMA_VERSION = 2;

/** File names inside `data/snapshot/`; the site reads them from `data/<name>`. */
export const SNAPSHOT_FILES = {
  /** Orbit element sets of the objects that are drawn. Same columns as the published CSV. */
  elements: 'elements.csv',
  /**
   * Rows of `elements.csv` once more, written column by column: the columns
   * an orbit is computed from (`ELEMENT_ORBIT_COLUMNS`), smaller once a server
   * has compressed them. The first picture loads this file and no other
   * element file; `elements.csv` stays the one to read and to check against.
   */
  elementOrbit: 'elements.orbit.txt',
  /**
   * The other columns of the same rows, in the same form and the same order:
   * the names among them. The page asks for it after the first points. The
   * two files together hold exactly the fields of `elements.csv`.
   */
  elementOther: 'elements.other.txt',
  /** What each drawn object is: one row per row of `elements.csv`, in the same order. */
  drawn: 'drawn.csv',
  /** One row for every object ever catalogued, with the pipeline's derived columns. */
  catalogue: 'catalogue.csv',
  /** Payloads and rocket bodies in Earth orbit at the end of each year, and launched in it. */
  history: 'history.csv',
  /** The manifest: dates, checksums and the counts the page states. */
  meta: 'meta.json',
  /** Every row dropped, merged or reclassified, counted under the rule that caused it. */
  accounting: 'accounting.json',
  /** The answer of each catalogue question as the pipeline computed it. */
  answers: 'answers.json',
  /** The populated places a visitor's nearest large city is found in. */
  cities: 'cities.csv',
  /** A grid over the Earth naming the country or the sea under each cell. */
  places: 'places.json',
} as const;

/**
 * What stands between two fields of one column in `elements.orbit.txt` and
 * `elements.other.txt`: the ASCII unit separator. A file's first line is its
 * column names with commas between them; each following line is one column.
 */
export const ELEMENT_COLUMNS_SEPARATOR = '\u001f';

/**
 * The columns of `elements.orbit.txt`: what the orbit model reads of an
 * element set, with the catalogue number and the kind of model the set is
 * for. The file holds them in the order of the published header. Every other
 * column is in `elements.other.txt`.
 */
export const ELEMENT_ORBIT_COLUMNS = [
  'EPOCH',
  'MEAN_MOTION',
  'ECCENTRICITY',
  'INCLINATION',
  'RA_OF_ASC_NODE',
  'ARG_OF_PERICENTER',
  'MEAN_ANOMALY',
  'EPHEMERIS_TYPE',
  'NORAD_CAT_ID',
  'BSTAR',
  'MEAN_MOTION_DOT',
  'MEAN_MOTION_DDOT',
] as const satisfies readonly (keyof ElementSetRow)[];

/** Columns of `catalogue.csv`, in order. The first eleven are copied from the source unchanged. */
export const CATALOGUE_COLUMNS = [
  'norad_cat_id',
  'object_name',
  'object_id',
  'object_type',
  'ops_status_code',
  'owner',
  'launch_date',
  'decay_date',
  'orbit_center',
  'orbit_type',
  'data_status_code',
  'in_earth_orbit',
  'object_class',
  'operator',
  'has_elements',
  'launch_year',
] as const;

export type CatalogueColumn = (typeof CATALOGUE_COLUMNS)[number];

/** Columns of `drawn.csv`, in order. Each repeats a column of `catalogue.csv` for a drawn object. */
export const DRAWN_COLUMNS = ['norad_cat_id', 'object_class', 'operator', 'launch_year'] as const;

/**
 * Columns of `history.csv`, in order. `through_date` is the last day the
 * year's counts run to: 31 December, or the catalogue's last day for its
 * last, unfinished year.
 */
export const HISTORY_COLUMNS = [
  'year',
  'through_date',
  'payloads_in_earth_orbit',
  'rocket_bodies_in_earth_orbit',
  'payloads_launched',
  'rocket_bodies_launched',
] as const;

/** Columns of `cities.csv`, in order. Rows are sorted by population, largest first. */
export const CITIES_COLUMNS = ['name', 'country', 'latitude', 'longitude', 'population'] as const;

/**
 * `places.json`: a grid of `rows` by `columns` cells, `cell_degrees` on a
 * side, rows from the north pole down and columns from longitude -180
 * eastwards. A cell is named by the place its centre lies in: a country, or
 * else a marine area, the smaller where two overlap.
 */
export interface PlaceGridFile {
  readonly cell_degrees: number;
  readonly columns: number;
  readonly rows: number;
  /** The names as the source writes them; entry 0 is empty and means no name. */
  readonly names: readonly string[];
  /** For each name `country` or `marine`; entry 0 is empty. */
  readonly kinds: readonly string[];
  /**
   * One text per row: runs of equal cells, each as the column the run begins
   * at and the number of its name, all separated by single spaces.
   */
  readonly row_runs: readonly string[];
}

/** One raw input the snapshot was built from. */
export interface SnapshotInput {
  /** Path inside the repository, with forward slashes. */
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
  /** When the file was downloaded, ISO 8601 in UTC, as recorded in `data/raw/sources.json`. */
  readonly retrieved_utc: string;
  /** The file's own date as the publisher's server stated it, where it stated one. */
  readonly last_modified_utc?: string;
}

/** One snapshot file as the manifest lists it. */
export interface SnapshotOutput {
  readonly bytes: number;
  readonly sha256: string;
  /** Data rows of a CSV file; answers in `answers.json`; rules in `accounting.json`; runs in `places.json`. */
  readonly rows: number;
}

/** `meta.json`. It carries no time of building: the same inputs give the same bytes. */
export interface SnapshotMeta {
  readonly schema_version: number;
  /**
   * The date the page shows as the date of its data: when the last of the
   * element-set files was downloaded.
   */
  readonly elements_retrieved_utc: string;
  /** When the first of the element-set files was downloaded. */
  readonly elements_first_retrieved_utc: string;
  readonly catalogue_retrieved_utc: string;
  /** The catalogue file's own date, where the publisher's server stated one. */
  readonly catalogue_last_modified_utc?: string;
  /** The first and last dates in the catalogue, `YYYY-MM-DD`. */
  readonly catalogue_dates: {
    readonly first_launch: string;
    readonly last_launch: string;
    readonly last_decay: string;
  };
  readonly inputs: readonly SnapshotInput[];
  /** The Natural Earth files `cities.csv` and `places.json` were made from. */
  readonly geography_inputs: readonly {
    readonly path: string;
    readonly bytes: number;
    readonly sha256: string;
  }[];
  /** Every other snapshot file, by file name. */
  readonly outputs: Readonly<Record<string, SnapshotOutput>>;
  readonly counts: {
    /** Rows in `catalogue.csv`: objects ever catalogued. */
    readonly catalogued: number;
    /** Catalogue rows that pass the Earth-orbit rule. */
    readonly in_earth_orbit: number;
    /** Rows in `elements.csv`: objects the site can draw. */
    readonly drawn: number;
    readonly in_earth_orbit_by_class: Readonly<Record<ObjectClass, number>>;
    readonly drawn_by_class: Readonly<Record<ObjectClass, number>>;
    /** In Earth orbit with no element set: counted on the page, not drawn. */
    readonly not_drawn_by_class: Readonly<Record<ObjectClass, number>>;
  };
  /**
   * Oldest, middle and newest epoch among the element sets, ISO 8601 in UTC.
   * `newest` can be later than `elements_retrieved_utc`: the publisher issues
   * some element sets ahead of time. It is not the date of the data and is
   * never shown as one. `after_retrieval` counts such element sets.
   */
  readonly element_epochs: {
    readonly oldest: string;
    readonly median: string;
    readonly newest: string;
    readonly after_retrieval: number;
  };
}

/** One line of the accounting: a rule and the rows it acted on. */
export interface AccountingRule {
  /** Stable identifier, also the name of the SQL that applies the rule. */
  readonly id: string;
  /** The rule in one plain sentence. */
  readonly rule: string;
  readonly effect: 'dropped' | 'merged' | 'reclassified' | 'noted';
  readonly rows: number;
  /** The file that states the rule, inside the repository. */
  readonly sql_file: string;
}

/** `accounting.json`. `rows_read` equals `rows_kept` plus the rows of every dropping or merging rule. */
export interface SnapshotAccounting {
  readonly schema_version: number;
  readonly inputs: readonly { readonly path: string; readonly rows_read: number }[];
  readonly rows_read: number;
  readonly rows_kept: number;
  readonly rules: readonly AccountingRule[];
  /** Rows that no rule explains. The pipeline fails unless this is zero. */
  readonly unaccounted: 0;
  /** The catalogue: every row read is written, none is dropped. */
  readonly catalogue: {
    readonly path: string;
    readonly rows_read: number;
    readonly rows_kept: number;
    readonly unaccounted: 0;
  };
}

/** One catalogue question with the answer the pipeline got from the same SQL text. */
export interface QuestionAnswer {
  /** File name of the question without its extension, such as `junk_share`. */
  readonly id: string;
  /** SHA-256 of the SQL text, so the site can show it ran the same query. */
  readonly sql_sha256: string;
  readonly columns: readonly string[];
  /** Whole numbers and text only, so that every database engine prints the same answer. */
  readonly rows: readonly (readonly (string | number | null)[])[];
}

/** `answers.json`. */
export interface SnapshotAnswers {
  readonly schema_version: number;
  readonly answers: readonly QuestionAnswer[];
}
