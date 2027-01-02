// thanks.js — SF-018 · the thanks page's answer: `shop_thanks` decides, and this act carries the word back.
// Brief: brief-SF-018-v1.md §3. The token travels after the `#`, so what arrives here is its hash, never the token.
const HASH = /^[0-9a-f]{64}$/;

/** The order behind a token, or the same 404 a page that was never written answers with. */
export async function thanksAct(request, deps) {
  const body = request.body || {};
  const order = Number(body.order);
  const hash = typeof body.hash === 'string' ? body.hash.trim().toLowerCase() : '';
  if (!Number.isInteger(order) || order <= 0) return { status: 400, error: 'bad_request', field: 'order' };
  if (!HASH.test(hash)) return { status: 404, error: 'not_found' };
  const found = await deps.db.rpc('shop_thanks', { p_order: order, p_hash: hash });
  if (!found) return { status: 404, error: 'not_found' };
  return { status: 200, body: { ok: true, order: found.order, fresh: found.fresh === true } };
}
