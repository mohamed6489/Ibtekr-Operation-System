import { imagineCanEdit } from './imagine-mock.mjs';
// The e2e mock for «البائع الذكي» (0307 — docs/superpowers/plans/2026-12-26-smart-seller.md task 1): product_seller_lines read by an editor of
// «تخيّل» or a member who sees the products, written through seller_lines_put / seller_line_delete with the migration's rules (a manual line
// kept from an instinct / auto one unless p_over, a product not in the mirror named back, a bad row refuses the call).
// mock.seller: { rows: Map id → row, off (as before 0307: no such table / function), calls }.
export function sellerState(opts = {}) { return { rows: new Map((opts.sellerLines || []).map((r) => [Number(r.product_id), r])), off: opts.sellerOff === true, calls: [] }; }
const BAD = (s) => typeof s !== 'string' || !s.trim() || s.trim().length > 600 || /[<>]/.test(s);
export function sellerRoute(c) {
  const { method, path, url, u, hasPerm, isAdmin, json, mock } = c; const S = mock.seller; if (!S) return null;
  if (method === 'GET' && path === '/rest/v1/product_seller_lines') {
    if (S.off) return json(404, { code: 'PGRST205', message: 'Could not find the table public.product_seller_lines in the schema cache' });
    if (!u || !(imagineCanEdit(mock.imagine, u, isAdmin) || hasPerm(u, 'products.view') !== 'N')) return json(200, []);
    const f = url.searchParams.get('product_id') || ''; let ids = null;
    if (f.startsWith('eq.')) ids = [Number(f.slice(3))]; else if (f.startsWith('in.(')) ids = f.slice(4, -1).split(',').map(Number);
    const rows = [...S.rows.values()].filter((r) => !ids || ids.includes(Number(r.product_id)));
    const one = /vnd\.pgrst\.object/.test((c.hd && c.hd.accept) || '');
    return one ? (rows[0] ? json(200, rows[0]) : json(406, { code: 'PGRST116', message: 'no rows' })) : json(200, rows);
  }
  const m = method === 'POST' && /^\/rest\/v1\/rpc\/(seller_lines_put|seller_line_delete)$/.exec(path); if (!m) return null;
  if (S.off) return json(404, { code: 'PGRST202', message: 'Could not find the function public.' + m[1] });
  const b = c.body() || {}; S.calls.push({ fn: m[1], ...b });
  if (!imagineCanEdit(mock.imagine, u, isAdmin)) return json(403, { code: '42501', message: 'forbidden' });
  if (m[1] === 'seller_line_delete') { const had = S.rows.delete(Number(b.p_id)); return json(200, had); }
  const rows = b.p_rows;
  if (!Array.isArray(rows) || !rows.length || rows.length > 500 || rows.some((r) => !r || !Number.isInteger(r.id) || BAD(r.ar) || (r.en != null && BAD(r.en)) || !['instinct', 'manual', 'auto'].includes(r.source))) return json(400, { code: '22023', message: 'invalid: lines' });
  let saved = 0, kept = 0; const missing = [];
  for (const r of rows) {
    if (!mock.products.some((p) => Number(p.id) === r.id)) { missing.push(r.id); continue; }
    const had = S.rows.get(r.id); if (!b.p_over && r.source !== 'manual' && had && had.source === 'manual') { kept += 1; continue; }
    S.rows.set(r.id, { product_id: r.id, ar: r.ar.trim(), en: r.en ? r.en.trim() : null, source: r.source, basis: r.basis || null, updated_at: new Date().toISOString() }); saved += 1;
  }
  return json(200, { saved, kept, missing });
}
