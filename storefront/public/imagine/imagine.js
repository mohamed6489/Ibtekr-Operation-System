/* c7370024ce */
/* «تخيّل مع ابتكر» on the new site — MADE BY tools/imagine/embed.mjs (store build). Do not edit it here. */
(function () {
  var me = document.currentScript;
  function start() {
    var el = document.getElementById('ibtekr-imagine');
    if (!el && window.IBImaginePop) { run(null); return; }
    if (!el) { el = document.createElement('div'); el.id = 'ibtekr-imagine'; if (me && me.parentNode && me.parentNode !== document.head) me.parentNode.insertBefore(el, me); else document.body.appendChild(el); }
    if (!el.shadowRoot && el.attachShadow) run(el);
  }
  if (document.getElementById('ibtekr-imagine') || window.IBImaginePop || document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
  function run(el) {
// a style written as text, set property by property: the CSP has no inline styles, and cssText is one of them
function css(node, text) { String(text).split(';').forEach(function (one) { var at = one.indexOf(':'); if (at > 0) node.style.setProperty(one.slice(0, at).trim(), one.slice(at + 1).trim()); }); }
window.IB_CONFIG = window.IB_CONFIG || {"supabaseUrl":"https://fsynculhaupcktzkfkdd.supabase.co","supabaseAnonKey":"sb_publishable_8TQsBDV8HuarL4OCMssYkQ_PO1irwfz"};
window.IBImagineHost = { el: el, css: '' };
(function () {
  'use strict';
  const kit = window.IBImagineHost || null; // the embed's only: { css, el } — the page's styles and the box it was given (none = the popup alone)
  if (kit) delete window.IBImagineHost;
  const site = !!kit; const pop = site && !kit.el;
  const de = document.documentElement;
  let roots = [document]; let wraps = [de]; let host = null; let over = null;

  if (site) {
    host = kit.el;
    const inside = (el) => {
      const root = el.attachShadow({ mode: 'open' });
      const st = document.createElement('style'); st.textContent = kit.css || '';
      const w = document.createElement('div'); w.className = 'im-root';
      if (kit.css) root.append(st); root.append(w); return [root, w];
    };
    const box = (tag, id, cls) => { const e = document.createElement(tag); e.id = id; if (cls) e.className = cls; return e; };
    let r1 = null, w1 = null;
    if (!pop) {
      [r1, w1] = inside(host);
      const app = box('div', 'app'); app.innerHTML = '<div class="wrap page"><div class="skel" data-sf-css="height:320px"></div></div>'; w1.append(app);
    }
    // over everything the store keeps on the screen: the theme's header (390), its toolbar (350) and side cart (500), and the WhatsApp bubble
    // of a plugin that stands over all of them (it covered the popup's own buttons on a phone)
    over = box('div', 'ibtekr-imagine-over'); css(over, 'position:relative;z-index:2147483600'); document.body.append(over);
    const [r2, w2] = inside(over);
    const toast = box('div', 'toast', 'toast'); toast.setAttribute('role', 'status'); toast.hidden = true;
    w2.append(box('div', 'studio'), box('div', 'layer'), toast); // the popup, the sheets over it, a word over both
    roots = pop ? [r2] : [r1, r2]; wraps = pop ? [w2] : [w1, w2];
    if (![...document.fonts].some((f) => /cairo/i.test(f.family))) { // the store's own font is Cairo; a page without it gets it
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&display=swap'; document.head.append(l);
    }
  }

  const first = (fn) => { for (const r of roots) { const x = fn(r); if (x) return x; } return null; };
  const id = (x) => first((r) => r.getElementById(x));
  const q = (sel) => first((r) => r.querySelector(sel));
  const qa = (sel) => roots.flatMap((r) => [...r.querySelectorAll(sel)]);
  // an event heard on <document> only names the box when it comes from inside it: the page listens in its own roots
  const on = (type, fn, opt) => { for (const r of roots) r.addEventListener(type, fn, opt); };
  const active = () => first((r) => r.activeElement);

  // the bar the theme keeps over the top (or the bottom) of the screen, if it has one: its height
  function bar(at) {
    if (!site) return 0;
    const y = at === 'top' ? 3 : window.innerHeight - 4; let h = 0;
    for (let e of document.elementsFromPoint(de.clientWidth / 2, y)) {
      for (; e && e !== document.body && e !== de && e !== host; e = e.parentElement) {
        const p = getComputedStyle(e).position; if (p !== 'fixed' && p !== 'sticky') continue;
        const r = e.getBoundingClientRect(); const x = at === 'top' ? r.bottom : window.innerHeight - r.top;
        if (r.width >= de.clientWidth * 0.8 && x < window.innerHeight / 4) h = Math.max(h, x);
      }
    }
    return Math.round(h);
  }
  // the page under the popup stays where it is: nothing scrolls it, and what the scroll bar took stays taken (no jump sideways)
  let held = null;
  function lock(on) {
    const b = document.body;
    if (on && !held) {
      const gap = window.innerWidth - de.clientWidth; held = { o: de.style.overflow, p: b.style.paddingRight };
      if (gap > 0) b.style.paddingRight = (parseFloat(getComputedStyle(b).paddingRight) || 0) + gap + 'px'; de.style.overflow = 'hidden';
    } else if (!on && held) { de.style.overflow = held.o; b.style.paddingRight = held.p; held = null; }
  }
  const go = (y, smooth) => window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
  // the start of the page: on the store the start of our box — and a page that already shows it stays where it is
  function top() {
    if (!site) return go(0); if (pop) return;
    const y = host.getBoundingClientRect().top; if (y < bar('top')) go(y + window.scrollY - bar('top'));
  }
  const to = (el, smooth) => { if (el) go(el.getBoundingClientRect().top + window.scrollY - bar('top') - 12, smooth); };

  function lang(l) { for (const w of wraps) { w.lang = l; w.dir = l === 'ar' ? 'rtl' : 'ltr'; } }
  const title = (t) => { if (!site) document.title = t; }; // on the store the page has the title the team gave it

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* an old browser, or not allowed */ }
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); css(t, 'position:fixed;top:0;left:0;opacity:0');
    document.body.append(t); t.select(); let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    t.remove(); return ok;
  }

  // a picture held as data (data:image/…;base64,…) as a file. Not with fetch(): our own site's policy (connect-src in app/.htaccess) refuses
  // it a data address — the picture would never be downloaded, shared or put in the bucket (tests/e2e/imagine-policy.spec.mjs)
  function file(url, name) {
    const m = /^data:image\/(jpeg|png|webp);base64,/.exec(url || ''); if (!m) return null;
    const s = atob(url.slice(m[0].length)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return new File([a], name + '.' + m[1].replace('jpeg', 'jpg'), { type: 'image/' + m[1] });
  }

  // on the store: as wide as the screen whatever box the theme put it in, right under the header and down to the footer — the theme's own
  // paddings around a page's content are taken back, up to the nearest thing it shows next to us (from the paddings, not from where the box
  // is now: the page grows after this) — and the bars of ours that stay at the bottom go over the theme's
  const seen = (e, side) => { for (let x = e[side]; x; x = x[side]) if (x.offsetHeight > 0) return true; return false; };
  const px = (v) => parseFloat(v) || 0;
  function fit() {
    if (!site || pop || !host.isConnected) return;
    const all = document.body.getBoundingClientRect(), st = host.style; // the theme's own width: the scroll bar is not part of it
    const page = host.closest('.main-page-wrapper, .wd-page-content') || host.closest('main');
    let a = !!page && !seen(host, 'previousElementSibling'), b = !!page && !seen(host, 'nextElementSibling'), up = 0, down = 0;
    for (let e = host.parentElement; e && (a || b); e = e.parentElement) {
      const s = getComputedStyle(e);
      if (a) up += px(s.paddingTop) + px(s.borderTopWidth); if (b) down += px(s.paddingBottom) + px(s.borderBottomWidth);
      if (e === page) break;
      a = a && !seen(e, 'previousElementSibling'); b = b && !seen(e, 'nextElementSibling');
      if (a) up += px(s.marginTop); if (b) down += px(s.marginBottom);
    }
    st.display = 'flow-root'; st.position = 'relative'; st.margin = -up + 'px 0 ' + -down + 'px'; // flow-root: a margin inside never moves the box
    st.width = all.width + 'px'; st.left = all.left - (host.getBoundingClientRect().left - px(st.left)) + 'px';
    bars();
  }
  const bars = () => { if (!site) return; const h = bar('bottom') + 'px'; if (host) host.style.setProperty('--im-bottom', h); over.style.setProperty('--im-bottom', h); };
  if (site) {
    fit();
    let due = 0; const later = () => { cancelAnimationFrame(due); due = requestAnimationFrame(fit); };
    window.addEventListener('resize', later); window.addEventListener('load', later);
    setTimeout(bars, 1500); // the theme's toolbar comes with its own scripts
  }

  window.IBImagineFrame = { site, pop, id, q, qa, on, active, top, to, y: () => window.scrollY, back: (y) => go(y), lang, title, copy, file, fit, bars, lock,
    // the language of the store's page we are on (WPML writes it on <html>)
    pageLang: () => (site ? (/^en/i.test(de.lang || '') ? 'en' : 'ar') : null) };
})();

(function () {
  'use strict';
  const cfg = window.IB_CONFIG || {};
  async function call(action, args, fn) {
    if (!cfg.supabaseUrl) return { ok: false, status: 0, error: 'not_configured' };
    try {
      const res = await fetch(String(cfg.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/' + (fn || 'imagine'), {
        method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.supabaseAnonKey || '' },
        body: JSON.stringify(Object.assign({ action }, args || {})), keepalive: action === 'track', // a count rides along when the page leaves (the checkout link)
      });
      let body = null; try { body = await res.json(); } catch (e) { body = null; }
      if (!res.ok) return { ok: false, status: res.status, error: (body && body.error) || 'failed' };
      return Object.assign({ ok: true, status: res.status }, body || {});
    } catch (e) { return { ok: false, status: 0, error: 'network' }; }
  }
  window.IBImagineAPI = {
    config: () => call('config'),
    looks: (q) => call('looks', q),
    catalog: () => call('catalog'),
    shelf: () => call('shelf'),
    items: (ids, over) => call('items', over ? { ids, over: true } : { ids }), // over = for the popup on a product's page: its places, and a few of its kind
    // the shopper's room picture (decision 15 — phase 8): ai-images, no sign-in, the team's weekly limit
    real: (body) => call('imagine_shop', body, 'ai-images'),
    // counts never block the page and never carry anything typed: a list value, a look id or a product id
    track: (kind, key) => { call('track', key === undefined ? { kind } : { kind, key: String(key) }); },
  };
})();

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

(function () {
  'use strict';
  const TIERS0 = [{ min: 10000, pct: 5 }, { min: 20000, pct: 8 }, { min: 40000, pct: 12 }];
  function tiersOf(tiers) {
    if (!Array.isArray(tiers) || tiers.length < 1 || tiers.length > 5) return null;
    const out = []; let pm = 0, pp = 0;
    for (const t of tiers) {
      const min = Number(t && t.min), pct = Number(t && t.pct);
      if (!Number.isInteger(min) || min < 100 || min > 10000000 || min <= pm || !(pct > 0 && pct <= 50) || pct <= pp) return null;
      out.push({ min, pct }); pm = min; pp = pct;
    }
    return out;
  }
  function cartTier(total, tiers) {
    const T = tiersOf(tiers); const v = Number(total); if (!T || !(v > 0)) return -1;
    let at = -1; T.forEach((t, i) => { if (v >= t.min) at = i; }); return at;
  }
  const api = { TIERS0, tiersOf, cartTier };
  if (typeof window !== 'undefined') window.IBImagineDiscount = api;
})();

(function () {
  'use strict';
  const HOME0 = {
    order: ['hero', 'tiers', 'how', 'rooms', 'designs'], off: [],
    hero: {
      eyebrow: { ar: 'جديد على ابتكر', en: 'New on Ibtekr' },
      title: null, // the feature's own name («اسم الميزة» in «البيع والخصم › بيانات البيع»)
      title2: { ar: 'فرّش أوضتك على مقاسها', en: 'Furnish your room to its real size' },
      lead: { ar: 'اختار نوع الغرفة ومقاسها وستايلك، ونطلّعلك أوضة كاملة من قطع صنّاع ابتكر متنسقة مع بعض وعلى قد المساحة. أو ارفع صورة أوضتك وشوف أي قطعة جواها قبل ما تشتري.',
        en: 'Pick the room type, its size and your style, and we’ll build a complete room from Ibtekr makers’ pieces that match each other and fit the space. Or upload a photo of your room and see any piece inside it before you buy.' },
      img: null, // «تلقائي»: the first design with a picture
      card: true, // the main piece of the pictured design, over it
      cta1: { on: true, text: { ar: 'ابني أوضتك', en: 'Build your room' }, to: 'studio:room' },
      cta2: { on: true, text: { ar: 'جرّب قطعة في أوضتك', en: 'Try a piece in your room' }, to: 'studio:piece' },
    },
    tiers: { title: { ar: 'خصم على سلتك من «تخيّل»', en: 'A discount on your «Imagine» cart' } },
    how: { steps: [
      { title: { ar: 'الغرفة والمقاس', en: 'Room & size' }, text: { ar: 'نوع الغرفة ومقاسها أو صورتها', en: 'Room type, size or a photo' } },
      { title: { ar: 'الستايل والألوان', en: 'Style & colours' }, text: { ar: 'والميزانية اللي تناسبك', en: 'And a budget that suits you' } },
      { title: { ar: 'أوضتك جاهزة', en: 'Your room is ready' }, text: { ar: 'قطع على المقاس واشتريها كلها بخصم', en: 'Pieces that fit, bought together at a discount' } }] },
    rooms: { title: { ar: 'ابدأ بالغرفة', en: 'Start with the room' }, sub: { ar: 'اختار الغرفة وشوف التصميمات الجاهزة ليها.', en: 'Pick a room and see the designs made for it.' }, items: [] },
    designs: { title: { ar: 'إلهام: تصميمات جاهزة', en: 'Inspiration: ready-made designs' }, sub: { ar: 'تصميمات عملها فريق ابتكر. افتحها واشتريها زي ما هي.', en: 'Designs by the Ibtekr team. Open one and buy it as it is.' }, first: [] },
    banners: [],
  };
  const KEYS = HOME0.order.slice();
  const TONES = ['green', 'beige', 'gold'];
  const BANNERS_MAX = 6, FIRST_MAX = 12;
  // the longest each text may be
  const MAX = { hero: { eyebrow: 60, title: 60, title2: 100, lead: 400, cta: 40 }, tiers: { title: 80 }, how: { title: 60, text: 140 },
    rooms: { title: 80, sub: 200, name: 40 }, designs: { title: 80, sub: 200 }, banner: { title: 80, text: 300, cta: 40 } };

  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const sameText = (a, b) => !!a && !!b && a.ar === b.ar && a.en === b.en;
  // a text: the team's word in each language it wrote, else the original
  function text(v, d) {
    const x = isObj(v) ? v : {}; const o = d || {};
    return { ar: typeof x.ar === 'string' ? x.ar : o.ar || '', en: typeof x.en === 'string' ? x.en : o.en || '' };
  }
  // the order drawn: the team's, every section and banner once, one it does not name in its original place (a banner at the end)
  function orderOf(home) {
    const all = KEYS.concat((home.banners || []).map((b) => 'banner:' + b.id));
    const out = (Array.isArray(home.order) ? home.order : KEYS).filter((k, i, a) => all.includes(k) && a.indexOf(k) === i);
    KEYS.forEach((k, i) => { if (out.includes(k)) return; let at = 0; for (let j = i - 1; j >= 0; j--) { const x = out.indexOf(KEYS[j]); if (x >= 0) { at = x + 1; break; } } out.splice(at, 0, k); });
    for (const k of all) if (!out.includes(k)) out.push(k);
    return out;
  }
  // the whole first page: the original with the team's changes over it (both languages; the page takes its own)
  function of(home) {
    const h = isObj(home) ? home : {}; const D = HOME0; const hero = isObj(h.hero) ? h.hero : {};
    const cta = (v, d) => { const x = isObj(v) ? v : {}; return { on: x.on !== false, text: text(x.text, d.text), to: typeof x.to === 'string' ? x.to : d.to }; };
    const sub = (k) => (isObj(h[k]) ? h[k] : {});
    const steps = Array.isArray(sub('how').steps) ? sub('how').steps : [];
    const banners = (Array.isArray(h.banners) ? h.banners : []).filter((b) => isObj(b) && b.id).map((b) => ({ id: String(b.id), title: text(b.title), text: text(b.text), cta: text(b.cta), to: b.to || null, img: b.img || null, tone: TONES.includes(b.tone) ? b.tone : 'green' }));
    return {
      order: orderOf({ order: h.order, banners }), off: Array.isArray(h.off) ? h.off.slice() : [],
      hero: { eyebrow: text(hero.eyebrow, D.hero.eyebrow), title: isObj(hero.title) ? text(hero.title) : null, title2: text(hero.title2, D.hero.title2), lead: text(hero.lead, D.hero.lead),
        img: hero.img || null, card: hero.card !== false, cta1: cta(hero.cta1, D.hero.cta1), cta2: cta(hero.cta2, D.hero.cta2) },
      tiers: { title: text(sub('tiers').title, D.tiers.title) },
      how: { steps: D.how.steps.map((d, i) => ({ title: text((steps[i] || {}).title, d.title), text: text((steps[i] || {}).text, d.text) })) },
      rooms: { title: text(sub('rooms').title, D.rooms.title), sub: text(sub('rooms').sub, D.rooms.sub),
        items: (Array.isArray(sub('rooms').items) ? sub('rooms').items : []).filter((x) => isObj(x) && x.v).map((x) => ({ v: String(x.v), on: x.on !== false, name: isObj(x.name) ? text(x.name) : null, img: x.img || null })) },
      designs: { title: text(sub('designs').title, D.designs.title), sub: text(sub('designs').sub, D.designs.sub), first: (Array.isArray(sub('designs').first) ? sub('designs').first : []).map(String) },
      banners,
    };
  }

  // the other way: only what differs from the original (what the panel saves; {} = the original page)
  const trimmed = (t) => ({ ar: String((t && t.ar) || '').trim(), en: String((t && t.en) || '').trim() });
  function textDiff(v, d) { const x = trimmed(v); const out = {}; for (const l of ['ar', 'en']) if (x[l] !== ((d && d[l]) || '')) out[l] = x[l]; return Object.keys(out).length ? out : undefined; }
  const put = (o, k, v) => { if (v !== undefined) o[k] = v; };
  const some = (o) => (Object.keys(o).length ? o : undefined);
  function diff(full) {
    const D = HOME0; const out = {};
    const banners = full.banners.map((b) => { const x = { id: b.id, title: trimmed(b.title) }; const t = trimmed(b.text), c = trimmed(b.cta); if (t.ar || t.en) x.text = t; if (c.ar || c.en) x.cta = c; if (b.to) x.to = b.to; if (b.img) x.img = b.img; if (b.tone !== 'green') x.tone = b.tone; return x; });
    const all = KEYS.concat(banners.map((b) => 'banner:' + b.id));
    const order = full.order.filter((k) => all.includes(k)); if (order.join() !== orderOf({ banners }).join()) out.order = order;
    const off = full.off.filter((k) => all.includes(k)); if (off.length) out.off = off;
    const hero = {}; for (const k of ['eyebrow', 'title2', 'lead']) put(hero, k, textDiff(full.hero[k], D.hero[k]));
    if (full.hero.title) hero.title = trimmed(full.hero.title); if (full.hero.img) hero.img = full.hero.img; if (!full.hero.card) hero.card = false;
    for (const k of ['cta1', 'cta2']) { const c = full.hero[k], d = D.hero[k], x = {}; if (!c.on) x.on = false; put(x, 'text', textDiff(c.text, d.text)); if (c.to !== d.to) x.to = c.to; put(hero, k, some(x)); }
    put(out, 'hero', some(hero));
    const tiers = {}; put(tiers, 'title', textDiff(full.tiers.title, D.tiers.title)); put(out, 'tiers', some(tiers));
    const steps = full.how.steps.map((s, i) => { const x = {}; put(x, 'title', textDiff(s.title, D.how.steps[i].title)); put(x, 'text', textDiff(s.text, D.how.steps[i].text)); return x; });
    if (steps.some((s) => Object.keys(s).length)) out.how = { steps };
    const rooms = {}; put(rooms, 'title', textDiff(full.rooms.title, D.rooms.title)); put(rooms, 'sub', textDiff(full.rooms.sub, D.rooms.sub));
    const items = full.rooms.items.map((r) => { const x = { v: r.v }; if (!r.on) x.on = false; const n = r.name ? trimmed(r.name) : null; if (n && (n.ar || n.en)) x.name = n; if (r.img) x.img = r.img; return x; }).filter((x) => Object.keys(x).length > 1);
    if (items.length) rooms.items = items; put(out, 'rooms', some(rooms));
    const designs = {}; put(designs, 'title', textDiff(full.designs.title, D.designs.title)); put(designs, 'sub', textDiff(full.designs.sub, D.designs.sub));
    if (full.designs.first.length) designs.first = full.designs.first.slice(0, FIRST_MAX); put(out, 'designs', some(designs));
    if (banners.length) out.banners = banners;
    return out;
  }
  // every picture the first page names (files the team uploaded, and designs' — «look:<id>»)
  const picsOf = (full) => [full.hero.img, ...full.rooms.items.map((r) => r.img), ...full.banners.map((b) => b.img)].filter(Boolean);

  const api = { HOME0, KEYS, TONES, MAX, BANNERS_MAX, FIRST_MAX, of, diff, picsOf, sameText, clone };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.IBImagineHome = api;
})();

const F = window.IBImagineFrame;
const MOTIF = `<svg viewBox="0 0 26 26" class="mark" aria-hidden="true"><path d="M6.9 0H0v6.7h6.9z" fill="currentColor"/><path d="M26.1 0v10.8h-6.9V6.7h-8.9V0z" fill="#C39E57"/><path d="M26.1 14.2v11.3H4.1C1.8 25.5 0 23.7 0 21.5V10.1h6.9v8.7h12.3v-4.6z" fill="#C39E57"/></svg>`;
const I = {
  cart:'<path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  heart:'<path d="M12 20s-7.5-4.6-9.2-9.3C1.7 7.5 3.8 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.2 0 5.3 3 4.2 6.2C19.5 15.4 12 20 12 20z"/>',
  share:'<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', close:'<path d="M6 6l12 12M18 6 6 18"/>',
  chev:'<path d="m9 6 6 6-6 6"/>', back:'<path d="M15 6l-6 6 6 6"/>',
  spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 3v3M17.5 4.5h3"/>',
  room:'<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.9 1.5-2-.4-1.3.4-2.5 1.8-2.5H18a3 3 0 0 0 3-3C21 7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
  style:'<circle cx="8" cy="8" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="12" cy="15" r="4"/>',
  bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  wallet:'<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M3 7V6a2 2 0 0 1 2-2h11v3"/><circle cx="16.5" cy="13.5" r="1.2"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', bag:'<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  hanger:'<path d="M12 7a2 2 0 1 1 2-2"/><path d="M12 7v2L3 15.5c-.7.5-.4 1.5.5 1.5h17c.9 0 1.2-1 .5-1.5L12 9"/>',
  check:'<path d="m5 12 5 5 9-10"/>', plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  grid:'<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', image:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>',
  plug:'<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8zM12 16v5"/>', link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  tag:'<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  wa:'<path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.6-2-1-1 .8a4 4 0 0 1-2.2-2.2l.8-1-1-2L9 9.5z"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  up:'<path d="m6 15 6-6 6 6"/>', down:'<path d="m6 9 6 6 6-6"/>', eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff:'<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1.1"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', store:'<path d="M4 9 5.5 4h13L20 9"/><path d="M4 9h16v2a3 3 0 0 1-5.3 2A3 3 0 0 1 12 14a3 3 0 0 1-2.7-1A3 3 0 0 1 4 11V9z"/><path d="M5 13v7h14v-7"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>', trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', dup:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
  dots:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>', upload:'<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  pin:'<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>', swap:'<path d="M7 7h12l-3-3M17 17H5l3 3"/>', queue:'<path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/>',
  sort:'<path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3"/>'
};
const ic = (n, cls='') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]||''}</svg>`;


const T = {ar:{
  lang:'English',
  cart:'العربة', saved:'المحفوظات',
  designs:n=>arN(n,'تصميم واحد','تصميمين','تصميمات','تصميم'), all:'الكل', allDesigns:'كل التصميمات', noRoom:'غرفة', noDesigns:'التصميمات الجاهزة جاية قريب', noDesignsRoom:'لسه مفيش تصميمات جاهزة للغرفة دي', moreDesigns:n=>`وريني كمان (${n})`,
  sort:'الترتيب', sorts:{best:'المقترح',low:'السعر: الأقل',high:'السعر: الأعلى',pieces:'عدد القطع'},
  pieces:n=>arN(n,'قطعة واحدة','قطعتين','قطع','قطعة'), makers:n=>arN(nf(n),'صانع واحد','صانعين','صنّاع','صانع'), lookPrice:'سعر اللوك كامل',
  pending:'صورة مؤقتة · المشهد هيتولد بالذكاء الاصطناعي', pendingS:'صورة مؤقتة', aiImg:'مولّدة بالذكاء الاصطناعي', upImg:'صورة مرفوعة',
  inLook:n=>`${arN(n,'قطعة واحدة','قطعتين','قطع','قطعة')} في التصميم`, selectAll:'اختر الكل', addN:n=>`أضف ${arN(n,'القطعة','القطعتين','قطع','قطعة')} للعربة`, inSel:'في اختيارك', viewP:'صفحة المنتج',
  subtotal:'المجموع', total:'الإجمالي',
  waOrder:'اطلب من واتساب', waNum:'واتساب الطلبات', share:'مشاركة', copy:'انسخ الرابط', copied:'اتنسخ الرابط', saveL:'احفظ', savedL:'محفوظ', unsaved:'اتشال من المحفوظات',
  note:'تنويه', by:m=>`صُنع بإيد ${m}`, oos:'نفد', altSug:'بديل مقترح من نفس النوع', replace:'استبدل', replaced:'اتبدّل', swap:'بدّل', swapTitle:'بدّل القطعة', swapSub:'بدائل متوفرة من نفس النوع', noAlts:'مفيش بديل متوفر من نفس النوع دلوقتي.',
  fromP:'من', optsN:'ليها ألوان أو مقاسات، بتختار وانت بتضيفها للعربة', optsOwn:n=>`اختار اللون أو المقاس من صفحة المنتج: ${n}`, current:'الحالية',
  inPhoto:'القطع في الصورة', tapDot:'دوس على النقطة تشوف القطعة', makersT:'الصنّاع ورا اللوك ده', makersS:'كل قطعة هنا معمولة بالإيد عند صانع مصري على ابتكر', hereN:n=>`${arN(n,'قطعة واحدة','قطعتين','قطع','قطعة')} في التصميم`,
  similar:'تصميمات مشابهة', added:n=>`اتضاف ${arN(n,'قطعة واحدة','قطعتين','قطع','قطعة')} للعربة`, addedOne:'اتضاف للعربة',
  groups:{furniture:'أثاث',lighting:'إضاءة',textiles:'مفروشات وسجاد',decor:'ديكور وإكسسوارات',clothes:'لبس',bags:'شنط',accessories:'إكسسوارات'},
  cartEmpty:'العربة فاضية', cartEmptyS:'ابدأ بتصميم يعجبك وضيفه كله بضغطة.', checkout:'كمّل الشراء', remove:'شيل',
  savedEmpty:'لسه ما حفظتش تصميمات', savedEmptyS:'دوس على القلب في أي تصميم عشان يتحفظ هنا.',
  shipNote:n=>`القطع من ${arN(n,'صانع واحد','صانعين','صنّاع','صانع')}${num(n)>1?'، فممكن توصلك على أكتر من شحنة':''}. مصاريف الشحن بتظهر في صفحة الدفع.`,
  roomOpts:{living:'غرفة معيشة',bedroom:'غرفة نوم',dining:'سفرة',outdoor:'خارجي وجنينة',kids:'أطفال',entry:'مدخل'},
  occOpts:{daily:'يومي',work:'شغل',outing:'خروجة',travel:'سفر وبحر',occasion:'مناسبة وعيد'},
  qtyL:'العدد', badPhoto:'الصورة دي مافتحتش. جرّب صورة JPG أو PNG.'
},en:{
  lang:'العربية',
  cart:'Cart', saved:'Saved',
  designs:n=>enN(n,'design','designs'), all:'All', allDesigns:'All designs', noRoom:'Room', noDesigns:'Ready-made designs are coming soon', noDesignsRoom:'No ready-made designs for this room yet', moreDesigns:n=>`Show more (${n})`,
  sort:'Sort', sorts:{best:'Recommended',low:'Price: low to high',high:'Price: high to low',pieces:'Number of pieces'},
  pieces:n=>enN(n,'piece','pieces'), makers:n=>n===1?'1 maker':`${nf(n)} makers`, lookPrice:'Complete look',
  pending:'Temporary image · the scene will be AI-generated', pendingS:'Temporary image', aiImg:'AI-generated', upImg:'Uploaded image',
  inLook:n=>`${enN(n,'piece','pieces')} in this design`, selectAll:'Select all', addN:n=>`Add ${enN(n,'piece','pieces')} to cart`, inSel:'In your selection', viewP:'Product page',
  subtotal:'Subtotal', total:'Total',
  waOrder:'Order on WhatsApp', waNum:'WhatsApp orders', share:'Share', copy:'Copy link', copied:'Link copied', saveL:'Save', savedL:'Saved', unsaved:'Removed from saved',
  note:'Note', by:m=>`Handmade by ${m}`, oos:'Sold out', altSug:'Suggested alternative of the same type', replace:'Replace', replaced:'Replaced', swap:'Swap', swapTitle:'Swap this piece', swapSub:'In-stock alternatives of the same type', noAlts:'No in-stock alternative of the same type right now.',
  fromP:'From', optsN:'Comes in colours or sizes — you pick one when you add it', optsOwn:n=>`Pick the colour or size on the product page: ${n}`, current:'Current',
  inPhoto:'Pieces in the picture', tapDot:'Tap a dot to see the piece', makersT:'The makers behind this look', makersS:'Every piece here is handmade by an Egyptian maker on Ibtekr', hereN:n=>`${enN(n,'piece','pieces')} in this design`,
  similar:'Similar designs', added:n=>`Added ${enN(n,'piece','pieces')} to cart`, addedOne:'Added to cart',
  groups:{furniture:'Furniture',lighting:'Lighting',textiles:'Textiles & rugs',decor:'Decor & accessories',clothes:'Clothes',bags:'Bags',accessories:'Accessories'},
  cartEmpty:'Your cart is empty', cartEmptyS:'Start with a design you like and add it all in one click.', checkout:'Checkout', remove:'Remove',
  savedEmpty:'No saved designs yet', savedEmptyS:'Tap the heart on any design to save it here.',
  shipNote:n=>`Pieces come from ${enN(n,'maker','makers')}${num(n)>1?', so they may arrive in more than one shipment':''}. Shipping costs show at checkout.`,
  roomOpts:{living:'Living room',bedroom:'Bedroom',dining:'Dining',outdoor:'Outdoor & garden',kids:'Kids',entry:'Entryway'},
  occOpts:{daily:'Everyday',work:'Work',outing:'Going out',travel:'Travel & beach',occasion:'Occasions & Eid'},
  qtyL:'Quantity', badPhoto:'This picture could not be opened. Try a JPG or PNG.'
}};

/* ================= questions ================= */
const Q0 = {
 room:[
  {id:'room', icon:'room', on:true, type:'img', label:{ar:'أنهي غرفة بتفكر فيها؟',en:'Which room are you designing?'}, opts:[
    {v:'living',ar:'غرفة معيشة',en:'Living room',img:160246},{v:'bedroom',ar:'غرفة نوم',en:'Bedroom',img:164477},{v:'dining',ar:'سفرة',en:'Dining',img:179126},
    {v:'outdoor',ar:'خارجي وجنينة',en:'Outdoor & garden',img:146928},{v:'kids',ar:'أطفال',en:'Kids',img:170458},{v:'entry',ar:'مدخل',en:'Entryway',img:179214}]},
  {id:'colors', icon:'palette', on:true, type:'swatch', multi:true, label:{ar:'أنهي ألوان بترتاحلها؟',en:'Which colours feel like you?'}, opts:[
    {v:'light',ar:'محايدة فاتحة',en:'Light neutrals',sw:['#F3EBDD','#D9CBB3','#B9A88C']},{v:'warm',ar:'دافي وترابي',en:'Warm & earthy',sw:['#D7A574','#A86B43','#6E4A30']},
    {v:'calm',ar:'هادي ومنعش',en:'Calm & fresh',sw:['#D3E2DA','#8FB3A5','#4F7F72']},{v:'bright',ar:'زاهي وحيوي',en:'Bright & lively',sw:['#F1C24B','#D9683A','#2E7FA8']},
    {v:'mono',ar:'أحادي اللون',en:'Monochrome',sw:['#EDEDED','#8E8E8E','#2B2B2B']}]},
  {id:'styles', icon:'style', on:true, type:'chips', multi:true, label:{ar:'إيه الطابع اللي بتحبه؟',en:'Which style do you love?'}, opts:[
    {v:'boho',ar:'بوهيمي',en:'Boho'},{v:'natural',ar:'طبيعي / بامبو',en:'Natural / bamboo'},{v:'modern',ar:'حديث',en:'Modern'},{v:'minimal',ar:'بسيط',en:'Minimal'},
    {v:'rustic',ar:'ريفي',en:'Rustic'},{v:'heritage',ar:'مصري تراثي',en:'Egyptian heritage'},{v:'classic',ar:'كلاسيكي',en:'Classic'}]},
  {id:'light', icon:'bulb', on:true, type:'chips', label:{ar:'تحب الإضاءة تبقى إزاي؟',en:'How do you like the lighting?'}, opts:[
    {v:'macrame',ar:'نجفة مكرمية',en:'Macrame chandelier'},{v:'wood',ar:'إضاءة خشب',en:'Wooden pendant'},{v:'floor',ar:'أباجورة أرضية',en:'Floor lamp'},{v:'wall',ar:'أبليك حائط',en:'Wall lights'},{v:'natural',ar:'إضاءة طبيعية',en:'Natural light'}]},
  {id:'budget', icon:'wallet', on:true, type:'range', min:0, max:150000, step:1000, presets:[[0,40000],[40000,80000],[80000,150000]], label:{ar:'ميزانيتك قد إيه؟',en:'What’s your budget?'}}
 ],
 fashion:[
  {id:'occasion', icon:'tag', on:true, type:'img', who:true, label:{ar:'اللوك ده لأنهي مناسبة؟',en:'What’s the occasion?'}, opts:[
    {v:'daily',ar:'يومي',en:'Everyday',img:164778},{v:'work',ar:'شغل',en:'Work',img:122739},{v:'outing',ar:'خروجة',en:'Going out',img:164780},
    {v:'travel',ar:'سفر وبحر',en:'Travel & beach',img:150991},{v:'occasion',ar:'مناسبة وعيد',en:'Occasions & Eid',img:164779},{v:'any',ar:'أي مناسبة',en:'Any occasion',img:181660}]},
  {id:'main', icon:'hanger', on:true, type:'chips', label:{ar:'عايز تبني اللوك حوالين إيه؟',en:'Build the look around…'}, opts:[
    {v:'abaya',ar:'عباية',en:'Abaya'},{v:'cardigan',ar:'كارديجان / جاكيت',en:'Cardigan / jacket'},{v:'bag',ar:'شنطة',en:'Bag'},{v:'scarf',ar:'طرحة وشال',en:'Scarf & shawl'}]},
  {id:'look', icon:'palette', on:true, type:'combo', label:{ar:'الألوان والستايل',en:'Colours & style'}, groups:[
    {key:'colors', label:{ar:'الألوان',en:'Colours'}, type:'swatch', opts:[
      {v:'light',ar:'فاتح',en:'Light',sw:['#F6F0E6','#E3D6C2','#CDBB9F']},{v:'earthy',ar:'ترابي',en:'Earthy',sw:['#C9925E','#8C5A3A','#5B3A26']},
      {v:'dark',ar:'داكن',en:'Dark',sw:['#4A4A4A','#2B2B2B','#141414']},{v:'bright',ar:'ملوّن',en:'Colourful',sw:['#2BB3B1','#F2B134','#D94F70']}]},
    {key:'styles', label:{ar:'الستايل',en:'Style'}, type:'chips', opts:[
      {v:'modest',ar:'محتشم كلاسيكي',en:'Modest classic'},{v:'casual',ar:'كاجوال',en:'Casual'},{v:'boho',ar:'بوهيمي',en:'Boho'},{v:'bold',ar:'هاند ميد جريء',en:'Bold handmade'}]}]},
  {id:'budget', icon:'wallet', on:true, type:'range', min:0, max:12000, step:250, presets:[[0,4000],[4000,8000],[8000,12000]], label:{ar:'ميزانيتك قد إيه؟',en:'What’s your budget?'}}
 ]
};

/* ================= state ================= */
// the discount = fixed values on the cart (decision 16 — صفوت «رقم ٣»; discount.js): the cart's value picks one, and each is a coupon on the
// site — so the page speaks of a discount only while the coupons are there (settings sell.coupon)
const tiersNow = () => (S.settings.coupon && window.IBImagineDiscount && IBImagineDiscount.tiersOf(S.settings.tiers)) || [];
const cartTierAt = v => (tiersNow().length ? IBImagineDiscount.cartTier(v, S.settings.tiers) : -1);
// under a total: what these pieces get, and how far the next value is (cart = the total is the whole cart's)
function tierHint(v, cart){
  const T=tiersNow(); if(!T.length||!(v>0)) return ''; const i=cartTierAt(v), nx=T[i+1];
  const got=i>=0?(isAr()?`${cart?'سلتك واخدة':'القطع دي بتاخد'} خصم ${nf(T[i].pct)}٪ — بيتطبّق في السلة لوحده`:`${cart?'Your cart gets':'These pieces get'} ${nf(T[i].pct)}% off — applied in the cart by itself`):'';
  const more=nx?(isAr()?`ضيف ${money(nx.min-v)} كمان وخد خصم ${nf(nx.pct)}٪`:`Add ${money(nx.min-v)} more for ${nf(nx.pct)}% off`):'';
  return [got,more].filter(Boolean).map(x=>`<div class="hint tier-hint">${ic('tag','s')}<span>${x}</span></div>`).join('');
}
const DEF_SETTINGS = {discount:5, tiers:null, whatsapp:'201040353675', oos:'alt', name:{ar:'تخيّل مع ابتكر', en:'Imagine with Ibtekr'},
  disclaimer:{ar:'هذه الصورة مولّدة بالذكاء الاصطناعي وقد لا تعكس بدقة مقاس المنتج أو لونه أو تفاصيل شغله اليدوي. ارجع لصفحة المنتج للتفاصيل الدقيقة.',
              en:'This image is AI-generated and may not exactly reflect a product’s size, colour or handmade details. Check the product page for accurate details.'},};
const S = {lang:'ar', exp:'room', filter:'all', sort:'best', shown:0, data:null, looks:[], Q:null, settings:null, home:null, pics:{},
  cart:[], preview:false, favs:new Set(), sel:{}, replaced:{}, draft:null};
const clone = o => JSON.parse(JSON.stringify(o));
// a count in words' own grammar — «قطعة واحدة · قطعتين · ٥ قطع · ١٢ قطعة»; it comes already written in the page's digits
const num = s => Number(String(s).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[^\d]/g,''));
const arN = (s,one,two,few,many) => { const n=num(s), r=n%100; return n===1?one:n===2?two:r>=3&&r<=10?`${s} ${few}`:`${s} ${many}`; };
const enN = (s,one,many) => `${s} ${num(s)===1?one:many}`;
const L10 = () => T[S.lang];
const isAr = () => S.lang === 'ar';
const nf = n => new Intl.NumberFormat(isAr()?'ar-EG':'en-US').format(n);
const money = n => `<span class="num">${nf(Math.round(n))}</span> ${isAr()?'ج.م':'EGP'}`;
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lv = o => (o && typeof o === 'object') ? (o[S.lang] || o.ar || o.en || '') : (o ?? '');
const P = id => S.data.products[id];
const pname = p => p ? (isAr() ? p.ar : p.en) : '';
// a product's picture on the store, ready for an attribute: the small copy WordPress keeps of every picture (400 wide — a fifth of the
// weight), the whole one for a large place ('l'); a picture with no small copy falls back to it (the error listener)
const FULL = new Map();
function pimg(id, size){
  const p=P(id), u=(p&&p.img)||''; if(size==='l'||!u.includes('/wp-content/uploads/')) return esc(u);
  const s=u.replace(/(?:-scaled)?(\.(?:webp|jpe?g|png))$/i,'-400x457$1'); if(s!==u) FULL.set(s,u); return esc(s);
}
// the product's own page on the store, in the page's language (a piece the store has in English only opens as it is)
const purl = p => (p ? (isAr()&&p.arId ? `${STORE}/ar/?p=${Number(p.arId)}` : p.url||'') : '');
// a piece the store sells in colours or sizes (its price = its lowest): one of them is picked on the way to the cart
const priceOf = p => (p.opts ? `<small class="from">${L10().fromP}</small> ` : '')+money(p.price);
const optLine = p => (p.opts ? `<div class="mk opt-l">${ic('palette','s')} <span>${L10().optsN}</span></div>` : '');
const STORE = (() => { try { return new URL(IBImagineBoot.SHOP).origin; } catch (e) { return 'https://ibtekr.club'; } })();
// this page's own address, on the store or alone (a link to share)
const pageUrl = h => location.origin+location.pathname+(h?'#'+h:'');
function hash(s){let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)}

/* persistence (the shopper's own browser) */
const KEY='imagine-v1';
function persist(){ if(S.preview||F.pop) return; try{ localStorage.setItem(KEY, JSON.stringify({lang:S.lang, cart:S.cart, favs:[...S.favs], replaced:S.replaced})); }catch(e){} }

/* ================= helpers ================= */
const qq = (exp,id) => S.Q[exp].find(q=>q.id===id) || (S.Q[exp].find(q=>q.groups)?.groups.find(g=>g.key===id)) || {opts:[]};
const optLabel = (exp, key, v) => { const q=qq(exp,key); const o=(q.opts||[]).find(o=>o.v===v); return o?lv(o):v; };
const optEn = (exp,key,v) => ((qq(exp,key).opts||[]).find(o=>o.v===v)||{}).en || v;
const lookById = id => S.looks.find(l => l.id === id);
function lookItems(L){ return L.items.filter(it=>P(it.id)).map(it => { const rep=S.replaced[L.id]?.[it.id]; return rep&&P(rep) ? {...it, id:rep, was:it.id} : it; }); }
// what the store of the page's language sells of a piece and at what price: the Arabic store may ask more for the same product, or not sell it
// at all — its cart drops one whose Arabic copy is not published (arabicOf on the server). There it is shown the way a sold-out piece is.
function byLang(){
  const ar=isAr(), all=S.data.products;
  for(const p of Object.values(all)){
    if(!p.arOff&&!p.arPrice) continue; const b=p.base||(p.base={price:p.price,regular:p.regular,oos:!!p.oos}), dear=ar&&p.arPrice;
    p.oos=b.oos||(ar&&!!p.arOff); p.price=dear?p.arPrice:b.price; p.regular=dear?p.arRegular||null:b.regular;
  }
  for(const L of S.looks){ const it=(L.items||[]).find(x=>all[x.id]&&all[x.id].oos); L.oos=it?it.id:null; } // the panel's stock notice
}
const onSale = () => Object.values(S.data.products).filter(p=>!p.oos);
const isOOS = pid => !!(P(pid)&&P(pid).oos);
// what the shopper is offered in its place: one of the same kind that is not in the design already
const altOf = (L, pid) => { const c=P(pid).cat, had=new Set(lookItems(L).map(i=>i.id)); return c ? onSale().find(p=>p.cat===c&&!had.has(p.id)) : null; };
const lookTotal = L => lookItems(L).filter(it=>!isOOS(it.id)).reduce((s,it)=>s+P(it.id).price*it.qty,0);
const makersOf = L => [...new Set(lookItems(L).map(it=>P(it.id).maker))];
const heroOf = L => (lookItems(L).find(i=>i.id===L.hero)||lookItems(L)[0]||{}).id;
const isPub = L => !!L && L.kind==='room' && L.status==='pub';
const visible = () => S.looks.filter(l => isPub(l) && !(S.settings.oos==='hide' && lookItems(l).some(it=>isOOS(it.id))));
const hasImg = L => !!L.image;
// the rooms: the team's list («أسئلة العميل»), with the name and picture the first page gives one (home.js)
const roomOpts = () => qq('room','room').opts || [];
const homeRoom = v => ((S.home&&S.home.rooms&&S.home.rooms.items)||[]).find(r=>r.v===v) || {};
const roomName = v => { const own=homeRoom(v).name, o=roomOpts().find(o=>o.v===v); return (own&&(own.ar||own.en)&&lv(own)) || (o&&lv(o)) || L10().roomOpts[v] || ''; };
const labelOf = L => L.kind==='room' ? roomName(L.room) : L10().occOpts[L.occasion];

/* ================= pictures (decision 24) ================= */
// a design's picture in two sizes: the light one (800 wide) for cards and phones, the large (1600) for a wide place. One the editor holds
// but has not saved yet (data: / blob:) is its own only size.
const smallPic = L => (L.thumb && !/^(data|blob):/.test(L.image||'')) ? L.thumb : L.image;
function picImg(small, large, {alt='', sizes='(max-width:640px) 94vw, (max-width:1020px) 46vw, 400px', eager=false}={}){
  const s=small||large; if(!s) return '';
  return `<img src="${esc(s)}"${large&&large!==s?` srcset="${esc(s)} 800w, ${esc(large)} 1600w" sizes="${sizes}"`:''} alt="${esc(alt)}" ${eager?'fetchpriority="high"':'loading="lazy"'} decoding="async">`;
}
// what the team chose for a place on the first page: a design's picture («look:<id>») or a file of theirs → [light, large], or nothing
function chosenPic(ref){
  if(!ref) return null;
  if(ref.startsWith('look:')){ const L=lookById(ref.slice(5)); return isPub(L)&&hasImg(L) ? [smallPic(L), L.image, L] : null; }
  const p=(S.pics||{})[ref]; return p&&p.l ? [p.s||p.l, p.l, null] : null;
}
// nobody chose one: the first design on show that has a picture (of that room, of that style)
function designPic(test){ const L=S.looks.find(l=>isPub(l)&&hasImg(l)&&(!test||test(l))); return L ? [smallPic(L), L.image, L] : null; }
const roomPic = v => { const o=roomOpts().find(x=>x.v===v), own=chosenPic(homeRoom(v).img)||designPic(l=>l.room===v); return own ? own[0] : o&&P(o.img) ? P(o.img).img : ''; };
F.on('error', e => {
  const el=e.target; if(!el||el.tagName!=='IMG') return; const src=el.getAttribute('src')||'';
  if(FULL.has(src)){ el.src=FULL.get(src); return; }
  // a design's link lives for hours: a page left open longer asks for new ones, once
  if(S.looks.some(L=>L.image===src||L.thumb===src)&&IBImagineBoot.renew) IBImagineBoot.renew();
  el.style.visibility='hidden';
}, true);

/* ================= shell ================= */
const app=F.id('app'), layer=F.id('layer');
const onPanel = () => document.documentElement.dataset.imagine==='admin';
// the page's own addresses (decision 27); any other # of the store's page is not ours
const OURS=/^(gallery|designs|saved|room-[a-z0-9_-]{1,30}|look-[\w-]{1,60})$/;
const route = () => { const h=(location.hash||'').slice(1); return OURS.test(h)||(h.startsWith('admin')&&onPanel()) ? h : 'gallery'; };
// an address that opens the popup over whatever page it is on (decisions 31 / 34): «imagine-room» · «imagine-piece», and the studio's old ones
const popOf = h => /^(imagine-room|studio|studio-room)$/.test(h) ? 'room' : /^(imagine-piece|piece|studio-piece)$/.test(h) ? 'piece' : '';
let openStudio=()=>{}, waitStudio=()=>{}, popWaits=()=>false, escStudio=()=>false; // studio.js — the page asks for the popup, never draws it
const isHome = r => r==='gallery'||r==='designs'||r.startsWith('room-');
function go(h){ if(location.hash==='#'+h) render(); else location.hash=h; }
function applyLang(){ F.lang(S.lang); }
// what the store gives its pages and a page of our own has to bring: the cart's button, the other language, the way to the store
const cartCount = () => S.cart.reduce((s,c)=>s+(P(c.id)?c.qty:0),0);
function ownEnd(){
  if(F.site||S.preview) return ''; const n=cartCount();
  return `${n?`<button class="cart-fab" id="cartBtn" aria-label="${L10().cart}">${ic('cart')}<span class="count-b num">${nf(n)}</span></button>`:''}
  <div class="wrap own-end"><a href="${IBImagineBoot.SHOP}" rel="noopener">ibtekr.club</a><button class="btn btn-ghost btn-s" id="langBtn">${L10().lang}</button></div>`;
}
const crumbs = (...x) => `<nav class="crumbs" aria-label="breadcrumb"><a href="#gallery">${esc(lv(S.settings.name))}</a>${x.map(s=>`${ic('chev','flip s')}${s}`).join('')}</nav>`;

/* ================= a design's picture and card ================= */
function scene(L, {hot=false, cls='', sizes}={}){
  const items=lookItems(L), idx=id=>items.findIndex(i=>i.id===id)+1;
  if(hasImg(L)){
    const dots = hot ? Object.entries(L.hotspots||{}).filter(([id])=>items.some(i=>i.id==id||i.was==id)).map(([id,[x,y]])=>{
      const cur = items.find(i=>i.id==id||i.was==id).id;
      return `<button class="dot num" data-sf-css="left:${Number(x)}%;top:${Number(y)}%" data-dot="${cur}" data-x="${Number(x)}" data-y="${Number(y)}" aria-label="${esc(pname(P(cur)))}">${nf(idx(cur))}</button>`}).join('') : '';
    return `<div class="scene ${cls}">${picImg(smallPic(L), L.image, {alt:lv(L.title), eager:hot, ...(hot?{sizes:'(max-width:980px) 94vw, 720px'}:sizes?{sizes}:{})})}<span class="badge-p badge-ai">${ic('spark','s')}${L.imageSrc==='upload'?L10().upImg:L10().aiImg}</span>${dots}</div>`;
  }
  const h=pimg(heroOf(L),'l');
  return `<div class="scene pending ${cls}">${h?`<img src="${h}" alt="${esc(lv(L.title))}" loading="lazy" decoding="async">`:''}<span class="veil"></span><span class="badge-p">${ic('image','s')}${hot?L10().pending:L10().pendingS}</span></div>`;
}
function lookCard(L){
  const items=lookItems(L), fav=S.favs.has(L.id), id=esc(L.id);
  return `<article class="card" data-card="${id}">
    <div class="media">${scene(L)}</div>
    <button class="icon-btn fav" data-fav="${id}" aria-pressed="${fav}" aria-label="${fav?L10().savedL:L10().saveL}">${ic('heart','fillable')}</button>
    <div class="body">
      <div class="row" data-sf-css="gap:6px"><span class="tag b-green">${esc(labelOf(L))}</span></div>
      <h3><a href="#look-${id}">${esc(lv(L.title))}</a></h3>
      <div class="row between"><div class="thumbs">${items.slice(0,5).map(it=>`<img src="${pimg(it.id)}" alt="" loading="lazy" decoding="async">`).join('')}<span>${L10().pieces(nf(items.length))}</span></div><span class="xs muted">${L10().makers(makersOf(L).length)}</span></div>
      <div class="price-row"><span class="lbl">${L10().lookPrice}</span><span class="p">${money(lookTotal(L))}</span></div>
    </div></article>`;
}


/* ================= the first page: its sections (decision 28 — the words and the order are home.js's) ================= */
const tx = o => (o ? (isAr() ? o.ar : o.en||o.ar)||'' : '');
const pageSize = () => (window.innerWidth<700?8:12);
// a button of the first page and where it goes: the studio, the designs, a room, a design, or a page of the store
const GO_ICON={'studio:room':'room','studio:piece':'pin',designs:'grid'};
function homeBtn(c, cls){
  const to=c.to||'', words=esc(tx(c.text)); if(c.on===false||!words||!to) return '';
  if(to==='studio:piece'&&!S.settings.roomOpen&&!S.preview) return ''; // no pictures for shoppers now: the button is not promised
  if(to==='studio:room'||to==='studio:piece') return `<button class="btn ${cls} btn-l" data-st-start="${to.slice(7)}">${ic(GO_ICON[to])}${words}</button>`;
  const [href,icon]=to==='designs'?['#designs','grid']:to.startsWith('room:')?['#room-'+to.slice(5),'room']:to.startsWith('look:')?['#look-'+to.slice(5),'spark']:/^https:\/\/(www\.)?ibtekr\.club(\/|$)/.test(to)?[to,'store']:['',''];
  return href?`<a class="btn ${cls} btn-l" href="${esc(href)}">${ic(icon)}${words}</a>`:'';
}
const secHead = (t, extra='') => (tx(t.title)||tx(t.sub)||extra ? `<div class="sec-head"><div>${tx(t.title)?`<h2>${esc(tx(t.title))}</h2>`:''}${tx(t.sub)?`<p class="small muted">${esc(tx(t.sub))}</p>`:''}</div>${extra}</div>` : '');
// the picture of the first page: the team's choice, else the first design with one — with that design's main piece over it
function heroArt(x){
  const pic=chosenPic(x.img)||designPic(), L=pic&&pic[2], p=x.card&&L?P(heroOf(L)):null;
  if(!pic){ const f=visible()[0], h=f&&pimg(heroOf(f),'l'); return h?`<div class="hero-art"><div class="hero-pic"><img src="${h}" alt="" decoding="async"></div></div>`:''; }
  return `<div class="hero-art"><div class="hero-pic">${L?`<a href="#look-${esc(L.id)}" aria-label="${esc(lv(L.title))}">`:''}${picImg(pic[0],pic[1],{sizes:'(max-width:900px) 94vw, 560px',eager:true})}${L?'</a>':''}</div>
    ${p?`<div class="hero-card" aria-hidden="true"><img src="${pimg(p.id)}" alt=""><div><b>${esc(pname(p))}</b>${p.dims?`<span class="xs muted num">${dimTxt(p)}</span>`:''}<span class="pr">${money(p.price)}</span></div></div>`:''}</div>`;
}
// the rooms on show: the team's list, less the ones it hid here and the ones with no design yet
const homeRooms = h => roomOpts().map(o=>({v:o.v, on:(h.rooms.items.find(r=>r.v===o.v)||{}).on!==false, n:visible().filter(L=>L.room===o.v).length})).filter(r=>r.on&&r.n);
// the designs of the picked room (or all) in the picked order; the team's own order = the ones it put first, then one of every room in turn
function designList(h){
  const list=visible().filter(L=>S.filter==='all'||L.room===S.filter);
  if(S.sort==='low') return list.sort((a,b)=>lookTotal(a)-lookTotal(b));
  if(S.sort==='high') return list.sort((a,b)=>lookTotal(b)-lookTotal(a));
  if(S.sort==='pieces') return list.sort((a,b)=>b.items.length-a.items.length);
  const first=h.designs.first.map(id=>list.find(L=>L.id===id)).filter(Boolean), rest=list.filter(L=>!first.includes(L));
  if(S.filter!=='all') return first.concat(rest);
  const by=new Map(); rest.forEach(L=>{ if(!by.has(L.room)) by.set(L.room,[]); by.get(L.room).push(L); });
  const out=[]; while(out.length<rest.length) for(const g of by.values()) if(g.length) out.push(g.shift());
  return first.concat(out);
}
const savedChip = () => { const n=S.favs.size; return `<a class="chip saved-chip" href="#saved">${ic('heart','s')}${L10().saved}${n?` <b class="num">${nf(n)}</b>`:''}</a>`; };
const SECTIONS={
  hero(h){
    const t=L10(), x=h.hero, isF=S.exp==='fashion', art=heroArt(x), btns=isF?'':homeBtn(x.cta1,'btn-gold')+homeBtn(x.cta2,'btn-line');
    return `<section class="hero${art?'':' no-art'}" data-sec="hero"><div class="wrap"><div>
      ${tx(x.eyebrow)?`<span class="eyebrow">${MOTIF} ${esc(tx(x.eyebrow))}</span>`:''}
      <h1>${esc(tx(x.title)||lv(S.settings.name))}${tx(x.title2)?`<em>${esc(tx(x.title2))}</em>`:''}</h1>${tx(x.lead)?`<p class="lead">${esc(tx(x.lead))}</p>`:''}
      ${S.settings.fashion!=='hidden'?`<div class="exp-tabs" role="tablist"><button role="tab" aria-selected="${!isF}" data-exp="room">${ic('room')}${t.furnTab}</button><button role="tab" aria-selected="${isF}" data-exp="fashion">${ic('bag')}${t.fashionSoon} <span class="tag b-gold">${t.soonTag}</span></button></div>`:''}
      ${btns?`<div class="row hero-go">${btns}</div>`:''}</div>${art}</div></section>`;
  },
  tiers(h){
    const T=tiersNow(); if(!T.length) return '';
    return `<section class="wrap hsec" data-sec="tiers"><div class="tiers-strip" role="note">${tx(h.tiers.title)?`<b>${ic('tag','s')} ${esc(tx(h.tiers.title))}</b>`:''}
      <div class="tiers-chips">${T.map(t=>`<span class="tier-chip"><span class="num">${isAr()?'من':'From'} ${money(t.min)}</span><b class="num">${nf(t.pct)}٪</b></span>`).join('')}</div></div></section>`;
  },
  how(h){
    const steps=h.how.steps.filter(s=>tx(s.title)||tx(s.text)); if(!steps.length) return '';
    return `<section class="wrap hsec" data-sec="how"><div class="how">${steps.map((s,i)=>`<div><span class="n num">${nf(i+1)}</span><span><b>${esc(tx(s.title))}</b><span class="small muted">${esc(tx(s.text))}</span></span></div>`).join('')}</div></section>`;
  },
  rooms(h){
    const list=homeRooms(h); if(!list.length) return '';
    return `<section class="wrap hsec" data-sec="rooms" id="rooms">${secHead(h.rooms)}
      <div class="rooms">${list.map(r=>{ const u=roomPic(r.v); return `<a class="room" href="#room-${esc(r.v)}" ${S.filter===r.v?'aria-current="true"':''}><span class="room-p">${u?`<img src="${esc(u)}" alt="" loading="lazy" decoding="async">`:ic('room')}</span><span class="room-n"><b>${esc(roomName(r.v))}</b><span class="xs muted">${L10().designs(nf(r.n))}</span></span></a>`; }).join('')}</div></section>`;
  },
  designs(h){
    const t=L10(), all=designList(h), n=Math.min(all.length,Math.max(S.shown,pageSize())), room=S.filter==='all'?'':roomName(S.filter);
    return `<section class="wrap hsec" data-sec="designs" id="designs">${secHead(h.designs)}
      <div class="toolbar"><div class="row"><b class="num">${t.designs(nf(all.length))}</b>${S.filter==='all'?'':`<a class="chip on" href="#designs" aria-label="${esc(t.allDesigns)}">${esc(room||t.noRoom)} ${ic('close','s')}</a>`}</div>
        <div class="row">${savedChip()}<label class="row" data-sf-css="gap:6px"><span class="small muted">${ic('sort','s')} ${t.sort}</span><select class="inp-s" id="sortSel">${Object.entries(t.sorts).map(([k,v])=>`<option value="${k}" ${S.sort===k?'selected':''}>${v}</option>`).join('')}</select></label></div></div>
      ${all.length?`<div class="grid">${all.slice(0,n).map(L=>lookCard(L)).join('')}</div>${n<all.length?`<div class="see-more"><button class="btn btn-line btn-l" id="moreDesigns">${t.moreDesigns(nf(all.length-n))}</button></div>`:''}`
        :`<div class="empty box">${ic('room')}<b>${S.filter==='all'?t.noDesigns:t.noDesignsRoom}</b><div class="row"><button class="btn btn-gold" data-st-start="room">${ic('room')}${t.ctaRoom}</button>${S.filter==='all'?'':`<a class="btn btn-line" href="#designs">${t.allDesigns}</a>`}</div></div>`}</section>`;
  },
};
function bannerSec(b){
  if(!b) return ''; const pic=chosenPic(b.img);
  return `<section class="wrap hsec" data-sec="banner:${esc(b.id)}"><div class="ban ban-${esc(b.tone)}${pic?'':' no-pic'}"><div class="ban-t"><h2>${esc(tx(b.title))}</h2>${tx(b.text)?`<p>${esc(tx(b.text))}</p>`:''}${homeBtn({text:b.cta,to:b.to},b.tone==='green'?'btn-gold':'btn-green')}</div>
    ${pic?`<div class="ban-p">${picImg(pic[0],pic[1],{sizes:'(max-width:760px) 94vw, 560px'})}</div>`:''}</div></section>`;
}
const fashionSoon = () => { const t=L10(); return `<section class="wrap hsec" data-sec="fashion"><div class="box soonpanel"><span class="tag b-gold">${t.soonTag}</span><h2>${t.fsTitle}</h2><p class="lead">${t.fsLead}</p>
  <ol>${t.fsSteps.map(s=>`<li>${s}</li>`).join('')}</ol><button class="btn btn-gold" id="notifyMe">${ic('heart','s')}${t.notify}</button></div></section>`; };
const drawSec = (h,k) => k.startsWith('banner:') ? bannerSec(h.banners.find(b=>'banner:'+b.id===k)) : SECTIONS[k] ? SECTIONS[k](h) : '';
function renderGallery(){
  const h=IBImagineHome.of(S.home); if(S.settings.fashion==='hidden') S.exp='room';
  app.innerHTML=(S.exp==='fashion' ? SECTIONS.hero(h)+fashionSoon() : h.order.filter(k=>!h.off.includes(k)).map(k=>drawSec(h,k)).join(''))+ownEnd();
}
// one section drawn again in its place (the rest of the page stays as it is)
function redrawSec(k){ const el=F.q(`[data-sec="${k}"]`); if(!el) return false; el.outerHTML=drawSec(IBImagineHome.of(S.home),k); return true; }

function renderSaved(){
  const list=S.looks.filter(l=>S.favs.has(l.id)&&isPub(l)), mine=myDesigns(), t=L10(); if(mine.length) ensureShelf();
  app.innerHTML=`<div class="wrap page">${crumbs(`<span>${t.saved}</span>`)}
   ${mine.length||!list.length?`<section class="section"><div class="sec-head"><h2>${t.myDesigns} <span class="muted num small">(${nf(mine.length)})</span></h2></div>${mine.length?`<div class="grid">${mine.map((d,i)=>myCard(d,i)).join('')}</div>`:`<div class="empty box">${ic('room')}<p class="small">${t.noMy}</p><button class="btn btn-gold" data-st-start="room">${ic('room')}${t.ctaRoom}</button></div>`}</section>`:''}
   <section class="section"><div class="sec-head"><h2>${t.saved} <span class="muted num small">(${nf(list.length)})</span></h2></div>
   ${list.length?`<div class="grid">${list.map(L=>lookCard(L)).join('')}</div>`:`<div class="empty box">${ic('heart')}<b>${t.savedEmpty}</b><p class="small">${t.savedEmptyS}</p><a class="btn btn-line" href="#designs">${t.allDesigns}</a></div>`}</section></div>`+ownEnd();
}

const PROFILE={boho:{ar:'بتحب الخامات الطبيعية والشغل اليدوي الواضح: مكرمية وخوص وألوان دافية، والمكان عندك لازم يبقى مريح ومليان حكايات.',en:'You love natural materials and visible handwork: macrame, rattan and warm tones. Your space should feel cosy and full of stories.'},
 natural:{ar:'بترتاح للخشب والبامبو والخيزران والضوء الطبيعي. ألوان هادية وقطع بسيطة متينة.',en:'Wood, bamboo, rattan and daylight put you at ease. Calm colours and simple, sturdy pieces.'},
 modern:{ar:'بتحب الخطوط النضيفة والمساحات المفتوحة مع لمسة يدوية واحدة تعمل فرق.',en:'Clean lines and open space, with one handmade touch that makes the difference.'},
 minimal:{ar:'أقل قطع بأحسن جودة. ألوان فاتحة وهدوء في كل ركن.',en:'Fewer, better pieces. Light colours and calm in every corner.'},
 rustic:{ar:'دفا الريف: خشب خام، صوف، وقطع شايلة روح المكان.',en:'Countryside warmth: raw wood, wool and pieces with character.'},
 heritage:{ar:'بتحب الروح المصرية: بردي ونحاس وتطريز وخامات من أرضنا.',en:'You love the Egyptian spirit: papyrus, brass, embroidery and local materials.'},
 classic:{ar:'أناقة مش بتقدم: تفاصيل محسوبة وقطع تعيش سنين.',en:'Timeless elegance: considered details and pieces that last.'},
 modest:{ar:'ستايل محتشم وأنيق، بقطع واسعة وتفاصيل تطريز هادية.',en:'Modest and elegant, with flowing cuts and quiet embroidery.'},
 casual:{ar:'عملي ومريح لليوم كله، مع قطعة هاند ميد تميّزك.',en:'Practical and comfortable all day, with one handmade piece that stands out.'},
 bold:{ar:'بتحب الألوان والقطع اللي بتلفت النظر، والهاند ميد عندك هو البطل.',en:'You love colour and statement pieces; handmade is the hero.'}};

/* ================= sheets ================= */
let onLayerClose=null; // someone waits for what the sheet is asked (the colour picker — site-cart.js)
const closeLayer = () => { layer.innerHTML=''; delete layer.dataset.look; const f=onLayerClose; onLayerClose=null; if(f) f(); };
// a sheet over the page: the keyboard starts inside it (Esc closes it — the key listener below)
function openLayer(html){ layer.innerHTML=html; const d=layer.querySelector('[role=dialog],[role=alertdialog]'); if(d){ d.tabIndex=-1; d.focus({preventScroll:true}); } }
const sheetHead = (id, title, sub) => `<div class="sheet-head"><div class="row between"><div><h2 id="${id}">${title}</h2>${sub?`<p class="small muted">${sub}</p>`:''}</div><button class="icon-btn" data-close aria-label="${isAr()?'اقفل':'Close'}">${ic('close')}</button></div></div>`;

/* ================= look page ================= */
function selFor(L){ if(!S.sel[L.id]){ S.sel[L.id]={}; } const sel=S.sel[L.id]; lookItems(L).forEach(it=>{ if(!sel[it.id]) sel[it.id]={on:!isOOS(it.id), qty:it.qty} }); return sel; }
const pickedOf = L => { const sel=selFor(L); return lookItems(L).filter(it=>sel[it.id].on&&!isOOS(it.id)).map(it=>({id:it.id,qty:sel[it.id].qty,opts:!!P(it.id).opts})); };
const totalOf = its => ({sub:its.reduce((s,it)=>s+P(it.id).price*it.qty,0), n:its.reduce((s,it)=>s+it.qty,0)});
const GROUPS=['furniture','lighting','textiles','decor','clothes','bags','accessories'];
function lookPanel(L){
  const items=lookItems(L), sel=selFor(L), groups={}; items.forEach(it=>{ const g=GROUPS.includes(P(it.id).group)?P(it.id).group:'decor'; (groups[g]=groups[g]||[]).push(it) });
  return `<div class="panel-h"><h2>${L10().inLook(nf(items.length))}</h2><button class="btn btn-ghost btn-s" id="selAll">${L10().selectAll}</button></div>
    ${GROUPS.filter(g=>groups[g]).map(g=>`<div class="grp"><h3>${L10().groups[g]}</h3>${groups[g].map(it=>itemRow(L,it,sel,items.indexOf(it)+1)).join('')}</div>`).join('')}
    <div class="sum" id="sum">${sumHTML(L,totalOf(pickedOf(L)))}</div>`;
}
const stickyBuy = (sub, n, attr) => `<div class="sticky-buy"><div><div class="xs muted">${L10().total}</div><b>${money(sub)}</b></div><button class="btn btn-gold btn-l" ${attr} ${n?'':'disabled'}>${ic('cart')}${L10().addN(nf(n))}</button></div>`;
function renderLook(id){
  const L=lookById(id); if(!L){ go('gallery'); return }
  const items=lookItems(L), fav=S.favs.has(L.id), tt=totalOf(pickedOf(L)), t=L10();
  const sim=visible().filter(x=>x.id!==L.id).map(x=>({x,s:(x.room===L.room?3:0)+(x.styles||[]).filter(v=>(L.styles||[]).includes(v)).length})).sort((a,b)=>b.s-a.s).slice(0,4).map(o=>o.x);
  app.innerHTML=`<div class="wrap page has-sticky">
    ${crumbs(`<a href="#room-${esc(L.room)}">${esc(labelOf(L))}</a>`,`<span>${esc(lv(L.title))}</span>`)}
    <div class="look">
      <div class="stack">
        <div class="rel" id="sceneWrap">${scene(L,{hot:true})}</div>
        <div><div class="row between"><span class="lbl">${t.inPhoto}</span>${hasImg(L)&&Object.keys(L.hotspots||{}).length?`<span class="xs muted">${ic('pin','s')} ${t.tapDot}</span>`:''}</div>
          <div class="strip">${items.map((it,k)=>`<button data-jump="${it.id}" aria-label="${esc(pname(P(it.id)))}"><img src="${pimg(it.id)}" alt="" loading="lazy" decoding="async"><span class="n num">${nf(k+1)}</span></button>`).join('')}</div></div>
        <div class="row between look-t">
          <div><span class="tag b-green">${esc(labelOf(L))}</span><h1>${esc(lv(L.title))}</h1></div>
          <div class="row"><button class="icon-btn" data-fav="${esc(L.id)}" aria-pressed="${fav}" aria-label="${fav?t.savedL:t.saveL}">${ic('heart','fillable')}</button>
            <button class="btn btn-line" id="copyLink">${ic('copy')}${t.copy}</button>
            <a class="btn btn-line" href="https://wa.me/?text=${encodeURIComponent(lv(L.title)+' '+pageUrl('look-'+L.id))}" target="_blank" rel="noopener">${ic('share')}${t.share}</a></div></div>
        ${lv(L.desc)?`<p class="desc">${esc(lv(L.desc))}</p>`:''}
        <p class="note">${ic('info')}<span><b>${t.note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p>
      </div>
      <aside class="panel" aria-label="${t.inLook(items.length)}">${lookPanel(L)}</aside>
    </div>
    <section class="section"><div class="sec-head"><div><h2>${t.makersT}</h2><p class="small muted">${t.makersS}</p></div></div>
      <div class="makers">${makersOf(L).filter(Boolean).map(m=>{const its=items.filter(it=>P(it.id).maker===m);
        return `<div class="maker"><div class="row" data-sf-css="flex-wrap:nowrap"><span class="av">${esc(m.trim()[0].toUpperCase())}</span><div><b class="ltr" data-sf-css="display:block">${esc(m)}</b><span class="small muted">${t.hereN(nf(its.length))}</span></div></div>
        <div class="ths">${its.slice(0,5).map(it=>`<img src="${pimg(it.id)}" alt="${esc(pname(P(it.id)))}" loading="lazy" decoding="async">`).join('')}</div></div>`}).join('')}</div></section>
    ${sim.length?`<section class="section"><div class="sec-head"><h2>${t.similar}</h2></div><div class="row-scroll">${sim.map(x=>lookCard(x)).join('')}</div></section>`:''}
  </div>${stickyBuy(tt.sub,tt.n,'data-addlook')}`+ownEnd();
}
// a tick, a quantity: the list and the totals only — the picture stays
function redrawPanel(L){ const a=F.q('aside.panel'), b=F.q('.sticky-buy'), tt=totalOf(pickedOf(L)); if(!a||!b) return render(); a.innerHTML=lookPanel(L); b.outerHTML=stickyBuy(tt.sub,tt.n,'data-addlook'); }
const waLink = text => `https://wa.me/${String(S.settings.whatsapp||'').replace(/\D/g,'')}?text=${encodeURIComponent(text)}`;
function sumHTML(L,tt){
  const items=pickedOf(L), text=(isAr()?`أهلاً، عايز أطلب تصميم «${lv(L.title)}» من تخيّل مع ابتكر:\n`:`Hi, I'd like to order the "${lv(L.title)}" design from Imagine with Ibtekr:\n`)+items.map(it=>`- ${pname(P(it.id))} ×${it.qty}`).join('\n')+'\n'+pageUrl('look-'+L.id);
  return `<div class="ln"><span>${L10().subtotal} (<span class="num">${nf(tt.n)}</span>)</span><span>${money(tt.sub)}</span></div>
    ${tierHint(tt.sub)}
    <div class="ln tot"><span>${L10().total}</span><span>${money(tt.sub)}</span></div>
    <div class="btns"><a class="wa" href="${waLink(text)}" target="_blank" rel="noopener">${ic('wa')}${L10().waOrder}</a>
      <button class="btn btn-gold" data-addlook ${tt.n?'':'disabled'}>${ic('cart')}${L10().addN(nf(tt.n))}</button></div>
    <div class="hint">${ic('store','s')} <span>${L10().shipNote(nf(makersOf(L).length))}</span></div>
    <div class="hint">${L10().waNum}: <span class="ltr">+${esc(String(S.settings.whatsapp||'').replace(/\D/g,''))}</span></div>`;
}
function itemRow(L,it,sel,n){
  const p=P(it.id), s=sel[it.id], oos=isOOS(it.id), alt=oos&&S.settings.oos==='alt'?altOf(L,it.id):null;
  return `<div class="item ${oos?'oos':''}" id="row-${it.id}">
    <label class="ckw"><input type="checkbox" class="ck" data-ck="${it.id}" ${s.on&&!oos?'checked':''} ${oos?'disabled':''} aria-label="${esc(pname(p))}"></label>
    <div class="th"><img src="${pimg(it.id)}" alt="" loading="lazy" decoding="async"><span class="n num">${nf(n)}</span></div>
    <div><div class="nm"><a href="${esc(purl(p))}" target="_blank" rel="noopener">${esc(pname(p))}</a></div>
      ${p.maker?`<div class="mk">${ic('store','s')} <span>${L10().by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>`:''}${optLine(p)}
      <div class="bot">${oos?`<span class="tag b-err">${L10().oos}</span>`:`<span class="pr">${priceOf(p)}${p.regular?`<s>${money(p.regular)}</s>`:''}</span>`}
        <span class="row" data-sf-css="gap:8px">${oos?'':`<button class="swap" data-swap="${it.id}">${ic('swap','s')}${L10().swap}</button><span class="qty" role="group" aria-label="${L10().qtyL}"><button data-dq="${it.id}" data-d="-1" aria-label="−">${ic('minus','s')}</button><span class="num">${nf(s.qty)}</span><button data-dq="${it.id}" data-d="1" aria-label="+">${ic('plus','s')}</button></span>`}</span></div>
      ${it.was?`<div class="mk" data-sf-css="color:var(--ok);margin-top:4px">${ic('check','s')} ${L10().replaced}</div>`:''}</div>
    ${alt?`<div class="alt"><img src="${pimg(alt.id)}" alt=""><div><b>${L10().altSug}</b>${esc(pname(alt))} · ${money(alt.price)}</div><button class="btn btn-line btn-s" data-rep="${it.was||it.id}" data-to="${alt.id}">${L10().replace}</button></div>`:''}
  </div>`;
}
function openSwap(L, pid){
  const cur=P(pid), t=L10(), alts=onSale().filter(p=>p.cat&&p.cat===cur.cat&&p.id!==pid).slice(0,8);
  openLayer(`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swt">${sheetHead('swt',t.swapTitle,t.swapSub+(node(cur.cat)?' · '+esc(lv(node(cur.cat))):''))}
   <div class="sheet-body"><div class="alts"><button aria-pressed="true" disabled><img src="${pimg(pid)}" alt=""><span><b>${esc(pname(cur))}</b><span class="mk ltr">${esc(cur.maker)}</span></span><span class="tag b-green">${t.current}</span></button>
   ${alts.map(a=>altRow(a,cur,`data-pickalt="${a.id}" data-from="${pid}"`)).join('')||`<p class="small muted">${t.noAlts}</p>`}</div></div></div></div>`);
  layer.dataset.look=L.id;
}
function altRow(a, cur, attr){ const d=a.price-cur.price; return `<button ${attr}><img src="${pimg(a.id)}" alt="" loading="lazy"><span><b>${esc(pname(a))}</b><span class="mk ltr">${esc(a.maker)}</span>${a.dims?`<span class="size-t">${dimTxt(a)}</span>`:''}<span class="pr">${money(a.price)}</span></span><span class="diff ${d>0?'up':'down'} num">${d>0?'+':'−'}${nf(Math.abs(d))}</span></button>`; }
const closePops = () => { F.qa('.scene .pop').forEach(p=>p.remove()); F.qa('.dot.on').forEach(d=>d.classList.remove('on')); };
function showPop(btn){
  closePops();
  const L=lookById(route().slice(5)), pid=+btn.dataset.dot, p=P(pid), sel=selFor(L), x=+btn.dataset.x, y=+btn.dataset.y;
  const body=`<div class="top"><img src="${pimg(pid)}" alt=""><div><b>${esc(pname(p))}</b><span class="mk ltr">${esc(p.maker)}</span><div class="pr">${money(p.price)}</div></div></div>
    <div class="row"><label class="switch small"><input type="checkbox" data-ck="${pid}" ${sel[pid]?.on?'checked':''}> ${L10().inSel}</label><a class="small" href="${esc(purl(p))}" target="_blank" rel="noopener" data-sf-css="margin-inline-start:auto">${L10().viewP}</a></div>`;
  if(window.innerWidth<640){ openLayer(`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(pname(p))}"><div class="sheet-body pop in-sheet">${body}<button class="btn btn-line" data-close>${isAr()?'تمام':'Done'}</button></div></div></div>`); return }
  btn.classList.add('on');
  const el=document.createElement('div'); el.className='pop'; el.setAttribute('role','dialog'); el.setAttribute('aria-label',pname(p));
  el.style.left=`clamp(8px, calc(${x}% - 120px), calc(100% - 248px))`; el.style[y>55?'bottom':'top']=y>55?`calc(${100-y}% + 22px)`:`calc(${y}% + 22px)`;
  el.innerHTML=body; btn.closest('.scene').appendChild(el);
}

/* ================= cart (a page of our own — inside the store its own cart takes over: site-cart.js) ================= */
function addToCart(items, lookId){ items.forEach(({id,qty})=>{ const ex=S.cart.find(c=>c.id===id&&c.look===lookId); if(ex) ex.qty+=qty; else S.cart.push({id,qty,look:lookId||null}) }); persist(); }
// every «أضف للعربة» on the page: the pieces [{ id, qty }], the design they come from, the button that was pressed, and `quiet` — the popup
// says what happened itself (no word over it, no side cart). Answers { n, ids, sum, failed } — what went in, and the names that did not.
let buy = async (all, lookId, btn, quiet) => {
  const items=all.filter(it=>!P(it.id).opts), left=all.filter(it=>P(it.id).opts); // a colour or a size is picked on the store itself
  const names=left.map(it=>pname(P(it.id))), out={n:items.reduce((s,i)=>s+i.qty,0), ids:items.map(i=>i.id), sum:items.reduce((s,i)=>s+P(i.id).price*i.qty,0), failed:names};
  if(left.length&&(!quiet||!items.length)) toast(L10().optsOwn(names.join('، ')), 7000);
  if(!items.length) return out; addToCart(items, lookId||null); if(!left.length&&!quiet) toast(out.n===1?L10().addedOne:L10().added(nf(out.n)));
  const b=F.id('cartBtn'); if(b) b.querySelector('.count-b').textContent=nf(cartCount()); else { const e=F.q('.own-end'); if(e) e.insertAdjacentHTML('beforebegin',ownEnd().split('<div class="wrap own-end">')[0]); }
  return out;
};
let openCart = () => renderCart();
// something on the screen can be bought: the store's cart gets ready for it (site-cart.js — nothing to get ready on a page of our own)
let warmUp = () => {};
// the cart's one discount (decision 16 — صفوت «رقم ٣»): the highest fixed value its total reaches (the site's coupon imagine-<min>)
function cartDiscount(){
  let sub=0; S.cart.forEach(c=>{ if(P(c.id)&&!P(c.id).oos) sub+=P(c.id).price*c.qty; });
  const T=tiersNow(), i=cartTierAt(sub); if(i<0) return null;
  return {tier:T[i], pct:T[i].pct, disc:sub*T[i].pct/100};
}
function renderCart(){
  const items=S.cart.filter(c=>P(c.id)), sub=items.reduce((s,c)=>s+P(c.id).price*c.qty,0), d=cartDiscount(), off=d?d.disc:0;
  openLayer(`<div class="scrim" data-close-scrim data-sf-css="place-items:stretch"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="ct">
   <div class="hd"><h2 id="ct">${L10().cart} <span class="muted num">(${nf(items.reduce((s,c)=>s+c.qty,0))})</span></h2><button class="icon-btn" data-close aria-label="${isAr()?'اقفل':'Close'}">${ic('close')}</button></div>
   <div class="bd">${items.length?items.map(c=>{const p=P(c.id),L=c.look&&lookById(c.look),i=S.cart.indexOf(c);return `<div class="ci"><img src="${pimg(c.id)}" alt=""><div><div class="nm">${esc(pname(p))}</div><div class="xs muted">${L?`${ic('spark','s')} ${esc(lv(L.title))} · `:''}<span class="num">×${nf(c.qty)}</span></div><div class="small pr">${money(p.price*c.qty)}</div></div><button class="btn btn-ghost btn-s" data-rm="${i}">${L10().remove}</button></div>`}).join(''):`<div class="empty">${ic('cart')}<b>${L10().cartEmpty}</b><p class="small">${L10().cartEmptyS}</p></div>`}</div>
   ${items.length?`<div class="ft"><div class="ln row between"><span>${L10().subtotal}</span><span>${money(sub)}</span></div>${off?`<div class="row between" data-sf-css="color:var(--ok);font-weight:700"><span>${isAr()?`خصم السلة ${nf(d.pct)}٪`:`Cart discount ${nf(d.pct)}%`}</span><span>− ${money(off)}</span></div>`:''}${tierHint(sub,true)}<div class="row between ft-t"><span>${L10().total}</span><span>${money(sub-off)}</span></div><button class="btn btn-gold btn-l" id="checkout">${L10().checkout}</button></div>`:''}
  </aside>`);
}
let toastT; function toast(msg, ms){ const el=F.id('toast'); clearTimeout(toastT); el.textContent=msg; el.hidden=false; toastT=setTimeout(()=>{ el.hidden=true; }, ms||2800); }

/* ================= render and the page's own addresses (decision 27) ================= */
function render(){
  if(!S.data||F.pop) return; // the popup alone over a page of the store: nothing of ours to draw under it
  applyLang(); F.title(lv(S.settings.name)); const r=route();
  if(r.startsWith('look-')) renderLook(r.slice(5));
  else if(r==='saved') renderSaved();
  else { S.filter=r.startsWith('room-')?r.slice(5):'all'; renderGallery(); }
  F.bars();
}
// where the eye lands after a move: a room's (or all) designs, the first page where it was left, anything else at its start
function land(r, was){
  if(r==='designs'||r.startsWith('room-')) return F.to(F.id('designs')||F.id('rooms'));
  if(r==='gallery'&&was&&!isHome(was)&&S.homeY!=null) return F.back(S.homeY);
  F.top();
}
let at=route();
window.addEventListener('scroll', ()=>{ if(isHome(at)&&isHome(route())) S.homeY=F.y(); }, {passive:true});
// an address of the popup's: the page keeps the one it had
function popLink(old){ const k=popOf((location.hash||'').slice(1)); if(!k) return false; if(!S.data) return true; /* pressed while the page is still coming: it opens with it */ history.replaceState(history.state,'',location.pathname+location.search+(old?'#'+old:'')); openStudio(k); return true; }
if(!F.pop) window.addEventListener('hashchange', e=>{ // the popup alone has no page to move: its links are the loader's (site-buttons.js)
  if(popLink((String(e.oldURL||'').split('#')[1]||''))) return;
  const was=at; at=route(); if(at===was||!S.data) return; closeLayer(); S.shown=0;
  // from room to room on the first page: its two sections change, the rest stays under the eye
  if(isHome(at)&&isHome(was)&&S.exp!=='fashion'&&F.q('[data-sec="designs"]')){ S.filter=at.startsWith('room-')?at.slice(5):'all'; redrawSec('rooms'); redrawSec('designs'); if(at!=='gallery') F.to(F.id('designs'),true); }
  else { render(); land(at, was); }
  IBImagineBoot.route();
});

/* ================= events ================= */
F.on('click', e=>{
  if(!e.target.closest('.menu,[data-menu]')) F.qa('.menu').forEach(m=>m.remove());
  if(!e.target.closest('.pop,.dot')) closePops();
  if(e.target.matches('[data-close-scrim]')){ closeLayer(); return }
  const t=e.target.closest('button,a'); if(!t) return; const d=t.dataset;
  if(d.stStart){ openStudio(d.stStart); return }
  if(d.myopen!==undefined){ const it=myDesigns()[+d.myopen]; if(it) openStudio('room',{saved:it}); return }
  if(d.mydel!==undefined){ const list=myDesigns(); list.splice(+d.mydel,1); saveMy(list); renderSaved(); return }
  if(t.id==='notifyMe'){ toast(L10().notified, 5000); return }
  // a link of ours to where we already are (a room picked twice) moves the page there again
  const h=t.tagName==='A'&&t.getAttribute('href'); if(h&&h[0]==='#'&&h===location.hash){ e.preventDefault(); land(route()); return }
  if(t.id==='langBtn'){ S.lang=isAr()?'en':'ar'; byLang(); persist(); render(); return }
  if('close' in d){ closeLayer(); return }
  if(d.exp){ S.exp=d.exp; render(); return }
  if(t.id==='moreDesigns'){ S.shown=Math.max(S.shown,pageSize())+pageSize(); redrawSec('designs'); return }
  if(d.fav){ e.preventDefault(); const on=!S.favs.has(d.fav); if(on) S.favs.add(d.fav); else S.favs.delete(d.fav); persist(); toast(on?L10().savedL:L10().unsaved);
    if(route()==='saved'){ render(); return }
    F.qa('[data-fav]').filter(b=>b.dataset.fav===d.fav).forEach(b=>{ b.setAttribute('aria-pressed',on); b.setAttribute('aria-label',on?L10().savedL:L10().saveL); }); const c=F.q('.saved-chip'); if(c) c.outerHTML=savedChip(); return }
  if(t.id==='cartBtn'){ renderCart(); return }
  if(d.rm!==undefined){ S.cart.splice(+d.rm,1); persist(); render(); renderCart(); return }
  // look page
  if(route().startsWith('look-')){
    const L=lookById(route().slice(5)); if(!L) return; const sel=selFor(L);
    if(d.dot){ showPop(t); return }
    if(d.jump){ const row=F.id('row-'+d.jump); row?.scrollIntoView({behavior:'smooth',block:'center'}); row?.classList.add('lit'); setTimeout(()=>row?.classList.remove('lit'),1600); return }
    if(t.id==='selAll'){ lookItems(L).forEach(it=>{ if(!isOOS(it.id)) sel[it.id].on=true }); redrawPanel(L); return }
    if(d.dq){ const s=sel[d.dq]; s.qty=Math.max(1,Math.min(99,s.qty+ +d.d)); redrawPanel(L); return }
    if(d.swap){ openSwap(L,+d.swap); return }
    if(d.rep){ S.replaced[L.id]={...(S.replaced[L.id]||{}),[+d.rep]:+d.to}; persist(); toast(L10().replaced); render(); return }
    if(d.pickalt){ const from=+d.from, orig=(lookItems(L).find(i=>i.id===from)||{}).was||from; S.replaced[L.id]={...(S.replaced[L.id]||{}),[orig]:+d.pickalt}; persist(); closeLayer(); toast(L10().replaced); render(); return }
    if('addlook' in d){ buy(pickedOf(L),L.id,t); return }
    if(t.id==='copyLink'){ const u=pageUrl('look-'+L.id); F.copy(u).then(ok=>toast(ok?L10().copied:u, ok?0:9000)); return }
  }
});
// a control pressed from the keyboard keeps its place when the page draws itself again
const placeOf = el => { if(el.id) return '#'+CSS.escape(el.id); const a=[...el.attributes].find(x=>x.name.startsWith('data-')); return a ? `[${a.name}="${CSS.escape(a.value)}"]` : ''; };
F.on('click', e=>{ if(e.detail!==0) return; const t=e.target.closest('button,input,select'), k=t&&placeOf(t); if(k) setTimeout(()=>{ if(t.isConnected) return; const b=F.q(k); if(b) b.focus({preventScroll:true}); },0); }, true);
// wherever the keyboard is: one press closes one thing — a sheet first, then the popup under it
document.addEventListener('keydown', e=>{ if(e.key!=='Escape') return; if(layer.innerHTML) closeLayer(); else if(escStudio()) return; closePops(); F.qa('.menu').forEach(m=>m.remove()); });
F.on('change', e=>{
  const t=e.target, d=t.dataset;
  if(d.ck){ const L=lookById(route().slice(5)); if(!L) return; selFor(L)[d.ck].on=t.checked; redrawPanel(L); return }
  if(t.id==='sortSel'){ S.sort=t.value; S.shown=0; redrawSec('designs'); return }
});

/* ================== the studio's engine ==================
   (its screens and their words are the popup's — studio.js; here: what picks the pieces and draws a room, for the page and the panel too) */
Object.assign(T.ar,{
  furnTab:'الأثاث', fashionSoon:'الفاشون', soonTag:'قريبًا', ctaRoom:'ابني أوضتك',
  fsTitle:'الفاشون جاي قريب', fsLead:'هتقدر تجرّب لوكات هاند ميد كاملة على شكل قريب منك قبل ما تشتري.',
  fsSteps:['تختار شكل افتراضي: الطول والعرض والوزن ولون البشرة والشعر','أو ترفع صورتك الحقيقية وهي اللي تتستخدم في الموكاب','تختار الستايل: فورمال أو سيمي فورمال أو كاجوال','ونطلّعلك اللوك المناسب لمقاساتك وتشتريه كله'],
  notify:'الفاشون يهمّني', notified:'شكرًا، وصلنا إنه يهمّك. تابعنا على ابتكر وهتعرف أول ما يتوفر.',
  sizeCls:{S:'أوضة صغيرة',M:'أوضة متوسطة',L:'أوضة كبيرة'}, virtualRoom:'أوضة افتراضية', yourRoom:'صورة أوضتك',
  resTitle:(r,s)=>`${r} · ${s}`,
  secs:{furniture:'عفش',rugs:'سجاد',cushions:'كوشنز',lighting:'إضاءة',decor:'ديكور'}
});
Object.assign(T.en,{
  furnTab:'Furniture', fashionSoon:'Fashion', soonTag:'Soon', ctaRoom:'Build your room',
  fsTitle:'Fashion is coming soon', fsLead:'You’ll be able to try complete handmade looks on a figure close to yours before you buy.',
  fsSteps:['Choose a virtual figure: height, width, weight, skin tone and hair','Or upload your real photo to use in the mock-up','Pick a style: formal, semi-formal or casual','Get the look that fits your measurements and buy it all'],
  notify:'I want this', notified:'Thanks, we’ve counted your interest. Follow Ibtekr to know when it’s live.',
  sizeCls:{S:'Small room',M:'Medium room',L:'Large room'}, virtualRoom:'Virtual room', yourRoom:'Your room photo',
  resTitle:(r,s)=>`${r} · ${s}`,
  secs:{furniture:'Furniture',rugs:'Rugs',cushions:'Cushions',lighting:'Lighting',decor:'Decor'}
});

const CH=[4106,4105,4665], FL=[4112,4110,4109,4111], WL=[4748,4750], LS=[4744];
const RUG=[4041,4043,4042,4742,3855,3853], MAT=[4038,4040], CUSH=[5307,5309,5311,5313];
const WALLDEC=[3621,4049,3856,3623,3624,3622,3620,3744,5305,4762,3666,4062,4282,4296], OBJ=[4293,4292,240,270,239];
const R=(k,sec,cats,o={})=>Object.assign({k,sec,cats},o);
const ROLES0 = {
 living:{furn:[R('sofa','furniture',[4482],{main:1,ex:'outdoor|chair'}),R('coffee','furniture',[5015]),R('arm','furniture',[5298,5033,5035,5078],{ex:'outdoor|relaxation'}),R('side','furniture',[5018])], rug:R('rug','rugs',RUG), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('chand','lighting',CH,{ceil:1}),R('lamp','lighting',FL)], decor:[R('wall','decor',WALLDEC),R('obj','decor',OBJ)]},
 bedroom:{furn:[R('bed','furniture',[5301],{main:1,bed:1}),R('night','furniture',[4596]),R('ward','furniture',[4624]),R('dress','furniture',[5017])], rug:R('rug','rugs',RUG), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('chand','lighting',CH,{ceil:1}),R('lamp','lighting',WL.concat(LS))], decor:[R('wall','decor',WALLDEC),R('obj','decor',[240,4293,270])]},
 dining:{furn:[R('set','furniture',[5024],{main:1}),R('store','furniture',[4479,5049]),R('side','furniture',[5018]),R('chairs','furniture',[5039])], rug:R('rug','rugs',RUG), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('chand','lighting',CH,{ceil:1}),R('lamp','lighting',WL)], decor:[R('wall','decor',WALLDEC),R('obj','decor',[240,270,4293])]},
 outdoor:{furn:[R('set','furniture',[5027],{main:1}),R('swing','furniture',[242,3687]),R('otable','furniture',[4753]),R('arm','furniture',[5035,5298])], rug:R('rug','rugs',[3853].concat(RUG)), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('lamp','lighting',FL),R('chand','lighting',[4106],{ceil:1})], decor:[R('wall','decor',[270,3620]),R('obj','decor',[270,4293])]},
 kids:{furn:[R('crib','furniture',[5302],{main:1}),R('kchair','furniture',[5037]),R('store','furniture',[4272,4274,4306]),R('pouf','furniture',[5031])], rug:R('rug','rugs',RUG), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('lamp','lighting',LS.concat(WL)),R('chand','lighting',CH,{ceil:1})], decor:[R('wall','decor',[3621,4049,3620,3856]),R('obj','decor',[270,239])]},
 entry:{furn:[R('console','furniture',[4752],{main:1}),R('pouf','furniture',[5031]),R('store','furniture',[4497,4479]),R('side','furniture',[5018])], rug:R('rug','rugs',MAT.concat(RUG)), cush:R('cush','cushions',CUSH,{qty:1}), light:[R('lamp','lighting',WL),R('chand','lighting',CH,{ceil:1})], decor:[R('wall','decor',[240].concat(WALLDEC)),R('obj','decor',[270,4293])]}
};
const RULES0 = {smallMax:12, medMax:20, clear:60, maxPct:40, chF:8.3,
  counts:{S:{furniture:2,rugs:1,cushions:1,lighting:1,decor:1}, M:{furniture:3,rugs:1,cushions:1,lighting:1,decor:2}, L:{furniture:4,rugs:1,cushions:2,lighting:2,decor:2}}};
