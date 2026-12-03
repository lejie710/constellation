/**
 * The contract between the page and the database that runs in the browser.
 * Types only.
 *
 * Everything outside `src/db/` talks to the database through this interface
 * and never imports an engine, so the engine can be replaced without
 * touching the page. The engine was chosen by measurement
 * (`evidence/database-choice/report.md`).
 *
 * The tables are those of `pipeline/sql/schema.sql`. `catalogue` holds the
 * columns of `catalogue.csv` and one more, `drawn`, which the page keeps
 * equal to what its picture shows (see {@link CatalogueDb.setNotDrawn}).
 * `elements` is created and left empty: no question on the page reads it,
 * and filling it would send the visitor four megabytes for nothing.
 */

/** A value a query can return. */
export type SqlValue = string | number | null;

export interface QueryResult {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly SqlValue[])[];
  /** Time the engine took to run the statement, in milliseconds. */
  readonly elapsedMs: number;
}

export interface CatalogueDbInfo {
  /** Name of the engine as shown on the page, such as its product name. */
  readonly engine: string;
  /** Version the engine reports about itself. */
  readonly version: string;
  /** Rows loaded into the catalogue table. */
  readonly catalogueRows: number;
  /** Time from starting the worker to the table being filled, in milliseconds. */
  readonly buildMs: number;
}

export interface CatalogueDb {
  readonly info: CatalogueDbInfo;
  /** Runs one read-only statement. Rejects on any statement that would change the data. */
  query(sql: string): Promise<QueryResult>;
  /**
   * Says which objects that have an element set are not drawn this second,
   * by catalogue number. Afterwards `drawn` is 1 for exactly the objects on
   * the globe. The same list as last time costs nothing.
   */
  setNotDrawn(noradIds: readonly number[]): Promise<void>;
  /** Releases the engine's memory. The object cannot be used afterwards. */
  close(): Promise<void>;
}

/** Starts the database's worker and fills the catalogue table from the snapshot. */
export type OpenCatalogueDb = () => Promise<CatalogueDb>;
