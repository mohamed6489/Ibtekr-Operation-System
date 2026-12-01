/* Ibtekr — the customers' filters, one list for three places (Safwat 1 Dec [#2, #5, #6, #7] —
   docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4.2): the customers' element of a report, the customers' table of the
   customer-service page and a segment's conditions take the same six filters under the same names. Not a block.

     تقييم العميل  moods   what the member puts (سعيد / متوسط / متضايق — shown as جيد / متوسط / غير جيد)
     التقييم       stars   the 1–5 stars counted from the orders (the manual one when a member set it)
     الحالة        stages  the customer's stage: استفسار / مهتم / عميل / عميل متكرر / VIP
     عدد الأوردرات  orders  [from, to] typed — his orders without the cancelled and the returned; either end may stay empty
     القنوات       chans   واتساب / ماسنجر / إنستجرام / تيك توك / الموقع (the site = he came from an order)
     إجمالي الشراء  total   [n] — more than n: 0 · 1,000 · 5,000 or any number typed

   «عدد الأوردرات» and «إجمالي الشراء» are typed — Safwat's own exception to the rule of the meeting of 23 Nov (a number's filter is
   choices, nothing typed). A filter left empty keeps every customer; between the filters it is AND, inside one it is OR.

     IBCustomerFilters.KEYS / LABEL / MOODS / STAGES / STARS / CHANS / TOTALS
     IBCustomerFilters.blank() · clean(f) · compact(f) · count(f) · isEmpty(f)
     IBCustomerFilters.moodOf(cu) · starsOf(cu) · stageOf(cu) · chansOf(cu)
     IBCustomerFilters.match(cu, f) → the customer passes
     IBCustomerFilters.describe(f) → ['تقييم العميل: جيد', 'عدد الأوردرات: من 2 لـ 5', …]
     IBCustomerFilters.error(f) → null | the Arabic line (a wrong number)
     IBCustomerFilters.groups() → the kit's FilterMenu groups (browser)
     IBCustomerFilters.fields(f, redraw, idp, onInput) → the form's controls (browser): redraw(key) after a pick, onInput(key) as a number is typed
     IBCustomerFilters.fromText(text) → the filters said in a sentence («اللي اشتروا أكتر من 5000 من واتساب») */