const STYLES = [
  {v:'boho',ar:'بوهيمي',en:'Boho',img:133025},{v:'natural',ar:'طبيعي / بامبو',en:'Natural / bamboo',img:164477},{v:'modern',ar:'حديث',en:'Modern',img:165226},{v:'minimal',ar:'بسيط',en:'Minimal',img:160272},
  {v:'rustic',ar:'ريفي',en:'Rustic',img:179213},{v:'heritage',ar:'مصري تراثي',en:'Egyptian heritage',img:143715},{v:'classic',ar:'كلاسيكي',en:'Classic',img:164479}];
const STYLE_NEAR={boho:['natural','rustic'],natural:['boho','rustic','minimal'],modern:['minimal'],minimal:['modern','natural'],rustic:['natural','boho','classic'],heritage:['classic','boho'],classic:['heritage','rustic']};
const STYLE_MAT={boho:['rattan','fiber'],natural:['rattan','wood'],modern:['metal','wood'],minimal:['wood','metal'],rustic:['wood','rattan'],heritage:['wood','fiber'],classic:['wood']};
const PAL0 = {
 boho:[{id:'b1',ar:'ترابي دافي',en:'Warm earth',sw:['#EAD9BF','#B9835A','#7A4E2D'],tags:['beige','natural','brown','terracotta','multicolor']},{id:'b2',ar:'عسلي وتيراكوتا',en:'Honey & terracotta',sw:['#F2D3A0','#D08A4E','#9C4A2A'],tags:['orange','terracotta','natural wood','multicolor','yellow']},{id:'b3',ar:'أخضر زيتي وأوف وايت',en:'Olive & off-white',sw:['#F3EEE3','#A7B08A','#5E6B45'],tags:['green','off white','natural','beige']}],
 natural:[{id:'n1',ar:'خشب فاتح وبيج',en:'Light wood & beige',sw:['#F4ECDD','#D9BE95','#A9825A'],tags:['natural wood','beige','off white','natural']},{id:'n2',ar:'بامبو وأخضر',en:'Bamboo & green',sw:['#EFE8D6','#C7AE7A','#6E8B5A'],tags:['natural','green','beige']},{id:'n3',ar:'رملي هادي',en:'Calm sand',sw:['#F7F1E6','#E3D3B8','#BFA986'],tags:['beige','natural','white','off white']}],
 modern:[{id:'m1',ar:'أوف وايت وأسود',en:'Off-white & black',sw:['#F6F3EE','#BDB7AE','#262423'],tags:['off white','black','white']},{id:'m2',ar:'رمادي وخشب',en:'Grey & wood',sw:['#E7E6E2','#9B9893','#B0895E'],tags:['gray','natural wood','black']},{id:'m3',ar:'بيج وذهبي',en:'Beige & gold',sw:['#F2E9DA','#D8C3A0','#B8954A'],tags:['beige','gold','off white']}],
 minimal:[{id:'i1',ar:'أبيض وبيج',en:'White & beige',sw:['#FFFFFF','#F1EADF','#D8CCB8'],tags:['white','off white','beige']},{id:'i2',ar:'رمادي فاتح',en:'Soft grey',sw:['#F4F4F2','#D9D8D4','#A7A5A0'],tags:['gray','white','off white']},{id:'i3',ar:'خشب فاتح وأبيض',en:'Light wood & white',sw:['#FFFFFF','#EDE3D2','#C9A57A'],tags:['natural wood','off white','white']}],
 rustic:[{id:'r1',ar:'بني وكريمي',en:'Brown & cream',sw:['#F2E8D8','#A57B55','#5B3D27'],tags:['brown','off white','natural wood']},{id:'r2',ar:'خشب غامق',en:'Dark wood',sw:['#E9DFCF','#7B5638','#3E2A1C'],tags:['dark brown','brown','beige']},{id:'r3',ar:'زيتوني وبني',en:'Olive & brown',sw:['#ECE6D6','#8A8A5C','#6A4A30'],tags:['green','brown','beige']}],
 heritage:[{id:'h1',ar:'نحاسي وبيج',en:'Copper & beige',sw:['#F1E6D3','#C08A4E','#7D5530'],tags:['gold','beige','brown']},{id:'h2',ar:'ألوان الكليم',en:'Kilim colours',sw:['#E8C27A','#B2402F','#2F5D7A'],tags:['multicolor','burgundy','orange']},{id:'h3',ar:'بردي ودهبي',en:'Papyrus & gold',sw:['#F3E9D2','#D6C08E','#A9893E'],tags:['beige','natural','gold']}],
 classic:[{id:'c1',ar:'كريمي ودهبي',en:'Cream & gold',sw:['#FAF4EA','#E5D3B3','#B8954A'],tags:['off white','gold','beige']},{id:'c2',ar:'بني وبرجندي',en:'Brown & burgundy',sw:['#EFE4D6','#7B3B35','#4A2F22'],tags:['brown','burgundy','dark brown']},{id:'c3',ar:'أبيض وخشب',en:'White & wood',sw:['#FFFFFF','#E8DCCA','#9C7652'],tags:['white','natural wood','beige']}]
};
const COLOR_AR={'multicolor':'ملوّن','beige':'بيج','off white':'أوف وايت','natural wood':'خشب طبيعي','black':'أسود','natural':'طبيعي','white':'أبيض','brown':'بني','gray':'رمادي','gold':'ذهبي','green':'أخضر','pink':'بمبي','burgundy':'برجندي','yellow':'أصفر','orange':'برتقالي','dark brown':'بني غامق','blue':'أزرق','red':'أحمر','terracotta':'تيراكوتا','baby blue':'لبني',
  'multi color':'ملوّن','off white, beige, blue, mustard, rust':'ملوّن','off white amp; star':'أوف وايت بنجوم','off white &amp; star':'أوف وايت بنجوم','purple':'بنفسجي','silver':'فضي','sage green':'أخضر زيتي فاتح','grey':'رمادي','marble effect':'رخامي'};
