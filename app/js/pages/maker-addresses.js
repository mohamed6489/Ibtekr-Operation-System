// «عناوين المبتكر» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-maker-addresses.md; 0281). Not a block.
//   IBMakerAddrUI.section(v, { section, redraw })  the drawer's card: every address of the maker (the store / Dokan one first) with
//     «على بوسطة» / «مش على بوسطة», and per address «تعديل» (a Bosta one opens with what Bosta has now) · «سجّل على بوسطة» · «حذف»
//     (Bosta too); the header «+ عنوان» and «اربط عنوان من بوسطة» (suggested by the maker's name first)
//   IBMakerAddrUI.form({ vendor, row, pre, draft, onSave })  the address popup in Bosta's own form's fields (Bosta's governorates
//     and areas); `draft` = the add-maker popup's list (no maker yet — nothing is written, onSave(input) gets the typed address)
//   IBMakerAddrUI.saveDrafts(vendorId, drafts)  after «إضافة المبتكر»: each draft saved, the flagged ones registered on Bosta
// The store address (is_store) is the maker's Dokan address: saving it writes vendors.address_parts too (IBVendors → Dokan).
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit; const { h } = U;
  const A = () => window.IBMakerAddresses; const O = () => window.IBOrders; const VS = () => window.IBVendors && window.IBVendors.store;
  const FIELD = { name: 'اكتب اسم العنوان (2–60 حرف)', first: 'اكتب الاسم الأول', last: 'اكتب اسم العيلة', phone: 'رقم موبايل مصري صحيح (01xxxxxxxxx)', address: 'العنوان بالتفصيل أطول من 5 حروف ومن غير < >',
    state: 'اختار المحافظة', district: 'اختار المنطقة', building: 'من غير < > (لحد 20 حرف)', floor: 'من غير < > (لحد 20 حرف)', apartment: 'من غير < > (لحد 20 حرف)', landmark: 'من غير < > (لحد 200 حرف)' };
  const WHY = { no_key: 'مفتاح بوسطة مش متحط — حطه من «الإعدادات › الربط بالمنصات › بوسطة»', forbidden: 'مالكش صلاحية تعدّل عناوين المبتكرين', network: 'النت فصل — جرّب تاني',
    refused: 'بوسطة رفضت العنوان', already: 'العنوان ده متسجل على بوسطة قبل كده', linked: 'العنوان ده مربوط بمبتكر تاني', warehouse: 'ده عنوان المخزن / الافتراضي على بوسطة — مش عنوان مبتكر', gone: 'العنوان ده مابقاش موجود على بوسطة — امسحه وضيفه تاني',
    incomplete: 'العنوان ده ناقص على بوسطة — كمّله من بوسطة الأول', store_taken: 'المبتكر ليه عنوان متجر قبل كده', invalid: 'البيانات ناقصة', vendor: 'المبتكر ده متمسح أو مؤرشف', zones: 'معرفناش نقرا محافظات بوسطة', not_found: 'العنوان مش موجود', bad_key: 'مفتاح بوسطة مش شغّال' };
  const whyOf = (r) => (r && r.field && FIELD[r.field]) || (r && WHY[r.reason]) || (r && r.message) || 'حصل خطأ';
  const fold = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^a-z0-9ء-ي]+/g, '');
  const toast = (t, k) => { if (K && K.toast) K.toast(t, k || 'success'); };

  // ---- the store address ↔ Dokan's six parts (street_1 · street_2 · city · state · zip · country) ----
  function partsOf(i) {
    const line = [i.address, i.building ? 'عمارة ' + i.building : '', i.floor ? 'الدور ' + i.floor : '', i.apartment ? 'شقة ' + i.apartment : ''].filter(Boolean).join('، ');
    return { street_1: line.slice(0, 120), street_2: String(i.landmark || '').slice(0, 120), city: String(i.districtName || '').slice(0, 80), state: String(i.stateName || '').slice(0, 80), zip: '', country: 'EG' };
  }
  function pushStore(vendorId, i) {
    const S = VS(); if (!S || !S.update || !S.canEdit || !S.canEdit()) return;
    try { S.update(vendorId, { addressParts: partsOf(i) }); } catch (e) { /* the row is saved; Dokan keeps what it had */ }
  }

  let zonesP = null;
  const zones = () => { if (!zonesP) zonesP = Promise.resolve(O() && O().bostaZones ? O().bostaZones() : null).then((r) => { if (!r || !r.ok) { zonesP = null; return null; } return r.zones || []; }, () => { zonesP = null; return null; }); return zonesP; };
  // Bosta's own locations (the link list and a Bosta address's live data); one read per popup
  const bostaList = async () => { const r = A() ? await A().bostaLocations() : null; return r && r.ok ? r.locations || [] : null; };

  // ---- the popup (Bosta's «إضافة مكان استلام جديد»: the address's name, governorate and area, the address, building / floor / apartment,
  // a landmark, the contact person) ----
  async function form({ vendor, row, pre, draft, onSave, title }) {
    const zb = K.busy('بنجيب محافظات بوسطة…'); const Z = await zones();
    if (!Z) { zb.fail(WHY.zones); return; }
    // a Bosta address opens with what Bosta has now (Safwat: «يفتحلي بوب اب فيه كل بيانات العنوان اللي متسجل علي بوسطة»)
    let live = null;
    if (row && row.bostaId) { zb.set ? zb.set('بنقرا العنوان من بوسطة…') : null; const L = await bostaList(); live = L ? L.find((l) => l.id === row.bostaId) || null : null; }
    zb.close();
    const who = String((vendor && vendor.contactName) || (vendor && vendor.name) || '').trim().split(/\s+/);
    const base = row ? { name: row.name, first: row.first, last: row.last, phone: row.phone, address: row.address, landmark: row.landmark, state: row.state, district: row.district, building: row.building, floor: row.floor, apartment: row.apartment, store: row.store, bosta: !!row.bostaId }
      : Object.assign({ name: '', first: who[0] || '', last: who.slice(1).join(' ') || '', phone: String((vendor && vendor.phone) || ''), address: '', landmark: '', state: '', district: '', building: '', floor: '', apartment: '', store: false, bosta: true }, pre || {});
    // the Dokan address's governorate (the site's code = Bosta's city code) and its area typed by name (decision 10): kept when Bosta knows them
    if (!row && base.state) { const c0 = Z.find((z) => z.code === base.state); if (!c0) base.state = ''; else if (base.area && !base.district) { const t = fold(base.area); const a0 = t ? (c0.areas || []).find((a) => fold(a.name) === t || fold(String(a.name).split(' - ').pop()) === t) : null; if (a0) base.district = a0.id; } }
    delete base.area;
    if (live) { // Bosta's own values over ours (the governorate by its name)
      const c = Z.find((z) => z.en === live.cityEn || z.name === live.city);
      const nm = String(live.contact || '').trim().split(/\s+/).filter(Boolean);
      Object.assign(base, { name: live.name || base.name, address: live.firstLine || base.address, landmark: live.secondLine || '', building: live.building || '', floor: live.floor || '', apartment: live.apartment || '' });
      if (nm.length) { base.first = nm[0]; base.last = nm.slice(1).join(' ') || base.last; }
      if (live.phone) base.phone = String(live.phone).replace(/^\+?20/, '0');
      if (c) { base.state = c.code; if ((c.areas || []).some((a) => a.id === live.districtId)) base.district = live.districtId; }
    }
    const onBosta = !!(row && row.bostaId);
    const m = K.form({ title: title || (row ? 'تعديل العنوان' : 'إضافة عنوان جديد') + (vendor ? ' — ' + vendor.name : ''), values: base, wide: true,
      submitLabel: (f) => (onBosta ? 'احفظ على بوسطة' : f.bosta && !draft ? 'احفظ وسجّله على بوسطة' : 'حفظ'),
      note: h('p', { class: 't-small', style: 'margin:0 0 8px', 'data-ma-note': '' }, onBosta ? (live ? 'البيانات دي اللي على بوسطة دلوقتي — التعديل بيتبعت لبوسطة الأول وبعدين بيتحفظ هنا.' : 'معرفناش نقرا العنوان من بوسطة — دي آخر بيانات عندنا، والتعديل بيتبعت لبوسطة.') : 'العنوان بيتحفظ في صفحة المبتكر' + (draft ? ' مع «إضافة المبتكر».' : '، وتقدر تسجّله على بوسطة دلوقتي أو بعدين.')),
      fields: (f, e, set) => {
        const city = Z.find((c) => c.code === f.state);
        return [
          h('div', { class: 't-label', style: 'color:var(--color-text-secondary)' }, 'تفاصيل العنوان'),
          K.field.text('name', 'اسم العنوان', f, e, set, { required: true, maxlength: 60, placeholder: 'مثال: ' + ((vendor && vendor.name) || 'المبتكر') + ' 1' }),
          K.two(K.field.select('state', 'المحافظة', [{ value: '', label: '— اختار —' }].concat(Z.map((c) => ({ value: c.code, label: c.name }))), f, e, (k, val) => { f.district = ''; set(k, val, true); }),
            K.field.select('district', 'المنطقة', [{ value: '', label: '— اختار —' }].concat(city ? city.areas.map((a) => ({ value: a.id, label: a.name })) : []), f, e, set)),
          K.field.text('address', 'العنوان بالتفصيل', f, e, set, { required: true, maxlength: 200, placeholder: 'مثال: شارع مصدق الدور 8 بجانب كشك الجمهورية' }),
          h('div', { class: 'row', style: 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px' }, K.field.text('building', 'اسم/رقم المبنى (اختياري)', f, e, set, { maxlength: 20 }), K.field.text('floor', 'رقم الدور (اختياري)', f, e, set, { maxlength: 20 }), K.field.text('apartment', 'رقم الشقة (اختياري)', f, e, set, { maxlength: 20 })),
          K.field.text('landmark', 'علامة مميزة (اختياري)', f, e, set, { maxlength: 200 }),
          h('div', { class: 't-label', style: 'color:var(--color-text-secondary);margin-top:8px' }, 'جهة الاتصال'),
          K.two(K.field.text('first', 'الاسم الأول', f, e, set, { required: true, maxlength: 40 }), K.field.text('last', 'اسم العيلة', f, e, set, { required: true, maxlength: 40 })),
          K.field.text('phone', 'رقم التليفون', f, e, set, { required: true, dir: 'ltr', inputmode: 'tel', placeholder: '01xxxxxxxxx' }),
          !onBosta ? h('label', { style: 'display:flex;gap:8px;align-items:center;margin-top:8px', 'data-ma-store': '' }, h('input', { type: 'checkbox', checked: !!f.store, onChange: (ev) => set('store', ev.target.checked, true) }), h('span', null, 'عنوان المتجر على الموقع (Dokan) — بيتبعت لمتجره مع الحفظ')) : null,
          !onBosta && !draft ? h('label', { style: 'display:flex;gap:8px;align-items:center', 'data-ma-bosta': '' }, h('input', { type: 'checkbox', checked: !!f.bosta, onChange: (ev) => set('bosta', ev.target.checked, true) }), h('span', null, 'سجّله على بوسطة كمكان استلام')) : null,
          draft ? h('label', { style: 'display:flex;gap:8px;align-items:center', 'data-ma-bosta': '' }, h('input', { type: 'checkbox', checked: !!f.bosta, onChange: (ev) => set('bosta', ev.target.checked, true) }), h('span', null, 'سجّله على بوسطة بعد إضافة المبتكر')) : null,
        ];
      },
      validate: (f) => { const c = A().columns(f); return c.field ? { [c.field]: FIELD[c.field] } : {}; },
      submit: (f, mm) => {
        const city = Z.find((c) => c.code === f.state); const area = city && city.areas.find((a) => a.id === f.district);
        const input = Object.assign({}, f, { stateName: city ? city.name : '', districtName: area ? area.name : '' });
        if (draft) { onSave && onSave(input); return true; }
        if (mm._busy) return false; mm._busy = true;
        const b = K.busy(onBosta ? 'بنحفظ العنوان على بوسطة…' : f.bosta ? 'بنحفظ العنوان ونسجّله على بوسطة…' : 'بنحفظ العنوان…');
        const run = row ? A().update(row.id, input) : A().add(vendor.id, input, { bosta: !!f.bosta });
        Promise.resolve(run).then((r) => {
          mm._busy = false;
          if (!r || !r.ok) { b.fail(whyOf(r)); return; }
          if (r.bosta && !r.bosta.ok) b.fail('العنوان اتحفظ هنا، بس بوسطة: ' + whyOf(r.bosta)); else b.done(onBosta || f.bosta ? 'اتحفظ واتسجّل على بوسطة' : 'العنوان اتحفظ');
          if (input.store || (row && row.store)) pushStore(vendor.id, input);
          mm.close(); onSave && onSave(r.row);
        }, () => { mm._busy = false; b.fail(WHY.network); });
        return false;
      } });
    return m;
  }

  async function toBosta(row, redraw) {
    const b = K.busy('بنسجّل العنوان على بوسطة…'); const r = await A().toBosta(row.id);
    if (!r.ok) b.fail(whyOf(r)); else b.done('العنوان اتسجّل على بوسطة'); redraw && redraw();
  }
  function remove(row, redraw) {
    K.confirm({ title: 'تمسح «' + row.name + '»؟', text: row.bostaId ? 'العنوان هيتمسح من السيستم ومن بوسطة كمان — البيك أب اللي اتعمل قبل كده مابيتأثرش.' : 'العنوان هيتمسح من صفحة المبتكر بس (مش على بوسطة).', okLabel: 'امسح', okType: 'danger',
      onOk: async () => { const b = K.busy(row.bostaId ? 'بنمسح العنوان من بوسطة…' : 'بنمسح العنوان…'); const r = await A().remove(row.id); if (!r.ok) b.fail(whyOf(r)); else b.done('العنوان اتمسح'); redraw && redraw(); } });
  }
  // «اربط عنوان من بوسطة»: Bosta's locations no maker has, the ones named like the maker first («مقترح»)
  async function linkPopup(v, redraw) {
    const b = K.busy('بنجيب عناوين بوسطة…'); const L = await bostaList();
    if (!L) { b.fail('معرفناش نقرا عناوين بوسطة'); return; } b.close();
    const used = A().linked(); const nm = fold(v.name);
    const free = L.filter((l) => !used.has(l.id)).map((l) => ({ l, hit: !!nm && !!fold(l.name) && (fold(l.name).includes(nm) || nm.includes(fold(l.name))) })).sort((x, y) => (y.hit ? 1 : 0) - (x.hit ? 1 : 0) || String(x.l.name).localeCompare(String(y.l.name), 'ar'));
    if (!free.length) { toast('مفيش عناوين على بوسطة مش مربوطة بمبتكر', 'error'); return; }
    const label = (x) => (x.hit ? '★ مقترح — ' : '') + x.l.name + (x.l.city ? ' — ' + x.l.city + (x.l.district ? '، ' + x.l.district : '') : '');
    K.form({ title: 'اربط عنوان من بوسطة — ' + v.name, values: { loc: free[0].hit ? free[0].l.id : '' }, submitLabel: 'اربط',
      note: h('p', { class: 't-small', style: 'margin:0 0 8px' }, 'العناوين اللي على بوسطة ومش مربوطة بأي مبتكر. اللي اسمه شبه اسم المبتكر عليه «مقترح».'),
      fields: (f, e, set) => [K.field.select('loc', 'العنوان على بوسطة', [{ value: '', label: '— اختار —' }].concat(free.map((x) => ({ value: x.l.id, label: label(x) }))), f, e, set)],
      validate: (f) => (f.loc ? {} : { loc: 'اختار العنوان' }),
      submit: (f, mm) => {
        if (mm._busy) return false; mm._busy = true; const bb = K.busy('بنربط العنوان…');
        A().link(v.id, f.loc).then((r) => { mm._busy = false; if (!r.ok) { bb.fail(whyOf(r)); return; } bb.done('العنوان اتربط بالمبتكر'); mm.close(); redraw && redraw(); }, () => { mm._busy = false; bb.fail(WHY.network); });
        return false;
      } });
  }

  // the drawer's card
  let lastDraw = null; // another member's write (the live «vendors» signal) redraws the open drawer
  window.addEventListener('ib:maker-addresses', () => { if (lastDraw && document.querySelector('[data-ma-list]')) { const d = lastDraw; setTimeout(() => d(), 0); } });
  function section(v, { section: sec, redraw }) {
    const M = A(); if (!M) return null; lastDraw = redraw;
    if (M.state() === 'idle') M.load();
    const list = M.of(v.id); const can = M.canEdit();
    const VD = window.IbtekrVendors || null;
    // decision 10 (Safwat 21 Dec «خلي المحافظة تبان بالاسم»): the governorate by its name, not the site's code («EG-25»)
    const ap = v.addressParts && typeof v.addressParts === 'object' ? v.addressParts : null;
    const dokanText = (VD && VD.addressText && ap ? VD.addressText(Object.assign({}, ap, { state: M.stateName ? M.stateName(ap.state) : ap.state })) : '') || v.address || '';
    const chip = (r) => r.bostaId ? h('span', { class: 'tg tg-success', 'data-ma-on': '' }, 'على بوسطة') : h('span', { class: 'tg tg-neutral', 'data-ma-off': '' }, 'مش على بوسطة');
    const card = (r) => h('div', { class: 'ma-card', 'data-ma-row': r.id, style: 'border:1px solid var(--color-border-subtle);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:4px' },
      h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, h('b', null, r.name), r.store ? h('span', { class: 'tg tg-gold', 'data-ma-store-tag': '' }, 'عنوان المتجر (Dokan)') : null, chip(r),
        can ? h('span', { style: 'margin-inline-start:auto' }, K.RowMenu([{ label: 'تعديل', icon: 'edit', run: () => form({ vendor: v, row: r, onSave: () => redraw && redraw() }) },
          r.bostaId ? null : { label: 'سجّل العنوان على بوسطة', icon: 'truck', run: () => toBosta(r, redraw) },
          { label: 'حذف', icon: 'trash', danger: true, run: () => remove(r, redraw) }].filter(Boolean), 'إجراءات ' + r.name)) : null),
      h('div', { class: 't-small' }, M.textOf(r)),
      h('div', { class: 't-small', style: 'color:var(--color-text-secondary)' }, r.first + ' ' + r.last + ' · ', h('span', { dir: 'ltr' }, r.phone)),
      can && !r.bostaId ? h('div', null, U.Button({ size: 'sm', label: 'سجّل العنوان في بوسطة', attrs: { 'data-ma-to-bosta': r.id }, onClick: () => toBosta(r, redraw) })) : null);
    const hasStore = list.some((r) => r.store);
    const dokanCard = !hasStore && dokanText ? h('div', { class: 'ma-card', 'data-ma-dokan': '', style: 'border:1px dashed var(--color-border-subtle);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px' },
      h('div', { style: 'display:flex;gap:8px;align-items:center' }, h('b', null, 'عنوان المتجر على الموقع'), h('span', { class: 'tg tg-gold' }, 'Dokan')), h('div', { class: 't-small' }, dokanText),
      can ? h('div', null, U.Button({ size: 'sm', label: 'كمّله واحفظه كعنوان', attrs: { 'data-ma-from-dokan': '' }, onClick: () => form({ vendor: v, pre: { name: v.name + ' 1', address: [ap && ap.street_1, ap && ap.street_2].filter(Boolean).join(' — '), store: true, state: String((ap && ap.state) || ''), area: String((ap && ap.city) || '') }, onSave: () => redraw && redraw() }) })) : null) : null;
    const head = can ? h('span', { style: 'display:inline-flex;gap:6px' },
      U.Button({ type: 'text', size: 'sm', label: 'اربط من بوسطة', attrs: { 'data-ma-link': '' }, onClick: () => linkPopup(v, redraw) }),
      U.Button({ type: 'text', size: 'sm', label: '+ عنوان', attrs: { 'data-ma-add': '', 'aria-label': 'إضافة عنوان للمبتكر' }, onClick: () => form({ vendor: v, pre: { name: v.name + ' ' + (list.length + 1), store: false } /* the live test 21 Dec: a new address never takes over the Dokan address unless ticked */, onSave: () => redraw && redraw() }) })) : null;
    const body = M.state() === 'loading' && !list.length ? [h('p', { class: 't-small', style: 'margin:0' }, 'بنحمّل العناوين…')]
      : list.length || dokanCard ? [dokanCard].concat(list.map(card)).filter(Boolean) : [h('p', { class: 't-small', style: 'margin:0;color:var(--color-text-secondary)', 'data-ma-empty': '' }, 'لسه مفيش عناوين للمبتكر ده.')];
    return sec('عناوين المبتكر', head, h('div', { 'data-ma-list': '', style: 'display:flex;flex-direction:column;gap:8px' }, ...body));
  }

  // the add-maker popup: the typed addresses before the maker exists
  function draftsBlock(drafts, redraw, vendorName) {
    const list = h('div', { 'data-ma-drafts': '', style: 'display:flex;flex-direction:column;gap:6px' },
      ...drafts.map((d, i) => h('div', { 'data-ma-draft': String(i), style: 'border:1px solid var(--color-border-subtle);border-radius:8px;padding:8px 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap' },
        h('b', null, d.name), d.store ? h('span', { class: 'tg tg-gold' }, 'عنوان المتجر') : null, d.bosta ? h('span', { class: 'tg tg-success' }, 'هيتسجّل على بوسطة') : h('span', { class: 'tg tg-neutral' }, 'هنا بس'),
        h('span', { class: 't-small', style: 'flex-basis:100%' }, [d.address, d.districtName, d.stateName].filter(Boolean).join('، ')),
        U.Button({ type: 'text', size: 'sm', label: 'تعديل', onClick: () => form({ vendor: { name: vendorName() }, draft: true, pre: d, title: 'تعديل العنوان', onSave: (x) => { drafts[i] = x; redraw(); } }) }),
        U.Button({ type: 'text', size: 'sm', label: 'شيل', onClick: () => { drafts.splice(i, 1); redraw(); } }))));
    return h('div', { 'data-ma-add-block': '', style: 'display:flex;flex-direction:column;gap:8px' },
      h('div', { style: 'display:flex;align-items:center;gap:8px' }, h('b', { class: 't-label' }, 'عناوين المبتكر'),
        U.Button({ type: 'text', size: 'sm', label: '+ عنوان', attrs: { 'data-ma-draft-add': '' }, onClick: () => form({ vendor: { name: vendorName() }, draft: true, pre: { name: (vendorName() || 'المبتكر') + ' ' + (drafts.length + 1), store: !drafts.some((x) => x.store) }, onSave: (x) => { if (x.store) drafts.forEach((y) => { y.store = false; }); drafts.push(x); redraw(); } }) })),
      drafts.length ? list : h('p', { class: 't-small', style: 'margin:0;color:var(--color-text-secondary)' }, 'ضيف عنوان أو أكتر — أول عنوان «عنوان المتجر» بيروح لمتجره على الموقع، وأي عنوان عليه «سجّله على بوسطة» بيتسجّل كمكان استلام.'));
  }
  // after the maker is made: the drafts written, the store one onto his Dokan address too, the flagged ones on Bosta
  async function saveDrafts(vendorId, drafts) {
    const out = { saved: 0, bosta: 0, failed: [] };
    if (!A() || !drafts || !drafts.length) return out;
    for (const d of drafts) {
      const r = await A().add(vendorId, d, { bosta: !!d.bosta });
      if (!r.ok) { out.failed.push(d.name + ': ' + whyOf(r)); continue; }
      out.saved += 1; if (d.bosta) { if (r.bosta && r.bosta.ok) out.bosta += 1; else out.failed.push(d.name + ' (بوسطة): ' + whyOf(r.bosta)); }
      if (d.store) pushStore(vendorId, d);
    }
    return out;
  }
  // the store draft → Dokan's parts for the new maker's input (the store is made with it)
  const draftParts = (drafts) => { const s = (drafts || []).find((d) => d.store); return s ? partsOf(s) : null; };

  window.IBMakerAddrUI = { section, form, draftsBlock, saveDrafts, draftParts, partsOf, linkPopup };
})();
