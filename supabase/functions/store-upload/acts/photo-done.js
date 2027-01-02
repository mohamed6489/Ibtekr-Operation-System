// photo_done — SF-020 · the file the browser says it uploaded, and what the server finds there (contract §3.2, §4, G14).
// The server reads the first bytes itself: the type and the size must be the ones that were asked for, the picture must
// be a real one and under forty megapixels. Anything else is removed from storage and the answer is `photo`.
import { hashOf } from '../../_shared/store-code.js';
import { sniffImage } from '../../_shared/design-image.js';

/** The two words a body may carry: the upload's id and its token. */
function askOf(body) {
  const id = String(body.id == null ? '' : body.id).trim();
  const token = String(body.token == null ? '' : body.token).trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { field: 'id' };
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { field: 'token' };
  return { id, token };
}

/** The file as it landed, or the refusal: 404 when the token is not a waiting upload, 422 when no bytes came. */
async function fileOf(deps, row) {
  if (!row || !row.path) return { stop: { status: 404, error: 'not_found' } };
  const got = await deps.readFile(String(row.path));
  if (!got) return { stop: { status: 422, error: 'photo' }, row };
  return { got, row };
}

/** The answer of one `photo_done`: `{ ok }`, or 422 `photo` when the file is not the file that was asked for. */
export async function photoDoneAct(request, deps) {
  const body = request.body || {};
  const ask = askOf(body);
  if (ask.field) return { status: 400, error: 'bad_request', field: ask.field };
  const hash = await hashOf(ask.token);
  const found = await fileOf(deps, await deps.db.rpc('shop_upload_row', { p_token_hash: hash }));
  if (found.stop) return found.stop;
  const { row, got } = found;
  const sniffed = sniffImage(got.bytes);
  const same = sniffed && sniffed.mime === row.mime && Number(got.bytes.length) === Number(row.bytes) &&
    sniffed.w * sniffed.h <= 40000000;
  if (!same) {
    await deps.removeFile(String(row.path));
    await deps.db.rpc('shop_photo_taken', { p: { token_hash: hash, mime: 'refused', bytes: -1, w: 0, h: 0 } });
    return { status: 422, error: 'photo' };
  }
  const taken = await deps.db.rpc('shop_photo_taken', {
    p: { token_hash: hash, mime: sniffed.mime, bytes: got.bytes.length, w: sniffed.w, h: sniffed.h },
  });
  if (!taken) return { status: 422, error: 'photo' };
  return { status: 200, body: { ok: true } };
}
