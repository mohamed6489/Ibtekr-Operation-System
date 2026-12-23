/* Ibtekr — the customers' filters, one list for three places (Safwat 1 Dec [#2, #5, #6, #7] —
   docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4.2): the customers' element of a report, the customers' table of the
   customer-service page and a segment's conditions take the same filters under the same names. Not a block.

   Safwat 2 Dec (his drawing of the customers' element — docs/superpowers/plans/2026-12-02-customers-element.md): eleven of them, in
   his order. A report takes them as «نوع البيانات» (each its own part: العنصر «العملاء» › نوع البيانات › الوضع), the table as its
   «فلتر» groups and a segment as its conditions.

     القنوات        chans        إكس · سناب شات · فيسبوك · إنستجرام · تيك توك · جوجل · أورجانيك · واتساب · الموقع — where he talked to us
                                 (واتساب · ماسنجر = فيسبوك · إنستجرام · تيك توك) and where his orders came from (cu.sources — 0199)
     تقييم العميل    moods        what the member puts (سعيد / متوسط / متضايق — shown as جيد / متوسط / غير جيد)
     الحالة         stages       the customer's stage: استفسار / مهتم / عميل / عميل متكرر / VIP
     إجمالي الشراء   total        «أكبر من» / «أصغر من» a number typed → ['gt:1000', 'lt:5000'] (both = between them)
     عدد الأوردرات   orders       the same two on his orders (without the cancelled and the returned)
     التقييم        stars        the rating counted from his orders (the manual one when a member set it): 1–3 · 3–4 · 4–5
     تقييم الفريق    team         the team's own rating of him (the average of «الرضا» and «الأخلاق»): 1–3 · 3–4 · 4–5
     آخر أوردر      last_order   «عدد الأيام قبل» N (N days ago or more) · «خلال مدة محددة» (a period: a preset or from–to)
                                 → ['before:30', 'within:last30' | 'within:2026-11-01..2026-11-30']
     آخر نشاط       last_active  the same two on his last activity
     طريقة الدفع     pay          نقدًا عند الاستلام · فيزا · سهولة · تقسيط بنكي · محفظة إلكترونية (cu.payments — 0199)
     حالة التأكيد    confirm      بعربون · بدون عربون (cu.confirms — 0199)

   A filter left empty keeps every customer; between the filters it is AND, inside a list of choices it is OR, and the typed ones of one
   filter hold together («أكبر من 1,000» and «أصغر من 5,000» = between them). The numbers are typed — Safwat's own exception to the rule
   of the meeting of 23 Nov. What was kept before the drawing still reads: orders [from, to], total [n], the stars one by one, «ماسنجر».

     IBCustomerFilters.KEYS / LABEL / TYPE_LABEL / MOODS / STAGES / RANGES / CHANS / PAYS / CONFIRMS / PRESETS / TYPES
     IBCustomerFilters.blank() · clean(f) · compact(f) · count(f) · isEmpty(f) · error(f)
     IBCustomerFilters.moodOf(cu) · rateOf(cu) · starsOf(cu) · teamOf(cu) · stageOf(cu) · chansOf(cu) · paysOf(cu) · confirmsOf(cu)
     IBCustomerFilters.match(cu, f, today) → the customer passes
     IBCustomerFilters.facets(list, f, today) → { chans: { whatsapp: 12, … }, … } how many of the list each choice gives beside what the
                                              other filters leave (Safwat 23 Dec — the number beside each choice of «فلتر»)
     IBCustomerFilters.describe(f) → ['تقييم العميل: جيد', 'إجمالي الشراء: أكبر من 1,000 ج.م', …]
     IBCustomerFilters.fromText(text) → the filters said in a sentence («اللي اشتروا أكتر من 5000 من واتساب»)
     IBCustomerFilters.groups() / toMenu(f) / fromMenu(d) → the kit's FilterMenu groups and its values (browser)
     IBCustomerFilters.fields(f, redraw, idp, onInput) → a form's controls (a segment's conditions — browser)
     a report's parts:  fromParts(parts) → the filters · toParts(f) → the parts · stateLabel(type, state)
                        partOpen(p) / partSpec(p) / partError(p) / partFields(p, redraw, idp) → a part in the report's form */