const colorName = c => isAr()?(COLOR_AR[c]||c):c;

/* ---- studio state ---- */
const ST0 = () => ({room:null, path:null, L:4, W:4, photo:null, style:null, palette:null, budget:null, spot:null, node:null, pid:null, i:0, seed:0, picks:null, gen:false});
S.st = ST0();
// a colour from the data, safe inside a style
const hex = c => /^#[0-9a-f]{3,8}$/i.test(String(c)) ? c : '#E6DAC3';
const rules = () => S.rules || (S.rules = clone(RULES0));
const roles = () => S.roles || (S.roles = clone(ROLES0));
const pals = () => S.pals || (S.pals = clone(PAL0));
const areaOf = st => Math.round(st.L*st.W*10)/10;
const sizeCls = st => { const a=areaOf(st), r=rules(); return a<=r.smallMax?'S':a<=r.medMax?'M':'L'; };
const node = id => S.data.tree[id];
function underNode(c, anc){ while(c && node(c)){ if(c==anc) return true; c=node(c).parent; } return false; }
const inNode = (p, anc) => (p.cats||[p.cat]).some(c=>underNode(c,anc)); // a piece may stand in two places (side tables, and living room)
const dimTxt = p => { const d=p.dims; if(!d) return ''; if(d.diam) return `${d.h?nf(d.h)+' × ':''}Ø ${nf(d.diam)} ${isAr()?'سم':'cm'}`; return [d.w,d.d,d.h].filter(Boolean).map(nf).join(' × ')+` ${isAr()?'سم':'cm'}`; };
// the studio's products come after the page (boot.js): the saved designs and the popup draw again when they arrive
const shelfIn = () => S.data.roots.length>0;
let shelfP=null;
function ensureShelf(){
  if(shelfIn()) return Promise.resolve(true);
  if(!shelfP) shelfP=IBImagineBoot.shelf(S).then(()=>{ shelfP=null; const ok=shelfIn(); if(ok&&route()==='saved'&&myDesigns().length) render(); return ok; });
  return shelfP;
}

