/* بوابة المبتكر v2 — the screens (docs/superpowers/plans/2026-12-23-maker-portal-v2.md, phase 2): the prototype «بوابة المبتكر»
   (artifact src/maker/js/app1.js + app2.js) on real data. IBPortalV2.start(DATA, API, hooks) draws نظرة عامة · الأوردرات · المنتجات ·
   الحسابات · الطلبات · بيانات المبتكر from IBPortalData.build; every change goes through the Edge Function `portal` (API = IBPortalAPI):
   the line status (decision 11 — «قيد التصنيع» ↔ «جاهز للشحن»), the requests (decision 5) and the password. The sign-in is portal.js. */
(function () {
  'use strict';
  function start(DATA, API, hooks) {
  hooks = hooks || {};
  // after a change: the server's rows again, in place (the screens hold DATA / P / M)
  async function refresh() {
    const r = await window.IBPortalData.load(API, window.IB.TODAY); if (!r.ok) return false;
    const d = r.data; Object.keys(DATA).forEach((k) => { if (k !== 'maker') DATA[k] = d[k]; }); Object.assign(DATA.maker, d.maker);
    P.clear(); DATA.products.concat(DATA.extra || []).forEach((p) => P.set(p.id, p)); return true;
  }
  function logout() { stopTicker(); API.token.set(''); if (root) root.remove(); root = null; if (hooks.onLogout) hooks.onLogout(); }
  const stopTicker = () => {};
const IB = window.IB, U = IB.ui;
const { h, Icon, num, ltr, Button, Tag, StatusTag, DelayBadge, DeliveryCounter, InlineNote, EmptyState, Table, Pager, Chips, Seg, Checkbox, Select, SearchField, Field, Modal, toast, KpiTile, CatCard, InfoRow, Logo, keepFocus } = U;
// a price the system does not know yet (no rate on the maker) shows «—», never 0
const egp = (n) => (n == null || Number.isNaN(n) ? h('span', { class: 'help' }, '—') : U.egp(n));
const money = IB.money, dShort = IB.dShort, dLong = IB.dLong, TODAY = IB.TODAY;
const P = new Map(DATA.products.concat(DATA.extra || []).map((p) => [p.id, p]));
const M = DATA.maker;
// مدة التصنيع والحد الأقصى على مستوى المبتكر (owner, 22 Dec) — not per product any more
const isOpen = (o) => IB.OPEN.includes(o.status);
const lateOf = (o) => { const d = IB.delayOf(o); return !!d && d.state === 'late'; };
const riskOf = (o) => { const d = IB.delayOf(o); return !!d && d.state === 'risk'; };
const toLatin = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const toNum = (s) => { const t = toLatin(s).replace(/[٬,\s]/g, '').replace('٫', '.'); return t === '' ? NaN : Number(t); };
// Egyptian Arabic counting: 1 → «أوردر واحد», 2 → «أوردرين», 3–10 → «3 أوردرات», 11+ → «11 أوردر»
const WORDS = { order: ['أوردر واحد', 'أوردرين', 'أوردرات', 'أوردر'], choice: ['اختيار واحد', 'اختيارين', 'اختيارات', 'اختيار'], variant: ['متغيّر واحد', 'متغيّرين', 'متغيّرات', 'متغيّر'], photo: ['صورة واحدة', 'صورتين', 'صور', 'صورة'], day: ['يوم واحد', 'يومين', 'أيام', 'يوم'], time: ['مرة واحدة', 'مرتين', 'مرات', 'مرة'],
  prod: ['منتج واحد', 'منتجين', 'منتجات', 'منتج'], trip: ['مشوار واحد', 'مشوارين', 'مشاوير', 'مشوار'], piece: ['قطعة واحدة', 'قطعتين', 'قطع', 'قطعة'], req: ['طلب واحد', 'طلبين', 'طلبات', 'طلب'],
  transfer: ['تحويل واحد', 'تحويلين', 'تحويلات', 'تحويل'], move: ['حركة واحدة', 'حركتين', 'حركات', 'حركة'],
  design: ['تصميم واحد', 'تصميمين', 'تصميمات', 'تصميم'] }; // P8: the designs' own count on «نظرة عامة»
const pl = (n, w) => { const W = WORDS[w]; return n === 0 ? '0 ' + W[3] : n === 1 ? W[0] : n === 2 ? W[1] : n <= 10 ? n + ' ' + W[2] : n + ' ' + W[3]; };
const joined = M.joined;

// ---------- state ----------
const blankVar = () => ({ img: null, color: '', size: '', price: '' });
const blankProd = () => ({ name: '', cat: '', vars: [blankVar()] });
const freshRq = (type) => ({ type: type || null, newp: [blankProd()], oSubj: '', oTxt: '', sel: new Set(), pq: '', pcat: 'all', np: {}, pct: '', reason: '', reasonTxt: '', days: '', capN: '', capPer: 'week', scope: 'all',
  dCairo: M.delivery.cairo == null ? '' : String(M.delivery.cairo), dOther: M.delivery.other == null ? '' : String(M.delivery.other), amount: '', note: '', tried: false });
const S = {
  view: 'app', tab: 'overview',
  ov: { preset: 'cur', from: null, to: null, open: {} }, ord: { q: '', f: 'all', page: 1, sort: 'new' }, prd: { q: '', f: 'all', cat: 'all', sub: 'all', sort: 'buys', page: 1, sel: new Set() },
  acc: { lf: 'all', page: 1, per: { preset: 'cur', from: null, to: null }, open: {} }, rq: freshRq(), rqh: { f: 'all', page: 1, flash: null }, pf: { tab: 'id', pw0: '', pw1: '', pw2: '', show: {}, errs: {} },
};
const setHash = (x) => { try { history.replaceState(null, '', '#' + x); } catch (e) { /* sandboxed frame */ } };
let root = null;
const host = () => { if (!root) { root = h('div', { id: 'portal', dir: 'rtl', lang: 'ar' }); document.body.append(root); } return root; };

const TABS = [
  { id: 'overview', label: 'نظرة عامة', icon: 'home' }, { id: 'orders', label: 'الأوردرات', icon: 'package' }, { id: 'products', label: 'المنتجات', icon: 'tag' },
  { id: 'accounts', label: 'الحسابات', icon: 'wallet' }, { id: 'requests', label: 'الطلبات', icon: 'ticket' }, { id: 'profile', label: 'بيانات المبتكر', short: 'بياناتي', icon: 'briefcase' },
];
function go(tab, patch) {
  if (patch) patch();
  S.tab = tab; setHash(tab); renderApp(); window.scrollTo(0, 0);
  const t = document.getElementById('page-title'); if (t) t.focus({ preventScroll: true });
}

// ---------- shell: sidebar (desktop) → rail (tablet) → bottom nav (mobile), same as the team system ----------
function UserMenu() {
  const anchor = h('div', { class: 'pop-anchor' });
  const btn = h('button', { type: 'button', class: 'user-btn', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'حسابك: ' + M.name },
    h('span', { class: 'avatar', 'aria-hidden': 'true' }, M.name.slice(0, 1)), h('span', { class: 'nm t-label' }, M.name), Icon('chevD', 'sm'));
  let menu = null;
  const close = (f) => { if (!menu) return; menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', out, true); if (f) btn.focus(); };
  const out = (e) => { if (!anchor.contains(e.target)) close(false); };
  const open = () => {
    menu = h('div', { class: 'menu acct end', role: 'menu', 'aria-label': 'حسابك',
      onKeydown: (e) => { const it = [...menu.querySelectorAll('[role=menuitem]')]; const i = it.indexOf(document.activeElement);
        if (e.key === 'Escape') { e.preventDefault(); close(true); } else if (e.key === 'ArrowDown') { e.preventDefault(); it[(i + 1) % it.length].focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); it[(i - 1 + it.length) % it.length].focus(); } else if (e.key === 'Tab') close(false); } },
      h('div', { class: 'acct-h' }, h('b', null, M.name), M.phoneIntl ? h('small', null, ltr(M.phoneIntl)) : null),
      h('button', { type: 'button', class: 'opt', role: 'menuitem', onClick: () => { close(false); go('profile'); } }, Icon('briefcase', 'sm'), 'بيانات المبتكر'),
      h('button', { type: 'button', class: 'opt danger', role: 'menuitem', onClick: () => { close(false); logout(); } }, Icon('lock', 'sm'), 'خروج'));
    anchor.append(menu); btn.setAttribute('aria-expanded', 'true'); document.addEventListener('mousedown', out, true); menu.querySelector('[role=menuitem]').focus();
  };
  btn.addEventListener('click', () => (menu ? close(true) : open()));
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && !menu) { e.preventDefault(); open(); } });
  anchor.append(btn); return anchor;
}
function renderApp() {
  const late = DATA.orders.filter(lateOf).length;
  const badge = (id) => (id === 'orders' && late ? h('span', { class: 'badge', 'aria-hidden': 'true' }, String(late)) : null);
  const aria = (t) => (t.id === 'orders' && late ? t.label + ' — ' + late + ' متأخرة' : null);
  const side = h('aside', { class: 'sidebar' },
    h('div', { class: 'brand' }, Logo({ tone: 'reversed', width: 150 }), Logo({ tone: 'reversed', width: 40, mark: true }), h('span', { class: 'tagline' }, 'بوابة المبتكر')),
    h('nav', { class: 'side-nav', 'aria-label': 'أقسام البوابة' }, TABS.map((t) => h('button', { type: 'button', class: 'nav-item', 'aria-current': S.tab === t.id ? 'page' : null, 'aria-label': aria(t), onClick: () => go(t.id) },
      Icon(t.icon), h('span', { class: 'nav-lbl' }, h('span', { class: 'l-full' + (t.short ? ' has-short' : '') }, t.label), t.short ? h('span', { class: 'l-short' }, t.short) : null), badge(t.id)))),
    h('button', { type: 'button', class: 'nav-item nav-out', onClick: logout }, Icon('lock'), h('span', { class: 'nav-lbl' }, 'خروج')));
  const top = h('header', { class: 'topbar' },
    h('div', { class: 'tb-brand' }, Logo({ tone: 'color', width: 28, mark: true }), h('span', null, 'بوابة المبتكر')),
    h('div', { class: 'tb-end' }, UserMenu()));
  const bn = h('nav', { class: 'bottom-nav', 'aria-label': 'أقسام البوابة' }, TABS.filter((t) => t.id !== 'profile').map((t) => h('button', { type: 'button', class: 'bn-item', 'aria-current': S.tab === t.id ? 'page' : null, 'aria-label': aria(t), onClick: () => go(t.id) },
    h('span', { class: 'pill' }, Icon(t.icon), badge(t.id)), h('span', { class: 'bn-lbl' }, t.short || t.label))));
  const page = { overview: OverviewPage, orders: OrdersPage, products: ProductsPage, accounts: AccountsPage, requests: RequestsPage, profile: ProfilePage }[S.tab]();
  fill(host(), h('div', { class: 'app' },
    h('a', { class: 'skip', href: '#content', onClick: (e) => { e.preventDefault(); const t = document.getElementById('page-title'); if (t) t.focus(); } }, 'تخطّى للمحتوى'),
    side, h('div', { class: 'main' }, top, h('main', { class: 'content', id: 'content' }, page)), bn));
}
function PageHead(title, sub, actions) {
  return h('div', { class: 'page-head row' }, h('div', { class: 'title-block' }, h('h1', { class: 't-h3', id: 'page-title', tabindex: '-1' }, title), sub ? h('p', { class: 't-body' }, sub) : null), actions ? h('div', { class: 'actions' }, actions) : null);
}
function GroupHead(title, sub, id, acts) { return h('div', { class: 'grp-h' }, h('div', { class: 'grp-t' }, h('h2', { class: 't-h5', id }, title), sub ? h('p', { class: 't-small' }, sub) : null), acts || null); }
function Sec({ title, sub, body, acts, id, cls }) {
  return h('section', { class: 'card sec' + (cls ? ' ' + cls : ''), 'aria-labelledby': id },
    h('div', { class: 'sec-h' }, h('div', { class: 'sec-t' }, h('h2', { class: 't-h5', id, tabindex: '-1' }, title), sub ? h('span', { class: 'sub t-small' }, sub) : null), acts ? h('div', { class: 'acts' }, acts) : null),
    h('div', { class: 'sec-b' }, body));
}
function ProdCell(p, opts) {
  opts = opts || {};
  return h('span', { class: 'prod' + (opts.lg ? ' lg' : '') }, h('span', { class: 'thumb' }, h('img', { src: p.img, alt: '', loading: 'lazy', decoding: 'async', width: '56', height: '56' })),
    h('span', { class: 'pt' }, h('b', { class: 'pn' }, p.name), h('small', null, ltr('#' + p.id), p.size ? h('span', { class: 'sep' }, ' · ') : null, p.size ? num(p.size) : null)));
}
const td = (v, cls) => ({ __td: true, v, cls });
// replaceChildren() turns null into the text "null" — every swap goes through fill(), which drops empty parts
const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false && k !== '')); return el; };

function normPhone(s) {
  let t = toLatin(s).replace(/[\s\-().]/g, '');
  if (t.startsWith('+20')) t = '0' + t.slice(3); else if (t.startsWith('0020')) t = '0' + t.slice(4); else if (t.startsWith('20') && t.length === 12) t = '0' + t.slice(2); else if (/^1[0125]\d{8}$/.test(t)) t = '0' + t;
  return /^01[0125]\d{8}$/.test(t) ? t : null;
}
// ---------- نظرة عامة ----------
// ---------- the overview period: a date-range picker (system .dp.range). Default = the current account period:
// the maker's account runs in half months — 1→15 and 16→the month's end — picked from today's date (owner, 22 Dec).
const FIRST_DAY = DATA.orders.reduce((m, o) => (o.date < m ? o.date : m), TODAY).slice(0, 8) + '01';
const monthEnd = (iso) => iso.slice(0, 8) + String(new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7), 0)).getUTCDate()).padStart(2, '0');
const addMonths = (iso, n) => { const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 10); };
const halfOf = (iso) => (+iso.slice(8, 10) <= 15 ? [iso.slice(0, 8) + '01', iso.slice(0, 8) + '15'] : [iso.slice(0, 8) + '16', monthEnd(iso)]);
const RANGES = [
  ['cur', 'مدة الحساب الحالية', () => halfOf(TODAY)], ['prev', 'مدة الحساب اللي فاتت', () => halfOf(IB.addDays(halfOf(TODAY)[0], -1))],
  ['today', 'اليوم', () => [TODAY, TODAY]], ['yday', 'أمس', () => [IB.addDays(TODAY, -1), IB.addDays(TODAY, -1)]],
  ['7d', 'آخر 7 أيام', () => [IB.addDays(TODAY, -6), TODAY]], ['30d', 'آخر 30 يومًا', () => [IB.addDays(TODAY, -29), TODAY]],
  ['month', 'هذا الشهر', () => [TODAY.slice(0, 8) + '01', monthEnd(TODAY)]], ['lmonth', 'الشهر الماضي', () => { const f = addMonths(TODAY, -1); return [f, monthEnd(f)]; }],
  ['3m', 'آخر 3 شهور', () => [addMonths(TODAY, -2), TODAY]], ['all', 'أقصى فترة', () => [FIRST_DAY, TODAY]], ['custom', 'مخصص', null]];
