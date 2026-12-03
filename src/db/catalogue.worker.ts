/**
 * The database worker: SQLite compiled to WebAssembly, in a thread of its
 * own, so that building the catalogue table never holds up the picture.
 *
 * It fetches the catalogue file itself, so the six megabytes of text never
 * pass through the page's thread. Nothing is asked of any address but the
 * page's own.
 */
import initSqlJs from 'sql.js/dist/sql-wasm-browser.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import type { DbRequest, DbResponse } from './protocol.ts';
import {
  buildCatalogue,
  ENGINE_NAME,
  runQuery,
  setNotDrawn,
  type SqliteCatalogue,
} from './sqlite-catalogue.ts';

interface WorkerScope {
  onmessage: ((event: MessageEvent<DbRequest>) => void) | null;
  postMessage(message: DbResponse): void;
}
const scope = self as unknown as WorkerScope;

let catalogue: SqliteCatalogue | null = null;
/** The list `drawn` was last set from, so the same list is not applied twice. */
let notDrawnKey = '';

async function open(catalogueUrl: string): Promise<SqliteCatalogue> {
  const [SQL, response] = await Promise.all([
    initSqlJs({ locateFile: () => wasmUrl }),
    fetch(catalogueUrl),
  ]);
  if (!response.ok) throw new Error(`The catalogue file: HTTP ${String(response.status)}`);
  return buildCatalogue(SQL, await response.text());
}

async function answer(request: DbRequest): Promise<DbResponse> {
  if (request.type === 'open') {
    catalogue ??= await open(request.catalogueUrl);
    return {
      type: 'opened',
      id: request.id,
      engine: ENGINE_NAME,
      version: catalogue.version,
      catalogueRows: catalogue.catalogueRows,
    };
  }
  if (catalogue === null) throw new Error('The database is not built yet');
  if (request.type === 'query') {
    const startedMs = performance.now();
    const result = runQuery(catalogue.db, request.sql);
    return { type: 'rows', id: request.id, ...result, elapsedMs: performance.now() - startedMs };
  }
  if (request.type === 'notDrawn') {
    const sorted = [...request.noradIds].sort((a, b) => a - b);
    const key = sorted.join(',');
    if (key !== notDrawnKey) {
      setNotDrawn(catalogue.db, sorted);
      notDrawnKey = key;
    }
    return { type: 'done', id: request.id };
  }
  catalogue.db.close();
  catalogue = null;
  return { type: 'done', id: request.id };
}

scope.onmessage = (event) => {
  const request = event.data;
  answer(request).then(
    (response) => {
      scope.postMessage(response);
    },
    (error: unknown) => {
      scope.postMessage({
        type: 'error',
        id: request.id,
        message: error instanceof Error ? error.message : String(error),
      });
    },
  );
};
