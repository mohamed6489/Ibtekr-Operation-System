/* Ibtekr — an alert opened from the bell: one popup for every alert (Safwat 28 Nov — «الدوس علي اي تنبيه يفتح بوباب بالمعلومات اللي في
   التنبيه مايوديش علي صفحة تانية و يفضل كل البوب اب تطلع في نص الشاشة»; «حط زراير و خلي الاكشنز تفتح في نفس البواب و يبقا فيه زرار رجوع
   للتنبيه»; «لما ادوس علي تفاصيل الاوردر يخليه قابل للتعديل»; docs/superpowers/plans/2026-11-28-alert-popup.md). Not a block.
     IBAlertPopup.open(a, x) → the kit's Modal (centered, the page behind it untouched): the alert's head (its owner's mark, its level, its
       time), its card and what it is about — an order, a maker's late orders, a report's table, a conversation's last messages, an
       assistant's note — then its actions; an action opens INSIDE the same popup with «رجوع للتنبيه» (an order's details editable, a reply
       to the customer, the assistant's chat, the maker's order …), and a page only by «روح لصفحة …» (the member's own click).
       a = the alert (the adapter's row) or a maker's group ({ vendorLate, vendorId, kind, title, sub, chips }); x = { av, card, lv, lvWord,
       when, avEl(item), lateRows(vendor, kind), lateShare(vendor, kind), openVendor(id), showOrders(q), labelOf(hash), go(hash), report }.
   Nothing here writes but through the pages' own adapters (IBCS.send, OrdersApp.aiUpdate / patchLine, IBMarketing.agentAsk).
   The makers' popup reviewed (Safwat 2 Dec — «راجع تصميم بوب اب تنبيهات المبتكرين … احترافي و منظم … منسقة و سهلة التعامل»;
   docs/superpowers/plans/2026-11-28-alert-popup.md decisions 7–10): the head and the alert's card are one block (the owner's mark a
   fixed 44px circle — a maker's photo used to show at its own size), a maker's late orders are cards by sub-order with each product's
   picture and its status to change in place, a delay says itself by a word and an icon, and a product's status is saved on its own
   line (a sub-order of several products used to save every change on its first one). */
