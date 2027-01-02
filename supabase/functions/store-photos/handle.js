// store-photos — SF-020 · the door the photos are seen through: one action, two callers, and the caller read before the
// action runs (a member's JWT, or the maker portal's own token). Brief §3, contract §11.
import { orderPhotosAct } from './acts/order-photos.js';

/** The actions this function answers, by the name the request carries. */
export const ACTS = { order_photos: orderPhotosAct };

/** One request in, one answer out: `{ status, body }`. */
export async function handle(request, deps) {
  if (request.method === 'OPTIONS') return { status: 204, body: null };
  if (request.method !== 'POST') return { status: 405, body: { ok: false, error: 'method' } };
  let body = null;
  try {
    body = await request.json();
  } catch (error) {
    return { status: 400, body: { ok: false, error: 'bad_request' } };
  }
  const who = await deps.callerOf(request);
  if (!who) return { status: 401, body: { ok: false, error: 'who' } };
  const act = ACTS[body && body.action];
  if (!act) return { status: 404, body: { ok: false, error: 'action' } };
  return act(body, deps, who);
}