/* ---- engine ---- */
function fitInfo(p, role, st){
  const d=p.dims, Lc=Math.max(st.L,st.W)*100, Wc=Math.min(st.L,st.W)*100, r=rules();
  if(!d) return (role.sec==='cushions'||role.sec==='decor'||(role.sec==='lighting'&&!role.ceil)) ? {ok:true, s:.45, known:false} : {ok:false, s:0, known:false};
  const len=Math.max(d.w||0,d.d||0), short=Math.min(d.w||len,d.d||len);
  if(role.main){ if(len>Lc-r.clear || len<.3*Lc) return {ok:false,s:0,known:true}; if(role.bed && short>Wc-100) return {ok:false,s:0,known:true}; const t=.55*Lc; return {ok:true, s:Math.max(.1,1-Math.abs(len-t)/t), known:true}; }
  if(role.sec==='furniture'){ if(len>.6*Wc) return {ok:false,s:0,known:true}; return {ok:true,s:.75,known:true}; }
  if(role.sec==='rugs'){ if(len>Wc-30) return {ok:false,s:0,known:true}; const t=Math.min(320,Math.max(120,.7*Wc)); return {ok:true, s:Math.max(.1,1-Math.abs(len-t)/t), known:true}; }
  if(role.ceil){ const dm=d.diam||d.w; const t=(st.L+st.W)*r.chF; if(dm>.45*Wc) return {ok:false,s:0,known:true}; return {ok:true, s:Math.max(.15,1-Math.abs(dm-t)/t), known:true}; }
  if(role.sec==='decor'){ if(len>.4*Lc) return {ok:false,s:0,known:true}; return {ok:true,s:.8,known:true}; }
  return {ok:true,s:.8,known:true};
}
function coord(p, st, anchor){
  const pal=(pals()[st.style]||[]).find(x=>x.id===st.palette);
  let s=0;
  if(p.styles?.includes(st.style)) s+=3; else if(p.styles?.some(x=>(STYLE_NEAR[st.style]||[]).includes(x))) s+=1.5; else if(!p.styles?.length) s+=.5;
  if(pal){ const hit=(p.colors||[]).filter(c=>pal.tags.includes(c)); if(hit.length) s+=2; else if((p.colors||[]).includes('multicolor')) s+=.6; }
  if((STYLE_MAT[st.style]||[]).includes(p.mat)) s+=1;
  if(anchor){ if(p.mat===anchor.mat && p.sec==='furniture') s+=1.2; if(p.maker===anchor.maker) s+=.8; }
  if(st.seed) s+=(hash(p.id+':'+st.seed)%100)/100*1.4;
  if(st.prev && st.prev.includes(p.id)) s-=2.5;
  return s;
}
function roleList(st){
  const R0=roles()[st.room]; if(!R0) return [];
  const c=rules().counts[sizeCls(st)], out=[];
  R0.furn.slice(0,c.furniture).forEach(r=>out.push(r));
  for(let i=0;i<c.rugs;i++) out.push(R0.rug);
  for(let i=0;i<c.cushions;i++) out.push(Object.assign({},R0.cush,{k:'cush'+i}));
  R0.light.slice(0,c.lighting).forEach(r=>out.push(r));
  R0.decor.slice(0,c.decor).forEach(r=>out.push(r));
  return withMust(out.slice(0,10), st);
}
// a room built around one piece (st.must — «ابني أوضتك» on a product's page): the role of its kind keeps it, and only it. A kind this room's
// size leaves out takes the place of the last piece of furniture that is not the main one, or comes on top.
function withMust(rl, st){
  const p=st.must&&P(st.must), R0=roles()[st.room]; if(!p||p.oos||!R0) return rl;
  const has=r=>r.cats.some(c=>inNode(p,c)), all=[...R0.furn,R0.rug,R0.cush,...R0.light,...R0.decor], role=rl.find(has)||all.find(has);
  const own=Object.assign({}, role||{k:'must',sec:p.group==='lighting'?'lighting':p.group==='furniture'?'furniture':'decor',cats:[]}, {must:p.id});
  const at=role?rl.findIndex(r=>r===role):-1; if(at>=0) return rl.map((r,i)=>i===at?own:r);
  if(own.sec==='furniture'){ const last=rl.map((r,i)=>r.sec==='furniture'&&!r.main?i:-1).filter(i=>i>=0).pop(); if(last!==undefined) return rl.map((r,i)=>i===last?own:r); }
  return [own,...rl].slice(0,10);
}
function candidates(role, st, anchor, used){
  if(role.must){ const p=P(role.must); return [{p, f:{ok:true,s:.8,known:!!p.dims}, sc:9}]; }
  const ex=role.ex?new RegExp(role.ex,'i'):null, indoor=st.room!=='outdoor';
  return onSale().filter(p=>role.cats.some(c=>inNode(p,c)) && !used.has(p.id) && p.id!==st.must && !(ex&&ex.test(p.en)) && !(indoor&&role.sec==='furniture'&&/outdoor/i.test(p.en)))
    .map(p=>{ const f=fitInfo(p,role,st); return {p, f, sc:coord(p,st,anchor)+2*f.s}; }).filter(x=>x.f.ok).sort((a,b)=>b.sc-a.sc).slice(0,10);
}
const qtyOf = (role, st) => role.sec==='cushions' ? (sizeCls(st)==='S'?2:role.qty||2) : (role.k==='night' && sizeCls(st)!=='S' ? 2 : 1);
function budgetRange(st){
  const used=new Set(); let lo=0, hi=0, n=0; const rl=roleList(st);
  const main=rl.find(r=>r.main); const anc=main?candidates(main,st,null,used)[0]?.p:null;
  rl.forEach(r=>{ const c=candidates(r,st,anc,used).slice(0,8); if(!c.length) return; n+=c.length; const pr=c.map(x=>x.p.price*qtyOf(r,st)); lo+=Math.min(...pr); hi+=Math.max(...pr); });
  lo=Math.floor(lo/500)*500; hi=Math.max(lo+1000,Math.ceil(hi/500)*500); return {lo,hi,n};
}
function designRoom(st){
  const rl=roleList(st), used=new Set(); const [bmin,bmax]=st.budget||[0,1e9]; const mid=(bmin+bmax)/2;
  const main=rl.find(r=>r.main); const mainC=main?candidates(main,st,null,used):[];
  const anc=mainC[0]?.p||null;
  const slots=rl.map(r=>{ const c=(r.main?mainC:candidates(r,st,anc,used)); return {r, c, i:0}; }).filter(s=>s.c.length);
  // de-duplicate the same product across slots
  const fix=()=>{ const seen=new Set(); slots.forEach(s=>{ while(s.i<s.c.length-1 && seen.has(s.c[s.i].p.id)) s.i++; seen.add(s.c[s.i].p.id); }); };
  fix();
  const tot=()=>slots.reduce((a,s)=>a+s.c[s.i].p.price*qtyOf(s.r,st),0);
  const obj=()=>{ const t=tot(); let v=slots.reduce((a,s)=>a+s.c[s.i].sc,0); if(t>bmax) v-=8+12*(t-bmax)/Math.max(1,bmax); if(t<bmin) v-=4+8*(bmin-t)/Math.max(1,bmin); v-=3*Math.abs(t-mid)/Math.max(1,mid); return v; };
  for(let it=0; it<40; it++){ let best=obj(), mv=null;
    slots.forEach((s,si)=>s.c.forEach((x,ci)=>{ if(ci===s.i) return; if(slots.some((o,oi)=>oi!==si&&o.c[o.i].p.id===x.p.id)) return; const k=s.i; s.i=ci; const v=obj(); s.i=k; if(v>best+1e-6){best=v; mv=[si,ci];} }));
    if(!mv) break; slots[mv[0]].i=mv[1]; }
  // keep furniture footprint under the limit
  const A=st.L*st.W*10000*rules().maxPct/100; let fp=0;
  const keep=slots.filter(s=>{ if(s.r.sec!=='furniture'||s.r.must) return true; const d=s.c[s.i].p.dims; const f=d?(d.w||0)*(d.d||d.w*.5||0)*qtyOf(s.r,st):0; if(fp+f>A && !s.r.main) return false; fp+=f; return true; });
  let res=keep.map(s=>({role:s.r.k, sec:s.r.sec, ceil:!!s.r.ceil, main:!!s.r.main, id:s.c[s.i].p.id, qty:qtyOf(s.r,st), alts:s.c.map(x=>x.p.id), on:true}));
  // drop furniture that can't physically be placed in the room
  for(let k=0;k<4;k++){ const lp=layoutPlan(Object.assign({},st,{layout:{}}),res); const c=planCheck(lp.items,lp.X,lp.Y); const badIdx=[...c.bad].map(key=>+key.split('_')[0]).filter(i=>res[i]&&!res[i].main&&res[i].id!==st.must&&res[i].sec==='furniture'); if(!badIdx.length) break; res.splice(Math.max(...badIdx),1); }
  return res;
}

