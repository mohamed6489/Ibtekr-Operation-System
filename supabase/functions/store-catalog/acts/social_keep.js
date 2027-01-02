// social_keep — the last eight Instagram pictures are copied from the marketing bucket into ours, once each (SF-026 §3).
// Called by the member, and by `mkt-publish` with the sync secret when a new post arrives — no member there. The address
// is the post's own: a UUID made from the post's id, so the same post is the same picture and a second run writes nothing.
import '../../_shared/media-path.js';

/** A UUID from a text: SHA-256 of the post's id, the first 32 hex, put in the 8-4-4-4-12 shape. */
export async function uuidFrom(postId) {
  const raw = new TextEncoder().encode('ibtekr-social.v1\n' + String(postId));
  const sum = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', raw));
  const hex = Array.from(sum.slice(0, 16)).map((x) => x.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' +
    hex.slice(20, 32);
}

/** One `social_keep`: `{ ok, kept: [path], skipped: n }`. */
export async function socialKeepAct(request, deps) {
  const M = globalThis.IBMediaPath;
  const rows = await deps.db.rpc('shop_media_social_src', { p_most: 8 });
  const site = String(deps.site || '').replace(/\/+$/, '');
  const kept = [];
  let skipped = 0;
  for (const one of Array.isArray(rows) ? rows : []) {
    const bytes = await deps.readThumb(String(one.thumb_path || ''));
    const type = bytes ? M.mimeOf(bytes) : null;
    if (!type || !/^image\/(webp|jpeg|png)$/.test(type)) {
      skipped += 1;
      continue;
    }
    const ext = type === 'image/webp' ? 'webp' : type === 'image/jpeg' ? 'jpg' : 'png';
    const path = '/media/social/' + (await uuidFrom(one.post_id)) + '.' + ext;
    const put = await deps.upload(path, bytes, type);
    if (!put) {
      skipped += 1;
      continue;
    }
    await deps.db.rpc('shop_media_taken', {
      p: { path, url: site + path, kind: 'social', post_id: String(one.post_id), bytes: bytes.length },
    });
    kept.push(path);
  }
  return { status: 200, body: { ok: true, kept, skipped } };
}
