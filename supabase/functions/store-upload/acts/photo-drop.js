// photo_drop — SF-020 · one photo the customer took back before the order (contract §3.2). A photo that is already
// on an order is not his to drop: the same 404 as one that is not there.
import { hashOf } from '../../_shared/store-code.js';

/** The answer of one `photo_drop`: `{ ok }`, or 404 when the photo is not this customer's to drop. */
export async function photoDropAct(request, deps) {
  const body = request.body || {};
  const token = String(body.token == null ? '' : body.token).trim();
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { status: 400, error: 'bad_request', field: 'token' };
  const dropped = await deps.db.rpc('shop_upload_drop', { p_token_hash: await hashOf(token) });
  if (dropped !== true) return { status: 404, error: 'not_found' };
  return { status: 200, body: { ok: true } };
}
