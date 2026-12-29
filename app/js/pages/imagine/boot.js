/* «تخيّل مع ابتكر» — the bridge between the page (app.js) and the server (docs/superpowers/plans/2026-12-23-imagine.md): the looks, settings
   and questions come from the Edge Function `imagine` (config · catalog · shelf) and only the shopper's own things stay in the browser
   (language, cart, saved, swaps). Inside a page of the store the language is that page's (frame.js); on the page of our own, once the team
   has written the store page's address, this one only forwards to it (decision 26). «?preview=1» = the picture of the first page inside
   the panel's «الواجهة الرئيسية» (decision 28): the panel hands it the data, saved or not, and nothing is counted or kept. The anonymous
   counters ride on the shopper's clicks — names only, never anything typed. */
(function () {
  'use strict';
  const API = () => window.IBImagineAPI;
  const F = window.IBImagineFrame;
  const SHOP = 'https://ibtekr.club/shop/';
  let state = null;
  const team = () => document.documentElement.dataset.imagine === 'admin'; // the team's panel counts nothing
  const preview = !F.site && /[?&]preview=1\b/.test(location.search) && window.parent !== window;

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

  // the page has nothing to show: a word about it and the way to the store
  const say = (ar, en) => ((state && state.S.lang === 'en') ? en : ar);
  function off(app, title, text) {
    app.innerHTML = '';
    const box = document.createElement('div'); box.className = 'wrap page';
    const e = document.createElement('div'); e.className = 'empty box';
    const b = document.createElement('b'); b.textContent = title;
    const p = document.createElement('p'); p.textContent = text;
    const a = document.createElement('a'); a.className = 'btn btn-gold'; a.href = SHOP; a.textContent = say('روح للمتجر', 'Go to the store'); a.rel = 'noopener';
    e.append(b, p, a); box.append(e); app.append(box);
  }

  // what the server (or the panel's preview) says → the page's state
  function take(S, o, cfg, cat) {
    S.data = { products: cat.products || {}, looks: cat.looks || [], tree: cat.tree || {}, roots: [] };
    S.looks = S.data.looks;
    const sell = cfg.sell || {};
    S.settings = Object.assign(clone(o.DEF_SETTINGS), {
      discount: Number(sell.discount) || 0, tiers: Array.isArray(sell.tiers) ? sell.tiers : null, whatsapp: String(sell.whatsapp || o.DEF_SETTINGS.whatsapp), oos: sell.oos || 'alt',
      name: sell.name || o.DEF_SETTINGS.name, disclaimer: sell.disclaimer || o.DEF_SETTINGS.disclaimer,
      coupon: sell.coupon || null, fashion: cfg.fashion === 'hidden' ? 'hidden' : 'soon', roomOpen: !!cfg.room_open, roomWhy: cfg.room_why || null, wide: cfg.photo_shape === '3:2' ? [3, 2] : [4, 3],
    });
    S.Q = questions(cfg, o.Q0);
    S.home = cfg.home || null; S.pics = cfg.pics || {};
    // the studio's own settings (decision 21): the team's, else the originals (rules() / roles() / pals() in app.js)
    for (const k of ['rules', 'roles', 'pals']) S[k] = cfg[k] && typeof cfg[k] === 'object' ? cfg[k] : undefined;
    o.byLang();
  }

  async function start(S, o) {
    state = { S, o };
    // the team's panel (imagine-admin.html — decision 21): its own loading, on the system's session
    if (team() && window.IBImagineAdmin) return window.IBImagineAdmin.start(S, o);
    if (preview) return showPreview(S, o);
    if (F.pop) return popOnly(S, o);
    let sv = null; try { sv = JSON.parse(localStorage.getItem(o.persistKey) || 'null'); } catch (e) { sv = null; }
    S.lang = F.pageLang() || (sv && sv.lang === 'en' ? 'en' : 'ar'); F.lang(S.lang);
    const both = [API().config(), API().catalog()];
    const cfg = await both[0];
    // the page lives in the store now: this address takes whoever has its old link there, to the same design or room
    const site = cfg.ok && !F.site && cfg.site && cfg.site.on ? cfg.site[S.lang] || cfg.site.ar || cfg.site.en : null;
    if (site) { location.replace(site + location.hash); return; }
    if (cfg.ok && cfg.on === false) return off(o.app, say('تخيّل جاي قريب', 'Imagine is coming soon'), say('بنجهّز تجربة جديدة تشوف فيها غرف كاملة من قطع صنّاع ابتكر قبل ما تشتري.', 'We are preparing a new way to see whole rooms of Ibtekr makers’ pieces before you buy.'));
    const cat = await both[1];
    if (!cfg.ok || !cat.ok) {
      return cfg.status === 429 || cat.status === 429
        ? off(o.app, say('في طلبات كتير دلوقتي', 'We are very busy right now'), say('جرّب كمان شوية.', 'Try again in a little while.'))
        : off(o.app, say('تعذّر تحميل البيانات', 'We couldn’t load the designs'), say('اتأكد من النت واعمل رفريش للصفحة.', 'Check your connection and refresh the page.'));
    }
    take(S, o, cfg, cat);
    if (sv) {
      S.cart = (Array.isArray(sv.cart) ? sv.cart : []).filter((c) => c && S.data.products[c.id]);
      (Array.isArray(sv.favs) ? sv.favs : []).forEach((f) => S.favs.add(f));
      S.replaced = sv.replaced && typeof sv.replaced === 'object' ? sv.replaced : {};
    }
    API().track('open');
    o.render();
    if (location.hash.length > 1) o.land(); // opened on a room or a design (a banner's link)
    route();
  }

  // the popup alone, over any page of the store (decision 34 — site-buttons.js calls show): nothing is asked of the server before a button is
  // pressed; the window is on the screen with the press, and into it come the settings and the piece the page is about — and, for a whole
  // room, the designs (their pictures are its rooms' and styles') — kept while the page is open. The number of an Arabic product's page is
  // that page's own: `alias` says which piece it is.
  function popOnly(S, o) {
    S.lang = F.pageLang(); F.lang(S.lang); const of = new Map(); let cfg = null, looks = null, last = 0;
    const join = (r) => { Object.assign(S.data.products, r.products || {}); S.data.tree = Object.assign({}, r.tree || {}, S.data.tree); if (r.looks) S.looks = S.data.looks = r.looks; o.byLang(); }; // what is here already stays (the shelf's places know more)
    async function show(want) {
      const kind = want && want.kind === 'room' ? 'room' : 'piece', n = Number(want && want.product) || 0, me = ++last, back = want && want.back;
      const ready = () => cfg && (!n || of.has(n)) && (kind !== 'room' || looks), open = () => o.open(kind, { product: of.get(n) || 0, variation: want && want.variation, back });
      const say = (word, again) => o.wait(kind, { back, word, again });
      if (ready() && (kind === 'room' || !n || of.get(n))) return open();
      const bring = async () => {
        say(); const ask = [cfg || API().config(), !n || of.has(n) ? null : API().items([n], true), kind !== 'room' || looks ? null : API().catalog()];
        const [c, piece, cat] = await Promise.all(ask); if (me !== last || !o.waiting()) return; // closed meanwhile, or another button pressed
        if (c.on === false) return say('offT'); // (its other answers are a refusal then)
        if ([c, piece, cat].some((r) => r && r.ok === false)) return say('loadErr', bring);
        if (!cfg) { cfg = c; take(S, o, c, {}); }
        if (cat) { looks = cat.looks || []; join(cat); }
        if (piece) { join(piece); const id = (piece.alias && piece.alias[n]) || n; of.set(n, S.data.products[id] && !S.data.products[id].oos ? id : 0); }
        if (kind === 'piece' && n && !of.get(n)) return say('gonePiece');
        open();
      };
      bring();
    }
    window.IBImagine = Object.assign(window.IBImagine || {}, { show });
  }

  // the panel's preview: the panel (this same address, the window around us) sends { cfg, cat, lang } now and after every change, and
  // `focus` — the section open there, brought under the eye — or `look`, the design whose page it is (the editor's last step). A section
  // pressed here opens there; nothing else in the picture works.
  function showPreview(S, o) {
    S.preview = true; document.body.classList.add('pv');
    const secOf = (e) => (e.target.closest ? e.target.closest('[data-sec]') : null);
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || e.source !== window.parent || !e.data || e.data.type !== 'ib-imagine-preview') return;
      const { cfg, cat, lang, focus, look } = e.data;
      if (look) history.replaceState(null, '', '#look-' + look); // the editor's: one design's own page
      if (cfg) { S.lang = lang === 'en' ? 'en' : 'ar'; take(S, o, cfg, cat || {}); o.render(); }
      F.qa('[data-sec]').forEach((x) => { const on = !!focus && x.dataset.sec === focus; x.classList.toggle('pv-on', on); if (on && e.data.go) F.to(x, true); });
    });
    for (const type of ['click', 'mousedown']) window.addEventListener(type, (e) => {
      e.preventDefault(); e.stopPropagation();
      const x = type === 'click' && secOf(e); if (x) window.parent.postMessage({ type: 'ib-imagine-preview-pick', sec: x.dataset.sec }, location.origin);
    }, true);
    window.parent.postMessage({ type: 'ib-imagine-preview-ready' }, location.origin);
  }

  // a picture's link lives some hours (the server signs it): a page left open longer asks for new ones, once a minute at most
  let renewed = 0;
  async function renew() {
    if (!state || team() || preview || Date.now() - renewed < 60000) return; renewed = Date.now();
    const [cfg, cat] = await Promise.all([API().config(), API().catalog()]); if (!cfg.ok || !cfg.on || !cat.ok) return;
    const { S, o } = state; const now = new Map((cat.looks || []).map((l) => [l.id, l]));
    for (const l of S.looks) { const n = now.get(l.id); if (n) { l.image = n.image; l.thumb = n.thumb; } }
    S.pics = cfg.pics || {}; if (!F.q('[role=dialog]')) { const y = F.y(); o.render(); F.back(y); }
  }

  // the studio's shelf: every product under the home roots (merged into the products; the looks' pieces stay as they are) — asked for
  // when the studio opens (ensureShelf in app.js): a visitor who only looks at the designs never downloads it
  let shelfP = null;
  async function shelf(S) {
    if (!shelfP) shelfP = API().shelf().then((r) => { if (!r.ok) shelfP = null; return r; });
    const r = await shelfP; if (!r.ok) return;
    for (const [id, p] of Object.entries(r.products || {})) if (!S.data.products[id]) S.data.products[id] = p;
    Object.assign(S.data.tree, r.tree || {});
    S.data.roots = Array.isArray(r.roots) ? r.roots : []; if (state) state.o.byLang();
  }

  // the counters: a look opened (its route)
  function route() {
    if (team() || preview) return;
    const h = (location.hash || '').slice(1);
    if (h.startsWith('look-')) { const id = h.slice(5); if (/^[0-9a-f-]{36}$/.test(id)) API().track('look', id); }
  }
  const lookNow = () => { const h = (location.hash || '').slice(1); return h.startsWith('look-') ? h.slice(5) : undefined; };
  F.on('click', (e) => {
    if (!state || team() || preview) return;
    const t = e.target.closest && e.target.closest('button,a'); if (!t) return;
    const d = t.dataset || {};
    if ('addlook' in d) API().track('cart', lookNow()); // the popup counts its own (studio.js)
    else if (t.classList.contains('wa')) API().track('wa', lookNow());
    else if (t.id === 'copyLink' || (t.href || '').startsWith('https://wa.me/?text=')) API().track('share', lookNow());
    else if (d.fav && /^[0-9a-f-]{36}$/.test(d.fav) && !state.S.favs.has(d.fav)) API().track('save', d.fav);
    else if (t.id === 'notifyMe') API().track('notify');
    else if (t.id === 'checkout') API().track('checkout');
    else if (d.rep && d.to) API().track('swap', d.to);
  }, true);

  window.IBImagineBoot = { start, shelf, route, questions, renew, SHOP };
})();
