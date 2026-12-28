/* «أداة الصور» (phase 5.4, plan docs/superpowers/plans/2026-10-31-phase-5-4-images.md, decision 5) — the prototype's images
   tool (artifact «نظام إبتكر», block 18) on Magnific through IBImages (the ai-images Edge Function). Tabs: صورة لصورة (a photo
   shrunk in the browser, or a product on the site by its SKU — the server fetches its photo), نص لصورة (words alone), تعديل
   الصورة (remove the background / upscale on a site product's photo), صورة المقاس (decision 15: the dimension drawing of a site
   product — its sizes from the site or typed, the studio flow's fourth-shot words, shape `size`). The shared
   fields: the shape, the count (1–4), the size (IMG_SIZES or custom), the model, with the credits before the call. The results
   land in bucket ai-images under the member: a preview (signed URL), a download, and «احفظ على المنتج» through IBProducts.addImages
   (woo-sync product_images_add: products.edit, WOO_PUSH_ENABLED) after a confirmation. «سجل الصور» = the member's image runs.
   «إعدادات الصور» (the admin): this month's credits, the default model and the monthly credit cap (decision 3). The products page
   routes #products-tool-images[-<product id>] here: IBImagesView.route / view. */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Icon, Button } = U;
  const IM = () => window.IBImages, PR = () => window.IBProducts;
  const R = () => window.IBPages.render('products');
  const go = (hs) => { const p = window.IBPages.all && window.IBPages.all().products; if (p && p.api && p.api.go) p.api.go(hs); else { location.hash = hs; } };
  const chipBtn = (label, on, onClick, attrs) => h('button', Object.assign({ type: 'button', class: 'chip', 'aria-pressed': String(!!on), onClick }, attrs || {}), label);
  const Card = (title, sub, body, acts) => K.Section(title, [].concat(body).filter(Boolean), acts, { sub });
  const Tag = K.Tag;
  const safeSrc = (s) => (typeof s === 'string' && s.startsWith('https://') ? s : '');
  // a result's thumbnail: the bucket's signed URL (IBImages caches it and announces ib:images when it lands); a file gone says so
  // (decision 14 of 2026-12-23-ai-models-live.md — IBImages.urlGone: the storage said «not found»)
  const goneOf = (bucket, path) => !!path && !!IM().urlGone && IM().urlGone(bucket, path);
  const Thumb = (bucket, path) => {
    const u = path ? safeSrc(IM().imageUrl(bucket, path)) : '';
    if (u) return h('span', { class: 'thumb' }, h('img', { src: u, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }));
    const gone = goneOf(bucket, path);
    return h('span', { class: 'thumb' + (gone ? ' gone' : ''), role: 'img', 'aria-label': gone ? 'الصورة مش موجودة' : path ? 'بتحمّل الصورة' : 'مفيش صورة', title: gone ? 'الصورة مش موجودة' : null }, Icon('image'));
  };

  // a run's time (decision 15 of 2026-12-23-ai-models-live.md — Safwat: «صلّح الوقت»): Cairo's day and clock in the house words —
  // «اليوم 11:19 م» · «أمس 11:19 م» · «23 ديسمبر 11:19 م» (with the year when it is not this one), the 12 / 24-hour clock of the
  // settings (K.t12). It was the instant's UTC slice («2026-12-23 21:19» for 11:19 PM in Cairo). «اليوم» is Cairo's day at the drawing.
  const AC = () => window.IBActivity;
  function whenText(at) {
    const A = AC(); const c = A && A.cairoClock ? A.cairoClock(at) : null; if (!c) return '—';
    const today = A.cairoClock(new Date().toISOString()).day; const y = new Date(today + 'T00:00:00Z'); y.setUTCDate(y.getUTCDate() - 1); // the formatter made once
    const day = c.day === today ? 'اليوم' : c.day === y.toISOString().slice(0, 10) ? 'أمس' : K.dshort(c.day) + (c.day.slice(0, 4) !== today.slice(0, 4) ? ' ' + c.day.slice(0, 4) : '');
    return c.hm ? day + ' ' + K.t12(c.hm) : day;
  }
  const When = (at) => h('span', { class: 't-small', 'data-ig-when': '' }, whenText(at));

  const TABS = [['i2i', 'صورة لصورة'], ['t2i', 'نص لصورة'], ['edit', 'تعديل الصورة'], ['size', 'صورة المقاس']];
  const EDITS = [['remove_bg', 'شيل الخلفية'], ['upscale', 'حسّن وكبّر']];
  const BGS = [['transparent', 'شفافة'], ['white', 'بيضا'], ['#f3ead9', 'كريمي']];
  const MSG = { forbidden: 'مش مسموحلك تستخدم أداة الصور', invalid: 'في بيانات مش مقبولة', missing: 'المنتج مش موجود في الكتالوج',
    not_configured: 'الـ AI للصور لسه مش متوصّل — مفتاح Magnific بيتحط في إعدادات السيرفر', ai_cap: 'وصلنا لحد كريدت الصور الشهري — كلّم الأدمن', busy: 'الـ AI للصور مشغول دلوقتي — جرّب كمان دقيقة',
    ai_error: 'الـ AI مارجّعش صورة سليمة — جرّب تاني', network: 'في مشكلة في الاتصال — جرّب تاني', refused: 'الـ AI رفض الطلب ده — غيّر الوصف أو الصورة وجرّب تاني' };
  const FIELD_MSG = { prompt: 'الوصف', image: 'الصورة', product_id: 'المنتج', size: 'المقاس', count: 'العدد', model: 'الموديل', shape: 'الشكل', paths: 'الصور' };
  const errText = (r) => (IM() && IM().why(r)) || (r.reason === 'invalid' && r.field ? MSG.invalid + ': ' + (FIELD_MSG[r.field] || r.field) : MSG[r.reason] || MSG.network);

  // ---------------- state ----------------
  const S = { tab: 'i2i', fromProduct: null, photo: null, photoName: '', sku: '', prompt: '', shape: 'studio', size: '700x800', width: '', height: '', count: 1, model: '', op: 'remove_bg', bg: 'transparent', scale: 2,
    sizes: '', sizesFor: null, running: false, err: '', result: null, sel: new Set(), saving: false, settingsRead: false, imports: null, importing: null, lastBatch: null };
  const reset = () => Object.assign(S, { tab: 'i2i', fromProduct: null, photo: null, photoName: '', sku: '', prompt: '', shape: 'studio', sizes: '', sizesFor: null, running: false, err: '', result: null, sel: new Set(), imports: null, importing: null });

  function route(id) {
    if (id) { if (S.fromProduct !== id) { reset(); S.fromProduct = id; } }
    else if (S.fromProduct) reset();
  }
  const hash = () => 'products-tool-images' + (S.fromProduct ? '-' + S.fromProduct : '');
  const exit = () => go(S.fromProduct ? 'products-edit-' + S.fromProduct + '-images' : 'products-add');
  const model = () => { const I = IM(); return I && I.modelOf(S.model) ? S.model : I ? I.estModel() : 'seedream-5-pro'; };
  // 2026-12-23-ai-models-live.md decision 5 (Safwat — «خليني اختار الموقع و الاداة»): the platform, its model and the price before «اعمل
  // الصور» — the one picker (IBModelPick) for the images made here; «التعديل» (شيل الخلفية · التكبير · الإضاءة) stays on Magnific API
  // (decision 9) with its own model list. The size the page asks (the TikTok id and «مخصص» as their numbers), a reference photo but in
  // «نص لصورة»
  const sizeArg = () => (S.size === 'custom' ? (Number(S.width) || 0) + 'x' + (Number(S.height) || 0) : String(S.size).replace(/[^\dx]/g, ''));
  let mp = null;
  const pick = () => { if (!mp && window.IBModelPick) mp = window.IBModelPick.image({ id: 'ig', size: sizeArg, refs: () => (S.tab === 't2i' ? 0 : 1), needRefs: () => S.tab !== 't2i' }); return mp; };
  // the default model from the settings row (the admin's choice), read once
  const readSettings = () => { const I = IM(); if (!I || S.settingsRead) return; S.settingsRead = true; I.settings().then((cfg) => { if (cfg.ok && !S.model) { S.model = cfg.model; R(); } }); };

  // the product of a SKU (or the one the tool was opened from)
  function product() {
    const P = PR(); if (!P) return null;
    if (S.fromProduct && !S.sku) { const r = P.get(S.fromProduct); if (r) S.sku = r.sku || ''; if (r && !r.sku) return r; }
    const k = S.sku.trim().toLowerCase(); if (!k) return null;
    return P.list().find((p) => (p.sku || '').toLowerCase() === k) || null;
  }
  const usesProduct = () => S.tab === 'edit' || S.tab === 'size' || (S.tab === 'i2i' && !S.photo);
  // decision 15 — the size drawing: the sizes typed as the studio writes them («40×50», «40×50×20», one a line or comma-separated), width × height (× depth)
  const sizeList = () => S.sizes.split(/[\n,،;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 10);
  const numericSize = (s) => /\d/.test(s) && !/[A-Za-z؀-ۿ]/.test(s.replace(/\b(cm|mm|in)\b/gi, '').replace(/سم|مم/g, ''));
  // the product's sizes from the site (product_get → editView.sizes), read once per product when the tab opens
  function readSizes(p) {
    if (!p || S.sizesFor === p.id) return; S.sizesFor = p.id;
    const P = PR(); if (!P || !P.fetchLive) return;
    P.fetchLive(p.id).then((r) => { if (r.ok && S.sizesFor === p.id && !S.sizes.trim() && Array.isArray(r.product.sizes) && r.product.sizes.length) { S.sizes = r.product.sizes.join(', '); R(); } });
  }
  function problem() {
    if (S.tab === 'size') { if (!product()) return 'اكتب SKU منتج موجود على الموقع'; if (!sizeList().some(numericSize)) return 'اكتب المقاس بالأرقام: عرض × ارتفاع (× عمق)'; }
    if (S.tab === 't2i' && !S.prompt.trim()) return 'اكتب وصف الصورة';
    if (S.tab !== 't2i' && S.tab !== 'edit' && S.shape === 'custom' && !S.prompt.trim()) return 'الشكل المخصص محتاج وصف';
    if (usesProduct() && !product()) return S.tab === 'i2i' ? 'ارفع صورة أو اكتب SKU منتج على الموقع' : 'اكتب SKU منتج موجود على الموقع';
    if (S.size === 'custom') { const w = Number(S.width), h2 = Number(S.height); if (!(Number.isInteger(w) && Number.isInteger(h2) && w >= 256 && h2 >= 256 && w <= 4096 && h2 <= 4096 && Math.max(w, h2) / Math.min(w, h2) <= 4)) return 'المقاس المخصص 256–4096 لكل ضلع وبنسبة لحد 4:1'; }
    return '';
  }
  const credits = () => { const I = IM(); return I ? I.credits(model(), S.tab === 'edit' ? 1 : S.count) : 0; };
  // what the images cost as their platform counts it (2026-12-23-ai-models-live.md decision 12 — the live test: Higgsfield's $0.01 read
  // «1 كريدت (≈ $0.00)»): Higgsfield's runs hold cents, OpenAI / Gemini their dollars, Magnific's account its own credits, the API key
  // (and the old path) its credits with our dollar estimate
  const paidText = (x) => {
    const tool = x.tool || ''; const n = Number(x.credits) || 0; const usd = Number(x.usd) || 0; const I = IM();
    if (tool === 'higgsfield') return '$' + (n / 100).toFixed(2);
    if (tool === 'magnific') return n + ' كريدت Magnific';
    if (!n && usd > 0) return '$' + usd.toFixed(2); // OpenAI / Gemini: their dollars
    return n + ' كريدت (≈ $' + (usd > 0 ? usd : I && I.usd ? I.usd(n) : 0).toFixed(2) + ')';
  };

  // ---------------- the call ----------------
  async function run() {
    const I = IM(); if (!I || S.running) return;
    const bad = problem(); if (bad) { K.toast(bad, 'error'); return; }
    const p = usesProduct() ? product() : null;
    S.running = true; S.err = ''; S.sel = new Set(); R();
    let r;
    if (S.tab === 'edit') r = await I.edit({ productId: p.id }, S.op, { model: model(), options: S.op === 'remove_bg' ? { bg: S.bg } : { scale: S.scale } });
    else if (pick() && window.IBModelPick) {
      const v = pick().value(); if (!v) { S.running = false; K.toast(pick().why() || 'اختار المنصة والموديل', 'error'); R(); return; }
      const one = (S.tab === 'size' ? { source: 'image', prompt: S.prompt.trim(), shape: 'size', sizes: sizeList(), productId: p.id }
        : { source: S.tab === 't2i' ? 'text' : 'image', prompt: S.prompt.trim(), shape: S.shape, image: S.tab === 'i2i' && S.photo ? S.photo : null, productId: p ? p.id : null });
      const got = { paths: [], credits: 0, usd: 0, bucket: 'ai-images', model: v.model, tool: v.tool }; let last = null;
      for (let n = 0; n < S.count; n += 1) {
        let x = await I.create(Object.assign({ size: S.size, width: S.width, height: S.height, count: 1, tool: v.tool, model: v.model }, one));
        if (x.ok && x.result === 'pending' && x.runId) { x = await window.IBModelPick.follow(x.runId, {}); if (x.ok && x.result === 'pending') x = { ok: false, reason: 'pending' }; }
        last = x; if (!x.ok || x.result !== 'ok') break;
        got.paths.push(...x.paths); got.credits += x.credits; got.usd += x.usd || 0; got.bucket = x.bucket || got.bucket;
      }
      r = got.paths.length ? Object.assign({ ok: true, result: 'ok' }, got) : (last || { ok: false, reason: 'ai_error' });
      if (got.paths.length && last && (!last.ok || last.result !== 'ok')) K.toast('اتعملت ' + got.paths.length + ' بس — ' + (last.ok ? MSG.refused : last.reason === 'pending' ? 'الباقي لسه بيتعمل على المنصة' : errText(last)), 'warning');
    } else if (S.tab === 'size') r = await I.create({ source: 'image', prompt: S.prompt.trim(), shape: 'size', sizes: sizeList(), size: S.size, width: S.width, height: S.height, count: S.count, model: model(), productId: p.id });
    else r = await I.create({ source: S.tab === 't2i' ? 'text' : 'image', prompt: S.prompt.trim(), shape: S.shape, size: S.size, width: S.width, height: S.height, count: S.count, model: model(), image: S.tab === 'i2i' && S.photo ? S.photo : null, productId: p ? p.id : null });
    S.running = false;
    if (!r.ok) { S.err = errText(r); S.result = null; K.toast(S.err, 'error'); R(); return; }
    if (r.result === 'refused') { S.err = MSG.refused; S.result = null; K.toast(S.err, 'error'); R(); return; }
    S.result = { bucket: r.bucket || 'ai-images', paths: r.paths, credits: r.credits, usd: r.usd || 0, tool: r.tool || null, model: r.model, productId: p ? p.id : null, productName: p ? p.nameEn || p.nameAr : '', tab: S.tab, at: new Date().toISOString() };
    S.sel = new Set(r.paths);
    K.toast('اتعملت ' + r.paths.length + ' صورة — راجعها قبل ما تحفظها', 'success'); R();
  }

  // ---------------- decision 8: «وارد من Magnific» — sets made on the site (Unlimited), queued by a Claude session ----------------
  const readImports = () => { const I = IM(); if (!I || S.imports !== null) return; S.imports = []; I.imports().then((r) => { S.imports = r.ok ? r.rows : []; R(); }); };
  async function runImport(row) {
    const I = IM(); if (!I || S.importing) return;
    S.importing = row.id; S.err = ''; R();
    const r = await I.importRun(row.id);
    S.importing = null; S.imports = null;
    if (!r.ok) { K.toast(r.reason === 'done' ? 'المجموعة دي اتستوردت قبل كده — شوفها في «سجل الصور»' : r.reason === 'ai_error' ? 'مقدرناش ننزّل ولا صورة من Magnific — الروابط ممكن تكون انتهت، اطلب تجديدها' : errText(r), 'error'); R(); return; }
    if (r.target === 'studio' || r.target === 'batch') {
      // decision 9: the set is a studio batch now (step 2); decision 10 (c): the site's results went into the batch's image slots (step 6)
      S.lastBatch = { id: r.batchId, label: row.label || row.folder || 'Magnific', target: r.target, items: r.items, imported: r.imported, failed: r.failed, placed: r.placed, status: r.status };
      K.toast(r.target === 'batch' ? 'اتحطت ' + r.placed + ' صورة في خانات منتجات الدفعة' + (r.failed ? ' — ' + r.failed + ' صورة ماتنزّلتش' : '') : 'اتعملت دفعة في الاستوديو بـ ' + r.items + ' منتج و' + r.imported + ' صورة' + (r.failed ? ' — ' + r.failed + ' صورة ماتنزّلتش' : ''), r.failed ? 'warn' : 'success'); R(); return;
    }
    const target = row.productId && PR() ? PR().get(row.productId) : null;
    S.result = { bucket: r.bucket || 'ai-images', paths: r.paths, credits: 0, model: '', source: 'import', productId: row.productId, productName: target ? target.nameEn || target.nameAr : row.label, tab: S.tab, at: new Date().toISOString() };
    S.sel = new Set(r.paths);
    K.toast('اتستوردت ' + r.imported + ' صورة من Magnific' + (r.failed ? ' — ' + r.failed + ' ماتنزّلتش' : '') + ' — راجعها قبل ما تحفظها', r.failed ? 'warn' : 'success'); R();
  }
  const mgOn = (tool) => !window.IBSettings || !window.IBSettings.magnificOn || window.IBSettings.magnificOn(tool); // 0123: the bridge's buttons only while Magnific is the image provider
  function importsCard() {
    if (!mgOn('tool')) return null;
    const rows = S.imports || []; const last = S.lastBatch; if (!rows.length && !last) return null;
    const ST = { pending: ['info', 'جاهزة'], partial: ['warn', 'ناقصة'], error: ['error', 'فشلت'] };
    const list = rows.map((x) => { const p = x.productId && PR() ? PR().get(x.productId) : null; const st = ST[x.status] || ST.pending; const busy = S.importing === x.id; const studio = x.target === 'studio';
      return [When(x.at), x.label || x.folder || '—',
        x.target === 'batch' ? h('span', null, 'دفعة موجودة — ', x.items, ' منتج') : studio ? h('span', null, 'الاستوديو — ', x.items, ' منتج · ', x.batchType) : p ? (p.nameEn || p.nameAr) : h('span', { class: 'help' }, 'أداة الصور'), x.done ? x.done + ' / ' + x.count : String(x.count), Tag(st[0], st[1]),
        Button({ type: 'primary', size: 'sm', label: busy ? 'بنستورد…' : x.status === 'partial' ? 'كمّل الاستيراد' : x.status === 'error' ? 'جرّب تاني' : x.target === 'batch' ? 'استورد للدفعة' : studio ? 'استورد للاستوديو' : 'استورد', disabled: !!S.importing, attrs: { 'data-igimport': String(x.id) }, onClick: () => runImport(x) })]; });
    return Card('وارد من Magnific', 'صور اتعملت على موقع Magnific (الباقة Unlimited) وجاهزة تدخل النظام — لأداة الصور (بتتحوّل WebP وتتحفظ على المنتج) أو كدفعة في الاستوديو بمنتجاتها (الاسم من اسم الصورة على Magnific).',
      [last ? U.InlineNote({ kind: last.failed ? 'warning' : 'success', children: last.target === 'batch' ? 'نتائج «' + last.label + '» اتحطت في خانات صور الدفعة: ' + last.placed + ' صورة' + (last.failed ? ' · ' + last.failed + ' ماتنزّلتش' : '') + ' — راجعها في خطوة الصور.' : 'دفعة «' + last.label + '» في الاستوديو: ' + last.items + ' منتج · ' + last.imported + ' صورة' + (last.failed ? ' · ' + last.failed + ' ماتنزّلتش' : '') + ' — راجع البيانات والصور وكمّل الخطوات.',
        action: Button({ size: 'sm', label: 'افتح الدفعة', attrs: { 'data-igbatch': last.id }, onClick: () => go('products-studio-' + last.id + '-' + (last.target === 'batch' ? 6 : 2)) }) }) : null,
        rows.length ? U.Table({ cls: 'dt', headers: ['الوقت', 'المجموعة', 'الوجهة', 'الصور', 'الحالة', ''], rows: list }) : null]);
  }

  // ---------------- a download, «احفظ على المنتج», «سجل الصور» ----------------
  async function download(path) {
    const I = IM(); const d = await I.download(S.result.bucket, path);
    if (!d.ok) { K.toast(d.reason === 'missing' ? 'الصورة دي مش موجودة' : MSG.network, 'error'); return; }
    try { const u = URL.createObjectURL(d.blob); const a = h('a', { href: u, download: path.split('/').pop() }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); } catch (e) { K.toast('المتصفح ما سمحش بالتحميل', 'error'); }
  }
  async function saveToProduct() {
    const res = S.result; const P = PR(); const I = IM(); if (!res || !P || !I || S.saving) return;
    const paths = res.paths.filter((p) => S.sel.has(p));
    if (!paths.length) { K.toast('حدّد الصور اللي تتحفظ', 'error'); return; }
    if (!I.can().edit) { K.toast('حفظ الصور على المنتج محتاج صلاحية «تعديل المنتجات»', 'error'); return; }
    const target = res.productId ? P.get(res.productId) : product();
    if (!target) { K.toast('اكتب SKU المنتج اللي الصور تتحفظ عليه', 'error'); return; }
    const name = target.nameEn || target.nameAr || ('#' + target.id);
    let first = false;
    const m = U.Modal({ title: 'تحفظ ' + paths.length + ' صورة على «' + name + '»؟', body: [h('p', { class: 't-small', style: 'margin:0' }, 'الصور هتترفع على مكتبة وسائط الموقع وتتضاف لمعرض المنتج' + (target.imageCount ? ' (عنده ' + target.imageCount + ' صورة دلوقتي)' : '') + '.'),
      K.Checkbox({ id: 'ig-first', label: 'خليها في الأول (الأولى تبقى الصورة الرئيسية)', checked: first, onChange: (v) => { first = v; } })],
      footer: [Button({ type: 'text', label: 'إلغاء', onClick: () => m.close() }), Button({ type: 'primary', label: 'أيوه، احفظ على المنتج', attrs: { 'data-igsave-ok': '' }, onClick: async () => {
        m.close(); S.saving = true; R();
        const r = await P.addImages(target.id, paths, first);
        S.saving = false;
        if (!r.ok) K.toast(r.reason === 'forbidden' ? 'مش مسموحلك تعدّل المنتجات' : r.reason === 'invalid' ? MSG.invalid : r.reason === 'woo_down' ? 'الموقع مش بيرد دلوقتي — جرّب كمان شوية' : MSG.network, 'error');
        else if (r.result === 'skipped') K.toast('الكتابة على الموقع مقفولة دلوقتي — مافيش حاجة اتغيرت', 'error');
        else K.toast('اتحفظت ' + r.count + ' صورة على المنتج في ووكومرس', 'success');
        R();
      } })] });
  }
  // «سجل الصور» (decision 13 of 2026-12-23-ai-models-live.md): where each image was made and the platform that made it, in Arabic —
  // never the run's own code («video» was a run held on a tool's cap, «campaign» a campaign's piece). IBImages.history says both.
  const PLACE = { tool: 'أداة الصور', studio: 'الاستوديو', edit: 'تعديل', import: 'وارد من Magnific', campaign: 'الكامبين', agent: 'شات الديزاينر', imagine: 'تخيّل' };
  const runModel = (m) => String(m || '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60); // = ai-images' runModel (the model as ai_runs keeps it)
  function platformCell(x) {
    const T = window.IBImageTools; const t = T && x.platform && x.platform !== 'magnific_any' ? T.tool(x.platform) : null;
    const name = t ? t.name : x.platform === 'magnific_any' ? 'Magnific' : '—';
    const mo = t && x.model ? T.modelsOf(t.id).find((y) => runModel(y.id) === x.model) : null; // the catalog's name, else the model as kept
    return h('div', { 'data-ih-platform': x.platform || '' }, h('div', null, name), mo ? h('div', { class: 't-small help' }, mo.name) : x.model ? h('div', { class: 't-small help', dir: 'ltr' }, x.model) : null);
  }
  async function openHistory() {
    const I = IM(); const r = await I.history(30);
    if (!r.ok) { K.toast(MSG.network, 'error'); return; }
    const open = (x) => { m.close(); S.result = { bucket: x.bucket, paths: x.paths, credits: x.credits, usd: x.cost, tool: x.provider || null, model: x.model, productId: x.productId, productName: x.label, tab: S.tab, at: x.at }; S.sel = new Set(x.paths); R(); };
    const body = () => {
      const rows = r.rows.map((x) => {
        // decision 14: a row whose images are all gone (the storage said «not found») says so in words, and has nothing to open
        const shown = x.paths.slice(0, 3); const gone = shown.length > 0 && shown.every((p) => goneOf(x.bucket, p));
        return [When(x.at), h('span', { class: 'ih-label' }, x.label || '—'), h('span', { 'data-ih-place': x.place || '' }, PLACE[x.place] || '—'), platformCell(x),
          gone ? h('span', { class: 't-small help', 'data-ih-gone': '' }, shown.length > 1 ? 'الصور مش موجودة' : 'الصورة مش موجودة') : h('span', { class: 'thumbs-sm' }, shown.map((p) => Thumb(x.bucket, p))), h('span', { dir: 'auto' }, paidText({ tool: x.provider, credits: x.credits, usd: x.cost })),
          x.paths.length && x.bucket === 'ai-images' && !gone ? Button({ size: 'sm', label: 'افتح', attrs: { 'data-ihopen': String(x.id) }, onClick: () => open(x) }) : h('span', { class: 'help t-small' }, !gone && x.bucket === 'studio' ? 'في الدفعة' : '—')];
      });
      return [h('p', { class: 't-small help', style: 'margin:0' }, 'آخر 30 صورة اتعملت بالـ AI (بتاعتك؛ الأدمن بيشوف الكل).'), rows.length ? U.Table({ cls: 'dt', headers: ['الوقت', 'المنتج / الوصف', 'المكان', 'المنصة', 'الصور', 'التكلفة', ''], rows }) : K.Empty('مفيش صور لسه', 'أول ما تعمل صورة هتظهر هنا.')];
    };
    // a thumbnail's signed URL lands after the popup opened (IBImages announces ib:images): its rows drawn again with it
    let raf = 0; const onUrl = (e) => { if (!e.detail || !e.detail.url || raf) return; raf = requestAnimationFrame(() => { raf = 0; m.setBody(...body()); }); };
    document.addEventListener('ib:images', onUrl);
    const m = U.Modal({ title: 'سجل الصور', body: body(), onClose: () => { document.removeEventListener('ib:images', onUrl); if (raf) cancelAnimationFrame(raf); },
      footer: [Button({ label: 'قفل', onClick: () => m.close() })] });
    m.el.classList.add('wide', 'ih-modal'); // seven columns: the popup's wide width, the description wraps (products.css)
  }
  // «إعدادات الصور» (decision 3, the admin): this month's credits, the default model, the monthly credit cap
  async function openSettings() {
    const I = IM(); if (!I || !I.can().settings) return;
    const [cfg, month, bridge] = await Promise.all([I.settings(), I.monthCredits(), I.bridgeStatus()]);
    if (!cfg.ok) { K.toast(MSG.network, 'error'); return; }
    const f = { model: cfg.model, cap: cfg.monthlyCredits == null ? '' : String(cfg.monthlyCredits) }; const probe = { busy: false, out: '' };
    // decision 11: the Magnific account the system uploads with (its own OAuth link — no Claude session)
    const link = { st: bridge.ok ? bridge : null, busy: false };
    // decision 12: the category prompts of the Magnific flows, read from the owner's template Space
    const sync = { busy: false, out: '', template: '' };
    const promptsBox = () => !link.st || !link.st.linked ? null : h('div', { class: 'out-b', 'data-img-prompts': '' }, h('small', null, 'برومبتات الفئات (فلوهات Magnific)'),
      h('p', { class: 't-small help', style: 'margin:0 0 6px' }, 'بتتقري من الـ Space بتاع الـ template بتاعك: كل مولّد اسمه «<فئة> N — <لقطة>» بيبقى برومبت الفئة للقطة N. التعديل هناك ثم «حدّث».'),
      h('div', { class: 'acts-inline' },
        U.TextInput({ id: 'img-template', label: null, value: sync.template, dir: 'ltr', placeholder: 'template Space id (اختياري — الافتراضي بتاعك)', onInput: (v) => { sync.template = v; } }),
        Button({ size: 'sm', label: sync.busy ? 'بنقرا…' : 'حدّث البرومبتات من الـ template', disabled: sync.busy, attrs: { 'data-img-prompts-sync': '' }, onClick: async () => { sync.busy = true; m.setBody(...body()); const r = await I.promptsSync(sync.template); sync.busy = false; sync.out = r.ok ? 'اتقرت ' + r.categories + ' فئة · ' + r.rows + ' برومبت' : r.reason === 'not_linked' ? I.why(r) : r.reason === 'invalid' ? 'الـ id مش صح' : MSG.network; m.setBody(...body()); } })),
      sync.out ? h('p', { class: 't-small', style: 'margin:6px 0 0', 'data-img-prompts-out': '' }, sync.out) : null);
    const linkBox = () => h('div', { class: 'out-b', 'data-img-bridge': '' }, h('small', null, 'حساب Magnific (الرفع والنتائج من السيستم مباشرة)'),
      !link.st ? h('p', { class: 't-small help', style: 'margin:0' }, 'مقدرناش نقرا حالة الربط دلوقتي.')
        : !link.st.configured ? h('p', { class: 't-small help', style: 'margin:0' }, 'تطبيق السيستم لسه مش متسجّل عند Magnific (السر magnific_mcp_client في Vault).')
        : h('p', { style: 'margin:0' }, link.st.linked ? ['مربوط', link.st.account ? [' بحساب ', h('b', { dir: 'ltr' }, link.st.account)] : null] : 'مش مربوط — الصور بتتحضّر في طابور لحد ما Claude يرفعها.'),
      // owner batch 2 decision 12: the account links, unlinks and pauses from «الإعدادات › الربط بالمنصات» — here its state only
      h('div', { class: 'acts-inline', style: 'margin-top:6px' }, Button({ size: 'sm', type: 'text', label: 'الربط من الإعدادات', attrs: { 'data-img-bridge-settings': '' }, onClick: () => { m.close(); const sp = window.IBPages.all().settings; if (sp && sp.api && sp.api.openIntegrations) sp.api.openIntegrations('ai'); else location.hash = '#settings-integrations'; } })));
    const spendBox = month.ok
      ? h('div', { class: 'out-b', 'data-img-spend': '' }, h('small', null, 'كريدت الشهر ده (بتوقيت القاهرة)'),
        h('p', { style: 'margin:0' }, h('b', null, String(month.total)), cfg.monthlyCredits != null ? [' من أصل ', String(cfg.monthlyCredits)] : null, ' · ', month.runs, ' صورة · ≈ $', month.usd.toFixed(2)),
        h('p', { class: 't-small help', style: 'margin:0' }, 'الاستوديو ', month.studio.credits, ' · أداة الصور ', month.tool.credits, ' · التعديلات ', month.edit.credits))
      : U.InlineNote({ kind: 'warn', children: 'مقدرناش نقرا الصرف دلوقتي.' });
    const body = () => [spendBox,
      U.Select({ id: 'img-def-model', label: 'الموديل الافتراضي', options: I.MODELS.map((x) => ({ value: x.id, label: x.name })), value: f.model, help: (I.modelOf(f.model) || {}).note || '', onChange: (v) => { f.model = v; m.setBody(...body()); } }),
      U.TextInput({ id: 'img-cap', label: 'سقف الشهر بالكريدت', value: f.cap, dir: 'ltr', inputmode: 'numeric', placeholder: 'من غير سقف', help: 'لما الكريدت توصله الصور بتقف لحد أول الشهر الجاي. فاضي = من غير سقف. (1 كريدت ≈ $' + I.CREDIT_USD + ')', onInput: (v) => { f.cap = v; } }),
      U.InlineNote({ children: 'التغيير بيمشي على الصور الجاية على طول، لكل الفريق؛ موديل دفعة في الاستوديو بيتغيّر من جواها.' }),
      mgOn('tool') ? linkBox() : null, mgOn('tool') ? promptsBox() : null,
      // T2: the connection test — the provider's account answer as keys and types only (no values), or the error with its HTTP status
      !mgOn('tool') ? null : h('div', { class: 'acts-inline' }, Button({ size: 'sm', label: probe.busy ? 'بيتصل…' : 'اختبار الاتصال بـ Magnific', disabled: probe.busy, attrs: { 'data-img-probe': '' }, onClick: async () => { probe.busy = true; m.setBody(...body()); const r = await I.probe(); probe.busy = false; probe.out = r.ok ? 'متصل ✓ — شكل رد الحساب: ' + JSON.stringify(r.shape) : I.why(r) || (MSG[r.reason] || MSG.network) + (r.status ? ' (HTTP ' + r.status + ')' : ''); m.setBody(...body()); } })),
      probe.out ? h('pre', { class: 't-small', dir: 'ltr', style: 'margin:0;white-space:pre-wrap;overflow-wrap:anywhere', 'data-img-probe-out': '' }, probe.out) : null];
    const save = async () => {
      const r = await I.saveSettings({ model: f.model, monthlyCredits: f.cap.trim() === '' ? null : f.cap.trim() });
      if (!r.ok) { K.toast(r.reason === 'invalid' && r.field === 'monthlyCredits' ? 'السقف لازم يكون عدد كريدت صحيح أكبر من صفر' : r.reason === 'forbidden' ? 'الأدمن بس يقدر يغيّر إعدادات الصور' : MSG.network, 'error'); return; }
      S.model = f.model; m.close(); K.toast('اتحفظت إعدادات الصور', 'success'); R();
    };
    const m = U.Modal({ title: 'إعدادات الصور', body: body(), footer: [Button({ type: 'text', label: 'قفل', onClick: () => m.close() }), Button({ type: 'primary', label: 'احفظ', attrs: { 'data-img-save': '' }, onClick: save })] });
  }

  // ---------------- view ----------------
  function Drop(title, sub, onFile) {
    const inp = h('input', { type: 'file', class: 'sr-file', id: 'ig-photo', accept: 'image/jpeg,image/png,image/webp', onChange: () => { const f = inp.files && inp.files[0]; if (f) onFile(f); } });
    return h('label', { class: 'drop', for: 'ig-photo', tabindex: '0', role: 'button', onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } } }, Icon('upload'), h('b', null, title), sub ? h('small', null, sub) : null, inp);
  }
  async function takePhoto(f) {
    const p = await IM().photoOf(f);
    if (!p) { K.toast('الصورة دي مش مقروءة — جرّب JPG أو PNG', 'error'); return; }
    S.photo = p; S.photoName = f.name || 'صورة'; R();
  }
  const skuHelp = () => { const p = product(); return p ? [p.nameEn || p.nameAr, p.vendor || p.brands.join('، ') || '—', p.imageCount ? p.imageCount + ' صورة على الموقع' : 'من غير صور'].join(' · ') : S.sku.trim() ? 'مفيش منتج بالـ SKU ده' : 'اكتب الـ SKU'; };
  function hints() {
    const sku = document.getElementById('ig-sku'); const hp = sku && sku.closest('.field') && sku.closest('.field').querySelector('.help'); if (hp) hp.textContent = skuHelp();
    const note = document.querySelector('[data-igprob]'); if (note) note.textContent = problem();
    const cost = document.querySelector('[data-igcost]'); if (cost) cost.textContent = costText();
    if (S.tab !== 'edit' && mp) mp.check(); // a custom size typed: the exact price asked again
  }
  const costText = () => { const I = IM(); const n = credits(); return 'التكلفة ≈ ' + n + ' كريدت Magnific (≈ $' + I.usd(n).toFixed(2) + ') بموديل ' + ((I.modelOf(model()) || {}).name || model()); };
  const skuField = () => U.TextInput({ id: 'ig-sku', label: 'SKU المنتج على الموقع', required: S.tab === 'edit' || S.tab === 'size', value: S.sku, dir: 'ltr', help: skuHelp(), onInput: (v) => { const was = (product() || {}).id; S.sku = v; hints(); const p = product(); if (S.tab === 'size') readSizes(p); if ((p || {}).id !== was && mgOn('tool')) R(); } }); // the Magnific card follows the product (its photos, its category)
  function sourceFields() {
    const I = IM();
    if (S.tab === 'i2i') return [S.photo ? h('div', { class: 'ig-src' }, h('img', { src: S.photo.preview, alt: S.photoName }), h('div', null, h('b', null, S.photoName), h('small', { class: 'help' }, 'الـ AI بياخد المنتج من الصورة دي ويحطه في الشكل اللي تختاره'), Button({ size: 'sm', type: 'text', label: 'شيلها', onClick: () => { S.photo = null; S.photoName = ''; R(); } })))
      : Drop('ارفع صورة المنتج', 'JPG أو PNG أو WebP — أو اكتب SKU منتج على الموقع تحت', takePhoto),
      S.photo ? null : skuField(),
      U.FieldShell({ id: 'ig-shape', label: 'الشكل' }, h('div', { class: 'chips' }, I.SHAPES.map((x) => chipBtn(x.label, S.shape === x.id, () => { S.shape = x.id; R(); }, { 'data-igshape': x.id })))),
      U.Textarea({ id: 'ig-prompt', label: S.shape === 'custom' ? 'وصف الصورة (إجباري)' : 'تفاصيل زيادة (اختياري)', value: S.prompt, rows: 2, placeholder: 'مثال: على ترابيزة خشب جنب الشباك، إضاءة دافية', onInput: (v) => { S.prompt = v; hints(); } })];
    if (S.tab === 't2i') return [U.Textarea({ id: 'ig-prompt', label: 'وصف الصورة', required: true, value: S.prompt, rows: 3, placeholder: 'مثال: شنطة مكرمية بيج على كرسي خوص في بلكونة مصرية، نور عصاري', onInput: (v) => { S.prompt = v; hints(); } }),
      U.FieldShell({ id: 'ig-shape', label: 'الشكل' }, h('div', { class: 'chips' }, I.SHAPES.map((x) => chipBtn(x.label, S.shape === x.id, () => { S.shape = x.id; R(); }, { 'data-igshape': x.id })))),
      skuField()];
    if (S.tab === 'edit') return [skuField(),
      U.FieldShell({ id: 'ig-op', label: 'التعديل' }, h('div', { class: 'chips' }, EDITS.map(([k, l]) => chipBtn(l, S.op === k, () => { S.op = k; R(); }, { 'data-igop': k })))),
      S.op === 'remove_bg' ? U.FieldShell({ id: 'ig-bg', label: 'الخلفية الجديدة' }, h('div', { class: 'chips' }, BGS.map(([k, l]) => chipBtn(l, S.bg === k, () => { S.bg = k; R(); }, { 'data-igbg': k }))))
        : U.FieldShell({ id: 'ig-scale', label: 'التكبير' }, h('div', { class: 'chips' }, [2, 4].map((n) => chipBtn(n + '×', S.scale === n, () => { S.scale = n; R(); }))))];
    // decision 15: the size drawing of a site product — its photo as the reference, its sizes (from the site, or typed) in the words
    readSizes(product());
    return [skuField(),
      U.Textarea({ id: 'ig-sizes', label: 'المقاس', required: true, value: S.sizes, rows: 2, placeholder: 'مثال: 40×50 أو 40×180×30 — أكتر من مقاس بفاصلة', help: 'عرض × ارتفاع، والرقم التالت عمق. أكتر من مقاس: الأكبر بيترسم والباقي في جدول تحت الرسمة. بيتملا من مقاس المنتج على الموقع لو موجود.', onInput: (v) => { S.sizes = v; hints(); } }),
      U.Textarea({ id: 'ig-prompt', label: 'ملاحظات للرسمة (اختياري)', value: S.prompt, rows: 2, placeholder: 'مثال: وضّح الحزام والجيب الأمامي', onInput: (v) => { S.prompt = v; hints(); } }),
      U.InlineNote({ children: 'رسم خطي تقني أسود على خلفية كريمي بخطوط القياس — نفس لقطة المقاس في الاستوديو. «شيل النصوص» و«كومنتات على أجزاء الصورة» برّه دلوقتي.' })];
  }
  function genFields() {
    const I = IM(); const edit = S.tab === 'edit';
    return [edit ? null : U.FieldShell({ id: 'ig-count', label: 'العدد' }, h('div', { class: 'chips' }, [1, 2, 3, 4].map((n) => chipBtn(String(n), S.count === n, () => { S.count = n; R(); }, { 'data-igcount': String(n) })))),
      h('div', { class: 'ig-row' }, edit ? null : U.Select({ id: 'ig-size', label: 'المقاس', options: I.SIZES.map((x) => ({ value: x.id, label: x.label })), value: S.size, onChange: (v) => { S.size = v; R(); } }),
        edit || !pick() ? U.Select({ id: 'ig-model', label: 'الموديل', options: I.MODELS.map((x) => ({ value: x.id, label: x.name })), value: model(), help: (I.modelOf(model()) || {}).note || '', onChange: (v) => { S.model = v; R(); } }) : null),
      !edit && pick() ? (pick().check(), pick().el) : null,
      !edit && S.size === 'custom' ? h('div', { class: 'ig-custom' }, U.TextInput({ id: 'ig-w', label: 'العرض (px)', value: S.width, dir: 'ltr', inputmode: 'numeric', onInput: (v) => { S.width = v; hints(); } }), U.TextInput({ id: 'ig-h', label: 'الارتفاع (px)', value: S.height, dir: 'ltr', inputmode: 'numeric', onInput: (v) => { S.height = v; hints(); } })) : null,
      edit || !pick() ? h('div', { class: 'ig-cost', 'data-igcost': '' }, costText()) : null];
  }
  function inputCard() {
    const bad = problem();
    return Card(S.tab === 'edit' ? 'الصورة والتعديل' : S.tab === 'size' ? 'المنتج ومقاسه' : 'المصدر والشكل', S.tab === 'i2i' ? 'المنتج بيفضل زي ما هو في صورتك، والـ AI بيغيّر المكان والإضاءة.' : S.tab === 't2i' ? 'من غير صورة مرجعية — للبوستات والتصميمات.' : S.tab === 'edit' ? 'التعديل بيتعمل على الصورة الرئيسية بتاعة المنتج على الموقع.' : 'رسمة الأبعاد بتتعمل من الصورة الرئيسية بتاعة المنتج على الموقع.',
      [h('div', { class: 'ig-fields' }, ...sourceFields(), ...genFields()),
        Button({ type: 'primary', label: S.running ? 'بيتعمل…' : S.tab === 'edit' ? 'عدّل الصورة' : S.tab === 'size' ? 'اعمل صورة المقاس' : 'اعمل الصور', icon: 'sparkle', disabled: S.running || !IM(), attrs: { class: 'btn btn-primary block', 'data-igrun': '' }, onClick: run }),
        S.running ? null : h('p', { class: 't-small help', style: 'margin:0', 'data-igprob': '' }, bad)]);
  }
  // ---------------- «ابعت لـ Magnific» (Safwat 27 Dec — 2026-12-27-products-fixes.md decision 4) ----------------
  // the studio's Magnific flow for one product, in every tab: one button sends the photos and builds the flow on the Space (nothing runs
  // and nothing is charged here), «افتح الـ Space» to run it there, «هات النتائج» brings them to «الناتج». The member's last flow only.
  const MG = { on: { category: true, size: false, shape: false, words: false }, cat: '', catHand: false, words: '', edit: '', cats: undefined, photos: [], sel: [], of: null, busy: '', last: undefined };
  // the category of the product → the library's (the shop's names are English, the library's Arabic): the first that fits, by the product's
  // categories then its name; only a category the library has is suggested, and the member changes it
  const CAT_WORDS = [['سرير أطفال', /baby bed|crib/], ['كرسي هزاز أطفال', /kids? rocking/], ['كرسي هزاز', /rocking/], ['أرجوحة', /hammock|swing/], ['أبليك حائط', /wall la(m[pb])|sconce/], ['نجفة سقف', /chandel|pendant|ceiling/], ['فري ستاندنج', /free ?standing|floor lamp/], ['أباجورة', /lamp ?shade|table lamp|\blamp/],
    ['حامل نباتات', /plant/], ['رف كتب', /shel(f|ves)/], ['خزانة', /cabinet|wardrobe|storage|comodino/], ['سجادة كليم', /\brugs?\b|kilim|runner|door mat/], ['طاولة تلفزيون', /\btv\b/], ['طاولة زينة', /dressing table|vanity/], ['طقم السفرة', /dining/], ['كونسول', /console/], ['طاولة قهوة', /coff?ee? table|side table|\btables?\b/],
    ['مرآة', /mirror/], ['وسادة', /cushion|pillow/], ['كنبة', /sofa|chaise|couch/], ['كرسي', /chair|pouf/], ['سرير', /\bbeds?\b/], ['شماعة ملابس', /hanger|coat rack/], ['عباية', /abaya/], ['شنط جلد', /leather.*bag|bag.*leather/], ['طبق رمضان', /ramadan/], ['الصورة', /tableau|photo display|papyrus|string art|\bframe/], ['مكرمية', /macram/], ['ديكور', /decor|accessor|dream catcher/]];
  function catGuess(p) {
    const has = (c) => (MG.cats || []).some((x) => x.category === c); if (!p) return '';
    const leaf = (p.cats || []).map((c) => c.split(' › ').pop()); const tries = [leaf.join(' | '), p.nameEn || '', (p.cats || []).join(' | ')];
    for (const t of tries) { const f = CAT_WORDS.find(([c, re]) => has(c) && re.test(t.toLowerCase())); if (f) return f[0]; }
    const ar = (MG.cats || []).find((x) => x.category.length > 3 && (p.nameAr || '').includes(x.category)); return ar ? ar.category : has('منتج') ? 'منتج' : '';
  }
  function mgRead() {
    const I = IM(); if (!I) return;
    if (MG.cats === undefined) { MG.cats = null; I.shotCategories().then((r) => { MG.cats = r.ok ? r.rows : []; R(); }); }
    if (MG.last === undefined) { MG.last = null; I.bridgeToolLast().then((r) => { MG.last = r.ok ? r.flow : null; if (MG.last) R(); }); }
    const p = S.tab === 't2i' || (S.tab === 'i2i' && S.photo) ? null : product(); const id = p ? p.id : null;
    if (id === MG.of) return;
    MG.of = id; MG.photos = []; MG.sel = []; if (!MG.catHand) MG.cat = '';
    if (p && PR().fetchLive) PR().fetchLive(p.id).then((r) => {
      if (!r.ok || MG.of !== p.id) return;
      MG.photos = (Array.isArray(r.product.images) ? r.product.images : []).map((x) => x.src).filter((x) => /^https:\/\//.test(x || '')).slice(0, 12); MG.sel = MG.photos.slice(0, 1);
      if (!S.sizes.trim() && Array.isArray(r.product.sizes) && r.product.sizes.length) { S.sizes = r.product.sizes.join(', '); S.sizesFor = p.id; }
      MG.on.size = sizeList().some(numericSize); R();
    });
  }
  const shapeName = () => ((IM().SHAPES.find((x) => x.id === S.shape) || {}).label || '');
  // what goes on the flow, by the tab → { shots, bad }
  function mgShots() {
    const notes = S.prompt.trim();
    if (S.tab === 't2i') return { shots: S.shape === 'custom' ? { prompt: notes } : { shape: S.shape, notes }, bad: notes ? '' : 'اكتب وصف الصورة' };
    if (S.tab !== 'i2i' && !product()) return { bad: 'اكتب SKU منتج موجود على الموقع' };
    if (S.tab === 'size') return { shots: { sizes: sizeList(), notes }, bad: sizeList().some(numericSize) ? '' : 'اكتب المقاس بالأرقام: عرض × ارتفاع (× عمق)' };
    if (S.tab === 'edit') return { shots: { edit: MG.edit.trim() }, bad: MG.edit.trim() ? '' : 'اكتب التعديل اللي عايزه' };
    const o = MG.on; const shots = {}; if (!S.photo && !product()) return { bad: 'ارفع صورة أو اكتب SKU منتج على الموقع' };
    if (o.category) { if (!MG.cat) return { bad: 'اختار فئة المنتج' }; shots.category = MG.cat; }
    if (o.size) { if (!sizeList().some(numericSize)) return { bad: 'اكتب المقاس بالأرقام: عرض × ارتفاع (× عمق)' }; shots.sizes = sizeList(); }
    if (o.shape && S.shape !== 'custom') { shots.shape = S.shape; shots.notes = notes; }
    if (o.shape && S.shape === 'custom') { if (!notes) return { bad: 'الشكل المخصص محتاج وصف' }; shots.prompt = notes; }
    if (o.words) { if (!MG.words.trim()) return { bad: 'اكتب البرومبت بتاعك' }; shots.prompt = [shots.prompt, MG.words.trim()].filter(Boolean).join('. '); }
    return Object.keys(shots).length ? { shots, bad: '' } : { bad: 'اختار لقطة واحدة على الأقل' };
  }
  const mgWhy = (r) => (r.reason === 'not_linked' ? 'حساب Magnific مش مربوط بالسيستم — الأدمن يربطه من «الإعدادات › الربط بالمنصات»' : r.reason === 'busy' ? 'Magnific مشغول دلوقتي — جرّب كمان دقيقة' : r.reason === 'done' ? 'مفيش فلو مبعوت — ابعت لـ Magnific الأول'
    : r.reason === 'invalid' && r.field === 'photos' ? 'صورة من الصور المختارة ماتفتحتش من الموقع — شيلها أو اختار غيرها' : r.reason === 'ai_error' ? 'Magnific ماردّش كويس — جرّب تاني' : errText(r));
  async function mgSend() {
    const I = IM(); if (!I || MG.busy) return; const q = mgShots(); if (q.bad) { K.toast(q.bad, 'error'); return; }
    if (S.size === 'custom' && problem()) { K.toast(problem(), 'error'); return; }
    const p = S.tab === 'i2i' && S.photo ? null : product();
    if (q.shots.category && !(MG.cats || []).some((x) => x.category === q.shots.category)) { // a new category: the AI writes its prompts into the library first
      const A = window.IBAI; MG.busy = 'prompts'; R(); const w = A && A.shotPrompts ? await A.shotPrompts(q.shots.category) : { ok: false, reason: 'forbidden' };
      if ((!w.ok && w.reason !== 'exists') || (w.ok && (w.result !== 'ok' || w.rows < 3))) { MG.busy = ''; K.toast(!w.ok && w.reason === 'forbidden' ? 'فئة جديدة محتاجة صلاحية «إضافة منتجات» — اختار فئة موجودة' : 'الـ AI ماكتبش برومبتات الفئة دي — جرّب تاني أو اختار فئة موجودة', 'error'); R(); return; }
      MG.cats = undefined;
    }
    MG.busy = 'send'; R();
    const r = await I.bridgeTool({ source: S.tab === 't2i' ? 'text' : 'image', image: S.tab === 'i2i' && S.photo ? S.photo : null, photos: p && S.tab !== 't2i' ? MG.sel : [], productId: p ? p.id : null, shots: q.shots, count: S.tab === 'edit' ? 1 : S.count, size: S.size, width: S.width, height: S.height });
    MG.busy = '';
    if (!r.ok) { K.toast(mgWhy(r), 'error'); R(); return; }
    MG.last = r.flow; K.toast('الفلو جاهز على Magnific بـ ' + K.n0(r.images) + ' صورة — افتح الـ Space ودوس Run', 'success'); R();
  }
  async function mgFetch() {
    const I = IM(); if (!I || MG.busy) return; MG.busy = 'fetch'; R();
    const r = await I.bridgeToolFetch(); MG.busy = '';
    if (!r.ok) { K.toast(mgWhy(r), 'error'); R(); return; }
    if (!r.paths.length) { K.toast(r.failed ? 'النتائج موجودة بس ماقدرناش ننزّلها — جرّب تاني' : 'مفيش نتائج جديدة لسه — شغّل الفلو (Run) على الـ Space الأول', 'warning'); R(); return; }
    S.err = ''; S.result = { bucket: r.bucket, paths: r.paths, credits: 0, model: '', source: 'import', productId: r.productId, productName: r.label, tab: S.tab, at: new Date().toISOString() }; S.sel = new Set(r.paths);
    K.toast('نزلت ' + r.paths.length + ' صورة من Magnific' + (r.failed ? ' · ' + r.failed + ' ماتنزّلتش' : '') + (r.left ? ' · لسه ' + r.left + ' — دوس «هات النتائج» تاني' : '') + ' — راجعها قبل ما تحفظها', r.failed ? 'warning' : 'success'); R();
  }
  function mgNewCat() {
    K.form({ title: 'فئة منتجات جديدة', submitLabel: 'اختار الفئة', values: { catName: '' },
      fields: (f, e, set) => [K.field.text('catName', 'اسم الفئة', f, e, set, { required: true, placeholder: 'مثال: مزهرية', help: 'الـ AI بيكتب برومبتات لقطاتها مرة واحدة وقت الإرسال، وبتفضل في المكتبة للمرات الجاية.' })],
      validate: (f) => { const v = String(f.catName || '').trim(); return v.length < 2 || v.length > 80 || /[<>%]/.test(v) ? { catName: 'اكتب اسم الفئة (من حرفين لـ 80، من غير < > %)' } : {}; },
      submit: (f) => { MG.cat = String(f.catName).trim(); MG.catHand = true; R(); } });
  }
  function magnificCard() {
    const I = IM(); if (!I || !mgOn('tool')) return null; mgRead();
    if (!MG.cat && !MG.catHand) MG.cat = catGuess(S.tab === 'i2i' && S.photo ? null : product());
    const i2i = S.tab === 'i2i'; const kids = [];
    const pickable = !(i2i && S.photo) && S.tab !== 't2i' && MG.photos.length > 1;
    if (pickable) kids.push(U.FieldShell({ id: 'mg-photos', label: 'صور المنتج اللي تتبعت مرجع (لحد 4)' }, h('div', { class: 'mg-photos' }, MG.photos.map((src, i) => { const on = MG.sel.includes(src);
      return h('button', { type: 'button', class: 'mg-ph' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': 'صورة ' + (i + 1), 'data-mg-photo': String(i), onClick: () => { if (on) { if (MG.sel.length > 1) MG.sel = MG.sel.filter((x) => x !== src); } else if (MG.sel.length < 4) MG.sel = MG.sel.concat(src); else K.toast('4 صور بالكتير', 'warning'); R(); } }, h('img', { src, alt: '', loading: 'lazy' }), on ? Icon('check', 'sm') : null); }))));
    if (i2i) {
      const box = (k, label) => h('div', { 'data-mg-shot': k }, K.Checkbox({ label, checked: MG.on[k], onChange: (v) => { MG.on[k] = v; R(); } }));
      const cats = MG.cats || []; const opts = cats.map((x) => ({ value: x.category, label: x.category + (x.shots < 3 ? ' (' + x.shots + ' لقطات)' : '') }));
      if (MG.cat && !cats.some((x) => x.category === MG.cat)) opts.unshift({ value: MG.cat, label: MG.cat + ' (جديدة — البرومبتات بالـ AI)' });
      opts.push({ value: '__new__', label: '+ فئة جديدة…' });
      kids.push(U.FieldShell({ id: 'mg-shots', label: 'اللقطات اللي تتحط في الفلو' }, h('div', { class: 'mg-shots' },
        box('category', 'لقطات الفئة (المنتج · البيئة · التفاصيل)'),
        MG.on.category ? U.Select({ id: 'mg-cat', label: 'الفئة', placeholder: 'اختار الفئة', options: opts, value: MG.cat, help: MG.catHand || !MG.cat || !product() ? null : 'مقترحة من قسم المنتج — غيّرها لو مش مظبوطة', onChange: (v) => { if (v === '__new__') { mgNewCat(); return; } MG.cat = v; MG.catHand = true; R(); } }) : null,
        box('size', 'صورة المقاس'), MG.on.size ? U.TextInput({ id: 'mg-sizes', label: 'المقاس (عرض × ارتفاع × عمق)', value: S.sizes, placeholder: '40×50', onInput: (v) => { S.sizes = v; } }) : null,
        box('shape', 'الشكل المختار فوق — ' + shapeName()),
        box('words', 'برومبت مكتوب مني'), MG.on.words ? U.Textarea({ id: 'mg-words', label: 'البرومبت', value: MG.words, rows: 2, placeholder: 'مثال: المنتج على ترابيزة خشب جنب شباك ونور عصاري', onInput: (v) => { MG.words = v; } }) : null)));
    }
    if (S.tab === 'edit') kids.push(U.Textarea({ id: 'mg-edit', label: 'التعديل المطلوب', value: MG.edit, rows: 2, placeholder: 'مثال: غيّر الخلفية لبيج فاتح وسيب المنتج زي ما هو', onInput: (v) => { MG.edit = v; } }));
    kids.push(Button({ icon: 'upload', label: MG.busy === 'prompts' ? 'بنكتب برومبتات الفئة…' : MG.busy === 'send' ? 'بنبعت ونجهّز الفلو…' : 'ابعت لـ Magnific', disabled: !!MG.busy, attrs: { class: 'btn btn-default block', 'data-mg-tool-send': '' }, onClick: mgSend }));
    const f = MG.last;
    if (f) kids.push(h('div', { class: 'mg-last', 'data-mg-last': '' }, h('div', null, h('b', null, 'آخر فلو — ' + (f.label || 'صورة')), h('small', { class: 'help' }, whenText(f.at) + ' · ' + f.shots + ' لقطة')), h('div', { class: 'acts-inline start' },
      f.url ? h('a', { class: 'btn btn-default sm', href: f.url, target: '_blank', rel: 'noopener', 'data-mg-tool-open': '' }, 'افتح الـ Space') : null,
      Button({ size: 'sm', type: 'primary', icon: 'download', label: MG.busy === 'fetch' ? 'بنجيب…' : 'هات النتائج', disabled: !!MG.busy, attrs: { 'data-mg-tool-fetch': '' }, onClick: mgFetch }))));
    return Card('ابعت لـ Magnific', S.tab === 't2i' ? 'الوصف والشكل اللي فوق بيروحوا فلو جاهز على الـ Space — شغّله هناك بباقتك وهات النتائج هنا.' : 'السيستم بيرفع الصورة ويجهّز الفلو على الـ Space — شغّله هناك بباقتك وهات النتائج هنا.', [h('div', { class: 'ig-fields', 'data-mg-tool': '' }, kids)]);
  }
  function outCard() {
    const I = IM();
    if (S.running) return Card('الناتج', null, [U.InlineNote({ children: 'Magnific بيعمل الصور… ممكن ياخد لحد دقيقتين.' })]);
    if (!S.result) return Card('الناتج', null, [S.err ? K.Empty('مقدرناش نعمل الصور', S.err, Button({ size: 'sm', label: 'جرّب تاني', onClick: run })) : K.Empty('لسه مفيش صور', 'املا المصدر والشكل ودوس «اعمل الصور».')]);
    const res = S.result; const canSave = I.can().edit;
    const items = res.paths.map((p, i) => h('figure', { class: 'ig-it', 'data-igres': String(i) }, Thumb(res.bucket, p),
      canSave ? h('span', { class: 'ig-chk' }, K.Checkbox({ label: '', checked: S.sel.has(p), onChange: (v) => { v ? S.sel.add(p) : S.sel.delete(p); R(); } })) : null,
      h('figcaption', { class: 'ig-acts' }, Button({ size: 'sm', icon: 'download', label: 'تحميل', onClick: () => download(p) }), h('small', { class: 'help', dir: 'ltr' }, p.split('/').pop()))));
    const target = res.productId && PR() ? PR().get(res.productId) : null;
    return Card('الناتج', res.productName ? 'لـ «' + res.productName + '»' : null, [h('div', { class: 'ig-grid' }, ...items),
      h('p', { class: 't-small help', style: 'margin:0' }, res.source === 'import' ? 'وارد من موقع Magnific (الباقة Unlimited) · من غير كريدت' : ['اتعملت بـ ', h('span', { dir: 'ltr' }, res.model), ' · ', h('span', { dir: 'auto', 'data-ig-cost': '' }, paidText(res))]),
      canSave ? U.InlineNote({ children: target ? 'الصور المحددة هتتحفظ على «' + (target.nameEn || target.nameAr) + '».' : 'عشان تحفظ على منتج: اكتب الـ SKU بتاعه في الخانة على الشمال.' }) : U.InlineNote({ children: 'حفظ الصور على منتج محتاج صلاحية «تعديل المنتجات» — حمّلها واستخدمها.' })],
      [Button({ size: 'sm', label: S.tab === 'edit' ? 'عدّل تاني' : 'اعمل تاني', disabled: S.running, onClick: run }),
        canSave ? Button({ type: 'primary', size: 'sm', label: S.saving ? 'بنحفظ…' : 'احفظ على المنتج (' + S.sel.size + ')', disabled: S.saving || !S.sel.size, attrs: { 'data-igsave': '' }, onClick: saveToProduct }) : null]);
  }
  function view() {
    const I = IM();
    const top = h('div', { class: 'page-head row' }, h('div', { class: 'title-block' }, h('small', { class: 't-small help' }, 'المنتجات › إضافة › أداة الصور'), h('h1', { class: 't-h3' }, 'الصور'),
      h('p', { class: 't-small help', style: 'margin:0' }, 'صور منتجات احترافية بالـ AI (Magnific) — من صورة أو من وصف، وتعديلات على صور الموقع.')),
      h('div', { class: 'actions' }, Button({ type: 'text', label: 'اخرج', onClick: exit }), I && I.can().tool ? Button({ label: 'سجل الصور', attrs: { 'data-ihistory': '' }, onClick: openHistory }) : null,
        I && I.can().settings ? Button({ label: 'إعدادات الصور', icon: 'gear', attrs: { 'data-img-settings': '' }, onClick: openSettings }) : null));
    if (!I || !I.can().tool) return [top, K.Empty('مش مسموحلك تستخدم أداة الصور', 'محتاج صلاحية «إضافة منتجات» أو «تعديل المنتجات».')];
    readSettings(); readImports();
    const tabs = K.MainTabs({ items: TABS.map(([id, label]) => ({ id, label })), active: S.tab, onChange: (id) => { S.tab = id; S.result = null; S.err = ''; R(); }, label: 'نوع الصورة' });
    return [top, importsCard(), tabs, h('div', { class: 'cols2-wide' }, h('div', { class: 'ig-col' }, inputCard(), magnificCard()), outCard())];
  }
  document.addEventListener('ib:images', () => { if (window.IBPages && window.IBPages.current === 'products') R(); });

  window.IBImagesView = { route, view, hash, state: S };
})();
