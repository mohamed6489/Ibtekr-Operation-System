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
     · Safwat 15 Dec (decisions 29–32): «في المرحلة دي» = the days and the day itself; ⋮ «الغي الشحنة على بوسطة» (before the courier
       takes it) and «حوّله لقيد الشحن» (the order still before it — an order gathered in the warehouse the pull leaves); a checkbox on
       each row and the kit's selection bar: the orders' status (مكتمل / ملغي / قيد الشحن — one by one, each its own popup), Bosta's
       waybills, stopping Bosta shipments, the stage of the manual companies' shipments.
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
  // 0268: the maker of a part, and how the customer pays a maker's courier (decisions 9–11)
  const makerName = (id) => { const V = window.IBVendors; const v = V && V.store && V.store.get ? quiet(() => V.store.get(String(id))) : null; return (v && v.name) || 'مبتكر'; };
  const payText = (r) => { const p = (T().PAYS || []).find((x) => x.id === r.pay); const a = Number(r.pay_amount) || 0;
    return (p ? p.label : r.pay) + (a > 0 ? ' — ' + a.toLocaleString('en-US') + ' ج.م' : ''); };

  function cardEl(def, n, on) {
    const tile = U().KpiTile({ label: def.label, value: K().n0(n), note: def.note });
    tile.classList.add('trk-card'); if (on) tile.classList.add('on'); if (def.off) tile.setAttribute('data-pn-off', ''); // decision 27
    tile.setAttribute('data-trk-card', def.id); tile.setAttribute('role', 'button'); tile.setAttribute('tabindex', '0'); tile.setAttribute('aria-pressed', on ? 'true' : 'false');
    const pick = () => { card = card === def.id ? 'all' : def.id; render(); };
    tile.addEventListener('click', pick);
    tile.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    return tile;
  }
  function row(r, now, B) {
    const o = T().nameOf(r.order_id); const c = companyOf(r); const link = linkOf(r); const days = T().daysIn(r, now);
    const stuck = T().stuck(r, now); const rv = T().reviewOf ? T().reviewOf(r) : null;
    const td = (l, ...kids) => h('td', { 'data-l': l }, ...kids); // the column's name on each cell: the table is a stack of cards under 1024px
    const day = T().stageDay(r);
    // 0268 (ship-money-pickup ب1): a maker's part of a group order is its own row (key «order~maker») with the maker's name under the number
    const part = r.vendor_id ? makerName(r.vendor_id) : '';
    return h('tr', { 'data-trk-row': r.key || r.order_id, class: stuck || r.stage === 'failed' || rv ? 'trk-problem' : null },
      h('td', { class: 'sel-col', 'data-l': '' }, B.box(r.key || r.order_id, 'IB-' + r.order_id + (part ? ' — ' + part : ''))),
      td(HEAD[0], h('button', { type: 'button', class: 'trk-order', 'data-trk-order': r.order_id, onClick: () => openOrder(r.order_id) }, h('bdi', null, 'IB-' + r.order_id)),
        r.vendor_id ? h('span', { class: 'tg tg-neutral trk-part', 'data-trk-part': r.vendor_id, title: 'الأوردر جماعي — دي شحنة المبتكر ده بمنتجاته بس' }, 'منتجات ' + (part || 'مبتكر')) : null,
        h('span', { class: 'trk-mstage' }, stageTag(r))), // the card's head on a tablet / phone says the stage (its own cell hides there)
      td(HEAD[1], o && o.name ? o.name : '—'),
      td(HEAD[2], h('span', { class: 'trk-co' }, c.logo ? h('img', { src: c.logo, alt: '', width: 20, height: 20 }) : null, c.name),
        r.pay ? h('span', { class: 't-small trk-pay', 'data-trk-pay': r.pay }, payText(r)) : null,
        r.note ? h('span', { class: 't-small trk-note', 'data-trk-note': '' }, r.note) : null),
      td(HEAD[3], r.tracking ? (link ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer', class: 'trk-link', 'data-trk-link': '' }, h('bdi', null, r.tracking)) : h('bdi', null, r.tracking)) : '—'),
      h('td', { 'data-l': HEAD[4], class: 'trk-stage-cell' }, stageTag(r), T().waitsBack(r) ? h('span', { class: 'tg tg-gold trk-cancelled', 'data-trk-cancelled': '', title: 'الأوردر اتلغى بعد ما الشحنة طلعت مع المندوب — راجعة لينا، وبتتشال من هنا أول ما توصل' }, 'مرتجع') : null,
        rv ? h('span', { class: 'tg tg-error trk-review', 'data-trk-review': rv.code }, 'محتاج مراجعة') : null,
        rv ? h('span', { class: 't-small trk-review-why', 'data-trk-review-why': '' }, reviewText(rv, r)) : null,
        T().shipDue(r) ? h('span', { class: 'tg tg-gold trk-shipdue', 'data-trk-shipdue': '', title: 'المندوب استلم الشحنة والأوردر لسه قبل «قيد الشحن» — بيتحوّل لوحده مع السحب الجاي، إلا الأوردر المتجمّع في المخزن (حوّله من ⋮)' }, 'لسه مش قيد الشحن') : null, r.money ? h('span', { class: 't-small trk-money', 'data-trk-money': '' }, ' · فلوسها اتسجّلت') : moneyDue(r, c)),
      td(HEAD[5], h('span', { class: stuck ? 'trk-stuck' : '' }, T().sinceText(days)), day ? h('span', { class: 't-small trk-day', 'data-trk-day': '' }, day) : null, stuck ? h('span', { class: 'tg tg-orange trk-stuck-tag', 'data-trk-stuck': '' }, 'واقفة') : null),
      td(HEAD[6], r.carrier_state ? h('bdi', null, r.carrier_state) : '—'),
      h('td', { class: 'act-col', 'data-l': '' }, actions(r, c)));
  }
  // task 4 (decisions 10, 11): a manual company's shipment — its stage by a member, its money once it is delivered (Bosta's are Bosta's)
  // decision 18: every row has ⋮ — the order's popup, the tracking number copied, its page on the company's site
  function actions(r, c) {
    const M = window.IBShipManual; const link = linkOf(r);
    const items = [{ label: 'افتح الأوردر', icon: 'eye', run: () => openOrder(r.order_id) }];
    const quick = statusItem(r); if (quick) items.push(quick);
    // decision 36 / 0275 (Safwat 20 Dec — «مش كل الحالات موجودة هنا»): any of the order's statuses, on every row (the member decides
    // what happened) — the stage's own shortcut above it when there is one
    if (!T().nextStatus(r.stage).general) items.push(perm('orders.status') === 'F' ? { label: 'غيّر حالة الأوردر', icon: 'edit', run: () => pickStatus(r.order_id, T().reviewOf && T().reviewOf(r) ? 'محتاج مراجعة' : '') } : { label: 'غيّر حالة الأوردر', icon: 'edit', locked: true, hint: 'محتاج صلاحية «تغيير الحالة» في الأوردرات' });
    items.push({ label: 'سجل الشحنة', icon: 'clock', run: () => history(r.order_id, { vendor: r.vendor_id }) });
    if (r.tracking) items.push({ label: 'انسخ رقم التتبع', icon: 'copy', run: () => copy(r.tracking) });
    if (link) items.push({ label: 'افتح التتبع عند ' + c.name, icon: 'external', run: () => { const a = document.createElement('a'); a.href = link; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click(); } });
    const may = perm('orders.status') === 'F';
    if (T().shipDue(r)) items.push(may ? { label: 'حوّله لقيد الشحن', icon: 'truck', run: () => setOrder(r.order_id, 'قيد الشحن') } : { label: 'حوّله لقيد الشحن', icon: 'truck', locked: true, hint: 'محتاج صلاحية «تغيير الحالة» في الأوردرات' });
    if (T().canTerminate(r)) items.push(may ? { label: 'الغي الشحنة على بوسطة', icon: 'close', run: () => stopAsk([r.order_id]) } : { label: 'الغي الشحنة على بوسطة', icon: 'close', locked: true, hint: 'محتاج صلاحية «تغيير الحالة» في الأوردرات' });
    if (M && c.kind !== 'api' && r.company !== 'bosta') {
      if (M.canShip()) items.push({ label: 'غيّر المرحلة', icon: 'edit', run: () => M.stage(r.order_id, null, r.vendor_id) });
      if (r.stage === 'delivered' && !r.money && r.company !== 'maker' && M.canMoney()) items.push({ label: 'سجّل فلوس الشحنة', icon: 'wallet', run: () => M.money(r.order_id) });
    }
    return K().RowMenu(items, 'إجراءات الشحنة');
  }
  // decision 24 (Safwat 14 Dec): the order's status from the row, by the shipment's stage (IBTracking.nextStatus) — the orders page's own
  // flow (OrdersApp.setStatus: «قيّم العميل» for مكتمل, the reason for ملغي); once it is set the row leaves the tab (IBTracking.list).
  const perm = (k) => quiet(() => window.IBDirectory.perm(k));
  const toast = (t, kind) => quiet(() => K().toast(t, kind));
  // decision 36: why the row needs a look, in words — and what to do
  const orderLabel = (v) => quiet(() => window.IBSettings.statusLabel('order', v)) || v;
  function reviewText(rv, r) {
    const st = '«' + orderLabel(rv.status) + '»'; const sg = '«' + stageLabel(r) + '»';
    const why = rv.code === 'final_open' ? 'الأوردر ' + st + ' والشحنة لسه ' + sg
      : rv.code === 'ship_ended' ? 'الأوردر ' + st + ' والشحنة ' + sg
        : rv.code === 'ship_early' ? 'الأوردر ' + st + ' والمندوب لسه ماستلمش الشحنة'
          : 'الأوردر ' + st + ' والشحنة لسه شغّالة';
    return why + ' — صلّح حالة الأوردر أو اقفل الشحنة من ⋮';
  }
  function statusItem(r) {
    const n = T().nextStatus(r.stage);
    const item = { label: n.label, icon: n.general ? 'edit' : n.to === 'مكتمل' ? 'check' : 'close' };
    // decisions 26 / 36: the order is cancelled and its shipment went out — it is coming back; the row stays till it arrives (it says
    // «مرتجع»). 0275 (Safwat 20 Dec — «السطر اللي عليه قفل ده ملوش لازمة»): no locked shortcut for a stage that has none — «غيّر حالة
    // الأوردر» under it takes any status
    if (T().waitsBack(r) || n.locked) return null;
    if (perm('orders.status') !== 'F') return Object.assign(item, { locked: true, hint: 'محتاج صلاحية «تغيير الحالة» في الأوردرات' });
    item.run = () => (n.general ? pickStatus(r.order_id) : setOrder(r.order_id, n.to));
    return item;
  }
  // decision 27: a damaged shipment — any of the order's statuses (the orders page's own list, its shown names), then its own popup
  function pickStatus(id, why) {
    const O = window.OrdersApp; const o = O && O.get ? quiet(() => O.get(String(id))) : null;
    if (!o || !O.statuses) { toast('الأوردر IB-' + id + ' مش في صفحة الأوردرات — افتحه منها', 'error'); return; }
    const now = o.stc || o.st; const label = (v) => quiet(() => window.IBSettings.statusLabel('order', v)) || v;
    const opts = O.statuses().filter((v) => v !== now).map((v) => ({ value: v, label: label(v) }));
    let pick = ''; let m = null;
    const sel = U().Select({ id: 'trk-st', label: 'الحالة الجديدة', options: opts, value: '', onChange: (v) => { pick = v; ok.disabled = !v; } });
    const ok = U().Button({ type: 'primary', label: 'كمّل', attrs: { 'data-trk-st-ok': '' }, onClick: () => { const v = pick; m.close(); if (v) setOrder(id, v); } });
    ok.disabled = true;
    const tail = why === undefined ? 'الشحنة تالفة' : why; // undefined: the damaged shipment's own item (decision 27)
    m = U().Modal({ title: 'حالة الأوردر IB-' + id + (tail ? ' — ' + tail : ''),
      body: [h('p', { class: 't-small help', style: 'margin:0 0 12px' }, 'الحالة دلوقتي «' + label(now) + '». اختار الحالة حسب اللي حصل' + (why === undefined ? ' — التالف ممكن يرجع للمبتكر.' : '.')), sel],
      footer: [U().Button({ type: 'text', label: 'إلغاء', onClick: () => m.close() }), ok] });
    m.el.setAttribute('data-trk-status-modal', String(id));
  }
  // next(ok, why): the selection bar's chain goes on to the next order (decision 32) — called once whatever happened
  function setOrder(id, to, next) {
    const O = window.OrdersApp; const go = (ok, why) => { if (next) next(ok, why); };
    if (!O || !O.setStatus) { toast('صفحة الأوردرات لسه بتحمّل — جرّب كمان شوية', 'error'); go(false, 'loading'); return; }
    const res = O.setStatus(String(id), to, (ok) => { if (ok && !next) toast('الأوردر IB-' + id + ' بقى «' + to + '»' + (T().closed(id) ? ' — اتشال من التتبع' : '')); setTimeout(render, 0); go(!!ok, ok ? '' : 'closed'); });
    if (res === true) return;
    if (next) { go(false, res); return; }
    if (res === 'archived') toast('الأوردر IB-' + id + ' في الأرشيف — طلّعه الأول', 'error');
    else if (res === 'nothing') { toast('الأوردر IB-' + id + ' حالته «' + to + '» أصلًا'); render(); }
    else toast('الأوردر IB-' + id + ' مش في صفحة الأوردرات — افتحه منها', 'error');
  }
  // decision 32: the selection bar — one action over the rows it fits; the others are said by number and why
  const WHYS = { archived: 'في الأرشيف', nothing: 'حالته كده أصلًا', missing: 'مش في صفحة الأوردرات', loading: 'الصفحة بتحمّل', closed: 'اتقفل من غير حفظ' };
  const ibs = (ids) => ids.map((x) => 'IB-' + x).join('، ');
  function chainStatus(ids, to, done) {
    const okIds = []; const bad = []; let i = 0;
    const step = () => {
      if (i >= ids.length) {
        const msg = (okIds.length ? okIds.length + ' أوردر بقى «' + to + '»' : 'مفيش أوردر اتغيّر') + (bad.length ? ' — ماتغيّرش: ' + bad.map((b) => 'IB-' + b.id + ' (' + (WHYS[b.why] || b.why) + ')').join('، ') : '');
        toast(msg, okIds.length ? 'success' : 'error'); done(); return;
      }
      const id = ids[i++]; setOrder(id, to, (ok, why) => { if (ok) okIds.push(id); else bad.push({ id, why }); setTimeout(step, 0); });
    };
    step();
  }
  function bulkActions(rows) {
    // the selection is by row key (0268: a maker's part «order~maker»); the order actions take the orders, the stage takes the rows
    const by = (ids, fn) => [...new Set(ids.map((id) => rows.find((r) => (r.key || r.order_id) === String(id))).filter(Boolean).filter(fn).map((r) => r.order_id))];
    const byRow = (ids, fn) => ids.map((id) => rows.find((r) => (r.key || r.order_id) === String(id))).filter(Boolean).filter(fn);
    const skipNote = (all, fit, what) => (all.length > fit.length ? ' (' + (all.length - fit.length) + ' مش ' + what + ' — اتسابوا)' : '');
    const need = () => { if (perm('orders.status') === 'F') return true; toast('محتاج صلاحية «تغيير الحالة» في الأوردرات', 'error'); return false; };
    const statusAct = (id, label, icon, to, fit, what) => ({ id, label, icon, run: (sel, done) => {
      if (!need()) return; const ids = by(sel, fit); const n = skipNote(sel, ids, what);
      if (!ids.length) { toast('مفيش من المحدد ' + what, 'error'); return; }
      if (n) toast(ids.length + ' أوردر هيتحوّل لـ «' + to + '»' + n);
      chainStatus(ids, to, () => done()); } });
    return [
      statusAct('done', 'حوّلهم لمكتمل', 'check', 'مكتمل', (r) => r.stage === 'delivered', 'اتسلّمت'),
      statusAct('cancel', 'حوّلهم لملغي', 'close', 'ملغي', (r) => T().nextStatus(r.stage).to === 'ملغي' && !T().waitsBack(r), 'راجعة أو ضاعت أو اتلغت'),
      statusAct('ship', 'حوّلهم لقيد الشحن', 'truck', 'قيد الشحن', (r) => T().shipDue(r), 'مع المندوب ولسه قبل «قيد الشحن»'),
      { id: 'print', label: 'اطبع بوليصات بوسطة', icon: 'file', run: (sel, done) => {
        const ids = by(sel, (r) => r.company === 'bosta' && !!r.tracking);
        if (!ids.length) { toast('مفيش من المحدد شحنات بوسطة', 'error'); return; }
        if (!window.IBBosta || !window.IBBosta.print) { toast('البوليصة لسه بتحمّل — جرّب كمان شوية', 'error'); return; }
        window.IBBosta.print({ ids: ids.map(Number) }); if (ids.length < sel.length) toast((sel.length - ids.length) + ' مش على بوسطة — اتسابوا'); done(); } },
      { id: 'stop', label: 'الغي الشحنة على بوسطة', icon: 'close', danger: true, run: (sel, done) => {
        if (!need()) return; const ids = by(sel, (r) => T().canTerminate(r));
        if (!ids.length) { toast('مفيش من المحدد شحنة بوسطة لسه المندوب ماخدهاش', 'error'); return; }
        stopAsk(ids, sel.length - ids.length, done); } },
      { id: 'stage', label: 'غيّر المرحلة', icon: 'edit', run: (sel, done) => {
        if (!need()) return; const picked = byRow(sel, (r) => r.company !== 'bosta' && companyOf(r).kind !== 'api');
        if (!picked.length) { toast('المرحلة بتتغيّر للشحن اليدوي بس — بوسطة بتحدّث نفسها', 'error'); return; }
        stageMany(picked, sel.length - picked.length, done); } },
    ];
  }
  // decision 29: stop Bosta shipments the courier has not taken — Bosta's own «إلغاء» (Terminated → «اتلغت»); the order's status stays
  function stopAsk(ids, skipped, done) {
    let m = null;
    const go = U().Button({ type: 'danger', label: ids.length > 1 ? 'الغي ' + ids.length + ' شحنات على بوسطة' : 'الغي الشحنة على بوسطة', attrs: { 'data-trk-stop-ok': '' }, onClick: async () => {
      go.disabled = true; const b = K().busy('بنلغي على بوسطة…'); const res = await T().terminate(ids); m.close();
      if (!res.ok) { b.fail(STOP_WHY[res.reason] || 'معرفناش نلغي على بوسطة'); return; }
      const ok = res.results.filter((x) => x.result === 'stopped').map((x) => x.id); const bad = res.results.filter((x) => x.result !== 'stopped');
      const msg = (ok.length ? 'اتلغت ' + ok.length + ' شحنة على بوسطة' : 'مفيش شحنة اتلغت') + (bad.length ? ' — ماتلغتش: ' + bad.map((x) => 'IB-' + x.id + ' (' + (STOP_RES[x.result] || x.result) + ')').join('، ') : '');
      if (ok.length) b.done(msg); else b.fail(msg); if (done) done(); render(); } });
    m = U().Modal({ title: 'إلغاء الشحنة على بوسطة',
      body: [h('p', { class: 't-body', style: 'margin:0 0 8px' }, 'هنلغي على بوسطة شحنة ' + ibs(ids) + '. البوليصة بتتلغي والمندوب مابيعدّيش عليها.'),
        h('p', { class: 't-small help', style: 'margin:0' }, 'حالة الأوردر نفسه في السيستم مابتتغيّرش. الأوردر الملغي شحنته بتتلغي لوحدها بعد ربع ساعة.' + (skipped ? ' ' + skipped + ' من المحدد المندوب خدها أو مش على بوسطة — اتسابوا.' : ''))],
      footer: [U().Button({ type: 'text', label: 'رجوع', onClick: () => m.close() }), go] });
    m.el.setAttribute('data-trk-stop-modal', '');
  }
  const STOP_WHY = { bad_key: 'مفتاح بوسطة اترفض — راجعه في «الإعدادات › الربط بالمنصات › بوسطة»', no_key: 'مفتاح بوسطة مش متحط', forbidden: 'مالكش صلاحية على بوسطة', network: 'بوسطة مارديتش — جرّب تاني', invalid: 'مفيش شحنات' };
  const STOP_RES = { picked: 'المندوب خدها', missing: 'مالهاش شحنة مفتوحة على بوسطة', refused: 'بوسطة رفضت', unreachable: 'بوسطة مارديتش' };
  // decision 32: one stage for the manual shipments picked (Bosta's update themselves); a delivered one's money from its ⋮ after
  function stageMany(picked, skipped, done) {
    const name = (k) => (S() ? S().stageName(k) : k); const ids = picked.map((r) => r.order_id);
    K().form({ title: 'مرحلة ' + ids.length + ' شحنة',
      note: U().InlineNote({ children: 'الشحنات: ' + ibs(ids) + (skipped ? ' — ' + skipped + ' على بوسطة اتسابوا (بوسطة بتحدّث نفسها)' : '') }),
      values: { stage: 'waiting', note: '' },
      fields: (f, e, set) => [K().field.select('stage', 'المرحلة', T().STAGE_KEYS.map((k) => ({ value: k, label: name(k) })), f, e, set, { required: true, attrs: { 'data-trk-bulk-stage': '' } }),
        K().field.text('note', 'ملاحظة (اختياري)', f, e, set, {}),
        f.stage === 'delivered' ? h('p', { class: 't-small help', style: 'margin:0' }, 'فلوس كل شحنة بتتسجّل من ⋮ صفها «سجّل فلوس الشحنة».') : null],
      validate: (f) => { const e = {}; if (!T().STAGE_KEYS.includes(f.stage)) e.stage = 'اختار المرحلة'; if (f.note && (f.note.length > 300 || /[<>]/.test(f.note))) e.note = 'الملاحظة لحد 300 حرف من غير < >'; return e; },
      submitLabel: 'حفظ', cancelLabel: 'إلغاء',
      submit: (f, m) => {
        if (m._busy) return false; m._busy = true;
        (async () => { const bad = []; for (const x of picked) { const r = await T().stageSet(x.order_id, f.stage, f.note, x.vendor_id); if (!r.ok) bad.push(x.order_id); }
          m._busy = false; m.close(); const n = ids.length - bad.length;
          toast((n ? n + ' شحنة بقت «' + name(f.stage) + '»' : 'مفيش شحنة اتغيّرت') + (bad.length ? ' — ماتغيّرتش: ' + ibs(bad) : ''), n ? 'success' : 'error'); if (done) done(); })();
        return false;
      } });
  }
  // decision 19: a delivered manual shipment whose money is not recorded says so — a click opens the money popup (accounts.add = F)
  function moneyDue(r, c) {
    const M = window.IBShipManual;
    if (r.stage !== 'delivered' || r.money || c.kind === 'api' || r.company === 'bosta' || r.company === 'maker' || r.vendor_id || !M) return null; // 0268: the maker's money was said at «شحن مع…»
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
    const r = T() && ((opts.vendor && T().byKey ? T().byKey(T().keyOf(orderId, opts.vendor)) : null) || T().of(orderId)); if (!r) { quiet(() => K().toast('الأوردر ده مالوش شحنة في التتبع')); return null; }
    let m = null;
    const foot = [opts.back ? U().Button({ type: 'default', label: 'رجوع للأوردر', attrs: { 'data-trk-back': '' }, onClick: () => { m.close(); openOrder(r.order_id); } }) : null,
      U().Button({ type: 'text', label: 'إغلاق', onClick: () => m.close() })].filter(Boolean);
    m = U().Modal({ title: 'سجل الشحنة — IB-' + r.order_id + (r.vendor_id ? ' — ' + makerName(r.vendor_id) : ''), body: [K().Empty('بنحمّل سجل الشحنة…', 'لحظة واحدة')], footer: foot });
    m.el.classList.add('trk-hist-modal'); m.el.setAttribute('data-trk-hist-modal', r.order_id);
    const res = await T().history(r.order_id, r.vendor_id);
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
    const B = K().Bulk({ key: 'trk', ids: shown.map((r) => r.key || r.order_id), noun: 'شحنة', actions: bulkActions(shown), render });
    const cards = h('div', { class: 'cards trk-cards' }, T().CARDS.map((d) => cardEl(d, n[d.id] || 0, card === d.id && d.id !== 'all')));
    const table = h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', { class: 'sel-col' }, B.head()), HEAD.map((x) => h('th', null, x)), h('th', { class: 'act-col', 'aria-label': 'إجراءات' }, ''))), h('tbody', null, shown.map((r) => row(r, now, B))));
    const def = T().CARDS.find((d) => d.id === card) || T().CARDS[0];
    const empty = all.length ? 'مفيش شحنات في «' + def.label + '»' : 'مفيش شحنات للعملاء دلوقتي';
    const sec = K().TableSection({ title: 'الشحنات', noun: ['شحنة', 'الشحنات'], count: [shown.length, all.length], when: card === 'all' ? null : def.label,
      actions: card === 'all' ? null : [U().Button({ type: 'text', size: 'sm', label: 'كل الشحنات', attrs: { 'data-trk-all': '' }, onClick: () => { card = 'all'; render(); } })],
      body: shown.length ? [B.bar(), h('div', { class: 'scroll-x' }, table)].filter(Boolean) : K().Empty(empty, all.length ? 'اختار كارت تاني أو «كل الشحنات».' : 'أول ما أوردر ياخد بوليصة بوسطة أو شحنة يدوية بيظهر هنا بمرحلته.') });
    return [cards, sec];
  }
  function render() {
    if (!el || el.hidden || !T()) return;
    const st = T().state(); if (st === 'idle') { T().ensure(); }
    if (S() && !S().ready() && !shipAsked) { shipAsked = true; S().load(); } // the companies' names, logos and links (ib:shipping redraws)
    const head = h('div', { class: 'toolbar trk-head' }, h('p', { class: 't-small help' }, 'الشحنات للعملاء بمراحلها — من بوسطة كل 30 دقيقة (وأول ما بوسطة تبلّغ) ومن الشحن اليدوي. اللي خلصت بتفضل لحد آخر الأسبوع، و«لسه مفيش بيك أب» = اتسجّلت على بوسطة ومحدش طلب مندوب. الأوردر الملغي بيتشال على طول، إلا لو الشحنة طلعت مع المندوب فبتفضل «مرتجع» لحد ما توصل؛ والأوردر اللي حالته مش ماشية مع شحنته عليه «محتاج مراجعة».'),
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
