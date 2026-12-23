/* «تخيّل مع ابتكر» — the team's panel: the prototype's own admin (admin.js — decision 21 in docs/superpowers/plans/2026-12-23-imagine.md)
   on the system's session. The prototype kept its looks and settings in localStorage through persist(); here persist() diffs what the
   panel changed against what the server last said and writes only that — the looks through imagine_look_save / _delete, the settings
   through imagine_settings_set (IBImagineData — the RPCs of 0291 / 0292, guarded by imagine_can_edit). The room picture is made by the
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
      if (!UUID.test(id) && row.id) { ctx.snap.looks.delete(id); L.id = row.id; replaceIn(S, id, row.id); }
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
  async function generate(boxId, ids) {
    const el = document.getElementById(boxId); if (!el || !ctx) return;
    const looks = ids.map((id) => ctx.S.looks.find((L) => String(L.id) === String(id))).filter(Boolean);
    const line = (t) => { el.innerHTML = ''; const b = document.createElement('div'); b.className = 'callout'; b.textContent = t; el.append(b); };
    if (!looks.length) return;
    for (const L of looks) {
      if (!UUID.test(String(L.id))) { line('احفظ التصميم الأول وبعدين ولّد صورته.'); return; }
      const items = [L.hero, ...L.items.map((i) => i.id)].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 5);
      const q = { room: L.room, styles: L.styles, colors: L.colors, items, notes: (L.title && L.title.ar) || '' };
      line('بنسأل الأداة عن السعر…');
      const price = await D().roomQuote(q);
      if (!price.ok) { line(price.message); return; }
      if (!window.confirm('صورة «' + ((L.title && L.title.ar) || '') + '» — ' + (price.text || 'السعر من الأداة') + '. أولّدها؟')) { line('اتلغى.'); return; }
      line('بنولّد الصورة…');
      let r = await D().roomMake(q);
      for (let i = 0; r.ok && r.pending && i < 40; i++) { await new Promise((ok) => setTimeout(ok, 4000)); r = await D().roomFetch(r.runId); }
      if (!r.ok || !r.path) { line((r && r.message) || 'الأداة ماعرفتش تعمل الصورة — جرّب تاني.'); return; }
      L.imagePath = r.path; L.image = await signed(r.path); L.hotspots = {};
      await persist();
    }
    line('الصورة جاهزة — حط النقط على القطع من «تعديل».');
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
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

  window.IBImagineAdmin = { start, persist, syncCoupons, couponState: () => coupon, isAdmin, statsOf, generate, toolName, costLine, aiPanel, aiWire, word: (k) => WORD[k] || k, toLook, toRow, setPayload };
})();
