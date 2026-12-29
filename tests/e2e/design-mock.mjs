// «اعمل تصميمك» for the team (0344–0348) emulated for supabase-mock.mjs — not a test file itself. The rows are the shape of
// design_review_list(); the moves follow design_review_act / design_approve and the «design» function's team_* actions. With no
// designs seeded the page is there and empty. mock.design.calls keeps every call, mock.design.uploads the print files' bytes.
import { setupRoute } from './design-setup-mock.mjs';
export const DEF = { late_h: 24, edits: 'both', agree: true, link_days: 7, after: 'deposit', chan: { wa: true, mail: true } };
const REVIEW = ['cs', 'ops', 'designer', 'vendors_followup'];
// supabase-js sends a Blob as a form: the file is the part that says its type
const fileOf = (b) => { const line = b.subarray(0, b.indexOf('\r\n')); if (!line.toString().startsWith('--')) return b; const at = /\r\nContent-Type: (?:application|image|font)[^\r]*\r\n\r\n/i.exec(b.toString('latin1')); return b.subarray(at ? at.index + at[0].length : 0, b.lastIndexOf(Buffer.concat([Buffer.from('\r\n'), line]))); };
export const designState = () => ({ cfg: { ...DEF }, rows: [], docs: {}, products: [], areas: [], templates: [], fonts: [], photos: {}, events: {}, calls: [], uploads: {}, mail: true, reach: null });
export const mayReview = (u, isAdmin) => !!u && u.status === 'active' && (isAdmin(u) || (REVIEW.includes(u.role_id) && ['manager', 'employee'].includes(u.level || 'employee')) || (u.extra_roles || []).some((r) => REVIEW.includes(r)));

