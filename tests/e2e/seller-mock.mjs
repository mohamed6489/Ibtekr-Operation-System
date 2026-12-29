import { imagineCanEdit } from './imagine-mock.mjs';
// The e2e mock for «البائع الذكي» (0310 — docs/superpowers/plans/2026-12-26-smart-seller.md task 1): product_seller_lines read by an editor of
// «تخيّل» or a member who sees the products, written through seller_lines_put / seller_line_delete with the migration's rules (a manual line
// kept from an instinct / auto one unless p_over, a product not in the mirror named back, a bad row refuses the call).
// mock.seller: { rows: Map id → row, off (as before 0310: no such table / function), calls }.
// 0311 (task 3): the row «seller» read with seller_settings and written whole with seller_settings_set — mock.seller.cfg (the saved row).
// 0316: the function seller-voice (sellerVoice below) — mock.seller.voice: { calls, files (Map 'id:lang' → the words and the voice it was
// made of), used, cap, stop }. `stop` = { after, error, code? }: that many files are made, then the run stops with the server's own reason.
export function sellerState(opts = {}) { return { rows: new Map((opts.sellerLines || []).map((r) => [Number(r.product_id), r])), off: opts.sellerOff === true, calls: [], cfg: opts.sellerCfg || null, voice: { calls: [], files: new Map(), used: 0, cap: 200000, stop: null } }; }
// 0326 (S1-v2): the row holds the words as lists — greetings and offers, each with its own days — and `sections` says which tab a save
// wrote; `welcome` / `offer` are the older shape and stay readable, so a spec may seed either
const KEYS = ['on', 'greetings', 'offers', 'states', 'occasions', 'sections', 'welcome', 'offer', 'freeShip', 'imagine', 'voice', 'rate', 'pitch', 'azure', 'azureVoice'];
const BAD = (s) => typeof s !== 'string' || !s.trim() || s.trim().length > 600 || /[<>]/.test(s);
// the function's own checks (0326 seller_settings_set), as the server answers them — a row it would refuse is refused here too (review 29 Dec:
// the mock took an offer with no dates while the function refused it, so no spec could see it). Kept beside the SQL: the two change together
const typ = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const DAY = /^((\d{4}-)?\d{2}-\d{2})?$/;
function settingsBad(p) {
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k); const is = (k, t) => !has(p, k) || typ(p[k]) === t;
  if (!['on', 'voice', 'azure'].every((k) => is(k, 'boolean')) || !['welcome', 'offer', 'states', 'sections'].every((k) => is(k, 'object'))
    || !['greetings', 'offers', 'occasions'].every((k) => is(k, 'array')) || !['freeShip', 'rate', 'pitch'].every((k) => is(k, 'number'))
    || (p.greetings || []).length > 6 || (p.offers || []).length > 12 || (p.occasions || []).length > 20
    || (has(p, 'azureVoice') && !(typeof p.azureVoice === 'string' && /^ar-[A-Z]{2}-[A-Za-z]{2,20}Neural$/.test(p.azureVoice)))
    || (has(p, 'imagine') && !(typeof p.imagine === 'string' && (p.imagine === '' || /^https:\/\/[^\s"]+$/.test(p.imagine))))) return 'shape';
  for (const k of Object.keys(p.sections || {})) if (!['greetings', 'offers', 'occasions', 'states'].includes(k) || typ(p.sections[k]) !== 'object' || typeof p.sections[k].on !== 'boolean') return 'sections.' + k;
  for (const [i, g] of (p.greetings || []).entries()) if (typ(g) !== 'object' || typeof g.ar !== 'string' || (g.on !== undefined && typeof g.on !== 'boolean')) return 'greetings[' + i + ']';
  for (const [i, o] of (p.offers || []).entries()) if (typ(o) !== 'object' || typeof o.ar !== 'string' || !DAY.test(String(o.from ?? '')) || !DAY.test(String(o.to ?? ''))) return 'offers[' + i + ']';
  for (const k of Object.keys(p.states || {})) { const s = p.states[k]; if (typ(s) !== 'object') return 'states.' + k;
    if (['gap', 'days', 'views'].some((f) => has(s, f) && !Number.isInteger(s[f]))) return 'states.' + k + '.number'; }
  return null;
}
// supabase/functions/seller-voice as it answers the page (no Azure behind it): the same refusals in the same order — an editor only, the
// paid voice as it is SAVED (never the page's draft), the card's key, the month's characters — and a run that stops midway answers 409 with
// what it made before its reason. A file is its words + its voice: either one changed = «stale», made again
function sellerVoice(c) {
  const { u, hasPerm, isAdmin, json, mock } = c; const S = mock.seller, V = S.voice; const b = c.body() || {}; V.calls.push(b);
  if (!['stats', 'state', 'gen'].includes(b.action)) return json(400, { error: 'action' });
  const edits = !!u && imagineCanEdit(mock.imagine, u, isAdmin);
  if (b.action === 'gen' ? !edits : !(edits || (u && hasPerm(u, 'products.view') !== 'N'))) return json(403, { error: 'forbidden' });
  const cfg = S.cfg || {}; const on = cfg.azure === true; const voiceOf = (lang) => (lang === 'en' ? 'en-US-AriaNeural' : cfg.azureVoice || 'ar-EG-SalmaNeural');
  const stateOf = (id, lang, text) => { const had = V.files.get(id + ':' + lang); return !text || !had ? 'none' : had === voiceOf(lang) + '|' + text ? 'ok' : 'stale'; };
  if (b.action === 'stats') return json(200, { done: V.files.size, chars_used: V.used, cap: V.cap, last_at: null, voice: on });
  if (b.action === 'state') return json(200, { voice: on, rows: (b.rows || []).slice(0, 100).map((r) => { const state = on ? stateOf(r.id, r.lang, r.text) : 'off'; return { id: r.id, lang: r.lang, state, ...(state === 'ok' ? { url: 'https://voice.test/' + r.lang + '/' + r.id + '.mp3' } : {}) }; }) });
  const pausedTo = Date.parse((((mock.settings.find((x) => x.section === 'integrations') || {}).data || {}).paused || {}).azure || '');
  if (!on) return json(409, { error: 'voice_off' });
  if (!mock.st.vault.azure || pausedTo > Date.now()) return json(409, { error: 'not_linked' }); // a paused card's key is gone from the function's env
  if (V.cap === 0) return json(409, { error: 'cap', used: 0, cap: 0 });
  const limit = Math.min(20, Math.max(1, Number(b.limit) || 20)); let after = Number(b.after) || 0; let more = false; const tasks = []; const only = Array.isArray(b.only) && b.only.length > 0;
  if (only) b.only.forEach((o) => { const r = S.rows.get(Number(o.id)); tasks.push([Number(o.id), o.lang, (r && r[o.lang]) || '']); });
  else {
    const list = [...S.rows.values()].filter((r) => Number(r.product_id) > after).sort((x, y) => Number(x.product_id) - Number(y.product_id)).slice(0, 200);
    if (list.length) after = Number(list[list.length - 1].product_id); more = list.length === 200;
    list.forEach((r) => ['ar', 'en'].forEach((lang) => tasks.push([Number(r.product_id), lang, r[lang] || ''])));
  }
  const n = { generated: 0, skipped: 0, failed: 0, chars: 0 }; let stop = null;
  for (const [id, lang, text] of tasks) {
    if (!text || stateOf(id, lang, text) === 'ok') { n.skipped += 1; continue; }
    if (n.generated >= limit) { more = true; if (!only) after = id - 1; break; }
    if (V.stop && V.stop.after <= 0) { const { after: _a, ...why } = V.stop; stop = why; if (!['busy', 'cap'].includes(why.error)) n.failed += 1; break; }
    if (V.used + text.length > V.cap) { stop = { error: 'cap', used: V.used, cap: V.cap }; break; }
    V.files.set(id + ':' + lang, voiceOf(lang) + '|' + text); V.used += text.length; n.generated += 1; n.chars += text.length; if (V.stop) V.stop.after -= 1;
  }
  return json(stop ? 409 : 200, { ...n, used: V.used, cap: V.cap, after, more: more && !stop, ...(stop || {}) });
}
export function sellerRoute(c) {
  const { method, path, url, u, hasPerm, isAdmin, json, mock } = c; const S = mock.seller; if (!S) return null;
  if (method === 'POST' && path === '/functions/v1/seller-voice') return sellerVoice(c);
  if (method === 'GET' && path === '/rest/v1/product_seller_lines') {
    if (S.off) return json(404, { code: 'PGRST205', message: 'Could not find the table public.product_seller_lines in the schema cache' });
    if (!u || !(imagineCanEdit(mock.imagine, u, isAdmin) || hasPerm(u, 'products.view') !== 'N')) return json(200, []);
    const f = url.searchParams.get('product_id') || ''; let ids = null;
    if (f.startsWith('eq.')) ids = [Number(f.slice(3))]; else if (f.startsWith('in.(')) ids = f.slice(4, -1).split(',').map(Number);
    let rows = [...S.rows.values()].filter((r) => !ids || ids.includes(Number(r.product_id))).sort((a, b) => Number(a.product_id) - Number(b.product_id));
    const off = Number(url.searchParams.get('offset') || 0), lim = url.searchParams.get('limit'); if (off || lim) rows = rows.slice(off, lim ? off + Number(lim) : undefined);
    const one = /vnd\.pgrst\.object/.test((c.hd && c.hd.accept) || '');
    return one ? (rows[0] ? json(200, rows[0]) : json(406, { code: 'PGRST116', message: 'no rows' })) : json(200, rows);
  }
  const m = method === 'POST' && /^\/rest\/v1\/rpc\/(seller_lines_put|seller_line_delete|seller_settings|seller_settings_set)$/.exec(path); if (!m) return null;
  if (S.off) return json(404, { code: 'PGRST202', message: 'Could not find the function public.' + m[1] });
  const b = c.body() || {}; S.calls.push({ fn: m[1], ...b });
  const edits = imagineCanEdit(mock.imagine, u, isAdmin);
  const answer = () => ({ data: S.cfg || {}, updated_at: S.cfgAt || null, can_edit: edits });
  if (m[1] === 'seller_settings') return json(200, edits || (u && hasPerm(u, 'products.view') !== 'N') ? answer() : null);
  if (m[1] === 'seller_settings_set') {
    if (!edits) return json(403, { code: '42501', message: 'forbidden' });
    const p = b.p; const t = JSON.stringify(p || null);
    if (!p || typeof p !== 'object' || Array.isArray(p) || t.length > 30000 || /[<>]/.test(t) || Object.keys(p).some((k) => !KEYS.includes(k))
      ) return json(400, { code: '22023', message: 'invalid: input' });
    const bad = settingsBad(p); if (bad) return json(400, { code: '22023', message: 'invalid: ' + bad });
    // a stale save: the page read an older row — someone else saved first, and nothing is written (40001 IBSTL, as 0326 raises it)
    if (b.p_at != null && S.cfgAt != null && String(b.p_at) !== String(S.cfgAt)) return json(400, { code: '40001', message: 'IBSTL' });
    S.cfg = p; S.cfgAt = new Date().toISOString(); mock.imagine.seller = Object.assign({}, mock.imagine.seller || {}, { on: p.on === true, cfg: p });
    return json(200, answer());
  }
  if (!edits) return json(403, { code: '42501', message: 'forbidden' });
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
