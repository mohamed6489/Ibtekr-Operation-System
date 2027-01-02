// photos — the order's own photos, for the thanks page that just placed it (contract §3.2). The token travels after the
// `#`, so what arrives here is its hash; `shop_photos_thanks` is the guard, and it answers null for a wrong hash, an
// order that is not that one, or an order older than thirty days. A link per photo lives an hour, and the token and the
// storage path never leave this function.
const HASH = /^[0-9a-f]{64}$/;

/** The ask: the order and the token's hash, or the word that stopped it. */
function askOf(body) {
  const order = Number(body.order);
  const hash = typeof body.hash === 'string' ? body.hash.trim().toLowerCase() : '';
  if (!Number.isInteger(order) || order <= 0) return { wrong: 'order' };
  if (!HASH.test(hash)) return { gone: true };
  return { order, hash };
}

/** The answer of one `photos`: `{ ok, photos: [{ id, url }] }`, or the same 404 a page never written gets. */
export async function photosAct(request, deps) {
  const ask = askOf(request.body || {});
  if (ask.wrong) return { status: 400, error: 'bad_request', field: ask.wrong };
  if (ask.gone) return { status: 404, error: 'not_found' };
  const rows = await deps.db.rpc('shop_photos_thanks', { p_order: ask.order, p_hash: ask.hash });
  if (!rows) return { status: 404, error: 'not_found' };
  const photos = [];
  for (const row of rows) {
    const url = await deps.signDownload(String(row.path), String(row.name || 'photo'));
    if (url) photos.push({ id: row.id, url });
  }
  return { status: 200, body: { ok: true, photos } };
}
