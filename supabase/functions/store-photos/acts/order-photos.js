// order_photos — SF-020 · the photos of one order, seen by two audiences: a member holding `orders.view`, and the maker
// whose line it is. The guard runs in SQL before a single link is minted (`shop_photos_of` / `shop_photos_vendor`), so
// a caller without the right and a caller asking about an order that is not there get the same answer: 404 `order`.
const ORDER = (value) => {
  const order = Number(value);
  return Number.isSafeInteger(order) && order > 0 ? order : null;
};

/** The answer of one `order_photos`: the photos with a fresh one-hour link each, or 404 when there are none to show. */
export async function orderPhotosAct(body, deps, who) {
  const order = ORDER(body.order);
  if (order == null) return { status: 422, body: { ok: false, error: 'order' } };
  const rows = who.kind === 'maker'
    ? await deps.photosForVendor(order, who.vendor)
    : await deps.photosForMember(order, who.token);
  if (!rows.length) return { status: 404, body: { ok: false, error: 'order' } };
  const photos = [];
  for (const row of rows) {
    const url = await deps.signDownload(row.path, row.name);
    if (url) photos.push({ id: row.id, line: row.line == null ? null : Number(row.line), name: row.name, url });
  }
  if (!photos.length) return { status: 404, body: { ok: false, error: 'order' } };
  return { status: 200, body: { ok: true, photos } };
}