function periodTxt(f, t) {
  const [fy, fm, fd] = [f.slice(0, 4), +f.slice(5, 7), +f.slice(8, 10)], [ty, tm, td2] = [t.slice(0, 4), +t.slice(5, 7), +t.slice(8, 10)];
  if (f === t) return dLong(f);
  if (fy === ty && fm === tm) return fd + ' – ' + td2 + ' ' + IB.MONTHS[tm - 1] + ' ' + ty;
  if (fy === ty) return fd + ' ' + IB.MONTHS[fm - 1] + ' – ' + td2 + ' ' + IB.MONTHS[tm - 1] + ' ' + ty;
  return dLong(f) + ' – ' + dLong(t);
}
function ovPeriod(o) {
  o = o || S.ov; const r = RANGES.find((x) => x[0] === o.preset);
  const [from, to] = o.preset === 'custom' ? [o.from, o.to] : r[2]();
  return { preset: o.preset, label: r[1], from, to, txt: (o.preset === 'custom' ? '' : r[1] + ': ') + periodTxt(from, to) };
}
const parseD = (t) => { const m = toLatin(t).trim().match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/); if (!m) return null; const iso = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); const d = new Date(iso + 'T00:00:00Z'); return isNaN(d) || d.toISOString().slice(0, 10) !== iso ? null : iso; };
// one picker for any page: «نظرة عامة» (S.ov, fk ovp) and «الحسابات» (S.acc.per, fk accp)
function PeriodPicker(so, fk) {
  so = so || S.ov; fk = fk || 'ovp';
  const cur = ovPeriod(so);
  const st = { preset: cur.preset, from: cur.from, to: cur.to, view: (cur.to > TODAY ? TODAY : cur.to).slice(0, 7) + '-01' };
  const anchor = h('div', { class: 'pop-anchor ovp-anchor' });
  const trigger = h('button', { type: 'button', class: 'date-field ovp-btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-fk': fk, 'aria-label': 'الفترة: ' + cur.txt },
    Icon('calendar', 'sm'), h('span', { class: 'ovp-t' }, h('b', null, cur.preset === 'custom' ? 'فترة مخصصة' : cur.label), h('span', { class: 'range-label t-small' }, periodTxt(cur.from, cur.to))), Icon('chevD', 'sm'));
  let pop = null;
  const close = (focus) => { if (!pop) return; pop.remove(); pop = null; trigger.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', onKey, true); if (focus) trigger.focus(); };
  const outside = (e) => { if (pop && !anchor.contains(e.target) && !e.target.closest('.menu')) close(false); };
  const onKey = (e) => { if (e.key === 'Escape' && pop && !pop.querySelector('[aria-expanded=true]')) { e.preventDefault(); e.stopPropagation(); close(true); } };
  const setPreset = (id) => { st.preset = id; if (id !== 'custom') { const r = RANGES.find((x) => x[0] === id)[2](); st.from = r[0]; st.to = r[1]; st.view = (st.to > TODAY ? TODAY : st.to).slice(0, 7) + '-01'; } draw(); };
  const pickDay = (iso) => { st.preset = 'custom'; if (st.from && !st.to) { if (iso < st.from) { st.to = st.from; st.from = iso; } else st.to = iso; } else { st.from = iso; st.to = null; } draw(); };
  function Cal(m0, nav) {
    const days = []; const dow0 = (new Date(m0 + 'T00:00:00Z').getUTCDay() + 1) % 7; const start = IB.addDays(m0, -dow0);
    for (let i = 0; i < 42; i++) {
      const d = IB.addDays(start, i); const out = d.slice(0, 7) !== m0.slice(0, 7);
      if (out) { days.push(h('span', { class: 'day outside', 'aria-hidden': 'true' }, String(+d.slice(8, 10)))); continue; }
      const sel = d === st.from || d === st.to; const inr = st.from && st.to && d > st.from && d < st.to && d <= TODAY;
      days.push(h('button', { type: 'button', class: 'day' + (d === TODAY ? ' today' : '') + (sel ? ' sel' : '') + (inr ? ' inrange' : ''), disabled: d > TODAY, 'aria-pressed': String(sel), 'aria-label': dLong(d), 'data-day': d, onClick: () => pickDay(d) }, String(+d.slice(8, 10))));
      if (i >= 35 && days.slice(-7).every((x) => x.classList.contains('outside'))) break;
    }
    const prevOk = m0 > FIRST_DAY.slice(0, 7) + '-01', nextOk = m0.slice(0, 7) < TODAY.slice(0, 7);
    return h('div', { class: 'cal' },
      h('div', { class: 'cal-h' }, nav !== 'next' ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الشهر اللي قبله', 'data-fk': 'dp-prev', disabled: !prevOk, onClick: () => { st.view = addMonths(st.view, -1); draw(); } }, Icon('chevR', 'sm')) : h('span', { class: 'cal-sp' }),
        h('span', { class: 't-label' }, IB.monthName(m0) + ' ' + m0.slice(0, 4)),
        nav !== 'prev' ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'الشهر اللي بعده', 'data-fk': 'dp-next', disabled: !nextOk, onClick: () => { st.view = addMonths(st.view, 1); draw(); } }, Icon('chevL', 'sm')) : h('span', { class: 'cal-sp' })),
      h('div', { class: 'cal-grid' }, ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'].map((x) => h('span', { class: 'dow', 'aria-hidden': 'true' }, x)), days));
  }
  const dateIn = (key, fk) => h('div', { class: 'input' }, h('input', { type: 'text', inputmode: 'numeric', dir: 'ltr', value: st[key] ? dShort(st[key]) : '', placeholder: 'يوم/شهر/سنة', 'aria-label': key === 'from' ? 'من تاريخ' : 'لحد تاريخ', 'data-fk': fk,
    onChange: (e) => { const v = parseD(e.target.value); if (v && v <= TODAY) { st[key] = v; st.preset = 'custom'; if (st.from && st.to && st.from > st.to) [st.from, st.to] = [st.to, st.from]; st.view = (st.to || st.from).slice(0, 7) + '-01'; } keepFocus(draw); } }));
  function draw() {
    if (!pop) return;
    const left = st.view, right = addMonths(st.view, -1); const phone = window.matchMedia('(max-width:767px)').matches; // phone: one month, both arrows
    fill(pop,
      h('div', { class: 'dp-body' },
        h('div', { class: 'presets', role: 'radiogroup', 'aria-label': 'فترات جاهزة' }, RANGES.map(([id, lab]) => h('button', { type: 'button', class: 'radio', role: 'radio', 'aria-checked': String(st.preset === id), 'data-fk': 'dpp-' + id, onClick: () => keepFocus(() => setPreset(id)) }, h('i'), h('span', null, lab)))),
        h('div', { class: 'cals' }, phone ? Cal(left, 'both') : [Cal(right, 'prev'), Cal(left, 'next')])),
      h('div', { class: 'range-row' },
        Select({ id: 'dp-preset', value: st.preset, options: RANGES.map(([id, l]) => ({ id, label: l })), label: 'الفترة', fk: 'dp-preset', onChange: (id) => { setPreset(id); setTimeout(() => { const b = document.querySelector('[data-fk="dp-preset"]'); if (b) b.focus(); }); } }),
        dateIn('from', 'dp-from'), h('span', { 'aria-hidden': 'true' }, '–'), dateIn('to', 'dp-to')),
      h('div', { class: 'dp-foot' }, h('span', { class: 'tz' }, st.to ? 'الفترة: ' + periodTxt(st.from, st.to) : 'اختار يوم النهاية من النتيجة'),
        Button({ label: 'إلغاء', onClick: () => close(true) }),
        Button({ type: 'primary', label: 'تحديث', disabled: !st.from || !st.to, attrs: { 'data-fk': 'dp-apply' }, onClick: () => { Object.assign(so, { preset: st.preset, from: st.from, to: st.to }); close(false); renderApp(); setTimeout(() => { const t = document.querySelector('[data-fk="' + fk + '"]'); if (t) t.focus(); }); } })));
  }
  trigger.addEventListener('click', () => {
    if (pop) { close(true); return; }
    pop = h('div', { class: 'dp range', role: 'dialog', 'aria-label': 'اختار الفترة' }); anchor.append(pop); trigger.setAttribute('aria-expanded', 'true'); draw();
    document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', onKey, true);
    setTimeout(() => { const f = pop && pop.querySelector('.radio[aria-checked=true]'); if (f && f.offsetParent) f.focus(); });
  });
  anchor.append(trigger);
  return anchor;
}
// accordion section (owner, 22 Dec): the whole green header is one button (title · sub · ⌄ box at its end); closed by default; the state survives a redraw
function AccSec({ key, id, title, sub, body, cls, store }) {
  const st = store || S.ov.open; const open = !!st[key]; const bid = id + '-b';
  const chev = h('span', { class: 'acc-chev', 'aria-hidden': 'true' }, Icon('chevD', 'sm'));
  const b = h('div', { class: 'sec-b acc-b', id: bid, role: 'region', 'aria-labelledby': id, hidden: !open }, body);
  const btn = h('button', { type: 'button', class: 'acc-tg', id, 'aria-expanded': String(open), 'aria-controls': bid, 'data-fk': 'acc-' + key,
    onClick: () => { const o = !st[key]; st[key] = o; btn.setAttribute('aria-expanded', String(o)); b.hidden = !o; sec.classList.toggle('open', o); } },
    h('span', { class: 'acc-t' }, h('span', { class: 't-h5 acc-tt' }, title), sub ? h('span', { class: 'acc-sub t-small' }, sub) : null), chev);
  const sec = h('section', { class: 'card sec acc-sec' + (open ? ' open' : '') + (cls ? ' ' + cls : '') }, h('h2', { class: 'acc-h' }, btn), b);
  return sec;
}
function OverviewPage() {
  const per = ovPeriod();
  const os = DATA.orders.filter((o) => o.date >= per.from && o.date <= per.to);
  const val = (a) => a.reduce((s, o) => s + o.total, 0);
  const done = os.filter((o) => o.status === 'مكتمل'), can = os.filter((o) => o.status === 'ملغي'), ret = os.filter((o) => o.status === 'مرتجع');
  // قيد التنفيذ / المتأخرة are the state now: every open piece counts, whatever the period (a short period must not hide a late piece)
  const open = DATA.orders.filter(isOpen), late = DATA.orders.filter(lateOf), risk = DATA.orders.filter(riskOf);
  const toOrders = (f) => () => go('orders', () => { Object.assign(S.ord, { f, page: 1, q: '' }); });
  // التقارير المختصرة (owner, 22 Dec, from his picture): two distribution cards — الأوردرات by status, الحساب by movement type;
  // a row = name · bar (relative to the biggest row) · count/amount (share %); tap a row → its details popup
  // owner, 22 Dec: every status and every movement type is listed, one under the other — a type with nothing in the period shows 0
  const ST_ORDER = Object.keys(IB.STATUS_TONE);
  const groups = new Map(ST_ORDER.map((st) => [st, []])); os.forEach((o) => { if (!groups.has(o.status)) groups.set(o.status, []); groups.get(o.status).push(o); });
  const oRows = [...groups.entries()].sort((x, y) => y[1].length - x[1].length || ST_ORDER.indexOf(x[0]) - ST_ORDER.indexOf(y[0])).map(([st, arr]) => ({
    label: st, v: arr.length, txt: String(arr.length), fk: 'od-' + st, aria: st + ': ' + (arr.length ? pl(arr.length, 'order') + ' بقيمة ' + money(val(arr)) + ' جنيه' : 'مفيش'),
    onClick: arr.length ? () => openOrdersDrill({ title: 'الأوردرات — ' + st, arr, sumArr: arr, f: st === 'مكتمل' ? 'done' : st === 'ملغي' ? 'cancel' : st === 'مرتجع' ? 'ret' : 'st', per }) : null }));
  const L = DATA.ledger.filter((e) => e.date >= per.from && e.date <= per.to);
  const lsum = (f) => Math.abs(IB.r2(L.filter(f).reduce((x, e) => x + e.amount, 0))), lcnt = (f) => L.filter(f).length;
  const aDefs = [
    ['رصيدك من المكتمل', (e) => e.kind === 'share' && e.amount > 0, 'share', 'move'], ['نصيب المرتجع', (e) => e.kind === 'share' && e.amount < 0, 'share', 'move'],
    ['العربون', (e) => e.kind === 'deposit', 'deposit', 'order'], ['المواصلات', (e) => e.kind === 'transport', 'transport', 'trip'],
    ['التحصيل الخارجي', (e) => e.kind === 'external', 'external', 'order'], ['التحويلات', (e) => e.kind === 'payout', null, 'transfer']];
  const aRows = aDefs.map(([label, f, kind, w]) => ({ label, v: lsum(f), n: lcnt(f), kind, w })).sort((x, y) => y.v - x.v).map((r) => ({
    label: r.label, v: r.v, txt: money(r.v), unit: 'ج.م', fk: 'ad-' + (r.kind || 'payout') + (r.label === 'نصيب المرتجع' ? '-back' : ''), aria: r.label + ': ' + money(r.v) + ' جنيه — ' + pl(r.n, r.w),
    onClick: !r.n ? null : r.kind ? () => openLedgerDrill(r.kind, L, per) : () => go('accounts', () => { Object.assign(S.acc, { lf: 'payout', page: 1, per: Object.assign({}, S.ov) }); }) }));
  const aTot = aRows.reduce((x, r) => x + r.v, 0);
  const DistCard = ({ title, id, sub, rows, total, foot, empty }) => AccSec({ key: id, title, sub, id, cls: 'dist-card',
    body: rows.some((r) => r.v) ? h('div', { class: 'dist' }, h('div', { class: 'dist-list', role: 'list' }, rows.map((r, i) => { const mx = rows[0].v || 1, pc = total ? Math.round(r.v / total * 100) : 0;
      return h('div', { role: 'listitem' }, h(r.onClick ? 'button' : 'div', { type: r.onClick ? 'button' : null, class: 'dist-row c' + (r.v ? Math.min(i + 1, 4) : 0) + (r.onClick ? '' : ' zero'), 'data-fk': r.fk, 'aria-label': r.aria + ' (' + pc + '%)' + (r.onClick ? '. اعرض التفاصيل' : ''), onClick: r.onClick },
        h('span', { class: 'dist-l' }, r.label),
        h('span', { class: 'dist-bar', 'aria-hidden': 'true' }, r.v ? h('i', { style: 'width:' + Math.max(2, Math.round(r.v / mx * 100)) + '%' }) : null),
        h('span', { class: 'dist-v', 'aria-hidden': 'true' }, num(r.txt), r.unit ? h('small', null, ' ' + r.unit) : null, h('small', { class: 'dist-pc' }, ' ', ltr('(' + pc + '%)'))),
        r.onClick ? Icon('chevL', 'sm dist-go') : h('span', { class: 'dist-go' }))); })), h('p', { class: 't-small help dist-foot' }, foot))
      : EmptyState({ icon: 'chart', title: empty, text: 'غيّر الفترة من فوق.' }) });
  const ordDist = DistCard({ title: 'توزيع حالات الأوردرات', id: 'ov-ord', sub: num(per.txt + ' · ' + pl(os.length, 'order')), rows: oRows, total: os.length,
    foot: 'حسب حالة الأوردر الرئيسية · الشريط نسبي لأكبر حالة · دوس على أي حالة للتفاصيل', empty: 'مفيش أوردرات في الفترة دي' });
  const accDist = DistCard({ title: 'توزيع حركة حسابك', id: 'ov-acc', sub: num(per.txt + ' · ' + money(aTot) + ' ج.م'), rows: aRows, total: aTot,
    foot: 'كل حركة على حسابك في الفترة · الشريط نسبي لأكبر بند · دوس على أي بند للتفاصيل', empty: 'مفيش حركة على حسابك في الفترة دي' });
  // P8 «نظرة عامة»: the designs' own numbers — what waits to be printed, what was, and the orders whose design lines are all printed
  // («جاهز للشحن» as a computed state; the office moves the order, nothing is written here)
  const dc = DATA.dsnCounts || { approved: 0, printed: 0 };
  const readyOrders = new Set(DATA.orders.filter((o) => o.ready).map((o) => String(o.no)));
  const dsnRows = [['جاهز للطباعة', dc.approved, 'd-approved', 'design'], ['اتطبع', dc.printed, 'd-printed', 'design'], ['أوردرات جاهزة للشحن', readyOrders.size, 'd-ready', 'order']]
    .map(([label, v, fk, w]) => ({ label, v, txt: String(v), fk, aria: label + ': ' + pl(v, w), onClick: v ? () => go('orders') : null }));
  const dsnDist = DistCard({ title: 'تصميماتك', id: 'ov-dsn', sub: num(pl(dc.approved + dc.printed, 'design')), rows: dsnRows, total: Math.max(1, dc.approved + dc.printed),
    foot: 'التصميمات اللي اتوافق عليها والعربون داخل بس · «جاهز للشحن» بتتحسب من سطور الأوردر', empty: 'مفيش تصميمات جاهزة عندك دلوقتي' });
  const urgent = DATA.orders.filter((o) => lateOf(o) || riskOf(o)).sort((a, b) => IB.delayOf(a).left - IB.delayOf(b).left);
  // sales chart: last 6 months, value of the orders (without the cancelled), in thousands
  const months = [-5, -4, -3, -2, -1, 0].map((n) => addMonths(TODAY, n).slice(0, 7)); // this month last (the prototype had July–December 2026 written in)
  const mv = months.map((m) => DATA.orders.filter((o) => o.date.slice(0, 7) === m && o.status !== 'ملغي').reduce((s, o) => s + o.total, 0)); const mx = Math.max(1, ...mv);
  const sales = AccSec({ key: 'sales', id: 'ch-sales', title: 'مبيعاتك آخر 6 شهور', sub: 'بالألف جنيه · من غير الملغي', cls: 'acc-chart', body: [
    h('div', { class: 'cols', role: 'list' }, months.map((m, i) => h('div', { class: 'col' + (i === 5 ? ' hi' : ''), role: 'listitem', 'aria-label': IB.monthName(m) + ': ' + money(mv[i]) + ' جنيه' },
      h('span', { class: 't-small cv', 'aria-hidden': 'true' }, String(mv[i] >= 1000 || !mv[i] ? Math.round(mv[i] / 1000) : Math.max(0.1, Math.round(mv[i] / 100) / 10))), h('i', { style: 'height:' + Math.max(4, Math.round(mv[i] / mx * 140)) + 'px', 'aria-hidden': 'true' }), h('span', { class: 't-small', 'aria-hidden': 'true' }, IB.monthName(m))))),
    h('p', { class: 'chart-foot t-small' }, IB.monthName(months[5]) + ' لحد ', ltr(dShort(TODAY)), ' — الأعمدة الفاتحة الشهور اللي فاتت.')] });
  const top = DATA.products.slice().sort((a, b) => b.buys - a.buys || b.sold - a.sold).slice(0, 5); const tmx = Math.max(1, top[0].buys);
  const best = AccSec({ key: 'top', id: 'ch-top', title: 'الأكثر شراءً', sub: 'أكتر 5 منتجات اتطلبت', cls: 'acc-chart', body: [
    h('div', { class: 'chart-body' }, top.map((p) => h('div', { class: 'bar-row tone-brand' },
      h('span', { class: 'bar-row-label tp' }, h('span', { class: 'thumb' }, h('img', { src: p.img, alt: '', width: '32', height: '32' })), h('span', { class: 'tp-t' }, h('span', { class: 'tp-n' }, p.name), h('small', null, ltr('#' + p.id)))),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.round(p.buys / tmx * 100) + '%' })), h('span', { class: 'bar-row-val' }, num(pl(p.buys, 'time')))))),
    h('div', { class: 'acc-more-row' }, Button({ type: 'text', size: 'sm', label: 'كل المنتجات', iconEnd: 'chevL', onClick: () => go('products', () => { S.prd.sort = 'buys'; S.prd.page = 1; }) }))] });
  const upd = IB.stamp(DATA.at); // when the server answered (the prototype had 9:00 written in)
  return h('div', { class: 'panel' },
    PageHead('أهلاً، ' + M.name, h('span', null, 'ملخص أوردراتك وحسابك مع إبتكر · آخر تحديث ', ltr(dShort(upd.day)), ' الساعة ', ltr(upd.time), upd.am ? ' ص' : ' م'),
      PeriodPicker()),
    // owner, 22 Dec: «محتاجة تتسلم الأول» first; every section is an accordion, closed by default
    h('div', { class: 'acc-list' },
      AccSec({ key: 'urgent', id: 'ov-urgent', title: 'محتاجة تتسلم الأول', sub: num(urgent.length ? pl(urgent.length, 'order') + ' متأخرة أو قابلة للتأخير دلوقتي' : 'مفيش قطع متأخرة دلوقتي'), cls: 'table-card tbl-v2 acc-urgent' + (urgent.length ? ' has-urgent' : ''),
        body: [urgent.length ? OrdersTable(urgent, { compact: true }) : InlineNote({ kind: 'success', icon: 'checkCircle', children: 'مفيش قطع متأخرة أو قابلة للتأخير — شغل ممتاز.' }),
          h('div', { class: 'acc-more-row' }, Button({ type: 'text', size: 'sm', label: 'كل الأوردرات المفتوحة', iconEnd: 'chevL', onClick: toOrders('open') }))] }),
      ordDist, dsnDist, accDist, sales, best));
}

// ---------- overview drill-downs: every summary tile opens a popup with the orders behind its number ----------
// one row per order (tap → the order's details on top); the footer opens the full tab with the same filter
function DrillRow(o, { amount, amountCls, notes }) {
  const p = P.get(o.pid); const d = IB.delayOf(o);
  return h('button', { type: 'button', class: 'dr-row', 'data-dr': o.id, 'aria-label': 'أوردر ' + o.id + ' — ' + p.name, onClick: () => openOrder(o) },
    ProdCell(p),
    h('span', { class: 'dr-amt ' + (amountCls || '') }, amount),
    h('span', { class: 'dr-meta t-small' }, h('span', { class: 'dr-id' }, ltr('#' + o.id), ' · ', ltr(dShort(o.date))), StatusTag(o.status), d && d.state !== 'ok' ? DelayBadge(d.state) : null,
      d && d.state === 'late' ? h('span', { class: 'neg' }, num(d.over === 1 ? 'فات المعاد بيوم' : d.over === 2 ? 'فات المعاد بيومين' : 'فات المعاد بـ ' + pl(d.over, 'day'))) : null, notes || null),
    h('span', { class: 'dr-go', 'aria-hidden': 'true' }, Icon('chevL', 'sm')));
}
const DrillSum = (items) => h('dl', { class: 'dr-sum' }, items.filter(Boolean).map(([k, v, cls]) => h('div', { class: 'dr-s' + (cls ? ' ' + cls : '') }, h('dt', { class: 't-small' }, k), h('dd', null, v))));
const DrillList = (title, rows) => h('section', { class: 'dr-sec', 'aria-label': title }, h('h3', { class: 't-label dr-h' }, title), rows.length ? h('div', { class: 'dr-list' }, rows) : h('p', { class: 'help t-small' }, 'مفيش أوردرات هنا في الفترة دي.'));
function openOrdersDrill({ title, arr, sumArr, f, per, riskN }) {
  const keep = (o) => o.status !== 'ملغي' && o.status !== 'مرتجع';
  const tv = sumArr.reduce((s, o) => s + o.total, 0), sv = sumArr.filter(keep).reduce((s, o) => s + o.share, 0); // the totals match the tile; the late list also shows the at-risk pieces under them
  const sorted = arr.slice().sort((a, b) => (f === 'late' || f === 'open' ? (IB.delayOf(a) ? IB.delayOf(a).left : 99) - (IB.delayOf(b) ? IB.delayOf(b).left : 99) : a.date < b.date ? 1 : -1));
  const rows = sorted.map((o) => DrillRow(o, { amount: egp(o.total), notes: [o.deposit ? Tag('gold', h('span', null, 'عربون ', egp(o.deposit))) : null, o.external ? Tag('brand', 'تحصيل خارجي') : null, o.reason ? h('span', { class: 'help' }, o.reason) : null] }));
  Modal({ title, cls: 'drill',
    body: [h('p', { class: 't-small help dr-per' }, f === 'open' || f === 'late' ? 'الموقف دلوقتي — كل القطع المفتوحة' : per.txt + ' · حسب تاريخ الأوردر'),
      DrillSum([['عدد الأوردرات', num(pl(sumArr.length, 'order'))], f === 'late' ? ['قابلة للتأخير', num(pl(riskN, 'order')), 'warn'] : null, ['قيمتها', egp(tv)],
        f === 'cancel' || f === 'ret' ? null : ['رصيدك منها', egp(sv), 'pos']]),
      f === 'late' && riskN ? InlineNote({ kind: 'warning', icon: 'clock', children: 'تحت المتأخرة القطع القابلة للتأخير — سلّمها قبل ما يفوت معادها.' }) : null,
      DrillList(f === 'late' ? 'المتأخرة والقابلة للتأخير' : 'الأوردرات', rows)],
    footer: (close) => [ShareBtn(() => ({ title, sub: f === 'open' || f === 'late' ? 'الموقف يوم ' + dShort(TODAY) : per.txt + ' · حسب تاريخ الأوردر', sum: [['عدد الأوردرات', pl(sumArr.length, 'order')], ['قيمتها', money(tv) + ' ج.م'], f === 'cancel' || f === 'ret' ? null : ['رصيدك منها', money(sv) + ' ج.م']],
      cols: ['الأوردر', 'التاريخ', 'المنتج', 'الحالة', 'الكمية', 'القيمة (ج.م)', 'رصيدك (ج.م)'], rows: sorted.map((o) => ['#' + o.id, dShort(o.date), P.get(o.pid).name, o.status, o.qty, money(o.total), money(o.share)]) })), Button({ label: 'إغلاق', onClick: close })] });
}
const LK = { transport: ['المواصلات', 'مواصلات الاستلام والاستبدال اللي اتخصمت من حسابك', 'trip'], deposit: ['العربون', 'العربون اللي استلمته مقدّم من العميل — بيتخصم من حسابك', 'order'], external: ['التحصيل الخارجي', 'قيمة الأوردرات اللي حصّلتها بنفسك من العميل — بتتخصم من حسابك', 'order'] };
// kind: one ledger kind, or (accounts page) 'share' = المستحق (+ نصيب, − نصيب المرتجع) / 'debts' = عربون + مواصلات + تحصيل خارجي
LK.share = ['المستحق ليك', 'رصيدك من الأوردرات اللي اكتملت، ناقص نصيب المرتجع', 'move'];
LK.debts = ['الديون', 'العربون والمواصلات والتحصيل الخارجي — بتتخصم من المستحق', 'move'];
function openLedgerDrill(kind, L, per) {
  const kinds = kind === 'debts' ? ['deposit', 'transport', 'external'] : [kind]; const plus = kind === 'share';
  const es = L.filter((e) => kinds.includes(e.kind) && e.ref).slice().sort((a, b) => (a.date < b.date ? 1 : -1)); const raw = es.reduce((s, e) => s + e.amount, 0); const tot = plus ? raw : -raw;
  const byId = new Map(DATA.orders.map((o) => [o.id, o]));
  const rows = es.map((e) => { const o = byId.get(e.ref); return o ? DrillRow(o, { amount: h('span', null, e.amount > 0 ? '+' : '', egp(e.amount)), amountCls: e.amount >= 0 ? 'pos' : 'neg', notes: h('span', { class: 'help' }, e.label + ' · ', ltr(dShort(e.date))) }) : null; }).filter(Boolean);
  const cntLab = kind === 'transport' ? 'عدد المشاوير' : kinds.length > 1 || plus ? 'عدد الحركات' : 'عدد الأوردرات';
  Modal({ title: LK[kind][0], cls: 'drill',
    body: [h('p', { class: 't-small help dr-per' }, LK[kind][1] + ' · ' + per.txt),
      DrillSum([[cntLab, num(pl(es.length, LK[kind][2]))], ['الإجمالي', egp(tot), plus && tot >= 0 ? 'pos' : 'neg']]),
      DrillList('الأوردرات', rows)],
    footer: (close) => [ShareBtn(() => ({ title: LK[kind][0], sub: LK[kind][1] + ' · ' + per.txt, sum: [[cntLab, pl(es.length, LK[kind][2])], ['الإجمالي', money(tot) + ' ج.م']],
      cols: ['الأوردر', 'التاريخ', 'المنتج', 'البيان', 'المبلغ (ج.م)'], rows: es.filter((e) => byId.get(e.ref)).map((e) => ['#' + e.ref, dShort(e.date), P.get(byId.get(e.ref).pid).name, e.label, money(e.amount)]) })), Button({ label: 'إغلاق', onClick: close })] });
}
// ---------- مشاركة (like the system's share dialog): Excel or PDF, sent on WhatsApp or by email, or saved on the device.
// The maker types the number or the email (required); WhatsApp / the mail app open with the message ready.
const ShareBtn = (rep) => Button({ type: 'primary', icon: 'share', label: 'مشاركة', attrs: { 'data-fk': 'dr-share' }, onClick: () => openShare(rep()) });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
IB.openExternal = (url) => { try { window.open(url, '_blank', 'noopener'); } catch (e) { /* blocked */ } };
function shareFile(rep, type) {
  const name = 'إبتكر - ' + rep.title + ' - ' + dShort(TODAY).split('/').join('-');
  IB.lastShareFile = name + (type === 'excel' ? '.csv' : '.pdf');
  const sum = rep.sum.filter(Boolean);
  if (type === 'excel') {
    // a cell that opens like a formula (a product name from the site) stays text in Excel; numbers like -230 stay numbers
    const q = (v) => { let t = String(v == null ? '' : v).replace(/−/g, '-'); if (/^[=+@\t\r]/.test(t) || (/^-/.test(t) && !/^-[\d.,]+$/.test(t))) t = "'" + t; return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const lines = [[rep.title], [rep.sub], []].concat(sum.map((x) => [x[0], x[1]]), [[]], [rep.cols], rep.rows);
    const blob = new Blob(['\ufeff' + lines.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: name + '.csv' }); document.body.append(a); a.click(); a.remove();
    return name + '.csv';
  }
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const doc = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(name) + '</title><style>body{font-family:Cairo,Tahoma,sans-serif;color:#2e2a1b;margin:32px}h1{color:#005642;font-size:20px;margin:0}p{color:#6b6558;margin:4px 0 16px}' +
    '.s{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}.s div{border:1px solid #e3d8c6;background:#fbf5ea;border-radius:8px;padding:6px 10px}.s b{display:block}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#005642;color:#fff7ef}th,td{padding:6px 8px;border-bottom:1px solid #e3d8c6;text-align:start}</style></head><body>' +
    '<h1>إبتكر كلوب — ' + esc(rep.title) + '</h1><p>' + esc(rep.sub) + '</p><div class="s">' + sum.map((x) => '<div>' + esc(x[0]) + '<b>' + esc(x[1]) + '</b></div>').join('') + '</div>' +
    '<table><thead><tr>' + rep.cols.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' + rep.rows.map((r) => '<tr>' + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></body></html>';
  const fr = h('iframe', { class: 'sh-host', title: 'PDF', 'aria-hidden': 'true' }); fr.srcdoc = doc;
  fr.onload = () => { try { fr.contentWindow.print(); } catch (e) { /* print blocked */ } setTimeout(() => fr.remove(), 60000); };
  document.body.append(fr);
  return name + '.pdf';
}
function openShare(rep) {
  const st = { type: 'excel', via: 'whatsapp', to: '', err: '' };
  const box = h('div', { class: 'sh-body-wrap' }); let footBox;
  const opt = (grp, id, icon, title, sub) => h('button', { type: 'button', role: 'radio', class: 'sh-opt' + (st[grp] === id ? ' on' : ''), 'aria-checked': String(st[grp] === id), 'data-fk': 'sh-' + id,
    onClick: () => { if (st[grp] === id) return; st[grp] = id; if (grp === 'via') { st.to = ''; st.err = ''; } keepFocus(draw); } },
    Icon(icon), h('span', { class: 'sh-opt-t' }, h('b', null, title), sub ? h('small', null, sub) : null));
  const draw = () => {
    const wa = st.via === 'whatsapp', em = st.via === 'email';
    const inp = wa || em ? h('input', { type: wa ? 'tel' : 'email', inputmode: wa ? 'tel' : 'email', dir: 'ltr', autocomplete: wa ? 'tel' : 'email', value: st.to, 'data-fk': 'sh-to', placeholder: wa ? '01xxxxxxxxx' : 'name@example.com',
      onInput: (e) => { st.to = e.target.value; if (st.err) { st.err = ''; keepFocus(draw); } }, onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } } }) : null;
    fill(box,
      h('div', { class: 'sh-sec' }, h('span', { class: 'sh-h', id: 'sh-l1' }, 'نوع الملف'), h('div', { class: 'sh-opts', role: 'radiogroup', 'aria-labelledby': 'sh-l1' },
        opt('type', 'excel', 'sheet', 'Excel', 'جدول يتفتح ويتعدّل'), opt('type', 'pdf', 'file', 'PDF', 'نفس شكل التقرير — للقراءة والطباعة'))),
      h('div', { class: 'sh-sec' }, h('span', { class: 'sh-h', id: 'sh-l2' }, 'طريقة الإرسال'), h('div', { class: 'sh-opts sh-3', role: 'radiogroup', 'aria-labelledby': 'sh-l2' },
        opt('via', 'whatsapp', 'whatsapp', 'واتساب'), opt('via', 'email', 'mail', 'إيميل'), opt('via', 'download', 'download', 'تحميل على الجهاز'))),
      inp ? h('div', { class: 'sh-to' }, Field({ id: 'sh-to', label: wa ? 'رقم الموبايل' : 'الإيميل', req: true, input: inp, err: st.err || null })) : null,
      h('p', { class: 'sh-hint t-small' }, wa ? 'الملف هيتحمّل على جهازك وهيتفتح واتساب على الرقم ده والرسالة جاهزة — ارفق الملف وابعت.'
        : em ? 'الملف هيتحمّل على جهازك وهيتفتح برنامج الإيميل والرسالة جاهزة — ارفق الملف وابعت.' : 'الملف هيتحمّل على جهازك على طول.'));
    if (footBox) fill(footBox, Button({ type: 'primary', icon: wa ? 'whatsapp' : em ? 'mail' : 'download', label: wa ? 'افتح واتساب' : em ? 'افتح الإيميل' : 'تحميل', attrs: { 'data-fk': 'sh-send' }, onClick: send }));
  };
  let m;
  const send = () => {
    let to = null;
    if (st.via === 'whatsapp') { to = normPhone(st.to); if (!to) { st.err = st.to.trim() ? 'الرقم مش صحيح — اكتب رقم موبايل مصري من 11 رقم يبدأ بـ 01.' : 'اكتب رقم الموبايل اللي هتبعتله.'; keepFocus(draw); focusErr(); return; } }
    if (st.via === 'email') { to = st.to.trim(); if (!EMAIL_RE.test(to)) { st.err = to ? 'الإيميل مش صحيح — اكتبه كده: name@example.com' : 'اكتب الإيميل اللي هتبعتله.'; keepFocus(draw); focusErr(); return; } }
    const file = shareFile(rep, st.type);
    const msg = 'إبتكر كلوب — ' + rep.title + '\n' + rep.sub + '\n' + rep.sum.filter(Boolean).map((x) => '• ' + x[0] + ': ' + x[1]).join('\n') + '\n\nالملف: ' + file;
    if (st.via === 'whatsapp') IB.openExternal('https://wa.me/20' + to.slice(1) + '?text=' + encodeURIComponent(msg));
    if (st.via === 'email') IB.openExternal('mailto:' + to + '?subject=' + encodeURIComponent('إبتكر كلوب — ' + rep.title) + '&body=' + encodeURIComponent(msg));
    m.close(); toast(st.via === 'whatsapp' ? 'اتحمّل الملف واتفتح واتساب — ارفق الملف وابعت.' : st.via === 'email' ? 'اتحمّل الملف واتفتح الإيميل — ارفق الملف وابعت.' : 'اتحمّل الملف على جهازك.', 'success');
  };
  const focusErr = () => setTimeout(() => { const n = document.querySelector('[data-fk="sh-to"]'); if (n) n.focus(); });
  draw();
  m = Modal({ title: 'مشاركة — ' + rep.title, cls: 'sh-modal', body: box, footer: (close) => [footBox = h('span', { class: 'sh-f' }), Button({ type: 'text', label: 'إلغاء', onClick: close })] });
  draw();
}