/* ---- visuals ---- */
function virtualRoom(st, palId){
  const pal=((pals()[st.style]||[]).find(x=>x.id===(palId||st.palette)))||{sw:['#F1E6D6','#D9C3A0','#A9825A']};
  const wall=hex(pal.sw[0]), acc=hex(pal.sw[1]);
  return `<svg class="base" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${L10().virtualRoom}">
   <rect width="400" height="300" fill="${wall}"/>
   <polygon points="0,0 400,0 330,42 70,42" fill="#FBF7F0"/>
   <polygon points="0,0 70,42 70,196 0,300" fill="${wall}"/><polygon points="0,0 70,42 70,196 0,300" fill="#2E2A1B" opacity=".07"/>
   <polygon points="400,0 330,42 330,196 400,300" fill="${wall}"/><polygon points="400,0 330,42 330,196 400,300" fill="#2E2A1B" opacity=".12"/>
   <rect x="70" y="42" width="260" height="154" fill="${wall}"/>
   <rect x="96" y="64" width="62" height="86" rx="3" fill="#DCE9EE" stroke="#FFFFFF" stroke-width="4"/><line x1="127" y1="64" x2="127" y2="150" stroke="#FFFFFF" stroke-width="3"/>
   <rect x="88" y="58" width="14" height="100" fill="${acc}" opacity=".55"/><rect x="152" y="58" width="14" height="100" fill="${acc}" opacity=".55"/>
   <polygon points="70,196 330,196 400,300 0,300" fill="#D7B98F"/>
   <g stroke="#C4A274" stroke-width="1" opacity=".7">${Array.from({length:9},(_,i)=>`<line x1="${70+i*32.5}" y1="196" x2="${0+i*50}" y2="300"/>`).join('')}</g>
   <rect x="70" y="192" width="260" height="4" fill="#FFFFFF" opacity=".6"/>
   <text x="200" y="210" text-anchor="middle" font-family="Cairo,sans-serif" font-size="11" font-weight="700" fill="#2E2A1B" opacity=".65">${nf(st.L)} × ${nf(st.W)} ${isAr()?'م':'m'}</text>
  </svg>`;
}
// the design as a designer's board: the main piece large, the rest around it, and the palette among them when a place is left. The grid
// follows the number of pieces, and a place left over makes one of them wide (a rug first) — no hole in the board, whatever is ticked off.
function roomCanvas(st, picks, {num=true, anim=false}={}){
  const on=picks.filter(x=>x.on&&P(x.id)), main=on.find(x=>x.main)||on[0], rest=on.filter(x=>x!==main), n=on.length;
  const [cols,rows]=n<=3?[3,2]:n<=6?[3,3]:n<=9?[4,3]:[5,3], pal=(pals()[st.style]||[]).find(x=>x.id===st.palette);
  let left=cols*rows-4-rest.length; const wide=new Set(), swatch=pal&&left>0; if(swatch) left--;
  for(const sec of ['rugs','furniture','lighting','decor','cushions']) for(const x of rest) if(left>0&&x.sec===sec){ wide.add(x); left--; }
  const tile=(x,i)=>{ const k=picks.indexOf(x); return `<${num?`button data-sjump="${k}"`:'span'} class="bd ${x===main?'bd-m':wide.has(x)?'bd-w':''} ${anim?'in':''}" data-sf-css="animation-delay:${i*70}ms"><img src="${pimg(x.id,x===main?'l':'')}" alt="${esc(pname(P(x.id)))}" decoding="async">${num?`<span class="n num">${nf(k+1)}</span>`:''}</${num?'button':'span'}>`; };
  return `<div class="board" data-sf-css="--c:${cols};--r:${rows}">${main?[main,...rest].map(tile).join(''):''}${swatch?`<span class="bd bd-p ${anim?'in':''}" data-sf-css="animation-delay:${n*70}ms">${bars(pal.sw)}<b>${esc(lv(pal))}</b></span>`:''}</div>`;
}

