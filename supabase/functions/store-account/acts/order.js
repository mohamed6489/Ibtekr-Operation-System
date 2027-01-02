// order — SF-036 · one order of the customer's own, with everything the thanks page shows (contract §3.2). Not his, or
// not there, is the same answer: `404`, so the number itself says nothing.
import { hashOf } from '../../_shared/store-code.js';

/** The answer of one `order`: `{ ok, order }`, or 404 when the order is not this session's. */
export async function orderAct(request, deps) {
  const body = request.body || {};
  const number = String(body.number == null ? '' : body.number).trim();
  if (!/^(IB-)?\d{1,12}$/i.test(number)) return { status: 400, error: 'bad_request', field: 'number' };
  const session = request.session || '';
  if (!session) return { status: 404, error: 'not_found' };
  const order = await deps.db.rpc('shop_my_order', { p_session: await hashOf(session), p_number: number });
  if (!order) return { status: 404, error: 'not_found' };
  return { status: 200, body: { ok: true, order } };
}
