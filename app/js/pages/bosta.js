// Bosta from the system, part 2 (the owner 19 Nov — «نعرف نعملها طباعة من السيستم علطول؟ … و لو فيه امكانية نعمل بيك اب من السيستم
// للفيندور علطول من غير ما افتح بوسطة … و نطبع بوليصة من السيستم تبقي بعنوان المخزن و باسم مدير التشغيل و ممكن اغير الاسم و اكتب
// الملاحظة»; 0144, plan docs/superpowers/plans/2026-11-19-orders-batch.md decisions 15–17). Not a block.
//   IBBosta.print({ ids, pickups })   the waybills of orders / maker pickups as one PDF (Bosta's own, Arabic) — opened to print
//   IBBosta.returnPicker(slot)   «عنوان المرتجع» for «ابعت لبوسطة» (block 29): a select of Bosta's locations in the slot → { value(),
//     wait, after(result) } — the shipping plan's decision 14 (14 Dec): the return address goes with the delivery when it is made
//   IBBosta.sendOptions(slot, ids)   «السماح للعميل بفتح الشحنة» + «تطبيق فليكس شيب» under it (Safwat 21 Dec) → { wait, value(), error() }
//   IBBosta.pickup({ vendorId, vendorName })   «بيك أب من المبتكر»: the maker's Bosta location → a delivery to the warehouse (the
//     operations manager by default, the name and the note editable, cash 0) + the courier's visit on a day; then «اطبع البوليصة»
// The writes go through IBOrders (woo-sync bosta_awb / bosta_locations / bosta_pickup); the warehouse and the receiver by default are
// the settings «bosta» (the admin saves them from this popup).
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit; const { h } = U;
  const O = () => window.IBOrders; const S = () => window.IBSettings;
  const WHY = { no_key: 'مفتاح بوسطة مش متحط — حطه من «الإعدادات › الربط بالمنصات › بوسطة»', forbidden: 'مالكش صلاحية على بوسطة', no_delivery: 'المحدد لسه ماتبعتش لبوسطة', no_warehouse: 'مفيش عنوان مخزن على بوسطة — اختاره هنا الأول', invalid: 'البيانات ناقصة', network: 'بوسطة مارديتش — جرّب تاني', no_return_address: 'عنوان المرتجع ده ناقص على بوسطة (الشارع أو المدينة أو المنطقة) — اختار عنوان تاني',
    bad_key: 'مفتاح بوسطة اترفض — راجعه في «الإعدادات › الربط بالمنصات › بوسطة»', already: 'المندوب اتطلب للبيك أب ده خلاص', no_waybill: 'البيك أب ده مالوش بوليصات اتعملت', missing: 'البيك أب ده مش موجود',
    other_maker: 'العنوان ده متسجّل لمبتكر تاني — علّم «القطع فعلًا هناك» لو هي هناك، أو اختار عنوان المبتكر' };
  // decision 15 (Safwat 24 Dec — live pickup 15: Antikiano's piece was asked from «Medo crafts»' location in Ras El Bar, his own is in
  // Giza): a Bosta location another maker has on his page (IBMakerAddresses) and this maker has not → that maker's name ('' when the
  // location is his, ours, or nobody's). The pickup and «اطلب المندوب يوم تاني» ask «القطع فعلًا عند …» before anything goes to Bosta,
  // and the server refuses it without that (woo-sync otherMakerAt — 409 other_maker, its answer's owner when the page did not know).
  const otherAt = (locId, vendorId) => {
    const MA = window.IBMakerAddresses; if (!MA || typeof MA.all !== 'function' || !locId || !vendorId) return '';
    const at = MA.all().filter((a) => a && a.bostaId === locId);
    if (!at.length || at.some((a) => a.vendorId === vendorId)) return '';
    const VSt = window.IBVendors && window.IBVendors.store; const v = VSt && VSt.get ? VSt.get(at[0].vendorId) : null;
    return (v && v.name) || 'مبتكر تاني';
  };
  // the page's own knowledge, else the server's answer for the same location (the addresses not read yet / another member's new one)
  const otherOf = (f, locId, vendorId) => otherAt(locId, vendorId) || (f.srvOther && f.srvOther.loc === locId ? f.srvOther.name : '');
  const otherBox = (other, mine, f, e, set) => h('div', { 'data-bp-other': '', role: 'alert', style: 'display:flex;flex-direction:column;gap:8px;padding:10px 12px;margin:0 0 8px;border:1px solid var(--color-warning-border,#e0a100);border-radius:8px;background:var(--color-warning-bg,#fff7e0)' },
    h('p', { class: 't-body', style: 'margin:0' }, h('b', null, 'العنوان ده متسجّل لـ «' + other + '»'), (mine ? ' مش لـ «' + mine + '»' : '') + ' — المندوب هيروح هناك. لو القطع مش هناك اختار ' + (mine ? 'عنوان «' + mine + '»' : 'عنوان المبتكر') + '.'),
    h('label', { class: 'check t-body', style: 'display:flex;gap:8px;align-items:center;opacity:1' }, h('input', { type: 'checkbox', 'data-bp-other-ok': '', checked: !!f.otherOk, onChange: (ev) => set('otherOk', ev.target.checked, true) }), 'القطع فعلًا عند «' + other + '»'),
    e && e.otherOk ? h('div', { class: 'err err-msg', tabindex: '-1', role: 'alert', 'data-bp-other-err': '' }, e.otherOk) : null);
  const OTHER_ERR = 'علّم «القطع فعلًا هناك» — أو اختار عنوان المبتكر نفسه';
  const FIELD = { location: 'اختار عنوان المبتكر على بوسطة', date: 'اختار يوم من التلات أيام الجاية', slot: 'اختار الميعاد', receiver: 'اكتب اسم المستلم', phone: 'رقم موبايل مصري صحيح', note: 'الملاحظة من غير < >', parcels: 'من 1 لـ 99' };
  const fold = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^a-z0-9ء-ي]+/g, '');

  // the PDF in a new tab (opened on the click itself — a tab opened after the answer is blocked), else a download
  function openPdf(b64, win) {
    const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    if (win && !win.closed) { win.location.href = url; }
    else { const a = document.createElement('a'); a.href = url; a.download = 'bosta-awb.pdf'; document.body.append(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }
  // the waybill print: straight to Bosta's PDF — no question and no write (the shipping plan's decision 14, 14 Dec: Bosta takes a
  // normal delivery's return address at its creation only, so «عنوان المرتجع فين» is asked at «ابعت لبوسطة» and in the pickup). The tab
  // opens on the click itself (a tab opened after the answer is blocked).
  const openWin = () => { let win = null; try { win = window.open('', '_blank'); if (win) win.document.title = 'بوليصة بوسطة'; } catch (e) { win = null; } return win; };
  async function print({ ids, pickups } = {}) {
    const win = openWin();
    const b = K.busy('بنجيب البوليصة من بوسطة…');
    const r = await O().bostaAwb(ids || [], pickups || []);
    if (!r || !r.ok) { if (win) win.close(); b.fail(r && r.reason === 'bad_key' ? 'مفتاح بوسطة اترفض — راجعه في «الإعدادات › الربط بالمنصات › بوسطة»' : WHY[r && r.reason] || 'معرفناش نجيب البوليصة'); return r; }
    openPdf(r.pdf, win);
    b.done(r.missing && r.missing.length ? 'البوليصة جاهزة — ' + r.missing.length + ' أوردر لسه ماتبعتش لبوسطة' : 'البوليصة جاهزة');
    return r;
  }

  // «عنوان المرتجع فين؟» (Safwat 7 Dec, moved to the send 14 Dec — decision 14): where a returned parcel goes — one of the business's
  // pickup locations on Bosta (the warehouse of «bosta» by default) or Bosta's default; the server puts it in each delivery's create
  // body and reads it back. Bosta's locations are read once a visit.
  const DEFAULT = '';
  let locsP = null;
  const locsOnce = () => { if (!locsP) locsP = Promise.resolve(O().bostaLocations()).then((r) => { if (!r || !r.ok) locsP = null; return r; }, () => { locsP = null; return null; }); return locsP; };
  const locLabel = (l) => l.name + (l.city ? ' — ' + l.city + (l.district ? '، ' + l.district : '') : '');
  const retOptions = (r) => ((r && r.locations) || []).map((l) => ({ value: l.id, label: locLabel(l) })).concat([{ value: DEFAULT, label: 'الافتراضي على بوسطة (من غير تحديد)' }]);
  const retStart = (r) => (r && r.ok && (r.locations || []).some((l) => l.id === r.warehouse) ? r.warehouse : DEFAULT);
  // the send's answer: a delivery Bosta did not keep the address on is said (never a guess)
  const retIgnored = (list) => (list || []).filter((x) => x && x.ret === 'ignored').length;
  function retAfter(res) {
    const n = retIgnored(res && (res.results || res.deliveries));
    if (n) K.toast('بوسطة ماحطتش عنوان المرتجع على ' + n + ' شحنة — راجعها على بوسطة', 'warn');
  }
  // block 29's «ابعت لبوسطة» dialog: the field inside the orders app (its own classes — fd / lb / sel2)
  function returnPicker(slot) {
    let value = DEFAULT;
    const sel = document.createElement('select'); sel.id = 'bret'; sel.className = 'sel2'; sel.disabled = true; sel.setAttribute('data-bosta-ret-select', '');
    const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; };
    sel.append(opt('', 'بنجيب عناوين بوسطة…'));
    const lab = document.createElement('label'); lab.className = 'lb'; lab.htmlFor = 'bret'; lab.textContent = 'عنوان المرتجع';
    const help = document.createElement('div'); help.className = 't-small'; help.setAttribute('data-bosta-ret-help', ''); help.style.cssText = 'color:var(--tx2);margin-top:4px';
    help.textContent = 'المندوب بيستلم الشحنة من العنوان ده، ولو رجعت بوسطة بترجّعها عليه — بيتحدد وهي بتتعمل بس ومايتغيّرش بعدين.';
    const box = document.createElement('div'); box.className = 'fd'; box.setAttribute('data-bosta-ret', ''); box.style.marginTop = '12px'; box.append(lab, sel, help);
    if (slot) slot.replaceChildren(box);
    sel.addEventListener('change', () => { value = sel.value; });
    const wait = locsOnce().then((r) => {
      sel.replaceChildren(...retOptions(r).map((o) => opt(o.value, o.label)));
      value = retStart(r); sel.value = value; sel.disabled = false;
      if (!r || !r.ok) help.textContent = 'معرفناش نقرا عناوين بوسطة — الشحنة هتتبعت على عنوان المرتجع الافتراضي على بوسطة.';
    });
    return { value: () => value || null, wait, after: retAfter };
  }

  // «السماح للعميل بفتح الشحنة» and «تطبيق فليكس شيب» (Safwat 21 Dec — the site plugin's two options, under «عنوان المرتجع»): ticked
  // off by default; open = Bosta lets the customer open the parcel before receiving it (10 EGP on the delivery) with the products'
  // photos from the site (bosta_prep counts them — an order with none is said, the server leaves it out); flex = what Bosta collects
  // from a customer who refuses the parcel, per order, starting at the order's shipping on the site and editable.
  // → { wait, value() → { open, flex, flexAmounts }, error() → a sentence or '' }
  function sendOptions(slot, ids) {
    const list = (ids || []).map(String);
    const ship = {}; const pics = {}; const typed = {};
    const el = (tag, attrs, text) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); if (text != null) e.textContent = text; return e; };
    const tick = (id, attr, label) => {
      const lab = el('label', { class: 'bopt', for: id }); lab.style.cssText = 'display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;min-height:36px';
      const cb = el('input', { type: 'checkbox', id, [attr]: '' }); cb.style.cssText = 'width:18px;height:18px;margin:0';
      lab.append(cb, document.createTextNode(label)); return { lab, cb };
    };
    const note = (attr, text) => { const d = el('div', { class: 't-small', [attr]: '' }, text); d.style.cssText = 'color:var(--tx2);margin:2px 26px 0 0'; return d; };
    const open = tick('bopen', 'data-bosta-open', 'السماح للعميل بفتح الشحنة');
    const openNote = note('data-bosta-open-note', 'العميل يقدر يفتح الشحنة ويعاين قبل ما يستلم — بوسطة بتاخد رسوم 10 ج.م على عملية التوصيل. صور المنتجات بتتبعت لبوسطة من الموقع لوحدها.');
    const openWarn = note('data-bosta-open-warn', ''); openWarn.style.color = 'var(--warn,#9a6700)'; openWarn.hidden = true;
    const flex = tick('bflex', 'data-bosta-flex', 'تطبيق فليكس شيب');
    const flexNote = note('data-bosta-flex-note', 'لو العميل رفض يستلم، بوسطة بتحصّل منه المبلغ ده — بيبدأ بمصاريف شحن الأوردر على الموقع وتقدر تغيّره.');
    const rows = el('div', { 'data-bosta-flex-rows': '' }); rows.style.cssText = 'display:grid;gap:6px;margin:6px 26px 0 0'; rows.hidden = true;
    const drawRows = () => {
      rows.replaceChildren(...list.map((id) => {
        const r = el('div', { 'data-bosta-flex-row': id }); r.style.cssText = 'display:flex;align-items:center;gap:8px';
        const lab = el('label', { for: 'bflex-' + id }, (list.length > 1 ? 'IB-' + id : 'المبلغ')); lab.style.cssText = 'min-width:90px;font-size:13px';
        const inp = el('input', { type: 'number', id: 'bflex-' + id, min: '0', step: '1', inputmode: 'decimal', dir: 'ltr', class: 'sel2', 'data-bosta-flex-amount': id });
        inp.style.cssText = 'width:120px'; inp.value = typed[id] != null ? typed[id] : ship[id] != null ? String(ship[id]) : '';
        inp.addEventListener('input', () => { typed[id] = inp.value; });
        r.append(lab, inp, el('span', {}, 'ج.م')); return r;
      }));
    };
    const warnPics = () => {
      const none = list.filter((id) => pics[id] === 0);
      openWarn.hidden = !open.cb.checked || !none.length;
      openWarn.textContent = none.length ? (none.length === list.length && list.length === 1 ? 'منتجات الأوردر ده مالهاش صور على الموقع — بوسطة مش هتقبل الخيار ده من غيرها.' : 'مالهمش صور منتج على الموقع (مش هيتبعتوا بالخيار ده): ' + none.map((x) => 'IB-' + x).join('، ')) : '';
    };
    open.cb.addEventListener('change', warnPics);
    flex.cb.addEventListener('change', () => { rows.hidden = !flex.cb.checked; if (flex.cb.checked) drawRows(); });
    const box = el('div', { class: 'fd', 'data-bosta-opts': '' }); box.style.cssText = 'margin-top:14px;display:grid;gap:4px';
    box.append(open.lab, openNote, openWarn, flex.lab, flexNote, rows);
    if (slot) slot.replaceChildren(box);
    const wait = Promise.resolve(O().bostaPrep ? O().bostaPrep(list) : null).then((r) => {
      ((r && r.ok && r.orders) || []).forEach((x) => { ship[String(x.id)] = Number(x.ship) || 0; pics[String(x.id)] = Number(x.pics) || 0; });
      if (!flex.cb.checked) return; rows.querySelectorAll('[data-bosta-flex-amount]').forEach((inp) => { const id = inp.getAttribute('data-bosta-flex-amount'); if (typed[id] == null && ship[id] != null) inp.value = String(ship[id]); });
    }, () => null).then(warnPics);
    const amountOf = (id) => { const t = typed[id] != null ? typed[id] : ship[id] != null ? String(ship[id]) : ''; const n = Number(String(t).trim()); return String(t).trim() === '' || !Number.isFinite(n) ? null : n; };
    return {
      wait,
      value() {
        const v = { open: open.cb.checked, flex: flex.cb.checked };
        if (v.flex) { v.flexAmounts = {}; list.forEach((id) => { const n = amountOf(id); if (n != null) v.flexAmounts[id] = n; }); }
        return v;
      },
      error() {
        if (!flex.cb.checked) return '';
        const bad = list.filter((id) => { const n = amountOf(id); return n == null || !(n > 0) || n > 100000; });
        return bad.length ? 'اكتب مبلغ الفليكس شيب (أكبر من صفر)' + (list.length > 1 ? ': ' + bad.map((x) => 'IB-' + x).join('، ') : '') : '';
      },
    };
  }

  // the pickup day — Bosta's own way (the owner 19 Nov, with Bosta's «جدولة استلام» screen: «البيك اب بيتعمل ل 3 ايام بس و الجمعة اجازة
  // دايما و مفيش الميعاد»): the next three days from tomorrow (Cairo), Friday never, as three buttons; no time slot is asked (the request
  // keeps the plugin's first slot). Bosta's API has no working-days endpoint, so a holiday it refuses comes back as its message.
  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const cairo = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
  function pickDays() {
    const b = cairo(); const out = [];
    for (let i = 1; out.length < 3 && i < 10; i += 1) {
      const d = new Date(b.getFullYear(), b.getMonth(), b.getDate() + i);
      if (d.getDay() === 5) continue; // Friday — Bosta's day off
      out.push({ value: ymd(d), label: d.toLocaleDateString('ar-EG', { weekday: 'long' }) + '، ' + d.getDate() + '/' + (d.getMonth() + 1) });
    }
    return out;
  }
  function dayField(f, e, set) {
    return h('div', { class: 'field' }, h('label', { class: 't-label' }, 'يوم الاستلام'),
      h('div', { role: 'radiogroup', 'aria-label': 'يوم الاستلام', 'data-bp-days': '', style: 'display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--color-border-subtle);border-radius:8px;overflow:hidden;margin-top:6px' },
        pickDays().map((d, i) => h('button', { type: 'button', role: 'radio', class: 'bp-day', 'aria-checked': f.date === d.value ? 'true' : 'false', 'data-bp-day': String(i), 'data-day': d.value, onClick: () => set('date', d.value, true),
          style: 'min-height:44px;border:0;' + (i ? 'border-inline-start:1px solid var(--color-border-subtle);' : '') + 'font:inherit;cursor:pointer;' + (f.date === d.value ? 'background:var(--color-brand-subtle-bg);color:var(--color-brand-default);font-weight:700' : 'background:var(--color-bg-base);color:var(--color-text-primary)') }, d.label))),
      e.date ? h('div', { class: 'err', role: 'alert' }, e.date) : null);
  }
  // the orders going to their customers as tags (the owner 19 Nov — «لما اكتب اول كام رقم يجبلي اقتراحات + لما ادوس enter يكتبلي الاوردر
  // ف شكل تاب خضرا و جمبها اكس اقدر اشيله»): f.orders stays the numbers with spaces (what the server reads); what is typed and not
  // turned into a tag yet (f.ordersDraft) counts too. Suggestions: the loaded orders still open and not on Bosta, the maker's first.
  const CLOSED = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
  const digits = (t) => String(t || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  function suggestions(q, taken, vendorId) {
    const d = O() && O().data && O().data(); if (!d || !q) return [];
    return (d.orders || []).filter((o) => o.id.includes(q) && !taken.includes(o.id) && !o.trk && !o.bdl && !CLOSED.includes(o.st))
      .map((o) => ({ o, mine: !!vendorId && (o.subs || []).some((x) => x.vendorId === String(vendorId)), pre: o.id.startsWith(q) }))
      .sort((a, b) => (b.mine - a.mine) || (b.pre - a.pre) || (Number(b.o.id) - Number(a.o.id))).slice(0, 6).map((x) => x.o);
  }
  // the owner 19 Nov («احدد هل فيه منتجات قابلة للكسر - تتضمن شحنة ثقيلة - تتضمن عناصر كبيرة»): Bosta's own pickup choices — a bulky
  // shipment always has big items (ticked and locked, like Bosta's screen)
  function kindsField(f, set) {
    const box = (key, title, hint, locked) => { const on = !!(f[key] || locked);
      return h('label', { 'data-bp-kind': key, style: 'display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid ' + (on ? 'var(--color-brand-default)' : 'var(--color-border-subtle)') + ';border-radius:8px;background:' + (on ? 'var(--color-bg-tint,#F0E5CF)' : 'transparent') + ';cursor:' + (locked ? 'default' : 'pointer') },
        h('input', { type: 'checkbox', checked: on, disabled: !!locked, style: 'margin-top:3px', onChange: (ev) => set(key, ev.target.checked, true) }),
        h('span', { style: 'display:flex;flex-direction:column;gap:2px' }, h('b', { style: 'font-weight:600' }, title), hint ? h('small', { class: 't-small', style: 'color:var(--color-text-secondary)' }, hint) : null)); };
    return h('div', { class: 'fd', style: 'margin-top:12px' }, h('label', { class: 'lb' }, 'نوع الشحنة'),
      h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:6px' },
        box('bulky', 'تتضمن شحنة ضخمة / تقيلة', 'عشان بوسطة تبعت العربية المناسبة'),
        box('big', 'يوجد عناصر كبيرة', f.bulky ? 'بتتعلّم لوحدها مع الشحنة الضخمة' : '', !!f.bulky),
        box('fragile', 'يوجد عناصر قابلة للكسر', '')));
  }
  function ordersField(f, e, set, vendorId, idsOf) {
    const tags = idsOf(f.orders);
    const put = (list) => { f.ordersDraft = ''; set('orders', list.join(' '), true); };
    const add = (id) => { if (/^\d{3,12}$/.test(id) && !tags.includes(id)) put(tags.concat(id)); else put(tags); };
    const input = h('input', { id: 'orders', type: 'text', inputmode: 'numeric', dir: 'ltr', autocomplete: 'off', value: f.ordersDraft || '', placeholder: tags.length ? '' : 'اكتب رقم الأوردر واضغط Enter', 'aria-invalid': e.orders ? 'true' : false,
      style: 'flex:1;min-width:120px;border:0;outline:0;background:transparent;font:inherit;padding:4px 0' });
    const list = h('div', { role: 'listbox', 'data-bp-sug': '', hidden: '', style: 'border:1px solid var(--color-border-subtle);border-radius:8px;background:var(--color-bg-base);margin-top:4px;overflow:hidden' });
    const draw = () => {
      const q = digits(input.value).replace(/\D/g, '');
      const sug = q.length >= 2 ? suggestions(q, tags, vendorId) : [];
      list.replaceChildren(...sug.map((o) => h('button', { type: 'button', role: 'option', 'data-bp-sug-id': o.id, onMousedown: (ev) => { ev.preventDefault(); add(o.id); },
        style: 'display:flex;justify-content:space-between;gap:12px;width:100%;padding:8px 12px;border:0;background:transparent;font:inherit;cursor:pointer;text-align:start' },
        h('b', { dir: 'ltr' }, o.id), h('span', { class: 't-small', style: 'color:var(--color-text-secondary)' }, (o.name || '') + (o.stateName ? ' · ' + o.stateName : '')))));
      list.hidden = !sug.length;
    };
    input.addEventListener('input', () => {
      const v = digits(input.value);
      if (/[\s,،]/.test(v)) { const parts = v.split(/[\s,،]+/); const last = parts.pop(); const more = parts.map((x) => x.replace(/\D/g, '')).filter((x) => /^\d{3,12}$/.test(x) && !tags.includes(x)); f.ordersDraft = last; if (more.length) { set('orders', [...new Set(tags.concat(more))].join(' '), true); return; } input.value = last; }
      f.ordersDraft = input.value; draw();
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); const first = list.hidden ? null : list.querySelector('[data-bp-sug-id]'); const v = digits(input.value).replace(/\D/g, ''); add(first && !tags.includes(v) && !/^\d{3,12}$/.test(v) ? first.dataset.bpSugId : v); }
      else if (ev.key === 'Backspace' && !input.value && tags.length) { ev.preventDefault(); put(tags.slice(0, -1)); }
      else if (ev.key === 'Escape' && !list.hidden) { ev.stopPropagation(); list.hidden = true; }
    });
    input.addEventListener('blur', () => { list.hidden = true; });
    if (!O().data || !O().data()) { try { Promise.resolve(O().load({ quiet: true })).then(draw, () => {}); } catch (err) { /* the suggestions wait for the orders */ } }
    const chips = tags.map((id) => h('span', { class: 'bp-tag', 'data-bp-tag': id, style: 'display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 4px 0 10px;border-radius:999px;background:var(--color-brand-default);color:var(--color-text-on-brand);font-weight:600' },
      h('span', { dir: 'ltr' }, id), h('button', { type: 'button', 'aria-label': 'شيل ' + id, 'data-bp-untag': id, onClick: () => put(tags.filter((x) => x !== id)), style: 'width:22px;height:22px;border:0;border-radius:999px;background:transparent;color:inherit;cursor:pointer;font-size:16px;line-height:1' }, '×')));
    const box = h('div', { class: 'input' + (e.orders ? ' err' : ''), style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;height:auto;min-height:44px;padding:6px 8px', onClick: () => input.focus() }, ...chips, input);
    return h('div', { class: 'field', 'data-bp-orders': '' }, h('label', { class: 't-label', for: 'orders' }, 'أرقام الأوردرات'), box, list,
      e.orders ? h('div', { class: 'err', role: 'alert' }, e.orders) : h('div', { class: 'help t-small' }, 'اكتب أول كام رقم واختار من الاقتراحات أو اضغط Enter — كل أوردر بوليصة باسم العميل وعنوانه، والتحصيل = الإجمالي − العربون'));
  }
  const SLOTS = [{ value: '10:00 to 13:00', label: '10 الصبح – 1 الضهر' }, { value: '13:00 to 16:00', label: '1 الضهر – 4 العصر' }];

  // ship-money-pickup ج2: `plan` (IBPickupPlan.plan) fills it from «شحن مع… › بوسطة» — the warehouse waybill (the group orders' numbers
  // and cartons) and the one-maker orders to their customers; its `lines` go with the request (the products whose status follows the
  // courier's pickup — ج4)
  // ship-money-pickup ج3 (decision 23): a maker with no pickup location on Bosta — a popup filled from his page (the name, the contact,
  // the phone, the street), the governorate and area from Bosta's own list; what was missing on his page is written there too (and on
  // Dokan with it — IBVendors.store.update); then the location comes back for the pickup
  const LOC_FIELD = { name: 'اكتب اسم العنوان', first: 'اكتب الاسم الأول', last: 'اكتب اسم العيلة', phone: 'رقم موبايل مصري صحيح', address: 'العنوان أطول من 5 حروف ومن غير < >', state: 'اختار المحافظة', district: 'اختار المنطقة', building: 'من غير < >', floor: 'من غير < >', apartment: 'من غير < >' };
  async function addLocation(vendorId, vendorName, done) {
    const VS = window.IBVendors && window.IBVendors.store; let v = null; try { v = VS && vendorId ? VS.get(vendorId) : null; } catch (_) { v = null; }
    const parts = (v && v.addressParts) || {}; const who = String((v && v.contactName) || vendorName || '').trim().split(/\s+/);
    const zb = K.busy('بنجيب محافظات بوسطة…'); const z = await O().bostaZones();
    if (!z || !z.ok) { zb.fail(WHY[z && z.reason] || 'معرفناش نقرا محافظات بوسطة'); return; }
    zb.close();
    const zones = z.zones || [];
    K.form({ title: 'عنوان ' + (vendorName || 'المبتكر') + ' على بوسطة', submitLabel: 'ضيفه على بوسطة', cancelLabel: 'إلغاء',
      values: { name: String(vendorName || '').slice(0, 60), first: who[0] || '', last: who.slice(1).join(' ') || who[0] || '', phone: String((v && v.phone) || ''), address: [parts.street_1, parts.street_2].filter(Boolean).join(' — '), state: '', district: '', building: '', floor: '', apartment: '' },
      note: h('p', { class: 't-small', style: 'margin:0 0 8px', 'data-bp-loc-note': '' }, 'متملّي من صفحة المبتكر. الناقص اللي هتكتبه هنا بيتحفظ في صفحته وعلى الموقع كمان.'),
      fields: (f, e, set) => {
        const city = zones.find((c) => c.code === f.state);
        return [
          K.field.text('name', 'اسم العنوان على بوسطة', f, e, set, { required: true }),
          K.two(K.field.text('first', 'الاسم الأول', f, e, set, { required: true }), K.field.text('last', 'اسم العيلة', f, e, set, { required: true })),
          K.field.text('phone', 'الموبايل', f, e, set, { required: true, dir: 'ltr', inputmode: 'tel' }),
          K.field.text('address', 'العنوان (الشارع والتفاصيل)', f, e, set, { required: true }),
          K.two(K.field.select('state', 'المحافظة', [{ value: '', label: '— اختار —' }].concat(zones.map((c) => ({ value: c.code, label: c.name }))), f, e, (k, val) => { f.district = ''; set(k, val, true); }),
            K.field.select('district', 'المنطقة', [{ value: '', label: '— اختار —' }].concat(city ? city.areas.map((a) => ({ value: a.id, label: a.name })) : []), f, e, set)),
          K.two(K.field.text('building', 'رقم العمارة (اختياري)', f, e, set), K.field.text('floor', 'الدور (اختياري)', f, e, set)),
          K.field.text('apartment', 'الشقة (اختياري)', f, e, set),
        ];
      },
      validate: (f) => { const er = {};
        if (String(f.name || '').trim().length < 2) er.name = LOC_FIELD.name; if (!String(f.first || '').trim()) er.first = LOC_FIELD.first; if (!String(f.last || '').trim()) er.last = LOC_FIELD.last;
        if (!/^01[0125][0-9]{8}$/.test(String(f.phone || '').replace(/[\s-]/g, '').replace(/^\+?20/, '0'))) er.phone = LOC_FIELD.phone;
        if (String(f.address || '').trim().length <= 5 || /[<>]/.test(f.address)) er.address = LOC_FIELD.address;
        if (!f.state) er.state = LOC_FIELD.state; if (!f.district) er.district = LOC_FIELD.district; return er; },
      submit: async (f, m) => {
        if (m._busy) return false; m._busy = true;
        const b = K.busy('بنضيف العنوان على بوسطة…');
        const res = await O().bostaLocationAdd(f); m._busy = false;
        if (!res || !res.ok) { b.fail(res && res.field ? LOC_FIELD[res.field] || WHY.invalid : WHY[res && res.reason] || (res && res.message) || 'بوسطة رفضت العنوان'); return false; }
        b.close(); m.close();
        // what his page did not have: kept there (and on Dokan with it)
        if (v && VS && VS.canEdit && VS.canEdit()) {
          const patch = {};
          if (!parts.street_1) patch.addressParts = Object.assign({}, parts, { street_1: String(f.address).trim() });
          if (!v.phone) patch.phone = String(f.phone).trim();
          if (Object.keys(patch).length) { try { VS.update(vendorId, patch); } catch (_) { /* his page keeps what it had */ } }
        }
        const loc = res.location || (res.locations || []).find((l) => l.id === res.id) || { id: res.id, name: String(f.name).trim() };
        K.toast('العنوان اتضاف على بوسطة', 'success');
        if (loc.id) done(loc);
      } });
  }

  // «اطلب المندوب يوم تاني» (Safwat 23 Dec — live pickup 15: Bosta made the waybill and refused the courier, «You can schedule only one
  // pickup per district per day», and the popup said «جرّب تاني» — the whole pickup again = new waybills for the same cartons): the
  // courier asked again for the waybills already made, on another day (IBOrders.bostaPickupAgain — never a new waybill). The day it
  // was refused on is taken in its area, so the next one is offered first; Bosta saying no again keeps the popup open for another day.
  const dm = (d) => (d ? Number(String(d).slice(8, 10)) + '/' + Number(String(d).slice(5, 7)) : '');
  const madeOf = (p) => { const l = ((p && p.deliveries) || []).filter((d) => d && d.delivery); return l.length ? l : p && p.delivery_id ? [{ delivery: p.delivery_id }] : []; };
  // a pickup whose waybills wait with no courier: refused at the courier's request, its waybills made, made in the last 14 days
  const stuck = (p) => !!p && p.state === 'failed' && !p.pickup_id && madeOf(p).length > 0 && Date.now() - Date.parse(p.created_at || 0) < 14 * 86400000;
  // opts.otherOk: the pickup popup already asked «القطع فعلًا هناك» for this location (decision 15) — the box shows ticked
  function again(row, { kinds, onDone, otherOk, vendorName } = {}) {
    const days = pickDays(); const next = days.find((d) => d.value !== row.scheduled_date) || days[0];
    const n = madeOf(row).length;
    const other = (f) => otherOf(f, row.location_id, row.vendor_id); const mine = row.vendor_name || vendorName || '';
    let redraw = null;
    K.form({
      title: 'اطلب المندوب يوم تاني', values: { date: next.value, slot: SLOTS[0].value, fragile: !!(kinds && kinds.fragile), bulky: !!(kinds && kinds.bulky), big: !!(kinds && (kinds.big || kinds.bulky)), otherOk: !!otherOk }, submitLabel: 'اطلب المندوب',
      note: () => h('p', { class: 't-body', style: 'margin:0 0 8px', 'data-bp-again-note': '' }, (n === 1 ? 'البوليصة اللي اتعملت' : 'الـ ' + n + ' بوليصات اللي اتعملت') + (row.scheduled_date ? ' لبيك أب يوم ' + dm(row.scheduled_date) : '') + (row.location_name ? ' من ' + row.location_name : '') + ' زي ما هي — المندوب بس اللي بيتطلب، ومفيش بوليصة جديدة.'),
      fields: (f, e, set, draw) => { redraw = draw; const o = other(f); return [o ? otherBox(o, mine, f, e, set) : null, dayField(f, e, set), kindsField(f, set)].filter(Boolean); },
      validate: (f) => { const er = pickDays().some((d) => d.value === f.date) ? {} : { date: FIELD.date }; if (other(f) && !f.otherOk) er.otherOk = OTHER_ERR; return er; },
      submit: (f, m) => {
        m._busy = true;
        (async () => {
          const b = K.busy('بنطلب المندوب من بوسطة…');
          const res = await O().bostaPickupAgain({ id: row.id, date: f.date, slot: f.slot, fragile: !!f.fragile, bulky: !!f.bulky, big: !!(f.bulky || f.big), otherOk: !!(other(f) && f.otherOk) });
          m._busy = false;
          if (res && res.reason === 'other_maker') { f.srvOther = { loc: row.location_id, name: res.owner || 'مبتكر تاني' }; f.otherOk = false; b.fail('العنوان ده متسجّل لـ «' + f.srvOther.name + '» — علّم «القطع فعلًا هناك» لو هي هناك'); if (redraw) redraw(); return; }
          if (!res || !res.ok) { b.fail(res && res.reason === 'refused' ? 'بوسطة رفضت تاني' + (res.message ? ': ' + res.message : '') + ' — اختار يوم تاني' : WHY[res && res.reason] || (res && res.message) || 'بوسطة رفضت الطلب'); return; }
          const day = (pickDays().find((d) => d.value === f.date) || {}).label || dm(f.date);
          b.done('المندوب اتطلب يوم ' + day);
          m.close();
          row.state = 'sent'; row.pickup_id = res.pickup || 'sent'; row.scheduled_date = f.date;
          if (onDone) onDone(res, day);
        })();
        return false;
      },
    });
  }

  async function pickup({ vendorId, vendorName, plan, from, picked } = {}) {
    const b = K.busy('بنجيب عناوين بوسطة…');
    // decision 15: the makers' addresses too (who has each location) — read with the locations when no page read them yet
    const MA0 = window.IBMakerAddresses;
    const [r, past] = await Promise.all([O().bostaLocations(), vendorId || from === 'warehouse' ? O().bostaPickups(vendorId || null) : Promise.resolve([]), MA0 && MA0.state && MA0.state() !== 'ready' ? MA0.load({ quiet: true }) : null]);
    if (!r || !r.ok) { b.fail(WHY[r && r.reason] || 'معرفناش نقرا عناوين بوسطة'); return; }
    b.close();
    const locs = r.locations || [];
    const admin = !!(S() && S().can && S().can().admin);
    // maker-addresses decision 4 (Safwat 21 Dec): the maker's own addresses on Bosta first (the store one first) — then his last pickup,
    // else his name in Bosta's location names
    const MA = window.IBMakerAddresses; const mine = MA && vendorId ? MA.of(vendorId).filter((a) => a.bostaId && locs.some((l) => l.id === a.bostaId)) : [];
    const mineIds = new Set(mine.map((a) => a.bostaId));
    const last = (past || []).find((p) => (!vendorId || p.vendor_id === vendorId) && locs.some((l) => l.id === p.location_id));
    // 23 Dec: the maker's (or the warehouse's) pickup whose waybills wait with no courier — «اطلب المندوب ليها» before new waybills
    const stuckBox = (f, set) => {
      const list = (past || []).filter((p) => stuck(p) && (f.from === 'warehouse' ? p.source === 'warehouse' : p.source !== 'warehouse' && (!vendorId || p.vendor_id === vendorId)));
      if (!list.length) return null;
      return h('div', { 'data-bp-stuck': '', role: 'status', style: 'display:flex;flex-direction:column;gap:8px;padding:10px 12px;margin:0 0 10px;border:1px solid var(--color-warning-border,#e0a100);border-radius:8px;background:var(--color-warning-bg,#fff7e0)' },
        ...list.map((p) => { const n = madeOf(p).length; const why = O().bostaSays ? O().bostaSays(p.error) : '';
          // decision 15 (live pickup 15): made from another maker's location — said here; «اطلب المندوب ليها» asks before Bosta hears of it
          const other = otherAt(p.location_id, p.vendor_id || vendorId); const trk = madeOf(p).map((d) => d.tracking).filter(Boolean).join('، ');
          return h('div', { 'data-bp-stuck-row': String(p.id), style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between' },
            h('span', { class: 't-body' }, h('b', null, 'بيك أب يوم ' + dm(p.scheduled_date) + ' مالوش مندوب'), ' — ' + (n === 1 ? 'بوليصة اتعملت' : n + ' بوليصات اتعملت') + ' على بوسطة وطلب المندوب اترفض' + (why ? ' (' + why + ')' : '') + '. اطلب المندوب ليها بدل ما تعمل بوليصات جديدة.'),
            other ? h('span', { class: 't-body', 'data-bp-stuck-other': '', style: 'flex-basis:100%;color:var(--color-warning-text,#7a4b00)' }, h('b', null, 'البيك أب ده اتعمل من عنوان «' + other + '»'), (vendorName ? ' مش عنوان «' + vendorName + '»' : '') + ' — لو القطع مش هناك ماتطلبش المندوب: الغي ' + (n === 1 ? 'البوليصة' : 'البوليصات') + (trk ? ' ' + trk : '') + ' من داشبورد بوسطة واعمل بيك أب جديد من عنوانه.') : null,
            U.Button({ label: 'اطلب المندوب ليها', type: 'primary', attrs: { 'data-bp-stuck-go': String(p.id) }, onClick: () => again(p, { kinds: f, vendorName, onDone: () => set('stuckDone', (f.stuckDone || 0) + 1, true) }) })); }));
    };
    const byName = vendorName ? locs.find((l) => fold(l.name) && (fold(l.name).includes(fold(vendorName)) || fold(vendorName).includes(fold(l.name)))) : null;
    const P = plan && typeof plan === 'object' ? plan : null; const wh = P && P.toWarehouse && P.toWarehouse.orders.length;
    // Safwat 21 Dec («الاوردرات مبتتكتبش تلقائي»): the orders picked in «شحن مع…» are the warehouse tab's waybills as they are
    const sel = [...new Set((Array.isArray(picked) ? picked : P ? P.toCustomer.concat(P.toWarehouse.orders) : []).map(String).filter((x) => /^\d{1,12}$/.test(x)))];
    const start = { ret: retStart(r), location: mine.length ? mine[0].bostaId : last ? last.location_id : byName ? byName.id : '', warehouse: r.warehouse, date: pickDays()[0].value, slot: SLOTS[0].value, receiver: r.receiver || '', phone: r.phone || '',
      from: from === 'warehouse' ? 'warehouse' : 'maker', n: from === 'warehouse' ? 0 : P ? (wh ? 1 : 0) : 1, wn0: wh ? P.toWarehouse.note : '', wp0: wh ? String(Math.max(1, P.toWarehouse.parcels)) : '1', orders: from === 'warehouse' ? sel.join(' ') : P ? P.toCustomer.join(' ') : '', ordersDraft: '' };
    const label = (l) => l.name + (l.city ? ' — ' + l.city + (l.district ? '، ' + l.district : '') : '');
    const whOf = (id) => locs.find((l) => l.id === id);
    const allOrders = (f) => String(f.orders || '') + ' ' + String(f.ordersDraft || '');
    const ids = (t) => [...new Set((String(t || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d{3,12}/g) || []))];
    // 0145 (the owner 19 Nov): several waybills in one pickup — rows to the warehouse (cash 0, a note: the order numbers coming, and the
    // cartons) and orders typed by their numbers that go to their customers straight from the maker
    const rowsOf = (f) => Array.from({ length: f.n }, (_, i) => ({ note: String(f['wn' + i] || '').trim(), parcels: f['wp' + i] }));
    const drop = (f, k, set) => { for (let i = k; i < f.n - 1; i += 1) { f['wn' + i] = f['wn' + (i + 1)]; f['wp' + i] = f['wp' + (i + 1)]; } delete f['wn' + (f.n - 1)]; delete f['wp' + (f.n - 1)]; set('n', f.n - 1, true); };
    let redrawP = null;
    K.form({
      title: 'بيك أب من ' + (vendorName || 'المبتكر') + ' (بوسطة)', values: start, submitLabel: 'اطلب البيك أب', wide: true,
      note: (f) => h('p', { class: 't-small', style: 'margin:0 0 8px', 'data-bp-note': '' }, 'المندوب بيروح للمبتكر مرة واحدة ويستلم كل البوليصات: اللي جاية المخزن (التحصيل 0)' + (whOf(f.warehouse) ? ' على ' + label(whOf(f.warehouse)) : '') + '، واللي رايحة للعميل على طول (التحصيل = الإجمالي − العربون). وبعدها بتطبعهم كلهم مرة واحدة.'),
      fields: (f, e, set, draw) => {
        redrawP = draw;
        // phase د (decisions 24–26): two tabs — from the maker / from the warehouse (the courier comes to the warehouse; waybills to the
        // customers only — the orders picked in «شحن مع…» written in, no suggestions (Safwat 21 Dec))
        const tabs = h('div', { class: 'chips', role: 'tablist', 'data-bp-from': f.from, style: 'display:flex;gap:8px;margin:0 0 8px' },
          ...[['maker', 'من المبتكر'], ['warehouse', 'من المخزن']].map(([k, t]) => h('button', { type: 'button', role: 'tab', class: 'chip bp-tab' + (f.from === k ? ' on' : ''), 'aria-selected': f.from === k ? 'true' : 'false', 'data-bp-tab': k,
            onClick: () => { if (f.from === k) return; f.from = k; if (k === 'warehouse') { f.n = 0; f.orders = sel.join(' '); f.ordersDraft = ''; } else { f.orders = P ? P.toCustomer.join(' ') : ''; f.ordersDraft = ''; if (!f.n) { f.n = 1; f.wn0 = ''; f.wp0 = '1'; } } set('from', k, true); } }, t)));
        if (f.from === 'warehouse') {
          return [stuckBox(f, set), tabs,
            h('p', { class: 't-small', 'data-bp-wh-at': '' }, 'المندوب بيستلم من المخزن: ' + (whOf(f.warehouse) ? label(whOf(f.warehouse)) : '— مفيش مخزن على بوسطة —')),
            dayField(f, e, set), kindsField(f, set),
            h('h4', { class: 't-h4', style: 'margin:12px 0 4px' }, 'بوليصات للعملاء من المخزن'),
            ordersField(f, e, set, null, ids),
            ids(allOrders(f)).length ? h('div', { 'data-bp-ret': '' }, K.field.select('ret', 'عنوان المرتجع', retOptions(r), f, e, set)) : null,
          ].filter(Boolean);
        }
        const rows = [];
        for (let i = 0; i < f.n; i += 1) {
          rows.push(h('div', { class: 'row', 'data-bp-row': String(i), style: 'display:grid;grid-template-columns:1fr 120px auto;gap:8px;align-items:end' },
            K.field.text('wn' + i, 'بوليصة ' + (i + 1) + ' — الملاحظة (أرقام الأوردرات اللي جاية)', f, e, set),
            K.field.text('wp' + i, 'الكراتين', f, e, set, { inputmode: 'numeric' }),
            U.IconButton({ icon: 'trash', label: 'امسح البوليصة', attrs: { 'data-bp-drop': String(i) }, onClick: () => drop(f, i, set) })));
        }
        return [
          stuckBox(f, set),
          tabs,
          K.field.select('location', 'عنوان المبتكر على بوسطة', [{ value: '', label: '— اختار —' }].concat(locs.filter((l) => l.id !== f.warehouse).sort((a, b) => (mineIds.has(b.id) ? 1 : 0) - (mineIds.has(a.id) ? 1 : 0)).map((l) => ({ value: l.id, label: (mineIds.has(l.id) ? '★ عنوانه — ' : '') + label(l) }))), f, e, (k, v) => { f.otherOk = false; delete e.otherOk; set(k, v, true); }),
          otherOf(f, f.location, vendorId) ? otherBox(otherOf(f, f.location, vendorId), vendorName || '', f, e, set) : null,
          U.Button({ label: f.location ? '+ عنوان تاني للمبتكر' : '+ ضيف عنوان المبتكر على بوسطة', type: 'text', attrs: { 'data-bp-addloc': '' }, onClick: () => {
            const UI = window.IBMakerAddrUI; const VSt = window.IBVendors && window.IBVendors.store; const vv = vendorId && VSt ? VSt.get(vendorId) : null;
            // maker-addresses decision 4: a maker in the system → the address is kept on his page and registered on Bosta (one form)
            if (UI && vv) { UI.form({ vendor: vv, pre: { name: vv.name + ' ' + (MA.of(vendorId).length + 1), bosta: true }, onSave: (row) => { if (!row || !row.bostaId) return; const loc = { id: row.bostaId, name: row.name, city: row.stateName, district: row.districtName, districtId: row.district, firstLine: row.address }; locs.push(loc); mineIds.add(loc.id); set('location', loc.id, true); } }); return; }
            addLocation(vendorId, vendorName, (loc) => { locs.push(loc); set('location', loc.id, true); }); } }),
          admin ? K.field.select('warehouse', 'المخزن (اللي بوليصات المخزن رايحاله)', locs.map((l) => ({ value: l.id, label: label(l) })), f, e, (k, v) => set(k, v, true)) : null,
          dayField(f, e, set),
          kindsField(f, set),
          h('h4', { class: 't-h4', style: 'margin:12px 0 4px' }, 'بوليصات للمخزن (التحصيل 0)'),
          ...rows,
          f.n < 10 ? U.Button({ label: '+ بوليصة للمخزن', onClick: () => { f['wn' + f.n] = ''; f['wp' + f.n] = '1'; set('n', f.n + 1, true); } }) : null,
          f.n ? K.two(K.field.text('receiver', 'اسم المستلم في المخزن', f, e, set), K.field.text('phone', 'موبايل المستلم', f, e, set, { dir: 'ltr', inputmode: 'tel' })) : null,
          h('h4', { class: 't-h4', style: 'margin:12px 0 4px' }, 'بوليصات للعميل على طول'),
          ordersField(f, e, set, vendorId, ids),
          ids(allOrders(f)).length ? h('div', { 'data-bp-ret': '' }, K.field.select('ret', 'عنوان المرتجع (للعميل على طول)', retOptions(r), f, e, set),
            h('div', { class: 'help t-small' }, 'لو الشحنة رجعت، بوسطة بترجّعها على العنوان ده — بيتحدد وهي بتتعمل بس.')) : null,
          admin && f.n ? h('label', { class: 'check', style: 'display:flex;gap:8px;align-items:center;margin-top:4px' }, h('input', { type: 'checkbox', 'data-bp-default': '', checked: !!f.asDefault, onChange: (ev) => { f.asDefault = ev.target.checked; } }), 'احفظ المخزن والمستلم كافتراضي') : null,
        ].filter(Boolean);
      },
      validate: (f) => {
        const er = {};
        if (f.from === 'warehouse') {
          if (!whOf(f.warehouse)) er.orders = WHY.no_warehouse;
          if (!pickDays().some((d) => d.value === f.date)) er.date = FIELD.date;
          const n = ids(allOrders(f)).length; if (!n) er.orders = 'اختار أوردر واحد على الأقل'; else if (n > 30) er.orders = '30 أوردر بالكتير في البيك أب';
          return er;
        }
        if (!f.location) er.location = FIELD.location;
        else if (otherOf(f, f.location, vendorId) && !f.otherOk) er.otherOk = OTHER_ERR;
        rowsOf(f).forEach((rw, i) => {
          const n = Number(rw.parcels); if (!(Number.isInteger(n) && n >= 1 && n <= 99)) er['wp' + i] = FIELD.parcels;
          if (/[<>]/.test(rw.note)) er['wn' + i] = FIELD.note;
        });
        if (f.n) {
          if (String(f.receiver || '').trim().length < 2) er.receiver = FIELD.receiver;
          if (!/^(\+?20|0)?1\d{9}$/.test(String(f.phone || '').replace(/[\s-]/g, ''))) er.phone = FIELD.phone;
        }
        if (!pickDays().some((d) => d.value === f.date)) er.date = FIELD.date;
        if (!f.n && !ids(allOrders(f)).length) er.orders = 'زوّد بوليصة للمخزن أو اكتب رقم أوردر';
        if (ids(allOrders(f)).length > 30) er.orders = '30 أوردر بالكتير في البيك أب';
        return er;
      },
      submit: (f, m) => {
        m._busy = true;
        (async () => {
          if (f.from === 'warehouse') {
            const bw = K.busy('بنعمل البوليصات ونطلب مندوب المخزن…');
            const rw = await O().bostaPickup({ from: 'warehouse', returnTo: f.ret || null, location: f.warehouse, date: f.date, slot: f.slot, fragile: !!f.fragile, bulky: !!f.bulky, big: !!(f.bulky || f.big), warehouse: [], orders: ids(allOrders(f)).join(' ') });
            m._busy = false;
            if (!rw || (!rw.ok && !rw.partial && !(rw.deliveries && rw.deliveries.length))) { bw.fail(rw && rw.field ? FIELD[rw.field] || WHY.invalid : WHY[rw && rw.reason] || (rw && rw.message) || 'بوسطة رفضت الطلب'); return; }
            bw.close(); m.close(); done(rw, 'المخزن', { date: f.date, kinds: f, place: whOf(f.warehouse) ? whOf(f.warehouse).name : '' }); retAfter(rw); return;
          }
          if (admin && f.n && (f.asDefault || f.warehouse !== r.warehouse)) {
            const sv = await S().save('bosta', { warehouse: f.warehouse, receiver: f.asDefault ? String(f.receiver).trim() : r.receiver, phone: f.asDefault ? String(f.phone).trim() : r.phone });
            if (sv && sv.ok === false) { m._busy = false; K.toast('معرفناش نحفظ المخزن — جرّب تاني', 'error'); return; }
          }
          const bb = K.busy('بنعمل البوليصات ونطلب المندوب…');
          const otherOk = !!(otherOf(f, f.location, vendorId) && f.otherOk);
          const res = await O().bostaPickup({ vendorId, lines: P ? P.lines : [], returnTo: f.ret || null, location: f.location, date: f.date, slot: f.slot, fragile: !!f.fragile, bulky: !!f.bulky, big: !!(f.bulky || f.big), receiver: String(f.receiver || '').trim(), phone: String(f.phone || '').trim(), warehouse: rowsOf(f).map((rw) => ({ note: rw.note, parcels: Number(rw.parcels) })), orders: ids(allOrders(f)).join(' '), otherOk });
          m._busy = false;
          // decision 15: the server knew the location is another maker's (the page had not read it) — the warning and its box come up
          if (res && res.reason === 'other_maker') { f.srvOther = { loc: f.location, name: res.owner || 'مبتكر تاني' }; f.otherOk = false; bb.fail('العنوان ده متسجّل لـ «' + f.srvOther.name + '» — علّم «القطع فعلًا هناك» لو هي هناك'); if (redrawP) redrawP(); return; }
          if (!res || (!res.ok && !res.partial && !(res.deliveries && res.deliveries.length))) { bb.fail(res && res.field ? FIELD[res.field] || WHY.invalid : WHY[res && res.reason] || (res && res.message) || 'بوسطة رفضت الطلب'); return; }
          bb.close(); m.close(); done(res, vendorName, { date: f.date, kinds: f, place: (locs.find((l) => l.id === f.location) || {}).name || '', location_id: f.location, vendor_id: vendorId || null, otherOk }); retAfter(res);
        })();
        return false;
      },
    });
  }
  const WHY_ROW = { already: 'متبعت لبوسطة قبل كده', missing: 'الأوردر مش موجود', no_name: 'مفيش اسم للعميل', no_phone: 'مفيش رقم موبايل صحيح', no_address: 'مفيش عنوان', short_address: 'العنوان أقل من 10 حروف', no_city: 'مفيش محافظة ولا منطقة معروفة لبوسطة', refused: 'بوسطة رفضت', unreachable: 'بوسطة مارديتش', bad_key: 'مفتاح بوسطة غلط', no_warehouse: 'مفيش عنوان مخزن' };
  const RET_LINE = { set: ' · عنوان المرتجع اتحط', ignored: ' · بوسطة ماحطتش عنوان المرتجع' };
  function done(res, vendorName, ctx) {
    const list = res.deliveries || []; const okN = list.filter((d) => d.delivery).length;
    const c = ctx || {};
    const head = res.ok ? 'البيك أب اتطلب — ' + okN + ' بوليصة' : okN ? 'البوليصات اتعملت والمندوب لأ' : 'مفيش بوليصة اتعملت';
    const line = (d) => h('li', { 'data-bp-waybill': d.kind + ':' + (d.order_id || ''), 'data-bp-ok': d.delivery ? '1' : '0' },
      d.kind === 'order' ? 'للعميل — أوردر ' + d.order_id : 'للمخزن' + (d.note ? ' — ' + d.note : ''),
      d.delivery ? h('span', null, ' · ', h('b', { dir: 'ltr' }, d.tracking || 'اتعملت'), d.existing ? h('span', { 'data-bp-existing': '' }, ' · متبعتة قبل كده — نفس البوليصة') : d.kind === 'order' ? ' · التحصيل ' + (d.cod || 0) + (RET_LINE[d.ret] || '') : '') : h('span', { style: 'color:var(--color-error-text,#8e0a07)', 'data-bp-why': '' }, ' · ' + (WHY_ROW[d.error] ? WHY_ROW[d.error] + (d.message ? ' — ' + d.message : '') : d.message || d.error || 'ماتعملتش')));
    // 23 Dec: the courier refused after the waybills were made — asked again for the same waybills (never «جرّب تاني» = new waybills)
    const refusedCourier = !res.ok && okN > 0;
    const say = h('p', { class: 't-body', 'data-bp-say': '' }, res.ok ? 'بوسطة هتبعت المندوب يستلم من ' + (vendorName || 'المبتكر') + ' في الميعاد.' : refusedCourier ? 'البوليصات اتعملت على بوسطة، بس بوسطة رفضت طلب المندوب' + (res.message ? ': ' + res.message : '') + '. اطلب المندوب يوم تاني — نفس البوليصات، ومفيش بوليصة جديدة هتتعمل.' : 'ولا بوليصة اتعملت — شوف السبب جنب كل واحدة.');
    const box = h('div', { 'data-bp-done': res.ok ? 'ok' : 'partial' }, say, h('ul', { class: 'dlist' }, ...list.map(line)));
    const askBtn = refusedCourier && res.id ? U.Button({ type: 'primary', label: 'اطلب المندوب يوم تاني', attrs: { 'data-bp-again': '' }, onClick: () => again({ id: res.id, scheduled_date: c.date || '', location_name: c.place || '', location_id: c.location_id || '', vendor_id: c.vendor_id || null, vendor_name: vendorName || '', deliveries: list }, { kinds: c.kinds, otherOk: !!c.otherOk, onDone: (_r, day) => {
      box.setAttribute('data-bp-done', 'ok'); say.textContent = 'المندوب اتطلب يوم ' + day + ' — نفس البوليصات.'; askBtn.remove();
    } }) }) : null;
    const m = U.Modal({ title: head, body: [box], footer: [U.Button({ label: 'إغلاق', onClick: () => m.close() }), askBtn, okN ? U.Button({ type: refusedCourier ? 'default' : 'primary', label: 'اطبع البوليصات (' + okN + ')', onClick: () => print({ pickups: [res.id] }) }) : null].filter(Boolean) });
  }

  window.IBBosta = { print, pickup, openPdf, returnPicker, sendOptions };
})();
