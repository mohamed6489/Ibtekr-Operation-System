// address_drop — SF-036 · one address out of the book, and the book back (contract §3.2). Someone else's address is the
// same answer as one that is not there: 404.
import { hashOf } from '../../_shared/store-code.js';

/** The answer of one `address_drop`: `{ ok, addresses }`, or 404 when the address is not this session's. */
export async function addressDropAct(request, deps) {
  const body = request.body || {};
  const id = String(body.id == null ? '' : body.id).trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { status: 400, error: 'bad_request', field: 'id' };
  const session = request.session || '';
  if (!session) return { status: 404, error: 'not_found' };
  const addresses = await deps.db.rpc('shop_address_drop', { p_session: await hashOf(session), p_id: id });
  if (!addresses) return { status: 404, error: 'not_found' };
  return { status: 200, body: { ok: true, addresses } };
}