// the balance = every movement since the last transfer; grouped per order so the maker sees which orders it is built on
function openBalanceDrill() {
  const A = IB.accountSummary(DATA); const Lg = DATA.ledger; let k = -1; for (let i = Lg.length - 1; i >= 0; i--) if (Lg[i].kind === 'payout') { k = i; break; }
  const cur = Lg.slice(k + 1); const byId = new Map(DATA.orders.map((o) => [o.id, o])); const groups = new Map();
  for (const e of cur) { if (!e.ref) continue; if (!groups.has(e.ref)) groups.set(e.ref, []); groups.get(e.ref).push(e); }
  const NM = { share: 'رصيدك', deposit: 'عربون', transport: 'مواصلات', external: 'تحصيل خارجي' };
  const list = [...groups.entries()].map(([id, es]) => ({ o: byId.get(id), es, net: IB.r2(es.reduce((s, e) => s + e.amount, 0)), last: es.reduce((m, e) => (e.date > m ? e.date : m), '') }))
    .filter((g) => g.o).sort((a, b) => (a.last < b.last ? 1 : -1));
  const rows = list.map((g) => DrillRow(g.o, { amount: h('span', null, g.net > 0 ? '+' : '', egp(g.net)), amountCls: g.net >= 0 ? 'pos' : 'neg',
    notes: h('span', { class: 'dr-parts' }, g.es.map((e) => h('span', { class: e.amount >= 0 ? 'pos' : 'neg' }, (e.kind === 'share' && e.amount < 0 ? 'استرجاع رصيدك' : NM[e.kind] || e.label) + ' ', egp(e.amount)))) }));
  const bal = A.balance;
  Modal({ title: 'تفاصيل إجمالي الحساب', cls: 'drill',
    body: [h('p', { class: 't-small help dr-per' }, A.since !== '0000' ? h('span', null, 'كل الحركات من آخر تحويل يوم ', ltr(dShort(A.since)), ' لحد النهارده') : 'كل الحركات من أول أوردر'),
      h('div', { class: 'dr-calc' },
        InfoRow(num('رصيدك من ' + pl(A.sharesN, 'order') + ' مكتملة'), h('span', { class: 'pos' }, '+', egp(A.shareIn))),
        A.backN ? InfoRow(num('استرجاع نصيب ' + pl(A.backN, 'order') + ' مرتجعة'), h('span', { class: 'neg' }, egp(A.shareBack))) : null,
        InfoRow(num('العربون (' + pl(A.depositN, 'order') + ')'), h('span', { class: 'neg' }, egp(-A.deposit))),
        InfoRow(num('المواصلات (' + pl(A.transportN, 'trip') + ')'), h('span', { class: 'neg' }, egp(-A.transport))),
        A.externalN ? InfoRow(num('التحصيل الخارجي (' + pl(A.externalN, 'order') + ')'), h('span', { class: 'neg' }, egp(-A.external))) : null,
        h('div', { class: 'info-row dr-total' }, h('span', { class: 'lab' }, 'رصيدك دلوقتي'), h('span', { class: 'val' }, Tag(bal > 0 ? 'success' : bal < 0 ? 'error' : 'neutral', bal > 0 ? 'ليك' : bal < 0 ? 'عليك' : 'متصفّي'), h('b', null, egp(Math.abs(bal)))))),
      DrillList(num('الأوردرات اللي الحساب مبني عليها (' + list.length + ')'), rows)],
    footer: (close) => [ShareBtn(() => ({ title: 'تفاصيل إجمالي الحساب', sub: A.since !== '0000' ? 'من آخر تحويل يوم ' + dShort(A.since) + ' لحد ' + dShort(TODAY) : 'من أول أوردر',
      sum: [['رصيدك من الأوردرات المكتملة', money(A.shareIn) + ' ج.م'], A.backN ? ['استرجاع نصيب المرتجع', money(A.shareBack) + ' ج.م'] : null, ['العربون', money(-A.deposit) + ' ج.م'], ['المواصلات', money(-A.transport) + ' ج.م'],
        A.externalN ? ['التحصيل الخارجي', money(-A.external) + ' ج.م'] : null, ['رصيدك دلوقتي', money(Math.abs(bal)) + ' ج.م ' + (bal > 0 ? 'ليك' : bal < 0 ? 'عليك' : '')]],
      cols: ['الأوردر', 'المنتج', 'الحركات', 'الصافي (ج.م)'], rows: list.map((g) => ['#' + g.o.id, P.get(g.o.pid).name, g.es.map((e) => (e.kind === 'share' && e.amount < 0 ? 'استرجاع رصيدك' : NM[e.kind] || e.label) + ' ' + money(e.amount)).join(' · '), money(g.net)]) })), Button({ label: 'إغلاق', onClick: close })] });
}

// ---------- الأوردرات ----------
function dlvCell(o) {
  const d = IB.delayOf(o);
  if (d) return DeliveryCounter(d);
  if (o.status === 'جاهز للشحن') return h('span', { class: 't-small' }, 'جاهزة — مستنية مندوب الاستلام');
  if (o.status === 'في الشحن') return h('span', { class: 't-small' }, 'مع الشحن من ', ltr(dShort(o.handover)));
  if (o.status === 'ملغي' || !o.handover) return td(h('span', { class: 'help' }, '—'), 'is-empty');
  const md = IB.diffDays(o.handover, o.confirm); const over = md - o.lead;
  return h('span', { class: 'dlv-done t-small' }, num('سلّمت بعد ' + pl(md, 'day')), h('span', { class: over > 0 ? 'neg' : 'pos' }, over > 0 ? num('متأخر ' + pl(over, 'day')) : 'في المعاد'));
}
function notesCell(o) {
  const t = [];
  if (o.deposit) t.push(Tag('gold', h('span', null, 'عربون ', egp(o.deposit))));
  if (o.external) t.push(Tag('brand', 'تحصيل خارجي'));
  if (o.special || o.specialPics.length) t.push(Tag('info', 'طلب خاص'));
  if (o.note || o.notePics.length) t.push(Tag('neutral', 'ملاحظة'));
  if (o.design) t.push(Tag('brand', 'تصميم'));
  if (o.ready) t.push(Tag('gold', 'جاهز للشحن'));
  return t.length ? h('div', { class: 'tags' }, t) : td(h('span', { class: 'help' }, '—'), 'is-empty');
}
// حالة الشحن (owner, 22 Dec): on every open order the maker picks one of three «جاهز للشحن» routes — or keeps it «قيد التصنيع»
const ROUTES = [['mc', 'جاهز للشحن من المبتكر للعميل', 'للعميل'], ['mw', 'جاهز للشحن من المبتكر للمخزن', 'للمخزن']];
// the maker moves his open line between «قيد التصنيع» and «جاهز للشحن» (portal line_status); once the team picked the way, it is theirs
const canRoute = (o) => o.open && (o.status === 'مؤكد جديد' || o.status === 'قيد التصنيع' || (o.status === 'جاهز للشحن' && !o.routeTeam));
// the line's place in the dropdown: «مؤكد جديد» (confirmed, not started — shown, never picked again) → «قيد التصنيع» → «جاهز للشحن»
const ST_DD = { new: ['مؤكد جديد', 'success', 'bell'], making: ['قيد التصنيع', 'info', 'gear'], ready: ['جاهز للشحن', 'gold', 'truck'] };
const curOf = (o) => (o.status === 'جاهز للشحن' ? 'ready' : o.status === 'مؤكد جديد' ? 'new' : 'making');
const routeOf = (o) => ROUTES.find((r) => r[0] === o.route);
// the status of an open order is a dropdown (owner, 22 Dec): قيد التصنيع or one of the three «جاهز للشحن» routes, applied on pick.
// The menu is appended to <body> with fixed position, so a card or a scrolling table never clips it.
let routing = false;
async function setRoute(o, id) {
  const was = curOf(o); if (id === was || id === 'new' || routing) return;
  routing = true; const r = await API.lineStatus(o.key, id === 'making' ? 'قيد التنفيذ' : 'جاهز للشحن'); routing = false;
  if (!r.ok) { toast(r.error === 'not_allowed' ? 'الحالة اتغيّرت من عند فريق إبتكر — اعمل تحديث للصفحة.' : r.error === 'closed' ? 'الأوردر ده اتقفل — مفيش تغيير عليه.' : r.status === 401 ? 'الجلسة خلصت — ادخل تاني.' : 'ماقدرناش نغيّر الحالة دلوقتي — جرّب تاني.', 'error'); if (r.status === 401) logout(); return; }
  if (id === 'making') Object.assign(o, { status: 'قيد التصنيع', route: null, ss: 'قيد التنفيذ', dl: o.dl || { state: 'ok', days: 0, lead: o.lead || 0 } });
  else Object.assign(o, { status: 'جاهز للشحن', route: null, ss: 'جاهز للشحن', dl: null });
  document.querySelectorAll('.scrim').forEach((x) => x.remove()); document.documentElement.classList.remove('modal-open');
  keepFocus(renderApp); setTimeout(() => { const b = document.querySelector('[data-fk="rt-' + o.key + '"]'); if (b) b.focus({ preventScroll: true }); });
  toast(id === 'making' ? (was === 'new' ? 'الأوردر ' + o.id + ' بقى «قيد التصنيع» — فريق إبتكر عرف إنك بدأت.' : 'الأوردر ' + o.id + ' رجع «قيد التصنيع».') : 'الأوردر ' + o.id + ': جاهز للشحن — فريق إبتكر هيرتّب الاستلام.', 'success');
}
// owner, 22 Dec: «ضيف تأكيد» — a pick asks before it changes anything
function confirmRoute(o, from, to) {
  const lab = (id) => ST_DD[id][0];
  Modal({ title: h('span', null, 'تغيّر حالة الأوردر ', ltr('#' + o.id), '؟'), cls: 'rt-confirm',
    body: [h('div', { class: 'od-top' }, ProdCell(P.get(o.pid))),
      h('div', { class: 'rt-ft' }, InfoRow('من', h('span', { class: 'help' }, lab(from))), InfoRow('إلى', h('b', null, lab(to)))),
      InlineNote({ icon: to === 'making' ? 'gear' : 'truck', children: to === 'making' ? (from === 'new' ? 'كده فريق إبتكر هيعرف إنك بدأت تشتغل في الأوردر — ومدة التصنيع شغّالة من تأكيده.' : 'الأوردر هيرجع «قيد التصنيع» وعدّاد التأخير هيرجع يشتغل.') : 'فريق إبتكر هيحدد الاستلام — للعميل على طول أو للمخزن — ويرتّبه معاك.' })],
    footer: (close) => [Button({ type: 'primary', icon: 'check', label: 'تأكيد', attrs: { 'data-fk': 'rt-ok' }, onClick: () => { close(); setRoute(o, to); } }), Button({ type: 'text', label: 'رجوع', attrs: { 'data-fk': 'rt-no' }, onClick: close })] });
}
function StatusMenu(o) {
  const cur = curOf(o);
  const opts = (cur === 'new' ? ['new', 'making', 'ready'] : ['making', 'ready']).map((id) => [id, ST_DD[id][0], ST_DD[id][2]]);
  const tone = ST_DD[cur][1];
  const btn = h('button', { type: 'button', class: 'st-dd tg-' + tone, 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'data-fk': 'rt-' + o.key, 'aria-label': 'حالة الأوردر ' + o.id + ': ' + ST_DD[cur][0] + ' — غيّرها' },
    Icon(ST_DD[cur][2], 'sm'), h('span', { class: 'st-dd-t' }, h('b', null, ST_DD[cur][0])), Icon('chevD', 'sm'));
  let menu = null, act = 0;
  const close = (focus) => { if (!menu) return; menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', outside, true); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll); if (focus) btn.focus(); };
  const outside = (e) => { if (menu && !menu.contains(e.target) && !btn.contains(e.target)) close(false); };
  const onScroll = (e) => { if (menu && !menu.contains(e.target)) close(false); };
  const mark = () => { [...menu.children].forEach((x, i) => x.classList.toggle('act', i === act)); btn.setAttribute('aria-activedescendant', menu.children[act].id); };
  const pick = (i) => { const id = opts[i][0]; close(true); if (id !== cur && id !== 'new') confirmRoute(o, cur, id); };
  const open = () => {
    act = opts.findIndex((x) => x[0] === cur);
    menu = h('div', { class: 'menu st-menu', role: 'listbox', id: 'stm-' + o.key, 'aria-label': 'حالة الأوردر ' + o.id },
      opts.map(([id, l, ic], i) => h('div', { class: 'opt', role: 'option', id: 'stm-' + o.key + '-' + i, 'data-fk': 'rto-' + id, 'aria-selected': String(id === cur), onMousedown: (e) => e.preventDefault(), onClick: (e) => { e.stopPropagation(); pick(i); } }, Icon(ic, 'sm'), h('span', null, l), id === cur ? Icon('check', 'sm') : null)));
    document.body.append(menu); const r = btn.getBoundingClientRect(); const mh = menu.offsetHeight, mw = Math.max(menu.offsetWidth, r.width);
    const below = window.innerHeight - r.bottom > mh + 8; menu.style.top = (below ? r.bottom + 4 : Math.max(8, r.top - mh - 4)) + 'px';
    menu.style.left = Math.min(Math.max(8, r.right - mw), window.innerWidth - mw - 8) + 'px'; menu.style.minWidth = r.width + 'px';
    btn.setAttribute('aria-expanded', 'true'); mark(); document.addEventListener('mousedown', outside, true); window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', onScroll);
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (menu) close(true); else open(); });
  btn.addEventListener('keydown', (e) => {
    const k = e.key;
    if (!menu) { if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); open(); } return; }
    if (k === 'ArrowDown') { e.preventDefault(); act = Math.min(opts.length - 1, act + 1); mark(); } else if (k === 'ArrowUp') { e.preventDefault(); act = Math.max(0, act - 1); mark(); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); pick(act); } else if (k === 'Escape' || k === 'Tab') { if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); } close(k === 'Escape'); }
  });
  btn.addEventListener('blur', () => setTimeout(() => { if (menu && document.activeElement !== btn) close(false); }, 150));
  return btn;
}
const stCell = (o) => h('span', { class: 'st-cell' }, canRoute(o) ? StatusMenu(o) : StatusTag(o.status), o.routeTeam && routeOf(o) ? h('small', { class: 'help' }, routeOf(o)[2]) : null, o.reason ? h('small', { class: 'help' }, o.reason) : null);
function OrdersTable(rows, opts) {
  opts = opts || {};
  const H = [{ l: 'الأوردر', cls: 'c-id' }, { l: 'المنتج', cls: 'c-prod' }, { l: 'الحالة', cls: 'c-st' }, { l: 'الكمية', cls: 'c-qty' }, { l: 'القيمة', cls: 'c-val' }, { l: 'رصيدك', cls: 'c-share' },
    { l: 'التسليم', cls: 'c-dlv' }].concat(opts.compact ? [] : [{ l: 'ملاحظات', cls: 'c-note' }]).concat([{ l: '', cls: 'c-go act-col', head: h('span', { class: 'sr-only' }, 'التفاصيل') }]);
  const body = rows.map((o) => {
    const p = P.get(o.pid);
    const cells = [h('div', { class: 'oid-cell' }, h('button', { type: 'button', class: 'oid', onClick: (e) => { e.stopPropagation(); openOrder(o); } }, ltr('#' + o.id)), h('span', { class: 't-small help' }, ltr(dShort(o.date)))),
      ProdCell(p), stCell(o), num(String(o.qty)), egp(o.total), egp(o.share), dlvCell(o)];
    if (!opts.compact) cells.push(notesCell(o));
    cells.push(h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'تفاصيل الأوردر ' + o.id, onClick: (e) => { e.stopPropagation(); openOrder(o); } }, Icon('chevL')));
    return cells;
  });
  return Table({ headers: H, rows: body, cls: 'ord-table', caption: 'الأوردرات', rowAttrs: (i) => ({ 'data-open': '', onClick: () => openOrder(rows[i]) }) });
}
// P8: the design the maker is given — his own line's, approved and the deposit in (the server decides; a line with none has nothing here).
// «ملف الطباعة» opens the signed link for the file drawn from the reviewed version, and «اتطبع» says he printed it.
async function printDesign(o, undo) {
  const d = o.design; if (!d) return;
  const r = await API.designPrinted(d.id, undo);
  if (!r.ok) {
    toast(r.error === 'not_ready' ? (r.reason === 'deposit' ? 'العربون لسه ماوصلش — التصميم مش جاهز للطباعة.' : r.reason === 'file' ? 'ملف الطباعة لسه مااتعملش — كلّم فريق إبتكر.' : 'التصميم لسه في المراجعة.') : r.status === 401 ? 'الجلسة خلصت — ادخل تاني.' : 'ماقدرناش نسجّل دلوقتي — جرّب تاني.', 'error');
    if (r.status === 401) logout(); return;
  }
  Object.assign(d, { status: undo ? 'approved' : 'printed', word: undo ? 'جاهز للطباعة' : 'اتطبع' });
  // the order's own computed state follows the design (readyToShip): every design line printed, and nothing written to the order
  const sibs = DATA.orders.filter((x) => String(x.no) === String(o.no));
  const dsn = sibs.filter((x) => x.design);
  sibs.forEach((x) => { x.ready = dsn.length > 0 && dsn.every((y) => String(y.design.status) === 'printed'); });
  document.querySelectorAll('.scrim').forEach((x) => x.remove()); document.documentElement.classList.remove('modal-open'); // the popup goes with the change, like the status menu
  keepFocus(renderApp);
  toast(undo ? 'رجّعنا التصميم ' + d.no + ' — لسه «جاهز للطباعة».' : 'سجّلنا إن التصميم ' + d.no + ' اتطبع — فريق إبتكر هيعرف.', 'success');
}
function designBlock(o) {
  const d = o.design; if (!d) return null;
  const done = String(d.status) === 'printed';
  return h('div', { class: 'od-extra dsn-blk', 'data-pt-design': '' },
    h('b', null, 'التصميم '), h('span', { class: 'dsn-no', dir: 'ltr' }, d.no), h('span', null, ' — ' + d.word),
    d.url ? (d.files && d.files.length ? d.files : [{ url: d.url }]).map((f, i, l) => h('a', { class: 'dsn-file', href: f.url, target: '_blank', rel: 'noopener', 'data-pt-print': '', title: f.name || null, onClick: () => { if (API.designGot) API.designGot(d.id); } }, 'ملف الطباعة' + (l.length > 1 ? ' ' + (i + 1) : ''))) : h('span', { class: 'help' }, 'ملف الطباعة لسه مااتعملش'),
    done
      ? Button({ label: 'رجّعه', icon: 'refresh', attrs: { class: 'btn dsn-done', 'data-pt-undo': d.no, title: 'رجّع التصميم لـ«جاهز للطباعة» — لو دُست «اتطبع» بالغلط' }, onClick: () => printDesign(o, true) })
      : Button({ label: 'اتطبع', icon: 'check', attrs: { class: 'btn dsn-done', 'data-pt-printed': d.no }, onClick: () => printDesign(o, false) }));
}
const Pics = (list, what) => (list && list.length ? h('div', { class: 'od-pics' }, list.map((u, i) => h('a', { href: u, target: '_blank', rel: 'noopener', class: 'od-pic', 'aria-label': what + ' ' + (i + 1) }, h('img', { src: u, alt: what + ' ' + (i + 1), loading: 'lazy' })))) : null);
function openOrder(o) {
  const p = P.get(o.pid); const d = IB.delayOf(o);
  const kv = (k, v) => [h('dt', null, k), h('dd', null, v)];
  const rows = [
    kv('تاريخ الأوردر', ltr(dShort(o.date))), o.confirm ? kv('تاريخ التأكيد', ltr(dShort(o.confirm))) : null, o.lead ? kv('مدة التصنيع', num(pl(o.lead, 'day') + ' من التأكيد')) : null, kv('المحافظة', o.city),
    kv('الكمية', num(pl(o.qty, 'piece'))), kv('سعر القطعة', egp(o.price)), kv('قيمة الأوردر', egp(o.total)), kv('رصيدك', h('b', { class: 'pos' }, egp(o.share))),
    o.deposit ? kv('عربون استلمته مقدّم', egp(o.deposit)) : null, o.external ? kv('تحصيل خارجي', h('span', null, egp(o.total), h('small', { class: 'help' }, ' — حصّلته من العميل'))) : null,
    o.trip ? kv('مواصلات الاستلام', egp(o.trip)) : null, o.handover ? kv('سلّمت للشحن', ltr(dShort(o.handover))) : null, o.delivered ? kv('وصل للعميل', ltr(dShort(o.delivered))) : null,
    o.status === 'ملغي' && o.reason ? kv('سبب الإلغاء', o.reason) : null, o.returnedAt ? kv('سبب المرتجع', o.reason) : null, o.exchangedAt ? kv('سبب الاستبدال', o.reason) : null,
  ].filter(Boolean);
  Modal({ title: h('span', null, 'أوردر ', ltr('#' + o.id), o.ready ? h('span', { class: 'dsn-state', 'data-pt-ready': '', title: 'كل سطور الأوردر اللي عليها تصميم اتطبعوا — فريق إبتكر بيحرّك الأوردر بنفسه' }, 'جاهز للشحن') : null), wide: true,
    body: [h('div', { class: 'od-top' }, ProdCell(p, { lg: true }), h('div', { class: 'od-st' }, canRoute(o) ? StatusMenu(o) : StatusTag(o.status), d ? DeliveryCounter(d) : null)),
      designBlock(o),
      o.special || o.specialPics.length ? h('div', { class: 'od-extra', 'data-pt-special': '' }, h('b', null, 'طلب خاص'), o.special ? h('span', null, ' — ', o.special) : null, Pics(o.specialPics, 'صورة الطلب الخاص')) : null,
      o.note || o.notePics.length ? h('div', { class: 'od-extra', 'data-pt-note': '' }, h('b', null, 'ملاحظة من الفريق'), o.note ? h('span', null, ': ', o.note) : null, Pics(o.notePics, 'صورة الملاحظة')) : null,
      o.status === 'مفقود' ? InlineNote({ kind: 'warning', icon: 'alert', children: 'القطعة اتفقدت في الشحن — فريق إبتكر بيتابع الموضوع وهيبلغك بالتسوية.' }) : null,
      h('dl', { class: 'kv' }, rows.flat()),
      InlineNote({ icon: 'headset', children: 'عندك سؤال على الأوردر؟ كلّم فريق متابعة المبتكرين على واتساب إبتكر.' })],
    footer: (close) => [Button({ label: 'إغلاق', onClick: close })] });
}
const OF = [
  ['all', 'الكل', () => true], ['new', 'مؤكد جديد', (o) => o.status === 'مؤكد جديد'], ['open', 'تحت التنفيذ', isOpen], ['risk', 'قابلة للتأخير', riskOf], ['late', 'متأخرة', lateOf],
  ['done', 'مكتملة', (o) => o.status === 'مكتمل'], ['cancel', 'ملغية', (o) => o.status === 'ملغي'], ['ret', 'مرتجعة', (o) => o.status === 'مرتجع'],
  ['lost', 'مفقودة', (o) => o.status === 'مفقود'], ['ex', 'استبدال', (o) => o.status === 'استبدال']];
