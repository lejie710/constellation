/**
 * The messages between the page and the database worker. Every request
 * carries a number and is answered by one message with the same number.
 */
import type { SqlValue } from './catalogue-db.ts';

export type DbRequest =
  /** Start the engine, create the tables and fill `catalogue` from the file at `catalogueUrl`. */
  | { readonly type: 'open'; readonly id: number; readonly catalogueUrl: string }
  | { readonly type: 'query'; readonly id: number; readonly sql: string }
  | { readonly type: 'notDrawn'; readonly id: number; readonly noradIds: readonly number[] }
  | { readonly type: 'close'; readonly id: number };

export type DbResponse =
  | {
      readonly type: 'opened';
      readonly id: number;
      readonly engine: string;
      readonly version: string;
      readonly catalogueRows: number;
    }
  | {
      readonly type: 'rows';
      readonly id: number;
      readonly columns: string[];
      readonly rows: SqlValue[][];
      readonly elapsedMs: number;
    }
  | { readonly type: 'done'; readonly id: number }
  | { readonly type: 'error'; readonly id: number; readonly message: string };
