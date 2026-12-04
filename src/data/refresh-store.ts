/**
 * What the refresh keeps in the browser between visits, and the only thing
 * this site stores anywhere: the time its last round of requests began, the
 * three public texts of the last round that succeeded, and the time of that
 * round (`StoredRound`). Nothing about
 * the visitor is in it: no place, no identifier, no history of visits.
 *
 * It is one record in one IndexedDB store. IndexedDB, because it holds
 * several megabytes of text, takes the time and the texts in one write that
 * either happens whole or not at all, and can be used from a worker.
 */
import { isStoredRound, type StoredRound } from '../core/refresh.ts';

/** The database, its one store and the one key in it. A test reads the same names. */
export const REFRESH_STORE = {
  database: 'constellation-orbit-data',
  version: 1,
  store: 'rounds',
  key: 'last',
} as const;

/** The record as it is written: the three fields of a round and nothing else. */
const recordOf = (round: StoredRound): StoredRound => ({
  requestedAtMs: round.requestedAtMs,
  files: round.files,
  filesAtMs: round.filesAtMs,
});

function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('The storage refused a request'));
    };
  });
}

function open(): Promise<IDBDatabase> {
  const request = indexedDB.open(REFRESH_STORE.database, REFRESH_STORE.version);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains(REFRESH_STORE.store)) {
      request.result.createObjectStore(REFRESH_STORE.store);
    }
  };
  return new Promise<IDBDatabase>((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('The storage could not be opened'));
    };
    request.onblocked = () => {
      reject(new Error('The storage is held by another page'));
    };
  });
}

/** Resolves when a transaction is committed, rejects when it is not. */
function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => {
      resolve();
    };
    transaction.onerror = () => {
      reject(transaction.error ?? new Error('The storage refused the write'));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('The storage gave up the write'));
    };
  });
}

/**
 * Reads the stored round and stores what `next` makes of it, unless that is
 * `null`, in one transaction: the browser lets no other tab or worker read
 * or write the store between the two. Resolves with what was stored before
 * (`null` when nothing was, or when what was stored is not a round), once
 * the transaction is committed.
 */
export async function exchangeStoredRound(
  next: (stored: StoredRound | null) => StoredRound | null,
): Promise<StoredRound | null> {
  const database = await open();
  try {
    const transaction = database.transaction(REFRESH_STORE.store, 'readwrite');
    const done = committed(transaction);
    const store = transaction.objectStore(REFRESH_STORE.store);
    const value: unknown = await settled(store.get(REFRESH_STORE.key));
    const stored = isStoredRound(value) ? value : null;
    const round = next(stored);
    if (round !== null) store.put(recordOf(round), REFRESH_STORE.key);
    await done;
    return stored;
  } finally {
    database.close();
  }
}

/** Replaces the stored round. Resolves only once the write is committed. */
export async function writeStoredRound(round: StoredRound): Promise<void> {
  const database = await open();
  try {
    const transaction = database.transaction(REFRESH_STORE.store, 'readwrite');
    const done = committed(transaction);
    transaction.objectStore(REFRESH_STORE.store).put(recordOf(round), REFRESH_STORE.key);
    await done;
  } finally {
    database.close();
  }
}
