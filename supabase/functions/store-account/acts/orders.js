// orders — SF-036 · the customer's own orders, ten to a page (contract §3.2). The session is the identity; the SQL asks
// for the phone behind it, so a session of another number simply sees nothing.
import { hashOf } from '../../_shared/store-code.js';

/** The answer of one `orders`: `{ ok, items, pages }`, or the word that stopped it. */
export async function ordersAct(request, deps) {
  const body = request.body || {};
  const page = Math.max(1, Math.min(999, Number(body.page) || 1));
  const session = request.session || '';
  if (!session) return { status: 200, body: { ok: true, items: [], pages: 0 } };
  const items = await deps.db.rpc('shop_my_orders', { p_session: await hashOf(session), p_page: page });
  const list = Array.isArray(items) ? items : [];
  // a full page means there may be one after it: the page count is what the pager draws
  return { status: 200, body: { ok: true, items: list, pages: list.length === 10 ? page + 1 : page } };
}