(function (root) {
  'use strict';
  const KEYS = ['chans', 'moods', 'stages', 'total', 'orders', 'stars', 'team', 'last_order', 'last_active', 'pay', 'confirm'];
  // the names in the customers' table (its columns) and a segment's conditions …
  const LABEL = { chans: 'القنوات', moods: 'تقييم العميل', stages: 'الحالة', total: 'إجمالي الشراء', orders: 'عدد الأوردرات', stars: 'التقييم', team: 'تقييم الفريق',
    last_order: 'آخر أوردر', last_active: 'آخر نشاط', pay: 'طريقة الدفع', confirm: 'حالة التأكيد' };
  // … and a report's «نوع البيانات» (his drawing's own words)
  const TYPE_LABEL = Object.assign({}, LABEL, { stages: 'حالة العميل', stars: 'التقييم التلقائي' });
  const MOODS = ['سعيد', 'متوسط', 'متضايق'];
  const STAGES = ['استفسار', 'مهتم', 'عميل', 'عميل متكرر', 'VIP'];
  const STARS = ['5', '4', '3', '2', '1']; // the stars one by one — kept before the drawing, still read
  const STAR_NAME = { 5: '5 نجوم', 4: '4 نجوم', 3: '3 نجوم', 2: 'نجمتين', 1: 'نجمة' };
  const RANGES = [['1-3', 'من 1 إلى 3'], ['3-4', 'من 3 إلى 4'], ['4-5', 'من 4 إلى 5']];
  const CHANS = [['x', 'إكس'], ['snapchat', 'سناب شات'], ['facebook', 'فيسبوك'], ['instagram', 'إنستجرام'], ['tiktok', 'تيك توك'], ['google', 'جوجل'], ['organic', 'أورجانيك'], ['whatsapp', 'واتساب'], ['site', 'الموقع']];
  const PAYS = [['cod', 'نقدًا عند الاستلام'], ['card', 'فيزا'], ['souhoola', 'سهولة (تسهيل نقدي)'], ['installments', 'تقسيط بنكي'], ['wallet', 'محفظة إلكترونية']];
  const PAY_MORE = { other: 'أخرى' }; // a payment method the list does not name: shown, never a filter's choice
  const CONFIRMS = [['deposit', 'بعربون'], ['nodeposit', 'بدون عربون']];
  const NUM_OPS = [['gt', 'أكبر من'], ['lt', 'أصغر من']];
  const DAY_OPS = [['before', 'عدد الأيام قبل'], ['within', 'خلال مدة محددة']];
  // «خلال مدة محددة»: the system's own periods (a preset moves with the days) or a range picked
  const PRESETS = [['today', 'اليوم'], ['yesterday', 'أمس'], ['last7', 'آخر 7 أيام'], ['last14', 'آخر 14 يومًا'], ['last28', 'آخر 28 يومًا'], ['last30', 'آخر 30 يومًا'], ['last60', 'آخر 60 يومًا'], ['last90', 'آخر 90 يومًا'],
    ['thisWeek', 'هذا الأسبوع'], ['lastWeek', 'الأسبوع الماضي'], ['thisMonth', 'هذا الشهر'], ['lastMonth', 'الشهر الماضي']];
  const PICKS = { chans: CHANS, moods: MOODS.map((m) => [m, m]), stages: STAGES.map((s) => [s, s]), stars: RANGES, team: RANGES, pay: PAYS, confirm: CONFIRMS };
  const NUMS = { total: 'ج.م', orders: 'أوردر' }; const DAYS = ['last_order', 'last_active'];
  const kindOf = (k) => (PICKS[k] ? 'pick' : NUMS[k] ? 'num' : DAYS.includes(k) ? 'days' : '');
  const arr = (v) => (Array.isArray(v) ? v : []);
  // the digits a member may type: Arabic-Indic and Persian ones read as Latin, the thousands' comma out
  const digits = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0)).replace(/[,،٬\s]/g, '').replace(/٫/g, '.').trim();
  const INT = /^\d{1,6}$/; const MONEY = /^\d{1,9}(\.\d{1,2})?$/; const DAYN = /^\d{1,4}$/; const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(v); };
  const moodLabel = (v) => { const S = root.IBSettings; try { return S && S.statusLabel ? S.statusLabel('mood', v) || v : ({ 'سعيد': 'جيد', 'متوسط': 'متوسط', 'متضايق': 'غير جيد' }[v] || v); } catch (e) { return v; } };
  const nameIn = (list, k) => (list.find((x) => x[0] === k) || [k, k])[1];
  const chanLabel = (k) => nameIn(CHANS, k); const payLabel = (k) => PAY_MORE[k] || nameIn(PAYS, k); const confirmLabel = (k) => nameIn(CONFIRMS, k);
  const fmtDay = (d) => (DATE.test(String(d || '')) ? String(d).split('-').reverse().join('/') : '');

  // ---- the days
  let dayFmt = null; // made once: a pass over the customers asks for a day thousands of times, and making one is the slow part
  const cairoDay = (v) => { const d = v == null ? new Date() : new Date(v); if (Number.isNaN(d.getTime())) return ''; try { dayFmt = dayFmt || new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }); return dayFmt.format(d); } catch (e) { return d.toISOString().slice(0, 10); } };
  const addDays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
  /** { from, to } of a preset on a day — the system's own (IbtekrDomain.presetRange, the week's start from the settings), else the plain ones. */
  function presetRange(p, today) {
    const t = DATE.test(String(today || '')) ? today : cairoDay();
    const last = /^last(\d{1,3})$/.exec(p); if (last) return { from: addDays(t, -(Number(last[1]) - 1)), to: t }; // the last N days, today among them
    const D = root.IbtekrDomain; try { if (D && D.presetRange) { const r = D.presetRange(p, t); if (r && r.from && r.to) return { from: r.from, to: r.to }; } } catch (e) { /* the plain ones below */ }
    if (p === 'today') return { from: t, to: t }; if (p === 'yesterday') return { from: addDays(t, -1), to: addDays(t, -1) };
    const m0 = t.slice(0, 8) + '01';
    if (p === 'thisMonth') return { from: m0, to: t };
    if (p === 'lastMonth') { const e = addDays(m0, -1); return { from: e.slice(0, 8) + '01', to: e }; }
    const dow = (new Date(t + 'T12:00:00Z').getUTCDay() + 1) % 7; const w0 = addDays(t, -dow); // the week from Saturday
    if (p === 'thisWeek') return { from: w0, to: t };
    if (p === 'lastWeek') return { from: addDays(w0, -7), to: addDays(w0, -1) };
    return null;
  }

  // ---- the typed values: 'gt:1000' · 'lt:5000' · 'before:30' · 'within:last30' · 'within:2026-11-01..2026-11-30'
  const opOf = (v) => { const s = String(v == null ? '' : v); const i = s.indexOf(':'); return i > 0 ? [s.slice(0, i), s.slice(i + 1)] : ['', s]; };
  /** What an op holds in a list, as typed ('' = none). */
  const valOf = (list, op) => { for (const v of arr(list)) { const [o, x] = opOf(v); if (o === op) return x; } return ''; };
  const withinOk = (x) => { const s = String(x || ''); if (PRESETS.some(([k]) => k === s)) return true; const m = /^(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/.exec(s); return !!m && !!(m[1] || m[2]) && !(m[1] && m[2] && m[1] > m[2]); };
  const withinRange = (x, today) => { const s = String(x || ''); if (PRESETS.some(([k]) => k === s)) return presetRange(s, today); const m = /^(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/.exec(s); return m ? { from: m[1] || '', to: m[2] || '' } : null; };
  const withinText = (x) => { const s = String(x || ''); const p = PRESETS.find(([k]) => k === s); if (p) return p[1]; const r = withinRange(s) || { from: '', to: '' };
    return r.from && r.to ? (r.from === r.to ? fmtDay(r.from) : fmtDay(r.from) + ' – ' + fmtDay(r.to)) : r.from ? 'من ' + fmtDay(r.from) : r.to ? 'لحد ' + fmtDay(r.to) : ''; };
  // a number's two: the ones kept before the drawing read too — orders [from, to] (from 2 = more than 1, to 5 = less than 6), total [n] (more than n)
  function numPair(key, list) {
    const l = arr(list).map((v) => String(v == null ? '' : v)); const re = key === 'orders' ? INT : MONEY; const out = { gt: '', lt: '' };
    if (l.length && l.every((v) => v.indexOf(':') < 0)) {
      const a = digits(l[0]); const b = digits(l[1]);
      if (key === 'orders') { if (a && INT.test(a) && Number(a) > 0) out.gt = String(Number(a) - 1); if (b && INT.test(b)) out.lt = String(Number(b) + 1); } else if (a !== '' && MONEY.test(a)) out.gt = String(Number(a));
    } else for (const v of l) { const [op, x] = opOf(v); const d = digits(x); if ((op === 'gt' || op === 'lt') && d !== '' && re.test(d)) out[op] = String(Number(d)); }
    return [out.gt !== '' ? 'gt:' + out.gt : '', out.lt !== '' ? 'lt:' + out.lt : ''].filter(Boolean);
  }
  function dayPair(list) {
    const out = { before: '', within: '' };
    for (const v of arr(list)) { const [op, x] = opOf(v); if (op === 'before') { const d = digits(x); if (d !== '' && DAYN.test(d)) out.before = String(Number(d)); } else if (op === 'within' && withinOk(x)) out.within = String(x); }
    return [out.before !== '' ? 'before:' + out.before : '', out.within ? 'within:' + out.within : ''].filter(Boolean);
  }

  const blank = () => { const o = {}; KEYS.forEach((k) => { o[k] = []; }); return o; };
  /** The filters in their kept shape: known values only, the numbers as typed digits. */
  function clean(f) {
    const o = f && typeof f === 'object' ? f : {}; const out = blank();
    const pick = (k, list) => arr(list).map((v) => String(v)).map((v) => (k === 'chans' && v === 'messenger' ? 'facebook' : v))
      .filter((v, i, a) => (PICKS[k].some((x) => x[0] === v) || (k === 'stars' && STARS.includes(v))) && a.indexOf(v) === i);
    KEYS.forEach((k) => { const kd = kindOf(k); out[k] = kd === 'pick' ? pick(k, o[k]) : kd === 'num' ? numPair(k, o[k]) : dayPair(o[k]); });
    return out;
  }
  /** The filters in force only (what is kept in a segment's row): {} when none. */
  function compact(f) { const c = clean(f); const out = {}; KEYS.forEach((k) => { if (c[k].length) out[k] = c[k]; }); return out; }
  const count = (f) => { const c = clean(f); return KEYS.reduce((n, k) => n + (c[k].length ? 1 : 0), 0); };
  const isEmpty = (f) => count(f) === 0;
  /** What is wrong with what was typed (before clean drops it): null = fine. */
  function error(f) {
    const o = f && typeof f === 'object' ? f : {};
    for (const k of Object.keys(NUMS)) {
      const l = arr(o[k]); if (!l.length || l.every((v) => String(v).indexOf(':') < 0)) continue; // the shape kept before the drawing is read as it is
      const gt = digits(valOf(l, 'gt')); const lt = digits(valOf(l, 'lt')); const re = k === 'orders' ? INT : MONEY;
      if ((gt !== '' && !re.test(gt)) || (lt !== '' && !re.test(lt))) return '«' + LABEL[k] + '»: ' + (k === 'orders' ? 'اكتب رقم صحيح من غير كسور (زي 2)' : 'اكتب المبلغ أرقام بس (زي 2500)');
      if (gt !== '' && lt !== '' && Number(gt) >= Number(lt)) return '«' + LABEL[k] + '»: «أكبر من» لازم يكون أقل من «أصغر من»';
    }
    for (const k of DAYS) {
      const l = arr(o[k]); const b = digits(valOf(l, 'before')); const w = valOf(l, 'within');
      if (b !== '' && !DAYN.test(b)) return '«' + LABEL[k] + '»: اكتب عدد الأيام رقم صحيح (زي 30)';
      if (w && !withinOk(w)) return '«' + LABEL[k] + '»: ' + (w === '..' ? 'اختار تاريخ «من» أو «لحد» للمدة' : 'في المدة «من» لازم يكون قبل «لحد»');
    }
    return null;
  }

  // ---- a customer's own values (the customer-service page's: IbtekrCS, block 19)
  const CS = () => root.IbtekrCS;
  const r1 = (n) => Math.round(n * 10) / 10;
  const moodOf = (cu) => (cu && cu.mood) || 'متوسط';
  /** His rating as a number (1–5, one decimal): the manual one when a member set it, else counted from his orders — null with no orders. */
  function rateOf(cu) {
    if (!cu) return null;
    if (cu.manualRating) return Number(cu.manualRating);
    const r = CS() && CS().customerRating ? CS().customerRating(cu) : null;
    return r && r.value != null ? Number(r.value) : null;
  }
  const starsOf = (cu) => { const v = rateOf(cu); return v == null ? null : String(Math.round(v)); };
  /** The team's rating of him: the average of «الرضا» and «الأخلاق» — null when nobody rated him. */
  function teamOf(cu) {
    if (!cu || !Number(cu.ratingCount)) return null;
    const vals = [cu.ratingSat, cu.ratingManners].filter((x) => x != null).map(Number).filter(Number.isFinite);
    return vals.length ? r1(vals.reduce((a, x) => a + x, 0) / vals.length) : null;
  }
  const stageOf = (cu) => (CS() && CS().customerStage ? CS().customerStage(cu || {}) : '');
  const CONTACT = { whatsapp: 'whatsapp', messenger: 'facebook', instagram: 'instagram', tiktok: 'tiktok' };
  /** Where he talked to us and where his orders came from. Before the orders' sources are read (0199) an order = «الموقع». */
  function chansOf(cu) {
    const l = arr(cu && cu.channels).map((c) => CONTACT[c] || c);
    if (cu && Array.isArray(cu.sources)) cu.sources.forEach((s) => l.push(String(s)));
    else if (cu && (cu.createdFrom === 'orders' || arr(cu.orderList).length > 0 || Number(cu.orders) > 0)) l.push('site');
    return CHANS.map((c) => c[0]).filter((k) => l.includes(k));
  }
  const paysOf = (cu) => arr(cu && cu.payments).map(String);
  const confirmsOf = (cu) => arr(cu && cu.confirms).map(String);
  const lastOrderDay = (cu, today) => (!cu ? '' : cu.lastOrderAt ? cairoDay(cu.lastOrderAt) : cu.lastOrderDays == null ? '' : addDays(today, -Number(cu.lastOrderDays)));
  const lastActiveDay = (cu) => (cu && cu.lastActive ? cairoDay(cu.lastActive) : '');
  const inRange = (v, id) => { const m = /^(\d)-(\d)$/.exec(id); return !!m && v >= Number(m[1]) && v <= Number(m[2]); };
  const numOk = (n, list) => { const gt = valOf(list, 'gt'); const lt = valOf(list, 'lt'); return (gt === '' || n > Number(gt)) && (lt === '' || n < Number(lt)); };
  function dayOk(day, list, today) {
    if (!list.length) return true; if (!day) return false;
    const b = valOf(list, 'before'); if (b !== '' && dayDiff(today, day) < Number(b)) return false;
    const w = valOf(list, 'within'); if (w) { const r = withinRange(w, today); if (!r || (r.from && day < r.from) || (r.to && day > r.to)) return false; }
    return true;
  }
  /** The choices of a list a customer is in: what its filter finds him by, and what the number beside each choice adds up. */
  function choicesOf(k, cu) {
    if (k === 'chans') return chansOf(cu); if (k === 'moods') return [moodOf(cu)]; if (k === 'stages') return [stageOf(cu)];
    if (k === 'pay') return paysOf(cu); if (k === 'confirm') return confirmsOf(cu);
    const v = k === 'stars' ? rateOf(cu) : teamOf(cu); if (v == null) return [];
    return RANGES.map((r) => r[0]).filter((id) => inRange(v, id)).concat(k === 'stars' ? [String(Math.round(v))] : []); // both ends are in: 4 is in 3–4 and in 4–5
  }
  /** He passes one filter — `list` = what is picked or typed in it (cleaned, not empty). */
  function passes(k, cu, list, t) {
    if (PICKS[k]) { const mine = choicesOf(k, cu); return list.some((x) => mine.includes(x)); }
    if (NUMS[k]) return numOk(Number(cu && cu[k]) || 0, list);
    return dayOk(k === 'last_order' ? lastOrderDay(cu, t) : lastActiveDay(cu), list, t);
  }
  const dayNow = (today) => (DATE.test(String(today || '')) ? today : cairoDay());
  function match(cu, f, today) { const c = clean(f); const t = dayNow(today); return KEYS.every((k) => !c[k].length || passes(k, cu, c[k], t)); }
  /** Safwat 23 Dec («في الفلتر … عايز يظهر عدد العملاء جنب كل اختيار»): how many of `list` each choice gives. The other filters narrow a
   *  list's numbers (between the filters it is AND), its own picks do not (inside one it is OR) — so a choice's number is what «اعرض»
   *  says when it is the only one picked in its list. One pass over the customers for all the lists. */
  function facets(list, f, today) {
    const c = clean(f); const t = dayNow(today); const on = KEYS.filter((k) => c[k].length); const lists = KEYS.filter((k) => PICKS[k]); const out = {};
    lists.forEach((k) => { out[k] = {}; PICKS[k].forEach((x) => { out[k][x[0]] = 0; }); });
    for (const cu of arr(list)) {
      const miss = []; for (const k of on) { if (!passes(k, cu, c[k], t)) { miss.push(k); if (miss.length > 1) break; } }
      if (miss.length > 1) continue; // two filters leave him out: no one choice brings him back
      for (const k of (miss.length ? lists.filter((x) => x === miss[0]) : lists)) new Set(choicesOf(k, cu)).forEach((v) => { if (Object.prototype.hasOwnProperty.call(out[k], v)) out[k][v] += 1; });
    }
    return out;
  }

  // ---- the words
  const pickName = (k, v) => (k === 'moods' ? moodLabel(v) : k === 'stars' && STARS.includes(v) ? STAR_NAME[v] : nameIn(PICKS[k], v));
  /** A state as it reads: «فيسبوك» · «أكبر من 1,000 ج.م» · «من 30 يوم أو أكتر» · «خلال آخر 30 يومًا». */
  function stateLabel(type, state) {
    if (type === 'list') return 'كل العملاء';
    const kd = kindOf(type); if (kd === 'pick') return pickName(type, String(state));
    const [op, x] = opOf(state);
    if (kd === 'num') { const name = nameIn(NUM_OPS, op || String(state)); return x === '' || !op ? name : name + ' ' + n0(x) + (type === 'total' ? ' ج.م' : ''); }
    if (kd === 'days') { if ((op || String(state)) === 'before') return x === '' || !op ? nameIn(DAY_OPS, 'before') : 'من ' + n0(x) + ' يوم أو أكتر'; return x === '' || !op ? nameIn(DAY_OPS, 'within') : 'خلال ' + withinText(x); }
    return String(state);
  }
  /** One line per filter in force. */
  function describe(f) {
    const c = clean(f); const out = [];
    KEYS.forEach((k) => { if (!c[k].length) return; const kd = kindOf(k);
      out.push(LABEL[k] + ': ' + (kd === 'pick' ? c[k].slice().sort((a, b) => (k === 'stars' ? a.localeCompare(b) : 0)).map((v) => pickName(k, v)).join(' أو ') : c[k].map((v) => stateLabel(k, v)).join(' و'))); });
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
    if (/واتس/.test(t)) f.chans.push('whatsapp'); if (/ماسنجر|messenger|فيسبوك|فيس بوك|facebook/.test(t)) f.chans.push('facebook'); if (/انستجرام|انستا|instagram/.test(t)) f.chans.push('instagram');
    if (/تيك ?توك|tiktok/.test(t)) f.chans.push('tiktok'); if (/سناب|snap/.test(t)) f.chans.push('snapchat'); if (/جوجل|google/.test(t)) f.chans.push('google'); if (/اورجانيك|organic/.test(t)) f.chans.push('organic');
    if (/(^| )(تويتر|twitter|اكس)( |$)/.test(t)) f.chans.push('x'); if (/(من|علي|ع) ?الموقع|website/.test(t)) f.chans.push('site');
    const st = /(\d)\s*(نجوم|نجمه|نجمات|نجمتين|stars?)/.exec(t); if (st && STARS.includes(st[1])) f.stars.push(st[1]); else if (/نجمتين/.test(t)) f.stars.push('2'); else if (/نجمه واحده|بنجمه\b/.test(t)) f.stars.push('1');
    // «اشتروا أكتر من 5000» / «شراء فوق 1000 جنيه» = the money; «أكتر من 3 أوردرات» / «من 2 لـ 5 أوردرات» = the count
    const ORD = '(?:اوردر|اوردرات|طلب|طلبات)'; const MORE = '(?:اكتر من|اكبر من|فوق|اعلي من|يزيد عن)'; const LESS = '(?:اقل من|اصغر من|تحت)';
    const span = new RegExp('من (\\d{1,6}) (?:ل|الي|لحد|لغايه)[ ـ]?\\s?(\\d{1,6}) ' + ORD).exec(t);
    const cnt = new RegExp(MORE + ' (\\d{1,6}) ' + ORD).exec(t); const cntMax = new RegExp(LESS + ' (\\d{1,6}) ' + ORD).exec(t);
    if (span) f.orders = [Number(span[1]) > 0 ? 'gt:' + (Number(span[1]) - 1) : '', 'lt:' + (Number(span[2]) + 1)].filter(Boolean);
    else { if (cnt) f.orders.push('gt:' + Number(cnt[1])); if (cntMax) f.orders.push('lt:' + Number(cntMax[1])); }
    const NOT = '(?! ?(?:اوردر|اوردرات|طلب|طلبات|نجوم|نجمه|يوم|ايام))';
    const money = new RegExp(MORE + ' (\\d{1,9}(?:\\.\\d{1,2})?)' + NOT).exec(t); const moneyMax = new RegExp(LESS + ' (\\d{1,9}(?:\\.\\d{1,2})?)' + NOT).exec(t);
    if (/(شراء|اشتر|صرف|دفع|جنيه|ج\.م|قيمه|مشتريات|اجمالي)/.test(t) && (money || moneyMax)) { if (money) f.total.push('gt:' + money[1]); if (moneyMax) f.total.push('lt:' + moneyMax[1]); }
    else if (/اشتروا|اشتري|ليهم اوردرات|عندهم اوردرات/.test(t) && !f.orders.length && !f.stages.length) f.total = ['gt:0'];
    // «مااشتروش من 30 يوم» = his last order 30 days ago or more; «اشتروا في آخر 30 يوم» = within the period
    const ago = /(?:مااشتروش|ما اشتروش|مشتروش|اخر اوردر) (?:من|قبل) (\d{1,4}) (?:يوم|ايام)/.exec(t); if (ago) f.last_order.push('before:' + Number(ago[1]));
    const lately = /(?:في|خلال) اخر (\d{1,3}) (?:يوم|ايام)/.exec(t); if (lately && PRESETS.some(([k]) => k === 'last' + Number(lately[1]))) f.last_order.push('within:last' + Number(lately[1]));
    if (/كاش|عند الاستلام|cod/.test(t)) f.pay.push('cod'); if (/فيزا|كارت|بطاقه|visa/.test(t)) f.pay.push('card'); if (/سهوله|souhoola/.test(t)) f.pay.push('souhoola');
    if (/تقسيط/.test(t)) f.pay.push('installments'); if (/محفظه|wallet/.test(t)) f.pay.push('wallet');
    if (/(بدون|من غير) عربون/.test(t)) f.confirm.push('nodeposit'); else if (/بعربون|دفعوا عربون/.test(t)) f.confirm.push('deposit');
    return clean(f);
  }

  // ---- a report's parts (العنصر «العملاء» › نوع البيانات › الوضع): each filter its own part, its typed values in the states' own words
  /** The data types of «العملاء» as the catalogue lists them: [{ id, label, kind, states: [[id, label]] }] — «كل العملاء» first. */
  const TYPES = [{ id: 'list', label: 'كل العملاء', kind: 'all', states: [['all', 'كل العملاء']] }].concat(KEYS.map((k) => ({ id: k, label: TYPE_LABEL[k], kind: kindOf(k),
    states: kindOf(k) === 'pick' ? PICKS[k].map((x) => (k === 'moods' ? [x[0], { 'سعيد': 'جيد', 'متوسط': 'متوسط', 'متضايق': 'غير جيد' }[x[0]]] : x.slice())) : kindOf(k) === 'num' ? NUM_OPS.map((x) => x.slice()) : DAY_OPS.map((x) => x.slice()) })));
  const isPart = (p) => !!p && p.element === 'customers';
  /** The filters a report's customers parts make together (the parts of other elements are not read). */
  function fromParts(parts) {
    const out = blank();
    for (const p of arr(parts)) { if (!isPart(p)) continue;
      if (p.type === 'list' || !KEYS.includes(p.type)) { const c = clean(p.filters); KEYS.forEach((k) => { if (c[k].length) out[k] = kindOf(k) === 'pick' ? out[k].concat(c[k]) : c[k]; }); continue; }
      out[p.type] = kindOf(p.type) === 'pick' ? out[p.type].concat(arr(p.states)) : arr(out[p.type]).filter((v) => !arr(p.states).some((s) => opOf(s)[0] === opOf(v)[0])).concat(arr(p.states));
    }
    return clean(out);
  }
  /** The filters as a report's parts: one per filter in force, «كل العملاء» when none. */
  function toParts(f) {
    const c = clean(f); const out = KEYS.filter((k) => c[k].length).map((k) => ({ element: 'customers', type: k, states: c[k].slice(), items: [] }));
    return out.length ? out : [{ element: 'customers', type: 'list', states: ['all'], items: [] }];
  }
  /** A kept part as the form holds it: the typed ones' states are the ops picked, what was typed beside them in `vals`. */
  function partOpen(p) {
    const type = String((p && p.type) || ''); const kd = kindOf(type); const states = arr(p && p.states).map(String);
    if (kd !== 'num' && kd !== 'days') return { element: 'customers', type, states: kd === 'pick' ? clean({ [type]: states })[type] : states, items: [] };
    const c = kd === 'num' ? numPair(type, states) : dayPair(states); const vals = {}; const ops = [];
    const had = p && p.vals && typeof p.vals === 'object' ? p.vals : {}; // a part the form already holds keeps what was typed
    arr(p && p.states).forEach((s) => { const [op, x] = opOf(s); const o = op || String(s); if ((kd === 'num' ? NUM_OPS : DAY_OPS).some((z) => z[0] === o) && !ops.includes(o)) { ops.push(o); vals[o] = valOf(c, o) || (op ? x : had[o] == null ? '' : String(had[o])); } });
    return { element: 'customers', type, states: ops, vals, items: [] };
  }
  /** The form's part as it is kept: 'gt:1000' — an op with nothing typed is left out. */
  function partSpec(p) {
    const type = String((p && p.type) || ''); const kd = kindOf(type); const states = arr(p && p.states).map(String);
    if (kd !== 'num' && kd !== 'days') return { element: 'customers', type, states: states.slice(), items: [] };
    const raw = states.map((op) => op + ':' + String((p.vals || {})[op] == null ? '' : (p.vals || {})[op]).trim());
    return { element: 'customers', type, states: kd === 'num' ? numPair(type, raw) : dayPair(raw), items: [] };
  }
  /** What a part of the form still lacks: '' = fine. */
  function partError(p) {
    const type = String((p && p.type) || ''); const kd = kindOf(type); if (kd !== 'num' && kd !== 'days') return '';
    const vals = (p && p.vals) || {};
    for (const op of arr(p && p.states)) { const v = String(vals[op] == null ? '' : vals[op]).trim();
      if (v === '') return '«' + TYPE_LABEL[type] + '»: ' + (op === 'within' ? 'اختار المدة' : 'اكتب الرقم') + ' بتاع «' + nameIn(kd === 'num' ? NUM_OPS : DAY_OPS, op) + '»'; }
    return error({ [type]: arr(p && p.states).map((op) => op + ':' + String(vals[op] == null ? '' : vals[op]).trim()) }) || '';
  }

  // ---- the browser
  const h = (...a) => root.IBUI.h(...a);
  const numInput = (id, value, label, unit, on, money) => { const el = h('input', { id, class: 'input', type: 'text', inputmode: money ? 'decimal' : 'numeric', dir: 'ltr', autocomplete: 'off', placeholder: 'اكتب الرقم', 'aria-label': label, value: value == null ? '' : String(value) });
    el.addEventListener('input', () => on(el.value.trim())); return h('label', { class: 'field cf-num' }, h('span', { class: 'flabel' }, label), h('span', { class: 'cf-two' }, el, unit ? h('span', { class: 't-small help', 'aria-hidden': 'true' }, unit) : null)); };
  /** «خلال مدة محددة»: the system's periods in a list, «مدة مخصصة» = two dates. `value` = a preset's id or 'from..to'. */
  function withinField(id, value, label, on, redraw) {
    const U = root.IBUI; const v = String(value || ''); const custom = v.indexOf('..') >= 0; const r = custom ? withinRange(v) || { from: '', to: '' } : { from: '', to: '' };
    const sel = U.Select({ id, label, search: false, placeholder: 'اختار المدة', options: [{ value: '', label: 'من غير مدة' }].concat(PRESETS.map(([k, l]) => ({ value: k, label: l }))).concat([{ value: 'custom', label: 'مدة مخصصة (من – لحد)' }]), value: custom ? 'custom' : v,
      onChange: (nv) => { on(nv === 'custom' ? '..' : nv || ''); if (redraw) redraw(); } });
    if (!custom) return h('div', { class: 'cf-within', 'data-cf-within': id }, sel);
    const date = (i, lab) => { const el = h('input', { id: id + '-' + (i ? 'to' : 'from'), type: 'date', class: 'input', dir: 'ltr', value: i ? r.to : r.from, 'aria-label': label + ' — ' + lab });
      el.addEventListener('input', () => { if (i) r.to = el.value || ''; else r.from = el.value || ''; on(r.from + '..' + r.to); }); return h('label', { class: 'field' }, h('span', { class: 'flabel' }, lab), el); };
    return h('div', { class: 'cf-within', 'data-cf-within': id }, sel, h('div', { class: 'row cols2' }, date(0, 'من'), date(1, 'لحد')));
  }
  /** The inputs of a typed part of the report's form, for the ops picked in «الوضع» (nothing for a list of choices). */
  function partFields(p, redraw, idp, onInput) {
    const type = String((p && p.type) || ''); const kd = kindOf(type); if (kd !== 'num' && kd !== 'days') return null;
    p.vals = p.vals || {}; const id = (op) => (idp || 'cfp') + '-' + op; const said = () => { if (typeof onInput === 'function') onInput(); };
    const ops = arr(p.states).filter((op) => (kd === 'num' ? NUM_OPS : DAY_OPS).some((z) => z[0] === op)); if (!ops.length) return null;
    return h('div', { class: 'cf-part row cols2', 'data-cf-part': type }, ops.map((op) => (kd === 'num'
      ? numInput(id(op), p.vals[op], TYPE_LABEL[type] + ' — ' + nameIn(NUM_OPS, op), NUMS[type], (v) => { p.vals[op] = v; said(); }, type === 'total')
      : op === 'before' ? numInput(id(op), p.vals[op], TYPE_LABEL[type] + ' — من كام يوم أو أكتر', 'يوم', (v) => { p.vals[op] = v; said(); })
        : withinField(id(op), p.vals[op], TYPE_LABEL[type] + ' — خلال', (v) => { p.vals[op] = v; said(); }, redraw))));
  }
  /** The kit's «فلتر» groups in the table's order (its columns): the choices, the two numbers typed, the days and the period. */
  const MENU_ORDER = ['chans', 'moods', 'stages', 'orders', 'total', 'last_order', 'stars', 'team', 'last_active', 'pay', 'confirm'];
  function groups() {
    return MENU_ORDER.map((k) => { const kd = kindOf(k);
      if (kd === 'pick') return { key: k, label: LABEL[k], options: PICKS[k].map((x) => (k === 'moods' ? [x[0], moodLabel(x[0])] : x.slice())) };
      if (kd === 'num') return { key: k, label: LABEL[k], span: true, labels: NUM_OPS.map((x) => x[1]), unit: NUMS[k], help: k === 'orders' ? 'أوردراته من غير الملغي والمرتجع — اكتب «أكبر من» أو «أصغر من» أو الاتنين.' : 'اكتب «أكبر من» أو «أصغر من» أو الاتنين (بالجنيه).' };
      return { key: k, label: LABEL[k], range: true, days: 'عدد الأيام قبل', options: [], help: '«عدد الأيام قبل» = من كام يوم أو أكتر — أو اختار مدة «من / لحد».' }; });
  }
  /** The filters as the menu holds them: a number's two as [gt, lt], the days as [from, to, days]. */
  function toMenu(f) {
    const c = clean(f); const out = {};
    KEYS.forEach((k) => { const kd = kindOf(k); if (kd === 'pick') out[k] = c[k].slice(); else if (kd === 'num') { const a = [valOf(c[k], 'gt'), valOf(c[k], 'lt')]; out[k] = a[0] !== '' || a[1] !== '' ? a : []; }
      else { const r = withinRange(valOf(c[k], 'within'), cairoDay()) || { from: '', to: '' }; const a = [r.from || '', r.to || '', valOf(c[k], 'before')]; out[k] = a[0] || a[1] || a[2] !== '' ? a : []; } });
    return out;
  }
  /** … and back: what the menu holds → the filters as typed (clean drops what is not a number). */
  function fromMenu(d) {
    const o = d && typeof d === 'object' ? d : {}; const out = {};
    KEYS.forEach((k) => { const kd = kindOf(k); const a = arr(o[k]); if (kd === 'pick') out[k] = a.slice();
      else if (kd === 'num') out[k] = [String(a[0] == null ? '' : a[0]).trim() !== '' ? 'gt:' + String(a[0]).trim() : '', String(a[1] == null ? '' : a[1]).trim() !== '' ? 'lt:' + String(a[1]).trim() : ''].filter(Boolean);
      else out[k] = [String(a[2] == null ? '' : a[2]).trim() !== '' ? 'before:' + String(a[2]).trim() : '', a[0] || a[1] ? 'within:' + (a[0] || '') + '..' + (a[1] || '') : ''].filter(Boolean); });
    return out;
  }
  /** The filters as a form's controls (a segment's conditions): the lists of choices, the numbers' two and the days' two. */
  function fields(f, redraw, idp, onInput) {
    const K = root.IBKit; const id = (k) => (idp || 'cf') + '-' + k; const said = (k) => { mark(); if (typeof onInput === 'function') onInput(k); };
    const pick = (k) => K.MultiPick({ id: id(k), label: LABEL[k], field: true, placeholder: 'الكل', options: PICKS[k].map((x) => (k === 'moods' ? [x[0], moodLabel(x[0])] : x.slice())), value: arr(f[k]).filter((v) => PICKS[k].some((x) => x[0] === v)), onChange: (v) => { f[k] = v; if (redraw) redraw(k); } });
    const setOp = (k, op, v) => { const rest = arr(f[k]).filter((x) => opOf(x)[0] !== op); f[k] = v === '' ? rest : rest.concat([op + ':' + v]); };
    // each number's two: «أكبر من» / «أصغر من» named beside its own box — not a placeholder that goes once typed
    const num = (k) => h('div', { class: 'field cf-span', 'data-cf-key': k }, h('span', { class: 'flabel' }, LABEL[k]), h('div', { class: 'cf-two cf-ops' }, NUM_OPS.map(([op, lab]) => { const el = h('input', { id: id(k) + '-' + op, class: 'input', type: 'text', inputmode: k === 'total' ? 'decimal' : 'numeric', dir: 'ltr', autocomplete: 'off', placeholder: '—', 'aria-label': LABEL[k] + ' — ' + lab, value: valOf(f[k], op), 'data-cf-num': k + ':' + op });
      el.addEventListener('input', () => { setOp(k, op, el.value.trim()); said(k); }); return h('label', { class: 'cf-op', for: id(k) + '-' + op }, h('span', { class: 'cf-op-l' }, lab), el); })), h('div', { class: 'help' }, k === 'orders' ? 'أوردراته من غير الملغي والمرتجع' : 'بالجنيه'));
    const days = (k) => { const b = h('input', { id: id(k) + '-before', class: 'input', type: 'text', inputmode: 'numeric', dir: 'ltr', autocomplete: 'off', placeholder: '—', 'aria-label': LABEL[k] + ' — عدد الأيام قبل', value: valOf(f[k], 'before'), 'data-cf-num': k + ':before' });
      b.addEventListener('input', () => { setOp(k, 'before', b.value.trim()); said(k); });
      return h('div', { class: 'field cf-days', 'data-cf-key': k }, h('span', { class: 'flabel' }, LABEL[k]),
        h('label', { class: 'cf-two cf-ops cf-ago', for: id(k) + '-before' }, h('span', { class: 'cf-op-l' }, 'من'), b, h('span', { class: 'cf-op-u' }, 'يوم أو أكتر')),
        h('div', { class: 'cf-or', 'aria-hidden': 'true' }, h('span', null, 'أو')),
        withinField(id(k) + '-within', valOf(f[k], 'within'), 'خلال مدة محددة', (v) => { setOp(k, 'within', v); said(k); }, () => { if (redraw) redraw(k); })); };
    const errEl = h('div', { class: 'err-msg', role: 'alert', 'data-cf-err': '', hidden: true });
    // five small titled groups — who the customer is, buying, ratings, activity, paying — each with how many of its conditions are on
    const SECS = [['who', 'users', 'العميل', ['chans', 'moods', 'stages'], 3], ['buy', 'wallet', 'الشراء', ['total', 'orders'], 2], ['rate', 'star', 'التقييم', ['stars', 'team'], 2],
      ['when', 'clock', 'النشاط', ['last_order', 'last_active'], 2], ['pay', 'check', 'الدفع والتأكيد', ['pay', 'confirm'], 2]];
    const badges = {};
    const ctl = (k) => (kindOf(k) === 'pick' ? pick(k) : kindOf(k) === 'num' ? num(k) : days(k));
    const sec = ([key, icon, title, ks, n]) => { badges[key] = { el: h('span', { class: 'cf-sec-n', 'data-cf-sec-n': key, hidden: true }), ks };
      return h('section', { class: 'cf-sec', 'data-cf-sec': key, 'aria-label': title }, h('header', { class: 'cf-sec-h' }, h('span', { class: 'cf-sec-ic', 'aria-hidden': 'true' }, root.IBUI.Icon(icon, 'sm')), h('b', null, title), badges[key].el),
        h('div', { class: 'cf-sec-b row cols' + n }, ks.map(ctl))); };
    function mark() { const e = error(f); errEl.hidden = !e; errEl.textContent = e || '';
      const c = clean(f); Object.keys(badges).forEach((key) => { const b = badges[key]; const on = b.ks.filter((k) => c[k].length).length; b.el.hidden = !on; b.el.textContent = on ? (on === 1 ? 'شرط' : on === 2 ? 'شرطين' : on + ' شروط') : ''; }); }
    const wrap = h('div', { class: 'cf-fields', 'data-cf-fields': '' }, SECS.map(sec), errEl);
    mark();
    return wrap;
  }

  const api = { KEYS, LABEL, TYPE_LABEL, MOODS, STAGES, STARS, STAR_NAME, RANGES, CHANS, PAYS, CONFIRMS, NUM_OPS, DAY_OPS, PRESETS, TYPES, kindOf, blank, clean, compact, count, isEmpty, error,
    moodOf, rateOf, starsOf, teamOf, stageOf, chansOf, paysOf, confirmsOf, lastOrderDay, lastActiveDay, match, facets, describe, stateLabel, fromText, groups, toMenu, fromMenu, fields,
    fromParts, toParts, partOpen, partSpec, partError, partFields, moodLabel, chanLabel, payLabel, confirmLabel, presetRange, _norm: norm };
  root.IBCustomerFilters = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
