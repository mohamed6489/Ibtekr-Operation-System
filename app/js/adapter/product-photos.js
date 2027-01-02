// The site's product photos as prints (0290 — docs/superpowers/plans/2026-12-23-product-photo-search.md; Safwat 22 Dec: «لما ارفع لمساعد
// خدمة العملاء اي صورة لمنتج عندنا في الموقع يلاقيها»). The reads and the writes only; what is read in a photo is js/pages/photo-search.js.
// The photo a member searches with never passes here — nothing sends it anywhere.
//   state()             → { ok, total, ready, bad, unread, writer } the photos known, the ones prepared, the ones the site did not give after
//                         three tries, the products whose photos were not read from the site yet, and whether this member's prints are taken
//   next(limit, before, again, model) → { ok, rows: [{ id, url, product }], had } the photos still to prepare, the newest first; again = the
//                         left-out ones too; model = without the ones this device has read for itself (had = how many those are)
//   readSite()          → { ok, read, down } the photos' addresses of 300 more products into the mirror (woo-sync — the admin or products.edit)
//   bytes(urls)         → { ok, images: [{ type, data } | null] } the photos themselves (≤ 24), small, through woo-sync: the site lets no
//                         page read its pictures
//   put(model, rows, bad) → { ok, n } rows = [{ id, print }]; bad = the ids the site did not give. The team's own prints: a member who may
//                         edit the products (state().writer) — the database takes nobody else's
//   own(model, rows, bad) → the same for who may only see them, rows with their product: kept on this device alone, beside the team's
//   settle(model)       → the team's has them all now: what this device had read for itself goes
//   prints(model)       → { ok, ids, prints: Int8Array, at } every print of this model, the team's then this device's own. Kept in the browser
//                         (IndexedDB) and topped up with what was prepared since; the whole of the team's is read again once a week, so what
//                         left the shop leaves the device too
// A refusal is { ok: false, reason }: 'forbidden' · 'not_ready' (0290 is not on the database yet) · 'model' (the page and the database are
// of two versions: reload) · 'woo_down' · 'network'. Nothing here throws, and none of it shows the «بنحمّل…» pill: the caller says what it does.
(function () {
  'use strict';
  const PAGE = 3000; const FRESH_MS = 60 * 1000; const WEEK_MS = 7 * 24 * 3600 * 1000; const OVERLAP_MS = 2 * 60 * 1000; const LETTERS = 344; const DIMS = 256;
  const DB = 'ib-product-photos'; const STORE = 'kv';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const quietly = (p) => { const B = window.IBBusy; return B && typeof B.hush === 'function' ? B.hush(p) : p; };
  const whyOf = (e) => { const k = String((e && e.code) || ''); return k === '42501' ? 'forbidden' : /^(PGRST202|PGRST205|42883|42P01)$/.test(k) ? 'not_ready' : /invalid: model/.test(String((e && e.message) || '')) ? 'model' : 'network'; };
  async function rpc(name, args) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try { const { data, error } = await quietly(Promise.resolve(cl.rpc(name, args || {}))); return error ? { ok: false, reason: whyOf(error) } : { ok: true, data }; } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function site(body) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      if (window.IBSettings && window.IBSettings.ensure) { try { await window.IBSettings.ensure(); } catch (e) { /* the read failed: the default stands */ } }
      const fn = window.IBSettings && window.IBSettings.store().platform === 'system' ? 'store-catalog' : 'woo-sync';
      const { data, error } = await quietly(cl.functions.invoke(fn, { body })); if (!error && data) return { ok: true, data };
      const s = error && error.context && error.context.status; return { ok: false, reason: s === 401 || s === 403 ? 'forbidden' : s === 502 ? 'woo_down' : 'network' };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  let mem = null; let asked = 0; let going = null; // the team's prints in hand, when they were last topped up, and the read on its way (one at a time)
  let mine = null; let both = null; // this device's own { model, photos, ids, prints, miss }, and the two side by side while they are the same ones
  const int = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  async function state() {
    const r = await rpc('product_photos_state'); if (!r.ok) return r;
    const x = Array.isArray(r.data) ? r.data[0] : r.data; if (!x) return { ok: false, reason: 'network' };
    return { ok: true, total: int(x.total), ready: int(x.ready), bad: int(x.bad), unread: int(x.unread), writer: x.writer === true };
  }
  async function next(limit, before, again, model) {
    const want = limit || 48; const M = model ? await lone(model) : null; const had = M ? new Set(M.photos) : null; const page = M ? 200 : want; const rows = []; let at = before == null ? null : before;
    for (;;) {
      const r = await rpc('product_photos_next', { p_limit: page, p_before: at, p_again: !!again }); if (!r.ok) return r;
      const all = (Array.isArray(r.data) ? r.data : []).map((x) => ({ id: Number(x.id), url: String(x.url || ''), product: Number(x.product_id) }));
      all.forEach((x) => { if (rows.length < want && !(M && (had.has(x.id) || M.miss[x.id] >= 3))) rows.push(x); });
      if (rows.length >= want || all.length < page) return { ok: true, rows, had: had ? had.size : 0 };
      at = all[all.length - 1].id;
    }
  }
  async function readSite() { const r = await site({ action: 'product_photos' }); return r.ok ? { ok: true, read: int(r.data.read), down: r.data.down === true } : r; }
  async function bytes(urls) {
    const r = await site({ action: 'thumbs', urls, whole: true }); if (!r.ok) return r;
    const by = new Map((Array.isArray(r.data.images) ? r.data.images : []).map((x) => [x && x.url, x]));
    return { ok: true, images: urls.map((u) => { const x = by.get(u); return x && x.data && x.type ? { type: String(x.type), data: String(x.data) } : null; }) };
  }
  async function put(model, rows, bad) {
    const r = await rpc('product_prints_put', { p_model: model, p_rows: rows || [], p_bad: bad && bad.length ? bad : null }); if (!r.ok) return r;
    const n = int(r.data); if (n) asked = 0; // the prints in hand are a batch behind: the next search tops them up
    return { ok: true, n };
  }

  // ---- what this browser keeps (nothing of it is private: numbers read in the shop's own photos and the products' ids). No storage
  // (a private window, a full disk) = kept for this visit alone
  const shelf = () => new Promise((res) => { try { const q = window.indexedDB.open(DB, 1); q.onupgradeneeded = () => { q.result.createObjectStore(STORE); }; q.onsuccess = () => res(q.result); q.onerror = () => res(null); q.onblocked = () => res(null); } catch (e) { res(null); } });
  async function kept(key) {
    const d = await shelf(); if (!d) return null;
    return new Promise((res) => { try { const q = d.transaction(STORE, 'readonly').objectStore(STORE).get(key); q.onsuccess = () => { d.close(); res(q.result || null); }; q.onerror = () => { d.close(); res(null); }; } catch (e) { res(null); } });
  }
  async function keep(key, x) {
    const d = await shelf(); if (!d) return;
    await new Promise((res) => { try { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(x, key); t.oncomplete = () => { d.close(); res(); }; t.onerror = t.onabort = () => { d.close(); res(); }; } catch (e) { res(); } });
  }
  const whole = (x, model) => !!x && x.model === model && Array.isArray(x.ids) && x.prints instanceof Int8Array && x.prints.length === x.ids.length * DIMS && Date.now() - Number(x.since) < WEEK_MS;

  // ---- this device's own: a member who may only see the products finds a new one too, before anyone who may edit them has searched
  const blank = (model) => ({ model, photos: [], ids: [], prints: new Int8Array(0), miss: {} });
  const sound = (x, model) => !!x && x.model === model && Array.isArray(x.photos) && Array.isArray(x.ids) && x.photos.length === x.ids.length && x.prints instanceof Int8Array && x.prints.length === x.ids.length * DIMS && !!x.miss;
  async function lone(model) { if (!mine || mine.model !== model) { const k = await kept('own'); if (!mine || mine.model !== model) mine = sound(k, model) ? k : blank(model); } return mine; }
  const join = (a, b) => { const all = new Int8Array(a.length + b.length); all.set(a); all.set(b, a.length); return all; };
  async function own(model, rows, bad) {
    const m = await lone(model); const L = rows || []; const p = window.IBPhotoMatch.unpack(L.map((x) => x.print).join('')); if (!p || p.length !== L.length * DIMS) return { ok: false, reason: 'model' };
    const miss = Object.assign({}, m.miss); (bad || []).forEach((id) => { miss[id] = (miss[id] || 0) + 1; });
    mine = { model, photos: m.photos.concat(L.map((x) => x.id)), ids: m.ids.concat(L.map((x) => x.product)), prints: join(m.prints, p), miss }; keep('own', mine); // not waited for
    return { ok: true, n: L.length };
  }
  async function settle(model) { const m = await lone(model); if (!m.photos.length && !Object.keys(m.miss).length) return; mine = blank(model); asked = 0; keep('own', mine); }
  // the team's prints and this device's own, as one
  async function together(model) {
    const m = await lone(model); if (!both || both.a !== mem || both.b !== m) both = { a: mem, b: m, ids: m.ids.length ? mem.ids.concat(m.ids) : mem.ids, prints: m.ids.length ? join(mem.prints, m.prints) : mem.prints };
    return { ok: true, ids: both.ids, prints: both.prints, at: mem.at };
  }
  // every page of the prints made after `since` (null = all of them) → { ok, ids, prints, at }
  async function read(model, since) {
    const M = window.IBPhotoMatch; const ids = []; const parts = []; let after = 0; let at = null;
    for (;;) {
      const r = await rpc('product_prints_pack', { p_since: since, p_after: after, p_limit: PAGE }); if (!r.ok) return r;
      const x = r.data || {}; if (x.model !== model) return { ok: false, reason: 'model' };
      if (!at) at = x.at || null;
      const n = int(x.n); if (!n) break;
      const p = M.unpack(x.prints); if (!p || p.length !== n * DIMS || !Array.isArray(x.ids) || x.ids.length !== n || String(x.prints).length !== n * LETTERS) return { ok: false, reason: 'network' };
      for (let i = 0; i < n; i += 1) ids.push(Number(x.ids[i])); parts.push(p); after = x.after;
      if (n < PAGE) break;
    }
    const prints = new Int8Array(ids.length * DIMS); let to = 0; parts.forEach((p) => { prints.set(p, to); to += p.length; });
    return { ok: true, ids, prints, at };
  }
  async function load(model) {
    if (!mem || !whole(mem, model)) { const k = await kept('prints'); mem = whole(k, model) ? k : null; }
    // what was prepared since the last read — asked from a little earlier: a print of a slower request may be stamped just before it
    const from = mem && mem.at ? new Date(Date.parse(mem.at) - OVERLAP_MS).toISOString() : null;
    const r = await read(model, from);
    if (!r.ok) return mem && r.reason === 'network' ? together(model) : r; // the ones in hand serve while the line is down
    if (!mem) mem = { model, since: Date.now(), at: r.at, ids: r.ids, prints: r.prints };
    else if (r.ids.length) mem = { model, since: mem.since, at: r.at || mem.at, ids: mem.ids.concat(r.ids), prints: join(mem.prints, r.prints) };
    else mem.at = r.at || mem.at;
    asked = Date.now(); if (r.ids.length) keep('prints', mem); // not waited for
    return together(model);
  }
  function prints(model, fresh) {
    if (!fresh && mem && mem.model === model && Date.now() - asked < FRESH_MS) return together(model);
    if (!going) going = load(model).finally(() => { going = null; });
    return going;
  }
  function clear() { mem = null; mine = null; both = null; asked = 0; }

  window.IBProductPhotos = { state, next, readSite, bytes, put, own, settle, prints, clear };
})();
