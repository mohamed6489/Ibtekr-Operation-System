// photos — the photos of one order in the customer's own account (contract §3.2). The session is the guard: a number
// that is not this phone's is the same 404 as a number that does not exist, and `shop_photos_mine` decides before a
// single link is minted. A link lives an hour, and neither a token nor a storage path is handed back.
import { hashOf } from '../../_shared/store-code.js';

/** The number as the page sends it: `1096002` or `IB-1096002`. */
const NUMBER = /^(IB-)?\d{1,12}$/i;

/** The answer of one `photos`: `{ ok, photos: [{ id, url }] }`, or 404 when the order is not this session's. */
export async function photosAct(request, deps) {
  const body = request.body || {};
  const number = String(body.number == null ? '' : body.number).trim();
  if (!NUMBER.test(number)) return { status: 400, error: 'bad_request', field: 'number' };
  const session = request.session || '';
  if (!session) return { status: 404, error: 'not_found' };
  const rows = await deps.db.rpc('shop_photos_mine', { p_session: await hashOf(session), p_number: number });
  if (!rows) return { status: 404, error: 'not_found' };
  const photos = [];
  for (const row of rows) {
    const url = await deps.signDownload(String(row.path), String(row.name || 'photo'));
    if (url) photos.push({ id: row.id, url });
  }
  return { status: 200, body: { ok: true, photos } };
}
