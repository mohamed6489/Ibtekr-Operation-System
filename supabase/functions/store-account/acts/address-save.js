// address_save — SF-036 · the customer's own address book, ten at most and one of them first (contract §3.2). The SQL
// keeps the rule; this act only shapes what comes in and what goes back.
import { hashOf } from '../../_shared/store-code.js';

/** The address as the page sends it: the fields the table has, trimmed, and nothing else. */
function addressOf(value) {
  const one = value && typeof value === 'object' ? value : {};
  const text = (key, most = 200) => String(one[key] == null ? '' : one[key]).trim().slice(0, most);
  return {
    id: /^[0-9a-f-]{36}$/i.test(text('id', 36)) ? text('id', 36) : '',
    name: text('name'),
    to_phone: text('to_phone', 20),
    state: text('state', 8),
    area: text('area', 40),
    street: text('street', 300),
    mark: text('mark', 200),
    first: one.first === true,
  };
}

/** The answer of one `address_save`: `{ ok, addresses }`, `field` when the street is missing, or 404 for no session. */
export async function addressSaveAct(request, deps) {
  const body = request.body || {};
  const address = addressOf(body.address);
  if (!address.street) return { status: 400, error: 'bad_request', field: 'street' };
  const session = request.session || '';
  if (!session) return { status: 404, error: 'not_found' };
  const addresses = await deps.db.rpc('shop_address_save', { p_session: await hashOf(session), p: address });
  if (!addresses) return { status: 404, error: 'not_found' };
  return { status: 200, body: { ok: true, addresses } };
}
