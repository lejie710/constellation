/**
 * The catalogue in SQLite: creating the tables of `pipeline/sql/schema.sql`,
 * filling `catalogue` from the text of `catalogue.csv`, keeping `drawn` in
 * step with the picture, and running a question.
 *
 * Every SQL text here is a file of the pipeline, imported as text: the schema
 * and the two statements about `drawn` exist once, and the pipeline runs the
 * same bytes. Nothing in this file knows where the engine came from, so the
 * worker and a test in Node both use it.
 */
import clearDrawnSql from '../../pipeline/sql/drawn/clear.sql?raw';
import resetDrawnSql from '../../pipeline/sql/drawn/reset.sql?raw';
import schemaSql from '../../pipeline/sql/schema.sql?raw';
import type { SqlJsDatabase, SqlJsStatic } from 'sql.js/dist/sql-wasm-browser.js';
import type { SqlValue } from './catalogue-db.ts';
import { csvFields } from './csv-line.ts';

/** The engine's name as the page shows it. */
export const ENGINE_NAME = 'SQLite';

/** A statement the page may run begins with one of these words: it reads and changes nothing. */
const READS = /^(?:SELECT|WITH)\b/i;

/** An SQL text without its comment lines. */
const withoutComments = (sql: string): string =>
  sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .trim();

/** True for a single statement that only reads. */
export function isReadOnly(sql: string): boolean {
  const statement = withoutComments(sql);
  return READS.test(statement) && !statement.includes(';');
}

export interface SqliteCatalogue {
  readonly db: SqlJsDatabase;
  readonly version: string;
  readonly catalogueRows: number;
}

/** Creates the tables and fills `catalogue` from the file's text; `drawn` starts equal to `has_elements`. */
export function buildCatalogue(SQL: SqlJsStatic, catalogueCsv: string): SqliteCatalogue {
  const db = new SQL.Database();
  db.run(schemaSql);
  const lines = catalogueCsv.split('\n');
  const header = (lines[0] ?? '').replace(/\r$/, '');
  const columns = header.split(',');
  if (columns.length < 2 || columns[0] !== 'norad_cat_id') {
    throw new Error('The catalogue file does not begin with its column names');
  }
  db.run('BEGIN');
  const insert = db.prepare(
    `INSERT INTO catalogue (${header}) VALUES (${columns.map(() => '?').join(', ')})`,
  );
  let rows = 0;
  for (let k = 1; k < lines.length; k++) {
    const line = (lines[k] ?? '').replace(/\r$/, '');
    if (line === '') continue;
    const fields = csvFields(line);
    if (fields.length !== columns.length) {
      insert.free();
      throw new Error(
        `Line ${String(k + 1)} of the catalogue file has ${String(fields.length)} fields`,
      );
    }
    insert.run(fields);
    rows++;
  }
  insert.free();
  db.run(resetDrawnSql);
  db.run('COMMIT');
  const version = String(db.exec('SELECT sqlite_version()')[0]?.values[0]?.[0] ?? '');
  return { db, version, catalogueRows: rows };
}

/** Makes `drawn` 1 for every object with an element set except those named. */
export function setNotDrawn(db: SqlJsDatabase, noradIds: readonly number[]): void {
  db.run('BEGIN');
  db.run(resetDrawnSql);
  const clear = db.prepare(clearDrawnSql);
  for (const noradId of noradIds) clear.run([noradId]);
  clear.free();
  db.run('COMMIT');
}

/** Runs one read-only statement and returns its rows: whole numbers and text. */
export function runQuery(
  db: SqlJsDatabase,
  sql: string,
): { columns: string[]; rows: SqlValue[][] } {
  if (!isReadOnly(sql)) throw new Error('Only a single SELECT is run');
  const result = db.exec(sql)[0];
  if (result === undefined) return { columns: [], rows: [] };
  return {
    columns: result.columns,
    rows: result.values.map((row) =>
      row.map((value) => (value instanceof Uint8Array ? null : value)),
    ),
  };
}
