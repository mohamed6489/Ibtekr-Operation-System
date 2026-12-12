/* «التتبع» — the orders page's third tab (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 3, decisions 1, 2,
   7, 8). Not a block: the orders page (block 29, in its shadow root) gives the tab a <slot name="trk">, and this file draws the tab in a light
   child of the page's host — so the kit's cards, «تخصيص التقارير», the table's search / filter / columns all work here as on any page.
     · the cards (IBTracking.CARDS): كل الشحنات · مستني المندوب · في الطريق · خرجت للتوصيل · متأخر / مشكلة · اتسلّمت الأسبوع ده ·
       مرتجع · ضاعت / اتلغت — a click filters the table (a second click shows all again); hidden / ordered in «تخصيص التقارير»
     · the table: the order (opens its popup) · the customer (name only) · the company (its logo) · the tracking number (its link from the
       company's card) · the stage (its shown name from «مراحل الشحن», else the company's own word) · since when · the company's word
     · finished shipments stay to the end of their week (IBTracking.keep), then go.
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
  const TONE = { label: 'neutral', waiting: 'neutral', picked: 'info', transit: 'info', out: 'info', delivered: 'success', failed: 'orange', returning: 'gold', returned: 'neutral', lost: 'error', cancelled: 'neutral' };
  const companyOf = (r) => { const c = S() ? S().get(r.company) : null; return c || { id: r.company, name: r.company === 'bosta' ? 'بوسطة' : r.company, logo: '' }; };
  const linkOf = (r) => r.link || (S() ? S().linkOf(r.company, r.tracking) : '');
  const stageTag = (r) => { const t = K().Tag(r.stage ? (TONE[r.stage] || 'neutral') : 'orange', stageLabel(r)); t.classList.add('trk-tag'); return t; };
  const openOrder = (id) => { const O = window.OrdersApp; if (O && O.details) O.details(String(id)); };

  function cardEl(def, n, on) {
    const tile = U().KpiTile({ label: def.label, value: K().n0(n), note: def.note });
    tile.classList.add('trk-card'); if (on) tile.classList.add('on');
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
      h('td', { 'data-l': HEAD[4], class: 'trk-stage-cell' }, stageTag(r), r.money ? h('span', { class: 't-small trk-money', 'data-trk-money': '' }, ' · فلوسها اتسجّلت') : moneyDue(r, c)),
      td(HEAD[5], h('span', { class: stuck ? 'trk-stuck' : '' }, T().sinceText(days)), stuck ? h('span', { class: 'tg tg-orange trk-stuck-tag', 'data-trk-stuck': '' }, 'واقفة') : null),
      td(HEAD[6], r.carrier_state ? h('bdi', null, r.carrier_state) : '—'),
      h('td', { class: 'act-col', 'data-l': '' }, actions(r, c)));
  }
  // task 4 (decisions 10, 11): a manual company's shipment — its stage by a member, its money once it is delivered (Bosta's are Bosta's)
  // decision 18: every row has ⋮ — the order's popup, the tracking number copied, its page on the company's site
  function actions(r, c) {
    const M = window.IBShipManual; const link = linkOf(r);
    const items = [{ label: 'افتح الأوردر', icon: 'eye', run: () => openOrder(r.order_id) }];
    if (r.tracking) items.push({ label: 'انسخ رقم التتبع', icon: 'copy', run: () => copy(r.tracking) });
    if (link) items.push({ label: 'افتح التتبع عند ' + c.name, icon: 'external', run: () => { const a = document.createElement('a'); a.href = link; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click(); } });
    if (M && c.kind !== 'api' && r.company !== 'bosta') {
      if (M.canShip()) items.push({ label: 'غيّر المرحلة', icon: 'edit', run: () => M.stage(r.order_id) });
      if (r.stage === 'delivered' && !r.money && M.canMoney()) items.push({ label: 'سجّل فلوس الشحنة', icon: 'wallet', run: () => M.money(r.order_id) });
    }
    return K().RowMenu(items, 'إجراءات الشحنة');
  }
  // decision 19: a delivered manual shipment whose money is not recorded says so — a click opens the money popup (accounts.add = F)
  function moneyDue(r, c) {
    const M = window.IBShipManual;
    if (r.stage !== 'delivered' || r.money || c.kind === 'api' || r.company === 'bosta' || !M) return null;
    return M.canMoney() ? h('button', { type: 'button', class: 'tg tg-gold trk-due', 'data-trk-due': r.order_id, onClick: () => M.money(r.order_id) }, 'فلوسها لسه — سجّلها')
      : h('span', { class: 'tg tg-gold trk-due', 'data-trk-due': r.order_id }, 'فلوسها لسه');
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
    const head = h('div', { class: 'toolbar trk-head' }, h('p', { class: 't-small help' }, 'الشحنات للعملاء بمراحلها — من بوسطة كل 30 دقيقة (وأول ما بوسطة تبلّغ) ومن الشحن اليدوي. اللي خلصت بتفضل لحد آخر الأسبوع.'),
      h('div', { class: 'trk-acts' },
        window.IBShipManual && window.IBShipManual.canShip() ? U().Button({ type: 'default', size: 'sm', icon: 'truck', label: 'شحن مع…', attrs: { 'data-trk-ship': '' }, onClick: () => window.IBShipManual.open([]) }) : null,
        K().PanelButton ? K().PanelButton(KEY, 'الأوردرات — التتبع', () => el, render) : null));
    const kids = st === 'ready' ? body() : st === 'error' ? [K().Empty('معرفناش نحمّل الشحنات', 'جرّب تاني بعد شوية.', U().Button({ type: 'default', label: 'إعادة المحاولة', onClick: () => { T().load(); } }))] : [K().Empty('بنحمّل الشحنات…', 'لحظة واحدة')];
    el.replaceChildren(head, ...kids);
    if (st === 'ready') setTimeout(() => { if (!el || el.hidden) return; quiet(() => K().sweepColumns(el)); quiet(() => K().applyPanelPrefs(KEY, el)); }, 0);
  }
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  function show(on) { if (!el) return; const was = el.hidden; el.hidden = !on; if (on && was) render(); }

  document.addEventListener('ib:tracking', () => render());
  document.addEventListener('ib:shipping', () => render());
  document.addEventListener('ib:settings', () => render());

  window.IBTrackView = { mount, render, show, card: () => card, setCard: (id) => { card = id || 'all'; render(); } };
})();