function matchOrder(o, q) {
  q = toLatin(q).trim(); if (!q) return true; const p = P.get(o.pid); const s = q.replace(/^#/, '');
  return o.id.includes(s) || o.no.includes(s) || p.name.includes(q) || String(p.id).includes(s) || o.city.includes(q) || o.status.includes(q) || p.leaf.includes(q);
}
// ترتيب الأوردرات (owner, 22 Dec): newest / oldest by order date, value high → low / low → high
const ORD_SORTS = [{ id: 'new', label: 'الأحدث أولاً' }, { id: 'old', label: 'الأقدم أولاً' }, { id: 'vdesc', label: 'القيمة: الأعلى أولاً' }, { id: 'vasc', label: 'القيمة: الأقل أولاً' }];
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key - b.key);
const ORD_CMP = { new: (a, b) => byDate(b, a), old: byDate, vdesc: (a, b) => b.total - a.total || byDate(b, a), vasc: (a, b) => a.total - b.total || byDate(b, a) };
// sticky filters: a shadow under them only while they are stuck (owner, 22 Dec)
window.addEventListener('scroll', () => { document.querySelectorAll('.ord-tools, .sticky-tools').forEach((t) => { const top = parseFloat(getComputedStyle(t).top) || 0; t.classList.toggle('stuck', t.getBoundingClientRect().top <= top + 1 && (window.scrollY || document.body.scrollTop) > 0); }); }, { passive: true, capture: true }); // capture: on a computer the body scrolls, not the window
function OrdersPage() {
  const st = S.ord; const PER = 10;
  // filters: chips on tablet/desktop; on the phone the same statuses (with counts) sit in a dropdown next to the sort — 9 chips would take 4 rows
  const chipsBox = h('div', { class: 'f-row of-chips' }), selBox = h('div', { class: 'of-sels' }), resBox = h('div', { class: 'res' });
  const sortSel = (id) => h('div', { class: 'sort-f' }, h('span', { class: 't-small help', id: id + '-l' }, 'الترتيب'), Select({ id, labelId: id + '-l', value: st.sort, options: ORD_SORTS, label: 'ترتيب الأوردرات', fk: id, onChange: (v) => { st.sort = v; st.page = 1; draw(); } }));
  const draw = () => keepFocus(() => {
    const base = DATA.orders.filter((o) => matchOrder(o, st.q));
    const items = OF.map(([id, l, f]) => ({ id, label: l, count: base.filter(f).length }));
    fill(chipsBox, Chips({ items, value: st.f, label: 'فلتر حالة الأوردر', fk: 'of-', onChange: (id) => { st.f = id; st.page = 1; draw(); } }));
    fill(selBox, h('div', { class: 'sort-f of-st' }, h('span', { class: 't-small help', id: 'of-sel-l' }, 'الحالة'), Select({ id: 'of-sel', labelId: 'of-sel-l', value: st.f, label: 'فلتر حالة الأوردر', fk: 'of-sel', options: items.map((x) => ({ id: x.id, label: (x.id === 'all' ? 'كل الحالات' : x.label) + ' (' + x.count + ')' })), onChange: (v) => { st.f = v; st.page = 1; draw(); } })),
      sortSel('os-m'));
    const fdef = OF.find((x) => x[0] === st.f); const rows = base.filter(fdef[2]).sort(ORD_CMP[st.sort]);
    const pages = Math.max(1, Math.ceil(rows.length / PER)); if (st.page > pages) st.page = pages;
    const tv = rows.reduce((s, o) => s + o.total, 0), sv = rows.filter((o) => o.status !== 'ملغي' && o.status !== 'مرتجع').reduce((s, o) => s + o.share, 0);
    fill(resBox, 
      h('div', { class: 'table-title', id: 'ord-t' },
        h('div', { class: 'tt-main' }, h('h2', { class: 't-h5' }, st.f === 'all' ? 'كل الأوردرات' : 'الأوردرات: ' + fdef[1]),
          h('span', { class: 'count t-small' }, num(pl(rows.length, 'order')), ' · قيمتها ', egp(tv), ' · رصيدك ', egp(sv))),
        h('div', { class: 'tt-acts of-sort-d' }, sortSel('os-d'))),
      rows.length ? OrdersTable(rows.slice((st.page - 1) * PER, st.page * PER))
        : EmptyState('مفيش أوردرات هنا', st.q ? 'مفيش نتايج للبحث ده — جرّب رقم أوردر أو اسم منتج تاني.' : 'مفيش أوردرات بالحالة دي دلوقتي.', Button({ label: 'اعرض كل الأوردرات', onClick: () => { st.q = ''; st.f = 'all'; st.page = 1; renderApp(); } })),
      rows.length ? Pager({ page: st.page, total: rows.length, per: PER, fk: 'op-', onPage: (n) => { st.page = n; draw(); const t = document.getElementById('ord-t'); if (t) t.scrollIntoView({ block: 'start' }); } }) : null);
  });
  draw();
  return h('div', { class: 'panel' },
    PageHead('الأوردرات', 'كل أوردراتك على إبتكر — حالتها وقيمتها ورصيدك، وموقفها من مدة التصنيع.'),
    h('section', { class: 'card table-card tbl-v2 flat-m', 'aria-label': 'الأوردرات' },
      h('div', { class: 'tc-tools ord-tools' }, SearchField({ value: st.q, placeholder: 'دوّر برقم الأوردر أو المنتج أو المحافظة', fk: 'oq', label: 'دوّر في الأوردرات', onInput: (v) => { st.q = v; st.page = 1; draw(); } }), selBox, chipsBox),
      resBox));
}


