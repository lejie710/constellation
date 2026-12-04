/**
 * The page's side of the database: starts the worker, and gives the rest of
 * the page the one interface of `catalogue-db.ts`.
 */
import type { CatalogueDb, OpenCatalogueDb, QueryResult } from './catalogue-db.ts';
import type { DbRequest, DbResponse } from './protocol.ts';

/** Where the catalogue file is served, beside the other files of the snapshot. */
export const CATALOGUE_URL = 'data/catalogue.csv';

type Sent =
  | { type: 'open'; catalogueUrl: string }
  | { type: 'query'; sql: string }
  | { type: 'notDrawn'; noradIds: readonly number[] }
  | { type: 'close' };

export const openCatalogueDb: OpenCatalogueDb = async () => {
  const startedMs = performance.now();
  const worker = new Worker(new URL('./catalogue.worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<
    number,
    { resolve: (response: DbResponse) => void; reject: (error: Error) => void }
  >();
  let nextId = 0;
  let stopped: Error | null = null;
  const stop = (error: Error): void => {
    stopped = error;
    for (const one of waiting.values()) one.reject(error);
    waiting.clear();
  };
  worker.addEventListener('message', (event: MessageEvent<DbResponse>) => {
    const response = event.data;
    const one = waiting.get(response.id);
    waiting.delete(response.id);
    if (one === undefined) return;
    if (response.type === 'error') one.reject(new Error(response.message));
    else one.resolve(response);
  });
  worker.addEventListener('error', (event) => {
    event.preventDefault();
    stop(new Error(`The database worker stopped: ${event.message || 'its script did not load'}`));
  });
  const ask = (message: Sent): Promise<DbResponse> =>
    new Promise((resolve, reject) => {
      if (stopped !== null) {
        reject(stopped);
        return;
      }
      const id = ++nextId;
      waiting.set(id, { resolve, reject });
      const request: DbRequest = { ...message, id };
      worker.postMessage(request);
    });

  const opened = await ask({
    type: 'open',
    catalogueUrl: new URL(CATALOGUE_URL, document.baseURI).href,
  });
  if (opened.type !== 'opened') throw new Error('The database worker did not open');
  return {
    info: {
      engine: opened.engine,
      version: opened.version,
      catalogueRows: opened.catalogueRows,
      buildMs: performance.now() - startedMs,
    },
    async query(sql: string): Promise<QueryResult> {
      const response = await ask({ type: 'query', sql });
      if (response.type !== 'rows') throw new Error('The database worker did not return rows');
      return { columns: response.columns, rows: response.rows, elapsedMs: response.elapsedMs };
    },
    async setNotDrawn(noradIds: readonly number[]): Promise<void> {
      await ask({ type: 'notDrawn', noradIds });
    },
    async close(): Promise<void> {
      await ask({ type: 'close' });
      worker.terminate();
      stop(new Error('The database is closed'));
    },
  } satisfies CatalogueDb;
};
