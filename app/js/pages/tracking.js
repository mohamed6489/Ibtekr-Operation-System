/* «التتبع» — the orders page's third tab (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 3, decisions 1, 2,
   7, 8). Not a block: the orders page (block 29, in its shadow root) gives the tab a <slot name="trk">, and this file draws the tab in a light
   child of the page's host — so the kit's cards, «تخصيص التقارير», the table's search / filter / columns all work here as on any page.
     · the cards (IBTracking.CARDS): كل الشحنات · مستني المندوب · في الطريق · خرجت للتوصيل · متأخر / مشكلة · اتسلّمت الأسبوع ده ·
       مرتجع · ضاعت / اتلغت — a click filters the table (a second click shows all again); hidden / ordered in «تخصيص التقارير»
     · the table: the order (opens its popup) · the customer (name only) · the company (its logo) · the tracking number (its link from the
       company's card) · the stage (its shown name from «مراحل الشحن», else the company's own word) · since when · the company's word
     · finished shipments stay to the end of their week (IBTracking.keep), then go.
     · decision 24: ⋮ «حوّله لمكتمل» / «حوّله لملغي (…)» by the stage; an order in a final status leaves the tab.
     · task 4: a manual company's row has ⋮ «غيّر المرحلة» (orders.status = F) and, delivered, «سجّل فلوس الشحنة» (accounts.add = F —
       IBShipManual in ship-manual.js); a Bosta row has none (its stage comes from Bosta).
   IBTrackView.mount(host)  makes / returns the slotted child;  IBTrackView.render()  draws it (the orders page calls it on the tab). */