// ---------- المنتجات ----------
const SORTS = [{ id: 'buys', label: 'الأكثر شراءً' }, { id: 'new', label: 'الأحدث أولاً' }, { id: 'old', label: 'الأقدم أولاً' }, { id: 'pdesc', label: 'السعر: من الأعلى' }, { id: 'pasc', label: 'السعر: من الأقل' }];
const PARENTS = [...new Set(DATA.products.map((p) => p.par))];
const PROD_NOTE = { 'قيد المراجعة': 'فريق إبتكر بيراجع المنتج قبل ما يظهر على الموقع.', 'نفد المخزون': 'المخزون خلص — المنتج ظاهر على الموقع بس مش متاح للشراء.', 'متوقف': 'المنتج مش ظاهر على الموقع دلوقتي.', 'مسودة': 'المنتج لسه ما اتبعتش للمراجعة.' };
const stockCell = (p) => (p.stock == null ? h('span', null, 'تحت الطلب') : p.stock === 0 ? h('span', { class: 'neg' }, 'خلص') : num(pl(p.stock, 'piece')));
const buysCell = (n) => h('span', { class: 'buys' }, h('b', null, String(n)), h('small', { class: 'help' }, n >= 3 && n <= 10 ? ' مرات' : ' مرة'));
const catPath = (p) => h('span', { class: 'cat-path' }, h('span', null, p.par), h('span', { class: 'sep', 'aria-hidden': 'true' }, ' › '), h('b', null, p.leaf));
function ProductsTable(rows, redraw) {
  const st = S.prd;
  const H = [{ l: '', cls: 'c-sel sel-col', head: h('span', { class: 'sr-only' }, 'تحديد') }, { l: 'المنتج', cls: 'c-prod' }, { l: 'القسم', cls: 'c-cat' }, { l: 'الحالة', cls: 'c-st' },
    { l: 'السعر', cls: 'c-price' }, { l: 'مرات الشراء', cls: 'c-buys' }, { l: 'المخزون', cls: 'c-stock' }];
  const body = rows.map((p) => [
    Checkbox({ checked: st.sel.has(p.id), label: 'اختار ' + p.name + ' ‎#' + p.id, fk: 'psel-' + p.id, onChange: (v) => { if (v) st.sel.add(p.id); else st.sel.delete(p.id); redraw(); } }),
    ProdCell(p), catPath(p), Tag(IB.PROD_TONE[p.status], p.status), egp(p.price), buysCell(p.buys),
    h('div', { class: 'stk-cell' }, stockCell(p), Button({ type: 'text', size: 'sm', icon: 'edit', label: 'تعديل', attrs: { class: 'btn btn-text sm stk-edit', 'data-fk': 'stk-' + p.id, 'aria-label': 'تعديل مخزون ' + p.name }, onClick: (e) => { e.stopPropagation(); openStock([p.id]); } }))]);
  return Table({ headers: H, rows: body, cls: 'prd-table', caption: 'المنتجات', rowAttrs: (i) => ({ 'data-open': '', class: st.sel.has(rows[i].id) ? 'is-sel' : null, onClick: () => openProduct(rows[i]) }) });
}
function toRequest(type, ids) { openRequest(type, ids); }
function openProduct(p) {
  const kv = (k, v) => [h('dt', null, k), h('dd', null, v)];
  let m = null;
  m = Modal({ title: p.name, wide: true,
    body: [h('div', { class: 'od-top' }, ProdCell(p, { lg: true }), h('div', { class: 'od-st' }, Tag(IB.PROD_TONE[p.status], p.status))),
      PROD_NOTE[p.status] ? InlineNote({ kind: p.status === 'نفد المخزون' ? 'warning' : '', children: PROD_NOTE[p.status] }) : null,
      h('dl', { class: 'kv' }, [kv('القسم', catPath(p)), kv('السعر', egp(p.price)), kv('مرات الشراء', num(pl(p.buys, 'time'))), 
        kv('المخزون', stockCell(p)), p.added ? kv('اتضاف', ltr(dShort(p.added))) : null].filter(Boolean).flat()),
      h('div', { class: 'q-acts' }, h('span', { class: 't-label' }, 'عايز تغيّر حاجة؟'), h('div', { class: 'q-btns' },
        p.price != null ? Button({ icon: 'tag', label: 'تغيير السعر', attrs: { 'data-q': 'price' }, onClick: () => openPrice([p.id]) }) : null,
        Button({ icon: 'stock', label: 'تعديل المخزون', attrs: { 'data-q': 'stock' }, onClick: () => openStock([p.id]) })),
        h('p', { class: 't-small help' }, 'مدة التصنيع والحد الأقصى على مستوى حسابك كله — بتتغيّر من «الطلبات».'))],
    footer: (close) => [p.url ? h('a', { class: 'btn btn-text', href: p.url, target: '_blank', rel: 'noopener noreferrer' }, 'صفحة المنتج على الموقع', Icon('external', 'sm')) : null, Button({ label: 'إغلاق', onClick: close })] });
}
// ---------- تغيير السعر (a request, approved by Ibtekr) and تعديل المخزون (saved right away) — popups with the picked products ----------
const afterBulk = () => { S.prd.sel.clear(); document.querySelectorAll('.scrim').forEach((x) => x.remove()); document.documentElement.classList.remove('modal-open'); renderApp(); };
// تغيير السعر (owner, 22 Dec — like the system's «تعديل سعر منتج», without نسبة إبتكر / الخصم الوهمي): the maker moves only
// سعر المبتكر (his part of a piece), زيادة/نقص by % or by ج.م; سعر البيع follows (سعر المبتكر ÷ (1 − العمولة), up to the nearest 10).
// «السعر» on the portal is سعر المبتكر — his part of a piece, computed on the server (decision 9: no rate on the page)
const makerPrice = (p) => p.price;
function openPrice(ids) {
  if (ids.some((id) => P.get(id).price == null)) { toast('سعر المبتكر لسه مش متسجّل على ' + (ids.length === 1 ? 'المنتج ده' : 'منتج من دول') + ' — كلّم فريق متابعة المبتكرين.', 'error'); return; }
  const F = { dir: 'up', mode: 'pct', amt: '', ov: {}, reason: '', reasonTxt: '', tried: false, step: 'form' }; // ov = a price typed by hand for one product
  const box = h('div', { class: 'bp-body' }); let foot, m;
  const newMp = (p) => { const n = toNum(F.amt); const mp = makerPrice(p); const d = F.mode === 'pct' ? mp * n / 100 : n; return Math.round(F.dir === 'up' ? mp + d : mp - d); };
  const hasOv = (id) => F.ov[id] != null && String(F.ov[id]).trim() !== '';
  const amtOk = () => { const n = toNum(F.amt); return String(F.amt).trim() !== '' && n > 0 && !(F.mode === 'pct' && n > (F.dir === 'up' ? 200 : 90)); };
  // the new سعر المبتكر of a product: typed by hand, else from the زيادة/نقص for all, else none yet
  const finalMp = (id) => (hasOv(id) ? toNum(F.ov[id]) : amtOk() ? newMp(P.get(id)) : null);
  const errsOf = () => { const e = {}; const n = toNum(F.amt); const allHand = ids.every(hasOv);
    if (!String(F.amt).trim()) { if (!allHand) e.amt = 'اكتب المقدار، أو اكتب سعر جديد قدام كل منتج.'; }
    else if (!(n > 0)) e.amt = 'المقدار لازم يكون رقم أكبر من صفر.';
    else if (F.mode === 'pct' && n > (F.dir === 'up' ? 200 : 90)) e.amt = F.dir === 'up' ? 'أقصى زيادة 200%.' : 'أقصى نقص 90%.';
    else if (ids.some((id) => !hasOv(id) && newMp(P.get(id)) <= 0)) e.amt = 'النقص أكبر من سعر منتج أو أكتر — قلّل المقدار.';
    for (const id of ids) { if (!hasOv(id)) continue; const v = toNum(F.ov[id]); if (!(v > 0)) e['ov' + id] = 'اكتب سعر أكبر من صفر.'; else if (Math.round(v) === Math.round(makerPrice(P.get(id)))) e['ov' + id] = 'ده نفس السعر الحالي.'; }
    if (!F.reason) e.reason = 'اختار سبب التغيير.'; else if (F.reason === 'other' && !F.reasonTxt.trim()) e.reasonTxt = 'اكتب السبب.'; return e; };

  const arrow = (a, b) => h('span', { class: 'ba' }, ltr(money(a)), h('span', { class: 'ba-ar', 'aria-hidden': 'true' }, ' ← '), b == null ? h('span', { class: 'help' }, '—') : h('b', null, ltr(money(b))));
  // edit = true on the form: the «بعد» of سعر المبتكر is a box the maker can type in for that product
  // the table (owner, 22 Dec: tidy, prices on the left): المنتج | سعر المبتكر الحالي | الجديد (a box on the form, bold on the review)
  const table = (edit, e) => h('div', { class: 'scroll-x bp-tbl' }, h('table', { class: 'ba-table' }, h('caption', { class: 'sr-only' }, 'سعر المبتكر قبل وبعد'),
    h('colgroup', null, h('col'), h('col', { class: 'ba-c-cur' }), h('col', { class: 'ba-c-new' })),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'المنتج'), h('th', { scope: 'col', class: 'num-c' }, 'السعر الحالي'), h('th', { scope: 'col', class: 'num-c' }, 'السعر الجديد'))),
    h('tbody', null, ids.map((id) => { const p = P.get(id); const v = finalMp(id); const good = v != null && v > 0; const er = e && e['ov' + id];
      const d = good ? Math.round((v - makerPrice(p)) / makerPrice(p) * 1000) / 10 : null;
      const newCell = edit ? h('div', { class: 'ba-edit' },
        h('div', { class: 'input' + (er ? ' err' : '') + (hasOv(id) ? ' hand' : '') }, h('input', { type: 'text', inputmode: 'decimal', dir: 'ltr', 'data-fk': 'bpn-' + id, 'aria-label': 'سعر المبتكر الجديد — ' + p.name, 'aria-invalid': er ? 'true' : null,
          value: hasOv(id) ? F.ov[id] : good ? String(v) : '', placeholder: '0', onInput: (ev) => { F.ov[id] = ev.target.value; drawTable(); } }), unitEl('ج.م')),
        h('div', { class: 'ba-meta' }, d != null && d !== 0 ? h('span', { class: 't-small ' + (d > 0 ? 'pos' : 'neg') }, ltr((d > 0 ? '+' : '') + d + '%')) : null,
          hasOv(id) ? h('button', { type: 'button', class: 'ba-undo', 'data-fk': 'bpu-' + id, onClick: () => { delete F.ov[id]; drawTable(); } }, 'رجّعه للحساب') : null),
        er ? h('div', { class: 'err-msg' }, er) : null)
        : h('span', { class: 'ba-new' }, good ? h('b', null, egp(v)) : h('span', { class: 'help' }, '—'), d != null && d !== 0 ? h('small', { class: d > 0 ? 'pos' : 'neg' }, ltr(' ' + (d > 0 ? '+' : '') + d + '%')) : null);
      return h('tr', null, h('td', { 'data-l': 'المنتج', class: 'c-prod' }, ProdCell(p)), h('td', { 'data-l': 'السعر الحالي', class: 'num-c' }, h('span', { class: 'ba-old' }, egp(makerPrice(p)))), h('td', { 'data-l': 'السعر الجديد', class: 'num-c' }, newCell)); }))));
  let drawTable = () => {};
  const desc = () => { const hand = ids.filter(hasOv).length; const bulk = amtOk() && hand < ids.length ? (F.dir === 'up' ? 'زيادة ' : 'نقص ') + (F.mode === 'pct' ? toNum(F.amt) + '%' : money(toNum(F.amt)) + ' ج.م') + ' على سعر المبتكر' : '';
    if (ids.length === 1 && hand) return 'سعر المبتكر من ' + money(makerPrice(P.get(ids[0]))) + ' لـ ' + money(finalMp(ids[0])) + ' ج.م';
    return [bulk, hand ? 'سعر بإيدك لـ ' + pl(hand, 'prod') : ''].filter(Boolean).join(' · '); };
  const draw = () => keepFocus(() => {
    const e = F.tried ? errsOf() : {};
    if (F.step === 'review') {
      const reason = F.reason === 'other' ? F.reasonTxt.trim() : REASONS.find((r) => r.id === F.reason).label;
      fill(box, h('div', { class: 'rq-sum' }, h('span', { class: 'rq-ic' }, Icon('tag')), h('div', null, h('b', null, 'طلب تغيير السعر'), h('p', { class: 't-body' }, num(desc() + ' — ' + pl(ids.length, 'prod') + '.')))),
        table(false), InfoRow('السبب', reason),
        InlineNote({ icon: 'clockc', children: 'فريق إبتكر بيراجع الطلب خلال يومين شغل، والسعر الجديد بيظهر على الموقع بعد الموافقة. الرد هيوصلك في «الطلبات».' }));
      fill(foot, Button({ type: 'primary', icon: 'send', label: 'إرسال طلب', attrs: { 'data-fk': 'bp-send' }, onClick: send }), Button({ type: 'text', label: 'رجوع وتعديل', attrs: { 'data-fk': 'bp-back' }, onClick: () => { F.step = 'form'; draw(); } }));
      return;
    }
    const amtIn = h('input', { type: 'text', inputmode: 'decimal', dir: 'ltr', value: F.amt, 'data-fk': 'bp-amt', autocomplete: 'off', onInput: (ev) => { F.amt = ev.target.value; drawTable(); } });
    const tBox = h('div', { class: 'bp-ba' });
    drawTable = () => keepFocus(() => fill(tBox, table(true, F.tried ? errsOf() : {})));
    fill(box,
      // owner, 22 Dec: two clear parts — change them all at once, or one by one (سعر المبتكر only, no سعر البيع)
      h('section', { class: 'bp-part', 'aria-labelledby': 'bp-p1' }, h('div', { class: 'bp-part-h' }, h('span', { class: 'bp-no', 'aria-hidden': 'true' }, '1'), h('div', null, h('h3', { class: 't-h5', id: 'bp-p1' }, ids.length > 1 ? 'تغيير المنتجات دفعة واحدة' : 'تغيير السعر بنسبة أو بقيمة'),
        h('p', { class: 't-small help' }, ids.length > 1 ? num('زيادة أو نقص على سعر المبتكر لكل المنتجات اللي اخترتها (' + pl(ids.length, 'prod') + ').') : 'زيادة أو نقص على سعر المبتكر.'))),
        h('div', { class: 'bp-ctrls' },
          h('div', { class: 'field' }, h('span', { class: 'flabel', id: 'bp-dir-l' }, 'زيادة ولا نقص'), Seg({ items: [{ id: 'up', label: 'زيادة' }, { id: 'down', label: 'نقص' }], value: F.dir, label: 'زيادة ولا نقص', fk: 'bp-dir-', onChange: (v) => { F.dir = v; draw(); } })),
          h('div', { class: 'field' }, h('span', { class: 'flabel', id: 'bp-mode-l' }, 'بنسبة ولا بقيمة'), Seg({ items: [{ id: 'pct', label: 'نسبة %' }, { id: 'val', label: 'قيمة (ج.م)' }], value: F.mode, label: 'بنسبة ولا بقيمة', fk: 'bp-mode-', onChange: (v) => { F.mode = v; draw(); } }))),
        Field({ id: 'bp-amt', label: 'المقدار', err: e.amt, input: amtIn, extra: unitEl(F.mode === 'pct' ? '%' : 'ج.م'), help: F.mode === 'pct' ? 'مثال: 10 = ' + (F.dir === 'up' ? 'زيادة' : 'نقص') + ' 10% على سعر المبتكر' : 'مثال: 500 = ' + (F.dir === 'up' ? 'زيادة' : 'نقص') + ' 500 ج.م على سعر المبتكر لكل منتج' }),
      ),
      h('div', { class: 'bp-or', 'aria-hidden': 'true' }, h('span', null, 'أو')),
      h('section', { class: 'bp-part', 'aria-labelledby': 'bp-p2' }, h('div', { class: 'bp-part-h' }, h('span', { class: 'bp-no', 'aria-hidden': 'true' }, '2'), h('div', null, h('h3', { class: 't-h5', id: 'bp-p2' }, ids.length > 1 ? 'غيّر كل منتج لوحده' : 'اكتب السعر الجديد بإيدك'),
        h('p', { class: 't-small help' }, 'اكتب سعر المبتكر الجديد قدام المنتج — بيغلب على التغيير اللي فوق.'))), tBox),
      h('div', { class: 'field' }, h('span', { class: 'flabel', id: 'bp-reason-l' }, 'سبب التغيير', h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')),
        Select({ id: 'bp-reason', labelId: 'bp-reason-l', value: F.reason, options: REASONS, placeholder: 'اختار السبب', err: !!e.reason, label: 'سبب التغيير', onChange: (v) => { F.reason = v; if (v !== 'other') F.reasonTxt = ''; draw(); } }), e.reason ? h('div', { class: 'err-msg' }, e.reason) : null),
      F.reason === 'other' ? Field({ id: 'bp-reason-txt', label: 'اكتب السبب', req: true, err: e.reasonTxt, input: h('textarea', { class: 'textarea' + (e.reasonTxt ? ' err' : ''), rows: '2', value: F.reasonTxt, 'data-fk': 'bp-reason-txt', onInput: (ev) => { F.reasonTxt = ev.target.value; } }) }) : null,
      InlineNote({ children: num('هيتطبق على ' + pl(ids.length, 'prod') + ' بعد موافقة فريق إبتكر.') }));
    drawTable();
    fill(foot, Button({ type: 'primary', icon: 'send', label: 'راجع وابعت الطلب', attrs: { 'data-fk': 'bp-review' }, onClick: () => { F.tried = true; const er = errsOf(); if (Object.keys(er).length) { draw(); setTimeout(() => { const f = box.querySelector('[aria-invalid=true], .select.err'); if (f) f.focus(); }); return; } F.step = 'review'; draw(); setTimeout(() => { const b = document.querySelector('[data-fk="bp-send"]'); if (b) b.focus(); }); } }),
      Button({ type: 'text', label: 'إلغاء', onClick: () => m.close() }));
  });
  async function send() {
    const r = await postRq('price', { items: ids.map((id) => ({ id, to: finalMp(id) })), reason: F.reason, reasonTxt: F.reasonTxt });
    if (r) { afterBulk(); toast('اتبعت طلب تغيير السعر ' + r.id + ' — الرد هيوصلك في «الطلبات» خلال يومين شغل.', 'success'); }
  }
  m = Modal({ title: ids.length === 1 ? 'تعديل سعر منتج' : num('تعديل سعر ' + pl(ids.length, 'prod')), cls: 'bp-modal', body: box, footer: () => [foot = h('span', { class: 'sh-f' })] });
  draw();
}
function openStock(ids) {
  const F = {}; ids.forEach((id) => { const p = P.get(id); F[id] = { od: p.stock == null, n: p.stock == null ? '' : String(p.stock) }; });
  let tried = false, all = ''; const box = h('div', { class: 'bp-body' }); let m;
  const errsOf = () => { const e = {}; for (const id of ids) { const f = F[id]; if (f.od) continue; const n = toNum(f.n); if (String(f.n).trim() === '') e[id] = 'اكتب عدد القطع أو اختار «تحت الطلب».'; else if (!Number.isInteger(n) || n < 0 || n > 999) e[id] = 'اكتب رقم صحيح من 0 لـ 999.'; } return e; };
  const draw = () => keepFocus(() => {
    const e = tried ? errsOf() : {};
    fill(box,
      ids.length > 1 ? h('div', { class: 'bp-quick' }, h('span', { class: 't-label' }, 'نفس العدد لكل المنتجات'), h('div', { class: 'bp-q-row' },
        h('div', { class: 'input' }, h('input', { type: 'text', inputmode: 'numeric', dir: 'ltr', value: all, 'data-fk': 'bs-all', 'aria-label': 'عدد القطع لكل المنتجات', onInput: (ev) => { all = ev.target.value; } }), unitEl('قطعة')),
        Button({ label: 'طبّق على الكل', attrs: { 'data-fk': 'bs-apply' }, onClick: () => { ids.forEach((id) => { F[id] = { od: false, n: all }; }); draw(); } }))) : null,
      h('div', { class: 'bp-list' }, ids.map((id) => { const p = P.get(id); const f = F[id]; const er = e[id];
        return h('div', { class: 'bp-row' + (er ? ' err' : '') }, ProdCell(p),
          h('div', { class: 'bp-cur' }, h('span', { class: 't-small help' }, 'دلوقتي'), stockCell(p)),
          h('div', { class: 'bp-new bs-new' }, h('label', { class: 't-small help', for: 'bs-' + id }, 'المخزون الجديد'),
            h('div', { class: 'bs-ctl' }, h('div', { class: 'input' + (er ? ' err' : '') + (f.od ? ' off' : '') }, h('input', { id: 'bs-' + id, type: 'text', inputmode: 'numeric', dir: 'ltr', value: f.od ? '' : f.n, disabled: f.od, placeholder: f.od ? '—' : '0', 'data-fk': 'bs-' + id, 'aria-invalid': er ? 'true' : null,
              onInput: (ev) => { f.n = ev.target.value; if (tried) draw(); } }), unitEl('قطعة')),
              Checkbox({ checked: f.od, label: 'تحت الطلب', labelVisible: true, fk: 'bsu-' + id, onChange: (v) => { f.od = v; draw(); } })),
            er ? h('div', { class: 'err-msg' }, er) : null)); })),
      InlineNote({ icon: 'clockc', children: 'التعديل بيتبعت طلب لفريق إبتكر، والمخزون بيتحدّث على الموقع بعد الموافقة. صفر يعني «نفد المخزون»، و«تحت الطلب» يعني بتصنّع لما حد يطلب.' }));
  });
  m = Modal({ title: num('تعديل المخزون — ' + pl(ids.length, 'prod')), cls: 'bp-modal', body: box,
    // owner, 22 Dec: any change from the maker becomes a request with what changed — nothing is applied until Ibtekr approves
    footer: (close) => [Button({ type: 'primary', icon: 'send', label: 'إرسال طلب', attrs: { 'data-fk': 'bs-save' }, onClick: () => {
      tried = true; const er = errsOf(); if (Object.keys(er).length) { draw(); setTimeout(() => { const f = box.querySelector('[aria-invalid=true]'); if (f) f.focus(); }); return; }
      const txt = (v) => (v == null ? 'تحت الطلب' : v === 0 ? 'خلص' : pl(v, 'piece'));
      const ch = ids.map((id) => { const p = P.get(id), f = F[id]; return { p, from: p.stock, to: f.od ? null : toNum(f.n) }; }).filter((c) => c.from !== c.to);
      if (!ch.length) { toast('مفيش تغيير — المخزون الجديد زي الحالي.'); return; }
      const details = ch.length === 1 ? ch[0].p.name + ' — من ' + txt(ch[0].from) + ' لـ ' + txt(ch[0].to) : pl(ch.length, 'prod') + ' — ' + ch.map((c) => c.p.name + ': ' + txt(c.to)).join('، ');
      void details;
      postRq('stock', { items: ch.map((c) => ({ id: c.p.id, to: c.to })) }).then((r) => { if (r) { close(); afterBulk(); toast('اتبعت طلب تحديث المخزون ' + r.id + ' — الرد هيوصلك في «الطلبات» خلال يومين شغل.', 'success'); } });
    } }), Button({ type: 'text', label: 'إلغاء', onClick: close })] });
  draw();
}
// Carousel: a labelled horizontal track (scroll-snap) with ‹ › on desktop; swipe on touch; arrows grey out at the ends (RTL aware)
// keep the chosen chip in view after a redraw
const lfCar = (car) => { setTimeout(() => { const t = car.querySelector('.car-track'), b = car.querySelector('[aria-pressed="true"]'); if (t && b) { const tr = t.getBoundingClientRect(), br = b.getBoundingClientRect(); if (br.left < tr.left || br.right > tr.right) t.scrollLeft += br.left < tr.left ? br.left - tr.left - 8 : br.right - tr.right + 8; } }); return car; };
function Carousel({ title, id, cls, items }) {
  const track = h('div', { class: 'car-track', role: 'group', 'aria-labelledby': id }, items);
  const prev = h('button', { type: 'button', class: 'icon-btn car-arr', 'aria-label': 'اللي قبل', 'data-fk': id + '-prev', onClick: () => track.scrollBy({ left: track.clientWidth * 0.8, behavior: 'smooth' }) }, Icon('chevR', 'sm'));
  const next = h('button', { type: 'button', class: 'icon-btn car-arr', 'aria-label': 'اللي بعد', 'data-fk': id + '-next', onClick: () => track.scrollBy({ left: -track.clientWidth * 0.8, behavior: 'smooth' }) }, Icon('chevL', 'sm'));
  const sync = () => { const max = track.scrollWidth - track.clientWidth; const x = Math.abs(track.scrollLeft); prev.disabled = x < 2; next.disabled = x > max - 2; wrap.classList.toggle('fit', max < 2); };
  track.addEventListener('scroll', sync, { passive: true });
  const wrap = h('div', { class: 'car ' + (cls || '') }, h('div', { class: 'car-h' }, h('span', { class: 't-label-s car-t', id }, title), h('span', { class: 'car-nav' }, prev, next)), track);
  setTimeout(sync); window.addEventListener('resize', sync, { passive: true });
  return wrap;
}
function ProductsPage() {
  const st = S.prd; const PER = 10;
  const fBox = h('div', { class: 'f-stack' }), resBox = h('div', { class: 'res' }), sumBox = h('div', { class: 'p-sum-wrap' }), selBox = h('div', { class: 'p-sels-w' });
  const match = (p) => { const q = toLatin(st.q).trim(); const s = q.replace(/^#/, ''); return !q || p.name.includes(q) || String(p.id).includes(s) || p.leaf.includes(q) || p.par.includes(q); };
  const inCat = (p) => (st.cat === 'all' || p.par === st.cat) && (st.sub === 'all' || p.leaf === st.sub);
  const draw = () => keepFocus(() => {
    const base = DATA.products.filter(match);
    fill(sumBox, h('div', { class: 'p-sum', role: 'group', 'aria-label': 'ملخص المنتجات' }, [['all', 'كل المنتجات', 'box'], ['منشور', 'منشورة على الموقع', 'checkCircle'], ['قيد المراجعة', 'قيد المراجعة', 'clockc'], ['نفد المخزون', 'نفد مخزونها', 'alert']].map(([id, l, ic]) => {
      const n = id === 'all' ? DATA.products.length : DATA.products.filter((p) => p.status === id).length;
      return h('button', { type: 'button', class: 'p-sum-b' + (id === 'نفد المخزون' && n ? ' warn' : ''), 'aria-pressed': String(st.f === id), 'data-fk': 'psum-' + id, onClick: () => { st.f = id; st.page = 1; draw(); } },
        h('span', { class: 'ic' }, Icon(ic, 'sm')), h('span', { class: 'tx' }, h('b', null, String(n)), h('small', null, l)));
    })));
    const forSt = base.filter(inCat), forCat = base.filter((p) => st.f === 'all' || p.status === st.f);
    const leaves = st.cat === 'all' ? [] : [...new Set(DATA.products.filter((p) => p.par === st.cat).map((p) => p.leaf))];
    // owner, 22 Dec: only the categories stay on top as chips; the status moved into a dropdown next to the sort
    // الأقسام (owner, 22 Dec): two carousels, one under the other — the main categories as photo tiles, the sub-categories as
    // smaller pills under them; a carousel keeps its scroll position across redraws
    const keepX = [...fBox.querySelectorAll('.car-track')].map((t) => t.scrollLeft);
    const catImg = (c) => (DATA.products.find((p) => p.par === c) || {}).img;
    const mainItems = [{ id: 'all', label: 'كل الأقسام', count: forCat.length }].concat(PARENTS.map((c) => ({ id: c, label: c, count: forCat.filter((p) => p.par === c).length, img: catImg(c) })));
    const pickCat = (id) => { st.cat = id; st.sub = 'all'; st.page = 1; draw(); const b = fBox.querySelector('[data-fk="pc-' + id + '"]'); if (b) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
    fill(fBox,
      Carousel({ title: 'الأقسام', id: 'car-main', cls: 'car-main', items: mainItems.map((it) => h('button', { type: 'button', class: 'cat-tile', 'aria-pressed': String(st.cat === it.id), 'data-fk': 'pc-' + it.id, onClick: () => pickCat(it.id) },
        h('span', { class: 'ct-img' }, it.img ? h('img', { src: it.img, alt: '', loading: 'lazy', width: '44', height: '44' }) : Icon('box')),
        h('span', { class: 'ct-tx' }, h('b', null, it.label), h('small', null, num(pl(it.count, 'prod')))))) }),
      leaves.length > 1 ? Carousel({ title: h('span', null, 'الأقسام الفرعية', h('small', null, ' · ' + st.cat)), id: 'car-sub', cls: 'car-sub',
        items: [{ id: 'all', label: 'كل ' + st.cat, count: forCat.filter((p) => p.par === st.cat).length }].concat(leaves.map((l) => ({ id: l, label: l, count: forCat.filter((p) => p.leaf === l).length })))
          .map((it) => h('button', { type: 'button', class: 'sub-pill', 'aria-pressed': String(st.sub === it.id), 'data-fk': 'pl-' + it.id, onClick: () => { st.sub = it.id; st.page = 1; draw(); } }, it.label, h('span', { class: 'cnt' }, String(it.count)))) }) : null);
    fBox.querySelectorAll('.car-track').forEach((t, k) => { if (keepX[k] != null) t.scrollLeft = keepX[k]; t.dispatchEvent(new Event('scroll')); });
    const cmp = { buys: (a, b) => b.buys - a.buys || b.sold - a.sold, new: (a, b) => (a.added < b.added ? 1 : a.added > b.added ? -1 : 0), old: (a, b) => (a.added < b.added ? -1 : a.added > b.added ? 1 : 0), pdesc: (a, b) => b.price - a.price, pasc: (a, b) => a.price - b.price }[st.sort];
    const rows = base.filter((p) => (st.f === 'all' || p.status === st.f) && inCat(p)).sort(cmp);
    const pages = Math.max(1, Math.ceil(rows.length / PER)); if (st.page > pages) st.page = pages;
    const allOn = rows.length > 0 && rows.every((p) => st.sel.has(p.id)), someOn = rows.some((p) => st.sel.has(p.id));
    const sel = [...st.sel];
    fill(selBox, h('div', { class: 'p-sels' },
            h('div', { class: 'sort-f p-st' }, h('span', { class: 't-small help', id: 'ps-sel-l' }, 'الحالة'), Select({ id: 'ps-sel', labelId: 'ps-sel-l', value: st.f, label: 'فلتر حالة المنتج', fk: 'ps-sel', onChange: (v) => { st.f = v; st.page = 1; draw(); },
              options: [{ id: 'all', label: 'كل الحالات (' + forSt.length + ')' }].concat(IB.PROD_STATUSES.map((x) => ({ id: x, label: x + ' (' + forSt.filter((p) => p.status === x).length + ')' }))) })),
            h('div', { class: 'sort-f' }, h('span', { class: 't-small help', id: 'p-sort-l' }, 'الترتيب'), Select({ id: 'p-sort', labelId: 'p-sort-l', value: st.sort, options: SORTS, label: 'ترتيب المنتجات', onChange: (v) => { st.sort = v; st.page = 1; draw(); } }))));
    fill(resBox, 
      sel.length ? h('div', { class: 'bulk-bar', role: 'region', 'aria-label': 'المنتجات المحددة' },
        h('div', { class: 'bb-top' }, h('b', null, num('اتحدد ' + pl(sel.length, 'prod'))), h('span', { class: 't-small bb-hint' }, '— غيّر سعرهم أو مخزونهم مرة واحدة'),
          Button({ type: 'text', size: 'sm', label: 'إلغاء التحديد', attrs: { 'data-fk': 'bb-clear' }, onClick: () => { st.sel.clear(); draw(); } })),
        h('div', { class: 'bb-acts', role: 'group', 'aria-label': 'غيّر المنتجات المحددة' }, Button({ size: 'sm', icon: 'tag', label: 'تغيير السعر', attrs: { 'data-bulk': 'price' }, onClick: () => openPrice(sel) }), Button({ size: 'sm', icon: 'stock', label: 'تعديل المخزون', attrs: { 'data-bulk': 'stock' }, onClick: () => openStock(sel) }))) : null,
      h('div', { class: 'table-title', id: 'prd-t' },
        h('div', { class: 'tt-main' }, h('h2', { class: 't-h5' }, 'منتجاتك'), h('span', { class: 'count t-small' }, num(pl(rows.length, 'prod') + ' · اتباعوا ' + pl(rows.reduce((s, p) => s + p.buys, 0), 'time')))),
        h('div', { class: 'tt-acts p-acts' },
          rows.length ? Checkbox({ checked: allOn, mixed: !allOn && someOn, label: 'اختار الكل (' + rows.length + ')', labelVisible: true, fk: 'p-all', onChange: (v) => { rows.forEach((p) => (v ? st.sel.add(p.id) : st.sel.delete(p.id))); draw(); } }) : null)),
      rows.length ? ProductsTable(rows.slice((st.page - 1) * PER, st.page * PER), draw)
        : EmptyState('مفيش منتجات هنا', st.q ? 'مفيش نتايج للبحث ده — جرّب اسم أو رقم تاني.' : 'مفيش منتجات بالفلتر ده.', Button({ label: 'اعرض كل المنتجات', onClick: () => { Object.assign(st, { q: '', f: 'all', cat: 'all', sub: 'all', page: 1 }); renderApp(); } })),
      rows.length ? Pager({ page: st.page, total: rows.length, per: PER, fk: 'pp-', onPage: (n) => { st.page = n; draw(); const t = document.getElementById('prd-t'); if (t) t.scrollIntoView({ block: 'start' }); } }) : null);
  });
  draw();
  return h('div', { class: 'panel' },
    PageHead('المنتجات', 'منتجاتك على إبتكر — حالتها وأسعارها ومخزونها. حدّد منتج أو أكتر وغيّر السعر أو المخزون مرة واحدة.'),
    sumBox,
    h('section', { class: 'card table-card tbl-v2 flat-m', 'aria-label': 'المنتجات' },
      // owner, 22 Dec: search + الأقسام + الحالة + الترتيب stay on screen while scrolling
      h('div', { class: 'tc-tools prd-tools sticky-tools' }, SearchField({ value: st.q, placeholder: 'دوّر باسم المنتج أو رقمه أو القسم', fk: 'pq', label: 'دوّر في المنتجات', onInput: (v) => { st.q = v; st.page = 1; draw(); } }), fBox, selBox),
      resBox));
}

// ---------- الحسابات ----------
const KIND = { share: ['مكتمل', 'success'], back: ['مرتجع', 'orange'], deposit: ['عربون', 'gold'], transport: ['مواصلات', 'neutral'], external: ['تحصيل خارجي', 'brand'], payout: ['تحويل', 'info'] };
const kindOf = (e) => (e.kind === 'share' && e.amount < 0 ? 'back' : e.kind);
// owner, 22 Dec: completed and returned shown apart (they were one «رصيدك» chip)
const LF = [['all', 'الكل'], ['share', 'مكتمل'], ['back', 'مرتجع'], ['deposit', 'العربون'], ['transport', 'المواصلات'], ['external', 'التحصيل الخارجي'], ['payout', 'التحويلات']];
const WST = { done: ['success', 'اتحوّل', 'check'], pending: ['gold', 'مستني', 'clockc'], cancelled: ['neutral', 'اتلغى', null] };
const balTag = (b) => Tag(b > 0 ? 'success' : b < 0 ? 'error' : 'neutral', b > 0 ? 'ليك' : b < 0 ? 'عليك' : 'متصفّي');
function AccountsPage() {
  const A = IB.accountSummary(DATA); const bal = A.balance; const pendW = DATA.withdrawals.find((w) => w.status === 'pending');
  // the period (owner, 22 Dec): same picker as «نظرة عامة», default = the current account period. The balance on top stays «دلوقتي»;
  // المستحق / الديون, إجمالي الأوردرات and كشف الحساب follow the period.
  const per = ovPeriod(S.acc.per); const inP = (d) => d >= per.from && d <= per.to;
  const LP = DATA.ledger.filter((e) => inP(e.date) && e.kind !== 'payout');
  const ps = (k, f) => IB.r2(LP.filter((e) => e.kind === k && (!f || f(e))).reduce((x, e) => x + e.amount, 0)), pc = (k, f) => LP.filter((e) => e.kind === k && (!f || f(e))).length;
  const Q = { shareIn: ps('share', (e) => e.amount > 0), sharesN: pc('share', (e) => e.amount > 0), shareBack: ps('share', (e) => e.amount < 0), backN: pc('share', (e) => e.amount < 0),
    deposit: -ps('deposit'), depositN: pc('deposit'), transport: -ps('transport'), transportN: pc('transport'), external: -ps('external'), externalN: pc('external') };
  Q.dues = IB.r2(Q.shareIn + Q.shareBack); Q.debts = IB.r2(Q.deposit + Q.transport + Q.external);
  const toWithdraw = () => openRequest('withdraw');
  const last = DATA.withdrawals.find((w) => w.status === 'done');
  // الحسابات — top v4 (owner, 22 Dec: «منظم واحترافي»): three cards with the same header (green, «التفاصيل» at its end);
  // صافي حسابك = المستحق − الديون as one equation, the transfers in a strip under it; المستحق / الديون = lines with a count chip and a total bar at the bottom
  const more = (fk, fn) => Button({ type: 'text', size: 'sm', label: 'التفاصيل', iconEnd: 'chevL', attrs: { 'data-fk': fk, class: 'btn btn-text sm acc-more' }, onClick: fn });
  const eqCell = (lab, v, cls, extra) => h('div', { class: 'acc-eq-c' + (cls ? ' ' + cls : '') }, h('span', { class: 'acc-eq-l t-small' }, lab), h('b', { class: 'acc-eq-v' }, num(money(Math.abs(v))), h('small', null, ' ج.م')), extra || null);
  const trStat = (lab, v, sub) => h('div', { class: 'acc-tr' }, h('span', { class: 'acc-tr-l t-small' }, lab), h('span', { class: 'acc-tr-v' }, h('b', null, v), sub ? h('small', { class: 'help' }, ' · ', sub) : null));
  // owner, 22 Dec: the three cards open and close like the overview accordion (closed by default); the header keeps the key number, «التفاصيل» moves into the body
  const dRow = (fk, fn) => h('div', { class: 'acc-more-row acc-d-row' }, more(fk, fn));
  const sum = AccSec({ key: 'net', store: S.acc.open, title: 'صافي حسابك دلوقتي', sub: h('span', null, h('b', null, egp(Math.abs(bal))), ' ', bal > 0 ? 'ليك' : bal < 0 ? 'عليك' : 'متصفّي', ' · من آخر تحويل ', ltr(dShort(A.since))), id: 'acc-net', cls: 'acc-box acc-sum',
    body: [h('div', { class: 'acc-eq', role: 'group', 'aria-label': 'المستحق ناقص الديون يساوي صافي حسابك' },
        eqCell('المستحق', A.dues), h('span', { class: 'acc-op', 'aria-hidden': 'true' }, '−'), eqCell('الديون', A.debts, 'neg'), h('span', { class: 'acc-op', 'aria-hidden': 'true' }, '='),
        eqCell('الصافي', bal, 'net', balTag(bal))),
      h('div', { class: 'acc-meta' }, trStat('آخر تحويل', last ? egp(last.amount) : '—', last ? ltr(dShort(last.paidAt)) : null), trStat('اتحوّلك لحد دلوقتي', egp(A.paidTotal), num(pl(A.paidN, 'transfer')))),
      pendW ? InlineNote({ kind: 'warning', icon: 'clockc', children: h('span', null, 'عندك طلب سحب مستني بـ ', egp(pendW.amount), ' — هيتخصم من رصيدك لما يتحوّل.') }) : null, dRow('acc-bal-d', () => openBalanceDrill())] });
  const line = (lab, n, w, v, neg) => h('div', { class: 'acc-line' }, h('span', { class: 'acc-line-l' }, lab, h('span', { class: 'acc-cnt t-small' }, num(pl(n, w)))), h('b', { class: 'acc-line-v' + (neg && v ? ' neg' : '') }, egp(v)));
  const totalRow = (lab, v) => h('div', { class: 'acc-total' }, h('span', null, lab), h('b', { class: v < 0 ? 'neg' : '' }, egp(v)));
  const LPr = DATA.ledger.filter((e) => inP(e.date));
  const dues = AccSec({ key: 'dues', store: S.acc.open, title: 'المستحق ليك', sub: h('span', null, 'الإجمالي ', h('b', null, egp(Q.dues)), ' · ' + per.txt), id: 'acc-dues', cls: 'acc-box',
    body: [h('div', { class: 'acc-lines' }, line('رصيدك من الأوردرات المكتملة', Q.sharesN, 'order', Q.shareIn), line('استرجاع نصيب أوردر مرتجع', Q.backN, 'order', Q.shareBack, true)), totalRow('إجمالي المستحق', Q.dues), dRow('acc-dues-d', () => openLedgerDrill('share', LPr, per))] });
  const debts = AccSec({ key: 'debts', store: S.acc.open, title: 'الديون', sub: h('span', null, 'الإجمالي ', h('b', null, egp(Q.debts)), ' · بتتخصم من المستحق · ' + per.txt), id: 'acc-debts', cls: 'acc-box',
    body: [h('div', { class: 'acc-lines' }, line('العربون اللي استلمته مقدّم', Q.depositN, 'order', Q.deposit), line('المواصلات', Q.transportN, 'trip', Q.transport), line('التحصيل الخارجي', Q.externalN, 'order', Q.external)), totalRow('إجمالي الديون', Q.debts), dRow('acc-debts-d', () => openLedgerDrill('debts', LPr, per))] });
  const all = DATA.orders.filter((o) => inP(o.date)); const total = Math.max(1, all.length);
  const cats = [['مكتمل', 'المكتملة', 'success'], ['ملغي', 'الملغية', 'neutral'], ['مرتجع', 'المرتجعة', 'orange'], ['مفقود', 'المفقودة', 'error'], ['استبدال', 'الاستبدال', 'gold']].map(([s, t, tone]) => {
    const a = all.filter((o) => o.status === s); const v = a.reduce((x, o) => x + o.total, 0), sh = a.reduce((x, o) => x + o.share, 0);
    const f = { 'مكتمل': 'done', 'ملغي': 'cancel', 'مرتجع': 'ret', 'مفقود': 'lost', 'استبدال': 'ex' }[s];
    // owner, 22 Dec: the status cards become rows, one under the other, like «توزيع حالات الأوردرات» — nothing dropped: value, count, رصيدك/note, % and «التفاصيل»
    const pct = Math.round(a.length / total * 100);
    return h('div', { role: 'listitem' }, h('button', { type: 'button', class: 'cat-row tone-' + tone, 'data-fk': 'acat-' + f, 'aria-label': 'الأوردرات ' + t + ': ' + a.length + ' — بقيمة ' + money(v) + ' جنيه، ' + pct + '% من أوردرات الفترة. اعرض التفاصيل',
      onClick: () => openOrdersDrill({ title: 'الأوردرات ' + t, arr: a, sumArr: a, f, per }) },
      h('span', { class: 'cr-l' }, h('span', { class: 'cr-t' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), t),
        h('span', { class: 'cr-s t-small' }, num(pl(a.length, 'order') + (s === 'مكتمل' || s === 'استبدال' ? ' · رصيدك ' + money(sh) + ' ج.م' : s === 'مفقود' ? ' · بتتراجع مع إبتكر' : '')))),
      h('span', { class: 'cr-bar', 'aria-hidden': 'true' }, pct ? h('i', { style: 'width:' + Math.max(2, pct) + '%' }) : null),
      h('span', { class: 'cr-v', 'aria-hidden': 'true' }, h('b', null, num(money(v))), h('small', null, ' ج.م'), h('small', { class: 'cr-pc' }, ' ', ltr('(' + pct + '%)'))),
      h('span', { class: 'cr-d t-small', 'aria-hidden': 'true' }, 'التفاصيل', Icon('chevL', 'sm'))));
  });
  // ledger (كشف الحساب): newest first, running balance after each movement
  const st = S.acc; const PER = 10; const ledBox = h('div');
  const drawL = () => keepFocus(() => {
    const rowsAll = DATA.ledger.filter((e) => inP(e.date)).reverse(); const rows = rowsAll.filter((e) => st.lf === 'all' || kindOf(e) === st.lf);
    const pages = Math.max(1, Math.ceil(rows.length / PER)); if (st.page > pages) st.page = pages;
    const slice = rows.slice((st.page - 1) * PER, st.page * PER);
    const net = rows.reduce((s, e) => s + e.amount, 0);
    fill(ledBox, 
      h('div', { class: 'tc-tools' }, h('div', { class: 'grp-t' }, h('h2', { class: 't-h5', id: 'led-h' }, 'كشف الحساب'), h('p', { class: 't-small help' }, 'كل حركة على حسابك — الأحدث الأول · ' + per.txt)),
        // نوع الحركة: chips in one swipeable row (owner, 22 Dec: no «النوع» label, a carousel instead of wrapped rows / a dropdown)
        lfCar(Carousel({ title: 'نوع الحركة', id: 'lf-car', cls: 'car-chips lf-car', items: [...Chips({ label: 'نوع الحركة', fk: 'lf-', value: st.lf, onChange: (id) => { st.lf = id; st.page = 1; drawL(); },
          items: LF.map(([id, l]) => ({ id, label: l, count: id === 'all' ? rowsAll.length : rowsAll.filter((e) => kindOf(e) === id).length })) }).children] }))),
      h('div', { class: 'table-title', id: 'led-t' }, h('span', { class: 'count t-small' }, num(pl(rows.length, 'move')), st.lf === 'all' ? null : h('span', null, ' · المجموع ', h('b', { class: net >= 0 ? 'pos' : 'neg' }, num((net > 0 ? '+' : '') + money(net) + ' ج.م'))))),
      rows.length ? Table({ cls: 'led-table', caption: 'كشف الحساب',
        headers: [{ l: 'البيان', cls: 'c-desc' }, { l: 'التاريخ', cls: 'c-date' }, { l: 'النوع', cls: 'c-kind' }, { l: 'المبلغ', cls: 'c-amt' }, { l: 'الرصيد بعدها', cls: 'c-bal' }],
        rows: slice.map((e) => { const o = e.ref ? DATA.orders.find((x) => x.id === e.ref) : null; const k = KIND[kindOf(e)];
          return [h('span', { class: 'led-d' }, h('span', null, e.label), o ? h('button', { type: 'button', class: 'oid', 'aria-label': 'افتح الأوردر ' + o.id, onClick: () => openOrder(o) }, ltr('#' + o.id)) : null),
            ltr(dShort(e.date)), Tag(k[1], k[0]), h('b', { class: e.amount >= 0 ? 'pos' : 'neg' }, num((e.amount > 0 ? '+' : '') + money(e.amount) + ' ج.م')),
            h('span', { class: e.balance < 0 ? 'neg' : null }, egp(e.balance))]; }) }) : EmptyState('مفيش حركات', rowsAll.length ? 'مفيش حركات من النوع ده في الفترة دي.' : 'مفيش حركات على حسابك في الفترة دي — جرّب فترة تانية من فوق.'),
      rows.length ? Pager({ page: st.page, total: rows.length, per: PER, fk: 'lp-', onPage: (n) => { st.page = n; drawL(); const t = document.getElementById('led-h'); if (t) t.scrollIntoView({ block: 'start' }); } }) : null);
  });
  drawL();
  const wd = Sec({ title: 'طلبات السحب', sub: h('span', null, 'بتتحوّل على ', M.bank.bankName, ' · ', ltr('•••• ' + M.bank.last4)), id: 'acc-wd', cls: 'table-card tbl-v2 flat-m', acts: Button({ type: 'text', size: 'sm', label: 'اطلب سحب', iconEnd: 'chevL', onClick: toWithdraw }),
    body: !DATA.withdrawals.length ? EmptyState('مفيش طلبات سحب', 'أول ما تطلب سحب هيظهر هنا بحالته.') : Table({ cls: 'wd-table', caption: 'طلبات السحب', headers: [{ l: 'المبلغ', cls: 'c-amt' }, { l: 'تاريخ الطلب', cls: 'c-date' }, { l: 'الحالة', cls: 'c-st' }, { l: 'اتحوّل يوم', cls: 'c-paid' }, { l: 'على', cls: 'c-to' }],
      rows: DATA.withdrawals.map((w) => [h('b', null, egp(w.amount)), ltr(dShort(w.at)), Tag(WST[w.status][0], WST[w.status][1], WST[w.status][2]), w.paidAt ? ltr(dShort(w.paidAt)) : h('span', { class: 'help' }, '—'),
        h('span', null, M.bank.bankName, ' · ', ltr('•••• ' + M.bank.last4))]) }) });
  return h('div', { class: 'panel' },
    PageHead('الحسابات', 'حسابك مع إبتكر: المستحق ليك، والديون، وكل حركة على حسابك.', [PeriodPicker(S.acc.per, 'accp'), Button({ type: 'brand', icon: 'wallet', label: 'اطلب سحب', attrs: { 'data-acc': 'withdraw' }, onClick: toWithdraw })]),
    DATA.dokan === 'down' ? InlineNote({ kind: 'warning', icon: 'alert', children: 'كشف الموقع (Dokan) ماردّش دلوقتي — اللي ظاهر حركاتنا على حسابك بس، ونصيبك من الأوردرات هيرجع يظهر لما الموقع يرد.' }) : null,
    sum, h('div', { class: 'charts acc-cols' }, dues, debts),
    AccSec({ key: 'cats', store: S.acc.open, id: 'g-cats', cls: 'dist-card cat-dist', title: 'إجمالي الأوردرات', sub: num(per.txt + ' · ' + pl(all.length, 'order') + ' · ' + money(all.reduce((x, o) => x + o.total, 0)) + ' ج.م'),
      body: [h('div', { class: 'cat-list', role: 'list' }, cats), h('p', { class: 't-small help dist-foot' }, 'قيمة الأوردرات وعددها حسب الحالة · الشريط = نسبتها من أوردرات الفترة · دوس على أي حالة للتفاصيل')] }),
    h('section', { class: 'card table-card tbl-v2 flat-m', 'aria-labelledby': 'led-h' }, ledBox), wd,
    InlineNote({ icon: 'headset', children: 'الأرقام من حسابات إبتكر والموقع. أي استفسار على حسابك كلّم فريق الحسابات على واتساب إبتكر.' }));
}

// ---------- الطلبات ----------
const RQ = {
  price: { label: 'تغيير السعر', icon: 'tag', desc: 'غيّر سعر منتج أو أكتر' }, lead: { label: 'مدة التصنيع', icon: 'clockc', desc: 'أيام التصنيع لكل منتجاتك' },
  capacity: { label: 'الحد الأقصى للتصنيع', icon: 'stock', desc: 'أقصى عدد قطع تقدر تصنعه' }, delivery: { label: 'قيمة التوصيل', icon: 'truck', desc: 'مصاريف توصيل منتجاتك' },
  newprod: { label: 'إضافة منتجات جديدة', icon: 'plus', desc: 'منتج جديد بمتغيّراته: صورة ولون ومقاس وسعر' },
  withdraw: { label: 'طلب سحب', icon: 'wallet', desc: 'اسحب من رصيدك المستحق' }, other: { label: 'طلب آخر', icon: 'msg', desc: 'طلب مش موجود في اللي فوق — اكتب اللي محتاجه' }, bank: { label: 'تعديل الحساب البنكي', icon: 'lock', desc: '' }, stock: { label: 'تحديث المخزون', icon: 'stock', desc: '' },
};
const RQ_TYPES = ['newprod', 'price', 'lead', 'capacity', 'delivery', 'withdraw', 'other'];
const RQ_ST = { pending: ['gold', 'قيد المراجعة', 'clockc'], done: ['success', 'اتنفّذ', 'check'], rejected: ['error', 'اترفض', 'close'], cancelled: ['neutral', 'اتلغى', null] };
const REASONS = [{ id: 'materials', label: 'أسعار الخامات زادت' }, { id: 'cost', label: 'تكلفة التصنيع اتغيّرت' }, { id: 'offer', label: 'عرض أو خصم' }, { id: 'fix', label: 'تصحيح سعر غلط' }, { id: 'other', label: 'سبب تاني' }];
const available = () => Math.max(0, IB.accountSummary(DATA).balance);
const unitEl = (u) => h('span', { class: 'unit t-small help' }, u);
const numInput = (fk, val, set, mode) => h('input', { type: 'text', inputmode: mode || 'decimal', dir: 'ltr', value: val, 'data-fk': fk, autocomplete: 'off', onInput: (e) => set(e.target.value) });
function rangeTxt(vals, unit) { if (!vals.length) return 'اختار المنتجات الأول'; const a = Math.min(...vals), b = Math.max(...vals); return a === b ? a + ' ' + unit : 'من ' + a + ' لـ ' + b + ' ' + unit + ' حسب المنتج'; }
// ---------- إضافة منتجات جديدة v2 (owner, 22 Dec): each product is a card (name + category) holding its variants;
// every variant has its own photo, colour, size and سعر المبتكر; «+ متغيّر جديد» inside the card, «+ منتج جديد» outside ----------
const LEAVES = [...new Set(DATA.products.map((p) => p.par + '|' + p.leaf))].map((x) => { const [par, leaf] = x.split('|'); return { id: x, label: par + ' › ' + leaf, par, leaf }; });
const catLabel = (id) => (LEAVES.find((c) => c.id === id) || { label: '—' }).label;
const varLabel = (v) => [v.color.trim(), v.size.trim()].filter(Boolean).join(' · ') || '—';
const varKey = (v) => v.color.trim().toLowerCase() + '|' + v.size.trim().toLowerCase();
const varSum = (v) => { const cs = [v.color.trim(), v.size.trim()].filter(Boolean).join(' · '); const pr = toNum(v.price) > 0 ? money(toNum(v.price)) + ' ج.م' : '';
  return [h('span', { class: 'np-vs-cs' + (cs ? '' : ' ph') }, cs ? num(cs) : 'اللون والمقاس'), h('span', { class: 'np-vs-p' + (pr ? '' : ' ph') }, pr ? num(pr) : 'السعر')]; };
function npPriceRange(d) { const ps = d.vars.map((v) => toNum(v.price)).filter((n) => n > 0); if (!ps.length) return null; const a = Math.min(...ps), b = Math.max(...ps); return a === b ? money(a) + ' ج.م' : money(a) + ' – ' + money(b) + ' ج.م'; }
function NewProductForm(ctx, errs) {
  const R = S.rq; const list = h('div', { class: 'np-list' });
  const focusFk = (fk) => setTimeout(() => { const n = document.querySelector('[data-fk="' + fk + '"]'); if (n) n.focus(); });
  R.newp.forEach((d, i) => {
    const k = 'np' + i + '-'; const e = (x) => errs[k + x];
    // live header (no redraw while typing, so the next tap is never lost)
    const meta = () => num(pl(d.vars.length, 'variant') + (npPriceRange(d) ? ' · ' + npPriceRange(d) : ''));
    const live = () => { const t = document.getElementById(k + 'h'); if (t) t.textContent = d.name.trim() || 'منتج ' + (i + 1); const m = document.getElementById(k + 'meta'); if (m) m.replaceChildren(meta());
      d.vars.forEach((v, j) => { const n = document.getElementById(k + 'v' + j + '-sum'); if (n) n.replaceChildren(...varSum(v)); }); };
    const txt = (fk, val, set, ph, extra) => h('input', Object.assign({ type: 'text', value: val, placeholder: ph || '', 'data-fk': fk, id: fk, autocomplete: 'off', onInput: (ev) => { set(ev.target.value); live(); } }, extra || {}));
    const vars = h('div', { class: 'np-vars' }, d.vars.map((v, j) => {
      const vk = k + 'v' + j + '-'; const ve = (x) => errs[vk + x];
      const fileIn = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', id: vk + 'file', 'data-fk': vk + 'file',
        onChange: (ev) => { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { v.img = r.result; ctx.redraw(); }; r.readAsDataURL(f); } });
      const photo = v.img
        ? h('div', { class: 'np-vimg has' }, h('img', { src: v.img, alt: 'صورة ' + varLabel(v) }),
            h('label', { class: 'np-vimg-chg', for: vk + 'file' }, Icon('upload', 'sm'), h('span', null, 'غيّر')), fileIn)
        : h('div', { class: 'np-vimg' + (ve('img') ? ' err' : '') }, h('label', { class: 'np-vimg-add', for: vk + 'file' }, Icon('upload'), h('span', null, 'صورة')), fileIn);
      const fld = (key, label, input, err, cls) => h('div', { class: 'np-f' + (cls ? ' ' + cls : '') }, h('label', { class: 'np-fl', for: vk + key }, label),
        h('div', { class: 'input' + (err ? ' err' : '') }, input), err ? h('div', { class: 'err-msg' }, err) : null);
      const er = ve('cs') || ve('dup');
      return h('div', { class: 'np-var' + (ve('img') || er || ve('price') ? ' has-err' : ''), role: 'group', 'aria-label': 'متغيّر ' + (j + 1) },
        h('div', { class: 'np-var-side' }, photo, ve('img') ? h('div', { class: 'err-msg' }, ve('img')) : null),
        h('div', { class: 'np-var-main' },
          h('div', { class: 'np-var-h' }, h('div', { class: 'np-var-t' }, h('span', { class: 'np-var-no' }, 'متغيّر ' + (j + 1)), h('div', { class: 'np-var-sum', id: vk + 'sum', 'aria-hidden': 'true' }, ...varSum(v))),
            d.vars.length > 1 ? h('button', { type: 'button', class: 'icon-btn np-var-x', 'aria-label': 'شيل متغيّر ' + (j + 1), 'data-fk': vk + 'del', onClick: () => { d.vars.splice(j, 1); ctx.redraw(); } }, Icon('trash', 'sm')) : null),
          h('div', { class: 'np-var-f' },
            fld('color', 'اللون', txt(vk + 'color', v.color, (x) => { v.color = x; }, 'مثلاً: بني'), null),
            fld('size', 'المقاس', txt(vk + 'size', v.size, (x) => { v.size = x; }, 'مثلاً: 50×40 سم'), null),
            fld('price', 'سعر المبتكر', [txt(vk + 'price', v.price, (x) => { v.price = x; }, '0', { inputmode: 'decimal', dir: 'ltr', 'aria-invalid': ve('price') ? 'true' : null }), unitEl('ج.م')], ve('price'), 'np-f-price')),
          er ? h('div', { class: 'err-msg' }, er) : null));
    }));
    list.append(h('section', { class: 'np-card', 'aria-labelledby': k + 'h' },
      h('div', { class: 'np-h' }, h('span', { class: 'bp-no', 'aria-hidden': 'true' }, String(i + 1)),
        h('div', { class: 'np-h-t' }, h('h3', { class: 't-h5', id: k + 'h' }, d.name.trim() || 'منتج ' + (i + 1)),
          h('span', { class: 't-small help np-h-meta', id: k + 'meta' }, meta())),
        R.newp.length > 1 ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'شيل ' + (d.name.trim() || 'منتج ' + (i + 1)), 'data-fk': k + 'del', onClick: () => { R.newp.splice(i, 1); ctx.redraw(); } }, Icon('trash', 'sm')) : null),
      h('div', { class: 'fgrid' },
        Field({ id: k + 'name', label: 'اسم المنتج', req: true, err: e('name'), input: txt(k + 'name', d.name, (x) => { d.name = x; }, 'مثلاً: كومودينو خشب') }),
        h('div', { class: 'field' }, h('span', { class: 'flabel', id: k + 'cat-l' }, 'القسم', h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')),
          Select({ id: k + 'cat', labelId: k + 'cat-l', value: d.cat, options: LEAVES, placeholder: 'اختار القسم', err: !!e('cat'), label: 'القسم', fk: k + 'cat', onChange: (v) => { d.cat = v; ctx.redraw(); } }), e('cat') ? h('div', { class: 'err-msg' }, e('cat')) : null)),
      h('div', { class: 'np-vars-w' },
        h('div', { class: 'np-vars-h' }, h('span', { class: 'flabel' }, 'المتغيّرات', h('small', { class: 'help' }, ' — كل متغيّر بصورته ولونه ومقاسه وسعره'))),
        vars,
        d.vars.length < 20 ? h('button', { type: 'button', class: 'np-var-add', 'data-fk': k + 'v-add', onClick: () => { d.vars.push(blankVar()); ctx.redraw(); focusFk(k + 'v' + (d.vars.length - 1) + '-color'); } }, Icon('plus', 'sm'), h('span', null, 'متغيّر جديد')) : null)));
  });
  return h('div', { class: 'stack' }, list,
    R.newp.length < 10 ? h('button', { type: 'button', class: 'np-more', 'data-fk': 'np-more', onClick: () => { R.newp.push(blankProd()); ctx.redraw(); focusFk('np' + (R.newp.length - 1) + '-name'); } }, Icon('plus'), h('span', null, 'منتج جديد')) : null,
    InlineNote({ icon: 'clockc', children: 'المنتجات الجديدة بتتراجع من فريق إبتكر قبل ما تتنشر، وبتظهرلك في «المنتجات» «قيد المراجعة».' }));
}
function validateRq(R) {
  const e = {}; const t = R.type;
  const needSel = t === 'price' || (t === 'delivery' && R.scope === 'sel');
  if (needSel && !R.sel.size) e.sel = 'اختار منتج واحد على الأقل.';
  if (t === 'price') {
    for (const id of R.sel) { const v = R.np[id]; const p = P.get(id); const n = toNum(v);
      if (v == null || String(v).trim() === '') e['np' + id] = 'اكتب السعر الجديد.'; else if (!(n > 0)) e['np' + id] = 'السعر لازم يكون رقم أكبر من صفر.'; else if (n === p.price) e['np' + id] = 'ده نفس السعر الحالي.'; }
    if (!R.reason) e.reason = 'اختار سبب التغيير.'; else if (R.reason === 'other' && !R.reasonTxt.trim()) e.reasonTxt = 'اكتب السبب.';
  }
  if (t === 'newprod') R.newp.forEach((d, i) => { const k = 'np' + i + '-';
    if (!d.name.trim()) e[k + 'name'] = 'اكتب اسم المنتج.'; if (!d.cat) e[k + 'cat'] = 'اختار القسم.';
    const seen = new Set();
    d.vars.forEach((v, j) => { const vk = k + 'v' + j + '-';
      if (!v.img) e[vk + 'img'] = 'ارفع صورة.';
      if (!v.color.trim() && !v.size.trim()) e[vk + 'cs'] = 'اكتب اللون أو المقاس.';
      else if (seen.has(varKey(v))) e[vk + 'dup'] = 'المتغيّر ده متكرر — غيّر اللون أو المقاس.'; else seen.add(varKey(v));
      if (!String(v.price).trim()) e[vk + 'price'] = 'اكتب السعر.'; else if (!(toNum(v.price) > 0)) e[vk + 'price'] = 'السعر لازم يكون رقم أكبر من صفر.'; }); });
  if (t === 'other') { const x = R.oTxt.trim(); if (!x) e.oTxt = 'اكتب طلبك.'; else if (x.length < 10) e.oTxt = 'وضّح طلبك أكتر (10 حروف على الأقل).'; }
  if (t === 'lead') { const n = toNum(R.days); if (!String(R.days).trim()) e.days = 'اكتب عدد الأيام.'; else if (!Number.isInteger(n) || n < 3 || n > 90) e.days = 'المدة لازم تكون رقم صحيح من 3 لـ 90 يوم.'; else if (n === M.lead) e.days = 'دي نفس مدة التصنيع الحالية.'; }
  if (t === 'capacity') { const n = toNum(R.capN); if (!String(R.capN).trim()) e.capN = 'اكتب الحد الأقصى.'; else if (!Number.isInteger(n) || n < 1 || n > 500) e.capN = 'اكتب رقم صحيح من 1 لـ 500.'; }
  if (t === 'delivery') {
    const a = toNum(R.dCairo), b = toNum(R.dOther);
    if (!String(R.dCairo).trim() || !(a >= 0)) e.dCairo = 'اكتب قيمة التوصيل (0 لو مجاني).'; if (!String(R.dOther).trim() || !(b >= 0)) e.dOther = 'اكتب قيمة التوصيل (0 لو مجاني).';
    if (!e.dCairo && !e.dOther && a === M.delivery.cairo && b === M.delivery.other) e.dCairo = 'غيّر قيمة واحدة على الأقل.';
  }
  if (t === 'withdraw') { const av = available(); const n = toNum(R.amount); if (!String(R.amount).trim()) e.amount = 'اكتب المبلغ.'; else if (!(n > 0)) e.amount = 'المبلغ لازم يكون رقم أكبر من صفر.'; else if (n < 500) e.amount = 'أقل مبلغ للسحب 500 ج.م.'; else if (n > av) e.amount = 'المبلغ أكبر من المتاح للسحب (' + money(av) + ' ج.م).'; }
  return e;
}
function summarize(R) {
  const t = R.type; const ids = [...R.sel]; const names = (id) => P.get(id).name + ' ‎#' + id;
  if (t === 'price') {
    if (ids.some((id) => P.get(id).price == null)) return { lead: '', list: null, short: '' };
    const pcts = ids.map((id) => Math.round((toNum(R.np[id]) - P.get(id).price) / P.get(id).price * 1000) / 10); const same = pcts.every((x) => x === pcts[0]);
    const reason = R.reason === 'other' ? R.reasonTxt.trim() : REASONS.find((r) => r.id === R.reason).label;
    return { lead: 'تغيير سعر ' + pl(ids.length, 'prod') + ':', list: ids.map((id) => num(names(id) + ': من ' + money(P.get(id).price) + ' لـ ' + money(toNum(R.np[id])) + ' ج.م')).concat([h('span', null, 'السبب: ', reason)]),
      short: ids.length === 1 ? P.get(ids[0]).name + ' — من ' + money(P.get(ids[0]).price) + ' لـ ' + money(toNum(R.np[ids[0]])) + ' ج.م' : pl(ids.length, 'prod') + ' — ' + (same ? (pcts[0] > 0 ? 'زيادة ' : 'تخفيض ') + Math.abs(pcts[0]) + '%' : 'أسعار جديدة') };
  }
  if (t === 'newprod') { const ds = R.newp; return { lead: 'إضافة ' + pl(ds.length, 'prod') + ' جديد للمراجعة:', list: ds.map((d) => num(d.name.trim() + ' — ' + catLabel(d.cat) + ' · ' + pl(d.vars.length, 'variant') + ' (' + d.vars.map(varLabel).join('، ') + ') · ' + npPriceRange(d))),
    short: pl(ds.length, 'prod') + ' جديد — ' + ds.map((d) => d.name.trim()).join('، ') }; }
  if (t === 'other') { const sj = R.oSubj.trim(), x = R.oTxt.trim(); return { lead: sj ? 'طلب آخر: ' + sj : 'طلب آخر:', list: [x], short: (sj ? sj + ' — ' : '') + (x.length > 70 ? x.slice(0, 70) + '…' : x) }; }
  if (t === 'lead') { const n = toNum(R.days); return { lead: 'مدة تصنيع جديدة لكل منتجاتك: من ' + pl(M.lead, 'day') + ' لـ ' + pl(n, 'day') + '.', list: null, short: 'كل المنتجات — ' + pl(n, 'day') + ' بدل ' + M.lead }; }
  if (t === 'capacity') { const n = toNum(R.capN); const per = R.capPer === 'week' ? 'الأسبوع' : 'الشهر';
    return { lead: 'الحد الأقصى الجديد: ' + pl(n, 'piece') + ' في ' + per + ' — على كل منتجاتك (دلوقتي ' + pl(M.cap, 'piece') + ' في الأسبوع).', list: null, short: 'كل المنتجات — ' + pl(n, 'piece') + ' في ' + per }; }
  if (t === 'delivery') { const a = toNum(R.dCairo), b = toNum(R.dOther); const line = (z, o, n) => num(z + ': ' + (o === n ? money(n) + ' ج.م (زي ما هي)' : 'من ' + money(o) + ' لـ ' + money(n) + ' ج.م'));
    return { lead: 'قيمة توصيل جديدة — على ' + (R.scope === 'all' ? 'كل المنتجات' : pl(ids.length, 'prod')) + ':', list: [line('القاهرة والجيزة', M.delivery.cairo, a), line('باقي المحافظات', M.delivery.other, b)], short: 'القاهرة والجيزة ' + money(a) + ' · باقي المحافظات ' + money(b) + ' ج.م' }; }
  const n = toNum(R.amount);
  return { lead: 'سحب ' + money(n) + ' ج.م على ' + M.bank.bankName + ' (الحساب المنتهي بـ ' + M.bank.last4 + ').', list: null, short: 'سحب ' + money(n) + ' ج.م' };
}
function Picker({ show, err, onChange }) {
  const R = S.rq;
  const listBox = h('div', { class: 'pp-list', role: 'group', 'aria-label': 'المنتجات' }), allBox = h('div', { class: 'pp-all' }), countEl = h('span', { class: 't-small pp-count', 'aria-live': 'polite' });
  const visible = () => { const q = toLatin(R.pq).trim(); const s = q.replace(/^#/, ''); return DATA.products.filter((p) => (R.pcat === 'all' || p.leaf === R.pcat) && (!q || p.name.includes(q) || String(p.id).includes(s))); };
  const changed = () => { fill(countEl, num('اتحدد ' + pl(R.sel.size, 'prod'))); drawAll(); if (onChange) onChange(); };
  const row = (p) => {
    const on = R.sel.has(p.id);
    const b = h('button', { type: 'button', class: 'pp-row', role: 'checkbox', 'aria-checked': String(on), 'data-fk': 'pp-' + p.id,
      onClick: () => { if (R.sel.has(p.id)) R.sel.delete(p.id); else R.sel.add(p.id); const now = R.sel.has(p.id); b.setAttribute('aria-checked', String(now)); b.querySelector('.cbx').replaceChildren(now ? Icon('check') : ''); changed(); } },
      h('span', { class: 'cb', 'aria-hidden': 'true' }, h('i', { class: 'cbx' }, on ? Icon('check') : null)), ProdCell(p), h('span', { class: 'pp-cur t-small' }, show(p)));
    return b;
  };
  const drawList = () => { const v = visible(); fill(listBox, ...(v.length ? v.map(row) : [h('p', { class: 't-small help pp-none' }, 'مفيش منتجات بالبحث ده.')])); };
  const drawAll = () => keepFocus(() => { const v = visible(); const all = v.length > 0 && v.every((p) => R.sel.has(p.id)), some = v.some((p) => R.sel.has(p.id));
    fill(allBox, Checkbox({ checked: all, mixed: !all && some, label: 'اختار الكل (' + v.length + ')', labelVisible: true, fk: 'pp-all', onChange: (on) => { v.forEach((p) => (on ? R.sel.add(p.id) : R.sel.delete(p.id))); drawList(); changed(); } })); });
  const leaves = [...new Set(DATA.products.map((p) => p.leaf))];
  drawList(); fill(countEl, num('اتحدد ' + pl(R.sel.size, 'prod'))); drawAll();
  return h('div', { class: 'pp' + (err ? ' err' : ''), id: 'rq-pp' },
    h('div', { class: 'pp-h' }, SearchField({ value: R.pq, placeholder: 'دوّر باسم المنتج أو رقمه', fk: 'pp-q', label: 'دوّر في المنتجات', onInput: (v) => { R.pq = v; drawList(); drawAll(); } }),
      Select({ id: 'pp-cat', value: R.pcat, options: [{ id: 'all', label: 'كل الأقسام' }].concat(leaves.map((l) => ({ id: l, label: l }))), label: 'القسم', onChange: (v) => { R.pcat = v; drawList(); drawAll(); } })),
    h('div', { class: 'pp-bar' }, allBox, countEl), listBox, err ? h('div', { class: 'err-msg pp-err', role: 'alert' }, err) : null);
}
function RequestForm(ctx, inModal) {
  const R = S.rq; const t = R.type; const errs = R.tried ? validateRq(R) : {}; const nErr = Object.keys(errs).length;
  let step = 0;
  const Step = (title, body, help) => h('div', { class: 'step' }, h('div', { class: 'step-h' }, h('span', { class: 'step-n', 'aria-hidden': 'true' }, String(++step)), h('h4', { class: 't-label' }, title)), help ? h('p', { class: 't-small help step-help' }, help) : null, body);
  const cur = h('span');
  const parts = [inModal ? null : h('div', { class: 'rq-f-h' }, h('span', { class: 'rq-ic' }, Icon(RQ[t].icon)), h('h3', { class: 't-h5', id: 'rq-f-t' }, (RQ[t].label.startsWith('طلب') ? RQ[t].label : 'طلب ' + RQ[t].label))),
    nErr ? InlineNote({ kind: 'error', icon: 'alert', children: 'فيه ' + (nErr === 1 ? 'حاجة محتاجة تتظبط' : 'حاجات محتاجة تتظبط') + ' — راجع الحقول اللي عليها علامة حمرا.' }) : null];
  const scopeSeg = (fk) => Seg({ items: [{ id: 'all', label: 'كل المنتجات' }, { id: 'sel', label: 'منتجات محددة' }], value: R.scope, label: 'على أنهي منتجات', fk, onChange: (v) => { R.scope = v; ctx.redraw(); } });
  if (t === 'price') {
    const dep = h('div', { class: 'dep' });
    const drawDep = () => keepFocus(() => {
      const ids = [...R.sel];
      if (!ids.length) { fill(dep, h('p', { class: 't-small help' }, 'اختار منتج واحد على الأقل من فوق.')); return; }
      const pctIn = numInput('rq-pct', R.pct, (v) => { R.pct = v; });
      const bulk = ids.length > 1 ? h('div', { class: 'pct-row' }, Field({ id: 'rq-pct', label: 'غيّر الكل بنسبة', input: pctIn, extra: unitEl('%'), help: 'اختياري — اكتب 10 للزيادة أو ‎-5 للتخفيض، وبعدين عدّل أي سعر لوحده.' }),
        Button({ label: 'طبّق على الكل', attrs: { 'data-rq': 'apply-pct' }, onClick: () => { const k = toNum(R.pct); if (!isFinite(k) || k === 0 || k <= -90 || k > 200) { toast('اكتب نسبة صحيحة — مثلاً 10 للزيادة أو ‎-5 للتخفيض.', 'error'); return; } ids.forEach((id) => { R.np[id] = String(Math.round(P.get(id).price * (1 + k / 100))); }); drawDep(); } })) : null;
      fill(dep, h('div', { class: 'stack' }, bulk, h('div', { class: 'pr-list' }, ids.map((id) => {
        const p = P.get(id); const e = errs['np' + id]; const diff = h('span', { class: 'pr-diff t-small' });
        const upd = () => { const v = toNum(R.np[id]); const ok = isFinite(v) && v > 0 && v !== p.price; diff.className = 'pr-diff t-small ' + (ok ? (v > p.price ? 'pos' : 'neg') : ''); fill(diff, ok ? num((v > p.price ? '+' : '−') + Math.abs(Math.round((v - p.price) / p.price * 1000) / 10) + '%') : ''); };
        const inp = numInput('np-' + id, R.np[id] || '', (v) => { R.np[id] = v; upd(); }); inp.setAttribute('aria-label', 'السعر الجديد — ' + p.name + ' ‎#' + p.id); inp.placeholder = String(p.price); if (e) inp.setAttribute('aria-invalid', 'true');
        upd();
        return h('div', { class: 'pr-row' }, ProdCell(p), h('div', { class: 'pr-cur' }, h('span', { class: 't-small help' }, 'السعر الحالي'), egp(p.price)),
          h('div', { class: 'pr-new' }, h('span', { class: 't-small help' }, 'السعر الجديد'), h('div', { class: 'input' + (e ? ' err' : '') }, inp, unitEl('ج.م')), diff, e ? h('div', { class: 'err-msg' }, e) : null));
      }))));
    });
    parts.push(Step('اختار المنتجات', Picker({ show: (p) => egp(p.price), err: errs.sel, onChange: drawDep })));
    parts.push(Step('الأسعار الجديدة', dep, 'سعر المبتكر — نصيبك من القطعة؛ سعر الموقع بيتحسب منه.'));
    drawDep();
    const reasonSel = Select({ id: 'rq-reason', labelId: 'rq-reason-l', value: R.reason, options: REASONS, placeholder: 'اختار السبب', err: !!errs.reason, label: 'سبب التغيير', onChange: (v) => { R.reason = v; if (v !== 'other') R.reasonTxt = ''; ctx.redraw(); } });
    parts.push(Step('سبب التغيير', h('div', { class: 'stack' }, h('div', { class: 'field' }, h('span', { class: 'flabel', id: 'rq-reason-l' }, 'السبب', h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')), reasonSel, errs.reason ? h('div', { class: 'err-msg' }, errs.reason) : null),
      R.reason === 'other' ? Field({ id: 'rq-reason-txt', label: 'اكتب السبب', req: true, err: errs.reasonTxt, input: h('textarea', { class: 'textarea' + (errs.reasonTxt ? ' err' : ''), rows: '2', value: R.reasonTxt, 'data-fk': 'rq-reason-txt', onInput: (e) => { R.reasonTxt = e.target.value; } }) }) : null)));
  }
  if (t === 'newprod') parts.push(NewProductForm(ctx, errs));
  if (t === 'lead') {
    const refresh = () => fill(cur, num(pl(M.lead, 'day') + ' على كل منتجاتك'));
    parts.push(Step('مدة التصنيع الجديدة', h('div', { class: 'fgrid' }, Field({ id: 'rq-days', label: 'عدد الأيام', req: true, err: errs.days, input: numInput('rq-days', R.days, (v) => { R.days = v; }, 'numeric'), extra: unitEl('يوم'), help: h('span', null, 'دلوقتي: ', cur) })),
      'المدة بتتحسب من تأكيد الأوردر، والتأخير بيتحسب عليها — آخر 3 أيام منها «قابل للتأخير».'));
    refresh();
  }
  if (t === 'capacity') {
    const refresh = () => fill(cur, num(pl(M.cap, 'piece') + ' في الأسبوع على كل منتجاتك'));
    parts.push(Step('الحد الأقصى الجديد', h('div', { class: 'fgrid' },
      Field({ id: 'rq-capn', label: 'عدد القطع', req: true, err: errs.capN, input: numInput('rq-capn', R.capN, (v) => { R.capN = v; }, 'numeric'), extra: unitEl('قطعة'), help: h('span', null, 'دلوقتي: ', cur) }),
      h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'في'), Seg({ items: [{ id: 'week', label: 'الأسبوع' }, { id: 'month', label: 'الشهر' }], value: R.capPer, label: 'الفترة', fk: 'cap-per-', onChange: (v) => { R.capPer = v; ctx.redraw(); } }))),
      'أقصى عدد قطع تقدر تستلمه وتصنعه في نفس الفترة — الموقع بيوقف الطلبات الزيادة لحد ما تخلّص.'));
    refresh();
  }
  if (t === 'delivery') {
    const pend = DATA.reqs.find((r) => r.type === 'delivery' && r.status === 'pending');
    if (pend) parts.push(InlineNote({ kind: 'warning', icon: 'clockc', children: h('span', null, 'عندك طلب قيمة توصيل لسه بيتراجع (', ltr(pend.id), ') — الطلب الجديد هيتراجع معاه.') }));
    parts.push(Step('القيمة الحالية', h('div', { class: 'info-list' }, InfoRow('القاهرة والجيزة', egp(M.delivery.cairo)), InfoRow('باقي المحافظات', egp(M.delivery.other)))));
    parts.push(Step('القيمة الجديدة', h('div', { class: 'fgrid' },
      Field({ id: 'rq-dc', label: 'القاهرة والجيزة', req: true, err: errs.dCairo, input: numInput('rq-dc', R.dCairo, (v) => { R.dCairo = v; }), extra: unitEl('ج.م') }),
      Field({ id: 'rq-do', label: 'باقي المحافظات', req: true, err: errs.dOther, input: numInput('rq-do', R.dOther, (v) => { R.dOther = v; }), extra: unitEl('ج.م') })), 'اللي العميل بيدفعه للتوصيل — اكتب 0 لو التوصيل مجاني.'));
    parts.push(Step('على أنهي منتجات', h('div', { class: 'stack' }, scopeSeg('del-sc-'), R.scope === 'sel' ? Picker({ show: (p) => p.leaf, err: errs.sel }) : null)));
  }
  let blocked = false;
  if (t === 'withdraw') {
    const av = available(); const pendW = DATA.withdrawals.find((w) => w.status === 'pending');
    parts.push(h('div', { class: 'wd-box' }, InfoRow('المتاح للسحب', h('b', { class: 'pos' }, egp(av))), InfoRow('هيتحوّل على', h('span', null, M.bank.bankName, ' · ', ltr('•••• ' + M.bank.last4)))));
    if (pendW) { blocked = true; parts.push(InlineNote({ kind: 'warning', icon: 'clockc', children: h('span', null, 'عندك طلب سحب مستني بـ ', egp(pendW.amount), ' — تقدر تطلب سحب جديد بعد ما يتحوّل، أو تلغيه من «طلباتك» تحت.') })); }
    else if (av <= 0) { blocked = true; parts.push(InlineNote({ kind: 'warning', children: 'مفيش رصيد متاح للسحب دلوقتي.' })); }
    else parts.push(Step('المبلغ', h('div', { class: 'stack' },
      Field({ id: 'rq-amt', label: 'المبلغ اللي عايز تسحبه', req: true, err: errs.amount, input: numInput('rq-amt', R.amount, (v) => { R.amount = v; }), extra: unitEl('ج.م'), help: 'أقل مبلغ 500 ج.م — التحويل خلال يومين شغل من موافقة فريق الحسابات.' }),
      h('div', null, Button({ type: 'text', size: 'sm', label: h('span', null, 'اسحب الرصيد كله (', egp(av), ')'), attrs: { 'data-rq': 'all', 'data-fk': 'rq-all' }, onClick: () => { R.amount = String(av); ctx.redraw(); } })))));
  }
  if (t === 'other') parts.push(Step('طلبك', h('div', { class: 'stack' },
    Field({ id: 'rq-osubj', label: 'عنوان الطلب', help: 'اختياري — مثلاً: تغيير صور منتج', input: h('input', { type: 'text', value: R.oSubj, 'data-fk': 'rq-osubj', id: 'rq-osubj', maxlength: '80', autocomplete: 'off', onInput: (e) => { R.oSubj = e.target.value; } }) }),
    Field({ id: 'rq-otxt', label: 'اكتب اللي محتاجه', req: true, err: errs.oTxt, help: 'وضّح طلبك بالتفصيل — فريق إبتكر هيرد عليك في «طلباتك».', input: h('textarea', { class: 'textarea' + (errs.oTxt ? ' err' : ''), rows: '5', id: 'rq-otxt', value: R.oTxt, 'data-fk': 'rq-otxt', maxlength: '1000', 'aria-invalid': errs.oTxt ? 'true' : null, onInput: (e) => { R.oTxt = e.target.value; } }) }))));
  if (!blocked && t !== 'other') parts.push(Field({ id: 'rq-note', label: 'ملاحظات لفريق إبتكر', help: 'اختياري', input: h('textarea', { class: 'textarea', rows: '3', value: R.note, 'data-fk': 'rq-note', onInput: (e) => { R.note = e.target.value; } }) }));
  if (inModal) { ctx.blocked = blocked; return h('div', { class: 'rq-form' }, parts); }
  parts.push(h('div', { class: 'form-acts' }, blocked ? null : Button({ type: 'primary', icon: 'send', label: 'إرسال طلب', attrs: { type: 'submit', 'data-rq': 'submit' } }),
    Button({ type: 'text', label: 'إلغاء', onClick: () => { S.rq = freshRq(); ctx.reset(); } })));
  return h('form', { class: 'rq-form', novalidate: true, 'aria-labelledby': 'rq-f-t', onSubmit: (e) => { e.preventDefault(); submitRq(ctx); } }, parts);
}
// ---------- «فتح طلب» (owner, 22 Dec): one popup — pick the type, the fields change with it; «إرسال طلب» / «إلغاء» ----------
function openRequest(type, ids) {
  S.rq = freshRq(type || null); if (ids && ids.length && (type === 'price' || type === 'delivery')) { S.rq.sel = new Set(ids); if (type === 'delivery') S.rq.scope = 'sel'; }
  const box = h('div', { class: 'rq-pop', id: 'rq-form' }); let foot, m;
  const ctx = { redraw: () => draw(), reset: () => draw(), blocked: false };
  const draw = () => {
    const sc = box.querySelector('.pp-list'); const top = sc ? sc.scrollTop : 0; const R = S.rq; ctx.blocked = false;
    keepFocus(() => fill(box,
      // the type as a dropdown on one screen (owner, 23 Dec — «بيفتح على مرحلتين … خلي نوع الطلب دروب داون»): the fields come right under it
      h('div', { class: 'rq-type-f' }, h('span', { class: 'flabel', id: 'rq-type-l' }, 'نوع الطلب', h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')),
        Select({ id: 'rq-type', labelId: 'rq-type-l', value: R.type, fk: 'rq-type', label: 'نوع الطلب', placeholder: 'اختار نوع الطلب', err: !!(R.tried && !R.type),
          options: RQ_TYPES.map((t) => ({ id: t, label: RQ[t].label })),
          onChange: (t) => { const keep = S.rq.sel; S.rq = freshRq(t); if (keep.size && (t === 'price' || t === 'delivery')) { S.rq.sel = keep; if (t === 'delivery') S.rq.scope = 'sel'; } draw(); } }),
        R.type ? h('small', { class: 'help rq-type-help' }, RQ[R.type].desc) : null,
        R.tried && !R.type ? h('div', { class: 'err-msg' }, 'اختار نوع الطلب.') : null),
      R.type ? RequestForm(ctx, true) : null));
    const sc2 = box.querySelector('.pp-list'); if (sc2) sc2.scrollTop = top;
    if (foot) fill(foot, ctx.blocked ? null : Button({ type: 'primary', icon: 'send', label: 'إرسال طلب', attrs: { 'data-rq': 'submit' }, onClick: send }), Button({ label: 'إلغاء', attrs: { 'data-rq': 'cancel' }, onClick: () => m.close() }));
  };
  const send = () => {
    const R = S.rq; R.tried = true;
    if (!R.type) { draw(); setTimeout(() => { const b = document.querySelector('[data-fk="rq-type"]'); if (b) b.focus(); }); return; }
    const e = validateRq(R);
    if (Object.keys(e).length) { draw(); setTimeout(() => { const f = box.querySelector('[aria-invalid=true], .select.err, .pp.err .pp-row'); if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); } }); return; }
    sendRq(m); // the form stays open until the server took it (a refusal keeps what he typed)
  };
  m = Modal({ title: 'طلب جديد', cls: 'rq-modal', body: box, footer: () => [foot = h('span', { class: 'sh-f' })] });
  draw();
  setTimeout(() => { const b = document.querySelector(S.rq.type ? '.rq-modal .modal-b input, .rq-modal .modal-b textarea' : '[data-fk="rq-type"]'); if (b) b.focus(); });
}
function submitRq(ctx) {
  const R = S.rq; R.tried = true; const e = validateRq(R);
  if (Object.keys(e).length) { ctx.redraw(); setTimeout(() => { const f = document.querySelector('#rq-form [aria-invalid=true], #rq-form .select.err, #rq-form .pp.err .pp-row'); if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); } }); return; }
  const s = summarize(R);
  Modal({ title: 'راجع الطلب قبل ما تبعته',
    body: [h('div', { class: 'rq-sum' }, h('span', { class: 'rq-ic' }, Icon(RQ[R.type].icon)), h('div', null, h('b', null, RQ[R.type].label), h('p', { class: 't-body' }, num(s.lead)))),
      s.list ? h('ul', { class: 'sum-list' }, s.list.map((x) => h('li', null, x))) : null, R.note.trim() ? InfoRow('ملاحظاتك', R.note.trim()) : null,
      InlineNote({ icon: 'clockc', children: 'فريق إبتكر بيراجع الطلبات خلال يومين شغل، والرد هيظهرلك في «طلباتك».' })],
    footer: (close) => [Button({ type: 'primary', icon: 'send', label: 'إرسال طلب', attrs: { 'data-rq': 'confirm' }, onClick: () => { sendRq({ close }); } }), Button({ type: 'text', label: 'رجوع وتعديل', onClick: close })] });
}
// the request's input in the server's words (portal requestInput); pictures shrink to 1600px JPEG first (the server takes 2 MB each)
const shrink = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.85)); }; im.onerror = () => ok(null); im.src = src; });
async function inputOf(R) {
  const t = R.type; const ids = [...R.sel]; const note = R.note.trim() || undefined;
  if (t === 'price') return { input: { items: ids.map((id) => ({ id, to: toNum(R.np[id]) })), reason: R.reason, reasonTxt: R.reasonTxt, note } };
  if (t === 'lead') return { input: { days: toNum(R.days), note } };
  if (t === 'capacity') return { input: { n: toNum(R.capN), per: R.capPer, note } };
  if (t === 'delivery') return { input: { cairo: toNum(R.dCairo), other: toNum(R.dOther), scope: R.scope, ids: R.scope === 'sel' ? ids : [], note } };
  if (t === 'withdraw') return { input: { amount: toNum(R.amount), note } };
  if (t === 'other') return { input: { subject: R.oSubj, text: R.oTxt } };
  const pics = []; const products = [];
  for (const d of R.newp) {
    const vars = [];
    for (const v of d.vars) { const src = v.img ? await shrink(v.img) : null; if (!src) return { bad: 'pic' }; pics.push(src); vars.push({ color: v.color, size: v.size, price: toNum(v.price), pic: pics.length - 1 }); }
    products.push({ name: d.name, cat: catLabel(d.cat), vars });
  }
  return { input: { products, note }, pics };
}
// the server's refusals in the maker's words
const RQ_WHY = { pending: 'عندك طلب سحب مستني — استنى لما يتحوّل أو الغيه من «طلباتك».', min: 'أقل مبلغ للسحب 500 ج.م.', over: 'المبلغ أكبر من رصيدك المتاح.', same: 'ده نفس الموجود دلوقتي — مفيش تغيير.',
  no_price: 'سعر المبتكر لسه مش متسجّل على منتج من دول — كلّم فريق متابعة المبتكرين.', too_many: 'عندك طلبات كتير مستنية — استنى الرد عليها الأول.', dup: 'فيه متغيّرين بنفس اللون والمقاس.',
  pic: 'صورة من الصور مش مقروءة — اختار صورة JPG أو PNG.', try_again: 'السيستم مشغول ثواني — جرّب تاني.', not_ready: 'الطلبات لسه مش جاهزة على السيرفر — كلّم فريق إبتكر.' };