(function () {
  'use strict';
  const U = () => window.IBUI; const h = (...a) => U().h(...a); const I = (n) => U().Icon(n, 'sm');
  const K = () => window.IBKit; const OA = () => window.OrdersApp;
  const toast = (t, k) => { if (K() && K().toast) K().toast(t, k); };
  const LV = { critical: ['حرج', 'c'], important: ['مهم', 'i'], normal: ['عادي', 'n'], info: ['للمعرفة', 'n'] };
  const sec = (title, ...kids) => h('section', { class: 'ap-sec' }, h('h3', null, title), h('div', { class: 'ap-in' }, ...kids.filter(Boolean)));
  const kv = (rows) => h('dl', { class: 'ap-kv' }, ...rows.filter(Boolean).flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
  const chip = (t, tone) => h('span', { class: 'ap-chip ' + (tone || '') }, t);
  const DL = { late: ['متأخر', 'err'], risk: ['قابل للتأخير', 'warn'], ok: ['غير متأخر', 'ok'] };
  // a delay never by its colour alone: its word and its icon (decision 9)
  const DL_ICON = { late: 'alert', risk: 'clock', ok: 'checkCircle' };
  const dlChip = (d) => h('span', { class: 'ap-chip dl ' + DL[d][1], 'data-ap-dl': d }, I(DL_ICON[d]), DL[d][0]);
  const may = () => !!(window.IBDirectory && window.IBDirectory.perm && window.IBDirectory.perm('orders.status') === 'F');
  // a product's status, changed in place: saved on that product's own line (OrdersApp.patchLine by its order_items id — patchSub finds a
  // sub-order's FIRST line, so the second product's change used to land on the first; decision 10); refused = the list goes back
  // the product status by its shown name (Safwat 19 Dec — «مؤكد» shows «مؤكد جديد»); the value saved stays the same
  const ssName = (v) => { const S0 = window.IBSettings; return v && S0 && S0.statusLabel ? S0.statusLabel('sub', v) : v; };
  const ssSelect = (row, prodName) => { const O = OA(); const list = O && O.subStatuses ? O.subStatuses() : []; const opts = list.includes(row.ss) || !row.ss ? list : [row.ss].concat(list);
    const s = h('select', { class: 'ap-sel', id: 'ap-ss-' + row.n, 'aria-label': 'حالة المنتج — ' + (prodName || row.prod || ''), 'data-ap-ss': String(row.n) },
      (row.ss ? [] : [h('option', { value: '', selected: true }, '— حالة المنتج —')]).concat(opts.map((v) => h('option', { value: v, selected: v === row.ss }, ssName(v)))));
    s.addEventListener('change', () => { const v = s.value; if (!v) return;
      const r = O.patchLine ? O.patchLine(row.n, { ss: v }) : O.patchSub(row.sid || row.n, { ss: v });
      if (r == null) { s.value = row.ss || ''; toast('ماقدرناش نغيّر حالة المنتج — الأوردر مش في صفحة الأوردرات أو في الأرشيف', 'error'); return; }
      row.ss = v; toast('حالة المنتج اتحفظت', 'success'); });
    return s; };
  const picOf = (sku) => { const O = OA(); const u = O && O.thumb ? O.thumb(sku) : ''; return h('span', { class: 'ap-pic' }, u ? h('img', { src: u, alt: '', loading: 'lazy' }) : I('package')); };
  const moneyOf = (v) => n0(v) + ' ج.م';
  // a product's row: its picture, its name with the quantity, the price and the SKU, and its status (a list for who may change it)
  const prodLine = (s, can) => h('div', { class: 'ap-line', 'data-ap-line': s.n }, picOf(s.sku),
    h('div', { class: 'ap-lt' }, h('b', { title: s.prod || '' }, s.prod || '—'), s.sku ? h('small', { class: 'ap-sku', dir: 'ltr' }, s.sku) : null,
      h('span', { class: 'ap-lfacts' }, h('span', { class: 'ap-fact' }, 'الكمية ', h('b', null, String(s.qty))), s.tot != null ? h('span', { class: 'ap-fact' }, h('b', null, moneyOf(s.tot))) : null)),
    h('div', { class: 'ap-ls' }, h('span', { class: 'ap-ls-l', 'aria-hidden': 'true' }, 'حالة المنتج'), can ? ssSelect(s) : h('span', { class: 'ap-ss' }, s.ss ? ssName(s.ss) : '—')));
  // Safwat 2 Dec (2026-12-02-sub-card.md): a maker's sub-order card — its head (the sub-order's number, the order, the customer, its age and
  // delay), its products, and at its foot the orders page's own two fields for the whole sub-order: «تاريخ تبليغ المبتكر» and «ملاحظة»
  // (OrdersApp.patchLine on each of its products — exp / cm, the same writes as the page's)
  const mayEdit = () => { const D0 = window.IBDirectory; return !!(D0 && D0.perm && (D0.perm('orders.edit') === 'F' || D0.perm('orders.edit') === 'P' || D0.perm('orders.status') === 'F')); };
  const subFoot = (g) => {
    const O = OA(); const o = O && O.get ? O.get(g.id) : null; const ns = g.rows.map((r) => String(r.n));
    const lines = o ? o.subs.filter((x) => ns.includes(String(x.n))) : []; const can = !!o && !o.arch && mayEdit();
    const same = (k) => { const v = lines.map((x) => x[k] || ''); return v.every((y) => y === v[0]) ? v[0] : v.find(Boolean) || ''; };
    const patchAll = (f) => { let ok = lines.length > 0; lines.forEach((x) => { const r = O.patchLine ? O.patchLine(x.n, f) : null; if (r == null) ok = false; else Object.assign(x, f); }); return ok; };
    const uid = String(g.sid || g.id).replace(/\W/g, '');
    const exp = same('exp'); const cm = same('cm');
    const date = can && U().DateField ? U().DateField({ id: 'ap-exp-' + uid, label: 'تاريخ تبليغ المبتكر', value: exp || '', today: new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }), onChange: (iso, err) => {
      if (err) { toast(err, 'error'); return; }
      if (!iso || iso === same('exp')) return;
      if (patchAll({ exp: iso })) toast('تاريخ تبليغ المبتكر اتحفظ', 'success'); else toast('ماقدرناش نحفظ التاريخ — الأوردر مش في صفحة الأوردرات أو في الأرشيف', 'error'); } })
      : h('div', { class: 'ap-sc-ro' }, h('span', null, 'تاريخ تبليغ المبتكر'), h('b', { dir: 'ltr' }, exp ? fmtDay(exp) : '—'));
    let note = null;
    if (can) {
      const ta = h('textarea', { class: 'textarea ap-sc-note', id: 'ap-cm-' + uid, rows: 2, maxlength: 500, placeholder: 'اكتب ملاحظة على الأوردر الفرعي…', 'aria-label': 'ملاحظة على الأوردر الفرعي #' + (g.sid || g.id) });
      ta.value = cm || '';
      const save = U().Button({ size: 'sm', type: 'primary', label: 'حفظ الملاحظة', disabled: true, attrs: { 'data-ap-cm-save': uid } });
      ta.addEventListener('input', () => { save.disabled = ta.value.trim() === (same('cm') || '').trim(); });
      save.addEventListener('click', () => { const v = ta.value.trim(); if (patchAll({ cm: v })) { save.disabled = true; toast(v ? 'الملاحظة اتحفظت' : 'الملاحظة اتشالت', 'success'); } else toast('ماقدرناش نحفظ الملاحظة — الأوردر مش في صفحة الأوردرات أو في الأرشيف', 'error'); });
      note = h('div', { class: 'ap-sc-fld' }, h('label', { class: 'ap-sc-l', for: 'ap-cm-' + uid }, 'ملاحظة'), ta, h('div', { class: 'ap-sc-act' }, save));
    } else note = h('div', { class: 'ap-sc-ro' }, h('span', null, 'ملاحظة'), h('b', null, cm || '—'));
    return h('footer', { class: 'ap-sc-f', 'data-ap-sc-foot': uid }, h('div', { class: 'ap-sc-fld ap-sc-date' }, date), note);
  };
  // the card itself — the same in a maker's late orders and in the order's own view: o.num (the number — a link or plain), o.who (the
  // order / the customer or the maker), o.tags (age, delay), o.line (a product's row)
  // the tone is `tone-late` / `tone-risk` (Safwat 3 Dec — «مش كلهم شبه بعض»): a bare `late` met the page-wide `.late` (an inline red
  // word) and turned the late cards into a row of three — head, products and foot side by side
  const subCard = (g, o) => h('article', Object.assign({ class: 'ap-sc' + (o.tone ? ' tone-' + o.tone : ''), 'data-ap-sub': g.sid || '', 'data-ap-tone': o.tone || null }, o.attrs || {}),
    h('header', { class: 'ap-sc-h' },
      h('div', { class: 'ap-sc-id' }, h('span', { class: 'ap-sc-k' }, g.sid ? 'الأوردر الفرعي' : 'الأوردر'), o.num),
      h('div', { class: 'ap-sc-who' }, (o.who || []).filter(Boolean)),
      h('div', { class: 'ap-sc-tags' }, (o.tags || []).filter(Boolean))),
    h('div', { class: 'ap-sc-lines' }, h('div', { class: 'ap-sc-lh' }, g.rows.length > 1 ? g.rows.length + ' منتجات' : 'المنتج'), g.rows.map(o.line)),
    subFoot(g));
  const fmtDay = (d) => { const D0 = window.IbtekrDomain; return D0 && D0.formatDateNumeric ? D0.formatDateNumeric(d) : d; };
  const digits = (p) => String(p || '').replace(/\D/g, '');
  const waOf = (p) => { const d = digits(p); return d.length >= 10 && !/•|\*/.test(String(p)) ? 'https://wa.me/' + (d.startsWith('0') ? '2' + d : d) : null; };
  const copy = (t, said) => { try { navigator.clipboard.writeText(String(t)).then(() => toast(said || 'اتنسخ', 'success'), () => toast('مقدرتش أنسخ — حدّده وانسخه', 'error')); } catch (e) { toast('مقدرتش أنسخ', 'error'); } };
  // 2026-12-15-chat-popup.md decision 3: «واتساب» opens customer service's chat popup over this one (the wa.me link only for a member
  // without customer service); `chat` = { kind: 'order' | 'vendor', id }
  const chatOpen = () => { const O = window.IBChatOpen; return O && O.can() ? O : null; };
  const phoneEl = (p, chat) => (p ? h('span', { class: 'ap-ph' }, h('bdi', { dir: 'ltr' }, p),
    waOf(p) ? h('button', { type: 'button', class: 'ap-mini', 'data-ap-copy': '', onClick: () => copy(p, 'اتنسخ الرقم') }, 'نسخ') : null,
    waOf(p) || (chat && chatOpen()) ? h('a', { class: 'ap-mini', href: waOf(p) || '#', target: '_blank', rel: 'noopener', 'data-ap-wa': chat ? chat.kind : null,
      onClick: (e) => { const O = chat && chatOpen(); if (O) { e.preventDefault(); O[chat.kind](chat.id); } } }, 'واتساب') : null) : '—');
  const orderOf = (entity) => { const m = /^orders\/([\w-]+)$/.exec(String(entity || '')); return m ? m[1].replace(/^IB-/i, '') : null; };
  const convOf = (entity) => { const m = /^cs\/([0-9a-f-]{36})$/i.exec(String(entity || '')); return m ? m[1] : null; };
  const noteOf = (a) => { const m = /^note:(\d+)$/.exec(String(a.entityId || '')); return m ? Number(m[1]) : null; };
  // «آخر التريندات» (0175 — the trends from free sources): the alert is a batch of new trends (entity_id «tr:<batch>»)
  const trendOf = (a) => { const m = /^tr:([0-9a-f-]{36})$/i.exec(String(a.entityId || '')); return m ? m[1] : null; };
  // a team request (entity «tickets/TKT-0120») or an HR request / overtime the alert names by its row (entity_id «req:91» / «reqot:7»)
  const pad4 = (n) => String(n).padStart(4, '0');
  const reqOf = (a) => { const t = /^tickets\/(TKT-\d+)$/.exec(String(a.entity || '')); const e = String(a.entityId || '');
    const r = /^req:(\d+)$/.exec(e); const o = /^reqot:(\d+)$/.exec(e);
    return t ? { code: t[1] } : r ? { hr: 'HR-' + pad4(r[1]) } : o ? { ot: 'OT-' + pad4(o[1]) } : null; };
  const TR_SRC = { youtube: 'يوتيوب', google: 'بحث جوجل', instagram: 'إنستجرام', tiktok: 'تيك توك', facebook: 'فيسبوك', web: 'موقع' };
  const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('en-US');
  const trendList = (items, err) => (err ? [h('p', { class: 'ap-note' }, err)] : !items.length ? [h('p', { class: 'ap-note' }, 'التريندات دي مابقتش موجودة.')]
    : [h('ul', { class: 'ap-trends-l' }, items.slice(0, 20).map((r) => h('li', null, h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', 'data-ap-trend': r.platform }, h('b', null, r.title)),
      h('small', null, [TR_SRC[r.platform] || r.source, r.author, r.views != null ? n0(r.views) + ' مشاهدة' : r.likes != null ? n0(r.likes) + ' لايك' : '', r.kind === 'search' ? r.summary : ''].filter(Boolean).join(' · ')))))]);

  function open(a, x) {
    x = x || {}; if (U().closePopover) U().closePopover();
    const stack = []; let m = null;
    const title = String(a.title || (a.vendorLate ? a.vendorLate : 'تنبيه'));
    const lv = LV[x.lv] || null;
    const head = () => h('div', { class: 'ap-head', 'data-ap-head': '' }, x.avEl ? x.avEl(Object.assign({ tone: 'neutral', icon: 'bell' }, x)) : null,
      h('span', { class: 'ap-ht' }, h('b', null, title), x.when ? h('small', null, x.when) : null), lv ? h('span', { class: 'ap-lv ' + lv[1] }, x.lvWord || lv[0]) : null);
    const back = () => h('button', { type: 'button', class: 'ap-back', 'data-ap-back': '', onClick: () => { stack.pop(); draw(); } }, I('chevR'), 'رجوع للتنبيه');
    const push = (name, fn) => { stack.push({ name, fn }); draw(); };
    // a page = a view saying where it goes; only its button leaves the popup
    const pageView = (hash, what) => () => [back(), h('div', { class: 'ap-go', 'data-ap-page': hash }, h('b', null, (x.labelOf && x.labelOf(hash)) || 'الصفحة'), h('span', null, what || 'هتتفتح الصفحة على الحاجة دي.'),
      h('span', { class: 'ap-note' }, 'الضغطة دي بس هي اللي بتقفل البوب أب وتفتح الصفحة.'),
      h('div', null, U().Button({ type: 'primary', label: 'روح للصفحة', attrs: { 'data-ap-goto': '' }, onClick: () => { m.close(); if (x.go) x.go(hash); } }))), null];
    // 2026-11-29-requests-alerts.md decision 4 (Safwat — «لما ادوس روح للاوردر يعملي فلتر برقم الاوردر بس — لما ادوس افتح في صفحة الاوردارات -
    // يوديني علي صفحة الاودرارت و متلفترة بالاوردر ده اكني عامل عليه سيرش»): the orders page on this order alone, its number in the search
    const ordersPageBtn = (id) => U().Button({ label: 'افتح في صفحة الأوردرات', attrs: { 'data-ap-act': 'orders-page' }, onClick: () => { m.close(); if (x.go) x.go('orders/' + id); } });
    // decision 3 (Safwat — «ف التنبيهات اي طلب سحب او فريق او اي طلب او اوردر يكون فيه زر تفاصيل الطلب يفتحلي بوب اب التفاصيل و اقدر اخد اكشن منه»):
    // a withdrawal request's alert (wd: / wdw: on a maker) opens the request's own popup (the makers' accounts' «تقرير مختصر» on its box)
    const wdOf = (al) => { const w = /^wdw?:(\d+)$/.exec(String(al.entityId || '')); const v = al.meta && al.meta.g === 'vendor' && al.meta.gid ? String(al.meta.gid) : null; return w && v ? { id: w[1], vendor: v } : null; };

    // ---- an order: its facts, editable (the order page's own writes — a status that asks for a reason / a rating asks it the same way)
    const orderView = (id) => () => {
      const O = OA(); const o = O && O.get ? O.get(id) : null;
      if (!o) return [back(), U().InlineNote({ kind: 'info', children: 'الأوردر IB-' + id + ' مش في صفحة الأوردرات دلوقتي (اتقفل أو برّه الفترة).' }), null];
      // the orders archive (0182 — decision 9): an archived order is shown, never changed, until it is taken out of the archive
      const can = !o.arch && !!(window.IBDirectory && window.IBDirectory.perm && window.IBDirectory.perm('orders.status') === 'F');
      const sel = (id2, val, list, on) => { const s = h('select', { class: 'ap-sel', id: id2, disabled: !can }, list.map((v) => h('option', { value: v, selected: v === val }, v))); s.addEventListener('change', () => on(s.value, s)); return s; };
      // Safwat 13 Dec: every main status here, «ملغي» · «استرجاع» · «فشل» too — the reason / rating popup opens over this one (OrdersApp.setStatus)
      const stList = O.statuses ? O.statuses() : [];
      if (o.st && !stList.includes(o.st)) stList.unshift(o.st);
      const stNow = () => { const x = O.get(o.id); return x ? x.stc || x.st : o.stc || o.st; };
      const stSel = sel('ap-st', o.stc || o.st, stList, (v, s) => { const r = O.setStatus ? O.setStatus(o.id, v, () => { s.value = stNow(); }) : O.aiUpdate({ id: o.id, status: v }); if (r !== true) s.value = stNow(); });
      const cfSel = sel('ap-cf', o.cf, O.confirms ? O.confirms() : [o.cf], (v, s) => { const r = O.aiUpdate({ id: o.id, confirm: v }); if (r !== true) s.value = o.cf; });
      // Safwat 28 Nov («نحط صور المنتجات في تفاصيل الاوردرات و نراجع ان التصميم معمول بشكل منظم و احترافي»): the order's head with its
      // states, the money in one strip, the customer and the order side by side, and the products by sub-order — each with its picture
      const money = moneyOf;
      const subsN = new Set(o.subs.map((s) => s.sid || s.vendor || '')).size;
      const strip = h('div', { class: 'ap-money', 'data-ap-money': '' }, [['الإجمالي', money(o.tot)], ['العربون', money(o.dep)], ['المتبقي', money(Math.max(0, (o.tot || 0) - (o.dep || 0))), 'hi'],
        ['الأوردرات الفرعية', String(subsN)]].map(([k, v, c]) => h('div', { class: 'ap-m' + (c ? ' ' + c : '') }, h('span', null, k), h('b', null, v))));
      const field = (k, v) => h('div', { class: 'ap-f' }, h('span', null, k), h('div', null, v));
      const cust = h('div', { class: 'ap-card' }, h('h4', null, I('users'), 'العميل'), field('الاسم', o.name || '—'), field('الموبايل', phoneEl(o.phone, { kind: 'order', id: o.id })),
        o.addr || o.city ? field('العنوان', [o.city, o.addr].filter(Boolean).join(' — ')) : null);
      const ord = h('div', { class: 'ap-card' }, h('h4', null, I('package'), 'الأوردر'), field('حالة الأوردر', stSel), field('التأكيد', cfSel),
        field('التاريخ', (o.date || '—') + ' · عمره ' + o.age + ' يوم'), can ? null : h('p', { class: 'ap-note', 'data-ap-arch': o.arch ? '' : null }, o.arch ? 'الأوردر ده في الأرشيف — عشان تعمل أي إجراء طلّعه من الأرشيف (من تاب «الأرشيف» في صفحة الأوردرات).' : 'التعديل محتاج صلاحية تعديل حالة الأوردرات.'));
      // Safwat 12 Dec («احط تعليقات خدمة العملاء في البوباب بتاع تفاصيل الاوردرات من التنبيهات بحيث خدمة تقدر تضيف تعليق او تعدلو لو مكتوب»):
      // the order's «تعليق خدمة العملاء» (orders.note — the orders page's own field) under the two cards; written by the page's own patch
      // (OrdersApp.patch → patchOrder — orders.edit ≠ N on the server), «حفظ» shows once the text changed; an archived order is read only
      const canNote = !o.arch && !!(window.IBDirectory && window.IBDirectory.perm && window.IBDirectory.perm('orders.edit') !== 'N');
      const noteBox = (() => {
        const was = o.note || '';
        const head = h('h4', null, I('note'), 'تعليق خدمة العملاء');
        if (!canNote) return h('div', { class: 'ap-card ap-cs-note', 'data-ap-note': '' }, head, h('p', { class: 'ap-cs-txt' }, was || '—'));
        const ta = h('textarea', { class: 'textarea ap-sc-note', id: 'ap-csn-' + o.id, rows: 2, maxlength: 2000, placeholder: 'تعليق مهم عن الأوردر', 'aria-label': 'تعليق خدمة العملاء IB-' + o.id });
        ta.value = was;
        const save = U().Button({ size: 'sm', type: 'primary', label: 'حفظ التعليق', disabled: true, attrs: { 'data-ap-note-save': '' } });
        ta.addEventListener('input', () => { save.disabled = ta.value.trim() === (o.note || '').trim(); });
        save.addEventListener('click', () => { const v = ta.value.trim(); if (O.patch && O.patch(o.id, { note: v })) { o.note = v; save.disabled = true; toast(v ? 'التعليق اتحفظ' : 'التعليق اتشال', 'success'); }
          else toast('ماقدرناش نحفظ التعليق — الأوردر مش في صفحة الأوردرات أو في الأرشيف', 'error'); });
        return h('div', { class: 'ap-card ap-cs-note', 'data-ap-note': '' }, h('label', { for: 'ap-csn-' + o.id }, head), ta, h('div', { class: 'ap-sc-act' }, save));
      })();
      const line = (s) => prodLine(s, s.open && can);
      const groups = []; o.subs.forEach((s) => { const k = String(s.sid || s.vendor || ''); let g = groups.find((x) => x.k === k); if (!g) groups.push(g = { k, sid: s.sid, vendor: s.vendor, rows: [] }); g.rows.push(s); });
      const worst = (rows) => { const open = rows.filter((s) => s.open); if (!open.length) return chip('مقفول', ''); const d = open.some((s) => s.delivery === 'late') ? 'late' : open.some((s) => s.delivery === 'risk') ? 'risk' : 'ok'; return dlChip(d); };
      const lines = h('div', { class: 'ap-groups' }, groups.map((g) => subCard(Object.assign({ id: o.id }, g), {
        num: h('b', { class: 'ap-sc-n' }, h('bdi', { dir: 'ltr' }, '#' + (g.sid || o.id))),
        who: [h('span', { class: 'ap-sc-c', title: g.vendor || '' }, I('package'), g.vendor || '—')], tags: [worst(g.rows)], line })));
      return [back(),
        h('div', { class: 'ap-ohead' }, h('div', { class: 'ap-ot' }, h('b', null, 'الأوردر ', h('bdi', { dir: 'ltr' }, 'IB-' + o.id)), h('span', null, o.name || '')),
          h('div', { class: 'ap-pills' }, chip(o.stc || o.st || '—', 'st'), chip(o.cf || '—', o.cf === 'غير مؤكد' ? 'warn' : ''), o.delivery && o.delivery !== 'ok' ? dlChip(o.delivery) : null)),
        strip,
        h('div', { class: 'ap-two' }, cust, ord),
        noteBox,
        sec('المنتجات (' + o.subs.length + ')', lines),
        [U().Button({ label: 'كل تفاصيل الأوردر', icon: 'external', attrs: { 'data-ap-full': '' }, onClick: () => { if (O.peek) O.peek(o.id); } }),
          ordersPageBtn(o.id)]];
    };

    // ---- a request (Safwat 28 Nov — «اي طلب يحصل علي السيستم بناء علي الادوار يجي في التنبيهات و يبقا فيه موافقة او رفض» · «بدل افتح طلبات
    // الفريق تبقا افتح تفاصيل الطلب و لو كان مشكلة اقدر اغير حالتو و لو طلب في موافقة او رفض يطلعولي بحيث المستخدم يقدر ياخد اكشن علي حالة
    // الطلبات ايناكان نوعها»; 2026-11-28-hr-requests.md decision 3): an HR request / an overtime answered by whoever decides it (the HR page's
    // own «موافقة» / «رفض» — the server checks), a team request's status set as the requests page sets it; its drawer over the page by a click
    const RS = () => window.IBReqState;
    const HRP = () => { const P = window.IBPages && window.IBPages.all ? window.IBPages.all() : {}; return P.hr && P.hr.api; };
    const reqNow = (ref) => { const R = RS(); const f = R ? R.find(ref) : { t: null, rq: null, ot: null, code: ref.code || null };
      const st = R ? (f.rq ? R.ofRow('hr', f.rq) : f.ot ? R.ofRow('ot', f.ot) : null) : null; return Object.assign(f, { st }); };
    // «موافقة» / «رفض» for the one who decides: the HR page's own buttons (its popups ask the minutes / the reason over this one)
    const decideBtns = (f) => {
      const P = HRP(); if (!P || !f.st || !RS().canDecide(f.st)) return [];
      if (f.st.kind === 'ot') return [U().Button({ type: 'primary', icon: 'check', label: f.ot.kind === 'rest_day' ? 'وافق على يوم الراحة' : 'وافق على الوقت الإضافي', attrs: { 'data-ap-approve': '' }, onClick: () => P.otAdd(f.ot) }),
        U().Button({ label: 'رفض', attrs: { 'data-ap-reject': '' }, onClick: () => P.otReject(f.ot) })];
      return [U().Button({ type: 'primary', icon: 'check', label: 'موافقة', attrs: { 'data-ap-approve': '' }, onClick: () => P.decide(f.rq, 'موافق') }),
        U().Button({ label: 'رفض', attrs: { 'data-ap-reject': '' }, onClick: () => P.rejectReq(f.rq) })];
    };
    const whenOf = (iso) => (iso ? new Date(iso).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }) : ''); // the system's digits
    const lab = (list, v) => ((list || []).find((y) => y[0] === v) || [null, v])[1];
    // one line on the alert's first screen: what it is and where it stands
    const reqLine = (f) => {
      const TK = window.IbtekrTickets; const t = f.t; const stc = f.st ? chip(f.st.label, { open: 'warn', yes: 'ok', no: 'err', off: '' }[f.st.key])
        : t && TK ? chip(lab(TK.STATUSES, t.status), t.status === 'resolved' || t.status === 'closed' ? 'ok' : t.status === 'open' ? 'warn' : '') : null;
      const what = f.rq ? f.rq.type + (HRP() && HRP().reqPeriod ? ' — ' + HRP().reqPeriod(f.rq) : '') : f.ot ? (f.ot.kind === 'rest_day' ? 'شغل يوم راحة' : 'وقت إضافي') + ' — ' + (f.ot.date || '') : t ? t.title : '';
      return what || stc ? h('div', { class: 'ap-req', 'data-ap-req': f.st ? f.st.key : t ? t.status : '' }, stc, h('span', null, what)) : null;
    };
    const requestView = (ref) => () => {
      const f = reqNow(ref); const TA = window.IBTickets; const TK = window.IbtekrTickets; const KK = window.IBKit; const P = HRP(); const t = f.t;
      if (!t && !f.rq && !f.ot) return [back(), U().InlineNote({ kind: 'info', children: 'الطلب ده مش ظاهر عندك دلوقتي (اتقفل أو مش من صلاحياتك).' }), null];
      const body = []; const acts = decideBtns(f);
      const stNow = f.st ? [f.st.label, { open: 'warn', yes: 'ok', no: 'err', off: '' }[f.st.key]] : [lab(TK && TK.STATUSES, t.status), t.status === 'resolved' || t.status === 'closed' ? 'ok' : t.status === 'open' ? 'warn' : ''];
      body.push(h('div', { class: 'ap-ohead', 'data-ap-request': f.code || (f.rq && f.rq.id) || (f.ot && f.ot.id) },
        h('div', { class: 'ap-ot' }, h('b', null, f.code ? h('bdi', { dir: 'ltr' }, f.code) : null, f.code ? ' — ' : '', t ? t.title : f.rq ? f.rq.type : 'طلب وقت إضافي'),
          h('span', null, [f.rq ? 'طلب موارد بشرية' : f.ot ? 'وقت إضافي' : lab(TK && TK.TYPES, t.type), t && t.createdBy && t.createdBy.name ? 'من ' + t.createdBy.name : '', whenOf(t ? t.createdAt : f.rq ? f.rq.atIso : '')].filter(Boolean).join(' · '))),
        h('div', { class: 'ap-pills' }, chip(stNow[0], stNow[1]), t && t.priority && TK ? chip(lab(TK.PRIORITIES, t.priority), t.priority === 'urgent' || t.priority === 'high' ? 'err' : '') : null)));
      const facts = [];
      if (f.rq) facts.push(['النوع', f.rq.type], ['الفترة', P && P.reqPeriod ? P.reqPeriod(f.rq) : '—'], f.rq.amount != null ? ['المبلغ', n0(f.rq.amount) + ' ج.م'] : null, f.rq.note ? ['ملاحظة', f.rq.note] : null, f.rq.reason ? ['السبب', f.rq.reason] : null, f.rq.by ? ['بواسطة', f.rq.by] : null);
      if (f.ot) facts.push(['النوع', f.ot.kind === 'rest_day' ? 'شغل يوم راحة/عطلة — اليوم بيومين' : 'وقت إضافي'], ['اليوم', f.ot.date || '—'], f.ot.kind === 'rest_day' ? null : ['المدة', KK && KK.hrs ? KK.hrs(f.ot.minutes) : f.ot.minutes + ' دقيقة'], f.ot.note ? ['اشتغل على إيه', f.ot.note] : null);
      if (t) facts.push(['المسؤول', (t.assigneeMemberName ? t.assigneeMemberName + ' · ' : '') + (t.assigneeRole || '—')], t.orderId ? ['الأوردر', 'IB-' + t.orderId] : null, t.vendor ? ['المبتكر', t.vendor] : null, t.customer ? ['العميل', t.customer] : null);
      body.push(sec('تفاصيل الطلب', kv(facts.filter(Boolean)), t && t.description && !f.rq && !f.ot ? h('p', { class: 'ap-p' }, t.description) : null));
      if (f.st && f.st.key === 'open' && !acts.length) body.push(h('p', { class: 'ap-note' }, f.st.kind === 'ot' && f.ot.kind === 'rest_day' ? 'مستني موافقة الأدمن — يوم الراحة/العطلة موافقته للأدمن بس.' : 'مستني قرار المدير المباشر.'));
      if (f.st && f.st.key === 'open' && f.rq && P && P.cancelReq && KK && f.rq.member === KK.ME) acts.push(U().Button({ label: 'إلغاء الطلب', attrs: { 'data-ap-cancel': '' }, onClick: () => P.cancelReq(f.rq) }));
      // a team request (a problem): its status as the requests page sets it — the working states for whoever works it, «تم الحل» with its
      // outcome, «مغلق» for its opener and the admin; a closed one is reopened from its drawer (the reason asked there)
      if (!f.st && t && TA && TK && TA.canWork && TA.canWork(t) && t.status !== 'closed') {
        const closer = TA.canClose && TA.canClose(t); const done = t.status === 'resolved';
        const opts = TK.STATUSES.filter(([k]) => k === t.status || (k === 'closed' ? closer : k === 'resolved' ? true : !done));
        const run = (p, ok) => Promise.resolve(p).then((r) => { if (r && r.ok === false) toast(r.message || 'ماتسجّلش — جرّب تاني', 'error'); else toast(ok, 'success'); return r; });
        const sel = h('select', { class: 'ap-sel', id: 'ap-tk-st', 'aria-label': 'حالة الطلب' }, opts.map(([k, l]) => h('option', { value: k, selected: k === t.status ? true : null }, l)));
        sel.addEventListener('change', () => { const v = sel.value; sel.value = t.status; if (v === t.status) return;
          if (v === 'resolved') { KK.form({ title: 'تم حل الطلب ' + t.id + '؟', values: { outcome: '', note: '' }, fields: (g, e, set) => [KK.field.select('outcome', 'نتيجة الحل', TK.OUTCOMES, g, e, set, { required: true }), KK.field.area('note', 'ملاحظة الإغلاق', g, e, set)],
            validate: (g) => KK.req(g, ['outcome'], { outcome: 'اختار نتيجة الحل' }), submitLabel: 'تأكيد الحل', submit: (g) => run(TA.resolve(t.id, { outcome: g.outcome, note: g.note || '' }), 'الطلب اتحوّل لـ «تم الحل».') }); return; }
          if (v === 'closed') { KK.confirm({ title: 'إغلاق نهائي', text: 'هيتقفل الطلب ' + t.id + ' نهائيًا. تقدر تعيد فتحه بعدين بسبب لو المشكلة رجعت.', okType: 'danger', okLabel: 'إغلاق نهائي', onOk: () => run(TA.close(t.id), 'الطلب اتقفل.') }); return; }
          run(TA.setStatus(t.id, v), 'حالة الطلب اتغيّرت.'); });
        body.push(sec('حالة الطلب', h('label', { class: 'ap-f', for: 'ap-tk-st' }, h('span', null, 'الحالة'), h('div', null, sel))));
      }
      const here = window.IbtekrApp && (window.IbtekrApp.openTicketHere || window.IbtekrApp.openTicket);
      if (f.code && here) acts.push(U().Button({ label: 'افتح الطلب كامل', icon: 'external', attrs: { 'data-ap-full': '' }, onClick: () => { m.close(); here(f.code); } }));
      return [back(), ...body, acts];
    };

    // ---- a conversation (Safwat 14 Dec — «خلي في بوباب فتح المحادثة علي الواتساب المستخدم يقدر يرد علي العميل مباشرة كانها محادثة»):
    // the messages as a chat and the reply box right under them — the same IBCS data customer service holds (no extra read), its live
    // signal redraws the bubbles while the popup is open, and the send is customer service's own (IBCS.send: the conversation's number,
    // its rules, the 24-hour window). The assistant's draft (a CS late note) is in the box; nothing goes out but by «ابعت».
    const CHAT_N = 30;
    const isMetaConv = (C, v) => { if (!v || v.seg === 'comments') return false; if (v.platform === 'messenger' || v.platform === 'instagram') return true;
      const all = (C.data && C.data.channels) || {}; const ch = Array.isArray(all) ? all.find((x) => x.id === v.channel) : all[v.channel]; return !!(ch && ch.kind === 'meta'); };
    const bubbleOf = (y) => h('span', { class: 'ap-bub ' + (y.t === 'in' ? 'in' : 'me') + (y.t === 'auto' ? ' auto' : '') + (y.delivery === 'failed' ? ' fail' : ''), 'data-ap-msg': y.t },
      y.text || '(مرفق)', h('small', null, [y.time, y.t === 'auto' ? 'رد آلي' : y.t === 'out' && y.author ? y.author : null, y.delivery === 'failed' ? 'ماوصلتش' : y.delivery === 'queued' ? 'بتتبعت…' : null].filter(Boolean).join(' · ')));
    const chatEl = (convId, withDraft) => {
      const C = window.IBCS; const v0 = C && C.conv ? C.conv(convId) : null; if (!v0) return null;
      const log = h('div', { class: 'ap-bubbles ap-chat-log', 'data-ap-chat-log': '', role: 'log', 'aria-live': 'polite', 'aria-label': 'آخر الرسايل' });
      const warn = h('p', { class: 'ap-note warn', 'data-ap-window': '', hidden: true }, 'عدّى 24 ساعة من آخر رسالة ' + (v0.seg === 'vendors' ? 'للمبتكر' : 'للعميل') + ' — الرسالة الحرة ممكن ماتوصلش. ابعت قالب من «افتح المحادثة».');
      const fill = () => {
        const v = C.conv(convId); if (!v) return;
        const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
        const L = (v.msgs || []).filter((y) => y.t === 'in' || y.t === 'out' || y.t === 'auto').slice(-CHAT_N);
        log.replaceChildren(...(L.length ? L.map(bubbleOf) : [h('p', { class: 'ap-note' }, 'مفيش رسايل.')]));
        const W = window.IbtekrCS; warn.hidden = !(isMetaConv(C, v) && W && W.windowOpen && !W.windowOpen(v.lastIn, Date.now()));
        if (atEnd || !log.dataset.drawn) log.scrollTop = log.scrollHeight; log.dataset.drawn = '1';
      };
      const onCs = () => { if (!log.isConnected) { window.removeEventListener('ib:cs', onCs); return; } fill(); };
      window.addEventListener('ib:cs', onCs); requestAnimationFrame(fill); fill();
      const can = C.can && C.can().reply;
      const ta = h('textarea', { class: 'input', id: 'ap-reply', rows: 2, 'aria-label': 'الرد', placeholder: v0.seg === 'vendors' ? 'اكتب ردك للمبتكر…' : 'اكتب ردك للعميل…' });
      ta.value = withDraft && window.IBAlerts && window.IBAlerts.draftOf ? window.IBAlerts.draftOf(a.body) : '';
      const go = async () => {
        const t = ta.value.trim(); if (!t) { toast('اكتب الرد الأول', 'error'); ta.focus(); return; }
        send.disabled = true; ta.value = ''; const r = await C.send(convId, t); send.disabled = false; fill();
        if (!r || r.ok === false) { ta.value = t; toast((r && r.message) || 'الرد ماتبعتش', 'error'); }
        ta.focus();
      };
      const send = U().Button({ type: 'primary', icon: 'send', label: 'ابعت', attrs: { 'data-ap-send': '' }, onClick: go });
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } });
      const box = can ? h('div', { class: 'ap-composer', 'data-ap-composer': '' }, ta, send) : h('p', { class: 'ap-note' }, 'الرد محتاج صلاحية «رد» في خدمة العملاء.');
      return sec('المحادثة' + (v0.handle ? ' — ' + v0.handle : ''), log, warn, box, can ? h('p', { class: 'ap-note' }, 'Enter يبعت · Shift+Enter سطر جديد — بيتبعت من رقم المحادثة نفسها.') : null);
    };
    const replyView = (convId) => () => [back(), chatEl(convId, true), null];
    // a maker's late and about-to-be orders as sub-order cards — his late alert's body, and his message alert's «أوردراته المتأخرة»
    const lateSec = (rows) => { const can = may();
        const groups = []; rows.forEach((r) => { const k = r.id + '|' + (r.sid || ''); let g = groups.find((y) => y.k === k); if (!g) groups.push(g = { k, id: r.id, sid: r.sid, name: r.name, age: r.age, rows: [] }); g.rows.push(r); });
        const worst = (L) => (L.some((r) => r.state === 'late') ? 'late' : 'risk');
        const lateN = groups.filter((g) => worst(g.rows) === 'late').length; const riskN = groups.length - lateN;
        const said = [lateN ? lateN + ' متأخر' : '', riskN ? riskN + ' قابل للتأخير' : ''].filter(Boolean).join(' · ');
        return sec('أوردراته المتأخرة والقابلة للتأخير (' + groups.length + ')' + (said && groups.length > 1 ? ' — ' + said : ''), groups.length ? h('div', { class: 'ap-groups', 'data-ap-late': String(groups.length) },
          groups.map((g) => subCard(g, { tone: worst(g.rows), attrs: { 'data-ap-late-order': g.id },
            num: h('button', { type: 'button', class: 'ap-lnk', 'data-ap-order': g.id, title: 'تفاصيل الأوردر', onClick: () => push('order', orderView(g.id)) }, h('bdi', { dir: 'ltr' }, '#' + (g.sid || g.id))),
            who: [g.sid && String(g.sid) !== String(g.id) ? h('span', { class: 'ap-sc-o' }, 'من الأوردر ', h('bdi', { dir: 'ltr' }, 'IB-' + g.id)) : null,
              g.name ? h('span', { class: 'ap-sc-c', title: g.name }, I('users'), g.name) : null],
            tags: [h('span', { class: 'ap-chip age' }, I('clock'), 'عمره ' + g.age + ' يوم'), dlChip(worst(g.rows))],
            line: (r) => prodLine(r, can) }))) : h('p', { class: 'ap-note' }, 'مفيش أوردرات متأخرة له دلوقتي.'));
    };
    const msgsEl = (convId) => chatEl(convId, true);

    // ---- an assistant's note: its chat, inside the popup (the assistant answers through its own chat on the server)
    const chatView = (noteId, agent) => () => {
      const box = h('div', { class: 'ap-bubbles', 'data-ap-chat': '' }, h('span', { class: 'ap-bub in' }, String(a.body || a.title || '')));
      const inp = h('input', { class: 'input', id: 'ap-ask', type: 'text', placeholder: 'اكتب رسالتك للمساعد…', 'aria-label': 'رسالتك للمساعد' });
      let chatId = null;
      const ask = U().Button({ type: 'primary', icon: 'send', label: 'ابعت', attrs: { 'data-ap-ask': '' }, onClick: async () => {
        const q = inp.value.trim(); const Mk = window.IBMarketing; if (!q) return;
        if (!Mk || !Mk.agentAsk) { push('page', pageView('ai-' + agent, 'شات المساعد هيتفتح في صفحته.')); return; }
        box.append(h('span', { class: 'ap-bub me' }, q)); inp.value = ''; ask.disabled = true;
        // an alert that is no note of the assistant's (a fault, the storage, the trends …) starts a new chat with what the member wrote
        // — the alert's own line is the system's data: it stays on the screen and is never added to his message (an outside brain
        // gets the member's words and the data kinds he shares — system-brain's rule)
        if (!chatId && noteId != null && window.IBAlerts && window.IBAlerts.noteChat) chatId = await window.IBAlerts.noteChat(noteId);
        const r = await Mk.agentAsk(agent, chatId, q); ask.disabled = false;
        if (r && r.ok && r.chat) chatId = r.chat.id;
        const last = r && r.ok && Array.isArray(r.turns) ? r.turns.filter((t) => t.role !== 'user').pop() : null;
        if (r && r.ok && r.need && r.need.length) box.append(h('span', { class: 'ap-bub in' }, 'محتاج موافقتك على بيانات — كمّل في شات المساعد.'));
        else box.append(h('span', { class: 'ap-bub in' }, last ? String(last.text || '') : (r && r.message) || 'المساعد ماردّش — جرّب تاني.'));
      } });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask.click(); } });
      return [back(), sec('شات المساعد', box, inp, h('div', null, ask)), null];
    };

    // ---- the first view: the alert itself and what it is about
    // Bosta's Wednesday transfer alert (task 6 — notify's entity «bosta-cashout/<the Wednesday>»)
    const execBack = (x) => /^mx:back:\d+$/.test(String((x && x.entityId) || '')) && !!(x.meta && x.meta.g === 'vendor' && /^[0-9a-f-]{36}$/i.test(String(x.meta.gid || '')));
    const cashOf = (x) => { const mm = /^bosta-cashout\/(\d{4}-\d{2}-\d{2})$/.exec(String((x && x.entity) || '')); return mm ? mm[1] : null; };
    const mainView = () => {
      const body = []; const acts = [];
      const card = x.card && window.IBNtfCard ? window.IBNtfCard.el(Object.assign({}, x.card, { onNum: (id) => push('order', orderView(id)) })) : null;
      const txt = String(a.body || a.sub || '').trim(); const cardOk = card && card.textContent.trim();
      // the assistant the alert comes from (Safwat 1 Dec — «معلومات» by each assistant's role, «تحديث» through the general manager — 2026-12-02-ai-alerts.md)
      const Mk0 = window.IBMarketing; const owner = a.meta && a.meta.g === 'agent' && /^[a-z0-9_]{1,40}$/.test(String(a.meta.gid || '')) ? String(a.meta.gid) : null;
      const ownerRow = owner && Mk0 && Mk0.agentOf ? Mk0.agentOf(owner) : null; const ownerName = owner ? String((ownerRow && ownerRow.name) || a.meta.gname || '').replace(/[<>]/g, '').slice(0, 60) : '';
      // the alert itself, one block (decision 7): whose it is (the mark, the name, when, the level), who it comes from when an assistant
      // sent it, then its card (the rule's template) or its words. A maker's name is in the head already: his card starts at his phone.
      if (card) { const nm = card.querySelector('[data-ntf-name]'); if (nm && nm.textContent.trim() === title.trim()) nm.hidden = true; }
      body.push(h('section', { class: 'ap-alert', 'data-ap-alert': '', 'aria-label': 'التنبيه' }, head(),
        ownerName ? h('span', { class: 'ap-from', 'data-ap-from': owner }, I('sparkle'), 'التنبيه — من «' + ownerName + '»') : null,
        cardOk ? h('div', { class: 'ap-card-in' }, card) : txt ? h('p', { class: 'ap-p' }, txt) : null));
      const oid = orderOf(a.entity); const cv = convOf(a.entity); const nt = noteOf(a); const tb = trendOf(a);
      if (a.vendorLate) {
        // his late and about-to-be orders, a card for each sub-order (decision 8): its number (opens the order inside the popup), the
        // customer, the order's age and the delay; under it each product with its picture and its status — changed right here by
        // whoever may change an order's status
        const rows = x.lateRows ? x.lateRows(a.vendorLate, a.kind || 'all') : [];
        body.push(lateSec(rows));
        if (x.lateShare) acts.push(U().Button({ type: 'primary', icon: 'share', label: 'مشاركة مع المبتكر', disabled: !rows.length, attrs: { 'data-ap-act': 'share' }, onClick: () => x.lateShare(a.vendorLate, a.kind || 'all') }));
        if (a.vendorId && x.openVendor) acts.push(U().Button({ label: 'افتح ملف المبتكر', attrs: { 'data-ap-act': 'maker' }, onClick: () => push('page', () => [back(), h('div', { class: 'ap-go' }, h('b', null, 'ملف ' + a.vendorLate), h('span', null, 'ملف المبتكر بيتفتح فوق الصفحة اللي إنت فيها.'),
          h('div', null, U().Button({ type: 'primary', label: 'افتح الملف', attrs: { 'data-ap-goto': '' }, onClick: () => { m.close(); x.openVendor(a.vendorId); } }))), null]) }));
      } else if (execBack(a)) { // 0246 (Safwat 13 Dec): the maker is back under his execution limit — «رجّع المنتجات» or «بعدين» (his file keeps the button)
        const vid = String(a.meta.gid); const MX = window.IBMakerExec; const can = !!(MX && MX.canResume && MX.canResume());
        body.push(sec('منتجاته على الموقع', h('p', { class: 'ap-note', 'data-ap-exec': vid }, 'منتجاته المنشورة اتحوّلت درافت لما وصل للحد الأقصى للتنفيذ، ودلوقتي شغله «قيد التنفيذ» نزل. «رجّع المنتجات» بيرجّع اللي السيستم قفله بس منشور تاني على الموقع.' + (can ? '' : ' (محتاج صلاحية تعديل المبتكرين أو المنتجات)'))));
        const go = U().Button({ type: 'primary', icon: 'undo', label: 'رجّع المنتجات', disabled: !can, attrs: { 'data-ap-act': 'exec-resume' }, onClick: async () => {
          go.disabled = true; const r = await MX.resume(vid);
          if (r && r.ok) { m.close(); toast(r.published ? 'رجع ' + r.published + ' منتج منشور' + (r.still ? ' — ولسه عند الحد، فمش هيتقفل تاني لحد ما شغله يقل' : '') : 'مفيش منتجات كانت مستنية', 'success'); }
          else { go.disabled = false; toast((r && r.message) || 'ماقدرتش أرجّع المنتجات — جرّب تاني', 'error'); } } });
        acts.push(go);
        acts.push(U().Button({ label: 'بعدين', attrs: { 'data-ap-act': 'later' }, onClick: () => m.close() }));
      } else if (cashOf(a)) { // the shipping plan task 6 (decision 13): Bosta's Wednesday transfer — the week's numbers, «حولت» / «لسه»
        const wk = cashOf(a); const T = window.IBTracking; const M = window.IBShipManual;
        const box = h('div', { class: 'ap-cash', 'data-ap-cash': wk }, h('p', { class: 'ap-note' }, 'بنحسب الفترة…'));
        body.push(sec('تحويل بوسطة', box));
        const can = !!(M && M.canMoney && M.canMoney());
        const go = U().Button({ type: 'primary', icon: 'wallet', label: 'حولت', disabled: true, attrs: { 'data-ap-act': 'cashout' } });
        const fmt = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
        if (T && T.cashoutInfo) T.cashoutInfo(wk).then((info) => {
          if (!info || !info.ok) { box.replaceChildren(h('p', { class: 'ap-note' }, 'ماقدرتش أحسب الفترة — جرّب تاني.')); return; }
          const done = info.recorded;
          box.replaceChildren(h('div', { class: 'ap-money' }, ...[['الشحنات', (info.from ? 'من ' + fmtDay(info.from) : 'من الأول') + ' لحد ' + fmtDay(info.to)], ['عددها', String(info.shipments || 0)]]
              .concat(Number(info.carry) ? [['صافيها', fmt(info.net)], ['فاضل من التحويل اللي فات', fmt(info.carry)]] : []).concat([['المطلوب تحويله', fmt(info.amount)]])
              .concat(done ? [['اتسجّل', fmt(done.amount) + ' على «' + done.account + '»']] : []).map(([k, v]) => h('div', { class: 'ap-m' }, h('span', null, k), h('b', null, v)))),
            done ? h('p', { class: 'ap-note', 'data-ap-cash-done': '' }, 'التحويل اتسجّل — مفيش تذكير تاني للفترة دي.') : !can ? h('p', { class: 'ap-note' }, 'تسجيل التحويل محتاج صلاحية «إضافة» في الحسابات.') : null);
          if (!done && can) { go.disabled = false; go.onclick = () => M.cashout(wk, info, () => { m.close(); }); }
        });
        acts.push(go);
        acts.push(U().Button({ label: 'لسه', attrs: { 'data-ap-act': 'later' }, onClick: () => m.close() }));
      } else if (a.meta && a.meta.smart) { // a saved report sent at its time (Safwat 1 Dec — dec1-requests 4.1): the same report, on the period it was sent for
        const mt = a.meta; const range = mt.from && mt.to ? { from: mt.from, to: mt.to } : null; const RP = window.IBReports;
        body.push(sec('التقرير', h('p', { class: 'ap-note', 'data-ap-smart': String(mt.smart) }, range ? 'عن الفترة ' + fmtDay(mt.from) + ' – ' + fmtDay(mt.to) + ' — بيتحسب من بيانات السيستم دلوقتي بصلاحياتك.' : 'عن كل الفترات — بيتحسب من بيانات السيستم دلوقتي بصلاحياتك.')));
        acts.push(U().Button({ type: 'primary', label: 'افتح التقرير', attrs: { 'data-ap-act': 'smart' }, onClick: () => { if (RP && RP.openById) RP.openById(String(mt.smart), range); } }));
      } else if (a.meta && a.meta.report && window.IBAlertReport && window.IBAlertReport.table) {
        body.push(window.IBAlertReport.table(a, (row) => { const o = orderOf(row.e); if (o) { push('order', orderView(o)); return; } const c = convOf(row.e); if (c) { push('reply', replyView(c)); return; } if (row.e) push('page', pageView(row.e)); }));
        acts.push(U().Button({ type: 'primary', icon: 'share', label: 'مشاركة / تحميل', attrs: { 'data-ap-act': 'share' }, onClick: () => window.IBAlertReport.share(a) }));
      } else if (oid) {
        acts.push(U().Button({ type: 'primary', label: 'تفاصيل الأوردر', attrs: { 'data-ap-act': 'order' }, onClick: () => push('order', orderView(oid)) }));
        acts.push(ordersPageBtn(oid));
      } else if (cv) {
        const ms = msgsEl(cv); if (ms) body.push(ms);
        // Safwat 14 Dec (cs-head-card decision 4): a maker's message — his late orders and his file from here, his brief is the card above
        const cvo = window.IBCS && window.IBCS.conv ? window.IBCS.conv(cv) : null; const mid = cvo && cvo.seg === 'vendors' ? cvo.who : null;
        const mrow = mid != null && window.IBVendors && window.IBVendors.store ? window.IBVendors.store.get(mid) : null;
        if (mrow && x.lateRows) acts.push(U().Button({ label: 'أوردراته المتأخرة', attrs: { 'data-ap-act': 'maker-late' }, onClick: () => push('late', () => [back(), lateSec(x.lateRows(mrow.name, 'all')), null]) }));
        if (mrow && x.openVendor) acts.push(U().Button({ label: 'افتح ملف المبتكر', attrs: { 'data-ap-act': 'maker' }, onClick: () => { m.close(); x.openVendor(mrow.id); } }));
        acts.push(U().Button({ label: 'افتح المحادثة', attrs: { 'data-ap-act': 'cs-page' }, onClick: () => { const O = chatOpen(); if (O) O.conv(cv); else push('page', pageView('cs-inbox', 'المحادثة هتتفتح في خدمة العملاء.')); } })); // the chat popup over this one
      } else if (tb) { // the batch's trends, each opening its post; the assistant's chat and its page from here
        const ag = /^ai-([a-z0-9_]+)$/.exec(String(a.entity || '')); const agent = ag ? ag[1] : 'designer'; const Mk = window.IBMarketing;
        const box = h('div', { class: 'ap-trends', 'data-ap-trends': tb }, h('p', { class: 'ap-note' }, 'بنحمّل التريندات…'));
        if (Mk && Mk.trendsBatch) Mk.trendsBatch(tb).then((r) => box.replaceChildren(...trendList(r && r.ok ? r.items : [], r && !r.ok ? r.message || 'ماقدرتش أجيب التريندات' : null)));
        else box.replaceChildren(h('p', { class: 'ap-note' }, 'التريندات بتظهر في صفحة المساعد.'));
        body.push(sec('التريندات', box));
        acts.push(U().Button({ type: 'primary', icon: 'sparkle', label: 'كمّل مع المساعد', attrs: { 'data-ap-act': 'chat' }, onClick: () => push('chat', chatView(null, agent)) }));
        acts.push(U().Button({ label: 'كل التريندات', attrs: { 'data-ap-act': 'page' }, onClick: () => push('page', pageView(a.entity, 'التريندات كلها في «آخر التريندات» عند المساعد.')) }));
      } else if (nt != null) {
        const ag = /^ai-([a-z0-9_]+)$/.exec(String(a.entity || '')); const agent = ag ? ag[1] : 'manager';
        acts.push(U().Button({ type: 'primary', icon: 'sparkle', label: 'كمّل مع المساعد', attrs: { 'data-ap-act': 'chat' }, onClick: () => push('chat', chatView(nt, agent)) }));
      } else if (reqOf(a)) { // a request: where it stands, «موافقة» / «رفض» right here for whoever decides it, and «افتح تفاصيل الطلب» (decision 3)
        const rf = reqOf(a); const f = reqNow(rf); const line = reqLine(f); if (line) body.push(line);
        const dec = decideBtns(f); acts.push(...dec);
        acts.push(U().Button({ type: dec.length ? 'default' : 'primary', label: 'افتح تفاصيل الطلب', attrs: { 'data-ap-act': 'request' }, onClick: () => push('request', requestView(rf)) }));
      } else if (wdOf(a) && x.openWithdrawal) { // decision 3: the withdrawal request's popup with «موافقة» / «رفض» for whoever approves
        const w = wdOf(a);
        acts.push(U().Button({ type: 'primary', label: 'تفاصيل الطلب', attrs: { 'data-ap-act': 'withdraw' }, onClick: () => x.openWithdrawal(w.vendor, w.id) }));
        if (a.entity && /^[a-z][a-z0-9/_-]{1,60}$/i.test(a.entity)) acts.push(U().Button({ label: 'افتح ' + ((x.labelOf && x.labelOf(a.entity)) || 'الصفحة'), attrs: { 'data-ap-act': 'page' }, onClick: () => push('page', pageView(a.entity)) }));
      } else if (a.entity && /^[a-z][a-z0-9/_-]{1,60}$/i.test(a.entity)) {
        acts.push(U().Button({ type: 'primary', label: 'افتح ' + ((x.labelOf && x.labelOf(a.entity)) || 'الصفحة'), attrs: { 'data-ap-act': 'page' }, onClick: () => push('page', pageView(a.entity)) }));
      }
      // an assistant's alert that is no note of his (a fault, the storage, a campaign's suggestion, the competitors' ads): his chat from
      // here too — for a member who has that assistant
      const reg = Mk0 && Mk0.agentsNow ? Mk0.agentsNow() : null; const hasOwner = !!owner && (!reg || reg.some((g) => g.id === owner && !g.archived));
      if (hasOwner && !acts.some((b) => b && b.getAttribute && b.getAttribute('data-ap-act') === 'chat'))
        acts.push(U().Button({ type: acts.length ? 'default' : 'primary', icon: 'sparkle', label: 'كمّل مع المساعد', attrs: { 'data-ap-act': 'chat', 'data-ap-agent': owner }, onClick: () => push('chat', chatView(null, owner)) }));
      return [...body, acts.length ? acts : null];
    };
    function draw() {
      const top = stack.length ? stack[stack.length - 1].fn() : mainView();
      const actions = top.pop(); const close = U().Button({ type: 'text', label: 'إغلاق', onClick: () => m.close() });
      // the first view carries the head inside the alert's own block; a view opened from it keeps the head above «رجوع للتنبيه»
      m.setBody(h('div', { class: 'ap-body', 'data-ap-view': stack.length ? stack[stack.length - 1].name : 'main' }, stack.length ? head() : null, ...top.filter(Boolean)));
      m.setFooter(...[].concat(actions || [], close));
    }
    m = U().Modal({ title: 'التنبيه', body: [], footer: [] });
    m.el.classList.add('ap-modal'); m.el.setAttribute('data-alert-popup', String(a.id || a.vendorId || ''));
    draw();
    // a request answered (here, in its drawer or by someone else): its state follows while the popup is open — not while another popup
    // (the reason, the minutes) is over it, and never on a view with something typed in it
    if (reqOf(a)) {
      let wait = 0; let tries = 0;
      const live = () => { if (!m.el.isConnected) { ['ib:hr', 'ib:tickets'].forEach((ev) => document.removeEventListener(ev, live)); return; }
        const top = stack.length ? stack[stack.length - 1].name : 'main'; if (top !== 'main' && top !== 'request') return;
        // the HR page's own popup (the reason, the minutes) is still over this one: once it closes (its answer lands while it is open)
        const scrims = [...document.querySelectorAll('.scrim')]; const over = scrims.length && !scrims[scrims.length - 1].contains(m.el);
        if (over) { if (!wait && tries < 40) { tries += 1; wait = setTimeout(() => { wait = 0; live(); }, 300); } return; }
        tries = 0; draw(); };
      ['ib:hr', 'ib:tickets'].forEach((ev) => document.addEventListener(ev, live));
    }
    return m;
  }
  window.IBAlertPopup = { open };
})();
