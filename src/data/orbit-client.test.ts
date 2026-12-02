import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { OrbitRequest, OrbitResponse } from '../orbit/protocol.ts';
import { OrbitSession } from '../orbit/session.ts';
import { OrbitClient, type OrbitPort } from './orbit-client.ts';

/** The first rows of the shipped element sets: real objects, a file small enough for a test. */
const ELEMENTS = readFileSync(resolve(import.meta.dirname, '../../data/snapshot/elements.csv'), 'utf8')
  .split('\n')
  .slice(0, 41)
  .join('\n');
const WHEN = Date.parse('2026-12-01T02:00:00Z');

/** A port that answers with the worker's own logic, a moment later, as a worker does. */
function sessionPort(): OrbitPort & { requests: OrbitRequest[] } {
  const session = new OrbitSession();
  const port: OrbitPort & { requests: OrbitRequest[] } = {
    requests: [],
    onmessage: null,
    onerror: null,
    postMessage(request) {
      port.requests.push(request);
      const reply = session.handle(request);
      if (reply !== null) queueMicrotask(() => port.onmessage?.({ data: reply.response }));
    },
  };
  return port;
}

/** A port that answers each request with the next of a list of prepared responses. */
function scriptedPort(responses: OrbitResponse[]): OrbitPort {
  const port: OrbitPort = {
    onmessage: null,
    onerror: null,
    postMessage() {
      const next = responses.shift();
      if (next !== undefined) queueMicrotask(() => port.onmessage?.({ data: next }));
    },
  };
  return port;
}

describe('the page’s side of the orbit worker', () => {
  it('loads the element sets and learns the order of the objects', async () => {
    const client = new OrbitClient(sessionPort());
    const loaded = await client.load(ELEMENTS);
    expect(loaded.noradIds).toHaveLength(40);
    expect(loaded.noradIds[0]).toBe(12);
    expect(loaded.rejected).toEqual([]);
  });

  it('gets a frame whose count is the number of marks, for the instant asked about', async () => {
    const client = new OrbitClient(sessionPort());
    await client.load(ELEMENTS);
    const frame = await client.frame(WHEN);
    expect(frame.timeMs).toBe(WHEN);
    expect(frame.positionsEcefKm).toHaveLength(40 * 3);
    expect(frame.aboveCount).toBe(frame.above.reduce((sum, mark) => sum + mark, 0));
    expect(frame.placedCount).toBe(frame.placed.reduce((sum, mark) => sum + mark, 0));
  });

  it('gives each answer to the request it belongs to, in order', async () => {
    const client = new OrbitClient(sessionPort());
    await client.load(ELEMENTS);
    const [first, second] = await Promise.all([client.frame(WHEN), client.frame(WHEN + 8000)]);
    expect(first.timeMs).toBe(WHEN);
    expect(second.timeMs).toBe(WHEN + 8000);
    expect(client.pending).toBe(0);
  });

  it('counts the requests that are still waiting', async () => {
    const client = new OrbitClient(sessionPort());
    const loading = client.load(ELEMENTS);
    expect(client.pending).toBe(1);
    await loading;
    expect(client.pending).toBe(0);
  });

  it('sends the observer without waiting for an answer', () => {
    const port = sessionPort();
    const client = new OrbitClient(port);
    client.setObserver({ latitudeDeg: 1.35, longitudeDeg: 103.82, heightKm: 0 });
    expect(port.requests).toEqual([
      { type: 'observer', observer: { latitudeDeg: 1.35, longitudeDeg: 103.82, heightKm: 0 } },
    ]);
    expect(client.pending).toBe(0);
  });

  it('turns the worker’s error into a rejection', async () => {
    const client = new OrbitClient(scriptedPort([{ type: 'error', message: 'no element sets' }]));
    await expect(client.frame(WHEN)).rejects.toThrow('no element sets');
  });

  it('rejects an answer of the wrong kind instead of passing it on', async () => {
    const wrong: OrbitResponse = { type: 'path', noradId: 12, positionsEcefKm: new Float32Array(3) };
    const client = new OrbitClient(scriptedPort([wrong]));
    await expect(client.frame(WHEN)).rejects.toThrow(/Expected "frame"/);
  });

  it('rejects everything that is waiting when the worker stops', async () => {
    const port = scriptedPort([]);
    const client = new OrbitClient(port);
    const waiting = client.frame(WHEN);
    port.onerror?.({ message: 'out of memory' });
    await expect(waiting).rejects.toThrow(/out of memory/);
  });

  it('refuses every request after the worker has failed, so none waits for ever', async () => {
    // A worker whose script did not load fails before anything was asked of it.
    const port = scriptedPort([]);
    const client = new OrbitClient(port);
    expect(client.failed).toBe(false);
    port.onerror?.({ message: 'the script did not load' });
    expect(client.failed).toBe(true);
    await expect(client.loadColumns('a\n')).rejects.toThrow(/did not load/);
    await expect(client.frame(WHEN)).rejects.toThrow(/did not load/);
    expect(client.pending).toBe(0);
  });
});