const FIELD_WHY = { note: 'متكتبش أرقام حسابات أو تليفونات في الملاحظات.', reasonTxt: 'متكتبش أرقام طويلة في السبب.', text: 'اكتب طلبك (10 حروف على الأقل) ومن غير أرقام طويلة.', subject: 'متكتبش أرقام طويلة في الموضوع.' };
let posting = false;
async function postRq(kind, input, pics) {
  if (posting) return null; posting = true;
  const r = await API.requestCreate(kind, input, pics); posting = false;
  if (!r.ok) {
    if (r.status === 401) { toast('الجلسة خلصت — ادخل تاني.', 'error'); logout(); return null; }
    toast(RQ_WHY[r.error] || (r.error === 'bad_request' && FIELD_WHY[r.field]) || 'ماقدرناش نبعت الطلب — راجع البيانات وجرّب تاني.', 'error'); return null;
  }
  await refresh(); return { id: 'REQ-' + r.request.id };
}
async function sendRq(m) {
  const R = S.rq; const x = await inputOf(R);
  if (x.bad) { toast(RQ_WHY[x.bad], 'error'); return; }
  const r = await postRq(R.type, x.input, x.pics); if (!r) return;
  if (m) m.close();
  S.rq = freshRq(); Object.assign(S.rqh, { f: 'all', page: 1, flash: r.id });
  renderApp(); const t = document.getElementById('rq-hist'); if (t) { t.scrollIntoView({ block: 'start' }); t.focus({ preventScroll: true }); }
  toast('اتبعت طلبك ' + r.id + ' — هيوصلك الرد في «الطلبات» خلال يومين شغل.', 'success');
}
function cancelReq(r) {
  Modal({ title: h('span', null, 'تلغي الطلب ', ltr(r.id), '؟'),
    body: [h('p', { class: 't-body' }, 'الطلب هيتشال من المراجعة ومش هيتنفّذ. تقدر تبعت طلب جديد في أي وقت.'), InfoRow('الطلب', h('span', null, RQ[r.type].label, ' — ', num(r.details)))],
    footer: (close) => [Button({ type: 'danger', label: 'إلغاء الطلب', attrs: { 'data-rq': 'cancel-yes' }, onClick: () => {
      close(); API.requestCancel(r.rid).then(async (x) => { if (!x.ok) { toast(x.error === 'not_pending' ? 'الطلب اتراجع خلاص — مايتلغيش.' : 'ماقدرناش نلغي الطلب — جرّب تاني.', 'error'); await refresh(); renderApp(); return; }
      await refresh(); renderApp(); const t = document.getElementById('rq-hist'); if (t) { t.scrollIntoView({ block: 'start' }); t.focus({ preventScroll: true }); } toast('اتلغى الطلب ' + r.id + '.'); }); } }),
    Button({ type: 'text', label: 'رجوع', onClick: close })] });
}
function RequestsPage() {
  const histBox = h('div');
  function drawHist() {
    keepFocus(() => {
      const st = S.rqh; const PER = 8; const F = [['all', 'الكل'], ['pending', 'قيد المراجعة'], ['done', 'اتنفّذ'], ['rejected', 'اترفض'], ['cancelled', 'اتلغى']];
      const rows = DATA.reqs.filter((r) => st.f === 'all' || r.status === st.f); const pages = Math.max(1, Math.ceil(rows.length / PER)); if (st.page > pages) st.page = pages;
      const slice = rows.slice((st.page - 1) * PER, st.page * PER);
      fill(histBox, h('section', { class: 'card table-card tbl-v2 flat-m', 'aria-labelledby': 'rq-hist' },
        h('div', { class: 'tc-tools' }, h('div', { class: 'grp-t' }, h('h2', { class: 't-h5', id: 'rq-hist', tabindex: '-1' }, 'طلباتك'), h('p', { class: 't-small help' }, 'كل طلب بتبعته بيتراجع من فريق إبتكر، والرد بيظهر هنا.')),
          ),
        // owner, 22 Dec: the status chips stay on screen while scrolling «طلباتك»
        h('div', { class: 'rh-tools sticky-tools' }, lfCar(Carousel({ title: 'حالة الطلب', id: 'rh-car', cls: 'car-chips lf-car', items: [...Chips({ label: 'حالة الطلب', fk: 'rh-', value: st.f, onChange: (id) => { st.f = id; st.page = 1; drawHist(); }, items: F.map(([id, l]) => ({ id, label: l, count: id === 'all' ? DATA.reqs.length : DATA.reqs.filter((r) => r.status === id).length })) }).children] }))),
        rows.length ? Table({ cls: 'rq-table', caption: 'طلباتك',
          headers: [{ l: 'رقم الطلب', cls: 'c-id' }, { l: 'النوع', cls: 'c-type' }, { l: 'الحالة', cls: 'c-st' }, { l: 'التفاصيل', cls: 'c-det' }, { l: 'رد إبتكر', cls: 'c-reply' }, { l: '', cls: 'c-act act-col', head: h('span', { class: 'sr-only' }, 'إجراء') }],
          rows: slice.map((r) => [h('span', { class: 'oid-cell' }, h('b', { class: 'rq-id' }, ltr(r.id)), h('span', { class: 't-small help' }, ltr(dShort(r.at)))), h('span', { class: 'rq-type-c' }, Icon(RQ[r.type].icon, 'sm'), RQ[r.type].label), Tag(RQ_ST[r.status][0], RQ_ST[r.status][1], RQ_ST[r.status][2]), num(r.details),
            r.reply ? h('span', { class: 't-small' }, num(r.reply)) : h('span', { class: 't-small help' }, 'لسه بيتراجع'),
            r.status === 'pending' ? Button({ type: 'text', size: 'sm', label: 'إلغاء الطلب', attrs: { 'data-cancel': r.id }, onClick: () => cancelReq(r) }) : td('', 'is-empty')]),
          rowAttrs: (i) => ({ class: slice[i].id === st.flash ? 'is-new' : null }) }) : EmptyState('مفيش طلبات هنا', 'مفيش طلبات بالحالة دي.'),
        rows.length > PER ? Pager({ page: st.page, total: rows.length, per: PER, fk: 'rp-', onPage: (n) => { st.page = n; drawHist(); const t = document.getElementById('rq-hist'); if (t) t.scrollIntoView({ block: 'start' }); } }) : null));
    });
  }
  drawHist();
  // owner, 22 Dec: no «N قيد المراجعة» tag next to it (the chips below show it); «فتح طلب» takes the full width on phone and tablet
  return h('div', { class: 'panel' },
    PageHead('الطلبات', 'اطلب تغيير في منتجاتك أو حسابك — فريق إبتكر بيراجع الطلب ويرد عليك هنا.', [Button({ type: 'brand', icon: 'plus', label: 'فتح طلب', attrs: { 'data-rq': 'new', class: 'btn btn-brand rq-new-btn' }, onClick: () => openRequest() })]),
    histBox);
}