/* ---- the studio's screens are the popup's (studio.js — decision 31) ---- */
// the rooms the engine knows how to furnish, under the names and pictures the team gives them; a style by the team's word for it
const studioRooms = () => roomOpts().filter(o=>roles()[o.v]);
const styName = v => { const own=optLabel('room','styles',v); return own!==v ? own : lv(STYLES.find(s=>s.v===v)||''); };
const bars = sw => sw.map(c=>`<i data-sf-css="background:${hex(c)}"></i>`).join('');
/* ---- floor plan to scale ---- */
Object.assign(T.ar,{
  chkOut:n=>`القطعة ${n} خارجة برّه الأوضة`, chkOver:(a,b)=>`القطعة ${a} راكبة على القطعة ${b}`, chkDoor:n=>`القطعة ${n} سادّة فتحة الباب`, chkOk:'كل القطع جوه الأوضة، ومفيش قطعتين راكبين على بعض، والباب فاضي.', dragHint:'اسحب أي قطعة عشان تحرّكها، ودوس عليها عشان تختارها وتلفّها', selN:n=>`القطعة ${n}`, rotate:'لفّ ٩٠°', resetOne:'رجّعها لمكانها', resetAll:'رجّع التوزيع المقترح', viewPrev:'لوحة التصميم', viewPlan:'المخطط بالمقاسات', planNote:'رسم من فوق بمقياس حقيقي: كل قطعة بمقاسها ومكانها المقترح في الأوضة.', door:'باب', noDims:n=>`${n} قطع مش ظاهرة في المخطط لأن مقاسها مش متسجّل`, footT:'مساحة العفش من الأرض', footS:(a,b)=>`العفش واخد ${a}٪ من الأرض، والحد المريح ${b}٪`, footOk:'فيه مساحة حركة مريحة', footHigh:'الأوضة هتبقى مزحومة شوية',
  savedD2:'اتحفظ التصميم في المحفوظات', myDesigns:'تصميماتي', openD:'افتح', noMy:'لسه ما حفظتش تصميمات من الاستوديو.'
});
Object.assign(T.en,{
  chkOut:n=>`Piece ${n} is outside the room`, chkOver:(a,b)=>`Piece ${a} overlaps piece ${b}`, chkDoor:n=>`Piece ${n} blocks the door`, chkOk:'Every piece is inside the room, nothing overlaps and the door is clear.', dragHint:'Drag any piece to move it; tap it to select and rotate', selN:n=>`Piece ${n}`, rotate:'Rotate 90°', resetOne:'Put it back', resetAll:'Restore suggested layout', viewPrev:'Design board', viewPlan:'Floor plan to scale', planNote:'Top-down drawing to real scale: every piece at its size and suggested spot in the room.', door:'Door', noDims:n=>`${n} pieces aren’t on the plan because their size isn’t listed`, footT:'Furniture share of the floor', footS:(a,b)=>`Furniture covers ${a}% of the floor; the comfortable limit is ${b}%`, footOk:'Comfortable room to move', footHigh:'The room will feel a little crowded',
  savedD2:'Design saved to your saved list', myDesigns:'My designs', openD:'Open', noMy:'No designs saved from the studio yet.'
});
function dimsOf(p){ const d=p.dims; if(!d) return null; if(d.diam&&!d.w) return {a:d.diam,b:d.diam,round:true}; const w=d.w||d.diam, dd=d.d||(d.diam?d.diam:w); if(!w) return null; return {a:Math.max(w,dd), b:Math.min(w,dd), round:!!d.diam&&!d.d}; }
function layoutPlan(st, picks){
  const X=Math.max(st.L,st.W)*100, Y=Math.min(st.L,st.W)*100, out=[], miss=[];
  const on=picks.map((x,i)=>({x,i,p:P(x.id)})).filter(o=>o.x.on);
  const put=(o,r,suf)=>{ r.x=Math.max(0,Math.min(X-r.w,r.x)); r.y=Math.max(0,Math.min(Y-r.h,r.y)); r.key=o.i+'_'+(suf||'0'); const ov=(st.layout||{})[r.key];
    if(!ov && !r.rug && !r.ceil && !o.x.main){ const door={x:X*.08,y:Y-100,w:110,h:100}; const hit=q=>q.x<-1||q.y<-1||q.x+q.w>X+1||q.y+q.h>Y+1||[door,...out.filter(z=>!z.rug&&!z.ceil&&!z.moved)].some(z=>q.x<z.x+z.w+4&&q.x+q.w>z.x-4&&q.y<z.y+z.h+4&&q.y+q.h>z.y-4);
      if(hit(r)){ let best=null, bd=1e9; for(let yy=0; yy<=Y-r.h; yy+=10) for(let xx=0; xx<=X-r.w; xx+=10){ const q={x:xx,y:yy,w:r.w,h:r.h}; if(!hit(q)){ const dd=Math.hypot(xx-r.x,yy-r.y); if(dd<bd){bd=dd;best=q;} } } if(best){ r.x=best.x; r.y=best.y; } } }
    if(ov){ if(ov.rot){ const cx=r.x+r.w/2, cy=r.y+r.h/2, w=r.w; r.w=r.h; r.h=w; r.x=cx-r.w/2; r.y=cy-r.h/2; } if(ov.x!=null){ r.x=ov.x; r.y=ov.y; } r.moved=1; }
    out.push(Object.assign(r,{n:o.i+1,sec:o.x.sec,ceil:o.x.ceil,role:o.x.role})); };
  let main=null;
  const m=on.find(o=>o.x.main);
  if(m){ const dm=dimsOf(m.p); if(dm){ const bed=/bed|crib/.test(m.x.role); const isSet=/set/.test(m.x.role);
      if(bed) main={x:X/2-dm.b/2, y:8, w:dm.b, h:dm.a}; else if(isSet) main={x:X/2-dm.a/2, y:Y/2-dm.b/2, w:dm.a, h:dm.b}; else main={x:X/2-dm.a/2, y:8, w:dm.a, h:dm.b};
      put(m, Object.assign({}, main, {round:dm.round})); } else miss.push(m); }
  const M=main||{x:X/2-60,y:8,w:120,h:60};
  let leftY=Y*.38, bottomX=X*.62;
  on.filter(o=>!o.x.main).forEach(o=>{
    if(o.x.sec==='cushions'||o.x.sec==='decor') return;
    const dm=dimsOf(o.p); if(!dm){ if(o.x.sec==='furniture'||o.x.sec==='rugs') miss.push(o); return; }
    const k=o.x.role;
    if(o.x.sec==='rugs'){ const r={x:X/2-dm.a/2, y:(/bed|crib/.test(m?.x.role||'')?M.y+M.h*.45:M.y+M.h+10), w:dm.a, h:dm.b, rug:1}; if(st.room==='dining'||/set/.test(m?.x.role||'')) r.y=Y/2-dm.b/2; put(o,r); return; }
    if(o.x.sec==='lighting'){ if(o.x.ceil){ const dd=dm.a; put(o,{x:X/2-dd/2, y:(/set/.test(m?.x.role||'')?Y/2:M.y+M.h+40)-dd/2, w:dd, h:dd, round:1, ceil:1}); } else put(o,{x:X-48, y:8, w:Math.min(45,dm.b), h:Math.min(45,dm.b), round:1}); return; }
    if(k==='coffee') put(o,{x:X/2-dm.a/2, y:M.y+M.h+45, w:dm.a, h:dm.b});
    else if(k==='side') put(o,{x:M.x+M.w+12, y:M.y, w:dm.b, h:dm.b});
    else if(k==='night'){ put(o,{x:M.x-dm.a-6, y:M.y, w:dm.a, h:dm.b}); if(o.x.qty>1) put(Object.assign({},o),{x:M.x+M.w+6, y:M.y, w:dm.a, h:dm.b},'1'); }
    else if(k==='ward'||k==='store'||k==='console') { put(o,{x:Math.max(X*.08+110,bottomX-dm.a/2), y:Y-dm.b-6, w:dm.a, h:dm.b}); bottomX=bottomX+dm.a+30; }
    else if(k==='dress') put(o,{x:X-dm.b-6, y:Y*.45, w:dm.b, h:dm.a});
    else { put(o,{x:12, y:leftY, w:dm.b, h:dm.a>dm.b*1.6?dm.b:dm.a}); leftY+=Math.max(dm.a,dm.b)+20; }
  });
  return {X,Y,items:out,miss};
}
function planCheck(items, X, Y){
  const t=L10(), solid=items.filter(r=>!r.rug&&!r.ceil), bad=new Set(), msgs=[], door={x:X*.08,y:Y-90,w:90,h:90};
  const ov=(a,b,m)=>a.x<b.x+b.w-m&&a.x+a.w>b.x+m&&a.y<b.y+b.h-m&&a.y+a.h>b.y+m;
  solid.forEach(r=>{ if(r.x<-1||r.y<-1||r.x+r.w>X+1||r.y+r.h>Y+1){ bad.add(r.key); msgs.push(t.chkOut(nf(r.n))); } });
  for(let i=0;i<solid.length;i++) for(let j=i+1;j<solid.length;j++) if(ov(solid[i],solid[j],2)){ bad.add(solid[i].key); bad.add(solid[j].key); msgs.push(t.chkOver(nf(solid[i].n),nf(solid[j].n))); }
  solid.forEach(r=>{ if(ov(r,door,0)){ bad.add(r.key); msgs.push(t.chkDoor(nf(r.n))); } });
  return {bad, msgs:[...new Set(msgs)]};
}
function planView(st, picks){
  const {X,Y,items,miss}=layoutPlan(st,picks), pad=Math.max(X,Y)*.09, fs=Math.max(X,Y)/34, t=L10(), chk=planCheck(items,X,Y), sel=st.planSel;
  S._plan={items,X,Y};
  const shape=r=>{ const bad=chk.bad.has(r.key), on=r.key===sel; const fill=bad?'#FFEAE6':'#F7EBD3', stroke=bad?'#C00001':on?'#005642':'#B28F4D', sw=fs*(bad||on?.28:.15);
    if(r.round) return `<circle cx="${r.x+r.w/2}" cy="${r.y+r.h/2}" r="${r.w/2}" ${r.ceil?`fill="#005642" fill-opacity=".04" stroke="${on?'#C39E57':'#005642'}" stroke-width="${fs*.18}" stroke-dasharray="${fs*.5} ${fs*.35}"`:`fill="${fill}" stroke="${stroke}" stroke-width="${sw}"`}/>`;
    return `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${fs*.3}" ${r.rug?`fill="#E6BA65" fill-opacity=".22" stroke="${on?'#005642':'#C39E57'}" stroke-width="${fs*(on?.22:.12)}" stroke-dasharray="${fs*.4} ${fs*.25}"`:`fill="${fill}" stroke="${stroke}" stroke-width="${sw}"`}/>`; };
  const bpos=r=>r.rug?[r.x+fs*1.3,r.y+r.h-fs*1.3]:r.ceil?[r.x+r.w/2,r.y+fs*.2]:[r.x+r.w/2,r.y+r.h/2];
  const badge=r=>{ const [bx,by]=bpos(r); return `<circle cx="${bx}" cy="${by}" r="${fs*.75}" fill="${chk.bad.has(r.key)?'#C00001':'#C39E57'}" stroke="#FFFFFF" stroke-width="${fs*.12}"/><text x="${bx}" y="${by+fs*.32}" text-anchor="middle" font-size="${fs*.9}" font-weight="800" fill="${chk.bad.has(r.key)?'#FFFFFF':'#2E2A1B'}" font-family="Cairo,sans-serif" data-sf-css="pointer-events:none">${nf(r.n)}</text>`; };
  const order=[...items.filter(r=>r.rug),...items.filter(r=>!r.rug&&!r.ceil),...items.filter(r=>r.ceil)];
  const svg=`<svg id="planSvg" viewBox="${-pad} ${-pad} ${X+pad*2} ${Y+pad*2}" data-sf-css="width:100%;height:auto;display:block;user-select:none" role="img" aria-label="${t.viewPlan}">
    <rect x="${-pad}" y="${-pad}" width="${X+pad*2}" height="${Y+pad*2}" fill="#FFFDF9"/>
    <g stroke="#E9DFCB" stroke-width="${fs*.06}">${Array.from({length:Math.floor(X/50)},(_,i)=>`<line x1="${(i+1)*50}" y1="0" x2="${(i+1)*50}" y2="${Y}"/>`).join('')}${Array.from({length:Math.floor(Y/50)},(_,i)=>`<line x1="0" y1="${(i+1)*50}" x2="${X}" y2="${(i+1)*50}"/>`).join('')}</g>
    <rect x="0" y="0" width="${X}" height="${Y}" fill="none" stroke="#2E2A1B" stroke-width="${fs*.5}"/>
    <line x1="${X*.08}" y1="${Y}" x2="${X*.08+90}" y2="${Y}" stroke="#FFFDF9" stroke-width="${fs*.7}"/><path d="M ${X*.08} ${Y} A 90 90 0 0 1 ${X*.08+90} ${Y-90}" fill="none" stroke="#9B9387" stroke-width="${fs*.1}" stroke-dasharray="${fs*.3} ${fs*.2}"/><line x1="${X*.08}" y1="${Y}" x2="${X*.08}" y2="${Y-90}" stroke="#9B9387" stroke-width="${fs*.12}"/>
    <text x="${X*.08+45}" y="${Y-fs*.4}" text-anchor="middle" font-size="${fs*.8}" fill="#7A7262" font-family="Cairo,sans-serif">${t.door}</text>
    ${order.map(r=>`<g class="pl" data-pk="${r.key}" data-sf-css="cursor:grab;touch-action:none">${shape(r)}${badge(r)}</g>`).join('')}
    <text x="${X/2}" y="${-pad*.35}" text-anchor="middle" font-size="${fs*1.05}" font-weight="700" fill="#2E2A1B" font-family="Cairo,sans-serif">${nf(X/100)} ${isAr()?'م':'m'}</text>
    <text x="${-pad*.35}" y="${Y/2}" text-anchor="middle" font-size="${fs*1.05}" font-weight="700" fill="#2E2A1B" font-family="Cairo,sans-serif" transform="rotate(-90 ${-pad*.35} ${Y/2})">${nf(Y/100)} ${isAr()?'م':'m'}</text>
  </svg>`;
  const sr=items.find(r=>r.key===sel), any=Object.keys(st.layout||{}).length;
  const bar=`<div class="row between" data-sf-css="margin-bottom:8px;min-height:40px">${sr?`<div class="row" data-sf-css="gap:6px"><span class="tag b-gold num">${t.selN(nf(sr.n))}</span>${!sr.round?`<button class="btn btn-line btn-s" data-plrot="${sr.key}">${ic('refresh','s')}${t.rotate}</button>`:''}${(st.layout||{})[sr.key]?`<button class="btn btn-ghost btn-s" data-plreset="${sr.key}">${t.resetOne}</button>`:''}</div>`:`<span class="xs muted">${ic('pin','s')} ${t.dragHint}</span>`}${any?`<button class="btn btn-ghost btn-s" id="planResetAll">${ic('refresh','s')}${t.resetAll}</button>`:''}</div>`;
  const status=chk.msgs.length?`<div class="callout" data-sf-css="background:var(--err-bg);border-color:#FF887A;margin-top:10px">${ic('info')}<div class="stack" data-sf-css="gap:2px">${chk.msgs.map(m=>`<span class="small">${m}</span>`).join('')}</div></div>`:`<div class="callout green" data-sf-css="margin-top:10px">${ic('check')}<span class="small">${t.chkOk}</span></div>`;
  return `<div class="box" id="planBox" data-sf-css="padding:12px">${bar}${svg}${status}<p class="xs muted" data-sf-css="margin-top:8px">${ic('info','s')} ${t.planNote}${miss.length?' · '+t.noDims(nf(miss.length)):''}</p></div>`;
}
function refreshPlan(){ const b=F.id('planBox'); if(b) b.outerHTML=planView(S.st,S.st.picks); }
function svgPt(svg,e){ const p=svg.createSVGPoint(); p.x=e.clientX; p.y=e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
let PD=null;
F.on('pointerdown', e=>{ const g=e.target.closest('#planSvg .pl'); if(!g) return; const svg=g.ownerSVGElement, pt=svgPt(svg,e); PD={g,key:g.dataset.pk,svg,x0:pt.x,y0:pt.y,dx:0,dy:0,moved:false}; try{ g.setPointerCapture(e.pointerId) }catch(_){ } g.style.cursor='grabbing'; e.preventDefault(); });
F.on('pointermove', e=>{ if(!PD) return; const pt=svgPt(PD.svg,e); PD.dx=pt.x-PD.x0; PD.dy=pt.y-PD.y0; if(Math.abs(PD.dx)+Math.abs(PD.dy)>4) PD.moved=true; if(PD.moved) PD.g.setAttribute('transform',`translate(${PD.dx} ${PD.dy})`); });
F.on('pointerup', e=>{ if(!PD) return; const d=PD; PD=null; const st=S.st;
  if(d.moved){ const it=(S._plan?.items||[]).find(r=>r.key===d.key); if(it){ st.layout=Object.assign({},st.layout); st.layout[d.key]=Object.assign({},st.layout[d.key]||{}, {x:Math.round(it.x+d.dx), y:Math.round(it.y+d.dy)}); } }
  st.planSel=d.key; refreshPlan(); });
F.on('pointercancel', ()=>{ if(PD){ PD=null; refreshPlan(); } });
F.on('click', e=>{ const t=e.target.closest('button'); if(!t) return; const d=t.dataset, st=S.st;
  if(d.plrot){ const r=(S._plan?.items||[]).find(x=>x.key===d.plrot); if(!r) return; const nw=r.h, nh=r.w; st.layout=Object.assign({},st.layout); const cur=st.layout[r.key]||{}; st.layout[r.key]=Object.assign({},cur,{rot:!cur.rot, x:Math.round(r.x+r.w/2-nw/2), y:Math.round(r.y+r.h/2-nh/2)}); refreshPlan(); return; }
  if(d.plreset){ st.layout=Object.assign({},st.layout); delete st.layout[d.plreset]; refreshPlan(); return; }
  if(t.id==='planResetAll'){ st.layout={}; st.planSel=null; refreshPlan(); return; }
}, true);
function footMeter(st, picks){
  const {X,Y,items}=layoutPlan(st,picks), t=L10(), lim=rules().maxPct;
  const pct=Math.round(items.filter(r=>r.sec==='furniture').reduce((a,r)=>a+r.w*r.h,0)/(X*Y)*100);
  return `<div class="box"><div class="row between"><div class="h2" data-sf-css="margin:0">${ic('grid','s')}${t.footT}</div><span class="tag ${pct<=lim?'b-ok':'b-warn'}">${pct<=lim?t.footOk:t.footHigh}</span></div>
   <div class="progress" data-sf-css="height:10px;margin-top:10px;position:relative;overflow:visible"><i data-sf-css="width:${Math.min(100,pct)}%;background:${pct<=lim?'var(--green)':'var(--warn)'}"></i><span data-sf-css="position:absolute;top:-4px;inset-inline-start:${lim}%;width:2px;height:18px;background:var(--ink)"></span></div>
   <p class="small muted" data-sf-css="margin-top:8px">${t.footS(nf(pct),nf(lim))}</p></div>`;
}
/* ---- the designs the shopper saved from the studio (this browser only) ---- */
const MYKEY='imagine-my-designs';
const isDesign = d => !!d && !!d.st && Array.isArray(d.picks) && d.picks.every(x=>x&&Number.isInteger(x.id));
function myDesigns(){ try{ const l=JSON.parse(localStorage.getItem(MYKEY)||'[]'); return Array.isArray(l)?l.filter(isDesign):[]; }catch(_){ return []; } }
function saveMy(list){ try{ localStorage.setItem(MYKEY, JSON.stringify(list)) }catch(_){ } }
function myCard(d,i){
  const st=d.st, t=L10(), room=esc(roomName(st.room)), sty=esc(styName(st.style));
  return `<article class="card"><div class="media">${roomCanvas(st,d.picks.filter(x=>P(x.id)),{num:false})}</div><div class="body"><div class="row" data-sf-css="gap:6px"><span class="tag b-green">${room}</span><span class="tag num">${nf(st.L)}×${nf(st.W)}</span></div>
    <h3>${t.resTitle(room,sty)}</h3><div class="row"><button class="btn btn-gold" data-myopen="${i}">${t.openD}</button><button class="btn btn-ghost" data-mydel="${i}">${ic('trash','s')}${t.remove}</button></div></div></article>`;
}
/* ================= boot (the server — boot.js) ================= */
IBImagineBoot.start(S, { render: () => render(), land: () => { if(!popLink('')) land(route()); }, byLang, persistKey: KEY, Q0, DEF_SETTINGS, app, open: (k, o) => openStudio(k, o), wait: (k, o) => waitStudio(k, o), waiting: () => popWaits() }).catch((e) => { console.error('imagine', e); if (app) app.innerHTML = '<div class="wrap page"><div class="empty box"><b>تعذّر تحميل البيانات · Couldn’t load the page</b><p>اعمل رفريش للصفحة.</p></div></div>'; });

Object.assign(T.ar, {
  spT: { room: 'ابني أوضتك', piece: 'جرّب القطعة في أوضتك' }, spStep: (a, b) => `الخطوة ${a} من ${b}`, spClose: 'اقفل', spNew: 'ابدأ من جديد', spAround: (n) => `حوالين «${n}»`,
  spS: { room: 'الغرفة', size: 'المقاس', style: 'الستايل', budget: 'الميزانية', pick: 'القطعة', photo: 'صورة أوضتك', place: 'المكان' },
  next: 'التالي', back: 'رجوع', presets: { s: 'صغيرة', m: 'متوسطة', l: 'كبيرة' }, areaL: 'المساحة', piecesUp: (n) => `لحد ${n} قطع`, sizeL: 'المقاس', fits: 'على المقاس', noSize: 'مقاس غير محدد',
  budgetS: (n, a) => `الرينج ده محسوب من أسعار ${n} منتج يناسبوا اختياراتك ومساحة أوضتك (${a}).`, avgB: 'متوسط ميزانيتك', bTiers: ['اقتصادي', 'متوسط', 'فاخر'], minL: 'الحد الأدنى', maxL: 'الحد الأقصى',
  noFit: 'مالقيناش قطع على المقاس ده. جرّب مقاس أو ميزانية تانية.', genT: 'بنجهّز أوضتك', genSteps: ['بنقيس المساحة', 'بنختار القطع على المقاس', 'بننسّق الخامات والألوان', 'بنرتّب القطع في الأوضة'],
  why: 'ليه القطع دي لايقة على بعض', whyStyle: (n, t, s) => `${n} من ${t} قطع ستايل ${s}`, whyMat: (m) => `العفش كله خامة ${m}`, whyPal: (c) => `ألوان الباليتة: ${c}`, whyMaker: (n, m) => `${n} قطع من نفس الصانع ${m}`, whyFit: 'كل القطع على مقاس أوضتك',
  mats: { rattan: 'خيزران وبامبو', fiber: 'مكرمية وخيوط', wood: 'خشب', metal: 'معدن', mixed: 'متنوع' },
  qRoom: 'أنهي غرفة هنفرشها؟', sRoom: 'اختار الغرفة، وهنطلّعلك تصميم كامل من قطع صنّاع ابتكر على مقاسها.',
  qSize: 'مقاس الأوضة كام؟', sSize: 'بالتقريب كفاية — كل قطعة بتتختار على المساحة دي.', lenL: 'الطول', widL: 'العرض', metre: 'متر', more: 'زوّد', less: 'قلّل',
  qStyle: 'إيه الستايل والألوان اللي بتحبها؟', sStyle: 'اختار الستايل، وهنقترح عليك ألوان ماشية معاه.', palOf: (s) => `ألوان ${s}`, pickStyle: 'اختار ستايل عشان تشوف ألوانه على أوضتك',
  qBudget: 'ميزانيتك قد إيه؟', willGet: 'هنختارلك في الميزانية دي', make: 'صمّم أوضتي',
  spAnother: 'تشكيلة تانية', spEdit: 'غيّر اختياراتي', spSave: 'احفظ', spShare: 'شارك', spWa: 'اطلب من واتساب', spInBudget: 'في ميزانيتك', spOver: 'أعلى من ميزانيتك',
  viewReal: 'صورة حقيقية', piecesT: (n) => `القطع (${n})`, spMine: 'القطعة بتاعتك',
  addedT: (n) => `${arN(n, 'قطعة واحدة اتضافت', 'قطعتين اتضافوا', 'قطع اتضافت', 'قطعة اتضافت')} لسلتك`, addedS: 'كمّل تصفّح براحتك — القطع مستنياك في السلة.', addedNot: 'دي ماتضافتش:', toCart: 'روح للسلة', goOn: 'كمّل تصفّح', backTo: 'ارجع للتصميم', backToPic: 'ارجع للصورة',
  qPick: 'أنهي قطعة عايز تشوفها في أوضتك؟', sPick: 'دوّر بالاسم أو اختار القسم.', find: 'اسم القطعة…', noFind: 'مالقيناش قطعة بالاسم ده. جرّب كلمة تانية أو قسم تاني.', morePieces: (n) => `وريني كمان (${n})`,
  qPhoto: 'صوّر أوضتك', sPhoto: 'هنحط القطعة جوه الصورة دي بالظبط، بمقاسها الحقيقي.', camera: 'صوّر دلوقتي', gallery: 'اختار صورة', dropIt: 'أو اسحب الصورة هنا', changePhoto: 'غيّر الصورة',
  tips: ['صوّر من باب الأوضة عشان المساحة كلها تبان', 'افتح النور أو الستارة', 'سيب مكان القطعة فاضي'], photoPriv: 'صورتك بتتبعت لأداة الصور للتصميم ده بس — مابتتحفظش عندنا.',
  noPhoto: 'معنديش صورة دلوقتي', noPhotoS: 'هنجرّبها في أوضة جاهزة:', photoOk: 'الصورة دي تمام؟ لو كده كمّل.',
  qPlace: 'القطعة تتحط فين؟', sPlace: 'اسحبها لمكانها في الصورة، وكبّرها أو صغّرها.', sizeOf: 'حجمها في الصورة', see: 'شوفها في أوضتي', takes: 'بتاخد حوالي دقيقة',
  busyT: 'بنحط القطعة في أوضتك', busyR: 'بنعمل صورة أوضتك', busyS: ['بنقيس المكان والمسافات', 'بنظبط النور والضل', 'بنلمّع التفاصيل', 'قرّبنا خلاص'], busyGo: 'بنكمّل صورتك — هنقولك أول ما تجهز.', ready: 'صورتك جاهزة', openIt: 'شوفها',
  before: 'قبل', after: 'بعد', drag: 'اسحب الخط وشوف الفرق', addThis: (p) => `ضيف للسلة · ${p}`, movePiece: 'غيّر المكان', another: 'جرّب قطعة تانية', saveIt: 'نزّل الصورة', again: 'جرّب تاني', aiNote: 'صورة بالذكاء الاصطناعي — ممكن تختلف شوية عن مقاس القطعة ولونها الحقيقي.', alike: 'قطع زيها تجرّبها في نفس الصورة', seePage: 'صفحة القطعة',
  realT: 'شوف تصميمك صورة حقيقية', realS: 'صورة واقعية بالذكاء الاصطناعي من نفس القطع اللي اخترناها.', realMine: 'جوه صورة أوضتي', realVirtual: 'في أوضة زي أوضتي', realBtn: 'اعمل الصورة', realAgain: 'اعمل صورة تانية',
  realWeek: 'صور الأسبوع ده خلصت — جرّب الأسبوع الجاي.', realErr: 'مقدرناش نعمل الصورة دلوقتي — جرّب تاني بعد شوية.', realRefused: 'الصورة دي ماتعملتش — جرّب صورة أوضة تانية.', realMany: 'وصلت لآخر عدد صور في الساعة دي — جرّب كمان شوية.', realDay: 'وصلت لآخر عدد صور النهارده — جرّب بكرة.', realToday: 'صور النهارده خلصت — جرّب بكرة.', realSome: (n, all) => `الصورة فيها أهم ${arN(n, 'قطعة', 'قطعتين', 'قطع', 'قطعة')} من ${all} في تصميمك.`,
  closedT: 'صور الأسبوع ده خلصت', closedS: 'بنعمل عدد محدود من الصور كل أسبوع. تقدر تبني أوضتك كاملة دلوقتي وتشوف القطع على مقاسها.', dayT: 'صور النهارده خلصت', dayS: 'بنعمل عدد محدود من الصور كل يوم، وبترجع بكرة. تقدر تبني أوضتك كاملة دلوقتي وتشوف القطع على مقاسها.', loadErr: 'مقدرناش نحمّل القطع. اتأكد من النت وجرّب تاني.', gonePiece: 'القطعة دي مش متاحة دلوقتي', offT: 'تخيّل جاي قريب', offS: 'بنجهّزلك تجربة جديدة تشوف بيها قطع ابتكر في أوضتك قبل ما تشتري.',
});
Object.assign(T.en, {
  spT: { room: 'Build your room', piece: 'See it in your room' }, spStep: (a, b) => `Step ${a} of ${b}`, spClose: 'Close', spNew: 'Start over', spAround: (n) => `Around “${n}”`,
  spS: { room: 'Room', size: 'Size', style: 'Style', budget: 'Budget', pick: 'Piece', photo: 'Your room', place: 'Place' },
  next: 'Next', back: 'Back', presets: { s: 'Small', m: 'Medium', l: 'Large' }, areaL: 'Area', piecesUp: (n) => `Up to ${n} pieces`, sizeL: 'Size', fits: 'Fits', noSize: 'Size not listed',
  budgetS: (n, a) => `This range comes from the prices of ${n} products that fit your choices and room size (${a}).`, avgB: 'Your average budget', bTiers: ['Value', 'Mid', 'Premium'], minL: 'Minimum', maxL: 'Maximum',
  noFit: 'We found no pieces for this size. Try another size or budget.', genT: 'Preparing your room', genSteps: ['Measuring the space', 'Choosing pieces that fit', 'Matching materials and colours', 'Arranging the room'],
  why: 'Why these pieces go together', whyStyle: (n, t, s) => `${n} of ${t} pieces are ${s}`, whyMat: (m) => `All furniture in ${m}`, whyPal: (c) => `Palette colours: ${c}`, whyMaker: (n, m) => `${n} pieces from the same maker, ${m}`, whyFit: 'Every piece fits your room',
  mats: { rattan: 'rattan & bamboo', fiber: 'macrame & fibre', wood: 'wood', metal: 'metal', mixed: 'mixed' },
  qRoom: 'Which room are we furnishing?', sRoom: 'Pick the room and we’ll make a complete design from Ibtekr makers’ pieces, sized for it.',
  qSize: 'How big is the room?', sSize: 'A rough size is enough — every piece is chosen for this space.', lenL: 'Length', widL: 'Width', metre: 'm', more: 'More', less: 'Less',
  qStyle: 'Which style and colours do you love?', sStyle: 'Pick a style and we’ll suggest colours that go with it.', palOf: (s) => `${s} colours`, pickStyle: 'Pick a style to see its colours on your room',
  qBudget: 'What’s your budget?', willGet: 'What we’ll pick within it', make: 'Design my room',
  spAnother: 'Another set', spEdit: 'Change my choices', spSave: 'Save', spShare: 'Share', spWa: 'Order on WhatsApp', spInBudget: 'Within budget', spOver: 'Over budget',
  viewReal: 'Real photo', piecesT: (n) => `Pieces (${n})`, spMine: 'Your piece',
  addedT: (n) => `${enN(n, 'piece', 'pieces')} added to your cart`, addedS: 'Keep browsing — they’re waiting in your cart.', addedNot: 'Not added:', toCart: 'Go to cart', goOn: 'Keep browsing', backTo: 'Back to the design', backToPic: 'Back to the photo',
  qPick: 'Which piece would you like to see in your room?', sPick: 'Search by name or pick a category.', find: 'Piece name…', noFind: 'No piece by that name. Try another word or category.', morePieces: (n) => `Show more (${n})`,
  qPhoto: 'Take a photo of your room', sPhoto: 'We’ll place the piece inside this very photo, at its real size.', camera: 'Take a photo', gallery: 'Choose a photo', dropIt: 'or drop the photo here', changePhoto: 'Change the photo',
  tips: ['Shoot from the doorway so the whole space shows', 'Turn on the lights or open the curtains', 'Leave the piece’s spot empty'], photoPriv: 'Your photo goes to the image tool for this design only — we never store it.',
  noPhoto: 'I don’t have a photo now', noPhotoS: 'We’ll try it in a ready room:', photoOk: 'Happy with this photo? Continue.',
  qPlace: 'Where does it go?', sPlace: 'Drag it to its spot in the photo, and make it bigger or smaller.', sizeOf: 'Its size in the photo', see: 'See it in my room', takes: 'Takes about a minute',
  busyT: 'Placing the piece in your room', busyR: 'Making your room’s photo', busyS: ['Measuring the space', 'Matching the light and shadows', 'Polishing the details', 'Almost there'], busyGo: 'We’ll finish your photo and tell you when it’s ready.', ready: 'Your photo is ready', openIt: 'See it',
  before: 'Before', after: 'After', drag: 'Drag the line to compare', addThis: (p) => `Add to cart · ${p}`, movePiece: 'Move it', another: 'Try another piece', saveIt: 'Download', again: 'Try again', aiNote: 'AI photo — it may differ a little from the piece’s real size and colour.', alike: 'Try similar pieces in the same photo', seePage: 'Product page',
  realT: 'See your design as a real photo', realS: 'A realistic AI photo made from the same pieces.', realMine: 'Inside my room photo', realVirtual: 'In a room like mine', realBtn: 'Make the photo', realAgain: 'Make another photo',
  realWeek: 'This week’s photos are used up — try next week.', realErr: 'We could not make the photo right now — try again shortly.', realRefused: 'This photo could not be made — try another room photo.', realMany: 'You’ve reached this hour’s photos — try again a little later.', realDay: 'You’ve reached today’s photos — try again tomorrow.', realToday: 'Today’s photos are used up — try again tomorrow.', realSome: (n, all) => `The photo shows the main ${num(n) === 1 ? 'piece' : n + ' pieces'} of the ${all} in your design.`,
  closedT: 'This week’s photos are used up', closedS: 'We make a limited number of photos every week. You can build your whole room now and see the pieces to scale.', dayT: 'Today’s photos are used up', dayS: 'We make a limited number of photos every day, and they are back tomorrow. You can build your whole room now and see the pieces to scale.', loadErr: 'We couldn’t load the pieces. Check your connection and try again.', gonePiece: 'This piece isn’t available right now', offT: 'Imagine is coming soon', offS: 'We are preparing a new way to see Ibtekr pieces in your own room before you buy.',
});
I.download = '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>';
I.camera = '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>';
I.sun = '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>';
I.door = '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18"/><path d="M14.5 12v.5"/>';
I.ruler = '<path d="M4 15.5 15.5 4 20 8.5 8.5 20z"/><path d="m7.5 12 2 2M10.5 9l2 2M13.5 6l2 2"/>';
I.compare = '<path d="M12 3v18M8 8l-4 4 4 4M16 8l4 4-4 4"/>';

/* ================= what it asks, in order ================= */
const FLOW = {
  room: () => ['room', 'size', 'style', 'budget'],
  piece: (st) => (st.fixed ? ['photo', 'place'] : ['pick', 'photo', 'place']), // opened on a product's page the piece is known
};
const spBox = F.id('studio');
const SP = { open: false, kind: '', mem: {}, back: null, gen: 0 };
const flow = () => FLOW[S.st.path](S.st);
const spPath = () => [...flow(), 'result', 'added'];
const here = () => spPath()[S.st.i];
const realOpen = () => !!(S.settings && S.settings.roomOpen); // the team's weekly number is set, its tool too, and some are left
const isPhoto = (u) => /^data:image\/(jpeg|png|webp);base64,/.test(String(u || ''));

/* ================= open, move, close ================= */
const pushed = () => Number(history.state && history.state.im) || 0;
if (pushed()) history.replaceState(null, ''); // the page was reloaded with the popup open: the entry stays, the popup does not
const pushAt = (i) => history.pushState({ im: i + 1 }, '');
const PHOTO_KEY = 'imagine-room-photo';
const keptPhoto = () => { try { const k = JSON.parse(sessionStorage.getItem(PHOTO_KEY) || 'null'); return k && isPhoto(k.photo) && k.w > 0 && k.h > 0 ? k : null; } catch (e) { return null; } };
const keepPhoto = (k) => { try { if (k) sessionStorage.setItem(PHOTO_KEY, JSON.stringify(k)); else sessionStorage.removeItem(PHOTO_KEY); } catch (e) { /* a full or closed storage: it lives in the page */ } };

// the rooms a piece belongs to first (a sofa → the living room); a rug or a cushion belongs everywhere: the shopper says
function roomFor(p) {
  const R0 = roles(), has = (r) => r && r.cats.some((c) => inNode(p, c));
  const hit = studioRooms().map((o) => o.v).filter((v) => R0[v].furn.some(has)); return hit.find((v) => has(R0[v].furn[0])) || (hit.length === 1 ? hit[0] : null);
}
function fresh(kind, opt) {
  const st = Object.assign(ST0(), { path: kind, i: 0, scale: 34, view: 'prev' }), p = opt.product && P(opt.product);
  if (kind === 'room' && p) { st.must = p.id; st.room = roomFor(p); const s = (p.styles || []).find((v) => (pals()[v] || []).length && STYLES.some((x) => x.v === v)); if (s) { st.style = s; st.palette = pals()[s][0].id; } }
  if (kind === 'piece') {
    if (p) { st.fixed = p.id; st.pid = p.id; }
    const k = keptPhoto(); if (k) { st.photo = k.photo; st.pw = k.w; st.ph = k.h; if (p) { st.i = 1; startSpot(st); } }
  }
  return st;
}
openStudio = function (kind, opt = {}) {
  if (!S.data || !L10().spT[kind]) return;
  if (SP.open && SP.kind === kind && !opt.saved && !SP.wait) return;
  const old = SP.mem[kind], same = old && (kind === 'room' ? (old.must || 0) === (opt.product || 0) : (old.fixed || 0) === (opt.product || 0));
  const was = SP.open; if (was && !SP.wait) SP.mem[SP.kind] = S.st; SP.wait = null;
  if (opt.product) (S.chosen || (S.chosen = {}))[opt.product] = Number(opt.variation) || 0; // the colour already picked on the product's page
  S.st = opt.saved ? Object.assign(ST0(), clone(opt.saved.st), { path: 'room', picks: clone(opt.saved.picks), anim: true, view: 'prev', i: FLOW.room().length }) : same ? old : fresh(kind, opt);
  if (here() === 'added') S.st.i--; // what was added was said: the design again
  SP.mem[kind] = S.st; SP.kind = kind; SP.opt = opt;
  if (!was) { SP.back = opt.back || F.active() || document.activeElement; SP.open = true; F.lock(true); }
  applyLang(); spShell(); spDraw(was ? 'fwd' : '');
  const n = S.st.i, have = pushed(); for (let i = have; i <= n; i++) pushAt(i); if (have > n + 1) history.go(n + 1 - have);
  if (kind === 'room' || !S.st.fixed) ensureShelf().then(() => { if (SP.open && SP.kind === kind) spDraw(); });
  IBImagineAPI.track(kind === 'room' ? 'studio' : 'try', opt.product || undefined);
};
// opened over a page of the store, where nothing is here yet (decision 34): the window is on the screen with the press; what it shows comes
// into it — or the word for what stopped it ({ word, again } — a word of this file's, and what «جرّب تاني» does)
waitStudio = function (kind, opt = {}) {
  if (!SP.open) { SP.back = opt.back || document.activeElement; SP.open = true; F.lock(true); pushAt(0); } else if (!SP.wait) SP.mem[SP.kind] = S.st;
  SP.kind = kind; SP.wait = opt; applyLang(); spShell(); const t = L10(), w = opt.word;
  F.id('spH').innerHTML = `<div class="sp-t"><span class="sp-ico">${ic(kind === 'room' ? 'room' : 'pin')}</span><div><b id="spT">${t.spT[kind]}</b></div></div><ol class="sp-steps"></ol><div class="sp-ha"><button class="icon-btn" data-sp-x aria-label="${t.spClose}">${ic('close')}</button></div><i class="sp-bar"><i data-sf-css="width:4%"></i></i>`;
  const b = F.id('spB'); b.className = 'sp-b'; F.id('spF').innerHTML = '';
  b.innerHTML = !w ? waitBox : `<div class="empty box">${ic('info')}<b>${esc(t[w] || w)}</b>${t[w.replace(/T$/, 'S')] && /T$/.test(w) ? `<p class="small">${esc(t[w.replace(/T$/, 'S')])}</p>` : ''}${opt.again ? `<button class="btn btn-gold" id="spRetry">${ic('refresh', 's')}${t.again}</button>` : ''}</div>`;
};
popWaits = () => SP.open && !!SP.wait;
// the window goes; the page is where it was, with the keyboard back on the button that opened it
function spShut() {
  if (!SP.open) return; SP.open = false; spBox.innerHTML = ''; F.lock(false);
  const R = !SP.wait && S.st.real; if (!SP.wait) SP.mem[SP.kind] = S.st; SP.wait = null; if (R && R.state === 'busy') toast(L10().busyGo, 5000);
  const b = SP.back; SP.back = null; if (b && b.isConnected && b.focus) b.focus({ preventScroll: true });
}
function spClose() { const d = pushed(); spShut(); if (d) history.go(-d); }
escStudio = () => { if (!SP.open) return false; spClose(); return true; };
function spGo(i) { // forward one step (Back takes it back), or straight back to an earlier one
  const st = S.st; if (i > st.i) { st.i = i; pushAt(i); spDraw('fwd'); return; }
  const by = pushed() - (i + 1); if (by > 0) history.go(-by); else { st.i = i; spDraw('back'); }
}
window.addEventListener('popstate', () => {
  if (!SP.open) return; const d = pushed(); if (!d) { if (layer.innerHTML) closeLayer(); spShut(); return; }
  if (SP.wait) return;
  if (d - 1 > S.st.i) return history.go(S.st.i + 1 - d); // the browser's Forward: a step is reached by its own button, not over an answer that changed
  if (d - 1 < S.st.i) { if (layer.innerHTML) closeLayer(); S.st.i = d - 1; spDraw('back'); }
});

/* ================= the window ================= */
function spShell() {
  if (spBox.firstElementChild) return;
  spBox.innerHTML = `<div class="sp-wrap"><div class="sp-scrim" data-sp-x></div><div class="sp" role="dialog" aria-modal="true" aria-labelledby="spT" tabindex="-1"><header class="sp-h" id="spH"></header><div class="sp-b" id="spB"></div><footer class="sp-f" id="spF"></footer></div></div>`;
  spBox.querySelector('.sp').focus({ preventScroll: true });
}
function spHead() {
  const st = S.st, t = L10(), steps = flow(), n = steps.length, k = here(), p = (st.must && P(st.must)) || (st.fixed && P(st.fixed));
  const sub = st.i < n ? `<span class="num">${t.spStep(nf(st.i + 1), nf(n))}</span> · ${t.spS[k]}` : p ? esc(pname(p)) : st.path === 'room' ? `${esc(roomName(st.room))} · ${esc(styName(st.style))}` : esc(pname(P(st.pid) || { ar: '', en: '' }));
  return `<div class="sp-t"><span class="sp-ico">${ic(st.path === 'room' ? 'room' : 'pin')}</span><div><b id="spT">${t.spT[st.path]}</b><span class="xs muted">${sub}</span></div></div>
    <ol class="sp-steps">${steps.map((s, i) => `<li><button data-sp-go="${i}" class="${i < st.i ? 'done' : i === st.i ? 'cur' : ''}" ${i === st.i ? 'aria-current="step"' : ''} ${i >= st.i ? 'disabled' : ''}><span class="n num">${i < st.i ? ic('check', 's') : nf(i + 1)}</span>${t.spS[s]}</button></li>`).join('')}</ol>
    <div class="sp-ha">${st.i > 0 ? `<button class="btn btn-ghost" id="spNew">${ic('refresh', 's')}<span>${t.spNew}</span></button>` : ''}<button class="icon-btn" data-sp-x aria-label="${t.spClose}">${ic('close')}</button></div>
    <i class="sp-bar"><i data-sf-css="width:${Math.min(100, Math.round((st.i + 1) / (n + 1) * 100))}%"></i></i>`;
}
// every screen: its words, what it shows, and what has to be there before «التالي»
function spDraw(dir) {
  if (!SP.open) return; const st = S.st, t = L10(), k = here(), V = VIEW[k], b = F.id('spB'), y = b.scrollTop;
  F.id('spH').innerHTML = spHead();
  b.className = 'sp-b' + (dir ? ' ' + dir : '') + ' v-' + k; b.innerHTML = V.body(st, t); b.scrollTop = dir ? 0 : y;
  F.id('spF').innerHTML = V.foot ? V.foot(st, t) : spFoot(st, t, V);
  if (V.after) V.after(st);
  if (dir) spBox.querySelector('.sp').focus({ preventScroll: true }); // a new screen is read from its start
  if (k === 'result' || k === 'place') warmUp(st.path === 'room' ? (st.picks || []).map((x) => x.id) : [st.pid]);
}
const spQ = (h, p) => `<div class="sp-q"><h2>${h}</h2>${p ? `<p class="muted">${p}</p>` : ''}</div>`;
function spFoot(st, t, V) {
  const ok = V.can(st), last = st.i === flow().length - 1;
  return `<button class="btn btn-line btn-l sp-bk" id="spBack" ${st.i ? '' : 'hidden'}>${ic('back', 'flip')}<span>${t.back}</span></button><span class="sp-n xs muted">${last && st.path === 'piece' ? t.takes : ''}</span>
    <button class="btn ${last ? 'btn-gold' : 'btn-green'} btn-l sp-nx" id="spNext" ${ok ? '' : 'disabled'}>${last ? ic('spark') + (st.path === 'room' ? t.make : t.see) : `<span>${t.next}</span>` + ic('chev', 'flip')}</button>`;
}
const waitBox = '<div class="sp-skel"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
const toRoom = (t) => `<button class="btn btn-gold btn-l" id="spToRoom">${ic('room')}${t.spT.room}</button>`;
const shutBox = (t) => { const day = S.settings.roomWhy === 'today'; return `<div class="empty box">${ic('image')}<b>${day ? t.dayT : t.closedT}</b><p class="small">${day ? t.dayS : t.closedS}</p>${toRoom(t)}</div>`; }; // the free tool's day (decision 37), or the week's number
const failBox = (t) => `<div class="empty box">${ic('info')}<b>${t.loadErr}</b><button class="btn btn-gold" id="spRetry">${ic('refresh', 's')}${t.again}</button></div>`;

/* ---- the pictures the screens are made of ---- */
// every style its own picture: a design of the picked room first, then of any room (the style with the fewest designs chooses first)
function styPics() {
  const has = (l, s) => (l.styles || []).includes(s.v), n = (s) => visible().filter((l) => has(l, s)).length, used = new Set(), out = {};
  for (const s of STYLES.slice().sort((a, b) => n(a) - n(b))) { const d = designPic((l) => has(l, s) && l.room === S.st.room && !used.has(l.id)) || designPic((l) => has(l, s) && !used.has(l.id)) || designPic((l) => has(l, s)); if (d) { used.add(d[2].id); out[s.v] = d[0]; } }
  return out;
}
function styPic(s, own) { const u = own ? esc(own) : pimg(s.img); return u ? `<img src="${u}" alt="" loading="lazy" decoding="async">` : `<span class="sty-sw">${bars(((pals()[s.v] || [])[0] || { sw: ['#F1E6D6', '#D9C3A0', '#A9825A'] }).sw)}</span>`; }
// the room from above, one scale for every size (a bigger room looks bigger), its metres on it
function miniPlan(st) {
  const X = Math.max(st.L, st.W), Y = Math.min(st.L, st.W), k = Math.min(264 / Math.max(7, X), 190 / Math.max(5.2, Y)), w = X * k, h = Y * k, x = (320 - w) / 2, y = (244 - h) / 2 + 4, u = isAr() ? 'م' : 'm';
  const line = (a, b, c, d) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`; const T1 = 'font-family="Cairo,sans-serif" font-size="13" font-weight="700" fill="#2E2A1B" text-anchor="middle"';
  return `<svg viewBox="0 0 320 244" role="img" aria-label="${L10().areaL} ${nf(areaOf(st))}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#FFFDF9"/><g stroke="#E9DFCB">${Array.from({ length: Math.ceil(X) - 1 }, (_, i) => line(x + (i + 1) * k, y, x + (i + 1) * k, y + h)).join('')}${Array.from({ length: Math.ceil(Y) - 1 }, (_, i) => line(x, y + (i + 1) * k, x + w, y + (i + 1) * k)).join('')}</g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#005642" stroke-width="3" rx="2"/><path d="M${x + 14} ${y + h} v${-k * 0.9} a${k * 0.9} ${k * 0.9} 0 0 1 ${k * 0.9} ${k * 0.9}" fill="#F7EBD3" stroke="#C39E57" stroke-width="1.5"/>
    <text x="${160}" y="${y - 9}" ${T1}>${nf(X)} ${u}</text><text x="${x - 14}" y="${y + h / 2}" ${T1} transform="rotate(-90 ${x - 14} ${y + h / 2})">${nf(Y)} ${u}</text><text x="160" y="${y + h / 2 + 6}" ${T1} data-sf-css="font-size:18px;fill:#005642">${nf(areaOf(st))} ${isAr() ? 'م²' : 'm²'}</text></svg>`;
}
const counts = (st) => rules().counts[sizeCls(st)];
const getChips = (st, t) => Object.entries(counts(st)).filter(([, n]) => n).map(([k, n]) => `<span class="tag">${t.secs[k]} <b class="num">${nf(n)}</b></span>`).join('');

/* ================= the screens ================= */
const VIEW = {
  room: {
    can: (st) => !!st.room,
    body: (st, t) => spQ(t.qRoom, st.must && P(st.must) ? `${t.sRoom} ${esc(t.spAround(pname(P(st.must))))}.` : t.sRoom) + `<div class="opts sp-rooms">${studioRooms().map((o) => { const u = roomPic(o.v); return `<button class="opt" data-sp-room="${esc(o.v)}" aria-pressed="${st.room === o.v}">${u ? `<img src="${esc(u)}" alt="" decoding="async">` : `<span class="opt-ph">${ic('room')}</span>`}<span>${esc(roomName(o.v))}</span></button>`; }).join('')}</div>`,
  },
  size: {
    can: (st) => st.L >= 1.5 && st.W >= 1.5,
    body(st, t) {
      const cls = sizeCls(st), n = Math.min(10, Object.values(counts(st)).reduce((a, b) => a + b, 0));
      const dim = (k, l) => `<div class="field"><label for="sp${k}">${l}</label><div class="sp-num"><button data-sp-dim="${k}:-0.5" aria-label="${t.less} ${l}">${ic('minus', 's')}</button><input class="inp ltr" id="sp${k}" data-sp-in="${k}" type="number" inputmode="decimal" min="1.5" max="15" step="0.1" value="${Number(st[k])}"><span class="xs muted">${t.metre}</span><button data-sp-dim="${k}:0.5" aria-label="${t.more} ${l}">${ic('plus', 's')}</button></div></div>`;
      return spQ(t.qSize, t.sSize) + `<div class="sp-2"><div class="stack"><div class="sp-sizes">${[['s', 3, 3], ['m', 4, 4], ['l', 6, 5]].map(([k, a, b]) => `<button class="sp-size" data-sp-size="${a}x${b}" aria-pressed="${st.L === a && st.W === b}"><i data-sf-css="width:${a * 7}px;height:${b * 7}px"></i><b>${t.presets[k]}</b><span class="xs muted num">${nf(a)} × ${nf(b)}</span></button>`).join('')}</div>
        <div class="sp-dims">${dim('L', t.lenL)}${dim('W', t.widL)}</div>
        <div class="callout green">${ic('check')}<span><b>${t.sizeCls[cls]}</b> · ${t.piecesUp(nf(n))}</span></div></div><div class="sp-plan">${miniPlan(st)}</div></div>`;
    },
  },
  style: {
    can: (st) => !!(st.style && st.palette),
    body(st, t) {
      const pics = styPics(), P1 = (pals()[st.style] || []);
      return spQ(t.qStyle, t.sStyle) + `<div class="sp-style"><div class="sp-styles">${STYLES.filter((s) => (pals()[s.v] || []).length).map((s) => `<button class="opt" data-sp-data-sf-css="${s.v}" aria-pressed="${st.style === s.v}">${styPic(s, pics[s.v])}<span>${esc(styName(s.v))}</span></button>`).join('')}</div>
        <div class="sp-pal" id="spPal">${st.style ? `<div class="sp-room-p">${virtualRoom(st)}</div><b>${t.palOf(esc(styName(st.style)))}</b><p class="small muted">${esc(lv(PROFILE[st.style] || {}))}</p>
          <div class="sp-pals" role="group">${P1.map((p) => `<button class="sp-pl" data-sp-pal="${esc(p.id)}" aria-pressed="${st.palette === p.id}"><span class="sw">${bars(p.sw)}</span><span>${esc(lv(p))}</span></button>`).join('')}</div>`
        : `<div class="sp-room-p">${virtualRoom(Object.assign({}, st, { style: 'natural', palette: 'n1' }))}</div><p class="small muted">${t.pickStyle}</p>`}</div></div>`;
    },
  },
  budget: {
    can: () => shelfIn(),
    body(st, t) {
      if (!shelfIn()) return spQ(t.qBudget) + (st.shelfErr ? failBox(t) : waitBox);
      const rg = budgetRange(st), sp = rg.hi - rg.lo, r100 = (v) => Math.round(v / 100) * 100;
      if (!st.budget || st.budget[0] < rg.lo || st.budget[1] > rg.hi || st._rg !== rg.lo + '-' + rg.hi) { st.budget = [r100(rg.lo + sp * 0.2), r100(rg.lo + sp * 0.6)]; st._rg = rg.lo + '-' + rg.hi; }
      const step = sp > 20000 ? 500 : 100, tier = (i) => [r100(rg.lo + sp * i / 3), r100(rg.lo + sp * (i + 1) / 3)];
      return spQ(t.qBudget, t.budgetS(nf(rg.n), `${nf(areaOf(st))} ${isAr() ? 'م²' : 'm²'}`)) + `<div class="sp-bud"><div class="sp-tiers">${t.bTiers.map((n, i) => { const [a, b] = tier(i); return `<button class="sp-tier" data-sp-tier="${a}-${b}" aria-pressed="${st.budget[0] === a && st.budget[1] === b}"><b>${n}</b><span class="xs muted"><span class="num">${nf(a)} – ${nf(b)}</span><span class="cur-t"> ${isAr() ? 'ج.م' : 'EGP'}</span></span></button>`; }).join('')}</div>
        <div class="budget-box"><div class="budget-mid"><span class="small muted">${t.avgB}</span><b id="bMid">${money((st.budget[0] + st.budget[1]) / 2)}</b></div>
          <div class="range"><div class="dual"><div class="trk"></div><div class="fill" id="bfill2"></div><input type="range" id="sbmin" min="${rg.lo}" max="${rg.hi}" step="${step}" value="${st.budget[0]}" aria-label="${t.minL}"><input type="range" id="sbmax" min="${rg.lo}" max="${rg.hi}" step="${step}" value="${st.budget[1]}" aria-label="${t.maxL}"></div>
          <div class="range-vals"><span id="bLo"></span><span id="bHi"></span></div></div></div>
        <div class="sp-get"><b class="small">${t.willGet}</b><div class="row">${getChips(st, t)}</div></div></div>`;
    },
    after: () => budgetWire(),
  },

  /* ---- one piece in the shopper's room ---- */
  pick: {
    can: (st) => !!st.pid && realOpen(),
    body(st, t) {
      if (!realOpen()) return shutBox(t);
      if (!shelfIn()) return spQ(t.qPick) + (st.shelfErr ? failBox(t) : waitBox);
      const q = fold(st.q), cur = st.node, trail = []; let c = cur; while (c && node(c)) { trail.unshift(c); c = node(c).parent; }
      const row = (ids, on, all) => `<div class="sp-chips" role="group"><button class="chip" data-sp-node="${all}" aria-pressed="${!on}">${t.all}</button>${ids.filter((id) => node(id) && node(id).n).map((id) => `<button class="chip" data-sp-node="${Number(id)}" aria-pressed="${on === id}">${esc(lv(node(id)))}</button>`).join('')}</div>`;
      const rows = [row(S.data.roots, trail[0] || 0, 0)]; const under = trail[1] && node(trail[1]).kids.length ? trail[1] : trail[0]; if (trail[0] && node(trail[0]).kids.length) rows.push(row(node(trail[0]).kids, trail[1] || 0, trail[0])); if (under && under !== trail[0]) rows.push(row(node(under).kids, trail[2] || 0, under));
      const got = onSale().filter((p) => (!cur || inNode(p, cur)) && (!q || fold(p.ar).includes(q) || fold(p.en).includes(q))), list = q ? got : mixed(got), n = st.shown || 24;
      return spQ(t.qPick, t.sPick) + `<div class="sp-find"><div class="search">${ic('search')}<input id="spFind" type="search" autocomplete="off" placeholder="${t.find}" aria-label="${t.find}" value="${esc(st.q || '')}"></div></div>${rows.join('')}
        ${list.length ? `<div class="ptiles">${list.slice(0, n).map((p) => pieceTile(p, st.pid === p.id)).join('')}</div>${list.length > n ? `<div class="see-more"><button class="btn btn-line btn-l" id="spMore">${t.morePieces(nf(list.length - n))}</button></div>` : ''}` : `<div class="empty box">${ic('search')}<p>${t.noFind}</p></div>`}`;
    },
  },
  photo: {
    can: (st) => realOpen() && (!!st.photo || (!!st.noPhoto && !!st.room)),
    body(st, t) {
      if (!realOpen()) return shutBox(t);
      const rooms = `<div class="sp-np"><b class="small">${t.noPhotoS}</b><div class="row">${studioRooms().map((o) => `<button class="chip" data-sp-vroom="${esc(o.v)}" aria-pressed="${!!st.noPhoto && st.room === o.v}">${esc(roomName(o.v))}</button>`).join('')}</div></div>`;
      const act = `<div class="sp-up">${coarse() ? `<label class="btn btn-gold btn-l">${ic('camera')}${t.camera}<input type="file" accept="image/*" capture="environment" data-sp-photo hidden></label>` : ''}<label class="btn ${coarse() ? 'btn-line' : 'btn-gold'} btn-l">${ic('image')}${t.gallery}<input type="file" accept="image/*" data-sp-photo hidden></label></div>`;
      return spQ(t.qPhoto, t.sPhoto) + (st.photo ? `<div class="sp-photo"><img src="${esc(st.photo)}" alt="${t.yourRoom}" data-sf-css="aspect-ratio:${st.pw}/${st.ph}"><label class="btn btn-line">${ic('refresh', 's')}${t.changePhoto}<input type="file" accept="image/*" data-sp-photo hidden></label></div><p class="small muted sp-c">${t.photoOk}</p>`
        : `<div class="sp-drop" id="spDrop"><span class="sp-ico big">${ic('camera')}</span>${act}<span class="xs muted sp-fine">${t.dropIt}</span></div><ul class="sp-tips">${[['door', 0], ['sun', 1], ['check', 2]].map(([i, k]) => `<li>${ic(i, 's')}<span>${t.tips[k]}</span></li>`).join('')}</ul>`)
        + `<p class="xs muted sp-c">${ic('info', 's')} ${t.photoPriv}</p>${st.photo ? '' : `<div class="sp-or"><button class="btn btn-ghost" id="spNoPhoto" aria-expanded="${!!st.noPhoto}">${t.noPhoto}</button>${st.noPhoto ? rooms : ''}</div>`}`;
    },
  },
  place: {
    can: (st) => !!st.spot && !!P(st.pid) && realOpen(),
    body(st, t) {
      const p = P(st.pid); if (!p) return `<div class="empty box">${ic('info')}<b>${t.gonePiece}</b></div>`;
      return `<div class="sp-place"><div class="sp-cv"><div class="sp-canvas" id="spCanvas" data-sf-css="${boxOf(st)}">${baseOf(st)}<span class="sp-piece" id="spPiece" data-sf-css="left:${st.spot.x}%;top:${st.spot.y}%;width:${st.scale}%"><img src="${pimg(p.id)}" alt="${esc(pname(p))}" draggable="false"></span></div></div>
        <div class="sp-side">${spQ(t.qPlace, t.sPlace)}<div class="field"><label for="spScale">${t.sizeOf}</label><div class="sp-num"><button data-sp-scale="-4" aria-label="${t.less}">${ic('minus', 's')}</button><input type="range" id="spScale" min="8" max="90" value="${st.scale}"><button data-sp-scale="4" aria-label="${t.more}">${ic('plus', 's')}</button></div></div>${pieceLine(p, t)}</div></div>`;
    },
    after: () => placeWire(),
  },

  /* ---- what came out ---- */
  result: { can: () => true, body: (st, t) => (st.path === 'room' ? roomResult(st, t) : pieceResult(st, t)), foot: (st, t) => (st.path === 'room' ? roomFoot(st, t) : pieceFoot(st, t)), after: (st) => compareWire(st) },
  added: {
    can: () => true,
    body(st, t) {
      const a = st.added || { ids: [], n: 0, failed: [] };
      return `<div class="sp-done"><span class="sp-ok">${ic('check')}</span><h2>${t.addedT(nf(a.n))}</h2><p class="muted">${t.addedS}</p><div class="thumbs">${a.ids.slice(0, 8).map((id) => `<img src="${pimg(id)}" alt="">`).join('')}</div>${tierHint(a.sum || 0, false)}
        ${a.failed.length ? `<div class="callout">${ic('info')}<span><b>${t.addedNot}</b> ${a.failed.map(esc).join('، ')}</span></div>` : ''}</div>`;
    },
    foot: (st, t) => `<button class="btn btn-line btn-l" id="spBack">${ic('back', 'flip')}<span>${st.path === 'room' ? t.backTo : t.backToPic}</span></button><span class="sp-n"></span><button class="btn btn-ghost btn-l" data-sp-x>${t.goOn}</button><button class="btn btn-gold btn-l" id="spCart">${ic('cart')}${t.toCart}</button>`,
  },
};

/* ---- small parts ---- */
const coarse = () => window.matchMedia('(pointer:coarse)').matches;
const fold = (s) => String(s || '').toLowerCase().replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652\u0640]/g, '').trim();
// one of every kind in turn, the kinds with the most pieces first (a store lists its newest: twenty cushions in a row)
function mixed(list) { const by = new Map(), out = []; for (const p of list) { const k = p.cat || 0; if (!by.has(k)) by.set(k, []); by.get(k).push(p); } const g = [...by.values()].sort((a, b) => b.length - a.length); for (let i = 0; out.length < list.length; i++) for (const x of g) if (x[i]) out.push(x[i]); return out; }
const pieceTile = (p, on) => `<button class="ptile" data-sp-pid="${p.id}" aria-pressed="${on}"><img src="${pimg(p.id)}" alt="" loading="lazy" decoding="async"><div><b>${esc(pname(p))}</b>${p.dims ? `<span class="size-t">${dimTxt(p)}</span>` : ''}<span class="pr">${priceOf(p)}</span></div></button>`;
const pieceLine = (p, t) => `<div class="sp-line"><img src="${pimg(p.id)}" alt=""><div><b>${S.st.fixed ? esc(pname(p)) : `<a href="${esc(purl(p))}" target="_blank" rel="noopener" title="${t.seePage}">${esc(pname(p))}</a>`}</b>${p.dims ? `<span class="size-t">${t.sizeL}: <span class="num">${dimTxt(p)}</span></span>` : ''}<span class="pr">${priceOf(p)}</span></div></div>`;
// the picture's own shape: as wide as it can be, never taller than the window leaves for it (wide = the shape the shoppers' tool draws wide in)
const wideOf = () => (S.settings && S.settings.wide) || [4, 3];
const shapeOf = (st) => (st.photo ? [st.pw || 4, st.ph || 3] : wideOf());
const boxOf = (st) => { const [w, h] = shapeOf(st); return `aspect-ratio:${w}/${h};--ar:${(w / h).toFixed(3)}`; };
const baseOf = (st) => (st.photo ? `<img class="base" src="${esc(st.photo)}" alt="${L10().yourRoom}">` : virtualRoom(Object.assign({}, st, { style: st.style || 'natural', palette: st.palette || 'n1' })));
// where a piece usually stands: a lamp hangs, a picture is on the wall, the rest is on the floor
function startSpot(st) {
  const p = P(st.pid); if (!p || st.spotOf === p.id) return; const at = (ids) => ids.some((c) => inNode(p, c));
  st.spot = at(CH) ? { x: 50, y: 20 } : at(WALLDEC.concat(WL)) ? { x: 50, y: 36 } : at(RUG.concat(MAT)) ? { x: 50, y: 84 } : { x: 50, y: 68 }; st.scale = at(CH) ? 26 : at(WALLDEC.concat(WL, CUSH, OBJ)) ? 20 : at(RUG) ? 50 : 38; st.spotOf = p.id;
}
// the shopper's photo: turned the right way up by the browser, cut to the nearest of the tool's shapes (so «قبل» lies exactly over «بعد»), light enough to send
const shapes = () => { const [a, b] = wideOf(); return [[a, b], [b, a], [1, 1]]; };
function takePhoto(file, done) {
  if (!file || !/^image\//.test(file.type || 'image/')) { toast(L10().badPhoto); return; }
  const im = {}, bit = createImageBitmap(file); bit.catch(() => toast(L10().badPhoto));
  im.onload = () => {
    const W = im.naturalWidth, H = im.naturalHeight, r = W / H, [a, b] = shapes().sort((x, y) => Math.abs(Math.log(x[0] / x[1] / r)) - Math.abs(Math.log(y[0] / y[1] / r)))[0], s = a / b;
    const cw = r > s ? H * s : W, ch = r > s ? H : W / s, k = Math.min(1, 1400 / Math.max(cw, ch)), c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(ch * k);
    c.getContext('2d').drawImage(im.bit, (W - cw) / 2, (H - ch) / 2, cw, ch, 0, 0, c.width, c.height); done({ photo: c.toDataURL('image/jpeg', 0.84), w: a, h: b });
  };
  bit.then((b) => { im.bit = b; im.naturalWidth = b.width; im.naturalHeight = b.height; im.onload(); });
}

/* ---- the whole room: its picture, its plan, its pieces ---- */
function whyChips(st, picks) {
  const t = L10(), on = picks.filter((x) => x.on), out = []; if (!on.length) return '';
  const styN = on.filter((x) => P(x.id).styles?.includes(st.style)).length; if (styN) out.push(t.whyStyle(nf(styN), nf(on.length), esc(styName(st.style))));
  const fm = [...new Set(on.filter((x) => x.sec === 'furniture').map((x) => P(x.id).mat))]; if (fm.length === 1 && fm[0] !== 'mixed' && t.mats[fm[0]]) out.push(t.whyMat(t.mats[fm[0]]));
  const pal = (pals()[st.style] || []).find((p) => p.id === st.palette); if (pal) { const cs = [...new Set(on.flatMap((x) => P(x.id).colors || []).filter((c) => pal.tags.includes(c)))].slice(0, 3); if (cs.length) out.push(t.whyPal(cs.map((c) => esc(colorName(c))).join('، '))); }
  const mk = {}; on.forEach((x) => { const m = P(x.id).maker; if (m) mk[m] = (mk[m] || 0) + 1; }); const top = Object.entries(mk).sort((a, b) => b[1] - a[1])[0]; if (top && top[1] > 1) out.push(t.whyMaker(nf(top[1]), `<span class="ltr">${esc(top[0])}</span>`));
  if (on.every((x) => P(x.id).dims)) out.push(t.whyFit);
  return `<div class="chips-why">${out.map((x) => `<span class="tag b-ok">${ic('check', 's')}${x}</span>`).join('')}</div>`;
}
const resTotals = (picks) => { const on = picks.filter((x) => x.on); return { sub: on.reduce((s, x) => s + P(x.id).price * x.qty, 0), n: on.reduce((s, x) => s + x.qty, 0) }; }; // the discount is the cart's (decision 16 — the hint under it)
const roomLine = (st) => `${roomName(st.room)} ${nf(st.L)}×${nf(st.W)} ${isAr() ? 'م' : 'm'} · ${styName(st.style)}`;
const picksText = (picks) => picks.filter((x) => x.on).map((x) => `- ${pname(P(x.id))} ×${x.qty}: ${purl(P(x.id))}`).join('\n');
function resRow(x, i) {
  const p = P(x.id), t = L10();
  return `<div class="item" id="srow-${i}"><label class="ckw"><input type="checkbox" class="ck" data-sp-ck="${i}" ${x.on ? 'checked' : ''} aria-label="${esc(pname(p))}"></label>
   <div class="th"><img src="${pimg(x.id)}" alt="" loading="lazy" decoding="async"><span class="n num">${nf(i + 1)}</span></div>
   <div><div class="nm"><a href="${esc(purl(p))}" target="_blank" rel="noopener">${esc(pname(p))}</a></div>
    ${p.maker ? `<div class="mk">${ic('store', 's')} <span>${t.by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>` : ''}${x.id === S.st.must ? `<span class="tag b-gold">${t.spMine}</span>` : ''}
    <div class="row" data-sf-css="gap:6px;margin-top:2px">${p.dims ? `<span class="size-t">${t.sizeL}: <span class="num">${dimTxt(p)}</span></span><span class="fit">${ic('check', 's')}${t.fits}</span>` : `<span class="fit no">${t.noSize}</span>`}</div>
    ${optLine(p)}<div class="bot"><span class="pr">${priceOf(p)}${x.qty > 1 ? ` <span class="xs muted num">×${nf(x.qty)}</span>` : ''}</span>${(x.alts || []).length > 1 ? `<button class="swap" data-sp-swap="${i}">${ic('swap', 's')}${t.swap}</button>` : ''}</div></div></div>`;
}
const SECS = ['furniture', 'rugs', 'cushions', 'lighting', 'decor'];
function roomResult(st, t) {
  const picks = st.picks || []; if (!picks.length) return waitBox;
  const pal = (pals()[st.style] || []).find((p) => p.id === st.palette), view = st.view || 'prev', tabs = [['prev', 'grid', t.viewPrev], ['plan', 'ruler', t.viewPlan], ...(realOpen() ? [['real', 'spark', t.viewReal]] : [])];
  const pic = view === 'plan' ? planView(st, picks) : view === 'real' ? realRoom(st, t) : roomCanvas(st, picks, { anim: st.anim }); st.anim = false;
  return `<div class="sp-res"><div class="sp-see"><div class="seg" role="group">${tabs.map(([v, i, l]) => `<button data-sp-view="${v}" aria-pressed="${v === view}">${ic(i, 's')}${l}</button>`).join('')}</div>${pic}
      <div class="row sp-tags"><span class="tag b-green">${esc(roomName(st.room))}</span><span class="tag num">${nf(st.L)}×${nf(st.W)} ${isAr() ? 'م' : 'm'}</span><span class="tag">${esc(styName(st.style))}</span>${pal ? `<span class="tag"><span class="sw">${bars(pal.sw)}</span>${esc(lv(pal))}</span>` : ''}</div>
      <div class="sp-acts"><button class="btn btn-line" id="spAnother">${ic('refresh', 's')}${t.spAnother}</button><button class="btn btn-line" id="spEdit">${ic('edit', 's')}${t.spEdit}</button><button class="btn btn-line" id="spSave">${ic('heart', 's')}${t.spSave}</button><a class="btn btn-line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(roomLine(st) + '\n' + picksText(picks))}">${ic('share', 's')}${t.spShare}</a></div>
      <div class="sp-more"><b class="small">${t.why}</b>${whyChips(st, picks)}${footMeter(st, picks)}</div></div>
    <div class="sp-list"><div class="row between"><h3>${t.piecesT(nf(picks.filter((x) => x.on).length))}</h3><span class="tag ${resTotals(picks).sub <= (st.budget || [0, 1e9])[1] ? 'b-ok' : 'b-warn'}">${resTotals(picks).sub <= (st.budget || [0, 1e9])[1] ? t.spInBudget : t.spOver}</span></div>
      ${SECS.filter((sc) => picks.some((x) => x.sec === sc)).map((sc) => `<div class="grp"><h4>${t.secs[sc]}</h4>${picks.map((x, i) => (x.sec === sc ? resRow(x, i) : '')).join('')}</div>`).join('')}
      <p class="note">${ic('info')}<span><b>${t.note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p></div></div>`;
}
function roomFoot(st, t) {
  const tt = resTotals(st.picks || []), text = (isAr() ? `أهلاً، عايز أطلب تصميم ${roomLine(st)} من تخيّل مع ابتكر:\n` : `Hi, I'd like to order this design (${roomLine(st)}) from Imagine with Ibtekr:\n`) + picksText(st.picks || []);
  return `<div class="sp-sum"><div><span class="xs muted">${t.total}</span><b>${money(tt.sub)}</b></div><div class="sp-hint">${tierHint(tt.sub)}</div></div>
    <a class="icon-btn sp-wa" href="${waLink(text)}" target="_blank" rel="noopener" aria-label="${t.spWa}" title="${t.spWa}">${ic('wa')}</a><button class="btn btn-gold btn-l sp-nx" data-sp-add ${tt.n ? '' : 'disabled'}>${ic('cart')}${t.addN(nf(tt.n))}</button>`;
}
function openStSwap(i) {
  const x = S.st.picks[i], cur = P(x.id), t = L10();
  openLayer(`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sst">${sheetHead('sst', t.swapTitle, isAr() ? 'بدائل بتناسب مقاس أوضتك وستايلك' : 'Alternatives that fit your room and style')}
   <div class="sheet-body"><div class="alts">${(x.alts || []).filter((id) => P(id)).map((id) => (id === x.id ? `<button aria-pressed="true" disabled><img src="${pimg(id)}" alt=""><span><b>${esc(pname(cur))}</b><span class="mk ltr">${esc(cur.maker)}</span><span class="pr">${money(cur.price)}</span></span><span class="tag b-green">${t.current}</span></button>` : altRow(P(id), cur, `data-sp-alt="${i}:${id}"`))).join('')}</div></div></div></div>`);
}

/* ---- a real picture (ai-images imagine_shop) ---- */
// the design a picture belongs to: a change in it = a new picture
function realSig(st) {
  const ids = st.path === 'piece' ? [st.pid, st.spot ? `${st.spot.x},${st.spot.y},${st.scale}` : ''] : (st.picks || []).filter((x) => x.on).map((x) => x.id);
  return [st.path, st.room, st.style, st.palette, ids.join(','), st.photo ? st.photo.length : 0].join('|');
}
function realBody(st) {
  const pal = st.style ? (pals()[st.style] || []).find((p) => p.id === st.palette) : null, mine = isPhoto(st.photo) && (st.path === 'piece' || st.inMine !== false);
  const body = { style: st.style || null, palette: pal ? pal.sw.filter((c) => /^#[0-9A-Fa-f]{6}$/.test(c)).slice(0, 5) : [] };
  if (st.room) body.room = st.room;
  if (st.path === 'piece') { body.items = [st.pid]; body.style = null; body.palette = []; if (st.spot) body.spot = { x: st.spot.x, y: st.spot.y, w: st.scale }; }
  else {
    const rank = { furniture: 1, rugs: 2, lighting: 3, cushions: 4, decor: 5 };
    body.items = (st.picks || []).filter((x) => x.on).sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0) || (rank[a.sec] || 9) - (rank[b.sec] || 9)).map((x) => x.id).slice(0, 5);
    body.size = { L: st.L, W: st.W };
  }
  if (mine) { body.photo = st.photo; body.shape = st.pw === st.ph ? 'square' : st.pw < st.ph ? 'tall' : 'wide'; if (st.path === 'piece') delete body.room; }
  return body;
}
const realNow = (st) => (st.real && st.real.sig === realSig(st) ? st.real : null);
const realWord = (r) => (r.error === 'week' || r.error === 'closed' ? 'realWeek' : r.error === 'today' ? 'realToday' : r.error === 'day' ? 'realDay' : r.status === 429 ? 'realMany' : r.result === 'refused' ? 'realRefused' : 'realErr');
async function realMake() {
  const st = S.st, sig = realSig(st), me = ++SP.gen, mine = isPhoto(st.photo) && (st.path === 'piece' || st.inMine !== false), all = st.path === 'piece' ? 1 : (st.picks || []).filter((x) => x.on).length;
  const show = () => { if (SP.open && S.st === st) spDraw(); };
  st.real = { sig, state: 'busy', at: Date.now(), base: mine ? st.photo : null }; show(); busyTick(st);
  const r = await IBImagineAPI.real(realBody(st));
  if (me !== SP.gen && (!st.real || st.real.sig !== sig)) return;
  const ok = r.ok && r.result === 'ok' && /^data:image\//.test(r.image || '');
  st.real = ok ? { sig, state: 'done', img: r.image, base: mine ? st.photo : null, some: r.pieces > 0 && r.pieces < all ? [r.pieces, all] : null } : { sig, state: 'err', word: realWord(r) }; // some: a model takes only so many photos at a time — the design's main pieces first
  if (ok) IBImagineAPI.track('made'); else if (['week', 'closed', 'today'].includes(r.error)) Object.assign(S.settings, { roomOpen: false, roomWhy: r.error === 'today' ? 'today' : null });
  if (SP.open && S.st === st) return spDraw();
  // the window was closed meanwhile: a word, and the way back to it
  toast(ok ? L10().ready : L10()[st.real.word], 9000);
  if (ok) { const b = document.createElement('button'); b.className = 'toast-b'; b.dataset.spOpen = st.path; b.textContent = L10().openIt; F.id('toast').append(b); }
}
// while it is made: the words move on and the line fills, slower and slower — it never says it is done before it is
function busyTick(st) {
  const go = () => { const R = st.real, el = SP.open && S.st === st && F.id('spBusy'); if (!R || R.state !== 'busy') return; if (el) { const s = (Date.now() - R.at) / 1000, w = L10().busyS; el.querySelector('i').style.width = Math.round(94 * (1 - Math.exp(-s / 28))) + '%'; el.querySelector('span').textContent = w[Math.min(w.length - 1, Math.floor(s / 9))]; } setTimeout(go, 700); };
  setTimeout(go, 60);
}
const busyBox = (t, words) => `<div class="sp-busy" id="spBusy" role="status"><b>${words}</b><span>${t.busyS[0]}</span><em class="progress"><i data-sf-css="width:3%"></i></em></div>`;
// before and after: one picture over the other, the line where the finger is
const compareBox = (R, st, t) => `<div class="sp-ba" id="spBa" data-sf-css="${boxOf(R.base ? st : { photo: null })};--x:50%"><img src="${esc(R.img)}" alt="${t.after}">${R.base ? `<img class="b" src="${esc(R.base)}" alt="${t.before}"><i class="ln">${ic('compare', 's')}</i><span class="tag l">${t.before}</span><span class="tag r">${t.after}</span><input type="range" min="0" max="100" value="50" aria-label="${t.drag}">` : ''}</div>`;
function compareWire() { const b = F.id('spBa'), i = b && b.querySelector('input'); if (i) i.oninput = () => b.style.setProperty('--x', i.value + '%'); }
function realRoom(st, t) {
  const R = realNow(st), mine = isPhoto(st.photo);
  if (R && R.state === 'done') return `${compareBox(R, st, t)}${R.some ? `<p class="small" id="spSome">${t.realSome(nf(R.some[0]), nf(R.some[1]))}</p>` : ''}<p class="xs muted">${ic('info', 's')} ${t.aiNote}</p><div class="row"><button class="btn btn-line" id="spDown">${ic('download', 's')}${t.saveIt}</button><button class="btn btn-ghost" id="spReal">${ic('refresh', 's')}${t.realAgain}</button></div>`;
  if (R && R.state === 'busy') return `<div class="sp-canvas" data-sf-css="${boxOf(mine && st.inMine !== false ? st : { photo: null })}">${mine && st.inMine !== false ? baseOf(st) : virtualRoom(st)}${busyBox(t, t.busyR)}</div>`;
  return `<div class="sp-ask"><span class="sp-ico big">${ic('spark')}</span><b>${t.realT}</b><span class="small muted">${t.realS}</span>
    <div class="sp-where" role="group"><label class="chip ${mine && st.inMine !== false ? 'on' : ''}">${ic('camera', 's')}${t.realMine}<input type="file" accept="image/*" data-sp-photo hidden></label><button class="chip" id="spVirtual" aria-pressed="${!mine || st.inMine === false}">${ic('room', 's')}${t.realVirtual}</button></div>
    ${mine && st.inMine !== false ? `<img class="sp-thumb" src="${esc(st.photo)}" alt="${t.yourRoom}"><span class="xs muted">${t.photoPriv}</span>` : ''}${R && R.state === 'err' ? `<div class="callout">${ic('info', 's')}<span>${t[R.word]}</span></div>` : ''}
    ${realOpen() ? `<button class="btn btn-gold btn-l" id="spReal">${ic('spark')}${t.realBtn}</button><span class="xs muted">${t.takes}</span>` : ''}</div>`; // used up while it was asked for: no button that would only be refused
}
function pieceResult(st, t) {
  const p = P(st.pid), R = realNow(st); if (!p) return `<div class="empty box">${ic('info')}<b>${t.gonePiece}</b></div>`;
  const alike = R && R.state === 'done' ? onSale().filter((q) => q.cat && q.cat === p.cat && q.id !== p.id).slice(0, 8) : [];
  const pic = R && R.state === 'done' ? compareBox(R, st, t) : `<div class="sp-canvas" data-sf-css="${boxOf(st)}">${baseOf(st)}<span class="sp-piece ${R && R.state === 'busy' ? 'wait' : ''}" data-sf-css="left:${st.spot.x}%;top:${st.spot.y}%;width:${st.scale}%"><img src="${pimg(p.id)}" alt=""></span>${R && R.state === 'busy' ? busyBox(t, t.busyT) : ''}</div>`;
  return `<div class="sp-place"><div class="sp-cv">${pic}</div><div class="sp-side">${R && R.state === 'err' ? `<div class="callout">${ic('info')}<span>${t[R.word]}</span></div>${realOpen() ? `<button class="btn btn-gold btn-l" id="spReal">${ic('refresh', 's')}${t.again}</button>` : toRoom(t)}` : ''}${pieceLine(p, t)}${optLine(p)}
      ${R && R.state === 'done' ? `${R.base ? `<p class="xs muted sp-fine2">${ic('compare', 's')} ${t.drag}</p>` : ''}<div class="sp-acts"><button class="btn btn-line" id="spMove">${ic('pin', 's')}${t.movePiece}</button><button class="btn btn-line" id="spDown">${ic('download', 's')}${t.saveIt}</button><button class="btn btn-line" id="spShareIt">${ic('share', 's')}${t.spShare}</button>${st.fixed ? '' : `<button class="btn btn-line" id="spOther">${ic('swap', 's')}${t.another}</button>`}</div><p class="xs muted">${ic('info', 's')} ${t.aiNote}</p>
      ${alike.length ? `<div class="sp-alike"><b class="small">${t.alike}</b><div class="strip">${alike.map((q) => `<button data-sp-try="${q.id}" aria-label="${esc(pname(q))}"><img src="${pimg(q.id)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div></div>` : ''}` : ''}</div></div>`;
}
const pieceFoot = (st, t) => { const p = P(st.pid); return `<button class="btn btn-line btn-l sp-bk" id="spBack">${ic('back', 'flip')}<span>${t.movePiece}</span></button><span class="sp-n"></span><button class="btn btn-gold btn-l sp-nx" data-sp-add ${p && !isOOS(p.id) ? '' : 'disabled'}>${ic('cart')}${p ? t.addThis(money(p.price)) : ''}</button>`; };

/* ================= what a press does ================= */
function budgetWire() {
  const mn = F.id('sbmin'), mx = F.id('sbmax'); if (!mn) return; const lo = +mn.min, hi = +mn.max, stp = +mn.step, t = L10();
  const paint = (user) => {
    let a = +mn.value, b = +mx.value; if (a > b - stp) { if (F.active() === mn) { a = b - stp; mn.value = a; } else { b = a + stp; mx.value = b; } } S.st.budget = [a, b];
    const f = F.id('bfill2'), p1 = (a - lo) / (hi - lo) * 100, p2 = (b - lo) / (hi - lo) * 100; f.style.insetInlineStart = p1 + '%'; f.style.width = (p2 - p1) + '%';
    F.id('bLo').innerHTML = `<i class="xs muted">${t.minL}</i>${money(a)}`; F.id('bHi').innerHTML = `<i class="xs muted">${t.maxL}</i>${money(b)}`; F.id('bMid').innerHTML = money((a + b) / 2);
    if (user === true) F.qa('[data-sp-tier]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.spTier === a + '-' + b));
  };
  mn.oninput = mx.oninput = () => paint(true); paint();
}
// the piece on the photo: dragged by a finger or a mouse, moved by the arrows, put where the photo is pressed
function placeWire() {
  const cv = F.id('spCanvas'), pc = F.id('spPiece'), rg = F.id('spScale'); if (!cv || !pc) return; const st = S.st, r1 = (v) => Math.round(v * 10) / 10;
  const put = (x, y) => { st.spot = { x: r1(Math.max(2, Math.min(98, x))), y: r1(Math.max(2, Math.min(98, y))) }; pc.style.left = st.spot.x + '%'; pc.style.top = st.spot.y + '%'; };
  const at = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 100, (e.clientY - b.top) / b.height * 100]; };
  let d = null, moved = false; pc.tabIndex = 0; pc.setAttribute('role', 'button'); pc.setAttribute('aria-label', L10().sPlace);
  pc.onpointerdown = (e) => { const [x, y] = at(e); d = { dx: st.spot.x - x, dy: st.spot.y - y }; moved = true; pc.classList.add('drag'); try { pc.setPointerCapture(e.pointerId); } catch (err) { /* an old browser: it follows while the finger is on it */ } e.preventDefault(); };
  pc.onpointermove = (e) => { if (!d) return; const [x, y] = at(e); put(x + d.dx, y + d.dy); };
  pc.onpointerup = pc.onpointercancel = () => { d = null; pc.classList.remove('drag'); };
  cv.onclick = (e) => { if (moved) { moved = false; return; } const [x, y] = at(e); put(x, y); };
  pc.onkeydown = (e) => { const m = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]; if (!m) return; e.preventDefault(); put(st.spot.x + m[0], st.spot.y + m[1]); };
  const size = (v) => { st.scale = Math.max(8, Math.min(90, Math.round(v))); pc.style.width = st.scale + '%'; rg.value = st.scale; }; rg.oninput = () => size(+rg.value);
  F.qa('[data-sp-scale]').forEach((b) => { b.onclick = () => size(st.scale + +b.dataset.spScale); });
}
const imgFile = (url) => F.file(url, 'imagine-ibtekr');
function saveImg(url) { const f = imgFile(url); if (!f) return; const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
async function shareImg(st) {
  const p = P(st.pid), text = pname(p) + '\n' + purl(p), R = realNow(st); if (!R || !R.img) return;
  try { const f = imgFile(R.img); if (f && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
function designNow() { // the pieces that fit, a breath to see it, then the room
  const st = S.st, t = L10(), b = F.id('spB'), at = Date.now(); st.seed = 0; st.prev = []; const picks = designRoom(st); if (!picks.length) { toast(t.noFit, 5000); return; }
  F.id('spF').innerHTML = ''; b.innerHTML = `<div class="sp-gen" role="status">${MOTIF}<h2>${t.genT}</h2><div class="sp-genl">${t.genSteps.map((s, i) => `<span data-sf-css="animation-delay:${i * 340}ms">${ic('check', 's')}${s}</span>`).join('')}</div><em class="progress"><i></i></em></div>`;
  setTimeout(() => { if (!SP.open || S.st !== st) return; st.picks = picks; st.layout = {}; st.anim = true; st.view = 'prev'; spGo(flow().length); }, Math.max(0, 1500 - (Date.now() - at)));
}
async function spAdd(btn) {
  const st = S.st, all = st.path === 'piece' ? [{ id: st.pid, qty: 1 }] : st.picks.filter((x) => x.on).map((x) => ({ id: x.id, qty: x.qty })); if (!all.length) return;
  const r = await buy(all, null, btn, true); if (!r || !r.n) return; IBImagineAPI.track(st.path === 'piece' ? 'cart_piece' : 'cart_room'); if (S.st !== st) return; st.added = r;
  if (SP.open) { st.i = flow().length; spGo(st.i + 1); }
}
function gotPhoto(k) {
  const st = S.st; keepPhoto(k); st.photo = k.photo; st.pw = k.w; st.ph = k.h; st.noPhoto = false; st.inMine = true;
  if (here() === 'photo') { startSpot(st); spGo(st.i + 1); } else spDraw();
}
let tapT = 0; const soon = (i) => { clearTimeout(tapT); tapT = setTimeout(() => { if (SP.open && S.st.i === i) spNext(); }, 260); }; // one press on a picture is an answer: the next step comes by itself
function spNext() {
  const st = S.st, k = here(), V = VIEW[k]; if (!V || !V.can(st)) return;
  if (k === 'pick' || k === 'photo') startSpot(st);
  if (st.i < flow().length - 1) return spGo(st.i + 1);
  if (st.path === 'room') return designNow();
  spGo(flow().length); if (!realNow(st) || st.real.state === 'err') realMake();
}
F.on('click', (e) => {
  const o = e.target.closest && e.target.closest('[data-sp-open]'); if (o) { F.id('toast').hidden = true; openStudio(o.dataset.spOpen, SP.opt || {}); return; }
  if (!SP.open) return; const t = e.target.closest('button,a,label,[data-sp-x],[data-sjump]'); if (!t) return; const d = t.dataset, st = S.st, w = L10();
  if ('spX' in d) return spClose();
  if (d.sjump !== undefined) { const row = F.id('srow-' + d.sjump); if (row) { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); row.classList.add('lit'); setTimeout(() => row.classList.remove('lit'), 1600); } return; }
  if (t.id === 'spNext') return spNext();
  if (t.id === 'spBack' || t.id === 'spMove') return spGo(st.i - 1);
  if (d.spGo !== undefined) return spGo(+d.spGo);
  if (t.id === 'spNew') { const kind = SP.kind; clearTimeout(tapT); S.st = SP.mem[kind] = fresh(kind, SP.opt || {}); S.st.i = 0; const by = pushed() - 1; if (by > 0) history.go(-by); spDraw('back'); return; }
  if (t.id === 'spRetry') { if (SP.wait) return void SP.wait.again(); st.shelfErr = false; spDraw(); ensureShelf().then((ok) => { st.shelfErr = !ok; spDraw(); }); return; }
  if (t.id === 'spToRoom') { spSwitch('room'); return; }
  if (d.spRoom) { if (st.room !== d.spRoom) { st.room = d.spRoom; st.budget = null; } spDraw(); return soon(st.i); }
  if (d.spSize) { [st.L, st.W] = d.spSize.split('x').map(Number); st.budget = null; return spDraw(); }
  if (d.spDim) { const [k, by] = d.spDim.split(':'); st[k] = Math.round(Math.max(1.5, Math.min(15, st[k] + +by)) * 10) / 10; st.budget = null; return spDraw(); }
  if (d.spStyle) { if (st.style !== d.spStyle) { st.style = d.spStyle; st.palette = (pals()[st.style] || [{}])[0].id || null; st.budget = null; } spDraw(); const p = F.id('spPal'); if (p && window.innerWidth < 860) p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
  if (d.spPal) { st.palette = d.spPal; st.budget = null; return spDraw(); }
  if (d.spTier) { st.budget = d.spTier.split('-').map(Number); return spDraw(); }
  if (d.spNode !== undefined) { st.node = +d.spNode || null; st.shown = 24; return spDraw(); }
  if (t.id === 'spMore') { st.shown = (st.shown || 24) + 24; return spDraw(); }
  if (d.spPid) { st.pid = +d.spPid; spDraw(); return soon(st.i); }
  if (t.id === 'spNoPhoto') { st.noPhoto = !st.noPhoto; if (st.noPhoto && !st.room) { const p = P(st.pid); st.room = (p && roomFor(p)) || (studioRooms()[0] || {}).v || null; } spDraw(); const b = F.id('spB'); if (st.noPhoto) b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); return; }
  if (d.spVroom) { st.room = d.spVroom; return spDraw(); }
  if (d.spView) { st.view = d.spView; return spDraw(); }
  if (t.id === 'spAnother') { st.seed = (st.seed || 0) + 1; st.prev = [...(st.prev || []), ...st.picks.map((x) => x.id)].slice(-40); st.picks = designRoom(st); st.layout = {}; st.planSel = null; st.anim = true; if (st.view === 'real') st.view = 'prev'; spDraw(); F.id('spB').scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (t.id === 'spEdit') return spGo(flow().indexOf('style'));
  if (t.id === 'spSave') { const list = myDesigns(), snap = clone(Object.assign({}, st, { photo: null, picks: null, real: null, added: null, anim: false })); list.unshift({ st: snap, picks: st.picks, at: Date.now() }); saveMy(list.slice(0, 12)); toast(w.savedD2); if (route() === 'saved') render(); return; }
  if (d.spSwap !== undefined) return openStSwap(+d.spSwap);
  if (d.spAlt) { const [i, id] = d.spAlt.split(':').map(Number); st.picks[i].id = id; closeLayer(); toast(w.replaced); return spDraw(); }
  if (t.id === 'spReal') return void realMake();
  if (t.id === 'spVirtual') { st.inMine = false; return spDraw(); }
  if (t.id === 'spDown') { const R = realNow(st); if (R && R.img) saveImg(R.img); return; }
  if (t.id === 'spShareIt') return void shareImg(st);
  if (t.id === 'spOther') { st.pid = null; st.spotOf = null; return spGo(flow().indexOf('pick')); }
  if (d.spTry) { st.pid = +d.spTry; st.spotOf = null; startSpot(st); return spGo(flow().indexOf('place')); }
  if ('spAdd' in d) return void spAdd(t);
  if (t.id === 'spCart') { if (F.site) openCart(); else { spClose(); setTimeout(openCart, 60); } }
});
// the other popup in the same window (the pictures of the week are used up → the whole room)
function spSwitch(kind) { const d = pushed(); SP.mem[SP.kind] = S.st; const o = SP.opt || {}; spShut(); if (d) { const once = () => { window.removeEventListener('popstate', once); openStudio(kind, o); }; window.addEventListener('popstate', once); history.go(-d); } else openStudio(kind, o); }
F.on('change', (e) => {
  if (!SP.open) return; const t = e.target, d = t.dataset, st = S.st;
  if (d.spIn) { const v = Math.round(Math.max(1.5, Math.min(15, +t.value || 0)) * 10) / 10; if (st[d.spIn] !== v) { st[d.spIn] = v; st.budget = null; } return spDraw(); }
  if ('spPhoto' in d) { const f = t.files && t.files[0]; t.value = ''; if (f) takePhoto(f, gotPhoto); return; }
  if (d.spCk !== undefined) { st.picks[+d.spCk].on = t.checked; return spDraw(); }
});
F.on('input', (e) => { if (!SP.open || e.target.id !== 'spFind') return; S.st.q = e.target.value; S.st.shown = 24; clearTimeout(SP.findT); SP.findT = setTimeout(() => { if (here() !== 'pick') return; const c = F.id('spFind'), at = c ? c.selectionStart : 0; spDraw(); const n = F.id('spFind'); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(at, at); } catch (err) { /* a search box that keeps no place */ } } }, 160); });
for (const k of ['dragover', 'dragleave', 'drop']) F.on(k, (e) => { const z = SP.open && e.target.closest && e.target.closest('#spDrop'); if (!z) return; e.preventDefault(); z.classList.toggle('over', k === 'dragover'); if (k === 'drop') { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) takePhoto(f, gotPhoto); } });
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href*="#"]'), k = a && popOf(String(a.hash || '').slice(1));
  if (!k || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || a.host !== location.host || a.pathname !== location.pathname || !S.data) return; e.preventDefault(); openStudio(k);
});
// the keyboard stays inside the window (or the sheet over it)
F.on('keydown', (e) => {
  if (e.key !== 'Tab' || !SP.open) return; const box = layer.innerHTML ? layer : spBox;
  const all = [...box.querySelectorAll('a[href],button:not([disabled]),input:not([type=file]),select,textarea,[tabindex="0"]')].filter((x) => x.offsetWidth || x.offsetHeight); if (!all.length) return;
  const i = all.indexOf(F.active()); if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
});