(function (root) {
  'use strict';
  const KEYS = ['moods', 'stars', 'stages', 'orders', 'chans', 'total'];
  const LABEL = { moods: 'تقييم العميل', stars: 'التقييم', stages: 'الحالة', orders: 'عدد الأوردرات', chans: 'القنوات', total: 'إجمالي الشراء' };
  const MOODS = ['سعيد', 'متوسط', 'متضايق'];
  const STAGES = ['استفسار', 'مهتم', 'عميل', 'عميل متكرر', 'VIP'];
  const STARS = ['5', '4', '3', '2', '1'];
  const STAR_NAME = { 5: '5 نجوم', 4: '4 نجوم', 3: '3 نجوم', 2: 'نجمتين', 1: 'نجمة' };
  const CHANS = [['whatsapp', 'واتساب'], ['messenger', 'ماسنجر'], ['instagram', 'إنستجرام'], ['tiktok', 'تيك توك'], ['site', 'الموقع']];
  const TOTALS = [['0', 'أكتر من 0'], ['1000', 'أكتر من 1,000'], ['5000', 'أكتر من 5,000']];
  const arr = (v) => (Array.isArray(v) ? v : []);
  // the digits a member may type: Arabic-Indic and Persian ones read as Latin, the thousands' comma out
  const digits = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0)).replace(/[,،٬\s]/g, '').replace(/٫/g, '.').trim();
  const INT = /^\d{1,6}$/; const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(v); };
  const moodLabel = (v) => { const S = root.IBSettings; try { return S && S.statusLabel ? S.statusLabel('mood', v) || v : ({ 'سعيد': 'جيد', 'متوسط': 'متوسط', 'متضايق': 'غير جيد' }[v] || v); } catch (e) { return v; } };

  const blank = () => ({ moods: [], stars: [], stages: [], orders: [], chans: [], total: [] });
  /** The filters in their kept shape: known values only, the numbers as typed digits; orders [] or [from, to], total [] or [n]. */
  function clean(f) {
    const o = f && typeof f === 'object' ? f : {}; const out = blank();
    out.moods = arr(o.moods).map(String).filter((v, i, a) => MOODS.includes(v) && a.indexOf(v) === i);
    out.stars = arr(o.stars).map((v) => String(v)).filter((v, i, a) => STARS.includes(v) && a.indexOf(v) === i);
    out.stages = arr(o.stages).map(String).filter((v, i, a) => STAGES.includes(v) && a.indexOf(v) === i);
    out.chans = arr(o.chans).map(String).filter((v, i, a) => CHANS.some(([k]) => k === v) && a.indexOf(v) === i);
    const from = digits(arr(o.orders)[0]); const to = digits(arr(o.orders)[1]);
    out.orders = (from && INT.test(from)) || (to && INT.test(to)) ? [INT.test(from) ? String(Number(from)) : '', INT.test(to) ? String(Number(to)) : ''] : [];
    const t = digits(arr(o.total)[0]); out.total = t !== '' && MONEY.test(t) ? [String(Number(t))] : [];
    return out;
  }
  /** The filters in force only (what is kept in a report's part and a segment's row): {} when none. */
  function compact(f) { const c = clean(f); const out = {}; KEYS.forEach((k) => { if (c[k].length) out[k] = c[k]; }); return out; }
  const count = (f) => { const c = clean(f); return KEYS.reduce((n, k) => n + (c[k].length ? 1 : 0), 0); };
  const isEmpty = (f) => count(f) === 0;
  /** What is wrong with what was typed (before clean drops it): null = fine. */
  function error(f) {
    const o = f && typeof f === 'object' ? f : {};
    const from = digits(arr(o.orders)[0]); const to = digits(arr(o.orders)[1]);
    if ((from && !INT.test(from)) || (to && !INT.test(to))) return '«' + LABEL.orders + '»: اكتب رقم صحيح من غير كسور (زي 2)';
    if (from && to && Number(from) > Number(to)) return '«' + LABEL.orders + '»: «من» لازم يكون أقل من أو يساوي «لحد»';
    const t = digits(arr(o.total)[0]); if (t !== '' && !MONEY.test(t)) return '«' + LABEL.total + '»: اكتب المبلغ أرقام بس (زي 2500)';
    return null;
  }

  // ---- a customer's own values (the customer-service page's: IbtekrCS, block 19)
  const CS = () => root.IbtekrCS;
  const moodOf = (cu) => (cu && cu.mood) || 'متوسط';
  function starsOf(cu) {
    if (!cu) return null;
    if (cu.manualRating) return String(Math.round(Number(cu.manualRating)));
    const r = CS() && CS().customerRating ? CS().customerRating(cu) : null;
    return r && r.stars ? String(Math.round(r.stars)) : null;
  }
  const stageOf = (cu) => (CS() && CS().customerStage ? CS().customerStage(cu || {}) : '');
  /** The channels he talked to us on, and «الموقع» when he came from an order. */
  function chansOf(cu) {
    const l = arr(cu && cu.channels).slice();
    if (cu && (cu.createdFrom === 'orders' || arr(cu.orderList).length > 0 || Number(cu.orders) > 0)) l.push('site');
    return l;
  }
  function match(cu, f) {
    const c = clean(f);
    if (c.moods.length && !c.moods.includes(moodOf(cu))) return false;
    if (c.stars.length) { const s = starsOf(cu); if (!s || !c.stars.includes(s)) return false; }
    if (c.stages.length && !c.stages.includes(stageOf(cu))) return false;
    if (c.orders.length) { const n = Number(cu && cu.orders) || 0; if (c.orders[0] !== '' && n < Number(c.orders[0])) return false; if (c.orders[1] !== '' && n > Number(c.orders[1])) return false; }
    if (c.chans.length) { const mine = chansOf(cu); if (!c.chans.some((x) => mine.includes(x))) return false; }
    if (c.total.length && !((Number(cu && cu.total) || 0) > Number(c.total[0]))) return false;
    return true;
  }
  const ordersText = (o) => (o[0] !== '' && o[1] !== '' ? (o[0] === o[1] ? o[0] : 'من ' + o[0] + ' لـ ' + o[1]) : o[0] !== '' ? 'من ' + o[0] + ' وأكتر' : 'لحد ' + o[1]);
  /** One line per filter in force. */
  function describe(f) {
    const c = clean(f); const out = [];
    if (c.moods.length) out.push(LABEL.moods + ': ' + c.moods.map(moodLabel).join(' أو '));
    if (c.stars.length) out.push(LABEL.stars + ': ' + c.stars.slice().sort().map((s) => STAR_NAME[s]).join(' أو '));
    if (c.stages.length) out.push(LABEL.stages + ': ' + c.stages.join(' أو '));
    if (c.orders.length) out.push(LABEL.orders + ': ' + ordersText(c.orders));
    if (c.chans.length) out.push(LABEL.chans + ': ' + c.chans.map((k) => (CHANS.find((x) => x[0] === k) || [k, k])[1]).join(' أو '));
    if (c.total.length) out.push(LABEL.total + ': أكتر من ' + n0(c.total[0]) + ' ج.م');
    return out;
  }

  // ---- the filters said in a sentence (the assistant builds the report from the words — no model)
  const norm = (s) => digits(String(s == null ? '' : s).toLowerCase()).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const normSp = (s) => String(s == null ? '' : s).toLowerCase().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/(\d)[,،٬](?=\d{3})/g, '$1').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  function fromText(text) {
    const t = normSp(text); const f = blank(); if (!t) return f;
    if (/vip|في اي بي|مهمين/.test(t)) f.stages.push('VIP');
    if (/متكرر|بيشتروا كتير|اشتروا اكتر من مره/.test(t)) f.stages.push('عميل متكرر');
    if (/مهتم/.test(t)) f.stages.push('مهتم');
    if (/استفسار/.test(t)) f.stages.push('استفسار');
    if (/غير جيد|متضايق|زعلان|وحش/.test(t)) f.moods.push('متضايق'); else if (/(تقييم(هم)?|عملاء) (ال)?جيد|سعيد|مبسوط/.test(t)) f.moods.push('سعيد');
    if (/واتس/.test(t)) f.chans.push('whatsapp'); if (/ماسنجر|messenger/.test(t)) f.chans.push('messenger'); if (/انستجرام|انستا|instagram/.test(t)) f.chans.push('instagram');
    if (/تيك ?توك|tiktok/.test(t)) f.chans.push('tiktok'); if (/(من|علي|ع) ?الموقع|website/.test(t)) f.chans.push('site');
    const st = /(\d)\s*(نجوم|نجمه|نجمات|نجمتين|stars?)/.exec(t); if (st && STARS.includes(st[1])) f.stars.push(st[1]); else if (/نجمتين/.test(t)) f.stars.push('2'); else if (/نجمه واحده|بنجمه\b/.test(t)) f.stars.push('1');
    // «اشتروا أكتر من 5000» / «شراء فوق 1000 جنيه» = the money; «أكتر من 3 أوردرات» / «من 2 لـ 5 أوردرات» = the count
    const span = /من (\d{1,6}) (?:ل|الي|لحد|لغايه)[ ـ]?\s?(\d{1,6}) (?:اوردر|اوردرات|طلب|طلبات)/.exec(t);
    const cnt = /(?:اكتر من|فوق|اعلي من) (\d{1,6}) (?:اوردر|اوردرات|طلب|طلبات)/.exec(t);
    const cntMax = /(?:اقل من|تحت) (\d{1,6}) (?:اوردر|اوردرات|طلب|طلبات)/.exec(t);
    if (span) f.orders = [span[1], span[2]]; else if (cnt) f.orders = [String(Number(cnt[1]) + 1), '']; else if (cntMax) f.orders = ['', String(Math.max(0, Number(cntMax[1]) - 1))];
    const money = /(?:اكتر من|فوق|اعلي من|يزيد عن) (\d{1,9}(?:\.\d{1,2})?)(?! ?(?:اوردر|اوردرات|طلب|طلبات|نجوم|نجمه))/.exec(t);
    if (money && /(شراء|اشتر|صرف|دفع|جنيه|ج\.م|قيمه|مشتريات|اجمالي)/.test(t)) f.total = [money[1]];
    else if (/اشتروا|اشتري|ليهم اوردرات|عندهم اوردرات/.test(t) && !f.orders.length && !f.stages.length) f.total = ['0'];
    return clean(f);
  }

  // ---- the browser
  /** The kit's «فلتر» groups, the same six under the same names (span = two typed numbers, min = the choices and any number). */
  function groups() {
    return [
      { key: 'moods', label: LABEL.moods, options: MOODS.map((m) => [m, moodLabel(m)]) },
      { key: 'stars', label: LABEL.stars, options: STARS.map((s) => [s, STAR_NAME[s]]) },
      { key: 'stages', label: LABEL.stages, options: STAGES.map((s) => [s, s]) },
      { key: 'orders', label: LABEL.orders, span: true, unit: 'أوردر', help: 'أوردراته من غير الملغي والمرتجع — اكتب «من» أو «لحد» أو الاتنين.' },
      { key: 'chans', label: LABEL.chans, options: CHANS.map((c) => c.slice()) },
      { key: 'total', label: LABEL.total, min: true, unit: 'ج.م', options: TOTALS.map((c) => c.slice()), help: 'أو اكتب أي رقم: أكتر من كام جنيه.' }];
  }
  /** The filters as a form's controls (a report's customers part, a segment's conditions): four pickers and the two typed numbers. */
  function fields(f, redraw, idp, onInput) {
    const U = root.IBUI; const K = root.IBKit; const h = (...a) => U.h(...a); const id = (k) => (idp || 'cf') + '-' + k;
    const pick = (k, options) => K.MultiPick({ id: id(k), label: LABEL[k], field: true, placeholder: 'الكل', options, value: arr(f[k]), onChange: (v) => { f[k] = v; if (redraw) redraw(k); } });
    const num = (k, i, ph, label) => { const el = h('input', { id: id(k) + '-' + i, class: 'input', type: 'text', inputmode: k === 'total' ? 'decimal' : 'numeric', dir: 'ltr', autocomplete: 'off', placeholder: ph, 'aria-label': label, value: arr(f[k])[i] == null ? '' : String(arr(f[k])[i]), 'data-cf-num': k + ':' + i });
      el.addEventListener('input', () => { if (k === 'orders') { const a = [arr(f.orders)[0] || '', arr(f.orders)[1] || '']; a[i] = el.value; f.orders = a[0] || a[1] ? a : []; } else f.total = el.value ? [el.value] : []; mark(); if (typeof onInput === 'function') onInput(k); });
      return el; };
    const tot = arr(f.total)[0]; const totD = tot == null ? '' : digits(tot);
    const quick = h('div', { class: 'chips cf-quick', role: 'group', 'aria-label': LABEL.total }, TOTALS.map(([v, l]) => h('button', { type: 'button', class: 'chip' + (totD === v ? ' on' : ''), 'aria-pressed': String(totD === v), 'data-cf-total': v,
      onClick: () => { f.total = totD === v ? [] : [v]; if (redraw) redraw('total'); } }, l)));
    const errEl = h('div', { class: 'err-msg', role: 'alert', 'data-cf-err': '', hidden: true });
    const mark = () => { const e = error(f); errEl.hidden = !e; errEl.textContent = e || ''; };
    const wrap = h('div', { class: 'cf-fields', 'data-cf-fields': '' },
      h('div', { class: 'row cols3' }, pick('moods', MOODS.map((m) => [m, moodLabel(m)])), pick('stars', STARS.map((s) => [s, STAR_NAME[s]])), pick('stages', STAGES.map((s) => [s, s]))),
      h('div', { class: 'row cols2' }, pick('chans', CHANS.map((c) => c.slice())),
        h('div', { class: 'field cf-span' }, h('span', { class: 'flabel' }, LABEL.orders), h('div', { class: 'cf-two' }, num('orders', 0, 'من', LABEL.orders + ' — من'), h('span', { class: 't-small help', 'aria-hidden': 'true' }, 'لحد'), num('orders', 1, 'لحد', LABEL.orders + ' — لحد')),
          h('div', { class: 'help' }, 'من غير الملغي والمرتجع'))),
      // «إجمالي الشراء» on its own row: the three choices, then any number — one line on a wide screen
      h('div', { class: 'field cf-min' }, h('span', { class: 'flabel' }, LABEL.total),
        h('div', { class: 'cf-total' }, quick, h('div', { class: 'cf-two cf-any' }, h('span', { class: 't-small help', 'aria-hidden': 'true' }, 'أو أكتر من'), num('total', 0, 'أي رقم', LABEL.total + ' — أكتر من كام جنيه'), h('span', { class: 't-small help', 'aria-hidden': 'true' }, 'ج.م')))),
      errEl);
    mark();
    return wrap;
  }

  const api = { KEYS, LABEL, MOODS, STAGES, STARS, STAR_NAME, CHANS, TOTALS, blank, clean, compact, count, isEmpty, error, moodOf, starsOf, stageOf, chansOf, match, describe, fromText, groups, fields, moodLabel, _norm: norm };
  root.IBCustomerFilters = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
