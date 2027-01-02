/* a2cc4510f8 */
/* «البائع الذكي» on the new site — MADE BY tools/imagine/embed.mjs (store build). Do not edit it here. */
(function () {
  if (window.IBSellerKit) return; // the line pasted twice = once
  window.IBSellerKit = { api: '' };
// «البائع الذكي» (docs/superpowers/plans/2026-12-26-smart-seller.md, task 2) — what the seller says to a visitor, and when. Pure, and the
// same file in supabase/functions/_shared/seller-say.js (tests/functions/seller-say.test.mjs compares the two letter for letter); the store's
// script (app/smart-seller.js, made by tools/imagine/embed.mjs) carries it too.
//  * clean(saved) — the settings (settings «seller») with the defaults: on/off, the welcome, the offer, every state's words and its pause,
//    the occasions, the voice. Only words leave the server (the visitor's browser reads them).
//  * choose(ctx, cfg, mem, sess, now) — the ONE thing said on this visit, in the order of decision 4 (after an order → a checkout left →
//    the birthday → the cart → the free shipping → the price dropped → back in stock → an occasion → back to the same piece → many pieces →
//    a returning visitor → the first visit), each with its own pause; nothing again in the same visit; nothing at all while silenced.
//  * the visitor's memory (mem — his own browser only, never sent anywhere): visit / see / said / silence / birthday.
(function (root) {
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const text = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  const intIn = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const SILENCE_DAYS = 90; // the × (Instinct's lock)
  const LINE_MAX = 300;

  // the states in the order they are tried (decision 4); `gap` = hours before the same state is said again to the same visitor
  const ORDER = ['order', 'checkout', 'birthday', 'cart', 'ship', 'drop', 'back', 'occasion', 'again', 'many', 'first', 'returning'];
  const STATES = Object.freeze({
    order: { name: 'بعد طلب', gap: 72, days: 14, ar: 'حمد لله على السلامة يا [الاسم]! طلبك وصلنا وبنصنعه لك بإيدينا.', en: 'Welcome back, [name]! Your order reached us and we are making it for you by hand.' },
    checkout: { name: 'بدأ الدفع وماكمّلش', gap: 24, days: 3, ar: 'فاضل خطوة وحاجتك تبقى بتاعتك — سلتك لسه مستنياك.', en: 'One step left and it is yours — your cart is still waiting.' },
    birthday: { name: 'عيد ميلاده', gap: 96, days: 3, ar: 'كل سنة وانت طيب يا [الاسم]! عيد ميلاد سعيد من كل اللي في ابتكر.', en: 'Happy birthday, [name]! From all of us at Ibtekr.' },
    cart: { name: 'عنده سلة', gap: 24, ar: 'أنا مش هزنّ عليك، بس حاجتك لسه مستنياك في السلة.', en: 'No pressure — your pieces are still waiting in your cart.' },
    ship: { name: 'فاضله على الشحن المجاني', gap: 24, ar: 'فاضلك {المبلغ} جنيه وشحنك يبقى ببلاش.', en: '{amount} EGP more and your shipping is free.' },
    drop: { name: 'السعر نزل', gap: 72, ar: 'سعرها نزل من آخر مرة شفتها.', en: 'Its price dropped since you last saw it.' },
    back: { name: 'رجعت متاحة', gap: 72, ar: 'رجعت تاني بعد ما كانت خلصت.', en: 'It is back after it ran out.' },
    occasion: { name: 'مناسبة', gap: 24 },
    again: { name: 'رجع لنفس المنتج', gap: 48, ar: 'لسه بتفكر فيها؟ تقدر تعاينها قبل ما تستلمها.', en: 'Still thinking about it? You can check it before you accept delivery.' },
    many: { name: 'لفّ على منتجات كتير', gap: 72, views: 5, ar: 'عايز تشوف القطع دي في أوضتك؟ جرّب «تخيّل».', en: 'Want to see these pieces in your room? Try «Imagine».' },
    returning: { name: 'زائر راجع', gap: 168, ar: 'نوّرت تاني يا [الاسم]! مبسوطين إنك رجعت.', en: 'Good to see you again, [name]!' },
    first: { name: 'أول زيارة' }, // the welcome itself, once
  });
  const WELCOME = Object.freeze({ ar: 'أهلاً بيك في ابتكر، أكبر هاند ميد كلوب في الشرق الأوسط. وكل قطعة عندنا بضمان ضد عيوب التصنيع.',
    en: 'Welcome to Ibtekr, the biggest handmade club in the Middle East. Every piece comes with a guarantee against manufacturing defects.' });
  const MODE = Object.freeze({ ready: { ar: 'جاهزة وبتشحن على طول', en: 'Ready — it ships right away' }, made: { ar: 'بتتصنع مخصوص لك', en: 'Made especially for you' } });
  const OCCASIONS_MAX = 20;
  const GREETINGS_MAX = 6; // the greetings said in turn, one a visit (Safwat 28 Dec — seller-words-0326-review §5a)
  const OFFERS_MAX = 12; // every offer with its own dates; `choose` says the one running today (review §1-4)
  // the Azure voices the «البائع الذكي» page offers (Safwat 27 Dec — brief-azure-voice.md): Egyptian first, then the Gulf and the Levant.
  // The page's list is what the link test found in the region; this is the default and the guard on what is stored.
  const AZURE_VOICES = Object.freeze(['ar-EG-SalmaNeural', 'ar-EG-ShakirNeural', 'ar-SA-ZariyahNeural', 'ar-SA-HamedNeural', 'ar-AE-FatimaNeural', 'ar-AE-HamdanNeural', 'ar-SY-AmanyNeural', 'ar-MA-MounaNeural']);
  const AZURE_VOICE_DEFAULT = 'ar-EG-SalmaNeural';
  const DAY_RE = /^(\d{4}-)?(\d{2})-(\d{2})$/;

  /** settings «seller» → what the store's script gets (words and numbers only) */
  function clean(saved) {
    const s = isObj(saved) ? saved : {};
    // the code's English goes with the code's Arabic only: a line with words of its own and no English yet says its Arabic (`w.en || w.ar`)
    const words = (w, d) => { const x = isObj(w) ? w : {}; const ar = text(x.ar, LINE_MAX) || (d ? d.ar : ''); return { ar, en: text(x.en, LINE_MAX) || (d && ar === d.ar ? d.en : '') }; };
    const dayOf = (v) => (DAY_RE.test(String(v || '')) ? String(v) : '');
    // the four types carry a switch on their card (review §1-3): an off type leaves nothing for the store — no greetings, no occasions,
    // no offers, and every state closed. A row with no `sections` at all is all on.
    const secs = isObj(s.sections) ? s.sections : {};
    const typeOn = (k) => !(isObj(secs[k]) && secs[k].on === false);
    // the greetings, said in turn one a visit (Safwat 28 Dec — §5a): an array in v2, the old single `welcome` before it.
    // A row with no `greetings` at all keeps the code's default; a row that HAS greetings and none switched on says nothing at all.
    const hasList = Array.isArray(s.greetings);
    const greetings = !typeOn('greetings') ? []
      : hasList ? s.greetings.filter(isObj).map((g) => ({ ...words(g), on: g.on !== false })).filter((g) => g.on && g.ar).slice(0, GREETINGS_MAX)
        : [{ ...words(s.welcome, WELCOME), on: true }];
    const st = isObj(s.states) ? s.states : {};
    const statesOn = typeOn('states');
    const states = {};
    for (const k of ORDER) {
      const d = STATES[k], g = isObj(st[k]) ? st[k] : {};
      const one = { on: statesOn && g.on !== false };
      if (d.gap != null) one.gap = intIn(g.gap, 1, 24 * 365, d.gap);
      if (d.days != null) one.days = intIn(g.days, 1, 60, d.days);
      if (d.views != null) one.views = intIn(g.views, 2, 50, d.views);
      if (d.ar) Object.assign(one, words(g, d));
      states[k] = one;
    }
    // the occasions: the date lives in `from`/`to` (a single `day` reads as the first), and `on` is the switch again (review §1-5)
    const occasions = !typeOn('occasions') ? []
      : (Array.isArray(s.occasions) ? s.occasions : []).filter(isObj).map((o) => ({ name: text(o.name, 60), on: o.on !== false,
        from: dayOf(o.from || o.day), to: dayOf(o.to || o.from || o.day), ar: text(o.ar, LINE_MAX), en: text(o.en, LINE_MAX) }))
        .filter((o) => o.on && o.from && o.ar).slice(0, OCCASIONS_MAX);
    // the offers: all of them with their own dates, and `choose` says the one running today (review §1-4). The old single `offer` reads as one.
    const rawOffers = Array.isArray(s.offers) ? s.offers : isObj(s.offer) ? [s.offer] : [];
    const offers = !typeOn('offers') ? []
      : rawOffers.filter(isObj).map((o) => { const w = words(o); return { name: text(o.name, 60), ar: w.ar, en: w.en, on: o.on !== false,
        from: dayOf(o.from), to: dayOf(o.to || o.until) }; }).filter((o) => o.on && o.ar).slice(0, OFFERS_MAX);
    return { on: s.on === true, greetings, offers, occasions, states,
      freeShip: intIn(s.freeShip, 0, 1e6, 0), imagine: /^https:\/\/[^\s<>"]+$/.test(String(s.imagine || '')) ? String(s.imagine) : '',
      voice: s.voice !== false, rate: Math.min(1.5, Math.max(0.6, Number(s.rate) || 1)), pitch: Math.min(1.5, Math.max(0.6, Number(s.pitch) || 1)),
      // the paid voice: off until the owner turns it on from the page, and one of the known Arabic voices only
      azure: s.azure === true, azureVoice: AZURE_VOICES.includes(String(s.azureVoice)) ? String(s.azureVoice) : AZURE_VOICE_DEFAULT };
  }

  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const arNum = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',').replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]).replace(/,/g, '٬');
  /** a line's blanks: the name (never guessed — without it «يا [الاسم]» goes, the sentence stays) and the amount */
  function fill(line, vars, lang) {
    const v = isObj(vars) ? vars : {}; const name = text(v.name, 30); let s = String(line || '');
    if (name) s = s.replace(/\[(الاسم|name)\]/g, () => name); // as he wrote it: «$» in a name is not a pattern
    else s = s.replace(/\s*(?:يا|,)\s*\[(?:الاسم|name)\]/g, '').replace(/\[(?:الاسم|name)\]\s*/g, '');
    const amount = Number(v.amount);
    if (Number.isFinite(amount)) s = s.replace(/\{(المبلغ|amount)\}/g, lang === 'en' ? String(Math.round(amount)) : arNum(amount));
    return s.replace(/\s+([!.،,])/g, '$1').replace(/\s+/g, ' ').trim();
  }

  // a day «YYYY-MM-DD» (Cairo) from a moment
  const cairoDay = (ms) => new Date(ms + 2 * HOUR).toISOString().slice(0, 10); // Egypt keeps +2 (a summer hour off is harmless for a day's words)
  const dayNum = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY;
  /** the occasion of `today` — a dated one (YYYY-MM-DD: Ramadan moves) or a yearly one (MM-DD), from..to with both ends */
  function occasionOf(list, today) {
    for (const o of Array.isArray(list) ? list : []) {
      const f = DAY_RE.exec(o.from || ''), t = DAY_RE.exec(o.to || o.from || ''); if (!f || !t) continue;
      if (f[1]) { const a = o.from, b = t[1] ? o.to || o.from : o.from; if (today >= a && today <= b) return o; continue; }
      const md = today.slice(5), a = f[2] + '-' + f[3], b = t[2] + '-' + t[3];
      if (a <= b ? md >= a && md <= b : md >= a || md <= b) return o; // a span over the new year
    }
    return null;
  }
  /** the offer running today — a dated one or a yearly MM-DD one; the first in the list wins (review §1-4) */
  function runningOffer(list, today) {
    const md = today.slice(5);
    for (const o of Array.isArray(list) ? list : []) {
      if (!isObj(o) || !o.ar) continue;
      const f = DAY_RE.exec(o.from || ''), t = DAY_RE.exec(o.to || '');
      const after = !f || (f[1] ? today >= o.from : md >= f[2] + '-' + f[3]);
      const before = !t || (t[1] ? today <= o.to : md <= t[2] + '-' + t[3]);
      if (after && before) return o;
    }
    return null;
  }
  /** the birthday's week: today within `days` of the day (any year; over the year's turn too) */
  function nearBirthday(bday, today, days) {
    const m = /^(\d{2})-(\d{2})$/.exec(String(bday || '')); if (!m) return false;
    const y = Number(today.slice(0, 4));
    return [y - 1, y, y + 1].some((yy) => { const b = Date.UTC(yy, Number(m[1]) - 1, Number(m[2])) / DAY; return Math.abs(b - dayNum(today)) <= days; });
  }

  const fresh = () => ({ visits: 0, visitAt: 0, last: 0, said: {}, seen: {} });
  /** the memory as read from the browser (anything) → its shape */
  function memOf(raw) {
    const m = isObj(raw) ? raw : {}; const out = fresh();
    out.visits = intIn(m.visits, 0, 1e6, 0); out.visitAt = Number(m.visitAt) || 0; out.last = Number(m.last) || 0;
    out.said = isObj(m.said) ? m.said : {}; out.seen = isObj(m.seen) ? m.seen : {};
    for (const k of ['mute', 'order', 'checkout', 'askedB', 'welcomed']) if (Number(m[k])) out[k] = Number(m[k]);
    // the greetings heard so far (Safwat 28 Dec — §5a); an older memory that only has `welcomed` heard one
    const g = Math.floor(Number(m.greeted)); out.greeted = Number.isFinite(g) && g > 0 ? Math.min(g, GREETINGS_MAX) : Number(m.welcomed) > 0 ? 1 : 0;
    if (/^\d{2}-\d{2}$/.test(String(m.bday || '')) || m.bday === 'no') out.bday = m.bday;
    if (m.quiet === true) out.quiet = true; // «اسكت» on the voice — remembered
    return out;
  }
  const VISIT_GAP = 30 * 60e3; // half an hour away = a new visit
  /** a page of the store opened: a new visit after half an hour; true when it is one (the session starts again) */
  function visit(mem, now) { const isNew = !mem.last || now - mem.last > VISIT_GAP; if (isNew) { mem.visits += 1; mem.visitAt = now; } mem.last = now; return isNew; }
  /** the piece seen: its price and stock now (the next visit compares); the oldest go after 60 */
  function see(mem, id, price, stock, now) {
    const k = String(id); const was = isObj(mem.seen[k]) ? mem.seen[k] : null;
    mem.seen[k] = { p: Number(price) || 0, s: stock === 'out' ? 'out' : 'in', t: now, v: was && was.v === mem.visitAt ? was.v : mem.visitAt, f: was ? was.f || was.t : now };
    const keys = Object.keys(mem.seen); if (keys.length > 60) keys.sort((a, b) => mem.seen[a].t - mem.seen[b].t).slice(0, keys.length - 60).forEach((x) => delete mem.seen[x]);
    return was;
  }
  const silenced = (mem, now) => !!(mem.mute && mem.mute > now);
  const silence = (mem, now) => { mem.mute = now + SILENCE_DAYS * DAY; };

  /**
   * The one thing to say on this page, or null — ctx = { id, price, stock: 'in' | 'out', cart: { count, total } | null, was (the piece as
   * seen before this view — see()'s answer), views (pieces seen in this visit), lang, name, orderAt / checkoutAt (when the browser saw them) }.
   * Returns { state, line, offer? } — the line filled; `offer` the welcome's offer while it runs (the last day says so).
   */
  function choose(ctx, cfg, mem, sess, now) {
    // a reply in the old shape (a browser keeps the server's answer an hour, the page's script may be older or newer than it) is read
    // through clean() — never `greetings` undefined on the store's page
    const c = isObj(cfg) && Array.isArray(cfg.greetings) && Array.isArray(cfg.offers) ? cfg : clean(isObj(cfg) ? cfg : {});
    const x = isObj(ctx) ? ctx : {}; const lang = x.lang === 'en' ? 'en' : 'ar';
    if (!c.on || silenced(mem, now) || (isObj(sess) && sess.said)) return null;
    const today = cairoDay(now); const st = c.states; const was = isObj(x.was) ? x.was : null;
    const ready = (k) => st[k] && st[k].on && !(Number(mem.said[k]) && now - Number(mem.said[k]) < (st[k].gap || 0) * HOUR);
    const within = (at, days) => Number(at) > 0 && now - Number(at) <= days * DAY;
    const cart = isObj(x.cart) ? x.cart : null; let amount = null;
    const ok = {
      order: () => within(mem.order, st.order.days),
      checkout: () => within(mem.checkout, st.checkout.days) && !(Number(mem.order) > Number(mem.checkout)),
      birthday: () => nearBirthday(mem.bday, today, st.birthday.days),
      cart: () => !!cart && cart.count > 0,
      ship: () => { if (!cart || !(cart.count > 0) || !(c.freeShip > 0) || !(cart.total < c.freeShip)) return false; amount = c.freeShip - cart.total; return true; },
      drop: () => !!was && was.p > 0 && Number(x.price) > 0 && Number(x.price) < was.p,
      back: () => !!was && was.s === 'out' && x.stock === 'in',
      occasion: () => !!occasionOf(c.occasions, today),
      again: () => !!was && was.v !== mem.visitAt, // seen on an earlier visit
      many: () => !!c.imagine && Number(x.views) >= st.many.views,
      returning: () => mem.visits > 1 && Number(mem.greeted || 0) >= c.greetings.length,
      first: () => Number(mem.greeted || 0) < c.greetings.length,
    };
    for (const k of ORDER) {
      if (k === 'first' ? !(st.first && st.first.on) : !ready(k)) continue;
      if (!ok[k]()) continue;
      const w = k === 'first' ? c.greetings[Number(mem.greeted) || 0] : k === 'occasion' ? occasionOf(c.occasions, today) : st[k];
      const raw = lang === 'en' ? w.en || w.ar : w.ar; if (!raw) continue;
      const out = { state: k, line: fill(raw, { name: x.name, amount }, lang) };
      const o = runningOffer(c.offers, today); const runs = o && (lang === 'en' ? o.en : o.ar);
      if (runs && (k === 'first' || k === 'returning') && !(Number(mem.said.offer) && now - Number(mem.said.offer) < DAY))
        out.offer = (o.to === today ? (lang === 'en' ? 'Last day: ' : 'آخر يوم: ') : '') + fill(runs, { name: x.name }, lang); // «[الاسم]» here too (S2)
      return out;
    }
    return null;
  }
  /** what was said goes in the memory (its pause starts) and the visit is done talking */
  function said(mem, sess, pick, now) {
    if (!pick) return; mem.said[pick.state] = now; if (pick.offer) mem.said.offer = now;
    if (pick.state === 'first') { mem.greeted = Number(mem.greeted || 0) + 1; mem.welcomed = now; } // the next greeting waits for the next visit
    if (isObj(sess)) sess.said = pick.state;
  }
  /** the piece's own line under the seller's words: made for him or ready, and when it reaches him */
  function modeLine(info, lang) {
    const i = isObj(info) ? info : {}; const en = lang === 'en';
    if (i.ready) return en ? MODE.ready.en : MODE.ready.ar;
    const eta = isObj(i.eta) ? (en ? i.eta.en : i.eta.ar) : '';
    return (en ? MODE.made.en : MODE.made.ar) + (eta ? ' — ' + eta : '');
  }

  const api = { ORDER, STATES, WELCOME, MODE, SILENCE_DAYS, LINE_MAX, GREETINGS_MAX, OFFERS_MAX, AZURE_VOICES, AZURE_VOICE_DEFAULT, clean, fill, occasionOf, runningOffer, nearBirthday, memOf, visit, see, silenced, silence, choose, said, modeLine, cairoDay };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBSellerSay = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* «البائع الذكي» on the store (docs/superpowers/plans/2026-12-26-smart-seller.md, task 2) — in the generated app/smart-seller.js only
   (tools/imagine/embed.mjs), after seller-say.js; window.IBSellerKit = { api: the project's address }. The store carries one line of it on
   every page. On any page it only notes, in the visitor's own browser, what decision 4 needs (a visit, a checkout opened, an order's thank-you
   page); nothing about him leaves the browser. On a product's page — after the page has loaded and the browser is idle — it asks the server
   one small answer for that product (the same for every visitor, kept an hour) and shows the yarn-ball icon above WhatsApp. Nothing opens by
   itself: a press on the icon opens the bubble (the visit's one line, the offer with the welcome, the piece's line, made-to-order or ready)
   and only then the browser's own voice speaks — «اسكت» beside it; the × silences the seller for 90 days. Shadow DOM: the store's styles
   never reach it, its styles never reach the store; transforms only, still under prefers-reduced-motion. */
(function () {
  'use strict';
  if (window.IBSellerOn) return; window.IBSellerOn = true; // the line pasted twice = once
  const KIT = window.IBSellerKit || {}, S = window.IBSellerSay; if (!S) return;
  const html = document.documentElement;
  const LANG = /^en/i.test(html.lang || '') && !/^\/ar(\/|$)/.test(location.pathname) ? 'en' : 'ar';
  const EN = LANG === 'en';
  const KEY = 'ibSeller', SKEY = 'ibSellerS';
  const store = (k, s) => { try { return JSON.parse((s ? sessionStorage : localStorage).getItem(k) || 'null'); } catch (e) { return null; } };
  const keep = (k, v, s) => { try { (s ? sessionStorage : localStorage).setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: the seller just forgets */ } };
  const now = Date.now();
  const mem = S.memOf(store(KEY));
  let sess = store(SKEY, true) || {};
  if (S.visit(mem, now)) sess = { views: [] }; // a new visit: it may speak again
  const body = document.body ? document.body.className : '';
  const has = (c) => new RegExp('(^|\\s)' + c + '(\\s|$)').test(body);
  if (/\/(ar\/)?thanks\//.test(location.pathname)) mem.order = now; // the thank-you page
  else if (/\/(ar\/)?checkout\//.test(location.pathname)) mem.checkout = now; // the payment page opened
  const save = () => { keep(KEY, mem); keep(SKEY, sess, true); };
  save();

  const main = document.querySelector('main[data-sf-product]');
  const id = Number(main && main.dataset.sfProduct);
  if (!id || S.silenced(mem, now)) return;
  if (!Array.isArray(sess.views)) sess.views = [];
  if (!sess.views.includes(id)) { sess.views.push(id); sess.views = sess.views.slice(-40); }

  // what the page itself says: the price (the product's own, not a card's under it) and whether it is sold out
  const digits = (s) => Number(String(s || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.]/g, '')) || 0;
  const OUT = '.related,.upsells,.cross-sells,.product-grid-item,.wd-products-nav,.wd-sticky-btn';
  const own = (sel) => [...document.querySelectorAll(sel)].find((e) => !e.closest(OUT)) || null;
  const priceNow = () => Number(main && main.dataset.sfPriceNow) || 0;
  const stockNow = () => (main && main.dataset.sfStock === 'out' ? 'out' : 'in');
  // the visitor's cart from the store's own header (what its theme already drew — no call to the store)
  function cartNow() {
    try {
      const held = JSON.parse(localStorage.getItem('sf:cart') || '[]'); if (!Array.isArray(held)) return null;
      const n = held.reduce((sum, one) => sum + (Number(one.qty) || 1), 0);
      const total = held.reduce((sum, one) => sum + (Number(one.qty) || 1) * (Number(one.price) || 0), 0);
      return { count: n, total };
    } catch (e) { return null; }
  }

  const YARN = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle class="y-ball" cx="24" cy="24" r="17"/><g class="y-wind"><path d="M10 19c7-4 21-4 28 2"/><path d="M8.5 26c8-5 23-5 31 1"/><path d="M12 33c6-3 18-3 24 1"/><path d="M19 8c-4 7-4 25 1 32"/><path d="M29 8.5c4 8 4 23-1 31"/></g><path class="y-end" d="M38 32c4 3 6 7 4 10"/></svg>';
  const CSS = `:host{all:initial}
*{box-sizing:border-box;font-family:inherit}
.w{position:fixed;right:16px;bottom:148px;z-index:2147482000;display:flex;flex-direction:column;align-items:flex-end;gap:12px;font-family:Tajawal,Cairo,Tahoma,"Segoe UI",sans-serif;font-size:14.5px;line-height:1.6;color:#FFF7EF;direction:ltr}
.ic{position:relative;width:56px;height:56px;padding:0;margin:0;border:2px solid #005642;border-radius:50%;background:#f0e5cf;cursor:pointer;box-shadow:0 6px 18px rgba(23,20,13,.22);transform:translateZ(0);transition:transform .2s ease;-webkit-tap-highlight-color:transparent}
.ic:hover{transform:scale(1.06)}.ic:focus-visible{outline:3px solid #C39E57;outline-offset:3px}
.ic svg{width:100%;height:100%;display:block}
.y-ball{fill:#f0e5cf}.y-wind path,.y-end{fill:none;stroke:#005642;stroke-width:2.2;stroke-linecap:round}
.y-wind{transform-origin:24px 24px}
.talk .y-wind{animation:spin 2.4s linear infinite}
.dot{position:absolute;top:2px;inset-inline-end:2px;width:12px;height:12px;border-radius:50%;background:#C39E57;border:2px solid #f0e5cf}
.nudge{animation:nudge 1.1s ease 1}
.bb{direction:${EN ? 'ltr' : 'rtl'};position:relative;width:min(320px,calc(100vw - 32px));padding:14px 16px 12px;border-radius:14px;background:#005642;box-shadow:0 10px 30px rgba(23,20,13,.3);transform-origin:bottom right;animation:pop .18s ease-out}
.bb::after{content:"";position:absolute;bottom:-7px;right:22px;width:14px;height:14px;background:#005642;transform:rotate(45deg);border-radius:2px}
.bb p{margin:0 0 6px}.bb .say{font-weight:700}
.bb .offer{display:inline-block;margin:0 0 8px;padding:3px 10px;border-radius:999px;background:#C39E57;color:#2E2A1B;font-size:13px;font-weight:700}
.bb .mode{display:inline-flex;align-items:center;gap:6px;margin:2px 0 10px;padding:3px 10px;border-radius:6px;background:rgba(240,229,207,.14);color:#f0e5cf;font-size:13px}
.x{position:absolute;top:6px;${EN ? 'right' : 'left'}:6px;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:transparent;color:#f0e5cf;font-size:20px;line-height:1;cursor:pointer}
.x:hover{background:rgba(240,229,207,.16)}.x:focus-visible,.a button:focus-visible,.bd select:focus-visible{outline:2px solid #C39E57;outline-offset:2px}
.bb .tx{padding-${EN ? 'right' : 'left'}:24px}
.a{display:flex;flex-wrap:wrap;gap:8px}
.a button,.bd button{min-height:36px;padding:4px 14px;border:1.5px solid #f0e5cf;border-radius:6px;background:transparent;color:#FFF7EF;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer}
.a button.p,.bd button.p{background:#f0e5cf;color:#005642}
.bd{margin-top:10px;padding-top:10px;border-top:1px solid rgba(240,229,207,.25)}
.bd .r{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}
.bd select{min-height:36px;padding:0 8px;border:1.5px solid #f0e5cf;border-radius:6px;background:#004535;color:#FFF7EF;font:inherit;font-size:13.5px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:1279px){.ic{width:52px;height:52px}}
@media (max-width:1023px){.ic{width:48px;height:48px}}
@media (max-width:767px){.w{right:12px}.ic{width:48px;height:48px}}
@media (max-width:359px){.ic{width:40px;height:40px}}
@media (pointer:coarse){.a button,.bd button,.bd select,.x{min-height:44px;min-width:44px}}
@keyframes spin{to{transform:rotate(1turn)}}
@keyframes nudge{0%,100%{transform:rotate(0)}25%{transform:rotate(-12deg)}55%{transform:rotate(9deg)}80%{transform:rotate(-4deg)}}
@keyframes pop{from{transform:scale(.92);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.talk .y-wind,.nudge,.bb{animation:none}.ic{transition:none}}`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const W = EN ? { icon: 'The smart seller — hear about this piece', close: 'Hide the seller for 90 days', hear: 'Listen', hush: 'Stop', imagine: 'Try «Imagine»',
    bAsk: 'When is your birthday? So we remember you', bSave: 'Save', bNo: 'Not now', day: 'Day', month: 'Month' }
    : { icon: 'البائع الذكي — اسمع عن القطعة دي', close: 'اخفي البائع ٩٠ يوم', hear: 'اسمعني', hush: 'اسكت', imagine: 'جرّب «تخيّل»',
      bAsk: 'عيد ميلادك إمتى؟ عشان نفتكرك', bSave: 'احفظ', bNo: 'مش دلوقتي', day: 'اليوم', month: 'الشهر' };

  let info = null, pick = null, host = null, root = null, open = false;
  const voice = () => { const sy = window.speechSynthesis; if (!sy || !info || !info.say.voice) return null; const v = sy.getVoices().find((x) => (x.lang || '').toLowerCase().startsWith(LANG)); return v || null; };
  // the line's own file when the seller's page has made one for these exact words (Safwat 27 Dec — brief-azure-voice.md §3: made on the
  // server once, served as a link); anything else — no file, a dead link, a browser that refuses it — is the browser's own voice as before
  let audio = null;
  const canHear = () => !!(info && info.say.voice && (info.voice || voice())); // a browser with no Arabic voice still plays the file — and needs its «اسكت»
  function talk(on) { const ic = root && root.querySelector('.ic'); if (ic) ic.classList.toggle('talk', !!on); }
  function speakBrowser(text) {
    const sy = window.speechSynthesis, v = voice(); if (!sy || !v) return;
    sy.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = info.say.rate; u.pitch = info.say.pitch;
    talk(true); u.onend = u.onerror = () => talk(false); sy.speak(u);
  }
  function playFile(url, text) {
    try {
      const a = new Audio(url); a.preload = 'auto'; audio = a;
      const over = () => { const mine = audio === a; if (mine) { audio = null; talk(false); } return mine; };
      const back = () => { if (over() && text) speakBrowser(text); }; // once (a dead link says it twice), and never after «اسكت»: a pause refuses a play that had not begun
      a.onended = over;
      a.onerror = back;
      talk(true);
      const r = a.play(); if (r && typeof r.catch === 'function') r.catch(back);
      return true;
    } catch (e) { audio = null; return false; }
  }
  function speak(text) {
    if (!info || !info.say.voice) return; // «الزائر يقدر يسمع الكلام» off: neither the file nor the browser's voice
    if (info.voice && playFile(String(info.voice), text)) return;
    speakBrowser(text);
  }
  const hush = () => { try { if (audio) { audio.pause(); audio = null; } } catch (e) { /* no file */ } try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* no voice */ } talk(false); };
  const words = () => [pick && pick.line, pick && pick.offer, info.line, S.modeLine(info, LANG)].filter(Boolean).join(' ');

  function bubble() {
    const m = S.modeLine(info, LANG), many = pick && pick.state === 'many' && info.say.imagine, hasV = canHear();
    const ask = !mem.bday && !mem.askedB && mem.visits >= 2; // asked once, on a later visit; kept in his browser only
    const months = EN ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return `<div class="bb" id="ibs-bb" role="dialog" aria-label="${esc(W.icon)}"><button type="button" class="x" data-ibs="x" aria-label="${esc(W.close)}" title="${esc(W.close)}">×</button>
<div class="tx" role="status" aria-live="polite">${pick ? `<p class="say">${esc(pick.line)}</p>` : ''}${pick && pick.offer ? `<span class="offer">${esc(pick.offer)}</span>` : ''}${info.line ? `<p>${esc(info.line)}</p>` : ''}${m ? `<span class="mode">${esc(m)}</span>` : ''}</div>
<div class="a">${hasV ? `<button type="button" class="p" data-ibs="hear">${esc(mem.quiet ? W.hear : W.hush)}</button>` : ''}${many ? `<button type="button" data-ibs="imagine">${esc(W.imagine)}</button>` : ''}</div>
${ask ? `<div class="bd"><p data-sf-css="margin:0">${esc(W.bAsk)}</p><div class="r"><select data-ibs="bd-d" aria-label="${esc(W.day)}">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('')}</select><select data-ibs="bd-m" aria-label="${esc(W.month)}">${months.map((x, i) => `<option value="${i + 1}">${x}</option>`).join('')}</select><button type="button" class="p" data-ibs="bd-save">${esc(W.bSave)}</button><button type="button" data-ibs="bd-no">${esc(W.bNo)}</button></div></div>` : ''}</div>`;
  }
  function styles() {
    if (root.querySelector('link[data-sf-seller]')) return;
    const link = document.createElement('link'); link.rel = 'stylesheet';
    link.href = '/imagine/seller-' + LANG + '.css'; link.setAttribute('data-sf-seller', ''); root.appendChild(link);
  }
  function applyCss() {
    if (!root.adoptedStyleSheets.length) {
      const made = new CSSStyleSheet();
      root.adoptedStyleSheets = [made];
    }
    const made = root.adoptedStyleSheets[0];
    root.querySelectorAll('[data-sf-css]').forEach((one) => {
      if (one.dataset.sfCssDone === '1') return;
      one.dataset.sfCssDone = '1';
      const key = 'c' + made.cssRules.length + '-' + Math.random().toString(16).slice(2, 6);
      one.setAttribute('data-sf-css-key', key);
      try { made.insertRule('[data-sf-css-key="' + key + '"]{' + one.dataset.sfCss + '}', made.cssRules.length); } catch (e) { }
    });
  }
  function draw() {
    root.innerHTML = `<div class="w">${open ? bubble() : ''}<button type="button" class="ic${!open && pick ? ' nudge' : ''}" data-ibs="icon" aria-label="${esc(W.icon)}" aria-expanded="${open}" aria-controls="ibs-bb">${YARN}${!open && pick ? '<span class="dot" aria-hidden="true"></span>' : ''}</button></div>`;
    styles(); applyCss();
  }
  function toggle(on) {
    open = on; if (!on) hush();
    if (on && pick) S.said(mem, sess, pick, Date.now()); // said once he opened it — its pause starts
    save(); draw();
    if (on && !mem.quiet) speak(words()); // the press is the visitor's — the voice never starts by itself
    if (!on) root.querySelector('.ic').focus({ preventScroll: true });
  }
  function act(k) {
    if (k === 'icon') return toggle(!open);
    if (k === 'x') { hush(); S.silence(mem, Date.now()); save(); host.remove(); return; }
    if (k === 'hear') { mem.quiet = !mem.quiet; if (mem.quiet) hush(); save(); draw(); if (!mem.quiet) speak(words()); return; } // drawn first: the yarn winds while he talks
    if (k === 'imagine') { const I = window.IBImagine; if (I && I.open) I.open({ kind: 'piece', product: id }); else location.href = info.say.imagine; return; }
    if (k === 'bd-save') { const d = Number(root.querySelector('[data-ibs="bd-d"]').value), m = Number(root.querySelector('[data-ibs="bd-m"]').value); if (d && m) mem.bday = String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); mem.askedB = Date.now(); save(); draw(); return; }
    if (k === 'bd-no') { mem.askedB = Date.now(); save(); draw(); }
  }
  function show() {
    host = document.createElement('div'); host.setAttribute('data-ibtekr-seller', ''); root = host.attachShadow({ mode: 'open' });
    root.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-ibs]'); if (b && b.tagName === 'BUTTON') act(b.dataset.ibs); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) toggle(false); });
    document.addEventListener('click', (e) => { if (open && !e.composedPath().includes(host)) toggle(false); });
    document.body.append(host); styles(); draw();
    if (window.speechSynthesis && window.speechSynthesis.onvoiceschanged !== undefined) window.speechSynthesis.onvoiceschanged = () => { if (open) draw(); };
  }
  async function start() {
    let r; try { r = await (await fetch('/api?seller=' + id + '&lang=' + LANG)).json(); } catch (e) { return; }
    if (!r || r.on !== true || !r.say) return;
    info = r;
    const price = priceNow(), stock = stockNow(), t = Date.now();
    const was = S.see(mem, id, price, stock, t);
    pick = S.choose({ id, price, stock, was, cart: cartNow(), views: sess.views.length, lang: LANG }, r.say, mem, sess, t);
    save(); if (!info.line && !pick) return; // nothing to say about it
    show();
  }
  // after the page is drawn and the browser has nothing better to do — the store's own first paint never waits for the seller
  const later = () => (window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 4000 }) : setTimeout(start, 1200));
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
})();

})();
