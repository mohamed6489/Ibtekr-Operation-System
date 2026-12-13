/* «طلبات خاصة» on an order line and the pictures on «ملاحظة للمبتكر» (Safwat 12 Dec — docs/superpowers/plans/2026-12-12-special-requests.md).
   Not a block. Two popups on the kit's form (K.form), opened from «تعديل المنتج» in the orders page (block 29 closes its own popup first and
   opens it again after — the orders popup is always above the kit's layers):
     · open(line, back)       the size and the colour from the product's own options (products.attrs) or «أخرى» by hand, the price (the line's
                              value in the system — the site is not written), and pictures (PNG / JPG / WebP ≤ 5 MB, up to 6) → IBOrderSpecial.setSpecial;
                              «شيل الطلب الخاص» = back to the line's own value.
     · noteFiles(line, back)  the pictures on the maker's note → IBOrderSpecial.setNoteFiles.
   The maker sees both on his line in the portal. */
(function () {
  'use strict';
  const K = () => window.IBKit; const U = () => window.IBUI; const A = () => window.IBOrderSpecial;
  const h = (...a) => U().h(...a);
  const toast = (m, t) => { if (K() && K().toast) K().toast(m, t); };
  const OTHER = '__other';
  // the line's value on the screen at once (the orders page reads it again after): the special price, else the site's
  const valueOf = (line) => (line.special && line.special.price != null ? Number(line.special.price) : (line.totSite != null ? line.totSite : line.tot));
  const money = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

  // the pictures' strip: a thumbnail each with ×, and «ارفع صورة» (the file goes up at once — the list is saved with «حفظ»)
  function filesEl(line, files, onChange) {
    const max = A().FILES_MAX;
    const box = h('div', { class: 'osp-files', 'data-osp-files': '' });
    files.forEach((p, i) => {
      const img = h('img', { alt: 'صورة ' + (i + 1), loading: 'lazy' });
      A().url(p).then((u) => { if (u) img.src = u; });
      box.append(h('div', { class: 'osp-thumb', 'data-osp-file': p }, img,
        h('button', { type: 'button', class: 'osp-x', 'aria-label': 'شيل الصورة ' + (i + 1), onClick: () => onChange(files.filter((x) => x !== p)) }, '×')));
    });
    if (files.length < max) {
      const input = h('input', { type: 'file', accept: A().MIME.join(','), multiple: true, hidden: true, 'data-osp-input': '' });
      input.addEventListener('change', async () => {
        const list = Array.from(input.files || []).slice(0, max - files.length); input.value = '';
        let next = files.slice();
        for (const f of list) {
          const r = await A().upload(line.oid, line.itemId, f);
          if (!r.ok) { toast(r.message || 'تعذّر رفع الصورة', 'error'); continue; }
          next = next.concat(r.path);
        }
        onChange(next);
      });
      box.append(h('label', { class: 'osp-add btn', 'data-osp-add': '' }, input, '+ ارفع صورة'));
    }
    box.append(h('div', { class: 'osp-help t-small' }, 'PNG أو JPG أو WebP — 5 ميجا للصورة، لحد ' + max + ' صور'));
    return box;
  }

  // a choice from the product's options, else «أخرى» with a box
  const pickOf = (opts, v) => (!v ? '' : opts.includes(v) ? v : OTHER);
  function choice(key, label, opts, f, e, set) {
    const out = [];
    if (opts.length) {
      out.push(K().field.select(key + 'Pick', label, [{ value: '', label: '— زي ما هو —' }].concat(opts.map((x) => ({ value: x, label: x }))).concat([{ value: OTHER, label: 'أخرى (اكتبه)' }]), f, e,
        (k, v) => { set(k, v, true); if (v !== OTHER) set(key, v); else set(key, ''); }, { attrs: { ['data-osp-' + key]: '' } }));
      if (f[key + 'Pick'] === OTHER) out.push(K().field.text(key, label + ' (أخرى)', f, e, set, { placeholder: 'اكتب ' + label, attrs: { ['data-osp-' + key + '-other']: '' } }));
    } else out.push(K().field.text(key, label, f, e, set, { placeholder: 'المنتج مالوش ' + label + ' على الموقع — اكتبه', attrs: { ['data-osp-' + key + '-other']: '' } }));
    return out;
  }

  function open(line, back) {
    if (!A() || !A().can()) { toast('الطلبات الخاصة محتاجة صلاحية تعديل حالة الأوردرات', 'error'); return; }
    const sp = line.special || {};
    A().options(line.pid).then((o) => {
      let files = Array.isArray(sp.files) ? sp.files.slice() : [];
      let saved = false;
      const m = K().form({
        title: 'طلبات خاصة — ' + (line.prod || 'المنتج'),
        values: { size: sp.size || '', color: sp.color || '', price: sp.price != null ? String(sp.price) : '', sizePick: pickOf(o.size, sp.size), colorPick: pickOf(o.colors, sp.color) },
        note: U().InlineNote({ children: 'اللي هنا للسيستم والمبتكر بس — الموقع مابيتغيّرش. السعر الجديد هو قيمة المنتج في الأوردرات والمبيعات عندنا (القيمة على الموقع ' + money(line.totSite != null ? line.totSite : line.tot) + ' ج.م).' }),
        fields: (f, e, set, draw) => [
          ...choice('size', 'المقاس', o.size, f, e, set),
          ...choice('color', 'اللون', o.colors, f, e, set),
          K().field.text('price', 'السعر (ج.م)', f, e, set, { placeholder: 'فاضي = القيمة زي ما هي', attrs: { inputmode: 'decimal', dir: 'ltr', 'data-osp-price': '' } }),
          h('div', { class: 'field' }, h('label', null, 'صور الطلب'), filesEl(line, files, (n) => { files = n; draw(); })),
        ],
        validate: (f) => { const e = {}; const p = String(f.price || '').trim(); if (p && !(/^\d+(\.\d{1,2})?$/.test(p) && Number(p) <= 10000000)) e.price = 'اكتب رقم من صفر لفوق'; ['size', 'color'].forEach((k) => { const v = String(f[k] || ''); if (v.length > 80 || /[<>]/.test(v)) e[k] = 'طويل أو فيه رموز مش مسموحة'; }); return e; },
        extraFooter: line.special ? (f, mm) => U().Button({ type: 'text', label: 'شيل الطلب الخاص', attrs: { 'data-osp-clear': '' }, onClick: async () => {
          const r = await A().setSpecial(line.itemId, {}); if (!r.ok) { toast(r.message || 'مقدرناش نشيله', 'error'); return; }
          line.special = null; line.tot = valueOf(line); saved = true; toast('الطلب الخاص اتشال — القيمة رجعت زي الموقع', 'success'); mm.close(); } }) : null,
        submitLabel: 'حفظ الطلب الخاص', cancelLabel: 'رجوع',
        submit: (f, mm) => {
          if (mm._busy) return false; mm._busy = true;
          A().setSpecial(line.itemId, { size: f.size, color: f.color, price: f.price, files }).then((r) => {
            mm._busy = false;
            if (!r.ok) { toast(r.message || 'مقدرناش نحفظ', 'error'); return; }
            line.special = r.special; line.tot = valueOf(line); saved = true; toast(r.special ? 'الطلب الخاص اتحفظ' : 'مفيش طلب خاص — القيمة زي الموقع', 'success'); mm.close();
          });
          return false;
        },
        onClose: () => { if (typeof back === 'function') setTimeout(() => back(saved), 0); },
      });
      m.el.setAttribute('data-order-special', line.itemId);
    });
  }

  function noteFiles(line, back) {
    if (!A() || !A().can()) { toast('الصور محتاجة صلاحية تعديل حالة الأوردرات', 'error'); return; }
    let files = (line.noteFiles || []).slice(); let saved = false;
    const m = K().form({
      title: 'صور ملاحظة المبتكر — ' + (line.prod || 'المنتج'),
      values: {},
      note: U().InlineNote({ children: 'الصور دي بتظهر للمبتكر مع الملاحظة على المنتج ده في بوابته.' }),
      fields: (f, e, set, draw) => [filesEl(line, files, (n) => { files = n; draw(); })],
      submitLabel: 'حفظ الصور', cancelLabel: 'رجوع',
      submit: (f, mm) => {
        if (mm._busy) return false; mm._busy = true;
        A().setNoteFiles(line.itemId, files).then((r) => { mm._busy = false; if (!r.ok) { toast(r.message || 'مقدرناش نحفظ', 'error'); return; }
          line.noteFiles = r.files; saved = true; toast('الصور اتحفظت', 'success'); mm.close(); });
        return false;
      },
      onClose: () => { if (typeof back === 'function') setTimeout(() => back(saved), 0); },
    });
    m.el.setAttribute('data-order-note-files', line.itemId);
  }

  // one line under the product in «تعديل المنتج»: what the special request says
  function summary(sp) {
    if (!sp) return '';
    return [sp.size ? 'المقاس: ' + sp.size : '', sp.color ? 'اللون: ' + sp.color : '', sp.price != null ? 'السعر: ' + money(sp.price) + ' ج.م' : '', sp.files && sp.files.length ? sp.files.length + ' صورة' : ''].filter(Boolean).join(' · ');
  }
  window.IBOrderSpecialUI = { open, noteFiles, summary };
})();