// «تخيّل» on the new site: the pieces go into the shop's own cart — `sf:cart`, the list the header counts and the
// checkout reads (SF-016) — and nothing of WooCommerce is touched. It replaces `site-cart.js` in the store's build only
// (tools/imagine/embed.mjs), and keeps the two names the page calls: `buy` and `shopCoupons`.
// The cart's gift is the server's (SF-015): there are no `imagine-…` coupons here, so `shopCoupons` writes nothing.
const IBCART = 'sf:cart';
const IBCART_AT = 'sf:cart:at';
const IB_MOST_QTY = 50;

/** The cart as the device keeps it: a list of lines, and nothing else. */
function ibCart() {
  try {
    const list = JSON.parse(localStorage.getItem(IBCART) || '[]');
    return Array.isArray(list) ? list.filter((one) => one && one.id != null) : [];
  } catch (error) {
    return [];
  }
}

/** One line in the contract's shape: six keys, and a number of pieces the shop takes. */
function ibLine(id, qty, more) {
  return { id, variation: null, qty: Math.min(Math.max(1, Number(qty) || 1), IB_MOST_QTY), ...more };
}

/** The same choice written twice is one line: the id and the options decide, the pieces add up. */
const ibSame = (one, other) =>
  String(one.id) === String(other.id) &&
  JSON.stringify(one.options || null) === JSON.stringify(other.options || null) &&
  JSON.stringify(one.answers || []) === JSON.stringify(other.answers || []);