// ---------- بيانات المبتكر ----------
const PW_RULES = [['8 حروف على الأقل', (p) => p.length >= 8], ['حرف إنجليزي', (p) => /[A-Za-z]/.test(p)], ['رقم واحد على الأقل', (p) => /\d/.test(p)], ['من غير مسافات', (p) => p.length > 0 && !/\s/.test(p)]];
function bankRequest() {
  const pend = DATA.reqs.find((r) => r.type === 'bank' && r.status === 'pending');
  if (pend) { toast('عندك طلب تعديل مفتوح عند فريق الحسابات (' + pend.id + ') — هيكلموك.'); return; }
  let note = '';
  Modal({ title: 'طلب تعديل الحساب البنكي',
    body: [h('p', { class: 't-body' }, 'فريق الحسابات هيكلمك', M.phoneIntl ? h('span', null, ' على ', ltr(M.phoneIntl)) : null, ' يتأكد منك وياخد بيانات الحساب الجديد.'),
      InlineNote({ kind: 'warning', icon: 'lock', children: 'متكتبش رقم الحساب أو الـ IBAN هنا — هيتاخد منك في المكالمة بأمان.' }),
      Field({ id: 'bk-note', label: 'إيه اللي عايز تغيّره؟', help: 'اختياري — مثلاً: البنك اتغيّر أو عايز التحويل على محفظة.', input: h('textarea', { class: 'textarea', rows: '3', onInput: (e) => { note = e.target.value; } }) })],
    footer: (close) => [Button({ type: 'primary', icon: 'send', label: 'إرسال طلب', attrs: { 'data-pf': 'bank-send' }, onClick: () => {
      postRq('bank', { note }).then((x) => { if (!x) return; close(); renderApp(); toast('اتبعت الطلب ' + x.id + ' — فريق الحسابات هيكلمك يتأكد منك.', 'success'); }); } }), Button({ type: 'text', label: 'إلغاء', onClick: close })] });
}
// «بيانات المبتكر» (owner, 22 Dec): everything of the ops system's «معلومات المبتكر» tab — الهوية، التواصل، بيانات الدخول،
// الاتفاق التجاري، البراندات، العقد — plus the bank, the password and the activity, read-only for the maker (changes go through the team).
function copyVal(val, label) { try { navigator.clipboard.writeText(val).then(() => toast('اتنسخ ' + label + '.'), () => toast('اتنسخ ' + label + '.')); } catch (e) { toast('اتنسخ ' + label + '.'); } }
const CopyRow = (lab, shown, raw, fk) => InfoRow(lab, h('span', { class: 'cp-val' }, shown, h('button', { type: 'button', class: 'icon-btn cp-btn', 'aria-label': 'انسخ ' + lab, 'data-fk': fk, onClick: () => copyVal(raw, lab) }, Icon('copy', 'sm'))));
const waLink = (intl) => 'https://wa.me/' + intl.replace(/\D/g, '');
function ProfilePage() {
  const pf = S.pf; const bankPend = DATA.reqs.find((r) => r.type === 'bank' && r.status === 'pending');
  const prodN = DATA.products.length, pubN = DATA.products.filter((p) => p.status === 'منشور').length;
  const dash = () => h('span', { class: 'help' }, '—'); // a new one for each value: one node shown twice stays only in its last place
  const hero = h('section', { class: 'card pf-hero', 'aria-label': 'المبتكر' },
    h('div', { class: 'pf-hero-top' },
      h('span', { class: 'pf-av', 'aria-hidden': 'true' }, M.name.slice(0, 1)),
      h('div', { class: 'pf-hero-t' }, h('div', { class: 'pf-name' }, h('h2', { class: 't-h3' }, M.name)),
        joined ? h('span', { class: 't-small' }, 'على إبتكر من ', IB.dLong(joined)) : null)),
    h('dl', { class: 'pf-stats' },
      [['مدة التصنيع', M.lead ? num(pl(M.lead, 'day')) : dash()], ['الحد الأقصى', M.cap ? num(pl(M.cap, 'piece')) : dash()], ['منتجاتك', num(pubN + ' منشور من ' + prodN)]]
        .map(([k, v]) => h('div', { class: 'pf-stat' }, h('dt', null, k), h('dd', null, v)))));
  const note = (t) => h('p', { class: 't-small help pf-note' }, t);
  const ident = Sec({ title: 'الهوية', id: 'pf-id', body: [InfoRow('الاسم', M.name), joined ? InfoRow('تاريخ الانضمام', IB.dLong(joined)) : null,
    InfoRow('البراندات', M.brands.length ? M.brands.join('، ') : dash()), note('الاسم والبراندات بيتعدّلوا عن طريق فريق متابعة المبتكرين.')] });
  const contact = Sec({ title: 'التواصل', id: 'pf-contact', body: [InfoRow('الموبايل', M.phone ? ltr(M.phone) : dash()), M.email ? CopyRow('الإيميل', ltr(M.email), M.email, 'cp-email') : InfoRow('الإيميل', dash()),
    note('عشان تعدّل الموبايل أو الإيميل كلّم فريق متابعة المبتكرين.')] });
  const mk = Sec({ title: 'التصنيع', sub: 'على كل منتجاتك', id: 'pf-mk', body: [
    InfoRow('مدة التصنيع', M.lead ? num(pl(M.lead, 'day') + ' من تأكيد الأوردر') : dash()), InfoRow('الحد الأقصى', M.cap ? num(pl(M.cap, 'piece')) : dash()),
    h('div', { class: 'form-acts' }, Button({ icon: 'clockc', label: 'اطلب تغيير مدة التصنيع', attrs: { 'data-pf': 'lead' }, onClick: () => toRequest('lead', []) }), Button({ icon: 'stock', label: 'اطلب تغيير الحد الأقصى', attrs: { 'data-pf': 'cap' }, onClick: () => toRequest('capacity', []) }))] });
  const login = Sec({ title: 'بيانات الدخول', id: 'pf-login', body: [M.user ? CopyRow('اسم المستخدم', ltr(M.user), M.user, 'cp-user') : null,
    h('div', { class: 'form-acts' }, Button({ icon: 'lock', label: 'خروج من البوابة', attrs: { 'data-pf': 'logout' }, onClick: logout }))] });
  const bank = Sec({ title: 'الحساب البنكي', sub: 'تحويلاتك بتنزل عليه', id: 'pf-bank', body: [
    M.hasBank ? [InfoRow('طريقة التحويل', M.bank.method), InfoRow('اسم صاحب الحساب', ltr(M.bank.holder)), InfoRow('البنك', M.bank.bankName),
      M.bank.last4 ? h('div', { class: 'secure' }, h('span', { class: 'lab' }, 'رقم الحساب'), h('span', { class: 'val' }, Icon('lock', 'sm'), ltr('•••• ' + M.bank.last4))) : null]
      : InlineNote({ kind: 'warning', children: 'مفيش حساب بنكي متسجّل لسه — اطلب تسجيله وفريق الحسابات هيكلمك.' }),
    bankPend ? InlineNote({ kind: 'warning', icon: 'clockc', children: h('span', null, 'طلب التعديل (', ltr(bankPend.id), ') مفتوح عند فريق الحسابات — هيكلموك يتأكدوا منك.') }) : null,
    h('div', { class: 'form-acts' }, Button({ icon: 'edit', label: M.hasBank ? 'اطلب تعديل الحساب البنكي' : 'اطلب تسجيل حساب بنكي', attrs: { 'data-pf': 'bank' }, onClick: bankRequest })),
    note('عشان الأمان، الحساب البنكي مش بيتعدّل من هنا — فريق الحسابات بيعدّله بعد ما يتأكد منك بالتليفون.')] });
  const pwBox = h('div');
  const rules = () => h('ul', { class: 'pw-rules', id: 'pf-rules', 'aria-label': 'شروط الباسورد' }, PW_RULES.map(([l, f]) => h('li', { class: f(pf.pw1) ? 'ok' : null }, l)));
  const drawPw = () => keepFocus(() => {
    const fld = (key, id, label, ac) => { const show = !!pf.show[key];
      const inp = h('input', { type: show ? 'text' : 'password', autocomplete: ac, dir: 'ltr', value: pf[key], 'data-fk': id, onInput: (e) => { pf[key] = e.target.value; if (key === 'pw1') { const x = document.getElementById('pf-rules'); if (x) x.replaceWith(rules()); } } });
      const tog = h('button', { type: 'button', class: 'icb', 'aria-label': show ? 'إخفاء الباسورد' : 'إظهار الباسورد', 'aria-pressed': String(show), 'data-fk': id + '-eye', onClick: () => { pf.show[key] = !show; drawPw(); } }, Icon(show ? 'eyeoff' : 'eye', 'sm'));
      return Field({ id, label, req: true, input: inp, extra: tog, err: pf.errs[key] }); };
    fill(pwBox, h('form', { class: 'stack pw-form', novalidate: true, 'aria-label': 'غيّر الباسورد', onSubmit: (e) => { e.preventDefault(); changePw(); } },
      h('input', { type: 'text', autocomplete: 'username', value: M.user, hidden: true, readonly: true, 'aria-hidden': 'true', tabindex: '-1' }),
      fld('pw0', 'pf-pw0', 'الباسورد الحالي', 'current-password'), fld('pw1', 'pf-pw1', 'الباسورد الجديد', 'new-password'), rules(), fld('pw2', 'pf-pw2', 'اكتب الباسورد الجديد تاني', 'new-password'),
      h('div', { class: 'form-acts' }, Button({ type: 'primary', label: 'غيّر الباسورد', attrs: { type: 'submit', 'data-pf': 'pw' } }))));
  });
  function changePw() {
    const e = {};
    if (!pf.pw0) e.pw0 = 'اكتب الباسورد الحالي.';
    const miss = PW_RULES.filter(([, f]) => !f(pf.pw1)).map(([l]) => l);
    if (!pf.pw1) e.pw1 = 'اكتب الباسورد الجديد.'; else if (miss.length) e.pw1 = 'الباسورد لازم يكون: ' + miss.join('، ') + '.'; else if (pf.pw1 === pf.pw0) e.pw1 = 'اختار باسورد مختلف عن الحالي.';
    if (!e.pw1 && pf.pw2 !== pf.pw1) e.pw2 = 'الباسوردين مش زي بعض.';
    pf.errs = e;
    if (Object.keys(e).length) { drawPw(); const f = pwBox.querySelector('[aria-invalid=true]'); if (f) f.focus(); return; }
    API.changePassword(pf.pw0, pf.pw1).then((r) => {
      if (!r.ok) { if (r.status === 401 && r.error !== 'wrong') { toast('الجلسة خلصت — ادخل تاني.', 'error'); logout(); return; }
        pf.errs = r.error === 'wrong' ? { pw0: 'الباسورد الحالي غلط.' } : r.error === 'weak' ? { pw1: 'الباسورد ضعيف — غيّره.' } : r.error === 'locked' ? { pw0: 'الحساب اتقفل شوية بعد محاولات غلط — جرّب بعد ربع ساعة.' } : { pw0: 'ماقدرناش نغيّر الباسورد — جرّب تاني.' };
        drawPw(); const f = pwBox.querySelector('[aria-invalid=true]'); if (f) f.focus(); return; }
      Object.assign(pf, { pw0: '', pw1: '', pw2: '', show: {}, errs: {} }); drawPw(); toast('اتغيّر الباسورد — استخدمه المرة الجاية في الدخول.', 'success'); });
  }
  drawPw();
  const pw = Sec({ title: 'غيّر الباسورد', id: 'pf-pw', body: pwBox });
  // tabs (owner, 22 Dec): each tab shows only its own information; the panels stay built so typed values survive a tab switch
  const TABS_PF = [['id', 'الهوية', [ident]], ['contact', 'التواصل', [contact]], ['mk', 'التصنيع', [mk]], ['bank', 'البنك', [bank]], ['login', 'الدخول', [login, pw]]];
  if (!TABS_PF.some((t) => t[0] === pf.tab)) pf.tab = 'id';
  const panels = {}, tabs = {};
  const pick = (id, focus) => { pf.tab = id; for (const [k] of TABS_PF) { const on = k === id; panels[k].hidden = !on; tabs[k].setAttribute('aria-selected', String(on)); tabs[k].tabIndex = on ? 0 : -1; }
    if (focus) tabs[id].focus(); tabs[id].scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  const nav = h('div', { class: 'pf-nav', role: 'tablist', 'aria-label': 'أقسام بيانات المبتكر',
    onKeydown: (e) => { const ids = TABS_PF.map((t) => t[0]); let i = ids.indexOf(pf.tab);
      if (e.key === 'ArrowLeft') i = (i + 1) % ids.length; else if (e.key === 'ArrowRight') i = (i - 1 + ids.length) % ids.length; else if (e.key === 'Home') i = 0; else if (e.key === 'End') i = ids.length - 1; else return;
      e.preventDefault(); pick(ids[i], true); } },
    TABS_PF.map(([id, l]) => (tabs[id] = h('button', { type: 'button', role: 'tab', class: 'pf-nav-b', id: 'pft-' + id, 'aria-controls': 'pfp-' + id, 'aria-selected': String(pf.tab === id), tabindex: pf.tab === id ? '0' : '-1', 'data-fk': 'pfn-' + id, onClick: () => pick(id) }, l))));
  const body = h('div', { class: 'pf-panels' }, TABS_PF.map(([id, , secs]) => (panels[id] = h('div', { class: 'pf-panel' + (secs.length > 1 ? ' pf-panel-2' : ''), role: 'tabpanel', id: 'pfp-' + id, 'aria-labelledby': 'pft-' + id, hidden: pf.tab !== id }, secs))));
  return h('div', { class: 'panel pf-page' }, PageHead('بيانات المبتكر', 'بياناتك على إبتكر — والتعديل عن طريق فريق متابعة المبتكرين.'), hero, nav, body);
}


  const t0 = location.hash.slice(1); S.tab = TABS.some((x) => x.id === t0) ? t0 : 'overview'; setHash(S.tab); renderApp();
  window.scrollTo(0, 0); const pt = document.getElementById('page-title'); if (pt) pt.focus({ preventScroll: true });
  return { S, DATA, go, renderApp, refresh, logout };
  }
  window.IBPortalV2 = { start };
})();
