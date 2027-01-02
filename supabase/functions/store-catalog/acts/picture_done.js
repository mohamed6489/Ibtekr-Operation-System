// picture_done — the member says the sizes are in the bucket, and the row is written (SF-026 §3). The address must be one
// of ours, the address of the row is the site's own plus that path, and the row is keyed by the path: the same picture
// twice is one picture.
import { fail } from '../fail.js';
import '../../_shared/media-path.js';

/** One `picture_done`: `{ ok, picture }` — the row as the database answered it. */
export async function pictureDoneAct(request, deps) {
  const M = globalThis.IBMediaPath;
  const body = request.body || {};
  const path = String(body.path || '');
  const bytes = Number(body.bytes);
  const w = body.w == null ? null : Number(body.w);
  const h = body.h == null ? null : Number(body.h);
  if (M.shapeOf(path) !== 'media') return fail('bad_request', 400, 'path');
  if (M.isFull(path)) return fail('bad_request', 400, 'path'); // the original has no row of its own
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > M.MAX_BYTES) return fail('bad_request', 400, 'bytes');
  // the room the page keeps before the picture lands: both numbers or neither, and neither only when nobody knows them
  if ((w === null) !== (h === null)) return fail('bad_request', 400, 'size');
  if (w !== null && (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0 || w > 40000 || h > 40000)) {
    return fail('bad_request', 400, 'size');
  }
  const site = String(deps.site || '').replace(/\/+$/, '');
  if (!site) return fail('not_ready', 500);
  const row = await deps.db.rpc('shop_media_taken', {
    p: {
      path,
      url: site + path,
      kind: 'picture',
      set_name: body.set_name == null ? null : String(body.set_name),
      alt_ar: body.alt_ar == null ? null : String(body.alt_ar),
      alt_en: body.alt_en == null ? null : String(body.alt_en),
      bytes,
      w,
      h,
    },
  });
  return { status: 200, body: { ok: true, picture: row } };
}