(function () {
  'use strict';
  const U = () => window.IBUI; const K = () => window.IBKit; const T = () => window.IBTracking; const S = () => window.IBShipping;
  const h = (...a) => U().h(...a);
  const KEY = 'orders:trk';
  let el = null; let card = 'all'; let shipAsked = false;
  const HEAD = ['الأوردر', 'العميل', 'شركة الشحن', 'رقم التتبع', 'المرحلة', 'في المرحلة دي', 'كلمة الشركة'];

  function mount(host) {
    if (el && el.isConnected) return el;
    if (!host) return null;
    el = document.createElement('div'); el.className = 'trk-root'; el.setAttribute('slot', 'trk'); el.setAttribute('dir', 'rtl'); el.setAttribute('data-trk', ''); el.hidden = true;
    host.appendChild(el); return el;
  }
  const stageLabel = (r) => (r.stage ? (S() ? S().stageName(r.stage) : r.stage) : (r.carrier_state || '—'));
  const TONE = { label: 'neutral', waiting: 'neutral', picked: 'info', transit: 'info', out: 'info', delivered: 'success', failed: 'orange', returning: 'gold', returned: 'neutral', damaged: 'error', lost: 'error', cancelled: 'neutral' };
  const companyOf = (r) => { const c = S() ? S().get(r.company) : null; return c || { id: r.company, name: r.company === 'bosta' ? 'بوسطة' : r.company, logo: '' }; };
  const linkOf = (r) => r.link || (S() ? S().linkOf(r.company, r.tracking) : '');
  const stageTag = (r) => { const t = K().Tag(r.stage ? (TONE[r.stage] || 'neutral') : 'orange', stageLabel(r)); t.classList.add('trk-tag'); return t; };
  const openOrder = (id) => { const O = window.OrdersApp; if (O && O.details) O.details(String(id)); };

  function cardEl(def, n, on) {
    const tile = U().KpiTile({ label: def.label, value: K().n0(n), note: def.note });
    tile.classList.add('trk-card'); if (on) tile.classList.add('on'); if (def.off) tile.setAttribute('data-pn-off', ''); // decision 26
    tile.setAttribute('data-trk-card', def.id); tile.setAttribute('role', 'button'); tile.setAttribute('tabindex', '0'); tile.setAttribute('aria-pressed', on ? 'true' : 'false');
    const pick = () => { card = card === def.id ? 'all' : def.id; render(); };
    tile.addEventListener('click', pick);
    tile.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    return tile;
  }
  function row(r, now) {
    const o = T().nameOf(r.order_id); const c = companyOf(r); const link = linkOf(r); const days = T().daysIn(r, now);
    const stuck = T().stuck(r, now);
    const td = (l, ...kids) => h('td', { 'data-l': l }, ...kids); // the column's name on each cell: the table is a stack of cards under 1024px
    return h('tr', { 'data-trk-row': r.order_id, class: stuck || r.stage === 'failed' ? 'trk-problem' : null },
      td(HEAD[0], h('button', { type: 'button', class: 'trk-order', 'data-trk-order': r.order_id, onClick: () => openOrder(r.order_id) }, h('bdi', null, 'IB-' + r.order_id)),
        h('span', { class: 'trk-mstage' }, stageTag(r))), // the card's head on a tablet / phone says the stage (its own cell hides there)
      td(HEAD[1], o && o.name ? o.name : '—'),
      td(HEAD[2], h('span', { class: 'trk-co' }, c.logo ? h('img', { src: c.logo, alt: '', width: 20, height: 20 }) : null, c.name),
        r.note ? h('span', { class: 't-small trk-note', 'data-trk-note': '' }, r.note) : null),
      td(HEAD[3], r.tracking ? (link ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer', class: 'trk-link', 'data-trk-link': '' }, h('bdi', null, r.tracking)) : h('bdi', null, r.tracking)) : '—'),
      h('td', { 'data-l': HEAD[4], class: 'trk-stage-cell' }, stageTag(r), T().waitsBack(r) ? h('span', { class: 'tg tg-neutral trk-cancelled', 'data-trk-cancelled': '' }, 'الأوردر ملغي') : null, r.money ? h('span', { class: 't-small trk-money', 'data-trk-money': '' }, ' · فلوسها اتسجّلت') : moneyDue(r, c)),
      td(HEAD[5], h('span', { class: stuck ? 'trk-stuck' : '' }, T().sinceText(days)), stuck ? h('span', { class: 'tg tg-orange trk-stuck-tag', 'data-trk-stuck': '' }, 'واقفة') : null),
      td(HEAD[6], r.carrier_state ? h('bdi', null, r.carrier_state) : '—'),
      h('td', { class: 'act-col', 'data-l': '' }, actions(r, c)));
  }
  // task 4 (decisions 10, 11): a manual company's shipment — its stage by a member, its money once it is delivered (Bosta's are Bosta's)
  // decision 18: every row has ⋮ — the order's popup, the tracking number copied, its page on the company's site
  function actions(r, c) {
    const M = window.IBShipManual; const link = linkOf(r);
    const items = [{ label: 'افتح الأوردر', icon: 'eye', run: () => openOrder(r.order_id) }, statusItem(r)];
    items.push({ label: 'سجل الشحنة', icon: 'clock', run: () => history(r.order_id) });
    if (r.tracking) items.push({ label: 'انسخ رقم التتبع', icon: 'copy', run: () => copy(r.tracking) });
    if (link) items.push({ label: 'افتح التتبع عند ' + c.name, icon: 'external', run: () => { const a = document.createElement('a'); a.href = link; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click(); } });
    if (M && c.kind !== 'api' && r.company !== 'bosta') {
      if (M.canShip()) items.push({ label: 'غيّر المرحلة', icon: 'edit', run: () => M.stage(r.order_id) });
      if (r.stage === 'delivered' && !r.money && M.canMoney()) items.push({ label: 'سجّل فلوس الشحنة', icon: 'wallet', run: () => M.money(r.order_id) });
    }
    return K().RowMenu(items, 'إجراءات الشحنة');
  }
  // decision 24 (Safwat 14 Dec): the order's status from the row, by the shipment's stage (IBTracking.nextStatus) — the orders page's own
  // flow (OrdersApp.setStatus: «قيّم العميل» for مكتمل, the reason for ملغي); once it is set the row leaves the tab (IBTracking.list).
  const perm = (k) => quiet(() => window.IBDirectory.perm(k));
  const toast = (t, kind) => quiet(() => K().toast(t, kind));
  function statusItem(r) {
    const n = T().nextStatus(r.stage);
    const item = { label: n.label, icon: n.general ? 'edit' : n.to === 'مكتمل' ? 'check' : 'close' };
    // decision 25: the order is cancelled already — the row waits for the return to arrive, then leaves
    if (T().waitsBack(r)) return { label: 'الأوردر ملغي', icon: 'close', locked: true, hint: 'مستني المرتجع يوصل — وبعدها بيتشال من هنا' };
    if (n.locked) return Object.assign(item, { locked: true, hint: n.hint });
    if (perm('orders.status') !== 'F') return Object.assign(item, { locked: true, hint: 'محتاج صلاحية «تغيير الحالة» في الأوردرات' });
    item.run = () => (n.general ? pickStatus(r.order_id) : setOrder(r.order_id, n.to));
    return item;
  }
  // decision 26: a damaged shipment — any of the order's statuses (the orders page's own list, its shown names), then its own popup
  function pickStatus(id) {
    const O = window.OrdersApp; const o = O && O.get ? quiet(() => O.get(String(id))) : null;
    if (!o || !O.statuses) { toast('الأوردر IB-' + id + ' مش في صفحة الأوردرات — افتحه منها', 'error'); return; }
    const now = o.stc || o.st; const label = (v) => quiet(() => window.IBSettings.statusLabel('order', v)) || v;
    const opts = O.statuses().filter((v) => v !== now).map((v) => ({ value: v, label: label(v) }));
    let pick = ''; let m = null;
    const sel = U().Select({ id: 'trk-st', label: 'الحالة الجديدة', options: opts, value: '', onChange: (v) => { pick = v; ok.disabled = !v; } });
    const ok = U().Button({ type: 'primary', label: 'كمّل', attrs: { 'data-trk-st-ok': '' }, onClick: () => { const v = pick; m.close(); if (v) setOrder(id, v); } });
    ok.disabled = true;
    m = U().Modal({ title: 'حالة الأوردر IB-' + id + ' — الشحنة تالفة',
      body: [h('p', { class: 't-small help', style: 'margin:0 0 12px' }, 'الحالة دلوقتي «' + label(now) + '». اختار الحالة حسب اللي حصل — التالف ممكن يرجع للمبتكر.'), sel],
      footer: [U().Button({ type: 'text', label: 'إلغاء', onClick: () => m.close() }), ok] });
    m.el.setAttribute('data-trk-status-modal', String(id));
  }
  function setOrder(id, to) {
    const O = window.OrdersApp;
    if (!O || !O.setStatus) { toast('صفحة الأوردرات لسه بتحمّل — جرّب كمان شوية', 'error'); return; }
    const res = O.setStatus(String(id), to, (ok) => { if (ok) toast('الأوردر IB-' + id + ' بقى «' + to + '»' + (T().closed(id) ? ' — اتشال من التتبع' : '')); setTimeout(render, 0); });
    if (res === true) return;
    if (res === 'archived') toast('الأوردر IB-' + id + ' في الأرشيف — طلّعه الأول', 'error');
    else if (res === 'nothing') { toast('الأوردر IB-' + id + ' حالته «' + to + '» أصلًا'); render(); }
    else toast('الأوردر IB-' + id + ' مش في صفحة الأوردرات — افتحه منها', 'error');
  }
  // decision 19: a delivered manual shipment whose money is not recorded says so — a click opens the money popup (accounts.add = F)
  function moneyDue(r, c) {
    const M = window.IBShipManual;
    if (r.stage !== 'delivered' || r.money || c.kind === 'api' || r.company === 'bosta' || !M) return null;
    return M.canMoney() ? h('button', { type: 'button', class: 'tg tg-gold trk-due', 'data-trk-due': r.order_id, onClick: () => M.money(r.order_id) }, 'فلوسها لسه — سجّلها')
      : h('span', { class: 'tg tg-gold trk-due', 'data-trk-due': r.order_id }, 'فلوسها لسه');
  }
  // decision 20: «سجل الشحنة» — the shipment's stages one under another, the newest on top: the stage (its shown name, else the company's
  // word), the company's word under it, the day and time (Cairo), where it came from (بوسطة · عضو by name · اتفتحت الشحنة), and how long
  // it stayed there. Opened from ⋮ here and from the order's popup (IBTrackView.history).
  const cairoAt = (iso) => { const d = new Date(iso); if (Number.isNaN(d.getTime())) return '—';
    return quiet(() => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true }).format(d)) || d.toISOString().slice(0, 16).replace('T', ' '); };
  const DAY = 86400000;
  const stayed = (ms) => { const d = Math.floor(ms / DAY); if (d >= 1) return d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? d + ' أيام' : d + ' يوم';
    const hrs = Math.floor(ms / 3600000); if (hrs >= 1) return hrs === 1 ? 'ساعة' : hrs === 2 ? 'ساعتين' : hrs <= 10 ? hrs + ' ساعات' : hrs + ' ساعة'; return 'أقل من ساعة'; };
  function whoOf(step) {
    if (step.source !== 'member') return T().SOURCES[step.source] || '';
    const m = step.by ? quiet(() => (window.IBKit.store.members || []).find((x) => x.uid === step.by)) : null;
    return m && m.name ? m.name : T().SOURCES.member;
  }
  function historyBody(r, res) {
    const c = companyOf(r); const now = Date.now();
    const head = h('div', { class: 'trk-hist-head' }, h('span', { class: 'trk-co' }, c.logo ? h('img', { src: c.logo, alt: '', width: 20, height: 20 }) : null, c.name),
      r.tracking ? h('bdi', { class: 't-small' }, r.tracking) : null, stageTag(r));
    if (!res.ok) return [head, K().Empty('معرفناش نجيب سجل الشحنة', 'جرّب تاني بعد شوية.')];
    const list = res.steps.length ? res.steps : [{ stage: r.stage, word: r.carrier_state, source: 'open', by: null, at: r.stage_at || r.started_at }];
    const items = list.map((s, i) => {
      const next = list[i + 1]; const end = next ? Date.parse(next.at) : now; const last = i === list.length - 1;
      const label = s.stage ? (S() ? S().stageName(s.stage) : s.stage) : (s.word || '—');
      return h('li', { class: 'trk-hist-step' + (last ? ' now' : ''), 'data-trk-step': s.stage || 'word' },
        h('span', { class: 'trk-hist-dot tone-' + (s.stage ? (TONE[s.stage] || 'neutral') : 'orange'), 'aria-hidden': 'true' }),
        h('div', { class: 'trk-hist-main' },
          h('div', { class: 'trk-hist-top' }, h('b', null, label), last ? h('span', { class: 'tg tg-gold', 'data-trk-now': '' }, 'دلوقتي') : null),
          s.stage && s.word ? h('bdi', { class: 't-small trk-hist-word' }, s.word) : null,
          h('div', { class: 't-small trk-hist-meta' }, h('span', null, cairoAt(s.at)), h('span', { 'data-trk-who': '' }, whoOf(s)),
            h('span', null, (last ? 'بقالها ' : 'فضلت ') + stayed(Math.max(0, end - Date.parse(s.at)))))));
    }).reverse();
    return [head, h('ol', { class: 'trk-hist', 'data-trk-hist': r.order_id }, items),
      h('p', { class: 't-small help' }, r.company === 'bosta' ? 'بوسطة بتحدّث المرحلة كل 30 دقيقة وأول ما تبلّغ.' : 'المرحلة بتتغيّر من ⋮ «غيّر المرحلة».')];
  }
  // opts.back (from the order's popup, which closes first — its layer sits above the kit's): «رجوع للأوردر» opens it again
  async function history(orderId, opts = {}) {
    const r = T() && T().of(orderId); if (!r) { quiet(() => K().toast('الأوردر ده مالوش شحنة في التتبع')); return null; }
    let m = null;
    const foot = [opts.back ? U().Button({ type: 'default', label: 'رجوع للأوردر', attrs: { 'data-trk-back': '' }, onClick: () => { m.close(); openOrder(r.order_id); } }) : null,
      U().Button({ type: 'text', label: 'إغلاق', onClick: () => m.close() })].filter(Boolean);
    m = U().Modal({ title: 'سجل الشحنة — IB-' + r.order_id, body: [K().Empty('بنحمّل سجل الشحنة…', 'لحظة واحدة')], footer: foot });
    m.el.classList.add('trk-hist-modal'); m.el.setAttribute('data-trk-hist-modal', r.order_id);
    const res = await T().history(r.order_id);
    if (m.el.isConnected) m.setBody(...historyBody(r, res));
    return m;
  }
  function copy(text) {
    const done = () => quiet(() => K().toast('اتنسخ رقم التتبع'));
    const nav = navigator.clipboard;
    if (nav && nav.writeText) nav.writeText(String(text)).then(done, () => quiet(() => K().toast('مقدرناش ننسخ — الرقم ' + text)));
  }
  function body() {
    const now = Date.now(); const all = T().sorted(T().list(), now); const n = T().counts(all, now);
    const shown = card === 'all' ? all : all.filter((r) => T().cardsOf(r, now).includes(card));
    const cards = h('div', { class: 'cards trk-cards' }, T().CARDS.map((d) => cardEl(d, n[d.id] || 0, card === d.id && d.id !== 'all')));
    const table = h('table', { class: 'tbl' }, h('thead', null, h('tr', null, HEAD.map((x) => h('th', null, x)), h('th', { class: 'act-col', 'aria-label': 'إجراءات' }, ''))), h('tbody', null, shown.map((r) => row(r, now))));
    const def = T().CARDS.find((d) => d.id === card) || T().CARDS[0];
    const empty = all.length ? 'مفيش شحنات في «' + def.label + '»' : 'مفيش شحنات للعملاء دلوقتي';
    const sec = K().TableSection({ title: 'الشحنات', noun: ['شحنة', 'الشحنات'], count: [shown.length, all.length], when: card === 'all' ? null : def.label,
      actions: card === 'all' ? null : [U().Button({ type: 'text', size: 'sm', label: 'كل الشحنات', attrs: { 'data-trk-all': '' }, onClick: () => { card = 'all'; render(); } })],
      body: shown.length ? h('div', { class: 'scroll-x' }, table) : K().Empty(empty, all.length ? 'اختار كارت تاني أو «كل الشحنات».' : 'أول ما أوردر ياخد بوليصة بوسطة أو شحنة يدوية بيظهر هنا بمرحلته.') });
    return [cards, sec];
  }
  function render() {
    if (!el || el.hidden || !T()) return;
    const st = T().state(); if (st === 'idle') { T().ensure(); }
    if (S() && !S().ready() && !shipAsked) { shipAsked = true; S().load(); } // the companies' names, logos and links (ib:shipping redraws)
    const head = h('div', { class: 'toolbar trk-head' }, h('p', { class: 't-small help' }, 'الشحنات للعملاء بمراحلها — من بوسطة كل 30 دقيقة (وأول ما بوسطة تبلّغ) ومن الشحن اليدوي. اللي خلصت بتفضل لحد آخر الأسبوع، والأوردر اللي بقى مكتمل أو استرجاع أو فشل بيتشال على طول، والملغي بيفضل لحد ما المرتجع يوصل.'),
      h('div', { class: 'trk-acts' },
        // «شحن مع…» was here (decision 19) — Safwat 14 Dec: off the tab; it opens from an order's ⋮ and the orders' selection bar
        K().PanelButton ? K().PanelButton(KEY, 'الأوردرات — التتبع', () => el, render) : null));
    const kids = st === 'ready' ? body() : st === 'error' ? [K().Empty('معرفناش نحمّل الشحنات', 'جرّب تاني بعد شوية.', U().Button({ type: 'default', label: 'إعادة المحاولة', onClick: () => { T().load(); } }))] : [K().Empty('بنحمّل الشحنات…', 'لحظة واحدة')];
    el.replaceChildren(head, ...kids);
    if (st === 'ready') setTimeout(() => { if (!el || el.hidden) return; quiet(() => K().sweepColumns(el)); quiet(() => K().applyPanelPrefs(KEY, el)); }, 0);
  }
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  function show(on) { if (!el) return; const was = el.hidden; el.hidden = !on; if (on && was) render(); }

  document.addEventListener('ib:tracking', () => render());
  document.addEventListener('ib:shipping', () => render());
  document.addEventListener('ib:orders', () => render()); // decision 24: an order that became final leaves the tab
  document.addEventListener('ib:settings', () => render());

  window.IBTrackView = { mount, render, show, history, card: () => card, setCard: (id) => { card = id || 'all'; render(); } };
})();
