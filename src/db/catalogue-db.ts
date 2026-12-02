/**
 * The contract between the page and the database that runs in the browser.
 * Types only.
 *
 * Which engine stands behind this interface is decided by measurement, not
 * here. Everything outside `src/db/` talks to the database through this
 * interface and never imports an engine, so the engine can be replaced without
 * touching the page.
 *
 * The tables are the same in every engine and are named after the snapshot
 * files they are loaded from: `catalogue` (the columns of `catalogue.csv`) and
 * `elements` (the columns of `elements.csv`).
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
  /** Rows loaded into each table. */
  readonly rows: { readonly catalogue: number; readonly elements: number };
}

export interface CatalogueDb {
  readonly info: CatalogueDbInfo;
  /** Runs one read-only statement. Rejects on any statement that would change the data. */
  query(sql: string): Promise<QueryResult>;
  /** Releases the engine's memory. The object cannot be used afterwards. */
  close(): Promise<void>;
}

/** Opens a database and loads the two snapshot files into it. */
export type OpenCatalogueDb = (files: {
  readonly catalogueCsv: string;
  readonly elementsCsv: string;
}) => Promise<CatalogueDb>;