/** The cart, written back the way the shop keeps it, and the header told to count again. */
function ibKeep(list) {
  try {
    localStorage.setItem(IBCART, JSON.stringify(list));
    localStorage.setItem(IBCART_AT, String(Date.now()));
  } catch (error) { /* a browser that keeps nothing */ }
  window.dispatchEvent(new Event('sf:cart'));
}

/** The button while the pieces go in: disabled, and marked so the page's own styles show its spinner. */
function ibBusy(btn, on) {
  if (!btn || !btn.isConnected) return;
  btn.disabled = on;
  if (on) btn.dataset.sfBusy = '1';
  else delete btn.dataset.sfBusy;
}

// `buy` is the page's own: the file replaces the old one's, so it is assigned, never declared
buy = async (all, lookId, btn, quiet) => {
  const into = [];
  const failed = [];
  ibBusy(btn, true);
  try {
    let list = ibCart();
    // a piece sold in choices is never written with no choice: the line waits for the sheet (SF-021, 21.2)
    const waiting = (all || []).filter((piece) => piece && piece.opts && !piece.variation);
    for (const piece of (all || []).filter((one) => one && !(one.opts && !one.variation))) {
      // the choice the customer made, when the piece has one: the line carries it or it is not written
      const line = ibLine(piece.id, piece.qty, piece.variation ? { variation: piece.variation } : undefined);
      const at = list.findIndex((one) => ibSame(one, line));
      if (at < 0) list = [...list, line];
      else {list = list.map((
          one,
          index,
        ) => (index === at ? { ...one, qty: Math.min(one.qty + line.qty, IB_MOST_QTY) } : one)
        );}
      into.push(piece);
    }
    ibKeep(list);
    return {
      n: into.reduce((sum, one) => sum + (Number(one.qty) || 1), 0),
      ids: into.map((one) => one.id),
      sum: into.reduce((sum, one) => sum + (Number(one.price) || 0) * (Number(one.qty) || 1), 0),
      failed,
      waiting: waiting.map((one) => one.id),
    };
  } finally {
    ibBusy(btn, false);
  }
};

/** Nothing to add to the cart's price: the gift is the server's, and a coupon of the shopper's stays alone. */
shopCoupons = () => [];

/** The way to the cart the shop already has: the header's own link is followed, so no address is invented here. */
openCart = () => {
  const link = document.querySelector('a[href$="/cart/"]');
  if (link) link.click();
};

// the CSP has no inline styles: the rules arrive as a file, and every data-sf-css becomes a rule of its own in a sheet
// built here (insertRule is CSSOM, which the CSP allows; a style attribute is what it refuses)
if (el) { var link = document.createElement('link'); link.rel = 'stylesheet'; link.href = "/imagine/imagine.css"; el.shadowRoot.appendChild(link);
  var made = new CSSStyleSheet(); el.shadowRoot.adoptedStyleSheets = (el.shadowRoot.adoptedStyleSheets || []).concat([made]);
  var seen = 0;
  function applyCss() {
    el.shadowRoot.querySelectorAll('[data-sf-css]').forEach(function (one) {
      if (one.dataset.sfCssDone === '1') return;
      one.dataset.sfCssDone = '1'; var key = 'c' + (++seen); one.setAttribute('data-sf-css-key', key);
      try { made.insertRule('[data-sf-css-key="' + key + '"]{' + one.dataset.sfCss + '}', made.cssRules.length); } catch (e) { }
    });
  }
  new MutationObserver(applyCss).observe(el.shadowRoot, { childList: true, subtree: true }); applyCss(); }
  }
})();
