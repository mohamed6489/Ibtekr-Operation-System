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
