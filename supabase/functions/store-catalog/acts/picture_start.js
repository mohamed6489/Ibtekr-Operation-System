// picture_start — the member asks for the addresses of one picture's sizes, and their signatures (SF-026 §3, contract §11).
// The member's own JWT says who they are; `shop_media_may` says whether they may (store.edit or the products permission).
// The address is made here and never by the browser: `<slug>-<8 of the fingerprint>` under this month, one per size, and
// each size gets its own line — address, size, type and the minute it stops being good — signed with the door's secret.
import { fail } from '../fail.js';
import '../../_shared/media-path.js';

const HASH = /^[0-9a-f]{64}$/;
const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

/** The slug of a name: what a visitor may read in an address, and nothing else. */
export function slugOf(name) {
  const one = String(name == null ? '' : name).toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  return one || 'picture';
}

/** The address of one size: the size suffix on the base, with the extension of the type that size really is — the sizes
 *  are WebP and the original keeps its own type, so a JPEG original's `-640` ends in `.webp` and its `-full` in `.jpg`. */
export function pathFor(base, size, type) {
  const one = globalThis.IBMediaPath.withSize(base, size);
  const at = one.lastIndexOf('.');
  return one.slice(0, at) + '.' + EXT[type];
}

/** The address of one picture, without a size: `/media/<year>/<month>/<slug>-<8 of the fingerprint>.<ext>`. */
export function baseOf(name, hash, type, nowSeconds) {
  const at = new Date(Number(nowSeconds) * 1000);
  const year = at.getUTCFullYear();
  const month = String(at.getUTCMonth() + 1).padStart(2, '0');
  return '/media/' + year + '/' + month + '/' + slugOf(name) + '-' + String(hash).slice(0, 8) + '.' + EXT[type];
}

/** One `picture_start`: `{ ok, picture: { base, sizes: [{ size, path, bytes, type, until, sign }] } }`. */
export async function pictureStartAct(request, deps) {
  const M = globalThis.IBMediaPath;
  await deps.db.rpc('shop_media_may', {}); // throws for a member who may not, and the answer says so
  const body = request.body || {};
  const hash = String(body.hash || '').toLowerCase();
  const type = String(body.type || '');
  const sizes = body.sizes && typeof body.sizes === 'object' ? body.sizes : null;
  if (!HASH.test(hash)) return fail('bad_request', 400, 'hash');
  if (!EXT[type]) return fail('bad_request', 400, 'type');
  if (!sizes || !Object.keys(sizes).length) return fail('bad_request', 400, 'sizes');
  if (!deps.secret) return fail('not_ready', 500);
  const base = baseOf(body.name, hash, type, deps.now);
  const out = [];
  for (const key of Object.keys(sizes)) {
    const raw = sizes[key];
    const bytes = Number(raw && typeof raw === 'object' ? raw.bytes : raw);
    const type = raw && typeof raw === 'object' && raw.type ? String(raw.type) : body.type;
    if (!EXT[type]) return fail('bad_request', 400, 'sizes');
    const size = key === 'full' ? M.FULL : Number(key);
    if (size !== M.FULL && !M.SIZES.includes(size)) return fail('bad_request', 400, 'sizes');
    if (!Number.isFinite(bytes) || bytes <= 0 || bytes > M.MAX_BYTES) return fail('bad_request', 400, 'sizes');
    const path = pathFor(base, size, type);
    const until = Number(deps.now) + M.TTL;
    out.push({ size, path, bytes, type, until, sign: await M.signOf(deps.secret, { path, size: bytes, type, until }) });
  }
  return { status: 200, body: { ok: true, picture: { base, type, sizes: out } } };
}
