/* «التتبع» — the orders page's third tab (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 3, decisions 1, 2,
   7, 8). Not a block: the orders page (block 29, in its shadow root) gives the tab a <slot name="trk">, and this file draws the tab in a light
   child of the page's host — so the kit's cards, «تخصيص التقارير», the table's search / filter / columns all work here as on any page.
     · the cards (IBTracking.CARDS): كل الشحنات · مستني المندوب · في الطريق · خرجت للتوصيل · متأخر / مشكلة · اتسلّمت الأسبوع ده ·
       مرتجع · ضاعت / اتلغت — a click filters the table (a second click shows all again); hidden / ordered in «تخصيص التقارير»
     · the table (decision 40 — Safwat 22 Dec, Bosta's own table): the order (opens its popup) · the company (its logo — «سيبه شركة الشحن
       زي دلوقتي») · the tracking number (its link) · the customer (name, the phone under it — orders_v's own, masked without the
       permission) · the area · the size · the cash to collect · the status (its shown name from «مراحل الشحن», the small words under it)
       · the attempts · the promised delivery · made · last change — every cell two lines like Bosta's; «في المرحلة دي», the company's
       English word and the long review reason are off the table (⋮ and «سجل الشحنة» hold them)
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
  // decision 40: Safwat's order (right to left) — Bosta's columns but «النوع» and «رسوم فليكس شيب», with the order and the company first
  const HEAD = ['الأوردر', 'شركة الشحن', 'رقم التتبع', 'العميل', 'المنطقة', 'حجم الشحنة', 'مبلغ التحصيل', 'الحالة', 'المحاولات', 'وقت التوصيل المتوقع', 'تاريخ الإنشاء', 'تاريخ آخر تحديث'];
  const COL = ['order', 'co', 'trk', 'cust', 'area', 'size', 'cash', 'stage', 'att', 'eta', 'made', 'upd']; // each cell's class: trk-col-<key>
  // the facts' short names on a phone's / tablet's card (its tiles are narrow — mobile.css §52)
  const SHORT = { cash: 'التحصيل', eta: 'ميعاد التوصيل', att: 'المحاولات', size: 'الحجم', made: 'اتعملت', upd: 'آخر تحديث' };

  function mount(host) {
    if (el && el.isConnected) return el;
    if (!host) return null;
    el = document.createElement('div'); el.className = 'trk-root'; el.setAttribute('slot', 'trk'); el.setAttribute('dir', 'rtl'); el.setAttribute('data-trk', ''); el.hidden = true;
    el.addEventListener('mouseover', cutTitle); // decision 41: the whole of a cut value on hover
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
  // decision 40: a cell of two lines like Bosta's — the value, and a small line under it
  const two = (main, sub, cls) => h('div', { class: 'trk-2' + (cls ? ' ' + cls : '') }, h('span', { class: 'trk-c' }, main), sub ? h('span', { class: 'trk-s' }, sub) : null);
  const dash = () => h('span', { class: 'trk-none', 'aria-label': 'مفيش' }, '—');
  const titled = (el, t) => { if (t) el.title = t; return el; }; // a name or an area cut at two lines says itself on hover
  const money = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
  function cashCell(r) {
    const c = T().collectOf(r); if (!c) return dash();
    if (!c.cod) return h('span', { class: 'trk-nocash', 'data-trk-cash': '0' }, 'بدون تحصيل');
    return two(h('bdi', { 'data-trk-cash': String(c.amount) }, money(c.amount)), h('span', { class: 'trk-cod', title: 'الدفع عند الاستلام' }, 'عند الاستلام'));
  }
  // the size as plain words like Bosta's table (the same on most rows); a bulky package stands out as a chip. The title: Bosta's package word and the weight
  function sizeCell(r) { const z = T().sizeOf(r); return z ? h('span', { class: 'trk-size' + (z.bulky ? ' is-bulky' : ''), 'data-trk-size': z.key, title: z.note || z.key }, z.word) : dash(); }
  function attCell(r) {
    const a = T().attemptsOf(r); if (!a) return dash();
    const segs = Array.from({ length: Math.min(a.max, 5) }, (_, i) => h('i', { class: i < a.n ? 'on' : '' }));
    return h('span', { class: 'trk-att tone-' + a.tone, 'data-trk-att': a.n + '/' + a.max, 'aria-label': 'محاولة ' + a.n + ' من ' + a.max }, h('span', { class: 'trk-att-bar', 'aria-hidden': 'true' }, ...segs), h('bdi', null, a.n + '/' + a.max));
  }
  function etaCell(r, now) {
    const p = T().promiseOf(r, now, { short: true }); if (!p) return dash();
    const flag = p.over ? h('span', { class: 'trk-late over', 'data-trk-late': 'over' }, 'عدّى الميعاد') : p.late ? h('span', { class: 'trk-late', 'data-trk-late': 'late' }, 'اتأخر') : null;
    const title = T().dayWord(r.promise_at, now) + (p.max ? ' — بحد أقصى ' + T().dayWord(r.promise_max_at, now) : '');
    return h('div', { class: 'trk-2' + (p.over ? ' is-over' : p.late ? ' is-late' : ''), 'data-trk-eta': '', title }, h('span', { class: 'trk-c' }, p.day, flag),
      p.max ? h('span', { class: 'trk-s' }, 'بحد أقصى ' + p.max) : null);
  }
  const whenCell = (iso, now) => { if (!iso) return dash(); const c = two(T().dayWord(iso, now, { short: true }), T().timeText(iso), 'trk-when'); c.title = T().dayFull(iso); return c; };
  function row(r, now, B) {
    const o = T().orderOf(r.order_id) || T().nameOf(r.order_id) || {}; const c = companyOf(r); const link = linkOf(r);
    const stuck = T().stuck(r, now); const rv = T().reviewOf ? T().reviewOf(r) : null; const ar = T().areaOf(r);
    let k = 0; const td = (...kids) => { const i = k++; return h('td', { 'data-l': HEAD[i], 'data-s': SHORT[COL[i]] || null, class: 'trk-col-' + COL[i] }, ...kids); }; // the column's name on each cell: the table is a stack of cards under 1024px
    // 0268 (ship-money-pickup ب1): a maker's part of a group order is its own row (key «order~maker») with the maker's name under the number
    const part = r.vendor_id ? makerName(r.vendor_id) : '';
    // decision 40: the small words under the status — no explanation (the review's reason is in ⋮ «ليه محتاج مراجعة؟» and in its title)
    const flags = [
      T().waitsBack(r) ? h('span', { class: 'trk-flag gold', 'data-trk-cancelled': '', title: 'الأوردر اتلغى بعد ما الشحنة طلعت مع المندوب — راجعة لينا، وبتتشال من هنا أول ما توصل' }, 'مرتجع') : null,
      rv ? h('span', { class: 'trk-flag red', 'data-trk-review': rv.code, title: reviewText(rv, r) }, 'محتاج مراجعة') : null,
      stuck ? h('span', { class: 'trk-flag orange', 'data-trk-stuck': '', title: 'في المرحلة دي ' + T().sinceOf(r, now) + (T().stageDay(r) ? ' (' + T().stageDay(r) + ')' : '') }, 'واقفة') : null,
      T().shipDue(r) ? h('span', { class: 'trk-flag gold', 'data-trk-shipdue': '', title: 'المندوب استلم الشحنة والأوردر لسه قبل «قيد الشحن» — بيتحوّل لوحده مع السحب الجاي، إلا الأوردر المتجمّع في المخزن (حوّله من ⋮)' }, 'لسه مش قيد الشحن') : null,
      r.money ? h('span', { class: 'trk-flag muted trk-money', 'data-trk-money': '' }, 'فلوسها اتسجّلت') : moneyDue(r, c),
    ].filter(Boolean);
    return h('tr', { 'data-trk-row': r.key || r.order_id, class: stuck || r.stage === 'failed' || rv ? 'trk-problem' : null },
      h('td', { class: 'sel-col', 'data-l': '' }, B.box(r.key || r.order_id, 'IB-' + r.order_id + (part ? ' — ' + part : ''))),
      td(h('button', { type: 'button', class: 'trk-order', 'data-trk-order': r.order_id, onClick: () => openOrder(r.order_id) }, h('bdi', null, 'IB-' + r.order_id)),
        r.vendor_id ? h('span', { class: 'trk-s trk-part', 'data-trk-part': r.vendor_id, title: 'الأوردر جماعي — دي شحنة المبتكر ده بمنتجاته بس' }, 'منتجات ' + (part || 'مبتكر')) : null,
        h('span', { class: 'trk-mstage' }, stageTag(r))), // the card's head on a tablet / phone says the stage (its own cell hides there)
      td(h('span', { class: 'trk-co' }, c.logo ? h('img', { src: c.logo, alt: '', width: 20, height: 20 }) : null, c.name),
        r.pay ? h('span', { class: 'trk-s trk-pay', 'data-trk-pay': r.pay }, payText(r)) : null,
        r.note ? h('span', { class: 'trk-s trk-note', 'data-trk-note': '' }, r.note) : null),
      td(r.tracking ? (link ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer', class: 'trk-link', 'data-trk-link': '' }, h('bdi', null, r.tracking)) : h('bdi', null, r.tracking)) : dash()),
      td(o.name ? titled(two(o.name, o.phone ? h('bdi', { dir: 'ltr', class: 'trk-phone', 'data-trk-phone': '' }, o.phone) : null, 'trk-cust'), o.name) : dash()),
      td(ar.city || ar.zone ? titled(two(ar.city || ar.zone, ar.city && ar.zone ? ar.zone : null, 'trk-area'), [ar.city, ar.zone].filter(Boolean).join(' · ')) : dash()),
      td(sizeCell(r)),
      td(cashCell(r)),
      td(h('div', { class: 'trk-stage' }, stageTag(r), flags.length ? h('div', { class: 'trk-flags' }, ...flags) : null)),
      td(attCell(r)),
      td(etaCell(r, now)),
      td(whenCell(T().createdOf(r), now)),
      td(whenCell(T().updatedOf(r), now)),
      h('td', { class: 'act-col', 'data-l': '' }, actions(r, c)));
  }
  // task 4 (decisions 10, 11): a manual company's shipment — its stage by a member, its money once it is delivered (Bosta's are Bosta's)
  // decision 18: every row has ⋮ — the order's popup, the tracking number copied, its page on the company's site
  function actions(r, c) {
    const M = window.IBShipManual; const link = linkOf(r);
    const items = [{ label: 'افتح الأوردر', icon: 'eye', run: () => openOrder(r.order_id) }];
    // decision 40: the review's reason is off the table — here in words, with what to do (a phone has no title to hover)
    const rv = T().reviewOf ? T().reviewOf(r) : null;
    if (rv) items.push({ label: 'ليه محتاج مراجعة؟', icon: 'alert', run: () => whyReview(r, rv) });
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
  function reviewWhy(rv, r) {
    const st = '«' + orderLabel(rv.status) + '»'; const sg = '«' + stageLabel(r) + '»';
    return rv.code === 'final_open' ? 'الأوردر ' + st + ' والشحنة لسه ' + sg
      : rv.code === 'ship_ended' ? 'الأوردر ' + st + ' والشحنة ' + sg
        : rv.code === 'ship_early' ? 'الأوردر ' + st + ' والمندوب لسه ماستلمش الشحنة'
          : 'الأوردر ' + st + ' والشحنة لسه شغّالة';
  }
  const reviewText = (rv, r) => reviewWhy(rv, r) + ' — صلّح حالة الأوردر أو اقفل الشحنة من ⋮';
  function whyReview(r, rv) {
    let m = null; const may = perm('orders.status') === 'F';
    const fix = may ? U().Button({ type: 'primary', label: 'غيّر حالة الأوردر', attrs: { 'data-trk-why-fix': '' }, onClick: () => { m.close(); pickStatus(r.order_id, 'محتاج مراجعة'); } }) : null;
    m = U().Modal({ title: 'IB-' + r.order_id + ' — محتاج مراجعة',
      body: [h('p', { class: 't-body', style: 'margin:0 0 8px', 'data-trk-why': rv.code }, reviewWhy(rv, r) + '.'),
        h('p', { class: 't-small help', style: 'margin:0' }, may ? 'غيّر حالة الأوردر حسب اللي حصل فعلًا — السيستم مابيغيّرهاش لوحده، والعلامة بتتشال أول ما الحالة تمشي مع الشحنة.' : 'تغيير حالة الأوردر محتاج صلاحية «تغيير الحالة» في الأوردرات.')],
      footer: [U().Button({ type: 'text', label: 'إغلاق', onClick: () => m.close() }), U().Button({ type: 'default', label: 'سجل الشحنة', onClick: () => { m.close(); history(r.order_id, { vendor: r.vendor_id }); } }), fix].filter(Boolean) });
    m.el.setAttribute('data-trk-why-modal', r.order_id);
    return m;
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
    return M.canMoney() ? h('button', { type: 'button', class: 'trk-flag gold trk-due', 'data-trk-due': r.order_id, onClick: () => M.money(r.order_id) }, 'فلوسها لسه — سجّلها')
      : h('span', { class: 'trk-flag gold trk-due', 'data-trk-due': r.order_id }, 'فلوسها لسه');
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
    // decision 40: what left the table lives here — how long in this stage, the company's own word, the attempts, the promised day, the size
    const a = T().attemptsOf(r); const z = T().sizeOf(r); const rv = T().reviewOf ? T().reviewOf(r) : null; const p = T().promiseOf(r, now); // decision 43: none once done or coming back
    const facts = [
      ['في المرحلة دي', T().sinceOf(r, now) + (T().stageDay(r) ? ' (' + T().stageDay(r) + ')' : '')],
      r.carrier_state ? ['كلمة ' + c.name, h('bdi', { dir: 'ltr' }, r.carrier_state)] : null,
      a ? ['المحاولات', a.n + ' من ' + a.max] : null,
      p ? ['وقت التوصيل المتوقع', p.day + (p.max ? ' — بحد أقصى ' + p.max : '')] : null,
      z ? ['حجم الشحنة', z.word + (z.note ? ' — ' + z.note : '')] : null,
      rv ? ['محتاج مراجعة', reviewWhy(rv, r)] : null,
    ].filter(Boolean);
    const factsEl = h('dl', { class: 'trk-hist-facts', 'data-trk-facts': '' }, ...facts.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
    if (!res.ok) return [head, factsEl, K().Empty('معرفناش نجيب سجل الشحنة', 'جرّب تاني بعد شوية.')];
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
    return [head, factsEl, h('ol', { class: 'trk-hist', 'data-trk-hist': r.order_id }, items),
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
  // decision 40: the table's own filter and sort (the kit's automatic ones would read the two-line cells as values) — kept for the visit.
  // Newest first by default (Bosta's own order); «المحتاج تدخّل الأول» is decision 18's order, one of the choices.
  const SORTS = [['new', 'الأحدث الأول'], ['old', 'الأقدم الأول'], ['upd', 'آخر تحديث الأول'], ['eta', 'ميعاد التوصيل الأقرب'], ['cash', 'مبلغ التحصيل الأعلى'], ['att', 'المحاولات الأكتر'], ['need', 'المحتاج تدخّل الأول']];
  let sortBy = 'new'; let flt = {};
  const FLAG_NAMES = { review: 'محتاج مراجعة', stuck: 'واقفة', back: 'مرتجع', shipdue: 'لسه مش قيد الشحن' };
  const ETA_NAMES = { today: 'النهارده', tomorrow: 'بكرة', late: 'اتأخر', over: 'عدّى الميعاد', none: 'من غير ميعاد' };
  const GROUPS = [['co', 'شركة الشحن'], ['st', 'الحالة'], ['gov', 'المنطقة'], ['size', 'حجم الشحنة'], ['cash', 'مبلغ التحصيل'], ['eta', 'وقت التوصيل المتوقع']];
  // a row's values in each filter group (OR inside a group, AND between groups)
  function facets(r, now) {
    const c = companyOf(r); const ar = T().areaOf(r); const z = T().sizeOf(r); const cash = T().collectOf(r); const p = T().promiseOf(r, now);
    const st = ['s:' + (r.stage || 'word:' + (r.carrier_state || '—'))];
    if (T().reviewOf(r)) st.push('f:review'); if (T().stuck(r, now)) st.push('f:stuck'); if (T().waitsBack(r)) st.push('f:back'); if (T().shipDue(r)) st.push('f:shipdue');
    const eta = [];
    if (!p) eta.push('none');
    else { const d = T().cairoDay(r.promise_at); const today = T().cairoDay(now); if (d === today) eta.push('today'); if (d === T().cairoDay(now + 86400000)) eta.push('tomorrow'); if (p.over) eta.push('over'); else if (p.late) eta.push('late'); }
    return { co: [c.id], st, gov: [ar.city || '—'], size: [z ? z.word : '—'], cash: [cash ? (cash.cod ? 'cod' : 'none') : '—'], eta };
  }
  const passes = (fs, f) => Object.keys(f).every((k) => !f[k] || !f[k].length || f[k].some((v) => (fs[k] || []).includes(v)));
  function optionsOf(rows, now) {
    const seen = {}; GROUPS.forEach(([k]) => { seen[k] = new Map(); });
    rows.forEach((r) => { const fs = facets(r, now); const c = companyOf(r);
      fs.co.forEach((v) => seen.co.set(v, c.name));
      fs.st.forEach((v) => seen.st.set(v, v.startsWith('f:') ? FLAG_NAMES[v.slice(2)] : v.startsWith('s:word:') ? v.slice(7) : (S() ? S().stageName(v.slice(2)) : v.slice(2))));
      fs.gov.forEach((v) => seen.gov.set(v, v)); fs.size.forEach((v) => seen.size.set(v, v));
      fs.cash.forEach((v) => seen.cash.set(v, v === 'cod' ? 'الدفع عند الاستلام' : v === 'none' ? 'بدون تحصيل' : '—'));
      fs.eta.forEach((v) => seen.eta.set(v, ETA_NAMES[v] || v)); });
    // the stages in their own order, then the small words; the rest by name
    const order = (k, list) => (k === 'st' ? list.sort((a, b) => (a[0].startsWith('f:') ? 1 : 0) - (b[0].startsWith('f:') ? 1 : 0) || (T().STAGE_KEYS.indexOf(a[0].slice(2)) - T().STAGE_KEYS.indexOf(b[0].slice(2))))
      : k === 'eta' ? list.sort((a, b) => Object.keys(ETA_NAMES).indexOf(a[0]) - Object.keys(ETA_NAMES).indexOf(b[0])) : list.sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ar')));
    return GROUPS.map(([k, label]) => ({ key: k, label, options: order(k, [...seen[k].entries()]) })).filter((g) => g.options.length >= 2 || (flt[g.key] || []).length);
  }
  function sortRows(rows, now) {
    if (sortBy === 'need') return T().sorted(rows, now);
    const t = (v) => Date.parse(v || '') || 0;
    const key = { new: (r) => -t(T().createdOf(r)), old: (r) => t(T().createdOf(r)), upd: (r) => -t(T().updatedOf(r)), eta: (r) => (T().promiseOf(r, now) ? t(r.promise_at) : Infinity), // decision 43: no promise once done or coming back — last
      cash: (r) => { const c = T().collectOf(r); return c ? -c.amount : Infinity; }, att: (r) => (r.attempts == null ? Infinity : -r.attempts) }[sortBy] || ((r) => -t(T().createdOf(r)));
    return rows.slice().sort((a, b) => (key(a) - key(b)) || (Number(b.order_id) - Number(a.order_id)));
  }
  function body() {
    const now = Date.now(); const all = T().list(); const n = T().counts(all, now);
    const byCard = card === 'all' ? all : all.filter((r) => T().cardsOf(r, now).includes(card));
    const groups = optionsOf(byCard, now); Object.keys(flt).forEach((k) => { if (!groups.some((g) => g.key === k)) delete flt[k]; });
    const shown = sortRows(byCard.filter((r) => passes(facets(r, now), flt)), now);
    const B = K().Bulk({ key: 'trk', ids: shown.map((r) => r.key || r.order_id), noun: 'شحنة', actions: bulkActions(shown), render });
    const cards = h('div', { class: 'cards trk-cards' }, T().CARDS.map((d) => cardEl(d, n[d.id] || 0, card === d.id && d.id !== 'all')));
    const table = h('table', { class: 'tbl trk-tbl', 'data-trk-table': '' }, h('thead', null, h('tr', null, h('th', { class: 'sel-col' }, B.head()), HEAD.map((x, i) => h('th', { class: 'trk-col-' + COL[i] }, x)), h('th', { class: 'act-col', 'aria-label': 'إجراءات' }, ''))), h('tbody', null, shown.map((r) => row(r, now, B))));
    const def = T().CARDS.find((d) => d.id === card) || T().CARDS[0];
    const empty = all.length ? 'مفيش شحنات في «' + def.label + '»' : 'مفيش شحنات للعملاء دلوقتي';
    // decision 40: the filter and the sort in the table's head (the kit puts them after «بحث»), the picked values as chips over the table
    const fm = groups.length ? K().FilterMenu({ id: 'trk', label: 'فلتر الشحنات', groups, value: flt, noun: 'شحنة', count: (d) => byCard.filter((r) => passes(facets(r, now), d)).length, onApply: (d) => { flt = d; render(); } }) : null;
    const sm = K().SortMenu({ id: 'trk', label: 'ترتيب الشحنات', options: SORTS, value: sortBy, onChange: (v) => { sortBy = v; render(); } });
    const chips = []; groups.forEach((g) => (flt[g.key] || []).forEach((v) => { const o = g.options.find((x) => x[0] === v);
      chips.push({ key: g.key + ':' + v, label: g.label + ': ' + (o ? o[1] : v), count: byCard.filter((r) => (facets(r, now)[g.key] || []).includes(v)).length, remove: () => { flt[g.key] = flt[g.key].filter((x) => x !== v); render(); } }); }));
    const af = K().ActiveFilters({ id: 'trk', chips, total: shown.length, noun: 'شحنة', onClear: () => { flt = {}; render(); } });
    const sec = K().TableSection({ title: 'الشحنات', cls: 'own-filter', noun: ['شحنة', 'الشحنات'], count: [shown.length, all.length], when: card === 'all' ? null : def.label,
      actions: [fm, sm, card === 'all' ? null : U().Button({ type: 'text', size: 'sm', label: 'كل الشحنات', attrs: { 'data-trk-all': '' }, onClick: () => { card = 'all'; render(); } })].filter(Boolean),
      body: shown.length ? [B.bar(), af, h('div', { class: 'trk-xbar', 'data-trk-xbar': '', 'aria-hidden': 'true', hidden: true }, h('div')), h('div', { class: 'scroll-x', 'data-trk-box': '' }, table)].filter(Boolean)
        : [af, K().Empty(byCard.length ? 'مفيش شحنات بالفلتر ده' : empty, byCard.length ? 'شيل اختيار من الفلتر أو اضغط «مسح الكل».' : all.length ? 'اختار كارت تاني أو «كل الشحنات».' : 'أول ما أوردر ياخد بوليصة بوسطة أو شحنة يدوية بيظهر هنا بمرحلته.')].filter(Boolean) });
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
    const box0 = el.querySelector('[data-trk-box]'); const x0 = box0 ? box0.scrollLeft : 0; // decision 41: a live redraw keeps the table where it was slid
    el.replaceChildren(head, ...kids);
    if (st === 'ready') setTimeout(() => { if (!el || el.hidden) return; quiet(() => K().sweepColumns(el)); quiet(() => K().applyPanelPrefs(KEY, el)); quiet(() => slide(x0)); }, 0);
  }
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  // decision 41 (Safwat 23 Dec): the table slides sideways in its box on a computer; a slim bar over it slides with it (the box's own bar
  // is under the last row, a long way down), and a redraw puts it back where it was
  let ro = null;
  function slide(x0) {
    const box = el && el.querySelector('[data-trk-box]'); const bar = el && el.querySelector('[data-trk-xbar]'); if (!box || !bar) return;
    const fit = () => { const over = box.scrollWidth - box.clientWidth > 1; bar.hidden = !over; bar.firstElementChild.style.width = box.scrollWidth + 'px'; if (over) bar.scrollLeft = box.scrollLeft; };
    fit(); if (x0) { box.scrollLeft = x0; bar.scrollLeft = box.scrollLeft; }
    bar.addEventListener('scroll', () => { if (box.scrollLeft !== bar.scrollLeft) box.scrollLeft = bar.scrollLeft; }, { passive: true });
    box.addEventListener('scroll', () => { if (bar.scrollLeft !== box.scrollLeft) bar.scrollLeft = box.scrollLeft; }, { passive: true });
    if (ro) ro.disconnect(); if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => fit()); ro.observe(box); }
  }
  // any value cut at its column's edge («…») says itself whole on hover — the title set when the pointer comes, only for a cut one
  // (a value with its own title keeps it)
  const CUT = '.trk-tbl th, .trk-tbl .trk-c, .trk-tbl .trk-s, .trk-tbl .trk-co, .trk-tbl .trk-note, .trk-tbl .trk-part, .trk-tbl .trk-pay, .trk-tbl .trk-size, .trk-tbl .trk-tag';
  function cutTitle(e) {
    const x = e.target && e.target.closest ? e.target.closest(CUT) : null; if (!x || !el || !el.contains(x)) return;
    const cut = x.scrollWidth - x.clientWidth > 1;
    if (x.hasAttribute('data-trk-cut')) { if (!cut) { x.removeAttribute('title'); x.removeAttribute('data-trk-cut'); } return; }
    if (cut && !x.getAttribute('title')) { x.title = (x.textContent || '').replace(/\s+/g, ' ').trim(); x.setAttribute('data-trk-cut', ''); }
  }
  function show(on) { if (!el) return; const was = el.hidden; el.hidden = !on; if (on && was) render(); }

  document.addEventListener('ib:tracking', () => render());
  document.addEventListener('ib:shipping', () => render());
  document.addEventListener('ib:orders', () => render()); // decision 24: an order that became final leaves the tab
  document.addEventListener('ib:settings', () => render());

  window.IBTrackView = { mount, render, show, history, card: () => card, setCard: (id) => { card = id || 'all'; render(); }, sort: () => sortBy, SORTS };
})();
