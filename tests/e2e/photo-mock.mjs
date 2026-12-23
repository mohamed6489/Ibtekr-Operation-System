import { photoAt } from './pics.mjs';
// The e2e mock for the products' photos (0290 — 2026-12-23-product-photo-search.md): the four RPCs over product_photos with the migration's
// rules (products.view reads; products.edit = F writes a print — once —, a photo not given three times is left out), and woo-sync's
// product_photos / thumbs { whole }.
// Off unless a test asks for it (opts.photos): then the database answers as before 0290 — no such function — and a photo sent to an
// assistant goes on to its outside AI as it always did. mock.photos: rows [{ id, product_id, url, print, tries }], unread, gone (addresses
// the site does not give), down (the site does not answer), give (a photo's bytes by its address — photoAt), calls (every RPC / call), model,
// hold (n → a promise the site's n-th answer waits for, or nothing: a test that must act while the photos are still being read).
const MODEL = 'mnv3s-1'; const PRINT = /^[A-Za-z0-9+/]+={0,2}$/;
export function photoState(opts = {}) { return { on: opts.photos === true, rows: [], unread: 0, gone: new Set(), down: false, hold: null, calls: [], model: MODEL, seq: 0 }; }
/** the register's products get their photos: urlsOf(product) → its addresses ([] = none) */
export function photosFrom(mock, urlsOf) { mock.photos.rows = []; mock.products.forEach((p) => { (urlsOf(p) || []).forEach((url) => { mock.photos.seq += 1; mock.photos.rows.push({ id: mock.photos.seq, product_id: p.id, url, print: null, tries: 0, at: null }); }); }); return mock.photos.rows.length; }

export function photoRoute(c) {
  const { method, path, u, hasPerm, isAdmin, json, mock } = c; const P = mock.photos; if (!P || method !== 'POST') return null;
  const m = /^\/rest\/v1\/rpc\/(product_photos_state|product_photos_next|product_prints_pack|product_prints_put)$/.exec(path);
  if (m) {
    const b = c.body() || {}; if (!P.on) return json(404, { code: 'PGRST202', message: 'Could not find the function public.' + m[1] + ' in the schema cache' });
    P.calls.push({ fn: m[1], ...b, p_rows: undefined }); if (!u || hasPerm(u, 'products.view') === 'N') return json(403, { code: '42501', message: 'forbidden' });
    const todo = (r) => !r.print;
    if (m[1] === 'product_photos_state') return json(200, [{ total: P.rows.length, ready: P.rows.filter((r) => r.print).length, bad: P.rows.filter((r) => todo(r) && r.tries >= 3).length, unread: P.unread, writer: hasPerm(u, 'products.edit') === 'F' }]);
    if (m[1] === 'product_photos_next') return json(200, P.rows.filter((r) => todo(r) && (r.tries < 3 || b.p_again) && (b.p_before == null || r.id < b.p_before)).sort((x, y) => y.id - x.id).slice(0, Math.min(b.p_limit || 48, 200)).map((r) => ({ id: r.id, url: r.url, product_id: r.product_id })));
    if (m[1] === 'product_prints_pack') { const L = P.rows.filter((r) => r.print && r.id > (b.p_after || 0) && (b.p_since == null || r.at > Date.parse(b.p_since))).sort((x, y) => x.id - y.id).slice(0, Math.min(b.p_limit || 3000, 3000));
      return json(200, { model: P.model, n: L.length, after: L.length ? L[L.length - 1].id : null, at: new Date().toISOString(), ids: L.map((r) => r.product_id), prints: L.map((r) => r.print).join('') }); }
    if (hasPerm(u, 'products.edit') !== 'F') return json(403, { code: '42501', message: 'forbidden' });
    if (b.p_model !== P.model) return json(400, { code: '22023', message: 'invalid: model' });
    if (!Array.isArray(b.p_rows) || b.p_rows.length > 200 || b.p_rows.some((r) => !r || String(r.print || '').length !== 344 || !PRINT.test(r.print))) return json(400, { code: '22023', message: 'invalid: rows' });
    let n = 0; b.p_rows.forEach((x) => { const r = P.rows.find((y) => y.id === x.id); if (r && !r.print) { r.print = x.print; r.at = Date.now(); r.tries = 0; r.by = u.email; n += 1; } });
    (b.p_bad || []).forEach((id) => { const r = P.rows.find((y) => y.id === id); if (r && !r.print) r.tries = Math.min(9, r.tries + 1); }); return json(200, n);
  }
  if (path === '/functions/v1/woo-sync' && P.on) {
    const b = c.body() || {};
    if (b.action === 'product_photos') { P.calls.push({ fn: 'site' }); if (!u || !(isAdmin(u) || hasPerm(u, 'products.edit') === 'F')) return json(401, { error: 'unauthorized' }); if (P.down) return json(200, { action: b.action, result: 'ok', read: 0, down: true });
      const read = Math.min(300, P.unread); P.unread -= read; return json(200, { action: b.action, result: 'ok', read, down: false }); }
    if (b.action === 'thumbs' && b.whole === true) { P.calls.push({ fn: 'thumbs', urls: b.urls }); if (!u) return json(401, { error: 'unauthorized' }); if (!Array.isArray(b.urls) || !b.urls.length || b.urls.length > 24) return json(400, { error: 'bad_request', field: 'urls' });
      const answer = () => json(200, { action: b.action, result: 'ok', images: b.urls.map((url) => { const x = P.down || P.gone.has(url) ? null : (P.give || photoAt)(url); return x ? { url, type: x.type, data: x.data } : { url, type: null, data: null }; }) });
      const until = P.hold ? P.hold(P.calls.filter((k) => k.fn === 'thumbs').length) : null; return until ? until.then(answer) : answer(); }
  }
  return null;
}
