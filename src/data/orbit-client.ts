/**
 * The page's side of the conversation with the orbit worker. It turns the
 * messages of `src/orbit/protocol.ts` into promises: the worker answers its
 * requests one at a time and in order, so each answer belongs to the oldest
 * request still waiting.
 *
 * It takes anything that can post and receive those messages, so the same
 * class is tested in Node against the worker's own logic without a worker.
 */
import type { JoinCounts } from '../core/refresh.ts';
import type { EpochMs, Observer } from '../core/types.ts';
import type { OrbitRequest, OrbitResponse, PassSearchResult } from '../orbit/protocol.ts';

/** The part of a worker this client uses. */
export interface OrbitPort {
  postMessage(request: OrbitRequest): void;
  onmessage: ((event: { readonly data: OrbitResponse }) => void) | null;
  onerror: ((event: { readonly message?: string }) => void) | null;
}

export type LoadedResponse = Extract<OrbitResponse, { type: 'loaded' }>;
export type FrameResponse = Extract<OrbitResponse, { type: 'frame' }>;

interface Waiting {
  readonly expects: OrbitResponse['type'];
  readonly resolve: (response: OrbitResponse) => void;
  readonly reject: (error: Error) => void;
}

export class OrbitClient {
  readonly #port: OrbitPort;
  readonly #waiting: Waiting[] = [];
  /** Set once the worker has failed: it will answer nothing more. */
  #failed: Error | null = null;

  constructor(port: OrbitPort) {
    this.#port = port;
    port.onmessage = (event) => {
      this.#receive(event.data);
    };
    port.onerror = (event) => {
      const error = new Error(`The orbit worker stopped: ${event.message ?? 'no message'}`);
      this.#failed = error;
      for (const waiting of this.#waiting.splice(0)) waiting.reject(error);
    };
  }

  #receive(response: OrbitResponse): void {
    const waiting = this.#waiting.shift();
    if (waiting === undefined) return;
    if (response.type === 'error') {
      waiting.reject(new Error(response.message));
    } else if (response.type !== waiting.expects) {
      waiting.reject(new Error(`Expected "${waiting.expects}" from the orbit worker, got "${response.type}"`));
    } else {
      waiting.resolve(response);
    }
  }

  #ask<T extends OrbitResponse>(request: OrbitRequest, expects: T['type']): Promise<T> {
    // A worker that has failed answers nothing: a request sent to it would wait for ever.
    if (this.#failed !== null) return Promise.reject(this.#failed);
    return new Promise<T>((resolve, reject) => {
      this.#waiting.push({ expects, resolve: resolve as (response: OrbitResponse) => void, reject });
      this.#port.postMessage(request);
    });
  }

  /** Replaces the element sets. The answer fixes the index of every later array. */
  load(elementsCsv: string): Promise<LoadedResponse> {
    return this.#ask<LoadedResponse>({ type: 'load', elementsCsv }, 'loaded');
  }

  /** The same, from the element sets written column by column. */
  loadColumns(elementColumns: string): Promise<LoadedResponse> {
    return this.#ask<LoadedResponse>({ type: 'loadColumns', elementColumns }, 'loaded');
  }

  /**
   * Replaces the element sets of the loaded objects with newer ones. The
   * objects keep their places in every array; the answer counts the join.
   */
  async reload(elementsCsv: string): Promise<JoinCounts> {
    const answer = await this.#ask<Extract<OrbitResponse, { type: 'reloaded' }>>(
      { type: 'reload', elementsCsv },
      'reloaded',
    );
    return answer.counts;
  }

  /** Where every object is at an instant. */
  frame(timeMs: EpochMs): Promise<FrameResponse> {
    return this.#ask<FrameResponse>({ type: 'frame', timeMs }, 'frame');
  }

  /**
   * One object's path, for drawing its orbit: `steps + 1` Earth-fixed
   * positions in kilometres over `durationS` seconds from `startMs`.
   */
  async path(
    noradId: number,
    startMs: EpochMs,
    durationS: number,
    steps: number,
  ): Promise<Float32Array> {
    const answer = await this.#ask<Extract<OrbitResponse, { type: 'path' }>>(
      { type: 'path', noradId, startMs, durationS, steps },
      'path',
    );
    return answer.positionsEcefKm;
  }

  /** One object's next pass over the observer from `fromMs`, or why there is none. */
  async pass(noradId: number, fromMs: EpochMs): Promise<PassSearchResult> {
    const answer = await this.#ask<Extract<OrbitResponse, { type: 'pass' }>>(
      { type: 'pass', noradId, fromMs },
      'pass',
    );
    return answer.result;
  }

  /**
   * Changes the place the sky is observed from. The worker answers only a
   * place that is not on the Earth, with an error that would be taken for the
   * answer to the next request; so the place is checked by the caller first
   * (`isValidObserver` in `src/core/observer-geometry.ts`).
   */
  setObserver(observer: Observer): void {
    this.#port.postMessage({ type: 'observer', observer });
  }

  /** True once the worker has failed. Every request from then on is refused at once. */
  get failed(): boolean {
    return this.#failed !== null;
  }

  /** Requests sent and not yet answered. */
  get pending(): number {
    return this.#waiting.length;
  }
}
