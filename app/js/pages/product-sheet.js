/* «ارفع شيت» in «تعديل منتج» (Safwat 29 Nov — «ارفع شيت و احدد ده بتاع اي يعني تعديل اسعار او تغيير صور او تغيير اي تحديدا و يتراجع مع
   القوالب»; docs/superpowers/plans/2026-11-29-assistants-products.md decision 3). Not a block. The member picks what the sheet is for, the
   sheet is checked against that kind's template (the owner's sheets' own column names — flow-domain.js HEAD_SIMPLE), every row is matched
   to its product by the SKU, and a review shows each change («من» → «إلى») before anything is written — through IBProducts (the site's
   own rules: products_batch for the prices / the status and the categories, product_save one by one for the data and the images).
     IBProductSheet.KINDS                       → [[id, label, hint]] — the sheets that change the products
     IBProductSheet.LIST                        → [id, label, hint] of «قايمة منتجات» (Safwat 3 Dec): a column of SKUs that only picks the
                                                  products — the price scan, the delete and the edit's own pick; any other column is left
     IBProductSheet.TEMPLATES[kind]             → the template's columns (SKU first; «قايمة منتجات» = SKU alone)
     IBProductSheet.check(kind, rows)           → pure: { error } | { cols: { key: index }, rows: [[…cells]] } — the header row against the template
     IBProductSheet.skus(checked)               → pure: «قايمة منتجات»'s SKUs in their order, each once (any case)
     IBProductSheet.plan(kind, checked, products, cats) → pure: { items: [{ id, sku, name, img, change, from, ar? }], missing: [sku], bad: [{ sku, why }] }
     IBProductSheet.template(kind)              → the template as an Excel file (browser)
     IBProductSheet.read(file)                  → Promise of the rows (browser — IbtekrProducts.parseXlsx / parseCsv)
     IBProductSheet.review(kind, plan, o)       → the review popup; «طبّق» writes and says what happened (browser) */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBProductSheet = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const str = (v) => String(v == null ? '' : v).trim();
  const KINDS = [['prices', 'الأسعار', 'السعر قبل الخصم وسعر البيع'], ['images', 'الصور', 'لينكات صور المنتج من الموقع بالترتيب'],
    ['data', 'البيانات', 'الاسم والوصف المختصر بالعربي والإنجليزي'], ['state', 'الحالة والقسم', 'منشور / مسودة والأقسام']];
  // «قايمة منتجات» (Safwat 3 Dec — «امكانية اني ارفع اكتر من منتج او ارفع شيت … يرفع شيت او يضيف اكتر من sku»): the SKUs alone, no change
  const LIST = Object.freeze(['list', 'قايمة منتجات', 'عمود SKU — المنتجات اللي فيه بتتحدد، وأي عمود تاني بيتساب']);
  const labelOf = (kind) => (kind === LIST[0] ? LIST : KINDS.find((x) => x[0] === kind) || [0, ''])[1];
  // each kind's columns: [key, the template's name, other names it is read by] — the owner's sheets' own names (flow-domain.js)
  const COLS = {
    prices: [['regular', 'Regular Price'], ['sale', 'Sale Price']],
    images: [['img1', 'image1'], ['img2', 'image2'], ['img3', 'image3'], ['img4', 'image4'], ['img5', 'image5', ['Image 5']], ['img6', 'image6']],
    data: [['nameEn', 'Product Name EN'], ['nameAr', 'Product Name AR'], ['shortEn', 'Short Description EN'], ['shortAr', 'Short Description AR']],
    state: [['status', 'Status', ['الحالة']], ['cats', 'Product Category', ['الأقسام', 'القسم']]],
  };
  const TEMPLATES = Object.fromEntries(Object.keys(COLS).map((k) => [k, ['SKU'].concat(COLS[k].map((c) => c[1]))]).concat([[LIST[0], ['SKU']]]));
  const key = (s) => str(s).toLowerCase().replace(/\s+/g, '');
  /** The header row against the kind's template: SKU and one of its columns at least; a column it does not have refuses the sheet. */
  function check(kind, rows) {
    const cols = kind === LIST[0] ? [] : COLS[kind]; if (!cols) return { error: 'اختار الشيت ده بتاع إيه' };
    const R = arr(rows).filter((r) => arr(r).some((c) => str(c)));
    if (!R.length) return { error: 'الشيت فاضي' };
    const head = arr(R[0]).map(str); const at = {}; const extra = [];
    head.forEach((hd, i) => {
      if (!hd) return; const k0 = key(hd);
      if (k0 === 'sku') { at.sku = i; return; }
      const c = cols.find((x) => key(x[1]) === k0 || arr(x[2]).some((y) => key(y) === k0));
      if (c) at[c[0]] = i; else extra.push(hd);
    });
    if (at.sku == null) return { error: 'الشيت لازم يبقى فيه عمود SKU — نزّل القالب واملاه' };
    if (kind === LIST[0]) return { cols: { sku: at.sku }, rows: R.slice(1, 1001) }; // a list: SKU alone — the site's own export goes as it is
    if (extra.length) return { error: 'الأعمدة دي مش في قالب «' + labelOf(kind) + '»: ' + extra.slice(0, 4).join('، ') + ' — نزّل القالب واملاه' };
    if (Object.keys(at).length < 2) return { error: 'الشيت مافيهوش ولا عمود من قالب «' + labelOf(kind) + '»' };
    return { cols: at, rows: R.slice(1, 1001) };
  }
  /** «قايمة منتجات»: the SKUs of the checked sheet in their order, each once (any case) — matched to the products by whoever picks them. */
  function skus(checked) {
    if (!checked || !checked.cols || checked.cols.sku == null) return [];
    const seen = new Set(); const out = [];
    for (const r of arr(checked.rows)) { const s0 = str(arr(r)[checked.cols.sku]); const k0 = s0.toLowerCase(); if (!s0 || seen.has(k0)) continue; seen.add(k0); out.push(s0); }
    return out;
  }
  const num = (v) => { const t = str(v).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٬\s]/g, ''); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 && n <= 10000000 ? Math.round(n * 100) / 100 : NaN; };
  // a link to one of the site's uploads (the server checks its host again — woo-sync product_save)
  const UPLOAD = /^https:\/\/[a-z0-9.-]+\/wp-content\/uploads\/[^?#<>"'\s\\]+\.(webp|jpe?g|png)$/i;
  const STATUS = { publish: 'publish', 'منشور': 'publish', 'نشر': 'publish', draft: 'draft', 'مسودة': 'draft', 'مسوده': 'draft', pending: 'pending', 'في انتظار المراجعة': 'pending' };
  const STATUS_NAME = { publish: 'منشور', draft: 'مسودة', pending: 'في انتظار المراجعة' };
  /** Each row → its product and its change; a row with nothing written = no change; a SKU not on the site = missing; a bad cell = bad. */
  function plan(kind, checked, products, cats) {
    const out = { items: [], missing: [], bad: [] }; if (!checked || !checked.cols) return out;
    const bySku = new Map(arr(products).filter((p) => p && p.sku).map((p) => [str(p.sku).toLowerCase(), p]));
    const catBy = (t) => { const k0 = key(t); const L = arr(cats); return L.find((c) => key(c.path) === k0) || L.find((c) => key(c.name) === k0) || L.find((c) => key(String(c.path).split('›').pop()) === k0) || null; };
    const cell = (r, k) => (checked.cols[k] == null ? '' : str(r[checked.cols[k]]));
    const seen = new Set();
    for (const r of checked.rows) {
      const sku = cell(r, 'sku'); if (!sku) continue; const k0 = sku.toLowerCase();
      if (seen.has(k0)) { out.bad.push({ sku, why: 'الـ SKU متكرر في الشيت' }); continue; } seen.add(k0);
      const p = bySku.get(k0); if (!p) { out.missing.push(sku); continue; }
      const base = { id: p.id, sku: p.sku, name: p.nameEn || p.nameAr || p.sku, img: p.img || '' };
      if (kind === 'prices') {
        const reg = num(cell(r, 'regular')); const sale = num(cell(r, 'sale'));
        if (Number.isNaN(reg) || Number.isNaN(sale)) { out.bad.push({ sku, why: 'السعر مش رقم' }); continue; }
        if (p.type === 'Variable') { out.bad.push({ sku, why: 'منتج بتركيبات — أسعار تركيباته من صفحته' }); continue; }
        const r1 = reg == null ? Number(p.regular) || null : reg; const s1 = sale == null ? Number(p.sale) || null : sale;
        if (r1 != null && s1 != null && s1 > r1) { out.bad.push({ sku, why: 'سعر البيع أكبر من السعر قبل الخصم' }); continue; }
        const change = {}; if (reg != null && reg !== Number(p.regular)) change.regular_price = String(reg); if (sale != null && sale !== Number(p.sale)) change.sale_price = String(sale);
        if (Object.keys(change).length) out.items.push(Object.assign(base, { change, from: { regular_price: p.regular || '—', sale_price: p.sale || '—' } }));
      } else if (kind === 'images') {
        const links = ['img1', 'img2', 'img3', 'img4', 'img5', 'img6'].map((k) => cell(r, k)).filter(Boolean);
        if (!links.length) continue;
        const wrong = links.find((x) => !UPLOAD.test(x) || x.includes('..')); if (wrong) { out.bad.push({ sku, why: 'لينك صورة مش من رفع الموقع: ' + wrong.slice(0, 60) }); continue; }
        out.items.push(Object.assign(base, { change: { images: links.map((src) => ({ src })) }, from: { images: (Number(p.imageCount) || 0) + ' صورة' } }));
      } else if (kind === 'data') {
        const nEn = cell(r, 'nameEn'); const nAr = cell(r, 'nameAr'); const sEn = cell(r, 'shortEn'); const sAr = cell(r, 'shortAr');
        if ([nEn, nAr, sEn, sAr].some((x) => /[<>]/.test(x))) { out.bad.push({ sku, why: 'فيه < أو > — من غيرهم' }); continue; }
        if ([nEn, nAr].some((x) => x.length > 200) || [sEn, sAr].some((x) => x.length > 5000)) { out.bad.push({ sku, why: 'كلام أطول من المسموح' }); continue; }
        const change = {}; const ar = {};
        if (nEn && nEn !== (p.nameEn || '')) change.name = nEn; if (sEn) change.short_description = sEn;
        if (nAr && nAr !== (p.nameAr || '')) ar.name = nAr; if (sAr) ar.short_description = sAr;
        if (Object.keys(change).length || Object.keys(ar).length) out.items.push(Object.assign(base, { change, ar, from: { name: p.nameEn || '—', 'ar.name': p.nameAr || '—' } }));
      } else if (kind === 'state') {
        const s0 = cell(r, 'status'); const c0 = cell(r, 'cats');
        const status = s0 ? STATUS[s0.toLowerCase()] || STATUS[s0] || null : null; if (s0 && !status) { out.bad.push({ sku, why: 'الحالة «' + s0 + '» مش معروفة (منشور / مسودة / في انتظار المراجعة)' }); continue; }
        const names = c0 ? c0.split(/[|،,\n]/).map(str).filter(Boolean) : [];
        const found = names.map((n) => [n, catBy(n)]); const lost = found.find((x) => !x[1]);
        if (lost) { out.bad.push({ sku, why: 'القسم «' + lost[0] + '» مش على الموقع' }); continue; }
        const change = {}; if (status && status !== p.wooStatus) change.status = status; if (found.length) change.categories = [...new Set(found.map((x) => Number(x[1].id)))];
        if (Object.keys(change).length) out.items.push(Object.assign(base, { change, from: { status: STATUS_NAME[p.wooStatus] || p.wooStatus || '—', categories: arr(p.cats).join('، ') || '—' } }));
      }
    }
    return out;
  }
  // the change of an item, as the review says it
  const NAMES = { regular_price: 'السعر قبل الخصم', sale_price: 'سعر البيع', images: 'الصور', name: 'الاسم بالإنجليزي', short_description: 'الوصف المختصر', status: 'الحالة', categories: 'الأقسام' };
  function changeText(it, cats) {
    const c = it.change || {}; const out = [];
    for (const k of Object.keys(c)) {
      const to = k === 'images' ? c.images.length + ' صورة' : k === 'categories' ? c.categories.map((id) => ((arr(cats).find((x) => Number(x.id) === Number(id)) || {}).path || id)).join('، ') : k === 'status' ? STATUS_NAME[c.status] || c.status : k === 'short_description' ? 'اتغيّر' : String(c[k]);
      const from = it.from && it.from[k] != null ? String(it.from[k]) : ''; out.push(NAMES[k] + ': ' + (from && k !== 'short_description' ? from + ' ← ' : '') + to);
    }
    if (it.ar && it.ar.name) out.push('الاسم بالعربي: ' + ((it.from && it.from['ar.name']) || '—') + ' ← ' + it.ar.name);
    if (it.ar && it.ar.short_description) out.push('الوصف المختصر بالعربي: اتغيّر');
    return out.join(' · ');
  }

  // ---- the browser
  const U = () => w.IBUI; const K = () => w.IBKit; const PR = () => w.IBProducts;
  function template(kind) { const k = K(); if (!k || !k.xlsxExport || !TEMPLATES[kind]) return null; return k.xlsxExport((kind === LIST[0] ? 'قالب ' : 'قالب تعديل المنتجات — ') + labelOf(kind) + '.xlsx', labelOf(kind), [TEMPLATES[kind]]); }
  async function read(file) {
    const P = w.IbtekrProducts; if (!P) throw new Error('no parser');
    return /\.xlsx$/i.test(file.name) ? P.parseXlsx(new Uint8Array(await file.arrayBuffer())) : P.parseCsv(await file.text());
  }
  /** The review: each product and its change, the SKUs not found and the rows refused; «طبّق على N منتج» writes. o: { onDone(result) } */
  function review(kind, p, o) {
    const u = U(); const k = K(); if (!u || !u.Modal) return null; const { h, Button } = u; const opt = o || {}; const cats = PR() && PR().categories ? PR().categories() : [];
    const label = labelOf(kind); let busy = false; let m = null;
    const box = h('div', { 'data-psheet-review': kind },
      h('p', { class: 't-small help', style: 'margin:0 0 10px' }, 'ده اللي هيتغيّر على الموقع من شيت «' + label + '» — مفيش حاجة بتتكتب لحد ما تدوس «طبّق».'),
      p.items.length ? h('div', { class: 'scroll-x' }, h('table', { class: 'tbl-v2 psheet-tbl', 'data-psheet-tbl': '' },
        h('thead', null, h('tr', null, h('th', null, 'المنتج'), h('th', null, 'SKU'), h('th', null, 'التغيير'))),
        h('tbody', null, p.items.map((it) => h('tr', { 'data-psheet-row': it.sku }, h('td', null, h('span', { class: 'psheet-prod' }, it.img ? h('img', { src: it.img, alt: '', loading: 'lazy' }) : h('span', { class: 'psheet-noimg' }), h('b', null, it.name))),
          h('td', { dir: 'ltr' }, it.sku), h('td', null, changeText(it, cats)))))))
        : u.InlineNote({ kind: 'info', children: 'مفيش تغيير في الشيت ده — كل الخانات زي اللي على الموقع أو فاضية.' }),
      p.missing.length ? u.InlineNote({ kind: 'warning', children: h('span', { 'data-psheet-missing': String(p.missing.length) }, 'مش على الموقع (' + p.missing.length + '): ' + p.missing.slice(0, 12).join('، ') + (p.missing.length > 12 ? '…' : '')) }) : null,
      p.bad.length ? u.InlineNote({ kind: 'error', children: h('span', { 'data-psheet-bad': String(p.bad.length) }, p.bad.slice(0, 8).map((b) => b.sku + ': ' + b.why).join(' — ') + (p.bad.length > 8 ? ' …' : '')) }) : null);
    const apply = async () => {
      if (busy || !p.items.length) return; busy = true; const P = PR(); const b = k && k.busy ? k.busy('بنحدّث ' + p.items.length + ' منتج على الموقع…') : null;
      let done = 0; const failed = [];
      try {
        if (kind === 'prices' || kind === 'state') {
          const r = await P.batch(p.items.map((it) => Object.assign({ id: it.id }, it.change)), (d, t) => { if (b && b.set) b.set('بنحدّث ' + d + ' من ' + t + '…'); });
          if (!r.ok) throw Object.assign(new Error(r.reason || 'failed'), { r }); if (r.result === 'skipped') throw Object.assign(new Error('skipped'), { r });
          done = r.updated || 0; failed.push(...arr(r.failedIds), ...arr(r.arFailedIds));
        } else {
          for (const it of p.items) {
            const r = await P.save(it.id, { fields: it.change, ar: it.ar && Object.keys(it.ar).length ? it.ar : undefined });
            if (r && r.ok && r.result === 'ok') done += 1; else if (r && r.result === 'skipped') throw Object.assign(new Error('skipped'), { r }); else failed.push(it.id);
            if (b && b.set) b.set('بنحدّث ' + (done + failed.length) + ' من ' + p.items.length + '…');
          }
        }
        if (b && b.done) b.done(failed.length ? 'اتحدّث ' + done + ' — ' + failed.length + ' ماتحدّثوش' : 'اتحدّث ' + done + ' منتج');
        m.close(); if (typeof opt.onDone === 'function') opt.onDone({ ok: true, done, failed });
      } catch (e) {
        const r = e && e.r; const why = r && r.result === 'skipped' ? 'الكتابة على الموقع واقفة دلوقتي' : r && r.reason === 'forbidden' ? 'التعديل ده مش من صلاحياتك' : 'ماقدرناش نحدّث — جرّب تاني';
        if (b && b.fail) b.fail(why); else if (k) k.toast(why, 'error'); busy = false;
        if (typeof opt.onDone === 'function') opt.onDone({ ok: false, done, failed, reason: why });
      }
    };
    m = u.Modal({ title: 'مراجعة شيت «' + label + '»', body: [box], footer: [Button({ label: 'إلغاء', onClick: () => m.close() }),
      Button({ type: 'primary', label: 'طبّق على ' + p.items.length + (p.items.length === 1 ? ' منتج' : ' منتجات'), disabled: !p.items.length, attrs: { 'data-psheet-apply': '' }, onClick: apply })] });
    if (m && m.el) m.el.classList.add('wide');
    return m;
  }
  return Object.freeze({ KINDS, LIST, TEMPLATES, check, skus, plan, changeText, template, read, review });
});
