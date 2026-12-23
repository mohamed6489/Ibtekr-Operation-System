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
  function toLook(row, image, products) {
    const items = (Array.isArray(row.items) ? row.items : []).map((it) => ({ id: Number(it.id), qty: Math.min(9, Math.max(1, Number(it.qty) || 1)) }));
    const hotspots = {};
    for (const it of row.items || []) if (it && it.x !== null && it.x !== undefined && it.y !== null && it.y !== undefined) hotspots[Number(it.id)] = [Number(it.x), Number(it.y)];
    const oos = items.find((it) => products[it.id] && products[it.id].oos);
    return {
      id: row.id, kind: 'room', room: row.room || 'living', light: row.light || null, styles: row.styles || [], colors: row.colors || [],
      title: { ar: row.title || '', en: row.title_en || '' }, desc: { ar: row.descr || '', en: row.descr_en || '' },
      items, hero: Number(row.hero) || (items[0] && items[0].id) || null, status: row.status, image: image || null, imagePath: row.image_path || null,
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
  async function signed(path) { if (!path) return null; try { const u = await D().sign(path); return typeof u === 'string' ? u : (u && u.url) || null; } catch (e) { return null; } }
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
    const imgs = await Promise.all((rows.rows || []).map((r) => signed(r.image_path)));
    S.looks = (rows.rows || []).map((r, i) => toLook(r, imgs[i], products));
    applySettings(S, set.settings, o);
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
    if (String(location.hash).startsWith('#admin-overview')) ctx.render();
  }
  const statsOf = (L) => (ctx && ctx.stats.get(keyOf(L.id))) || { views: 0, atc: 0, wa: 0 };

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
      if (L.imagePath && String(L.image || '').startsWith('data:')) L.image = (await signed(L.imagePath)) || L.image;
      ctx.snap.looks.set(String(L.id), sig(L)); ctx.paths.set(String(L.id), L.imagePath);
    }
    for (const id of [...ctx.snap.looks.keys()]) {
      if (seen.has(id) || !UUID.test(id)) continue;
      const path = ctx.paths.get(id); const shared = path && S.looks.some((L) => L.imagePath === path);
      const x = await D().remove(id, { keepFile: !!shared });
      if (x.ok) ctx.snap.looks.delete(id); else say(x.message || WORD.failed, false);
    }
    if (couponsDue) await syncCoupons(true);
    ctx.render();
  }
  // the site's coupons for the discount's fixed values (woo-sync imagine_coupons — the admin or an editor; WOO_PUSH_ENABLED): the state the
  // «إعدادات الخصم» page shows, and «حدّث الكوبونات على الموقع»
  let coupon = { at: null, ok: null, counts: null, reason: null };
  async function syncCoupons(quiet) {
    if (!ctx || !D().coupons) return coupon;
    coupon = { ...coupon, busy: true }; if (!quiet) ctx.render();
    const cp = await D().coupons();
    coupon = { at: new Date(), ok: !!cp.ok, counts: cp.counts || null, reason: cp.ok ? null : cp.reason || 'failed', message: cp.message || null, busy: false };
    if (cp.ok) { ctx.S.settings.coupon = cp.coupon || null; ctx.snap.set.sell = JSON.stringify(setPayload(ctx.S).sell); }
    ctx.render(); return coupon;
  }
  let admin = false; // read once at the start (imagine_settings().is_admin — the server's)
  const isAdmin = () => admin;
  function replaceIn(S, from, to) { if (S.favs && S.favs.has(from)) { S.favs.delete(from); S.favs.add(to); } if (location.hash === '#admin-edit-' + from) history.replaceState(null, '', '#admin-edit-' + to); }

  // ---------------------------------------------------------------- the room picture: the system's tool, its price first (ai-images)
  // One price for all the pictures asked for (each look's quote, summed — the tool's own), one «أيوه», then made one at a time; a look
  // whose picture is in is published when `publish` (the starting looks — decision 18). The references are the hero and the pieces
  // after it, five at most (MAX_PIECES); the editor's words = the look's English description, else its title.
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n) => Number(n).toLocaleString('ar-EG'); // the panel's digits (admin.js nf)
  const WAIT_MS = 4000; // between the asks for a picture the tool is still making (90 asks at most — 6 minutes)
  const roomQ = (L) => ({ room: L.room, styles: L.styles || [], colors: L.colors || [],
    items: [L.hero, ...(L.items || []).map((i) => i.id)].filter((v, i, a) => Number.isInteger(v) && v > 0 && a.indexOf(v) === i).slice(0, 5),
    notes: String((L.desc && L.desc.en) || (L.title && L.title.ar) || '').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500) });
  // what a refusal means for the pictures still to make: the same answer for all of them (the tool, the cap, the right) stops the run
  const STOP = new Set(['no_tool', 'space', 'model_gone', 'not_ready', 'not_linked', 'not_configured', 'credit_cap', 'ai_cap', 'cap', 'forbidden', 'network']);
  const money = (n, unit) => (unit === 'credits' ? '≈ ' + Math.ceil(n).toLocaleString('en') + ' كريدت' : unit === 'usd' ? '≈ $' + (Math.round(n * 100) / 100) : unit === 'free' ? 'من غير صرف' : '');
  async function quoteAll(looks, say) {
    let sum = 0; let unit = null; let upto = false;
    for (let i = 0; i < looks.length; i++) {
      say('بنسأل الأداة عن السعر… (' + nf(i + 1) + ' من ' + nf(looks.length) + ')');
      const price = await D().roomQuote(roomQ(looks[i]));
      if (!price.ok) return { ok: false, message: price.message };
      if (unit && price.unit && price.unit !== unit) return { ok: false, message: 'الأداة رجّعت السعر بأكتر من عملة — جرّب تاني.' };
      unit = price.unit || unit; upto = upto || price.upto; if (Number.isFinite(price.amount)) sum += price.amount;
    }
    return { ok: true, text: (upto && unit === 'usd' ? 'لحد $' + (Math.round(sum * 100) / 100) : money(sum, unit)) || 'السعر من الأداة' };
  }
  async function makeOne(L, say) {
    let r = await D().roomMake(roomQ(L));
    for (let i = 0; r.ok && r.pending && i < 90; i++) { await new Promise((ok) => setTimeout(ok, WAIT_MS)); r = await D().roomFetch(r.runId); }
    if (r.ok && r.pending) return { ok: false, reason: 'slow', message: 'الأداة لسه بتعمل الصورة — هاتها بعدين من «طابور الصور».' };
    if (!r.ok || !r.path) return { ok: false, reason: (r && r.reason) || 'ai_error', message: (r && r.message) || 'الأداة ماعرفتش تعمل الصورة — جرّب تاني.' };
    L.imagePath = r.path; L.image = await signed(r.path); L.hotspots = {}; L.imageSrc = 'ai';
    say('الصورة جت — بنحفظها…');
    return { ok: true };
  }
  /** Makes the pictures of `looks` after one price for all: { made, failed, stopped, cancelled, message }. */
  async function makeAll(looks, opt) {
    const o = opt || {}; const say = o.say || (() => {});
    const price = await quoteAll(looks, say);
    if (!price.ok) { say(price.message); return { made: 0, failed: looks.length, stopped: true, message: price.message }; }
    const n = looks.length;
    const ask = (n === 1 ? 'صورة «' + ((looks[0].title && looks[0].title.ar) || '') + '»' : nf(n) + ' صورة') + ' — ' + price.text + ' على ' + toolName() + (o.publish ? '. أولّدهم وأنشر كل تصميم أول ما صورته تيجي؟' : '. أولّد' + (n === 1 ? 'ها' : 'هم') + '؟');
    if (!window.confirm(ask)) { say('اتلغى — مفيش صرف.'); return { made: 0, failed: 0, cancelled: true }; }
    let made = 0; let failed = 0; let last = '';
    for (let i = 0; i < n; i++) {
      const L = looks[i];
      say('بنولّد صورة ' + nf(i + 1) + ' من ' + nf(n) + ' — «' + ((L.title && L.title.ar) || '') + '»…');
      const x = await makeOne(L, say);
      if (!x.ok) { failed++; last = x.message; if (STOP.has(x.reason)) { say(x.message); return { made, failed: n - made, stopped: true, message: x.message }; } continue; }
      if (o.publish) L.status = 'pub';
      await persist();
      if (ctx.snap.looks.get(String(L.id)) !== sig(L)) { if (o.publish) L.status = 'draft'; failed++; last = 'التصميم ماتحفظش بصورته — افتحه من «تعديل» واحفظه.'; continue; }
      made++;
    }
    return { made, failed, message: last };
  }
  async function generate(boxId, ids) {
    const el = document.getElementById(boxId); if (!el || !ctx) return;
    const looks = ids.map((id) => ctx.S.looks.find((L) => String(L.id) === String(id))).filter(Boolean);
    const line = (t) => { el.innerHTML = ''; const b = document.createElement('div'); b.className = 'callout'; b.setAttribute('role', 'status'); b.textContent = t; el.append(b); };
    if (!looks.length) return;
    if (looks.some((L) => !UUID.test(String(L.id)))) { line('احفظ التصميم الأول وبعدين ولّد صورته.'); return; }
    const x = await makeAll(looks, { say: line });
    if (x.cancelled || x.stopped) return;
    line(x.failed ? 'اتعمل ' + nf(x.made) + ' من ' + nf(looks.length) + ' — ' + x.message : (x.made === 1 ? 'الصورة جاهزة' : 'الصور جاهزة') + ' — حط النقط على القطع من «تعديل».');
  }

  // ---------------------------------------------------------------- the starting looks (decision 18 — صفوت «موافق انشر وولّد»)
  // While the library has no looks: the 12 of IBImagineSeed saved as drafts (the lists the team has now; a piece the site no longer sells
  // left out), the pictures priced once and made one by one with the tool of «الإعدادات» (none chosen = the system's linked Higgsfield, its
  // default model for references — saved as «تخيّل»'s tool), each look published when its picture is in. Stopped half way: the drafts
  // that still have no picture are offered again («كمّل»).
  let seedRun = { busy: false, msg: '' };
  const SEED = () => (window.IBImagineSeed && window.IBImagineSeed.LOOKS) || [];
  const seedTitles = () => new Set(SEED().map((x) => x.title.ar));
  const rooms = (S) => S.looks.filter((L) => !L.kind || L.kind === 'room');
  const seedLeft = () => (ctx ? rooms(ctx.S).filter((L) => seedTitles().has(L.title && L.title.ar) && !L.image && L.status !== 'pub') : []);
  function seedMode() {
    if (!ctx || !SEED().length) return null;
    if (!rooms(ctx.S).length) return 'start';
    return seedLeft().length ? 'resume' : null;
  }
  function seedTool() {
    const ai = (ctx && ctx.cfg && ctx.cfg.ai) || {}; const IT = window.IBImageTools;
    if (ai.tool) return { tool: ai.tool, model: ai.model || null, chosen: true };
    const md = IT && IT.modelFor ? IT.modelFor('higgsfield', 'ref') : null;
    return { tool: 'higgsfield', model: md ? md.id : null, chosen: false };
  }
  function seedCard() {
    const mode = seedMode(); if (!mode && !seedRun.busy && !seedRun.msg) return '';
    const n = SEED().length; const left = seedLeft().length; const t = seedTool();
    const IT = window.IBImageTools; const tl = IT && IT.tool ? IT.tool(t.tool) : null; const mo = IT && IT.model && t.model ? IT.model(t.tool, t.model) : null;
    const tName = (tl ? tl.short : t.tool) + (mo ? ' · ' + mo.name : '');
    const head = mode === 'resume' ? 'كمّل صور التصميمات الجاهزة' : 'ابدأ بـ ' + nf(n) + ' تصميم جاهز';
    const text = mode === 'resume'
      ? nf(left) + ' تصميم من التصميمات الجاهزة لسه من غير صورة. السيستم هيقولك سعر صورهم كلها مرة واحدة، وبعد موافقتك يولّدهم واحد واحد وينشر كل تصميم أول ما صورته تيجي.'
      : 'تصميمات أوض من البروتوتايب على منتجات متاحة على الموقع دلوقتي — صالات ونوم وسفرة وبرّه ومداخل وأطفال، بأساميها ووصفها بالعربي والإنجليزي. بتتحفظ مسودة الأول، وبعدين السيستم يقولك سعر صورهم كلها مرة واحدة، وبعد موافقتك يولّدهم واحد واحد وينشر كل تصميم أول ما صورته تيجي.';
    return `<div class="box seed-box" data-seed>
      <h2>${esc(head)}</h2>
      <p class="small">${esc(text)}</p>
      <p class="small muted">أداة الصور: <b>${esc(tName)}</b>${t.chosen ? '' : ' — المربوطة في السيستم، وهتتحفظ كأداة صور «تخيّل»'}. النقط على القطع بتتحط بعدين من «تعديل».</p>
      <div id="seedMsg" role="status" aria-live="polite">${seedRun.msg ? '<div class="callout">' + esc(seedRun.msg) + '</div>' : ''}</div>
      ${mode ? `<div class="row"><button class="btn btn-gold" id="seedGo" ${seedRun.busy ? 'disabled' : ''}>${esc(seedRun.busy ? 'شغّال…' : mode === 'resume' ? 'كمّل' : 'ابدأ')}</button></div>` : ''}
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
      // the drafts: the seed looks not in the library yet, on the lists the team has now and the pieces the site still sells
      const have = new Set(rooms(S).map((L) => L.title && L.title.ar));
      const want = SEED().filter((x) => !have.has(x.title.ar));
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
      if (saved) await persist();
      const todo = seedLeft().filter((L) => UUID.test(String(L.id)));
      if (!todo.length) { seedSay(saved ? 'التصميمات اتحفظت — بس ماقدرناش نحفظها على السيرفر، جرّب تاني.' : 'مفيش تصميمات من غير صورة.'); return; }
      const res = await makeAll(todo, { publish: true, say: seedSay });
      if (res.cancelled) { seedSay('التصميمات اتحفظت مسودة ومفيش صرف — تقدر تولّد صورهم بعدين من هنا أو من «طابور الصور».'); return; }
      if (res.stopped) return;
      seedSay(res.failed ? 'اتنشر ' + nf(res.made) + ' تصميم، و' + nf(res.failed) + ' لسه من غير صورة — ' + res.message : 'اتعمل ' + nf(res.made) + ' تصميم بصورهم واتنشروا. النقط على القطع بتتحط من «تعديل» لما تحب.');
    } finally { seedRun.busy = false; if (ctx) ctx.render(); }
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

  window.IBImagineAdmin = { start, persist, syncCoupons, couponState: () => coupon, isAdmin, statsOf, generate, seed, seedCard, seedWire, toolName, costLine, aiPanel, aiWire, word: (k) => WORD[k] || k, toLook, toRow, setPayload };
})();
