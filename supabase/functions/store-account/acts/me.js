// me — SF-019 · who the session says you are (contract §3.2). No session is not an error: the page draws its signed-out
// self. The number comes back masked by the phone, never by this file.
import { hashOf } from '../../_shared/store-code.js';

/** The answer of one `me`: `{ ok, me }` with `{ phone, name, addresses }` (contract §4), or null when there is no live
 * session. The address book comes with it, so the account screen asks once; the name is the one on the first saved
 * address, and empty until one is saved. */
export async function meAct(request, deps) {
  const token = request.session || '';
  if (!token) return { status: 200, body: { ok: true, me: null } };
  const hash = await hashOf(token);
  const phone = await deps.db.rpc('shop_session_phone', { p_token_hash: hash });
  if (!phone) return { status: 200, body: { ok: true, me: null } };
  const book = await deps.db.rpc('shop_addresses_of', { p_session: hash });
  const addresses = Array.isArray(book) ? book : [];
  const first = addresses.find((one) => one && one.is_first) || addresses[0] || {};
  return { status: 200, body: { ok: true, me: { phone, name: first.name || '', addresses } } };
}
