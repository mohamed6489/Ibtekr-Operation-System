/* «تخيّل مع ابتكر» — the bridge between the prototype's page (app.js, the Artifact «تخيّل مع ابتكر» as is — decision 13 in
   docs/superpowers/plans/2026-12-23-imagine.md) and the server. The prototype read data.json and kept its looks, settings and questions in
   localStorage; here they come from the Edge Function `imagine` (catalog · config · shelf) and only the shopper's own things stay in the
   browser (language, cart, saved, swaps). The anonymous counters ride on the shopper's clicks — names only, never anything typed. */
(function () {
  'use strict';
  const API = () => window.IBImagineAPI;
  const SHOP = 'https://ibtekr.club/shop/';
  let state = null;
  const team = () => document.documentElement.dataset.imagine === 'admin'; // the team's panel counts nothing

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const list = (cfg, k) => (Array.isArray(cfg && cfg[k]) ? cfg[k] : []);

  // the questions of the room quiz, from the lists and the team's order / on / label (the prototype's Q0 shapes)
  function questions(cfg, Q0) {
    const opts = {
      room: list(cfg, 'rooms').map((o) => ({ v: o.v, ar: o.ar, en: o.en || o.ar, img: o.img || null })),
      colors: list(cfg, 'colors').map((o) => ({ v: o.v, ar: o.ar, en: o.en || o.ar, sw: Array.isArray(o.sw) && o.sw.length ? o.sw : ['#E6DAC3', '#C39E57', '#005642'] })),
      styles: list(cfg, 'styles').map((o) => ({ v: o.v, ar: o.ar, en: o.en || o.ar })),
      light: list(cfg, 'lights').map((o) => ({ v: o.v, ar: o.ar, en: o.en || o.ar })),
    };
    const order = list(cfg, 'questions').length ? list(cfg, 'questions') : Q0.room.map((q) => ({ id: q.id, on: true }));
    const room = [];
    for (const q of order) {
      const base = Q0.room.find((x) => x.id === q.id);
      if (!base) continue;
      const out = clone(base);
      out.on = q.on !== false;
      if (q.label && (q.label.ar || q.label.en)) out.label = { ar: q.label.ar || base.label.ar, en: q.label.en || base.label.en };
      if (opts[q.id]) out.opts = opts[q.id];
      if (q.id === 'budget') {
        const r = cfg.range || {};
        out.max = Number(r.max) || out.max; out.step = Number(r.step) || out.step;
        const pre = list(cfg, 'budgets').map((b) => [Number(b.min) || 0, b.max === null || b.max === undefined ? out.max : Number(b.max)]);
        if (pre.length) out.presets = pre;
      }
      room.push(out);
    }
    return { room, fashion: clone(Q0.fashion) };
  }

  function off(app, msg) {
    app.innerHTML = '';
    const box = document.createElement('div'); box.className = 'wrap section';
    const e = document.createElement('div'); e.className = 'empty box';
    const b = document.createElement('b'); b.textContent = msg.title;
    const p = document.createElement('p'); p.textContent = msg.text;
    const a = document.createElement('a'); a.className = 'btn btn-gold'; a.href = SHOP; a.textContent = msg.cta; a.rel = 'noopener';
    e.append(b, p, a); box.append(e); app.append(box);
  }

  async function start(S, o) {
    state = { S, render: o.render };
    // the team's panel (imagine-admin.html — decision 21): its own loading, on the system's session
    if (team() && window.IBImagineAdmin) return window.IBImagineAdmin.start(S, o);
    const [cfg, cat] = await Promise.all([API().config(), API().catalog()]);
    if (cfg.ok && cfg.on === false) return off(o.app, { title: 'تخيّل جاي قريب', text: 'بنجهّز تجربة جديدة تشوف فيها غرف كاملة من قطع صنّاع ابتكر قبل ما تشتري.', cta: 'روح للمتجر' });
    if (!cfg.ok || !cat.ok) {
      return off(o.app, cfg.status === 429 || cat.status === 429
        ? { title: 'في طلبات كتير دلوقتي', text: 'جرّب كمان شوية.', cta: 'روح للمتجر' }
        : { title: 'تعذّر تحميل البيانات', text: 'اعمل رفريش للصفحة.', cta: 'روح للمتجر' });
    }
    S.data = { products: cat.products || {}, looks: cat.looks || [], tree: cat.tree || {}, roots: [] };
    S.looks = S.data.looks;
    const sell = cfg.sell || {};
    S.settings = Object.assign(clone(o.DEF_SETTINGS), {
      discount: Number(sell.discount) || 0, tiers: Array.isArray(sell.tiers) ? sell.tiers : null, whatsapp: String(sell.whatsapp || o.DEF_SETTINGS.whatsapp), oos: sell.oos || 'alt',
      name: sell.name || o.DEF_SETTINGS.name, disclaimer: sell.disclaimer || o.DEF_SETTINGS.disclaimer,
      coupon: sell.coupon || null, fashion: cfg.fashion === 'hidden' ? 'hidden' : 'soon', roomOpen: !!cfg.room_open,
    });
    S.Q = questions(cfg, o.Q0);
    // the studio's own settings (decision 21): the team's, else the prototype's defaults (rules() / roles() / pals() in app.js)
    if (cfg.rules && typeof cfg.rules === 'object') S.rules = cfg.rules;
    if (cfg.roles && typeof cfg.roles === 'object') S.roles = cfg.roles;
    if (cfg.pals && typeof cfg.pals === 'object') S.pals = cfg.pals;
    let sv = null; try { sv = JSON.parse(localStorage.getItem(o.persistKey) || 'null'); } catch (e) { sv = null; }
    if (sv) {
      S.lang = sv.lang === 'en' ? 'en' : 'ar';
      S.cart = (Array.isArray(sv.cart) ? sv.cart : []).filter((c) => c && S.data.products[c.id]);
      (Array.isArray(sv.favs) ? sv.favs : []).forEach((f) => S.favs.add(f));
      S.replaced = sv.replaced && typeof sv.replaced === 'object' ? sv.replaced : {};
    }
    API().track('open');
    o.render();
    route();
    shelf(S); // the studio's shelf in the background (the prototype loaded its thumbnails the same way)
  }

  // the studio's shelf: every product under the home roots (merged into the products; the looks' pieces stay as they are)
  let shelfP = null;
  function shelf(S) {
    if (shelfP) return shelfP;
    shelfP = API().shelf().then((r) => {
      if (!r.ok) { shelfP = null; return; }
      for (const [id, p] of Object.entries(r.products || {})) if (!S.data.products[id]) S.data.products[id] = p;
      Object.assign(S.data.tree, r.tree || {});
      S.data.roots = Array.isArray(r.roots) ? r.roots : [];
    });
    return shelfP;
  }

  // the counters: a look opened (its route)
  function route() {
    if (team()) return;
    const h = (location.hash || '').slice(1);
    if (h.startsWith('look-')) { const id = h.slice(5); if (/^[0-9a-f-]{36}$/.test(id)) API().track('look', id); }
    if (h === 'studio') API().track('studio');
  }
  const lookNow = () => { const h = (location.hash || '').slice(1); return h.startsWith('look-') ? h.slice(5) : undefined; };
  document.addEventListener('click', (e) => {
    if (!state || team()) return;
    const t = e.target.closest && e.target.closest('button,a'); if (!t) return;
    const d = t.dataset || {};
    if ('addlook' in d || d.buylook || d.add1 || 'stAdd' in d) API().track('cart', d.buylook || lookNow());
    else if (t.classList.contains('wa')) API().track('wa', lookNow());
    else if (t.id === 'copyLink' || (t.href || '').startsWith('https://wa.me/?text=')) API().track('share', lookNow());
    else if (d.fav && /^[0-9a-f-]{36}$/.test(d.fav) && !state.S.favs.has(d.fav)) API().track('save', d.fav);
    else if (t.id === 'notifyMe') API().track('notify');
    else if (t.id === 'checkout') API().track('checkout');
    else if (d.rep && d.to) API().track('swap', d.to);
  }, true);

  window.IBImagineBoot = { start, shelf, route, questions, SHOP };
})();