export function designRoute({ method, path, url, hd, body, u, isAdmin, json, mock, route, req, png, cors }) {
  const S = mock.design; if (!S) return null;
  const signed = /^\/storage\/v1\/object\/sign\/(designs|design-print)\/(.+)$/.exec(path);
  if (signed && method === 'GET') { const name = new URL(route.request().url()).searchParams.get('download'); return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'image/png', ...(name ? { 'content-disposition': 'attachment; filename="' + name + '"' } : {}) }, body: S.pics && S.pics[decodeURIComponent(signed[2])] || png }); }
  const open = /^\/storage\/v1\/object\/public\/design-lib\/(.+)$/.exec(path);
  if (open) { const f = (S.lib || {})[decodeURIComponent(open[1])]; return route.fulfill({ status: f ? 200 : 404, headers: { ...cors, 'content-type': /\.webp$/.test(open[1]) ? 'image/webp' : 'application/octet-stream' }, body: f || '' }); }
  if (!u) return null;
  const may = mayReview(u, isAdmin), row = (id) => S.rows.find((r) => r.id === id), now = () => new Date().toISOString();
  const move = (r, status, wait) => { if (r.status !== status) r.status_at = now(); r.status = status; r.wait = wait || null; }, log = (r, what) => (S.events[r.id] = S.events[r.id] || []).push({ at: now(), what });
  const rpc = /^\/rest\/v1\/rpc\/(design_\w+)$/.exec(path);
  if (rpc) {
    const b = body() || {}, fn = rpc[1]; S.calls.push({ fn, ...b });
    const can = (k) => (S.all ? isAdmin(u) || !!S.all.can?.[k]?.[u.role_id]?.includes(u.level || 'employee') : isAdmin(u));
    if (fn === 'design_settings') return json(200, may || can('products') || can('library') ? { ...S.cfg, may: { review: may, products: can('products'), library: can('library') } } : null);
    const set = setupRoute({ fn, b, u, isAdmin, json, mock }); if (set) return set;
    if (!may) return fn === 'design_review_list' ? json(200, null) : json(403, { code: '42501', message: 'design review needed', details: null, hint: null });
    if (fn === 'design_review_list') return json(200, S.rows.filter((r) => (b.p_order != null ? r.order_id === b.p_order : !(r.status === 'printed' && r.state === 'مكتمل'))).sort((x, y) => (x.status_at < y.status_at ? -1 : 1)));
    if (fn === 'design_photos') return json(200, S.photos[b.p_id] || []);
    const r = row(b.p_id); if (!r) return json(200, { ok: false, reason: 'design' });
    const doc = S.docs[r.id];
    if (fn === 'design_approve') {
      if (!['pending_review', 'needs_changes'].includes(r.status)) return json(200, { ok: false, reason: 'status', status: r.status });
      if (b.p_version !== r.version) return json(200, { ok: false, reason: 'version', version: r.version });
      for (const f of b.p_files) { if (!S.uploads[f.path] || !f.path.startsWith(r.id + '/')) return json(200, { ok: false, reason: 'file' }); const a = S.areas.find((x) => x.id === f.area), p = S.products.find((x) => x.id === r.product); if (f.kind !== 'spec' && (f.w !== Math.round(a.w_mm / 25.4 * p.dpi) || f.h !== Math.round(a.h_mm / 25.4 * p.dpi))) return json(200, { ok: false, reason: 'size' }); }
      r.files = b.p_files; if (b.p_agree) move(r, 'needs_changes', 'agree'); else { move(r, 'approved'); r.approved_at = now(); r.approved_by = u.name; log(r, 'approved'); }
      return json(200, { ok: true, status: r.status });
    }
    if (fn === 'design_review_act') {
      const a = b.p_act;
      if (a === 'ask') { if (!b.p_note) return json(200, { ok: false, reason: 'note' }); move(r, 'needs_changes', 'edit'); r.asked = b.p_note; r.sent = []; r.opened_at = null; doc.prev_doc = doc.doc; r.was = true; log(r, 'asked'); }
      else if (a === 'team') { if (r.wait !== 'team') doc.prev_doc = doc.doc; r.was = true; move(r, 'needs_changes', 'team'); r.sent = []; }
      else if (a === 'team_off' || a === 'as_is') { if (r.wait !== 'agree' && doc.prev_doc) doc.doc = doc.prev_doc; r.version += 1; doc.doc_version = r.version; move(r, 'pending_review'); if (a === 'as_is') log(r, 'as_is'); }
      else if (a === 'note') { if (r.wait !== 'team') return json(200, { ok: false, reason: 'note' }); r.asked = b.p_note; log(r, 'team_edit'); }
      else if (a === 'back') { if (r.status !== 'approved') return json(200, { ok: false, reason: 'status' }); move(r, 'pending_review'); r.files = []; r.approved_by = null; log(r, 'undo'); }
      return json(200, { ok: true, version: r.version });
    }
  }
  const table = /^\/rest\/v1\/(designs|design_products|design_areas|design_templates|design_fonts|design_events)$/.exec(path);
  if (table && method === 'GET') {
    const q = (k) => { const v = url.searchParams.get(k); const m = /^(eq|in)\.(.*)$/.exec(v || ''); return !m ? null : m[1] === 'eq' ? [m[2]] : m[2].replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/"/g, '')); };
    const src = { designs: S.rows.map((r) => ({ id: r.id, no: r.no, lang: 'ar', notes: r.notes, ...S.docs[r.id] })), design_products: S.products, design_areas: S.areas, design_templates: S.setup ? S.setup.design_templates : S.templates, design_fonts: S.fonts, design_events: Object.entries(S.events).flatMap(([id, l]) => l.map((e) => ({ ...e, design_id: id }))) }[table[1]];
    const list = may ? src.filter((x) => ['id', 'design_product_id', 'design_id'].every((k) => { const w = q(k); return !w || w.includes(String(x[k])); })) : [];
    return json(200, /pgrst\.object/.test(hd.accept || '') ? list[0] || null : list);
  }
  if (method === 'POST' && /^\/storage\/v1\/object\/sign\/(designs|design-print)/.test(path)) {
    const bucket = path.split('/')[5], one = path.split('/').slice(6).join('/'), b = body() || {}, link = (p) => '/object/sign/' + bucket + '/' + p + '?token=t';
    return json(200, one ? { signedURL: link(one) } : (b.paths || []).map((p) => ({ path: p, signedURL: link(p), error: null })));
  }
  const lib = /^\/storage\/v1\/object\/design-lib\/(.+)$/.exec(path);
  if (lib && method === 'POST') { S.lib = S.lib || {}; S.lib[decodeURIComponent(lib[1])] = fileOf(req.postDataBuffer()); return json(200, { Key: 'design-lib/' + lib[1] }); }
  const up = /^\/storage\/v1\/object\/design-print\/(.+)$/.exec(path);
  if (up && method === 'POST') { const p = decodeURIComponent(up[1]); if (S.uploads[p]) return json(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }); S.uploads[p] = fileOf(req.postDataBuffer()); return json(200, { Key: 'design-print/' + p }); }
  if (method === 'POST' && path === '/functions/v1/design') {
    const b = body() || {}; S.calls.push({ fn: b.action, ...b }); if (b.action === 'font_google') { S.lib = S.lib || {}; S.lib['fonts/g.woff2'] = S.font || Buffer.from(''); return json(200, { path: 'design-lib/fonts/g.woff2', family: b.family, weight: 700 }); } const r = row(b.id); if (!may) return json(403, { error: 'forbidden' }); if (!r) return json(404, { error: 'design' });
    if (b.action === 'team_ways') return json(200, { mail: S.mail });
    if (b.action === 'team_open') return r.wait === 'team' ? json(200, { url: 'https://design.ibtekr.club/?edit=x&team=1' }) : json(409, { error: 'status' });
    if (b.action === 'team_send') { const went = S.reach || b.via, sent = Object.fromEntries(b.via.map((k) => [k, went.includes(k) ? (k === 'wa' ? 'queued' : 'sent') : 'failed'])); r.sent = b.via.filter((k) => went.includes(k)); r.sent_at = now(); r.till = new Date(Date.now() + 7 * 864e5).toISOString(); return json(200, { ok: r.sent.length > 0, sent, days: 7 }); }
  }
  return null;
}
