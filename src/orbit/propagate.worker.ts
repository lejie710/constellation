/**
 * The worker entry: it passes each message to an `OrbitSession` and posts the
 * answer back, handing over the large arrays instead of copying them. All the
 * logic is in `session.ts`, which is tested without a worker.
 */
import type { OrbitRequest, OrbitResponse } from './protocol.ts';
import { OrbitSession } from './session.ts';

/** The two members of a dedicated worker's global scope that this file uses. */
interface WorkerScope {
  onmessage: ((event: { readonly data: OrbitRequest }) => void) | null;
  postMessage(message: OrbitResponse, transfer: ArrayBuffer[]): void;
}

const scope = self as unknown as WorkerScope;
const session = new OrbitSession();

scope.onmessage = (event) => {
  const reply = session.handle(event.data);
  if (reply !== null) scope.postMessage(reply.response, reply.transfer);
};
