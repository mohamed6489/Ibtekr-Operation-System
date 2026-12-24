/* «تخيّل مع ابتكر» — the team's panel: the prototype's own admin (admin.js — decision 21 in docs/superpowers/plans/2026-12-23-imagine.md)
   on the system's session. The prototype kept its looks and settings in localStorage through persist(); here persist() diffs what the
   panel changed against what the server last said and writes only that — the looks through imagine_look_save / _delete, the settings
   through imagine_settings_set (IBImagineData — the RPCs of 0291 / 0294, guarded by imagine_can_edit). The room picture is made by the
   system's own AI tool (ai-images imagine_quote / imagine_room / imagine_fetch) with its price asked first. */
(function () {
  'use strict';
  const D = () => window.IBImagineData;
  const API = () => window.IBImagineAPI;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const WORD = {
    customer: 'صفحة العميل', kWa: 'طلبات واتساب', sample: 'أرقام آخر 30 يوم من صفحة العميل — من غير أي بيانات عن الشخص',
    saved: 'اتحفظ', failed: 'ماتحفظش', denied: 'صفحة «تخيّل» مش من صلاحياتك — الأدمن بيحدد مين يعدّلها.', signin: 'سجّل دخولك في السيستم الأول.',
    fashion: 'الفاشون لسه «قريبًا» — اللوكات بتاعته مابتتحفظش دلوقتي.',
  };
  let ctx = null; // { S, render, snap: { looks: Map, set: string } , stats: Map }

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const keyOf = (id) => String(id).replace(/-/g, '').slice(0, 32);

  // ---------------------------------------------------------------- the server's rows ↔ the prototype's looks
  function toLook(row, image, products, thumb) {
    const items = (Array.isArray(row.items) ? row.items : []).map((it) => ({ id: Number(it.id), qty: Math.min(9, Math.max(1, Number(it.qty) || 1)) }));
    const hotspots = {};
    for (const it of row.items || []) if (it && it.x !== null && it.x !== undefined && it.y !== null && it.y !== undefined) hotspots[Number(it.id)] = [Number(it.x), Number(it.y)];
    const oos = items.find((it) => products[it.id] && products[it.id].oos);
    return {
      id: row.id, kind: 'room', room: row.room || 'living', light: row.light || null, styles: row.styles || [], colors: row.colors || [],
      title: { ar: row.title || '', en: row.title_en || '' }, desc: { ar: row.descr || '', en: row.descr_en || '' },
      items, hero: Number(row.hero) || (items[0] && items[0].id) || null, status: row.status, image: image || null, thumb: thumb || image || null, imagePath: row.image_path || null,
      hotspots, oos: oos ? oos.id : null, updated_at: row.updated_at, created: String(row.created_at || '').slice(0, 10),
    };
  }
  function toRow(L) {
    const hot = L.hotspots || {};
    return {
      id: UUID.test(String(L.id)) ? L.id : null, title: (L.title && L.title.ar) || '', title_en: (L.title && L.title.en) || '',
      descr: (L.desc && L.desc.ar) || '', descr_en: (L.desc && L.desc.en) || '', room: L.room || null, light: L.light || null,
      styles: L.styles || [], colors: L.colors || [], image_path: L.image ? L.imagePath || null : null, hero: L.hero || null, status: L.status || 'draft',
      items: (L.items || []).map((it) => { const h = hot[it.id]; return { id: Number(it.id), qty: Number(it.qty) || 1, x: h ? Number(h[0]) : null, y: h ? Number(h[1]) : null }; }),
    };
  }
  // what the look writes (the parts the server stores) — the diff is on this
  const sig = (L) => JSON.stringify(Object.assign(toRow(L), { id: null, image: String(L.image || '').startsWith('data:') ? 'new' : L.image ? L.imagePath : null }));

  // ---------------------------------------------------------------- the settings the panel edits ↔ the server's keys
  function setPayload(S) {
    const q = (id) => (S.Q.room || []).find((x) => x.id === id);
    const lst = (id, map) => ((q(id) || {}).opts || []).map(map);
    const out = {
      sell: { discount: Number(S.settings.discount) || 0, ...(Array.isArray(S.settings.tiers) ? { tiers: S.settings.tiers } : {}), coupon: S.settings.coupon || null, whatsapp: String(S.settings.whatsapp || '').replace(/\D/g, ''), oos: S.settings.oos || 'alt',
        name: { ar: (S.settings.name && S.settings.name.ar) || 'تخيّل مع ابتكر', en: (S.settings.name && S.settings.name.en) || '' },
        disclaimer: { ar: (S.settings.disclaimer && S.settings.disclaimer.ar) || '-', en: (S.settings.disclaimer && S.settings.disclaimer.en) || '' } },
      fashion: S.settings.fashion === 'hidden' ? 'hidden' : 'soon',
      questions: (S.Q.room || []).map((x) => ({ id: x.id, on: x.on !== false, label: { ar: (x.label && x.label.ar) || '', en: (x.label && x.label.en) || '' } })),
      rooms: lst('room', (o) => ({ v: o.v, ar: o.ar, en: o.en || '', img: Number(o.img) > 0 ? Number(o.img) : null })),
      colors: lst('colors', (o) => ({ v: o.v, ar: o.ar, en: o.en || '', sw: o.sw })),
      styles: lst('styles', (o) => ({ v: o.v, ar: o.ar, en: o.en || '' })),
      lights: lst('light', (o) => ({ v: o.v, ar: o.ar, en: o.en || '' })),
    };
    if (S.rules) out.rules = S.rules;
    if (S.roles) out.roles = S.roles;
    if (S.pals) out.pals = S.pals;
    return out;
  }

  // ---------------------------------------------------------------- loading
  // a picture's two links (decision 24): the large one, and the small one of the lists (the same when it has no light copy)
  async function linksOf(paths) {
    const all = (paths || []).filter(Boolean); const small = (p) => (D().smallOf ? D().smallOf(p) : null);
    let u = {}; try { u = await D().signMany(all.flatMap((p) => [p, small(p)]).filter(Boolean)); } catch (e) { u = {}; }
    return (path) => { const image = (path && u[path]) || null; return { image, thumb: (path && u[small(path)]) || image }; };
  }
  async function dress(L) { const x = (await linksOf([L.imagePath]))(L.imagePath); if (x.image) { L.image = x.image; L.thumb = x.thumb; } return !!x.image; }
  function gate(app, text) { app.innerHTML = ''; const box = document.createElement('div'); box.className = 'wrap section'; const e = document.createElement('div'); e.className = 'empty box'; const b = document.createElement('b'); b.textContent = text; e.append(b); box.append(e); app.append(box); }

  async function start(S, o) {
    ctx = { S, render: o.render, app: o.app, paths: new Map(), snap: { looks: new Map(), set: {} }, stats: new Map(), cfg: null };
    const can = D() ? await D().access(true) : null;
    if (can !== true) return gate(o.app, can === null ? WORD.signin : WORD.denied);
    const [set, rows, shelf] = await Promise.all([D().settings(), D().looks(), API().shelf()]);
    if (!set.ok) return gate(o.app, set.message || WORD.failed);
    ctx.cfg = set.settings; admin = set.settings.is_admin === true;
    const products = (shelf.ok && shelf.products) || {};
    const want = new Set();
    for (const r of rows.rows || []) for (const it of r.items || []) if (!products[it.id]) want.add(Number(it.id));
    for (const r of set.settings.rooms || []) if (r.img && !products[r.img]) want.add(Number(r.img));
    if (want.size) { const x = await API().items([...want]); if (x.ok) Object.assign(products, x.products || {}); }
    // a piece the site no longer sells keeps its row (the editor shows it gone, the team swaps it)
    for (const id of want) if (!products[id]) products[id] = { id, ar: 'منتج مابقاش على الموقع', en: 'Product no longer on the site', price: 0, regular: 0, url: null, maker: '', cat: null, group: 'decor', styles: [], colors: [], img: '', oos: true };
    S.data = { products, looks: [], tree: (shelf.ok && shelf.tree) || {}, roots: (shelf.ok && shelf.roots) || [] };
    const links = await linksOf((rows.rows || []).map((r) => r.image_path));
    S.looks = (rows.rows || []).map((r) => { const x = links(r.image_path); return toLook(r, x.image, products, x.thumb); });
    applySettings(S, set.settings, o); o.byLang();
    snapshot();
    loadStats();
    if (!location.hash || location.hash === '#') history.replaceState(null, '', '#admin-overview');
    o.render();
  }
  function applySettings(S, cfg, o) {
    const sell = cfg.sell || {};
    S.settings = Object.assign(clone(o.DEF_SETTINGS), { discount: Number(sell.discount) || 0, tiers: Array.isArray(sell.tiers) ? sell.tiers : null, coupon: sell.coupon || null, whatsapp: String(sell.whatsapp || ''),
      oos: sell.oos || 'alt', name: sell.name || o.DEF_SETTINGS.name, disclaimer: sell.disclaimer || o.DEF_SETTINGS.disclaimer, fashion: cfg.fashion === 'hidden' ? 'hidden' : 'soon' });
    S.Q = window.IBImagineBoot.questions(cfg, o.Q0);
    S.rules = cfg.rules || null; S.roles = cfg.roles || null; S.pals = cfg.pals || null;
    if (!S.rules) delete S.rules; if (!S.roles) delete S.roles; if (!S.pals) delete S.pals;
    S.home = cfg.home || {}; S.site = cfg.site || { on: false }; S.pics = S.pics || {};
  }
  function snapshot() {
    const { S } = ctx;
    ctx.snap.looks = new Map(S.looks.map((L) => [String(L.id), sig(L)]));
    ctx.paths = new Map(S.looks.map((L) => [String(L.id), L.imagePath]));
    const p = setPayload(S); ctx.snap.set = {}; for (const k of Object.keys(p)) ctx.snap.set[k] = JSON.stringify(p[k]);
  }
  async function loadStats() {
    const from = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(Date.now() - 29 * 864e5));
    const x = await D().stats(from); if (!x.ok) return;
    const m = new Map();
    for (const r of x.rows) { if (!['look', 'cart', 'wa'].includes(r.kind) || !r.key) continue; const e = m.get(r.key) || { views: 0, atc: 0, wa: 0 }; e[r.kind === 'look' ? 'views' : r.kind === 'cart' ? 'atc' : 'wa'] += Number(r.n) || 0; m.set(r.key, e); }
    ctx.stats = m;
    if (String(location.hash).startsWith('#admin-overview')) redraw();
  }
  const statsOf = (L) => (ctx && ctx.stats.get(keyOf(L.id))) || { views: 0, atc: 0, wa: 0 };

  // the page drawn again under the member's hands (a picture that came, a save that ended): the field keeps its cursor, the page its place
  function redraw() {
    const a = document.activeElement; const id = a && a !== document.body ? a.id : ''; const y = window.scrollY; let sel = null;
    try { sel = id && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null; } catch (e) { sel = null; }
    ctx.render();
    const b = id ? document.getElementById(id) : null;
    if (b && b !== document.activeElement) { b.focus({ preventScroll: true }); if (sel) { try { b.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text field */ } } }
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
  }
  const lookOf = (id) => ctx.S.looks.find((L) => String(L.id) === String(id)) || null;
  // the editor's open copy of a design: it takes the picture that came meanwhile and the server's stamp — its words stay the member's
  const draftOf = (L) => { const d = ctx.S.draft; return d && d !== L && String(d.id) === String(L.id) ? d : null; };

  // ---------------------------------------------------------------- persist: write what changed (the prototype's persist() calls land here)
  let writing = Promise.resolve();
  function persist() { writing = writing.then(flush, flush); return writing; }
  async function flush() {
    if (!ctx) return;
    const { S } = ctx; const say = (m, ok) => { try { window.toast(m); } catch (e) { /* the page's toast */ } if (!ok) console.warn('imagine panel: ' + m); };
    let couponsDue = false; // decision 16: the selling settings (the discount's fixed values) changed = the site's coupons brought up to date
    // settings
    const p = setPayload(S); const changed = {};
    for (const k of Object.keys(p)) if (JSON.stringify(p[k]) !== ctx.snap.set[k]) changed[k] = p[k];
    if (Object.keys(changed).length) {
      const x = await D().settingsSet(changed);
      if (x.ok) { for (const k of Object.keys(changed)) ctx.snap.set[k] = JSON.stringify(changed[k]); if (changed.sell) couponsDue = true; } else say(x.message || WORD.failed, false);
    }
    // looks: new / changed, then removed
    const seen = new Set();
    for (const L of S.looks) {
      if (L.kind && L.kind !== 'room') { seen.add(String(L.id)); continue; }
      const id = String(L.id); seen.add(id);
      const now = sig(L);
      if (ctx.snap.looks.get(id) === now) continue;
      if (String(L.image || '').startsWith('data:')) {
        const blob = await (await fetch(L.image)).blob();
        const up = await D().upload(new File([blob], 'look.' + (blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'), { type: blob.type || 'image/jpeg' }));
        if (!up || !up.ok) { say((up && up.message) || WORD.failed, false); continue; }
        L.imagePath = up.path;
      }
      const x = await D().save(toRow(L), UUID.test(id) ? L.updated_at || null : null);
      if (!x.ok) { say(x.message || WORD.failed, false); continue; }
      const row = x.row || x.look || {};
      if (!UUID.test(id) && row.id) { ctx.snap.looks.delete(id); L.id = row.id; seen.add(String(row.id)); replaceIn(S, id, row.id); } // its new id is seen too — else the loop below takes it for a removed look
      L.updated_at = row.updated_at || L.updated_at; L.status = row.status || L.status;
      { const d = draftOf(L); if (d) d.updated_at = L.updated_at; }
      if (L.imagePath && String(L.image || '').startsWith('data:')) await dress(L);
      const was = ctx.paths.get(id); // the file this one replaced: gone from the bucket when no other design shows it
      if (was && was !== L.imagePath && !S.looks.some((x) => x.imagePath === was)) D().drop(was);
      if (String(L.id) !== id) ctx.paths.delete(id);
      ctx.snap.looks.set(String(L.id), sig(L)); ctx.paths.set(String(L.id), L.imagePath);
    }
    for (const id of [...ctx.snap.looks.keys()]) {
      if (seen.has(id) || !UUID.test(id)) continue;
      const path = ctx.paths.get(id); const shared = path && S.looks.some((L) => L.imagePath === path);
      const x = await D().remove(id, { keepFile: !!shared });
      if (x.ok) ctx.snap.looks.delete(id); else say(x.message || WORD.failed, false);
    }
    if (couponsDue) await syncCoupons(true);
    redraw();
  }
  // the site's coupons for the discount's fixed values (woo-sync imagine_coupons — the admin or an editor; WOO_PUSH_ENABLED): the state the
  // «إعدادات الخصم» page shows, and «حدّث الكوبونات على الموقع»
  let coupon = { at: null, ok: null, counts: null, reason: null };
  async function syncCoupons(quiet) {
    if (!ctx || !D().coupons) return coupon;
    coupon = { ...coupon, busy: true }; if (!quiet) redraw();
    const cp = await D().coupons();
    coupon = { at: new Date(), ok: !!cp.ok, counts: cp.counts || null, reason: cp.ok ? null : cp.reason || 'failed', message: cp.message || null, busy: false };
    if (cp.ok) { ctx.S.settings.coupon = cp.coupon || null; ctx.snap.set.sell = JSON.stringify(setPayload(ctx.S).sell); }
    redraw(); return coupon;
  }
  let admin = false; // read once at the start (imagine_settings().is_admin — the server's)
  const isAdmin = () => admin;
  function replaceIn(S, from, to) { if (S.favs && S.favs.has(from)) { S.favs.delete(from); S.favs.add(to); } if (location.hash === '#admin-edit-' + from) history.replaceState(null, '', '#admin-edit-' + to); }

  // ---------------------------------------------------------------- the room picture: the system's tool, its price first (ai-images)
  // One price for all the pictures asked for (each look's quote, summed — the tool's own), one «أيوه», then made two at a time; a look
  // whose picture is in is published when `publish` (the ready designs — decisions 18 and 24). The references are the hero and the pieces
  // after it, five at most (MAX_PIECES); the editor's words = the look's English description, else its title.
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n) => Number(n).toLocaleString('ar-EG'); // the panel's digits (admin.js nf)
  const WAIT_MS = Number(window.IB_IMAGINE_WAIT_MS) || 4000; // between the asks for a picture the tool is still making (90 asks at most — 6 minutes)
  const roomQ = (L) => ({ room: L.room, styles: L.styles || [], colors: L.colors || [],
    items: [L.hero, ...(L.items || []).map((i) => i.id)].filter((v, i, a) => Number.isInteger(v) && v > 0 && a.indexOf(v) === i).slice(0, 5),
    notes: String((L.desc && L.desc.en) || (L.title && L.title.ar) || '').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500) });
  // what a refusal means for the pictures still to make: the same answer for all of them (the tool, the cap, the right) stops the run
  const STOP = new Set(['no_tool', 'space', 'model_gone', 'not_ready', 'not_linked', 'not_configured', 'credit_cap', 'ai_cap', 'cap', 'forbidden', 'network']);
  const money = (n, unit) => (unit === 'credits' ? '≈ ' + Math.ceil(n).toLocaleString('en') + ' كريدت' : unit === 'usd' ? '≈ $' + (Math.round(n * 100) / 100) : unit === 'free' ? 'من غير صرف' : '');
  async function quoteAll(looks, say) {
    let sum = 0; let unit = null; let upto = false; let at = 0; let done = 0; let bad = null;
    const line = () => say('بنسأل الأداة عن السعر… (' + nf(done) + ' من ' + nf(looks.length) + ')');
    line();
    const ask = async () => {
      while (at < looks.length && !bad) {
        const price = await D().roomQuote(roomQ(looks[at++]));
        if (!price.ok) { bad = price.message; return; }
        if (unit && price.unit && price.unit !== unit) { bad = 'الأداة رجّعت السعر بأكتر من عملة — جرّب تاني.'; return; }
        unit = price.unit || unit; upto = upto || price.upto; if (Number.isFinite(price.amount)) sum += price.amount;
        done++; if (!bad) line();
      }
    };
    await Promise.all([ask(), ask(), ask()]);
    if (bad) return { ok: false, message: bad };
    return { ok: true, text: (upto && unit === 'usd' ? 'لحد $' + (Math.round(sum * 100) / 100) : money(sum, unit)) || 'السعر من الأداة' };
  }
  // The pictures asked for and not on their design yet: { design id: its number } (decision 24) — kept in this browser, so a page closed half
  // way or an answer that never came is asked for again by the same number: the same picture, never paid for twice.
  const PEND = 'ib.imagine.pend';
  const pend = () => { try { const o = JSON.parse(localStorage.getItem(PEND) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
  const pendSet = (id, key) => { const o = pend(); if (key) o[id] = key; else delete o[id]; try { localStorage.setItem(PEND, JSON.stringify(o)); } catch (e) { /* this visit only */ } };
  const newKey = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16)));
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // the tool's file → its light copies on the design (the first file is dropped once the design is saved — settle)
  async function place(L, path) {
    const kept = await D().lighten(path); const before = [L.imagePath, L.image, L.thumb];
    L.imagePath = kept;
    if (!(await dress(L))) { [L.imagePath, L.image, L.thumb] = before; return false; }
    L.hotspots = {}; L.imageSrc = 'ai';
    const d = draftOf(L); if (d) Object.assign(d, { image: L.image, thumb: L.thumb, imagePath: L.imagePath, imageSrc: 'ai', hotspots: {} });
    return true;
  }
  async function makeOne(id) {
    let key = pend()[id]; if (!key) { key = newKey(); pendSet(id, key); }
    const fetchIt = () => D().roomFetch({ key }); const at = lookOf(id); if (!at) { pendSet(id, null); return { ok: false, reason: 'gone', message: 'التصميم اتمسح.' }; }
    let r = await D().roomMake({ ...roomQ(at), key });
    for (let i = 0; !r.ok && r.reason === 'network' && i < 5; i++) { await wait(WAIT_MS * 2); const a = await fetchIt(); if (a.ok || a.reason !== 'not_found') r = a; } // no answer: the tool may still be on it
    for (let i = 0; r.ok && r.pending && i < 90; i++) { await wait(WAIT_MS); const a = await fetchIt(); if (a.ok || a.reason !== 'network') r = a; }
    if (r.ok && r.pending) return { ok: false, reason: 'slow', message: 'الأداة لسه بتعمل الصورة — دوس تاني بعد شوية وهتيجي من غير صرف.' };
    if (!r.ok || !r.path) {
      if (!['network', 'busy'].includes(r.reason)) pendSet(id, null); // refused or failed: the next try is a new picture
      return { ok: false, reason: (r && r.reason) || 'ai_error', message: (r && r.message) || 'الأداة ماعرفتش تعمل الصورة — جرّب تاني.' };
    }
    const L = lookOf(id); // the one in the library now (saved from the editor meanwhile = another object)
    if (!L) { pendSet(id, null); D().drop(r.path); return { ok: false, reason: 'gone', message: 'التصميم اتمسح.' }; }
    if (!(await place(L, r.path))) { pendSet(id, null); return { ok: false, reason: 'ai_error', message: 'الصورة ماتفتحتش — جرّب تاني.' }; }
    return { ok: true, orig: r.path };
  }
  // the design saved with its picture: its number forgotten and the tool's first file dropped; not saved = both stay (the next press brings it)
  async function settle(id, orig, publish) {
    let L = lookOf(id); if (!L) return false;
    const was = L.status; if (publish) { L.status = 'pub'; const d = draftOf(L); if (d) d.status = 'pub'; }
    await persist();
    L = lookOf(id); if (!L) return false;
    if (ctx.snap.looks.get(id) !== sig(L)) { L.status = was; return false; }
    pendSet(id, null); if (orig && orig !== L.imagePath) D().drop(orig);
    return true;
  }
  /** Makes the pictures of `looks` after one price for all: { made, failed, stopped, cancelled, message }. */
  const AT_ONCE = 2; // pictures the tool makes at the same time
  async function makeAll(looks, opt) {
    const o = opt || {}; const say = o.say || (() => {}); const n = looks.length;
    // the ones asked for before (a page closed half way): theirs already — no price for them
    const paid = new Set(); const mine = pend();
    for (const L of looks.filter((x) => mine[String(x.id)])) {
      say('بندوّر على الصور اللي اتعملت قبل كده…');
      const a = await D().roomFetch({ key: mine[String(L.id)] });
      if (a.ok) paid.add(L); else if (a.reason !== 'network') pendSet(String(L.id), null); else { say(a.message); return { made: 0, failed: n, stopped: true, message: a.message }; }
    }
    const fresh = looks.filter((L) => !paid.has(L));
    if (fresh.length) {
      const price = await quoteAll(fresh, say);
      if (!price.ok) { say(price.message); return { made: 0, failed: n, stopped: true, message: price.message }; }
      const k = fresh.length;
      const ask = (k === 1 ? 'صورة «' + ((fresh[0].title && fresh[0].title.ar) || '') + '»' : nf(k) + ' صورة') + ' — ' + price.text + ' على ' + toolName()
        + (paid.size ? ' (و' + nf(paid.size) + ' اتعملوا قبل كده هييجوا من غير صرف)' : '')
        + (o.publish ? '. أولّدهم وأنشر كل تصميم أول ما صورته تيجي؟' : '. أولّد' + (k === 1 ? 'ها' : 'هم') + '؟');
      if (!window.confirm(ask)) { say('اتلغى — مفيش صرف.'); return { made: 0, failed: 0, cancelled: true }; }
    }
    let made = 0; let failed = 0; let last = ''; let stop = null; const queue = [...paid, ...fresh].map((L) => String(L.id));
    const line = () => say(n === 1 ? 'بنولّد الصورة…' : 'بنولّد الصور — خلص ' + nf(made) + ' من ' + nf(n) + (failed ? ' (' + nf(failed) + ' محتاجين محاولة تانية)' : '') + '. سيب الصفحة مفتوحة.');
    line();
    const worker = async () => {
      while (queue.length && !stop) {
        const id = queue.shift(); let x = await makeOne(id);
        for (let i = 0; !x.ok && x.reason === 'busy' && i < 3 && !stop; i++) { await wait(WAIT_MS * 5); x = await makeOne(id); } // the tool takes a few at a time: the same number again
        if (!x.ok) { failed++; last = x.message; if (STOP.has(x.reason)) stop = x.message; } else if (await settle(id, x.orig, o.publish)) made++;
        else { failed++; last = 'التصميم ماتحفظش بصورته — افتحه من «تعديل» واحفظه.'; }
        if (!stop) line();
      }
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, n) }, worker));
    if (stop) { say(stop); return { made, failed: n - made, stopped: true, message: stop }; }
    return { made, failed, message: last };
  }
  async function generate(boxId, ids) {
    if (!document.getElementById(boxId) || !ctx) return;
    const looks = ids.map((id) => ctx.S.looks.find((L) => String(L.id) === String(id))).filter(Boolean);
    const line = (t) => { const el = document.getElementById(boxId); if (!el) return; el.innerHTML = ''; const b = document.createElement('div'); b.className = 'callout'; b.setAttribute('role', 'status'); b.textContent = t; el.append(b); };
    if (!looks.length) return;
    if (looks.some((L) => !UUID.test(String(L.id)))) { line('احفظ التصميم الأول وبعدين ولّد صورته.'); return; }
    const x = await makeAll(looks, { say: line });
    if (x.cancelled || x.stopped) return;
    line(x.failed ? 'اتعمل ' + nf(x.made) + ' من ' + nf(looks.length) + ' — ' + x.message : (x.made === 1 ? 'الصورة جاهزة' : 'الصور جاهزة') + ' — حط النقط على القطع من «تعديل».');
  }

  // ---------------------------------------------------------------- the ready designs (decision 18 — صفوت «موافق انشر وولّد»; decision 24)
  // IBImagineSeed's 24, four for every room: the ones the library does not have are saved as drafts (the lists the team has now; a piece
  // the site no longer sells left out), the pictures priced once and made with the tool of «الإعدادات» (none chosen = the system's linked
  // Higgsfield, its default model for references — saved as «تخيّل»'s tool), each design published when its picture is in. Stopped half way:
  // the drafts that still have no picture are offered again («كمّل»). Settings «seeded» = the keys the team took once: a ready design it
  // deleted is not offered again (until the library is empty).
  let seedRun = { busy: false, msg: '' };
  const SEED = () => (window.IBImagineSeed && window.IBImagineSeed.LOOKS) || [];
  const seedTitles = () => new Set(SEED().map((x) => x.title.ar));
  const rooms = (S) => S.looks.filter((L) => !L.kind || L.kind === 'room');
  const seedLeft = () => (ctx ? rooms(ctx.S).filter((L) => seedTitles().has(L.title && L.title.ar) && !L.image && L.status !== 'pub') : []);
  function seedNew() {
    if (!ctx) return [];
    const have = new Set(rooms(ctx.S).map((L) => L.title && L.title.ar)); const fresh = SEED().filter((x) => !have.has(x.title.ar));
    if (!have.size) return fresh; // an empty library: all of them, whatever was taken before
    const taken = new Set((ctx.cfg && Array.isArray(ctx.cfg.seeded) && ctx.cfg.seeded) || []);
    return fresh.filter((x) => !taken.has(x.key));
  }
  function seedMode() {
    if (!ctx || !SEED().length) return null;
    if (!rooms(ctx.S).length) return 'start';
    return seedNew().length ? 'more' : seedLeft().length ? 'resume' : null;
  }
  function seedTool() {
    const ai = (ctx && ctx.cfg && ctx.cfg.ai) || {}; const IT = window.IBImageTools;
    if (ai.tool) return { tool: ai.tool, model: ai.model || null, chosen: true };
    const md = IT && IT.modelFor ? IT.modelFor('higgsfield', 'ref') : null;
    return { tool: 'higgsfield', model: md ? md.id : null, chosen: false };
  }
  function seedCard() {
    const mode = seedMode(); if (!mode && !seedRun.busy && !seedRun.msg) return '';
    const n = SEED().length; const left = seedLeft().length; const add = seedNew().length; const t = seedTool();
    const IT = window.IBImageTools; const tl = IT && IT.tool ? IT.tool(t.tool) : null; const mo = IT && IT.model && t.model ? IT.model(t.tool, t.model) : null;
    const tName = (tl ? tl.short : t.tool) + (mo ? ' · ' + mo.name : '');
    const head = mode === 'start' ? 'ابدأ بـ ' + nf(n) + ' تصميم جاهز' : mode === 'more' ? nf(add) + ' تصميم جاهز لسه مش عندك' : 'كمّل صور التصميمات الجاهزة';
    const then = 'السيستم هيقولك سعر الصور كلها مرة واحدة، وبعد موافقتك يولّدهم وينشر كل تصميم أول ما صورته تيجي.';
    const text = mode === 'resume' ? nf(left) + ' تصميم من التصميمات الجاهزة لسه من غير صورة. ' + then
      : (mode === 'more' ? 'بيكمّلوا المكتبة لأربع تصميمات في كل غرفة' : 'أربع تصميمات لكل غرفة') + '، على منتجات متاحة على الموقع دلوقتي وبأساميها ووصفها بالعربي والإنجليزي.'
        + (mode === 'more' && left ? ' ومعاهم ' + nf(left) + ' عندك لسه من غير صورة.' : '') + ' بتتحفظ مسودة الأول، وبعدها ' + then;
    return `<div class="box seed-box" data-seed>
      <h2>${esc(head)}</h2>
      <p class="small">${esc(text)}</p>
      <p class="small muted">أداة الصور: <b>${esc(tName)}</b>${t.chosen ? '' : ' — المربوطة في السيستم، وهتتحفظ كأداة صور «تخيّل»'}. سيب الصفحة مفتوحة لحد ما يخلصوا؛ ولو اتقفلت افتحها ودوس «كمّل» — الصورة اللي اتدفع فيها بتيجي من غير صرف تاني. النقط على القطع بتتحط بعدين من «تعديل».</p>
      <div id="seedMsg" role="status" aria-live="polite">${seedRun.msg ? '<div class="callout">' + esc(seedRun.msg) + '</div>' : ''}</div>
      ${mode ? `<div class="row"><button class="btn btn-gold" id="seedGo" ${seedRun.busy ? 'disabled' : ''}>${esc(seedRun.busy ? 'شغّال…' : mode === 'start' ? 'ابدأ' : mode === 'more' ? 'ضيفهم' : 'كمّل')}</button></div>` : ''}
    </div>`;
  }
  function seedWire() {
    const b = document.getElementById('seedGo'); if (!b) return;
    b.addEventListener('click', () => { seed(); });
  }
  const seedSay = (m) => { seedRun.msg = m; const el = document.getElementById('seedMsg'); if (el) { el.innerHTML = ''; const c = document.createElement('div'); c.className = 'callout'; c.textContent = m; el.append(c); } };
  async function seed() {
    if (!ctx || seedRun.busy) return;
    const { S } = ctx; seedRun.busy = true; const btn = document.getElementById('seedGo'); if (btn) { btn.disabled = true; btn.textContent = 'شغّال…'; }
    try {
      // the tool: the one «الإعدادات» has, else the linked Higgsfield (saved — the price and the pictures go by it)
      const t = seedTool();
      if (!t.chosen) {
        if (!t.model) { seedSay('مفيش أداة صور مختارة لـ «تخيّل» — اختارها من صفحة «تخيّل» في السيستم › «الإعدادات».'); return; }
        const x = await D().settingsSet({ ai: { tool: t.tool, model: t.model } });
        if (!x.ok) { seedSay(x.message || WORD.failed); return; }
        ctx.cfg = x.settings;
      }
      // the drafts: the ready designs not in the library yet, on the lists the team has now and the pieces the site still sells
      const want = seedNew();
      const listed = (id) => new Set((((S.Q.room || []).find((q) => q.id === id) || {}).opts || []).map((o) => o.v));
      const R = listed('room'); const ST = listed('styles'); const CO = listed('colors'); const LI = listed('light');
      const sells = (id) => { const p = S.data.products[id]; return !!(p && p.url); }; // a piece the site sells has its page (the placeholders have none)
      const ask = window.IBImagineSeed.ids().filter((id) => !sells(id));
      if (want.length && ask.length) {
        seedSay('بنقرا المنتجات من الموقع…');
        const got = await API().items(ask);
        if (!got.ok) { seedSay('مقدرناش نقرا المنتجات من الموقع — جرّب تاني.'); return; }
        Object.assign(S.data.products, got.products || {});
      }
      let saved = 0;
      for (let i = 0; i < want.length; i++) {
        const x = want[i];
        if (!R.has(x.room)) continue;
        const items = x.items.filter((it) => sells(it.id)).map((it) => ({ id: it.id, qty: it.qty }));
        if (!items.length) continue;
        seedSay('بنحفظ التصميمات… (' + nf(i + 1) + ' من ' + nf(want.length) + ')');
        const L = { id: 'seed-' + x.key, kind: 'room', room: x.room, light: LI.has(x.light) ? x.light : null, styles: x.styles.filter((v) => ST.has(v)), colors: x.colors.filter((v) => CO.has(v)),
          title: { ar: x.title.ar, en: x.title.en }, desc: { ar: x.desc.ar, en: x.desc.en }, items, hero: items.some((it) => it.id === x.hero) ? x.hero : items[0].id,
          status: 'draft', image: null, imagePath: null, hotspots: {}, oos: null, updated_at: null, created: '' };
        S.looks.push(L); saved++;
      }
      if (saved) {
        await persist();
        // taken once: the ones in the library now are never offered again after they are deleted (a server without the key keeps going)
        const now = new Set(rooms(S).filter((L) => UUID.test(String(L.id))).map((L) => L.title && L.title.ar));
        const keys = [...new Set([...((ctx.cfg && Array.isArray(ctx.cfg.seeded) && ctx.cfg.seeded) || []), ...SEED().filter((x) => now.has(x.title.ar)).map((x) => x.key)])];
        const m = await D().settingsSet({ seeded: keys }); if (m.ok) ctx.cfg = m.settings;
      }
      const todo = seedLeft().filter((L) => UUID.test(String(L.id)));
      if (!todo.length) { seedSay(saved ? 'التصميمات اتحفظت — بس ماقدرناش نحفظها على السيرفر، جرّب تاني.' : 'مفيش تصميمات من غير صورة.'); return; }
      const res = await makeAll(todo, { publish: true, say: seedSay });
      if (res.cancelled) { seedSay('التصميمات اتحفظت مسودة ومفيش صرف — تقدر تولّد صورهم بعدين من هنا أو من «طابور الصور».'); return; }
      if (res.stopped) return;
      seedSay(res.failed ? 'اتنشر ' + nf(res.made) + ' تصميم، و' + nf(res.failed) + ' لسه من غير صورة — ' + res.message + ' دوس «كمّل».' : 'اتعمل ' + nf(res.made) + ' تصميم بصورهم واتنشروا. النقط على القطع بتتحط من «تعديل» لما تحب.');
    } finally { seedRun.busy = false; if (ctx) redraw(); }
  }

  // ---------------------------------------------------------------- «ربط الذكاء الاصطناعي»: the system's own tool (chosen in the system page) + the weekly limit
  function toolName() {
    const ai = (ctx && ctx.cfg && ctx.cfg.ai) || {}; const IT = window.IBImageTools;
    const t = IT && ai.tool ? (IT.TOOLS || []).find((x) => x.id === ai.tool) : null;
    return t ? t.short + (ai.model ? ' · ' + ((IT.modelsOf(ai.tool) || []).find((m) => m.id === ai.model) || { name: ai.model }).name : '') : (ai.tool || 'مش محددة');
  }
  const costLine = (n) => (n ? n + ' صورة · السعر من الأداة قبل كل صورة' : 'اختار تصميمات');
  function aiPanel() {
    const wk = Number((ctx && ctx.cfg && ctx.cfg.room_week) || 0);
    return `<div class="page-h"><div><h1>ربط الذكاء الاصطناعي</h1><p class="small muted">الأداة من الأدوات اللي متوصّلة أصلًا في السيستم — مفيش مفتاح بيتحط هنا.</p></div></div>
      <div class="box form"><div class="field"><span class="lab">أداة صور التصميمات</span><b>${esc(toolName())}</b>
        <p class="xs muted">بتتغيّر من صفحة «تخيّل» في السيستم › «الإعدادات».</p></div></div>
      <div class="box form"><div class="field"><label for="roomWeek">صور أوض العملاء في الأسبوع</label>
        <input class="inp ltr" id="roomWeek" type="number" min="0" max="10000" value="${wk}">
        <p class="xs muted">كل صورة بتتولّد لأوضة عميل بفلوس — صفر = مقفولة. بيبدأ من الاتنين.</p></div>
        <div><button class="btn btn-gold" id="roomWeekSave">احفظ</button></div></div>`;
  }
  function aiWire() {
    const b = document.getElementById('roomWeekSave'); if (!b) return;
    b.addEventListener('click', async () => {
      const v = Math.max(0, Math.min(10000, Math.round(Number(document.getElementById('roomWeek').value) || 0)));
      const x = await D().settingsSet({ room_week: v });
      if (x.ok) { ctx.cfg = x.settings; window.toast(WORD.saved); } else window.toast(x.message || WORD.failed);
    });
  }

  // the customer's page: the store's page once the team wrote its address (settings site — decision 26), else the page of our own
  const pageHref = () => { const s = ctx && ctx.S.site; return s && s.on && s.ar ? s.ar : 'imagine.html'; };

  // ---------------------------------------------------------------- «الواجهة الرئيسية» and «لينكات الصفحة» (decisions 27–28 — front.js)
  // the links of the pictures the first page names (files of the bucket): S.pics = { path: { l, s } }, what the page itself is given
  async function pics(paths) {
    const { S } = ctx; const want = [...new Set(paths)].filter((p) => p && !p.startsWith('look:') && !S.pics[p]); if (!want.length) return false;
    const link = await linksOf(want); let any = false;
    for (const p of want) { const x = link(p); if (x.image) { S.pics[p] = { l: x.image, s: x.thumb }; any = true; } }
    return any;
  }
  // the first page as the customer would have it with this `home`: the panel's own settings and published designs, with only their pieces
  function previewData(home) {
    const { S, cfg } = ctx; const p = setPayload(S); const looks = S.looks.filter((L) => L.status === 'pub' && (!L.kind || L.kind === 'room'));
    const ids = new Set(looks.flatMap((L) => L.items.map((i) => i.id))); for (const r of p.rooms) if (r.img) ids.add(r.img);
    const products = {}; for (const id of ids) if (S.data.products[id]) products[id] = S.data.products[id];
    return { cfg: { on: true, budgets: cfg.budgets, range: cfg.range, ...p, home, pics: S.pics }, cat: { products, looks, tree: S.data.tree } };
  }
  async function keySave(key, value) {
    const x = await D().settingsSet({ [key]: value });
    if (x.ok) { ctx.cfg = x.settings; ctx.S.home = x.settings.home || {}; ctx.S.site = x.settings.site || { on: false }; }
    return x;
  }
  const homeSave = (home) => keySave('home', home && Object.keys(home).length ? home : null); // nothing changed from the original = no key
  const siteSave = (site) => keySave('site', site);

  window.IBImagineAdmin = { pics, previewData, homeSave, siteSave, start, persist, pageHref, syncCoupons, couponState: () => coupon, isAdmin, statsOf, generate, seed, seedCard, seedWire, toolName, costLine, aiPanel, aiWire, word: (k) => WORD[k] || k, toLook, toRow, setPayload };
})();
