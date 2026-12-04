/**
 * The worker's logic without the worker: it holds the records and the
 * observer and turns each request of `protocol.ts` into a response. Kept
 * apart from the worker entry file so that it runs, and is tested, in Node.
 */
import { DEFAULT_OBSERVER, observerFrame, type ObserverFrame } from '../core/observer-geometry.ts';
import { allocateBatch, batchBuffers, propagateBatch } from './batch.ts';
import { csvFromElementColumns } from './element-columns.ts';
import { joinToSnapshot } from '../core/refresh.ts';
import { parseElementsCsv } from './elements-csv.ts';
import { findNextPass, PASS_SEARCH_HORIZON_MS } from './passes.ts';
import { orbitPath } from './path.ts';
import type { OrbitFailure, OrbitRequest, OrbitResponse } from './protocol.ts';
import { buildRecord, type OrbitRecord } from './record.ts';

/** A response and the buffers inside it that are handed over instead of copied. */
export interface SessionReply {
  readonly response: OrbitResponse;
  readonly transfer: ArrayBuffer[];
}

/** The outcome of reading an element-set file. */
export interface LoadedElements {
  /** The usable records, in the order of the file. */
  readonly records: readonly OrbitRecord[];
  readonly rejected: readonly { readonly noradId: number; readonly reason: OrbitFailure }[];
  readonly malformedLines: readonly number[];
}

/**
 * Element-set CSV text to records. A row that cannot be used is listed with
 * its reason and never dropped silently; when two rows carry the same
 * catalogue number the first is used and the second is listed as a duplicate.
 */
export function loadElements(elementsCsv: string): LoadedElements {
  const parsed = parseElementsCsv(elementsCsv);
  const records: OrbitRecord[] = [];
  const rejected: { noradId: number; reason: OrbitFailure }[] = [];
  const seen = new Set<number>();
  for (const row of parsed.rows) {
    const result = buildRecord(row);
    if (!result.ok) {
      rejected.push({ noradId: result.noradId ?? 0, reason: result.reason });
    } else if (seen.has(result.record.noradId)) {
      rejected.push({ noradId: result.record.noradId, reason: 'duplicate' });
    } else {
      seen.add(result.record.noradId);
      records.push(result.record);
    }
  }
  return { records, rejected, malformedLines: parsed.malformedLines };
}

/** One page's conversation with the orbit model. */
export class OrbitSession {
  /** One entry per loaded object, in the order of the `loaded` message; `null` where a reload left no usable element set. */
  #records: readonly (OrbitRecord | null)[] = [];
  #noradIds: readonly number[] = [];
  #indexById = new Map<number, number>();
  #frame: ObserverFrame = observerFrame(DEFAULT_OBSERVER);

  /**
   * Answers one request. A request that cannot be answered gets an `error`
   * response, never an exception. Setting the observer has no answer: `null`.
   */
  handle(request: OrbitRequest): SessionReply | null {
    try {
      return this.#answer(request);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { response: { type: 'error', message }, transfer: [] };
    }
  }

  #record(noradId: number): OrbitRecord | undefined {
    const index = this.#indexById.get(noradId);
    return index === undefined ? undefined : (this.#records[index] ?? undefined);
  }

  #answer(request: OrbitRequest): SessionReply | null {
    switch (request.type) {
      case 'load': {
        const loaded = loadElements(request.elementsCsv);
        this.#records = loaded.records;
        this.#noradIds = loaded.records.map((record) => record.noradId);
        this.#indexById = new Map(loaded.records.map((record, i) => [record.noradId, i]));
        const noradIds = Uint32Array.from(loaded.records, (record) => record.noradId);
        const epochsMs = Float64Array.from(loaded.records, (record) => record.epochMs);
        return {
          response: {
            type: 'loaded',
            noradIds,
            epochsMs,
            rejected: loaded.rejected,
            malformedLines: loaded.malformedLines,
          },
          transfer: [noradIds.buffer, epochsMs.buffer],
        };
      }
      case 'loadColumns':
        return this.#answer({
          type: 'load',
          elementsCsv: csvFromElementColumns(request.elementColumns),
        });
      case 'reload': {
        // Read whole before anything is replaced: a text that cannot be read leaves the objects as they were.
        const loaded = loadElements(request.elementsCsv);
        const usable = new Map(loaded.records.map((record) => [record.noradId, record]));
        const inData = [
          ...usable.keys(),
          ...loaded.rejected.map((row) => row.noradId).filter((noradId) => noradId !== 0),
        ];
        const joined = joinToSnapshot(this.#noradIds, inData, (noradId) => usable.has(noradId));
        this.#records = this.#noradIds.map((noradId, i) =>
          joined.drawn[i] === 1 ? (usable.get(noradId) ?? null) : null,
        );
        return { response: { type: 'reloaded', counts: joined.counts }, transfer: [] };
      }
      case 'observer': {
        // Throws for a place that is not on the Earth; the previous observer is then kept.
        this.#frame = observerFrame(request.observer);
        return null;
      }
      case 'frame': {
        const arrays = allocateBatch(this.#records.length);
        const summary = propagateBatch(this.#records, request.timeMs, this.#frame, arrays);
        return {
          response: { type: 'frame', timeMs: request.timeMs, ...arrays, ...summary },
          transfer: batchBuffers(arrays),
        };
      }
      case 'path': {
        const record = this.#record(request.noradId);
        if (record === undefined) {
          throw new Error(`No usable element set has catalogue number ${String(request.noradId)}`);
        }
        const positionsEcefKm = orbitPath(
          record,
          request.startMs,
          request.durationS,
          request.steps,
        );
        return {
          response: { type: 'path', noradId: request.noradId, positionsEcefKm },
          transfer: [positionsEcefKm.buffer],
        };
      }
      case 'pass': {
        const record = this.#record(request.noradId);
        const result =
          record === undefined
            ? ({
                found: false,
                reason: 'unknown_object',
                searchedUntilMs: request.fromMs,
              } as const)
            : findNextPass(record, this.#frame, request.fromMs, PASS_SEARCH_HORIZON_MS);
        return { response: { type: 'pass', noradId: request.noradId, result }, transfer: [] };
      }
    }
  }
}
