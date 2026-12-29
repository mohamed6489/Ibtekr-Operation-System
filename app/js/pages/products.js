/* «المنتجات» (phase 5, plan docs/superpowers/plans/2026-10-28-phase-5-products.md) — built from the prototype's block 18 (artifact
   1793131460: Figma 626:10792 «السجل» 660:611, trash 661:850, edit 669:3477…) on the site's real products. The list is the sync's
   mirror (IBProducts); the edit page reads the product live from WooCommerce (product_get) and every change goes back through
   woo-sync (IBProducts.save / batch / trashIds / restore — the server checks products.edit / products.trash and WOO_PUSH_ENABLED).
   Out of this stage (decisions 2 / 7 / 10): duplicating and deleting for good; the studio (new products as drafts, phase 5.2) is
   products-studio.js, the content tool (Claude, phase 5.3) products-content.js; the images tool waits for phase 5.4. The reports tab (decision 20) reads products_report and the reports page's range (IBReportBlocks, block 28). The
   prototype's IBCrumbs / IBQuick / PanelButton do not exist here: «رجوع للسجل». */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit, PD = window.IbtekrProducts;
  const { h, Icon, Button } = U;
  const PR = () => window.IBProducts;
  // a redraw replaces the page's nodes: the field being typed in gets the focus and its caret back by its id (the edit page lost
  // them at the first letter typed — comments decision 53)
  // B5: the bundles page draws its tree with these functions, so a redraw while it is open is its own (brief §3.1). Only that page: a
  // redraw that lands after the member moved to any other page stays «المنتجات»'s, as it always was — never the page he is typing in.
  const R = () => {
    const page = window.IBPages.current === 'bundles' ? 'bundles' : 'products';
    const root = document.getElementById('pg-' + page); const a = document.activeElement; const id = a && a.id && root && root.contains(a) ? a.id : null; let s0 = null, e0 = null;
    if (id) { try { s0 = a.selectionStart; e0 = a.selectionEnd; } catch (x) { s0 = null; } }
    window.IBPages.render(page);
    const n = id ? document.getElementById(id) : null;
    if (n && n !== document.activeElement && !n.disabled) { try { n.focus({ preventScroll: true }); if (s0 != null && n.setSelectionRange) n.setSelectionRange(s0, e0); } catch (x) { /* not a text field */ } }
  };
  const setHash = (hs) => { try { history.replaceState(null, '', '#' + hs); } catch (e) { /* sandbox */ } };
  const go = (hs) => { setHash(hs); route(hs); R(); window.scrollTo(0, 0); };
  const Tag = K.Tag; const money = (n) => (n == null ? '—' : K.n0(n) + ' ج.م');
  const chipBtn = (label, on, onClick, attrs) => h('button', Object.assign({ type: 'button', class: 'chip', 'aria-pressed': String(!!on), onClick }, attrs || {}), label);
  const safeSrc = (s) => (typeof s === 'string' && s.startsWith('https://') ? s : '');
  const Thumb = (src, cls) => (safeSrc(src) ? h('span', { class: 'thumb ' + (cls || '') }, h('img', { src: safeSrc(src), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })) : h('span', { class: 'thumb ' + (cls || ''), role: 'img', 'aria-label': 'مفيش صورة' }, Icon('image', 'sm')));
  const PAGE = 50;

  // ---------------- messages ----------------
  const MSG = { forbidden: 'مش مسموحلك تعمل ده', invalid: 'في قيمة مش مقبولة', no_translation: 'المنتج ده ملوش ترجمة عربي على الموقع', no_store: 'المبتكر ده ملوش متجر على الموقع', woo_down: 'الموقع مش بيرد دلوقتي — جرّب كمان شوية',
    network: 'في مشكلة في الاتصال — جرّب تاني', push_disabled: 'الكتابة على الموقع مقفولة دلوقتي — مافيش حاجة اتغيرت', busy: 'استنى العملية اللي قبلها تخلص' };
  const FIELD = { name: 'الاسم', sku: 'SKU', status: 'الحالة', regular_price: 'السعر قبل الخصم', sale_price: 'سعر البيع', stock_quantity: 'المخزون', low_stock_amount: 'التنبيه', weight: 'الوزن',
    short_description: 'الوصف القصير', description: 'الوصف', categories: 'الأقسام', brands: 'البراند', images: 'الصور' };
  const fail = (r) => {
    if (r.reason === 'invalid' && r.field) { const f = String(r.field).replace(/^(ar|variations)\./, ''); return MSG.invalid + ': ' + (FIELD[f] || f) + (r.error === 'sale_above_regular' ? ' (سعر البيع أكبر من السعر قبل الخصم)' : ''); }
    return MSG[r.reason] || MSG.network;
  };

  // ---------------- state ----------------
  const st = { tab: 'records', view: 'records', status: 'all', q: '', f: { vendor: [], brand: [], category: [], stock: [], type: [], status: [], price: [], sales: [], size: [] }, sort: '', sel: new Set(), pageN: 0,
    editId: null, etab: 'data', live: null, draft: null, liveFor: null, loadingLive: false, liveErr: '', saving: false, imgSel: null, busy: false };
  const can = () => (PR() ? PR().can() : { view: false, edit: false, trash: false, commission: false });
  // the owner (1 Nov): Shift + click selects a range — the first ticked row to the one clicked (in the order shown), ticking or
  // unticking them all like the clicked one. Shift is read on the mousedown that starts the click (K.Checkbox passes no event).
  document.addEventListener('mousedown', (e) => { st.shift = !!e.shiftKey; }, true);
  function pickRange(order, id, v) {
    const i = order.indexOf(id), j = st.lastPick != null ? order.indexOf(st.lastPick) : -1;
    const ids = st.shift && i >= 0 && j >= 0 ? order.slice(Math.min(i, j), Math.max(i, j) + 1) : [id];
    ids.forEach((x) => (v ? st.sel.add(x) : st.sel.delete(x))); st.lastPick = id; R();
  }

  // ---------------- routing ----------------
  const ETABS = [['data', 'البيانات'], ['price', 'السعر والمخزون'], ['images', 'الصور'], ['variants', 'المتغيرات'], ['cats', 'الأقسام'], ['desc', 'الأوصاف'], ['seo', 'SEO']];
  function route(hs) {
    let m;
    if (hs === 'products-reports') { st.view = 'reports'; st.tab = 'reports'; return true; }
    if (hs === 'products-cats') { st.view = 'cats'; st.tab = 'cats'; return true; } // phase 13 decision 56
    if (hs === 'products' || hs === 'products-overview') { st.view = 'overview'; st.tab = 'overview'; return true; } // phase 13 decision 62: the page opens on «نظرة عامة»
    if (hs === 'products-log') { st.view = 'log'; st.tab = 'log'; return true; }
    // phase 5.2: the studio (products-studio.js) — #products-studio-<new|batch id>[-<step 1–8 | report>]
    if ((m = /^products-studio-(new|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-([1-8]|report))?$/.exec(hs)) && window.IBStudioView) { st.view = 'studio'; st.tab = 'add'; window.IBStudioView.route(m[1], m[2] || '1'); return true; }
    // the studio's three flows (products-flow.js, docs/superpowers/plans/2026-11-14-studio-flows.md) — #products-flow-<new|batch id>[-<step 1–6>];
    // «new» opens the chooser over «إضافة»
    if ((m = /^products-flow-(new|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-([1-6]))?$/.exec(hs)) && window.IBFlowView) {
      if (m[1] === 'new') { st.view = 'add'; st.tab = 'add'; setTimeout(() => window.IBFlowView.start()); return true; }
      st.view = 'flow'; st.tab = 'add'; window.IBFlowView.route(m[1], m[2] || '1'); return true;
    }
    // phase 5.3: the content tool (products-content.js) — #products-tool-content[-<product id>]
    if ((m = /^products-tool-content(?:-(\d+))?$/.exec(hs)) && window.IBContentView) { st.view = 'tool-content'; st.tab = 'add'; window.IBContentView.route(m[1] ? Number(m[1]) : null); return true; }
    // phase 5.4: the images tool (products-images.js) — #products-tool-images[-<product id>]
    if ((m = /^products-tool-images(?:-(\d+))?$/.exec(hs)) && window.IBImagesView) { st.view = 'tool-images'; st.tab = 'add'; window.IBImagesView.route(m[1] ? Number(m[1]) : null); return true; }
    if ((m = /^products(?:-(add|records|trash))?$/.exec(hs))) { st.view = m[1] === 'trash' ? 'trash' : m[1] === 'add' ? 'add' : 'records'; st.tab = st.view === 'add' ? 'add' : 'records'; if (st.view === 'trash') st.status = 'trash'; else if (st.status === 'trash') st.status = 'all'; return true; }
    if ((m = /^products-edit-(\d+)(?:-(data|price|images|variants|cats|desc|seo))?$/.exec(hs))) { st.view = 'edit'; st.tab = 'records'; const id = Number(m[1]); if (id !== st.editId) { st.editId = id; st.live = null; st.draft = null; st.liveFor = null; st.imgSel = null; st.mk = null; st.mkv = null; } st.etab = m[2] || 'data'; return true; }
    return false;
  }
  const studioHash = () => { const S = window.IBStudioView ? window.IBStudioView.state : null; return 'products-studio-' + ((S && S.id) || 'new') + '-' + (S && S.report ? 'report' : (S && S.step) || 1); };
  const flowHash = () => { const S = window.IBFlowView ? window.IBFlowView.state : null; return S && S.id ? 'products-flow-' + S.id + '-' + (S.step || 1) : 'products-add'; };
  const defaultHash = () => ({ overview: 'products-overview', log: 'products-log', add: 'products-add', records: 'products-records', cats: 'products-cats', reports: 'products-reports', trash: 'products-trash', edit: 'products-edit-' + st.editId + '-' + st.etab }[st.view] || (st.view === 'studio' ? studioHash() : st.view === 'flow' ? flowHash() : st.view === 'tool-content' && window.IBContentView ? window.IBContentView.hash() : st.view === 'tool-images' && window.IBImagesView ? window.IBImagesView.hash() : 'products-records'));

  // ---------------- shared pieces ----------------
  // th: a big table's head (2026-11-13-table-head.md) — { noun, when, total, count } for the kit's line «‹إمتى› · N من M ‹اسم› · ‹إجمالي›»
  function Card(title, sub, body, acts, cls, th) { return K.Section(title, [].concat(body).filter(Boolean), acts, Object.assign({ sub, cls }, th)); }
  const STOCK_TONE = { 'متاح': 'success', 'قليل': 'orange', 'نفد': 'error', 'حسب الطلب': 'info' };
  const STATUS_TONE = { 'منشور': 'success', 'مسودة': 'orange', 'في انتظار المراجعة': 'info', 'خاص': 'neutral', 'المهملات': 'error' };
  // Safwat 19 Dec (product-stock stage 1): the column says where the ready pieces are — «عندنا» (the hub's «متاح للبيع», by owner),
  // «عند المبتكر» (the maker's ready pieces the team typed), or «بالطلب» (nothing ready: made to order — whatever the site says);
  // the site's «نفد» stays a line of its own. The filter takes the same words.
  const REAL = { hub: 'عندنا', maker: 'عند المبتكر', demand: 'بالطلب' }; const SITE_OUT = 'نفد على الموقع';
  // Safwat 21 Dec (docs/superpowers/plans/2026-12-19-product-stock.md decision 14): «عندنا» splits by who owns the pieces — «أمانة»
  // (the maker's, paid after the sale) and «ملك ابتكر» (paid for) — in the filter, the cards over the records and the bulk popup
  const HUB = { trust: 'عندنا — أمانة', mine: 'عندنا — ملك ابتكر' }; const HELD = 'محجوز لأوردرات';
  const STOCK_OPTS = [HUB.trust, HUB.mine, REAL.maker, REAL.demand, HELD, SITE_OUT];
  const realOf = (p) => { const R = PR(); return R && R.stockFor ? R.stockFor(p) : { kind: 'demand', hub: 0, mine: 0, trust: 0, held: 0, maker: 0, total: 0 }; };
  const stockKeys = (p) => { const r = realOf(p); const k = [];
    if (r.trust) k.push(HUB.trust); if (r.mine) k.push(HUB.mine); if (r.maker) k.push(REAL.maker); if (r.kind === 'demand') k.push(REAL.demand);
    if (r.held) k.push(HELD); if (stockStateOf(p) === 'نفد') k.push(SITE_OUT); return k; };
  // the real ready pieces (with us + at the maker) for the «المخزون» sort — made to order after any piece, whatever the site says
  const readyOf = (p) => { const r = realOf(p); return r.kind === 'demand' ? null : r.hub + r.maker; };
  function stockCell(p) {
    const r = realOf(p); const line = (t) => h('small', { class: 'stk-sub' }, t);
    const owner = [r.trust ? 'أمانة ' + r.trust : '', r.mine ? 'ملك ابتكر ' + r.mine : ''].filter(Boolean).join(' · ');
    const kids = r.kind === 'demand' ? [Tag('neutral', 'بالطلب')]
      : [r.hub ? h('span', { class: 'stk-row' }, Tag('success', 'عندنا · ' + r.hub), owner ? line(owner) : null) : null,
        r.maker ? h('span', { class: 'stk-row' }, Tag('info', 'عند المبتكر · ' + r.maker)) : null];
    if (r.held) kids.push(line('محجوز لأوردرات ' + r.held));
    if (stockStateOf(p) === 'نفد') kids.push(Tag('error', SITE_OUT));
    return h('span', { class: 'stk stk-real', 'data-pstock': r.kind }, kids.filter(Boolean));
  }
  const stockStateOf = (p) => (p.onDemand ? 'حسب الطلب' : p.manageStock ? PD.stockState(p.stock == null ? 0 : p.stock, false, p.alert == null ? 3 : p.alert) : p.stockStatus === 'outofstock' ? 'نفد' : 'متاح');
  const realCats = (p) => p.cats.filter((c) => !/^uncategori[sz]ed$/i.test(c.split(' › ').pop()));
  const complete = (p) => PD.completeness({ nameEn: p.nameEn, nameAr: p.nameAr, sku: p.sku, price: p.sale, images: p.imageCount, category: realCats(p).length ? 1 : 0, weight: p.weight, sizeImage: true, desc: p.shortDescFilled || p.descFilled });
  const brandOf = (p) => p.brands.join('، ') || '—';
  const nameOf = (p) => p.nameEn || p.nameAr || ('#' + p.id);
  // 2026-12-26-dashboard-roles-tiles.md decision 1 (Safwat — «products.js 1942/1943 must count both language copies»): the page counts
  // and shows the pair's state on the site (either copy published = «منشور»), and says when only one copy is live
  const siteSt = (p) => p.siteStatus || p.wooStatus || '';
  const SITE_LABEL = { publish: 'منشور', draft: 'مسودة', pending: 'في انتظار المراجعة', private: 'خاص', trash: 'المهملات' };
  const siteLabel = (p) => SITE_LABEL[siteSt(p)] || p.status;
  const oneLang = (p) => (p.liveIn === 'en' ? 'بالإنجليزي بس' : p.liveIn === 'ar' ? 'بالعربي بس' : '');
  const allIs = (p, s) => p.wooStatus === s && (!p.arStatus || p.arStatus === s); // every copy the product has is already «s»
  const liveSplit = (L) => { const both = L.filter((p) => p.liveIn === 'both').length; const one = L.filter((p) => p.liveIn === 'en' || p.liveIn === 'ar'); return { both, one }; };
  const liveNote = (L) => { const x = liveSplit(L); return K.n0(x.both) + ' باللغتين · ' + K.n0(x.one.length) + ' بلغة واحدة'; };
  const missing = (p) => (p.twin ? '' : p.liveIn === 'ar' ? ' — مالوش نسخة إنجليزي' : ' — مالوش نسخة عربي');
  const oneLangDetails = (L) => { const one = liveSplit(L).one; return one.length ? () => ({ title: 'ظاهرة بلغة واحدة — ' + one.length, sub: 'النسخة التانية مسودة أو في انتظار المراجعة، أو المنتج مالوش غير نسخة واحدة — «انشره باللغتين» من قايمة المنتج بيظهّر الاتنين', headers: ['المنتج', 'SKU', 'المبتكر', 'ظاهر'], rows: one.map((p) => [nameOf(p), p.sku || '—', p.vendor || '—', oneLang(p) + missing(p)]) }) : null; };
  const siteTag = (p) => (oneLang(p) ? h('span', { class: 'site-st' }, Tag(STATUS_TONE[siteLabel(p)] || 'neutral', siteLabel(p)), h('small', { class: 't-small help', 'data-one-lang': p.liveIn }, oneLang(p))) : Tag(STATUS_TONE[siteLabel(p)] || 'neutral', siteLabel(p)));
  const all = () => (PR() ? PR().list() : []);
  const trashRows = () => (PR() ? PR().trash() : []);
  const byId = (id) => (PR() ? PR().get(id) : null);

  // ---------------- «إضافة» (phase 5.2: the studio, products.add; phase 5.3: the content tool; the images tool in 5.4) ----------------
  const canAdd = () => !!(window.IBStudio && window.IBStudio.can());
  // the three flows (2026-11-14-studio-flows.md decision 1): a new batch starts from the chooser (sheet · WhatsApp · photos → sheet);
  // the old wizard (#products-studio-…) stays for its saved batches
  const startStudio = () => { if (!canAdd()) { K.toast('مش مسموحلك تضيف منتجات — اطلب صلاحية «إضافة منتجات»', 'error'); return; } if (window.IBFlowView) window.IBFlowView.start(); else window.IBStudioView.start(); };
  function addView() {
    const studioCard = h('button', { type: 'button', class: 'card tool-card', 'aria-label': 'استوديو المنتجات — ابدأ دفعة', onClick: startStudio }, h('span', { class: 'tool-ic' }, Icon('package')), h('span', { class: 't-h5 tc-t' }, 'استوديو المنتجات'),
      h('span', { class: 't-small tc-b' }, 'من الشيت والصور لحد ما المنتج يترفع على الموقع مسودة: SKU، متغيرات، سعر، صور، أقسام، أوصاف.'), canAdd() ? Tag('success', 'متاح') : Tag('neutral', 'محتاج صلاحية'), h('span', { class: 'tc-cta' }, 'ابدأ دفعة', Icon('chevL', 'sm')));
    const canWrite = !!(window.IBAI && window.IBAI.can().write);
    const contentCard = h('button', { type: 'button', class: 'card tool-card', 'aria-label': 'المحتوى — افتح الأداة', 'data-tool': 'content', onClick: () => (canWrite ? go('products-tool-content') : K.toast('محتاج صلاحية «إضافة منتجات» أو «تعديل المنتجات»', 'error')) },
      h('span', { class: 'tool-ic' }, Icon('file')), h('span', { class: 't-h5 tc-t' }, 'المحتوى'), h('span', { class: 't-small tc-b' }, 'اسم ووصف وكلمات مفتاحية ونقاط بالعربي والإنجليزي بأسلوب إبتكر.'),
      canWrite ? Tag('gold', 'ذكاء اصطناعي') : Tag('neutral', 'محتاج صلاحية'), h('span', { class: 'tc-cta' }, 'افتح', Icon('chevL', 'sm')));
    // phase 5.4: the images tool (Magnific) — products.add or products.edit = F
    const canImg = !!(window.IBImages && window.IBImages.can().tool);
    const imagesCard = h('button', { type: 'button', class: 'card tool-card', 'aria-label': 'الصور — افتح الأداة', 'data-tool': 'images', onClick: () => (canImg ? go('products-tool-images') : K.toast('محتاج صلاحية «إضافة منتجات» أو «تعديل المنتجات»', 'error')) }, h('span', { class: 'tool-ic' }, Icon('image')), h('span', { class: 't-h5 tc-t' }, 'الصور'),
      h('span', { class: 't-small tc-b' }, 'صورة احترافية من صورة أو من وصف، إزالة خلفية، تحسين وتكبير — وتتحفظ على المنتج.'), canImg ? Tag('gold', 'ذكاء اصطناعي') : Tag('neutral', 'محتاج صلاحية'), h('span', { class: 'tc-cta' }, 'افتح', Icon('chevL', 'sm')));
    return [h('div', { class: 'tools-grid c3' }, studioCard, imagesCard, contentCard),
      window.IBStudioView ? window.IBStudioView.savedWork() : null,
      U.InlineNote({ children: 'المنتجات الجديدة بتترفع مسودة من الاستوديو، والمنتجات اللي على الموقع بتتعدل من «السجل». أداة المحتوى بتكتب بالـ AI (Claude) وأداة الصور بتعمل الصور بالـ AI (Magnific) — راجع اللي بيطلع قبل ما تستخدمه.' })];
  }

  // ---------------- «السجل» ----------------
  // the two copies of a product apart on the site (Safwat 27 Dec — 2026-12-27-products-fixes.md decision 2): 'ar' = the English one is off
  // the shop and the Arabic still published · 'en' = the other way. A strip over the records says how many; each can be shown or evened
  // out — the Arabic takes the English copy's own state, by a person's press only (never by itself).
  const splitOf = (p) => (p.twin && p.wooStatus !== 'publish' && p.arStatus === 'publish' ? 'ar' : p.twin && p.wooStatus === 'publish' && p.arStatus && p.arStatus !== 'publish' ? 'en' : '');
  function evenOut(kind, l) {
    const off = kind === 'ar'; const n = l.length === 1 ? 'منتج واحد' : K.n0(l.length) + ' منتج';
    K.confirm({ title: off ? 'تحويل النسخة العربي زي الإنجليزي؟' : 'نشر النسخة العربي؟', text: off ? 'النسخة العربي بتاعة ' + n + ' هتختفي من الموقع وتاخد حالة الإنجليزي (مسودة أو في انتظار المراجعة).' : 'النسخة العربي بتاعة ' + n + ' هتظهر للعملاء على الموقع زي الإنجليزي.', body: whoList(l), okLabel: off ? 'حوّل العربي' : 'انشر العربي',
      onOk: () => write((pg) => PR().batch(l.map((p) => ({ id: p.id, status: p.wooStatus })), pg), off ? 'النسخة العربي بقت زي الإنجليزي' : 'النسخة العربي اتنشرت', null, l.length) });
  }
  function splitStrip() {
    const L = all(); const C = can(); const g = { ar: L.filter((p) => splitOf(p) === 'ar'), en: L.filter((p) => splitOf(p) === 'en') };
    if (st.split && !g[st.split].length) st.split = '';
    if (!g.ar.length && !g.en.length) return null;
    const line = (k, text, act) => (g[k].length ? h('div', { class: 'pr-split-r', 'data-psplit': k }, h('span', null, h('b', null, K.n0(g[k].length) + ' منتج'), ' ' + text), h('div', { class: 'acts-inline' },
      Button({ size: 'sm', label: st.split === k ? 'اعرض الكل' : 'اعرضهم', attrs: { 'data-psplit-show': k }, onClick: () => { const on = st.split === k; clearFilters(); st.status = 'all'; st.sel.clear(); st.split = on ? '' : k; R(); } }),
      C.bulk ? Button({ size: 'sm', type: 'primary', label: act, attrs: { 'data-psplit-fix': k }, onClick: () => evenOut(k, g[k]) }) : null)) : null);
    return h('div', { class: 'card pr-split', 'data-psplits': '' }, line('ar', 'مش منشور بالإنجليزي والعربي لسه ظاهر للعملاء', 'حوّل العربي زيه'), line('en', 'منشور بالإنجليزي والعربي مش ظاهر', 'انشر العربي'));
  }
  const catHit = (c) => st.f.category.some((f) => c === f || c.startsWith(f + ' › '));
  function filtered() {
    const q = st.q.trim().toLowerCase();
    return all().filter((p) => {
      if (st.status === 'published' && siteSt(p) !== 'publish') return false;
      if (st.status === 'draft' && siteSt(p) !== 'draft') return false;
      if (st.status === 'pending' && siteSt(p) !== 'pending') return false;
      if (st.status === 'out' && stockStateOf(p) !== 'نفد') return false;
      if (st.split && splitOf(p) !== st.split) return false;
      if (q && !(p.nameEn.toLowerCase().includes(q) || p.nameAr.includes(q) || p.sku.toLowerCase().includes(q))) return false;
      // B3 (the owner, 11 Nov): several picks per filter — a product passes on any of them (a category = itself or anything under it)
      if (st.f.vendor.length && !st.f.vendor.includes(p.vendor)) return false;
      if (st.f.brand.length && !p.brands.some((b) => st.f.brand.includes(b))) return false;
      if (st.f.category.length && !p.cats.some((c) => catHit(c))) return false;
      if (st.f.stock.length && !stockKeys(p).some((k) => st.f.stock.includes(k))) return false;
      if ((st.f.status || []).length && !st.f.status.includes(siteLabel(p))) return false; // comments decision 61: the «الحالة» group of «فلتر» (several at once)
      if (st.f.type.length && !st.f.type.includes(p.type)) return false;
      if ((st.f.size || []).length && !(window.IBSizeCheck && st.f.size.includes(window.IBSizeCheck.keyOf(p)))) return false; // Instinct item 3: «المقاس»
      // the meeting of 23 Nov [#1]: «السعر» and «مرات الشراء» are columns — the five number choices
      const RL = window.IBTableRules; if (RL && !RL.numPass(sellPrice(p), st.f.price || [])) return false; if (RL && !RL.numPass(Number(p.sales) || 0, st.f.sales || [])) return false;
      return true;
    });
  }
  function counts() {
    const L = all();
    return { all: L.length, published: L.filter((p) => siteSt(p) === 'publish').length, draft: L.filter((p) => siteSt(p) === 'draft').length, pending: L.filter((p) => siteSt(p) === 'pending').length,
      out: L.filter((p) => stockStateOf(p) === 'نفد').length, trash: trashRows().length };
  }
  function statusChips() {
    const c = counts(); const it = [['all', 'الكل'], ['published', 'منشور'], ['draft', 'مسودة'], ['pending', 'في انتظار المراجعة'], ['trash', 'المهملات']]; // B3: no «نفد» tab (the «المخزون» filter has it)
    return h('div', { class: 'chips', role: 'group', 'aria-label': 'الحالة' }, it.map(([id, l]) => chipBtn(l + ' ' + K.n0(c[id]), st.status === id, () => { st.status = id; st.split = ''; if (st.f.status) st.f.status = []; st.sel.clear(); st.pageN = 0; go(id === 'trash' ? 'products-trash' : 'products-records'); }, { 'data-pstatus': id })));
  }
  // the owner 12 Nov («دخل الفلتر … جوه زرار الفلتر وحطوا جمب الترتيب … في كل الجداول»): the five filters live in one «فلتر» button next
  // to the sort — each group with its ticks (a search box past six values; the categories main, then their subs with «-»)
  const countAll = (d) => { const was = st.f; st.f = Object.assign({ vendor: [], brand: [], category: [], stock: [], type: [], status: [], price: [], sales: [], size: [] }, d); const n = filtered().length; st.f = was; return n; };
  const prFilterMenu = (groups) => K.FilterMenu({ id: 'products', label: 'فلتر المنتجات', noun: 'منتج', value: st.f, groups, count: countAll,
    onApply: (d) => { st.f = Object.assign({ vendor: [], brand: [], category: [], stock: [], type: [], status: [], price: [], sales: [], size: [] }, d); if (st.f.status.length && ['published', 'draft', 'pending'].includes(st.status)) st.status = 'all'; st.sel.clear(); st.pageN = 0; R(); } });
  function searchBox() {
    const q = h('input', { type: 'search', placeholder: 'دوّر بالاسم أو الـ SKU', 'aria-label': 'بحث في المنتجات', value: st.q });
    q.addEventListener('input', () => { st.q = q.value; st.pageN = 0; const p = q.selectionStart; R(); const n = document.querySelector('#pg-products input[type=search]'); if (n) { n.focus(); n.setSelectionRange(p, p); } });
    return h('label', { class: 'search-field' }, Icon('search', 'sm'), q);
  }
  const clearFilters = () => { st.f = { vendor: [], brand: [], category: [], stock: [], type: [], status: [], price: [], sales: [], size: [] }; st.q = ''; st.split = ''; st.pageN = 0; };
  // phase 5.5 decision 5 (owner 1 Nov): the kit's closed filter + sort + chips in the records card header, next to the columns button — the same look as every table
  const PR_SORTS = [['new', 'الإضافة: الأحدث للأقدم'], ['old', 'الإضافة: الأقدم للأحدث'], ['sales-desc', 'مرات البيع: الأكتر للأقل'], ['sales-asc', 'مرات البيع: الأقل للأكتر'], ['price-desc', 'السعر: الأعلى للأقل'], ['price-asc', 'السعر: الأقل للأعلى'], ['stock-asc', 'المخزون: الأقل الأول (للتزويد)'], ['stock-desc', 'المخزون: الأكتر الأول'], ['missing', 'ناقصها بيانات الأول'], ['name', 'الاسم: A → Z']];
  const sellPrice = (p) => Number(p.type === 'Variable' ? p.price : p.sale) || 0;
  function sortProducts(l) {
    const k = st.sort || 'new'; const by = { new: (x, y) => Number(y.id) - Number(x.id), old: (x, y) => Number(x.id) - Number(y.id), 'sales-desc': (x, y) => y.sales - x.sales, 'sales-asc': (x, y) => x.sales - y.sales, 'price-desc': (x, y) => sellPrice(y) - sellPrice(x), 'price-asc': (x, y) => sellPrice(x) - sellPrice(y),
      // decision 15: by the real ready pieces (with us + at the maker), the made-to-order ones last either way
      'stock-asc': (x, y) => (readyOf(x) == null ? 1e9 : readyOf(x)) - (readyOf(y) == null ? 1e9 : readyOf(y)), 'stock-desc': (x, y) => (readyOf(y) == null ? -1 : readyOf(y)) - (readyOf(x) == null ? -1 : readyOf(x)), missing: (x, y) => complete(y).missing.length - complete(x).missing.length, name: (x, y) => nameOf(x).localeCompare(nameOf(y)) }[k];
    return by ? l.sort(by) : l;
  }
  const FLBL = { status: 'الحالة', brand: 'البراند', vendor: 'المبتكر', category: 'القسم', stock: 'المخزون', type: 'النوع', price: 'السعر', sales: 'مرات الشراء', size: 'المقاس' };
  const numLbl = (v) => ((window.IBTableRules ? window.IBTableRules.NUM_OPTS : []).find((o) => o[0] === v) || [v, v])[1];
  function prSortMenu() { return K.SortMenu({ id: 'products', label: 'ترتيب المنتجات', options: PR_SORTS, value: st.sort && PR_SORTS.some((x) => x[0] === st.sort) ? st.sort : 'new', onChange: (v) => { st.sort = v; st.pageN = 0; R(); } }); }
  // the picks as chips with their counts (each on its own), before the table
  function prChips(list) {
    const chips = []; const STL = { published: 'منشور', draft: 'مسودة', pending: 'في انتظار المراجعة', out: 'نفد' };
    const cnt = (patch) => { const sv = { status: st.status, f: st.f, q: st.q }; st.status = patch.status || 'all'; st.f = Object.assign({ vendor: [], brand: [], category: [], stock: [], type: [], status: [], price: [], sales: [], size: [] }, patch.f || {}); st.q = patch.q || ''; const n = filtered().length; Object.assign(st, sv); return n; };
    const ch = (key, label, patch, reset) => chips.push({ key, label, count: cnt(patch), remove: () => { reset(); st.sel.clear(); st.pageN = 0; R(); } });
    if (st.split) chips.push({ key: 'split', label: st.split === 'ar' ? 'العربي منشور والإنجليزي لأ' : 'الإنجليزي منشور والعربي لأ', count: all().filter((p) => splitOf(p) === st.split).length, remove: () => { st.split = ''; st.sel.clear(); st.pageN = 0; R(); } });
    if (st.q) ch('q', 'بحث: ' + st.q, { q: st.q }, () => { st.q = ''; });
    if (STL[st.status]) ch('status', 'الحالة: ' + STL[st.status], { status: st.status }, () => { st.status = 'all'; });
    Object.keys(FLBL).forEach((k) => (st.f[k] || []).forEach((v) => ch(k + ':' + v, FLBL[k] + ': ' + (k === 'price' || k === 'sales' ? numLbl(v) : v), { f: { [k]: [v] } }, () => { st.f[k] = st.f[k].filter((x) => x !== v); }))); // B3: a chip per pick
    return K.ActiveFilters({ id: 'products', chips, total: list.length, noun: 'منتج', onClear: () => { clearFilters(); st.status = 'all'; st.sel.clear(); R(); } });
  }
  // decision 18 (Safwat 21 Dec): four cards — how many products have pieces with us in trust, with us paid for, at the maker, and held
  // for orders; over the whole register. Safwat (21 Dec, same day): «مش عايز تقارير مختصرة … في سجل المنتجات … حطهم ف التقارير» — they live
  // on the «التقارير» tab only, and a tap opens «سجل المنتجات» filtered on that kind of stock.
  function stockCards() {
    const P = PR(); if (!P || !P.stockReady || !P.stockReady()) return null;
    const L = all(); const n = (k) => L.filter((p) => stockKeys(p).includes(k)).length;
    const card = (k, note) => {
      const el = U.KpiTile({ label: k, value: K.n0(n(k)), unit: 'منتج', compare: 'off', note });
      el.classList.add('pr-stk-card');
      Object.assign(el, { tabIndex: 0 }); el.setAttribute('role', 'button'); el.setAttribute('data-pstock-card', k); el.title = 'افتح «سجل المنتجات» عليها';
      const go2 = () => { clearFilters(); st.f.stock = [k]; st.status = 'all'; st.sel.clear(); st.pageN = 0; go('products-records'); };
      el.addEventListener('click', go2); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go2(); } });
      return el; };
    // one block of its own (not a row of number cards): «تخصيص التقارير» counts it as a section, never against the 8 number cards
    return h('section', { class: 'card sec pr-stk-sec', 'data-pstock-cards': '' }, h('div', { class: 'sec-h' }, h('h2', { class: 't-h5' }, 'المخزون الجاهز — عندنا وعند المبتكر')),
      h('div', { class: 'sec-b' }, h('div', { class: 'cards pr-stk-cards' },
        card(HUB.trust, 'قطع المبتكر في المخزن — فلوسها بعد البيع'), card(HUB.mine, 'قطع دفعنا تمنها'), card(REAL.maker, 'جاهزة عند المبتكر'), card(HELD, 'قطع أوردرات خدتها ولسه ماطلعتش'))));
  }
  function recordsView() {
    // the owner (1 Nov): the records newest first by default (the site's ids grow with creation — the mirror has no creation date)
    const list = sortProducts(filtered().slice());
    const any = Object.values(st.f).some((a) => a.length) || st.q || st.split; const C = can();
    const L = all(); const vendors = [...new Set(L.map((p) => p.vendor).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const brandNames = (PR() ? PR().brands() : []).map((b) => b.name).sort((a, b) => a.localeCompare(b));
    const catOpts = PD.catOptions(PR() ? PR().categories() : []); // B3: main, then its subs with «-» / «--» / «---»
    // B3 (the owner, 11 Nov): no «ناقصها بيانات» chip; each filter a multi-select with the values alone
    // comments decision 61 (the owner 15 Nov — «نزود فلتر الحالة: مسودة ولا منشور ولا في انتظار المراجعة»): «الحالة» is a group of the menu too
    // (several at once); the status tabs above stay the one-tap way — a tab clears the menu's picks and the menu's picks put the tab on «الكل»
    const prFilter = prFilterMenu([{ key: 'status', label: 'الحالة', options: ['منشور', 'مسودة', 'في انتظار المراجعة'].map((x) => [x, x]) }, { key: 'brand', label: 'البراند', options: brandNames.map((x) => [x, x]) }, { key: 'vendor', label: 'المبتكر', options: vendors.map((x) => [x, x]) },
      { key: 'category', label: 'القسم', options: catOpts }, { key: 'stock', label: 'المخزون', options: STOCK_OPTS.map((x) => [x, x]) },
      { key: 'type', label: 'النوع', options: [['Simple', 'Simple'], ['Variable', 'Variable']] },
      ...(window.IBSizeCheck ? [{ key: 'size', label: 'المقاس', options: window.IBSizeCheck.OPTS }] : []),
      { key: 'price', label: 'السعر', num: true, options: window.IBTableRules ? window.IBTableRules.NUM_OPTS : [] }, { key: 'sales', label: 'مرات الشراء', num: true, options: window.IBTableRules ? window.IBTableRules.NUM_OPTS : [] }]);
    // the owner 12 Nov («إنقل خانة البحث جمب ايقونة الفلتر وخلي الزراير سنتر … مع التايتل … طبقوا بس على المنتجات»): the search sits in the
    // records card's header next to «فلتر», the header's buttons centred on the title block
    const filters = any ? h('div', { class: 'toolbar pr-filters' }, Button({ type: 'text', size: 'sm', label: 'مسح الفلاتر', onClick: () => { clearFilters(); R(); } })) : null;
    // the owner 16 Nov («لما اعمل فلتر في صفحة المنتجات ال bulk edit يشتغل علي المنتجات المتفلترة ولو اخترت منهم يبقي انا عايز اعدل
    // المتحددين دول بس»): a filter (or the search, or a status tab) with nothing ticked → the bulk actions take every product it shows;
    // ticked ones → those alone
    const picked = [...st.sel].map(byId).filter(Boolean);
    const narrowed = !!(any || (st.status && st.status !== 'all'));
    const sel = picked.length ? picked : narrowed ? list : [];
    const scopeTag = picked.length ? h('b', { 'data-pbulk-scope': 'picked' }, 'محدد ' + K.n0(picked.length))
      : h('span', { class: 'pbulk-scope', 'data-pbulk-scope': 'filtered' }, h('b', null, 'كل المتفلتر — ' + K.n0(list.length) + ' منتج'), h('small', { class: 'help' }, 'علّم منتجات لو عايز تعدّل جزء منهم بس'));
    const bulk = sel.length && (C.bulk || C.trash) ? h('div', { class: 'bulk-bar', role: 'region', 'aria-label': picked.length ? 'إجراءات على المحدد' : 'إجراءات على المنتجات المتفلترة', 'data-pbulk': picked.length ? 'picked' : 'filtered' }, scopeTag, h('span', { class: 'grow' }),
      C.bulk ? Button({ size: 'sm', label: 'تعديل السعر', onClick: () => bulkPrice(sel) }) : null, C.bulk ? Button({ size: 'sm', label: 'تعديل المخزون', onClick: () => bulkStock(sel) }) : null,
      C.bulk ? Button({ size: 'sm', label: 'نقل لبراند تاني', onClick: () => moveBrand(sel) }) : null, C.bulk ? Button({ size: 'sm', label: 'نقل لمبتكر تاني', onClick: () => moveVendor(sel) }) : null, C.bulk ? Button({ size: 'sm', label: 'تغيير القسم', onClick: () => changeCat(sel) }) : null,
      C.bulk ? Button({ size: 'sm', label: 'تحويل لمسودة', onClick: () => toDraft(sel) }) : null, C.bulk ? Button({ size: 'sm', label: 'تحويل لفي انتظار المراجعة', attrs: { 'data-pbulk-pending': '' }, onClick: () => toPending(sel) }) : null, C.bulk ? Button({ size: 'sm', label: 'نشر', onClick: () => publish(sel) }) : null,
      C.trash ? Button({ type: 'danger', size: 'sm', label: 'مسح', onClick: () => toTrash(sel) }) : null, picked.length ? Button({ size: 'sm', label: 'إلغاء التحديد', onClick: () => { st.sel.clear(); R(); } }) : null) : null;
    const pages = Math.max(1, Math.ceil(list.length / PAGE)); if (st.pageN >= pages) st.pageN = pages - 1;
    const shown = list.slice(st.pageN * PAGE, st.pageN * PAGE + PAGE);
    const allSel = shown.length && shown.every((p) => st.sel.has(p.id));
    const rows = shown.map((p) => { const ss = stockStateOf(p);
      return [K.Checkbox({ label: '', checked: st.sel.has(p.id), onChange: (v) => pickRange(shown.map((x) => x.id), p.id, v) }),
        h('button', { type: 'button', class: 'prod link', 'data-pedit': String(p.id), onClick: () => go('products-edit-' + p.id) }, Thumb(p.img), h('span', null, h('b', null, nameOf(p)))), // the owner, 28 Oct: the English name alone (no Arabic name, no «ناقص: …» under it; the «ناقصها بيانات» filter stays)
        h('span', { dir: 'ltr', class: 't-small' }, p.sku || '—'),
        // comments decision 58 (the owner 15 Nov — «نفصل صف البراند عن صف المبتكر»): the brand and the maker each in a column of its own
        h('span', { 'data-pbrand': '' }, brandOf(p)), h('span', { 'data-pmaker': '' }, p.vendor || '—'),
        h('span', { class: 'cat-list t-small' }, p.cats.length ? p.cats.map((c) => h('span', { class: catHit(c) ? 'cat-hit' : null }, c)) : '—'), h('span', { class: 't-small' }, p.type),
        p.type === 'Variable' && p.price != null ? h('span', null, 'من ', money(p.price)) : money(p.type === 'Variable' ? null : p.sale),
        stockCell(p),
        h('span', { class: 'sales-cell', 'data-sales': String(p.sales), title: 'اتباع ' + p.sales + ' مرة' }, p.sales ? K.Num(K.n0(p.sales)) : h('span', { class: 'help' }, '—')),
        siteTag(p),
        K.RowMenu([{ label: 'تعديل', icon: 'sliders', run: () => go('products-edit-' + p.id) }, p.permalink ? { label: 'افتح على الموقع', icon: 'link', run: () => openSite(p.permalink) } : null,
          { label: 'تكرار كمنتج جديد', icon: 'copy', run: () => duplicate(p) },
          designUi() ? designUi().menuFor(p) : null, // «اعمل تصميمك»: its popup, or adding it there
          C.edit ? { label: 'نقل لبراند تاني', icon: 'tag', run: () => moveBrand([p]) } : null,
          C.bulk ? { label: 'نقل لمبتكر تاني', icon: 'users', run: () => moveVendor([p]) } : null,
          C.edit ? (siteSt(p) === 'publish' ? { label: 'تحويل لمسودة', icon: 'eyeoff', run: () => toDraft([p]) } : { label: 'نشر', icon: 'eye', run: () => publish([p]) }) : null,
          C.edit && p.twin && oneLang(p) ? { label: 'انشره باللغتين', icon: 'eye', run: () => publish([p]) } : null,
          C.trash ? { label: 'مسح', icon: 'trash', danger: true, run: () => toTrash([p]) } : null], 'إجراءات ' + nameOf(p))]; });
    const salesHead = () => h('button', { type: 'button', class: 'th-sort', 'data-sort-sales': '', 'aria-sort': st.sort === 'sales-desc' ? 'descending' : st.sort === 'sales-asc' ? 'ascending' : 'none', title: 'رتّب بمرات الشراء', onClick: () => { st.sort = st.sort === 'sales-desc' ? 'sales-asc' : st.sort === 'sales-asc' ? '' : 'sales-desc'; R(); } }, 'مرات الشراء', h('span', { 'aria-hidden': 'true', class: 'sort-ic' }, st.sort === 'sales-desc' ? ' ↓' : st.sort === 'sales-asc' ? ' ↑' : ' ↕'));
    const table = list.length ? U.Table({ cls: 'dt pr-table', headers: [K.Checkbox({ label: '', checked: allSel, onChange: (v) => { shown.forEach((p) => (v ? st.sel.add(p.id) : st.sel.delete(p.id))); R(); } }), 'المنتج', 'SKU', 'البراند', 'المبتكر', 'القسم', 'النوع', 'السعر', 'المخزون', salesHead(), 'الحالة', ''], rows })
      : K.Empty('مفيش منتجات بالفلاتر دي', 'امسح الفلاتر أو جرّب اسم أو SKU تاني.', Button({ size: 'sm', label: 'مسح الفلاتر', onClick: () => { clearFilters(); st.status = 'all'; R(); } }));
    // the kit labels each cell (data-l, the phone card) with its header: an element header gets its text instead
    if (list.length) table.querySelectorAll('td[data-l^="[object"]').forEach((td) => { const th = table.querySelectorAll('thead th')[td.cellIndex]; td.dataset.l = th ? th.textContent.replace(/[↓↑↕]/g, '').trim() : ''; });
    const pager = list.length ? h('div', { class: 'pager t-small' }, h('span', { 'data-pager': '' }, K.n0(st.pageN * PAGE + 1) + '–' + K.n0(st.pageN * PAGE + shown.length) + ' من ' + K.n0(list.length)),
      h('span', { class: 'acts-inline' }, Button({ size: 'sm', label: 'السابق', disabled: st.pageN === 0, onClick: () => { st.pageN--; R(); window.scrollTo(0, 0); } }), Button({ size: 'sm', label: 'التالي', disabled: st.pageN >= pages - 1, onClick: () => { st.pageN++; R(); window.scrollTo(0, 0); } }))) : null;
    // the kit's line under the title: «اليوم … · N من M منتج» (2026-11-13-table-head.md)
    return [splitStrip(), statusChips(), filters, bulk, h('section', { class: 'card sec own-filter pr-rec', 'data-th-noun': 'منتج|المنتجات', 'data-th-count': list.length + '/' + all().length }, h('div', { class: 'sec-h' }, h('div', null, h('h2', { class: 't-h5' }, 'سجل المنتجات')), h('div', { class: 'acts' }, searchBox(), prFilter, prSortMenu())), h('div', { class: 'sec-b' }, prChips(list), table, pager))];
  }
  /* phase 13 decision 56 (owner 11 Nov — «تاب للأقسام جوه المنتجات يبان فيها كل قسم والأقسام الفرعية اللي تحتيه مع إمكانية إضافة قسم جديد أو
     أقسام فرعية»), its look by B4 (the owner, 11 Nov): the site's tree (the mirror woo_categories) — a main category is a green card
     (its name, its sub-categories' count, the products in it and under it on a button that opens them, an arrow that opens / closes
     it, ⋮), its sub-categories beige rows under it with «-» / «--» / «---» by depth, each with its own arrow and ⋮ (افتح في السجل ·
     تعديل · إضافة قسم فرعي · حذف). A search opens the branches it hits. products.add / the admin: «قسم رئيسي جديد» / «قسم فرعي
     جديد» (EN + AR, a square image) through woo-sync category_create, «تعديل» reads the category live (category_get) and writes what
     changed (category_update), «حذف» — for good: WooCommerce has no trash for a category — refused while products or sub-categories
     use it (category_delete checks again on the server). The count opens the category's products with a bulk bar. */
  st.catOpen = st.catOpen || new Set(); st.catQ = st.catQ || ''; st.catSel = st.catSel || new Set();
  const catName = (s) => String(s == null ? '' : s).replace(/&amp;/g, '&').replace(/&#0?39;|&#x27;/g, '\'').replace(/&quot;/g, '"').replace(/&#8211;|&ndash;/g, '–');
  function catModel() {
    const L = PR().categories(); const byId = new Map(L.map((c) => [c.id, c]));
    const kids = new Map(); L.forEach((c) => { const k = c.parentId && byId.has(c.parentId) ? c.parentId : 0; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(c); });
    // comments decision 56: a parent's children in the site's own order (0108 — menu_order), the ones never ordered after them by name
    kids.forEach((l) => l.sort((a, b) => ((a.order || 1e9) - (b.order || 1e9)) || a.name.localeCompare(b.name)));
    const own = new Map(); all().forEach((p) => (p.categoryIds || []).forEach((id) => { if (!own.has(id)) own.set(id, new Set()); own.get(id).add(p.id); }));
    const under = new Map();
    const sum = (id, seen = new Set()) => { if (under.has(id)) return under.get(id); if (seen.has(id)) return new Set(); seen.add(id); const set = new Set(own.get(id) || []); (kids.get(id) || []).forEach((k) => sum(k.id, seen).forEach((x) => set.add(x))); under.set(id, set); return set; };
    const subtree = (id, seen = new Set()) => { if (seen.has(id)) return []; seen.add(id); return [id].concat(...(kids.get(id) || []).map((k) => subtree(k.id, seen))); };
    return { L, byId, kids, sum, subtree };
  }
  const subsLabel = (n) => K.n0(n) + (n > 2 && n < 11 ? ' أقسام فرعية' : ' قسم فرعي');
  // comments decision 56 (the owner 15 Nov — «اضافة الترتيب ال 6 نقط بتوع الترتيب في الكاتيجوري و يسمع علي الويبسايت ف الاقسام — سواء رئيسي او
  // فرعي»): a parent's children are dragged by their grips into a new order — the main categories too. The tree is nested, so this
  // is the page's own small sorter: it moves the direct items of one container only (the others move round the dragged one, which
  // keeps the pointer), the arrow keys move the focused grip's item, and the new order goes to the site at once
  // (IBStudio.categoryOrder → woo-sync category_order: WooCommerce's own category order, the Arabic terms with it).
  function catSortable(box, parent) {
    const items = () => [...box.children].filter((x) => x.hasAttribute('data-cat-item'));
    const ids = () => items().map((x) => Number(x.getAttribute('data-cat-item')));
    const before = ids().join(); let timer = null;
    const commit = () => { clearTimeout(timer); const now = ids(); if (now.join() !== before) saveCatOrder(parent, now); };
    items().forEach((item) => {
      const g = item.querySelector(':scope > .cat-main-h > [data-cat-grip], :scope > .cat-sub > [data-cat-grip]'); if (!g) return;
      let drag = false;
      g.addEventListener('pointerdown', (e) => { if (e.button || st.catOrdering) return; drag = true; try { g.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic pointer */ } e.preventDefault(); item.classList.add('dragging'); box.classList.add('sorting'); });
      g.addEventListener('pointermove', (e) => {
        if (!drag) return;
        for (const o of items()) {
          if (o === item) continue;
          const b = o.getBoundingClientRect(); const mid = b.top + b.height / 2; const below = !!(item.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING);
          if (!below && e.clientY < mid) { box.insertBefore(o, item.nextSibling); break; }
          if (below && e.clientY > mid) { box.insertBefore(o, item); break; }
        }
      });
      const end = (e) => { if (!drag) return; drag = false; try { g.releasePointerCapture(e.pointerId); } catch (x) { /* released */ } item.classList.remove('dragging'); box.classList.remove('sorting'); commit(); };
      g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
      g.addEventListener('keydown', (e) => {
        if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || st.catOrdering) return; e.preventDefault();
        const l = items(); const i = l.indexOf(item); const j = e.key === 'ArrowUp' ? i - 1 : i + 1; if (j < 0 || j >= l.length) return;
        if (j < i) box.insertBefore(item, l[j]); else box.insertBefore(l[j], item);
        g.focus(); clearTimeout(timer); timer = setTimeout(commit, 700); // several presses, one write
      });
    });
  }
  async function saveCatOrder(parent, ids) {
    const S0 = window.IBStudio; if (!S0 || !S0.categoryOrder) { K.toast(MSG.network, 'error'); R(); return; }
    if (st.catOrdering) { R(); return; }
    st.catOrdering = true;
    const r = await S0.categoryOrder(parent, ids);
    st.catOrdering = false;
    if (r.ok) K.toast('اتحفظ ترتيب الأقسام على الموقع' + (r.ar !== 'ok' && r.ar !== 'none' ? ' — الترجمة العربي ماترتّبتش، رتّبها من الموقع' : ''), r.ar !== 'ok' && r.ar !== 'none' ? 'error' : 'success');
    else if (r.reason === 'stale') { K.toast('الأقسام اتغيّرت على الموقع — حدّثنا القايمة، رتّب تاني', 'error'); if (PR().load) PR().load({ quiet: true }); }
    else K.toast(MSG[r.reason] || (r.reason === 'push_disabled' ? MSG.push_disabled : 'الترتيب ماتحفظش على الموقع — جرّب تاني'), 'error');
    R(); // the tree as the mirror has it now: the new order, or the old one back
  }
  // B5 (29 Dec — brief-B5-v2 §1): one tree, with an entry for a branch of the site's categories. The bundles page draws «الأقسام» with
  // `catsView({ root })` — the main category «العروض المجمعة» — with its own count («عرض», not «منتج») and its own way out
  // («شوف الصفحة»). Called with nothing it is the products page's tree, exactly as it was.
  //   o.root    the branch's main category id: only what is under it is drawn, and «قسم رئيسي جديد» becomes «قسم جديد» under it
  //   o.counts  (c) → how many of the page's own thing sit in the category (by default the products, in it and under it); null = not known,
  //             and no number is written
  //   o.unit    the word the count is said with («منتج» / «عرض»)
  //   o.linkOf  (c) → the category's page on the site, null when it is not known: adds «شوف الصفحة» (never an item that does nothing)
  //   o.bulk    false = no tick boxes and no bulk bar (the bundles page moves nothing in bulk)
  function catsView(o) {
    const opt = o || {}; const root = opt.root ? Number(opt.root) : 0;
    const C = can(); const M = catModel(); const { byId, kids } = M;
    const L = root ? M.L.filter((c) => M.subtree(root).includes(c.id)) : M.L;
    const q = st.catQ.trim().toLowerCase(); const hit = (c) => !q || c.name.toLowerCase().includes(q);
    const shown = new Set(); if (q) L.forEach((c) => { if (hit(c)) { let x = c; const seen = new Set(); while (x && !seen.has(x.id)) { seen.add(x.id); shown.add(x.id); x = x.parentId ? byId.get(x.parentId) : null; } } });
    const openRec = (c) => { clearFilters(); st.f.category = [c.path]; st.status = 'all'; go('products-records'); };
    const menuOf = (c) => { const items = [!root && M.sum(c.id).size ? { label: 'افتح في السجل', icon: 'eye', run: () => openRec(c) } : null,
      opt.linkOf && opt.linkOf(c) ? { label: 'شوف الصفحة', icon: 'eye', run: () => { const u = opt.linkOf(c); if (u) window.open(u, '_blank', 'noopener'); } } : null,
      C.add ? { label: 'تعديل', icon: 'edit', run: () => editCat(c) } : null, C.add ? { label: 'إضافة قسم فرعي', icon: 'plus', run: () => newCat(c.id) } : null,
      C.add ? { label: 'حذف', icon: 'trash', danger: true, run: () => delCat(c) } : null].filter(Boolean);
      return items.length ? h('span', { class: 'cat-menu', 'data-cat-menu': String(c.id) }, K.RowMenu(items, 'إجراءات القسم ' + c.name)) : null; };
    const tog = (c, open) => h('button', { type: 'button', class: 'cat-tog', 'aria-expanded': String(open), 'aria-label': (open ? 'اقفل ' : 'افتح ') + c.name, 'data-cat-tog': String(c.id),
      onClick: () => { if (st.catOpen.has(c.id)) st.catOpen.delete(c.id); else st.catOpen.add(c.id); R(); } }, h('span', { class: 'chev', 'aria-hidden': 'true' }, '▾'));
    const count = (c) => { const n = opt.counts ? opt.counts(c) : M.sum(c.id).size;
      if (opt.counts) return n == null ? null : h('span', { class: 'cat-count', 'data-cat-count': String(c.id) }, K.n0(n) + ' ' + (opt.unit || 'منتج'));
      return h('button', { type: 'button', class: 'cat-count', 'data-cat-prods': String(c.id), disabled: n ? null : '', 'aria-label': K.n0(n) + ' منتج في ' + c.name + (n ? ' — اعرضهم' : ''), onClick: () => catProducts(c) }, K.n0(n) + ' منتج'); };
    const name = (c, cls) => h('b', { class: cls + (q && hit(c) ? ' cat-hit' : '') }, c.name);
    // owner batch 14 Nov decision 9: a checkbox for the bulk bar, the category's small image and its slug
    const pick = (c) => (C.add && opt.bulk !== false ? h('span', { class: 'cat-cb', 'data-cat-cb': String(c.id) }, K.Checkbox({ label: '', checked: st.catSel.has(c.id), onChange: (v) => { if (v) st.catSel.add(c.id); else st.catSel.delete(c.id); R(); } })) : null);
    const thumb = (c) => (c.image ? h('img', { class: 'cat-thumb', src: safeSrc(c.image), alt: '', loading: 'lazy', 'data-cat-thumb': String(c.id) }) : h('span', { class: 'cat-thumb none', 'aria-hidden': 'true' }, Icon('box', 'sm')));
    const slug = (c) => (c.slug ? h('code', { class: 'cat-slug', dir: 'ltr', 'data-cat-slug': String(c.id) }, c.slug) : null);
    // comments decision 56: the six-dot grip of a category that has siblings — when the mirror keeps the site's order (0108), the
    // member may write categories, and the tree is not narrowed by a search (a parent's children are all there)
    const sortable = C.add && !q && PR().categoriesOrdered && PR().categoriesOrdered();
    const grip = (c, sibs) => (sortable && sibs > 1 ? h('button', { type: 'button', class: 'cat-grip', id: 'cat-grip-' + c.id, 'data-cat-grip': String(c.id), disabled: st.catOrdering ? '' : null, 'aria-label': 'اسحب لترتيب ' + c.name + ' (أو السهم لفوق وتحت)', title: 'اسحب للترتيب' }, Icon('grip', 'sm')) : null);
    // a parent's children: one item each (its row, then its own children under it), so a level is sorted on its own
    const subBox = (parent, list, depth) => {
      const box = h('div', { class: depth === 1 ? 'cat-subs' : 'cat-kids', role: 'list', 'aria-label': 'الأقسام الفرعية في ' + parent.name, 'data-cat-kids': String(parent.id) }, list.map((c) => {
        if (q && !shown.has(c.id)) return null;
        const ch = kids.get(c.id) || []; const open = q ? true : st.catOpen.has(c.id);
        const row = h('div', { class: 'cat-sub lvl-' + Math.min(depth, 3), 'data-cat': String(c.id), 'data-cat-lvl': String(Math.min(depth, 3)), style: '--d:' + Math.min(depth, 4) },
          grip(c, list.length), pick(c), h('span', { class: 'cat-dash', 'aria-hidden': 'true' }, '-'.repeat(Math.min(depth, 3))),
          ch.length ? tog(c, open) : h('span', { class: 'cat-tog sp', 'aria-hidden': 'true' }), thumb(c), name(c, 'cat-name'), slug(c),
          ch.length ? h('span', { class: 't-small help cat-n' }, subsLabel(ch.length)) : null, h('span', { class: 'grow' }), count(c), menuOf(c));
        return h('div', { class: 'cat-item', role: 'listitem', 'data-cat-item': String(c.id) }, row, open && ch.length ? subBox(c, ch, depth + 1) : null);
      }));
      if (sortable && list.length > 1) catSortable(box, parent.id);
      return box;
    };
    const tops = kids.get(root) || [];
    const mains = tops.filter((c) => !q || shown.has(c.id)).map((c) => {
      const ch = kids.get(c.id) || []; const open = q ? true : st.catOpen.has(c.id);
      return h('section', { class: 'cat-main' + (open && ch.length ? ' open' : ''), 'data-cat': String(c.id), 'data-cat-item': String(c.id) },
        h('div', { class: 'cat-main-h' }, grip(c, tops.length), pick(c), ch.length ? tog(c, open) : h('span', { class: 'cat-tog sp', 'aria-hidden': 'true' }), thumb(c), name(c, 'cat-name'), slug(c),
          ch.length ? h('span', { class: 'cat-n' }, subsLabel(ch.length)) : null, h('span', { class: 'grow' }), count(c), menuOf(c)),
        open && ch.length ? subBox(c, ch, 1) : null);
    });
    const mainsBox = mains.length ? h('div', { class: 'cat-mains', 'data-cat-kids': String(root) }, mains) : null;
    if (mainsBox && sortable && mains.length > 1) catSortable(mainsBox, root);
    const search = h('input', { type: 'search', class: 'input', placeholder: 'دوّر على قسم…', 'aria-label': 'دوّر على قسم', value: st.catQ, onInput: (e) => { st.catQ = e.target.value; R(); setTimeout(() => { const i = document.querySelector('[data-cat-q]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); }, 'data-cat-q': '' });
    return [
      h('div', { class: 'cat-bar' }, search, h('span', { class: 'grow' }),
        // the meeting 23 Nov #8: one button that follows the tree — «اقفل الكل» once every branch is open, «افتح الكل» otherwise
        (() => { const br = L.filter((c) => (kids.get(c.id) || []).length); const allOpen = br.length > 0 && br.every((c) => st.catOpen.has(c.id));
          return br.length ? Button({ type: 'text', size: 'sm', label: allOpen ? 'اقفل الكل' : 'افتح الكل', attrs: { 'data-cat-toggle': allOpen ? 'close' : 'open' },
            onClick: () => { if (allOpen) st.catOpen.clear(); else br.forEach((c) => st.catOpen.add(c.id)); R(); } }) : null; })(),
        C.add ? Button({ type: 'primary', size: 'sm', icon: 'plus', label: root ? 'قسم جديد' : 'قسم رئيسي جديد', attrs: { 'data-cat-new': '' }, onClick: () => newCat(root || null) }) : null),
      h('p', { class: 't-small help cat-sum' }, root
        ? 'أقسام «العروض المجمعة» · ' + (tops.length ? subsLabel(tops.length) : 'لسه مفيش أقسام تحته') + (sortable && tops.length > 1 ? ' · اسحب القسم من النقط عشان ترتّبه — الترتيب بيتحفظ على الموقع' : '')
        : 'أقسام الموقع · ' + K.n0(L.length) + ' — ' + K.n0(tops.length) + ' قسم رئيسي' + (sortable ? ' · اسحب القسم من النقط عشان ترتّبه — الترتيب بيتحفظ على الموقع' : '')),
      opt.bulk === false ? null : catBulkBar(M),
      mainsBox || K.Empty(q ? 'مفيش قسم بالاسم ده' : root ? 'مفيش أقسام تحت «العروض المجمعة» لسه' : 'مفيش أقسام لسه',
        q ? 'جرّب كلمة تانية.' : root ? 'اعمل قسم جديد بالزرار اللي فوق — وهيبان هنا وفي خطوة «القسم» في الطقم.' : 'الأقسام بتيجي من الموقع مع المزامنة.'),
      C.add ? null : h('p', { class: 't-small help' }, 'إضافة الأقسام وتعديلها لصلاحية «إضافة منتجات».')];
  }
  // owner batch 14 Nov decision 9: the categories' bulk bar — «تغيير القسم الأب» (category_update parent, one by one) and «حذف» (the
  // ones nothing uses, the deepest first, through category_delete — the server checks again)
  function catBulkBar(M) {
    const ids = [...st.catSel].filter((id) => M.byId.has(id)); if (ids.length !== st.catSel.size) st.catSel = new Set(ids);
    if (!ids.length) return null;
    return h('div', { class: 'bulk-bar cat-bulk', role: 'region', 'aria-label': 'إجراءات على الأقسام المحددة', 'data-cat-bulk-bar': '' }, h('b', null, 'محدد ' + K.n0(ids.length)), h('span', { class: 'grow' }),
      Button({ size: 'sm', label: 'تغيير القسم الأب', attrs: { 'data-cat-bulk-parent': '' }, onClick: () => catBulkParent(ids) }),
      Button({ size: 'sm', type: 'danger', label: 'حذف', attrs: { 'data-cat-bulk-del': '' }, onClick: () => catBulkDelete(ids) }),
      Button({ size: 'sm', type: 'text', label: 'إلغاء التحديد', onClick: () => { st.catSel.clear(); R(); } }));
  }
  function catBulkParent(ids) {
    const M = catModel(); const S0 = window.IBStudio; if (!S0 || !S0.categoryUpdate) { K.toast(MSG.network, 'error'); return; }
    const off = new Set(ids.flatMap((id) => M.subtree(id))); // never under itself or one of its own
    const opts = [{ value: '0', label: '— قسم رئيسي (من غير أب) —' }].concat(M.L.filter((c) => !off.has(c.id)).map((c) => ({ value: String(c.id), label: c.path })));
    K.form({ title: 'تغيير القسم الأب — ' + K.n0(ids.length) + (ids.length === 1 ? ' قسم' : ' أقسام'), values: { p: '0' }, submitLabel: 'انقل',
      note: U.InlineNote({ kind: 'warning', children: 'النقل بيتكتب على ووكومرس نفسه — القسم وترجمته العربي (تحت ترجمة القسم الأب الجديد).' }),
      fields: (f, e, set) => [U.Select({ id: 'cat-new-parent', label: 'القسم الأب الجديد', options: opts, value: f.p, onChange: (v) => set('p', v, true) })],
      submit: (f, m) => { m._busy = true; const parent = Number(f.p) || 0;
        (async () => { let ok = 0; const bad = [];
          for (const id of ids) { const c = M.byId.get(id); if (!c || (c.parentId || 0) === parent) { ok += 1; continue; } const r = await S0.categoryUpdate({ id, parent }); if (r.ok) ok += 1; else bad.push(c.name); }
          m._busy = false; m.close(); st.catSel.clear(); if (parent) st.catOpen.add(parent);
          K.toast(bad.length ? 'اتنقل ' + K.n0(ok) + ' — ماتنقلش: ' + bad.join('، ') : 'اتنقلت الأقسام', bad.length ? 'error' : 'success'); R(); })();
        return false; } });
  }
  function catBulkDelete(ids) {
    const M = catModel(); const S0 = window.IBStudio; if (!S0 || !S0.categoryDelete) { K.toast(MSG.network, 'error'); return; }
    const sel = new Set(ids); const depth = (id) => { let n = 0; let x = M.byId.get(id); const seen = new Set(); while (x && x.parentId && !seen.has(x.id)) { seen.add(x.id); n += 1; x = M.byId.get(x.parentId); } return n; };
    // a category goes when it has no product (in it or under it) and every sub-category under it goes too
    const blocked = ids.filter((id) => M.sum(id).size || (M.kids.get(id) || []).some((k) => !sel.has(k.id)));
    const go = ids.filter((id) => !blocked.includes(id)).sort((a, b) => depth(b) - depth(a));
    if (!go.length) { catBlocked('الأقسام المحددة ماتتحذفش', 'فيها منتجات أو تحتها أقسام فرعية مش محددة — انقل المنتجات واحذف الفرعي الأول.'); return; }
    K.confirm({ title: 'حذف ' + K.n0(go.length) + (go.length === 1 ? ' قسم' : ' أقسام') + ' نهائي؟', text: 'هيتحذفوا من الموقع هما وترجماتهم العربي — ووكومرس مالوش سلة للأقسام.' + (blocked.length ? ' ومش هيتحذف (فيه منتجات أو أقسام تحته): ' + blocked.map((id) => M.byId.get(id).name).join('، ') + '.' : ''), okLabel: 'احذف', okType: 'danger',
      onOk: async () => { let ok = 0; const bad = [];
        for (const id of go) { const c = M.byId.get(id); const r = await S0.categoryDelete(id, c.name); if (r.ok) { ok += 1; st.catSel.delete(id); st.catOpen.delete(id); } else bad.push(c.name); }
        K.toast(bad.length ? 'اتحذف ' + K.n0(ok) + ' — ماتحذفش: ' + bad.join('، ') : 'اتحذفت الأقسام', bad.length ? 'error' : 'success'); R(); } });
  }
  // the slug field of «قسم جديد» / «تعديل» — small English letters, digits and «-»; empty = the site makes one from the name
  const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const slugErr = (v) => { const t = String(v || '').trim(); return !t ? null : t.length > 80 ? 'لحد 80 حرف' : SLUG_RE.test(t) ? null : 'حروف إنجليزي صغيرة وأرقام و«-» بس (من غير مسافات)'; };
  const slugField = (f, e, set, o) => K.field.text('slug', 'الـ Slug (الرابط)', f, e, set, Object.assign({ dir: 'ltr', placeholder: 'desk-lamps', help: 'فاضي = الموقع بيعمله من الاسم الإنجليزي' }, o || {}));
  // B4: a category's image — cut square from the middle, at most 800 px a side, WebP (JPEG where the browser cannot write WebP); the
  // Blob goes to woo-sync (base64, IBStudio), the blob: URL is the popup's preview
  const CAT_IMG_SIDE = 800;
  function squareImage(file) {
    return new Promise((resolve) => {
      if (!file || !/^image\/(png|jpe?g|webp)$/i.test(file.type || '') || file.size > 15 * 1048576) { resolve(null); return; }
      let url = null; try { url = URL.createObjectURL(file); } catch (e) { resolve(null); return; }
      const im = new Image();
      im.onload = () => {
        try {
          const w = im.naturalWidth || im.width, ht = im.naturalHeight || im.height; const s = Math.min(w, ht);
          URL.revokeObjectURL(url); if (!s) { resolve(null); return; }
          const side = Math.min(CAT_IMG_SIDE, s); const cv = document.createElement('canvas'); cv.width = side; cv.height = side;
          const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
          cx.drawImage(im, Math.round((w - s) / 2), Math.round((ht - s) / 2), s, s, 0, 0, side, side);
          const out = (b) => resolve(b ? { blob: b, url: URL.createObjectURL(b) } : null);
          cv.toBlob((b) => (b && b.type === 'image/webp' ? out(b) : cv.toBlob((j) => out(j), 'image/jpeg', 0.88)), 'image/webp', 0.86);
        } catch (e) { resolve(null); }
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      im.src = url;
    });
  }
  // the popup's image: the current one on the site (تعديل) or the square crop picked here; img() / setImg(v) keep the pick.
  // ai (category-ai decision 4): «ولّد بالذكاء الاصطناعي» next to «اختار صورة» — the popup catAiImage, its image taken like a picked file
  function catImageField(img, setImg, cur, ai) {
    const take = (sq) => { const old = img(); if (old) URL.revokeObjectURL(old.url); setImg(sq); };
    const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true', 'data-cat-img': '',
      onChange: async (e) => { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (!file) return;
        const sq = await squareImage(file); if (!sq) { K.toast('الصورة لازم تكون PNG أو JPG أو WebP (لحد 15 ميجا)', 'error'); return; }
        take(sq); } });
    const now = img(); const src = now ? now.url : safeSrc(cur || '');
    const I = window.IBImages; const canAi = !!(ai && I && I.create && I.can && I.can().tool);
    return U.FieldShell({ id: 'cat-img', label: 'صورة القسم (مربعة)', help: 'بتتقص مربعة من النص وبتتحط على القسم في الموقع وعلى ترجمته العربي.' },
      h('div', { class: 'cat-img' }, src ? h('img', { src, alt: '', class: 'cat-img-prev', 'data-cat-img-prev': now ? (now.ai ? 'ai' : 'new') : 'site' }) : h('span', { class: 'cat-img-none' }, 'من غير صورة'),
        input, Button({ size: 'sm', label: src ? 'غيّر الصورة' : 'اختار صورة', attrs: { 'data-cat-img-pick': '' }, onClick: () => input.click() }),
        canAi ? Button({ size: 'sm', icon: 'sparkle', label: 'ولّد بالذكاء الاصطناعي', attrs: { 'data-cat-ai-pick': '' }, onClick: () => catAiImage(ai.hint ? ai.hint() : '', take) }) : null,
        now ? Button({ type: 'text', size: 'sm', label: 'شيل الصورة الجديدة', onClick: () => { URL.revokeObjectURL(now.url); setImg(null); } }) : null));
  }
  /* Safwat 22 Dec (2026-12-22-category-ai.md decision 4 — «اقدر اولد الصورة بال ai ب برومت يطلعلي بوب اب توليد صورة اكتب الوصف و ممكن احط
     صورة مرجعية»): a popup over «قسم جديد» / «تعديل» — the description (required) and a reference photo (optional) → one square image by the
     images tool (IBImages.create, shape 'category': 1080×1080, kept 800×800 WebP in the member's folder like the tool's), its cost said
     before «ولّد الصورة». «استخدم الصورة» hands it to the category's popup like a picked file (squareImage): nothing reaches the site
     before «اعمل القسم» / «احفظ على الموقع». */
  const AI_WHY = { forbidden: 'الصلاحية دي مش عندك', invalid: 'في قيمة مش مقبولة — راجع الوصف أو الصورة', ai_cap: 'سقف صور الذكاء الاصطناعي للشهر ده خلص — الأدمن يقدر يزوّده من «إعدادات الصور»',
    busy: 'الذكاء الاصطناعي مشغول دلوقتي — جرّب كمان شوية', not_configured: 'الذكاء الاصطناعي للصور مش متوصّل', ai_error: 'الذكاء الاصطناعي مارجّعش صورة سليمة — جرّب تاني' };
  function catAiImage(hint, done) {
    const I = window.IBImages; if (!I || !I.create) { K.toast(MSG.network, 'error'); return; }
    const S2 = { prompt: '', photo: null, running: false, result: null, err: '', wait: null };
    // 2026-12-23-ai-models-live.md decision 5 (Safwat — «خليني اختار الموقع و الاداة مش الاداة بس»): the platform, its model and the price
    // before «ولّد» — the one picker (IBModelPick); a reference photo lists the models that take one
    const pick = window.IBModelPick ? window.IBModelPick.image({ id: 'cat-ai', size: '1080x1080', refs: () => (S2.photo ? 1 : 0), needRefs: () => !!S2.photo }) : null;
    const ref = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true', 'data-cat-ai-ref': '',
      onChange: async (e) => { const fl = e.target.files && e.target.files[0]; e.target.value = ''; if (!fl) return;
        const p = await I.photoOf(fl); if (!p) { K.toast('الصورة دي مش مقروءة — جرّب JPG أو PNG أو WebP', 'error'); return; }
        S2.photo = p; draw(); if (pick) pick.again(); } });
    const drop = () => { if (S2.result) { URL.revokeObjectURL(S2.result.url); S2.result = null; } };
    const m = U.Modal({ title: 'صورة القسم بالذكاء الاصطناعي', body: [], footer: [], onClose: () => { drop(); S2.wait = null; },
      canClose: () => { if (S2.running) { K.toast('استنى الصورة تخلص', ''); return false; } return true; } });
    m.el.setAttribute('data-cat-ai', '');
    async function shown(r) {
      if (r.ok && r.result === 'ok' && r.paths.length) {
        const d = await I.download(r.bucket || I.TOOL_BUCKET, r.paths[0]);
        if (d.ok && d.blob) return { blob: d.blob, url: URL.createObjectURL(d.blob) };
        S2.err = 'الصورة اتعملت بس ماقدرناش نجيبها — جرّب تاني'; return null;
      }
      S2.err = !r.ok ? (I.why(r) || AI_WHY[r.reason] || MSG.network) : r.result === 'refused' ? 'الذكاء الاصطناعي رفض الطلب ده — غيّر الوصف أو الصورة وجرّب تاني' : AI_WHY.ai_error;
      return null;
    }
    // a platform that had not finished within the request: asked again every 10 s for a minute and a half, then «هات الصورة» by hand
    async function follow(runId) {
      const w = { runId }; S2.wait = w; draw();
      const r = await window.IBModelPick.follow(runId, { frame: I.SQUARE, alive: () => S2.wait === w && m.el.isConnected });
      if (S2.wait !== w || !m.el.isConnected) return;
      if (r && r.ok && r.result === 'pending') { w.manual = true; draw(); return; }
      S2.wait = null; const res = await shown(r); if (!m.el.isConnected) { if (res) URL.revokeObjectURL(res.url); return; } S2.result = res; draw();
    }
    async function fetchNow() {
      const w = S2.wait; if (!w) return; S2.running = true; draw();
      const r = await I.fetchRun(w.runId, I.SQUARE); S2.running = false;
      if (r.ok && r.result === 'pending') { draw(); return; }
      S2.wait = null; const res = await shown(r); if (!m.el.isConnected) { if (res) URL.revokeObjectURL(res.url); return; } S2.result = res; draw();
    }
    async function run() {
      if (S2.running) return;
      const prompt = S2.prompt.trim();
      if (!prompt) { S2.err = 'اكتب وصف الصورة'; draw(); const t = m.el.querySelector('#cat-ai-prompt'); if (t) t.focus(); return; }
      const v = pick && pick.value(); const no = pick ? pick.why() : null;
      if (no) { S2.err = no; draw(); return; }
      S2.running = true; S2.err = ''; S2.wait = null; drop(); draw();
      const r = await I.create({ source: S2.photo ? 'image' : 'text', shape: 'category', prompt, size: '1080x1080', count: 1, tool: v ? v.tool : undefined, model: v ? v.model : undefined, image: S2.photo || null });
      S2.running = false;
      if (r.ok && r.result === 'pending' && r.runId) { if (m.el.isConnected) follow(r.runId); return; }
      const res = await shown(r);
      if (!m.el.isConnected) { if (res) URL.revokeObjectURL(res.url); return; }
      S2.result = res; draw();
    }
    async function use() {
      const res = S2.result; if (!res) return;
      const sq = await squareImage(res.blob);
      if (!sq) { K.toast('ماقدرناش نجهّز الصورة — جرّب تاني', 'error'); return; }
      sq.ai = true; done(sq); m.close();
    }
    function draw() {
      m.setBody(...[
        U.Textarea({ id: 'cat-ai-prompt', label: 'وصف الصورة', required: true, value: S2.prompt, rows: 3, error: S2.err && !S2.prompt.trim() ? S2.err : null,
          placeholder: 'مثال: ' + (hint ? hint + ' — ' : '') + 'أباجورات خوص بيج على ترابيزة خشب جنب شباك، نور دافي وخلفية فاتحة', onInput: (v) => { S2.prompt = v; } }),
        U.FieldShell({ id: 'cat-ai-refbox', label: 'صورة مرجعية (اختياري)', help: 'لو عايز الصورة لمنتج معيّن — الذكاء الاصطناعي بياخد المنتج من الصورة دي زي ما هو' },
          h('div', { class: 'cat-img' }, S2.photo ? h('img', { src: S2.photo.preview, alt: '', class: 'cat-img-prev', 'data-cat-ai-ref-prev': '' }) : h('span', { class: 'cat-img-none' }, 'من غير صورة مرجعية'),
            ref, Button({ size: 'sm', label: S2.photo ? 'غيّر الصورة' : 'ارفع صورة', attrs: { 'data-cat-ai-ref-pick': '' }, onClick: () => ref.click() }),
            S2.photo ? Button({ type: 'text', size: 'sm', label: 'شيلها', onClick: () => { S2.photo = null; draw(); if (pick) pick.again(); } }) : null)),
        pick ? pick.el : null,
        S2.running ? U.InlineNote({ children: S2.wait ? 'بنجيب الصورة…' : 'بنولّد الصورة… دي بتاخد دقيقة تقريبًا' }) : null,
        S2.wait && !S2.running ? (() => { const n = U.InlineNote({ children: S2.wait.manual ? 'الصورة لسه بتتعمل على المنصة — دوس «هات الصورة» كمان شوية' : 'الصورة لسه بتتعمل على المنصة — بنجيبها أول ما تخلص…' }); n.setAttribute('data-cat-ai-wait', ''); return n; })() : null,
        S2.err && S2.prompt.trim() ? U.InlineNote({ kind: 'error', children: S2.err }) : null,
        S2.result ? h('div', { class: 'cat-ai-out' }, h('img', { src: S2.result.url, alt: 'الصورة اللي اتولدت', 'data-cat-ai-prev': '' })) : null].filter(Boolean));
      m.setFooter(...[Button({ label: 'إلغاء', onClick: () => { if (!S2.running) m.close(); } }),
        S2.wait && S2.wait.manual ? Button({ label: 'هات الصورة', disabled: S2.running, attrs: { 'data-cat-ai-fetch': '' }, onClick: fetchNow }) : null,
        S2.result ? Button({ label: 'ولّد تاني', disabled: S2.running, attrs: { 'data-cat-ai-again': '' }, onClick: run }) : null,
        S2.result ? Button({ type: 'primary', label: 'استخدم الصورة', attrs: { 'data-cat-ai-use': '' }, onClick: use })
          : Button({ type: 'primary', icon: 'sparkle', label: S2.running ? 'بنولّد…' : 'ولّد الصورة', disabled: S2.running || !!S2.wait, attrs: { 'data-cat-ai-go': '' }, onClick: run })].filter(Boolean));
    }
    draw();
    setTimeout(() => { const t = m.el.querySelector('#cat-ai-prompt'); if (t && m.el.isConnected) t.focus(); });
  }
  const catNameErr = (v, need) => (!String(v || '').trim() ? (need ? 'اكتب الاسم' : null) : /[<>%]/.test(v) ? 'من غير < > %' : String(v).trim().length > 80 ? 'لحد 80 حرف' : null);
  const catFail = (r) => (r.reason === 'push_disabled' ? 'الكتابة على الموقع متقفلة' : r.reason === 'forbidden' ? 'الصلاحية دي مش عندك' : r.reason === 'media_refused' ? 'الموقع مارضيش ياخد الصورة' : r.reason === 'missing' ? 'القسم ده مش موجود على الموقع' : MSG.network);
  /* Safwat 22 Dec (2026-12-22-category-ai.md decision 3 — «لما اكتب الاسم بالانجليزي او بالعربي اللغة التانية تترجم و لو حبيت اغيرها تتغير
     عادي وال slug يتكتب لوحده»): in «قسم جديد» the other name is filled by the AI (IBAI.categoryName — the light model) after a pause in the
     typing or on leaving the box — only while that box is empty or still holds the last translation (a name the member wrote stays his;
     emptying a name takes the one made from it away too); the slug follows the English name (a free one when the mirror has it) until he
     writes his own. «تعديل» has none of it (decision 2: a category's names and link never change by themselves). */
  const CAT_TR_WAIT = 900;
  // the slug WordPress makes of an English name (accents out, small letters, digits and «-»); '' when no Latin letter or digit is left
  const slugOfName = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
  // a slug no category of the mirror has: the name's own, else «-2», «-3» … after it
  const freeSlug = (base, L) => { if (!base) return ''; const used = new Set(L.map((c) => c.slug)); if (!used.has(base)) return base; for (let n = 2; n < 100; n += 1) { const x = base.slice(0, 76).replace(/-+$/, '') + '-' + n; if (!used.has(x)) return x; } return base; };
  const TR_WHY = { forbidden: 'الترجمة بالذكاء الاصطناعي مش متاحة ليك — اكتب الاسم بإيدك', not_configured: 'الذكاء الاصطناعي مش متوصّل — اكتب الاسم بإيدك', ai_cap: 'سقف الذكاء الاصطناعي للشهر ده خلص — اكتب الاسم بإيدك' };
  function catNamer(L, parentPath, lockSlug) {
    const auto = { en: false, ar: false }; const asked = { en: '', ar: '' }; let slugHand = !!lockSlug; let off = ''; let t = 0; let tFrom = ''; let ctl = null; let note = ''; let host = null; let F = null; let SET = null;
    const other = (k) => (k === 'en' ? 'ar' : 'en');
    const put = (k, v) => { SET(k, v); const n = host && host.querySelector('#' + k); if (n && n.value !== v) n.value = v; };
    const say = (txt) => { note = txt; const n = host && host.querySelector('[data-cat-tr]'); if (n) n.textContent = txt; };
    const slug = () => { if (!slugHand) put('slug', freeSlug(slugOfName(F.en), L)); };
    async function ask(from) {
      clearTimeout(t); t = 0; tFrom = '';
      const to = other(from); const text = String(F[from] || '').trim();
      if (off || !text || text === asked[from] || (String(F[to] || '').trim() && !auto[to])) return;
      if (ctl) ctl.abort(); const mine = (ctl = new AbortController()); asked[from] = text;
      say(to === 'ar' ? 'بنترجم الاسم للعربي…' : 'بنترجم الاسم للإنجليزي…');
      const r = await window.IBAI.categoryName(text, from, parentPath, mine.signal);
      if (mine !== ctl) return; ctl = null;
      if (String(F[from] || '').trim() !== text) { asked[from] = ''; return; } // typed on since: the next ask is on its way
      if (!r.ok) { asked[from] = ''; if (TR_WHY[r.reason]) off = r.reason; say(r.reason === 'cancelled' ? '' : TR_WHY[r.reason] || 'الترجمة ماشتغلتش — اكتب الاسم بإيدك، أو كمّل كتابة وهنجرّب تاني'); return; }
      if (!r.name || (String(F[to] || '').trim() && !auto[to])) { say(''); return; }
      put(to, r.name); auto[to] = true; if (to === 'en') slug();
      say('«' + (to === 'ar' ? 'الاسم بالعربي' : 'الاسم بالإنجليزي') + '» اتكتب بالترجمة — عدّله لو حابب.');
    }
    const typed = (k, v) => {
      SET(k, v); auto[k] = false; const to = other(k);
      if (!String(v).trim()) { asked[k] = ''; clearTimeout(t); t = 0; if (ctl) { ctl.abort(); ctl = null; } if (auto[to]) { put(to, ''); auto[to] = false; if (to === 'en') slug(); } say(''); }
      if (k === 'en') slug();
      if (String(v).trim()) { clearTimeout(t); tFrom = k; t = setTimeout(() => ask(k), CAT_TR_WAIT); }
    };
    return {
      // the form's names (the namer on their input), its line, and the slug that follows the English name
      fields: (f, e, set) => { F = f; SET = set; return [
        K.two(K.field.text('en', 'اسم القسم بالإنجليزي', f, e, set, { required: true, onInput: (v) => typed('en', v) }), K.field.text('ar', 'اسم القسم بالعربي', f, e, set, { required: true, onInput: (v) => typed('ar', v) })),
        h('p', { class: 't-small help cat-tr', 'data-cat-tr': '', 'aria-live': 'polite', style: 'margin:0' }, note),
        lockSlug ? slugField(f, e, set, { disabled: true, help: lockSlug })
          : K.field.text('slug', 'الـ Slug (الرابط)', f, e, set, { dir: 'ltr', placeholder: 'desk-lamps', help: 'بيتكتب لوحده من الاسم الإنجليزي — ونفسه للنسخة العربي', onInput: (v) => { set('slug', v); slugHand = !!String(v).trim(); } })]; },
      // the popup (its inputs are updated in place — no redraw under the member's typing); leaving a name box asks at once
      bind: (m) => { host = m.el; m.el.addEventListener('focusout', (e) => { const id = e.target && e.target.id; if (t && id === tFrom) ask(id); }); },
      // the slug sent: his, else the one made of the English name (the server sends the English term's own to the Arabic too)
      slugOf: (f) => String(f.slug || '').trim() || freeSlug(slugOfName(f.en), L) || null,
      stop: () => { clearTimeout(t); t = 0; if (ctl) { ctl.abort(); ctl = null; } off = 'closed'; },
    };
  }
  // B5: `o.values` fills the form before it opens (the bundles page's «اعمل القسم الرئيسي» comes with its two names and `bundles`
  // already written, and the member presses), `o.title` names it, `o.lockSlug` keeps its slug as it is and says why, and `o.after(r)` runs
  // before the redraw with what was made (the bundle's step picks its new category).
  function newCat(parentId, o) {
    const opt = o || {};
    const L = PR().categories(); const parent = parentId ? L.find((c) => c.id === Number(parentId)) || null : null;
    let img = null;
    // category-ai decision 3: the names translated and the slug made by themselves (no IBAI = the two boxes as before)
    const N = window.IBAI && window.IBAI.categoryName ? catNamer(L, parent ? catName(parent.path) : '', opt.lockSlug) : null;
    const form = K.form({ title: opt.title || (parent ? 'قسم فرعي جديد' : 'قسم رئيسي جديد'), submitLabel: opt.submitLabel || 'اعمل القسم',
      values: Object.assign({ en: '', ar: '', slug: '' }, opt.values || {}),
      onClose: () => { if (img) URL.revokeObjectURL(img.url); if (N) N.stop(); },
      note: U.InlineNote({ kind: 'warning', children: 'القسم بيتعمل على ووكومرس نفسه بالإنجليزي وترجمته العربي' + (parent ? ' تحت ترجمة القسم الأب' : '') + '.' + (N ? ' تكفي كتابة الاسم بلغة واحدة — التانية بتتكتب لوحدها بالذكاء الاصطناعي وتقدر تعدّلها.' : '') }),
      fields: (f, e, set, draw) => [parent ? h('p', { class: 't-small cat-parent', 'data-cat-parent': '' }, 'تحت: ', h('b', null, parent.path)) : null,
        ...(N ? N.fields(f, e, set) : [K.two(K.field.text('en', 'اسم القسم بالإنجليزي', f, e, set, { required: true }), K.field.text('ar', 'اسم القسم بالعربي', f, e, set, { required: true })), slugField(f, e, set, opt.lockSlug ? { disabled: true, help: opt.lockSlug } : null)]),
        catImageField(() => img, (v) => { img = v; draw(); }, null, { hint: () => String(f.en || f.ar || '').trim() })],
      validate: (f) => { const e = {}; const en = catNameErr(f.en, true); const ar = catNameErr(f.ar, true); if (en) e.en = en; if (ar) e.ar = ar; const sl = slugErr(f.slug); if (sl) e.slug = sl;
        else if (f.slug && L.some((c) => c.slug === String(f.slug).trim())) e.slug = 'الـ Slug ده مستخدم في قسم تاني';
        const dup = L.find((c) => String(c.parentId || '') === String(parentId || '') && c.name.trim().toLowerCase() === String(f.en).trim().toLowerCase()); if (!e.en && dup) e.en = 'في قسم بنفس الاسم هنا'; return e; },
      submit: (f, m) => { const S0 = window.IBStudio; if (!S0 || !S0.createCategory) { K.toast(MSG.network, 'error'); return false; }
        m._busy = true;
        S0.createCategory({ name_en: f.en.trim(), name_ar: f.ar.trim(), parent: parentId ? Number(parentId) : 0, slug: N ? N.slugOf(f) : String(f.slug || '').trim() || null, image: img ? img.blob : null }).then((r) => { m._busy = false;
          // decision 1: the Arabic translation takes the English slug — said when the site kept another one for it
          const slugNote = r.ok && r.arId && r.arSlug === 'different' ? ' — بس الموقع إدّى النسخة العربي Slug تاني' : '';
          if (r.ok) { m.close(); if (parentId) st.catOpen.add(Number(parentId)); K.toast('اتعمل القسم «' + f.en.trim() + '» على الموقع' + (r.arId ? slugNote : ' — من غير الترجمة العربي (ضيفها من «تعديل»)'), r.arId && !slugNote ? 'success' : 'error');
            if (opt.after) opt.after(r); R(); }
          else K.toast('القسم ماتعملش — ' + catFail(r), 'error'); });
        return false; } });
    if (N) N.bind(form);
  }
  /* The assistant's category plan (the owner 15 Nov — 2026-11-15-assistant-categories.md: «اعملي القسم كذا انجليزي و عربي و جواه قسم فرعي
     كذا و كذا … يبني levels الاقسام الفرعية علي حسب شرحي بس يوريني قبل ما يطبق عشان ممكن اعدل وراه و بعدين اعمل نشر»): the assistant's
     plan_categories hands an outline (PD.planOutline) and this popup is the review — every row's two names edited, a row (and what is
     under it) taken out, a sub-category or a main one added, the whole tree put under a category of the site. Nothing is written until
     «نشر على الموقع»: then the rows are created in order through the same category_create as «قسم رئيسي جديد» (a parent always before
     its children, each child under the id the site gave its parent). A row whose English name is already on the site under the same
     parent is used as it is; a failure stops there and «كمّل النشر» goes on from it without making anything twice. */
  function planCategories(input) {
    const C = can(); if (!C.add) return 'forbidden';
    const S0 = window.IBStudio; if (!S0 || !S0.createCategory) return 'unready';
    const src = PD.planOutline(input && input.items); let seq = 0; let running = false; let focusK = null; let redraw = null; let closed = false;
    const rows = src.map((x) => ({ k: 'c' + (++seq), level: x.level, id: null, err: '', noAr: false }));
    const values = { under: '0' }; rows.forEach((r, i) => { values['en_' + r.k] = src[i].en; values['ar_' + r.k] = src[i].ar; });
    const cats = () => PR().categories().map((c) => ({ id: c.id, name: catName(c.name), parentId: c.parentId, path: catName(c.path) }));
    const wanted = String((input && input.under) || '').trim(); const wk = wanted.toLowerCase();
    const hitUnder = wanted ? cats().find((c) => c.name.trim().toLowerCase() === wk || c.path.trim().toLowerCase() === wk) : null;
    if (hitUnder) values.under = String(hitUnder.id);
    const named = (f) => rows.map((r) => ({ level: r.level, en: f['en_' + r.k] || '', id: r.id }));
    const resolve = (f) => PD.planResolve(named(f), cats(), Number(f.under) || 0);
    const made = () => rows.filter((r) => r.id && !r.was).length;
    let refs = []; let sumEl = null;
    // the row's state as it is typed (no redraw — the focus stays): «موجود على الموقع» / the failure / nothing for a new one
    const tagOf = (r, x) => (r.id && !r.was ? K.Tag('success', 'اتعمل', 'check') : r.err ? K.Tag('error', r.err) : (r.was || x.existing) ? K.Tag('info', 'موجود على الموقع') : null);
    const sumText = (f) => { const X = resolve(f); let fresh = 0, mains = 0, there = 0;
      rows.forEach((r, i) => { if (r.id && !r.was) return; if (r.was || X[i].existing) { there += 1; return; } fresh += 1; if (X[i].parent < 0 && !(Number(f.under) || 0)) mains += 1; });
      const done = made();
      return (fresh ? 'هيتعمل ' + K.n0(fresh) + (fresh > 2 && fresh < 11 ? ' أقسام' : ' قسم') + ' على الموقع (' + K.n0(mains) + ' رئيسي · ' + K.n0(fresh - mains) + ' فرعي)' : 'مفيش قسم جديد يتعمل')
        + (fresh && rows.some((r) => r.img && !r.id) ? ' · ' + K.n0(rows.filter((r) => r.img && !r.id).length) + ' بصورة' : '') + (there ? ' · ' + K.n0(there) + ' موجود قبل كده وهيتساب زي ما هو' : '') + (done ? ' · اتعمل ' + K.n0(done) : ''); };
    const refresh = (f) => { const X = resolve(f); refs.forEach((ref, i) => { const r = rows[i]; if (!ref || !r) return; const t = tagOf(r, X[i]); ref.tag.replaceChildren(...(t ? [t] : [])); ref.row.classList.toggle('exists', !r.id && !!X[i].existing); }); if (sumEl) sumEl.textContent = sumText(f); };
    const addRow = (f, at, level, draw) => { const r = { k: 'c' + (++seq), level, id: null, err: '', noAr: false }; rows.splice(at, 0, r); f['en_' + r.k] = ''; f['ar_' + r.k] = ''; focusK = r.k; draw(); };
    K.form({ title: 'مراجعة الأقسام', wide: 'mid', cancelLabel: 'إغلاق', values, onClose: () => { closed = true; rows.forEach((r) => { if (r.img) URL.revokeObjectURL(r.img.url); }); },
      submitLabel: () => (running ? 'بننشر…' : made() ? 'كمّل النشر' : 'نشر على الموقع'),
      note: U.InlineNote({ kind: 'warning', children: 'راجع الأسامي وعدّل اللي عايزه. الأقسام بتتعمل على ووكومرس نفسه بالإنجليزي وترجمتها العربي — القسم الرئيسي الأول وبعده اللي تحته — ومفيش حاجة هتتعمل قبل ما تضغط «نشر على الموقع».' }),
      fields: (f, e, set, draw) => {
        redraw = draw; const X = resolve(f); const L = cats(); const locked = running || rows.some((r) => r.id);
        const inp = (r, key, lab, i, dir) => { const id = key + '_' + r.k; const off = running || !!r.id || (key === 'ar' && !r.id && !!X[i].existing);
          return h('span', { class: 'cp-cell' }, h('input', { type: 'text', class: 'input' + (e[id] ? ' err' : ''), id, dir: dir || null, value: f[id] || '', maxlength: '80', disabled: off ? '' : null, placeholder: lab, 'aria-label': lab + ' — القسم ' + K.n0(i + 1),
            'aria-invalid': e[id] ? 'true' : null, 'data-cp': key + ':' + (i + 1), onInput: (ev) => { r.err = ''; set(id, ev.target.value); refresh(f); } }), e[id] ? h('span', { class: 't-small err-text', 'data-cp-err': key + ':' + (i + 1) }, e[id]) : null); };
        // the owner 16 Nov («يضيفلي ف البوب اب اني ارفع صور الاقسام بشكل احترافي و منظم»): a square picture per category — click or drop a
        // file, it is cropped square from the middle (the categories tab's own rule) and goes up with the category; × takes it back off
        const pic = (r, i) => { const off = running || !!r.id || !!X[i].existing; const name = (f['en_' + r.k] || f['ar_' + r.k] || 'القسم ' + K.n0(i + 1)).trim();
          const take = async (file) => { if (!file) return; const sq = await squareImage(file); if (!sq) { K.toast('الصورة لازم تكون PNG أو JPG أو WebP (لحد 15 ميجا)', 'error'); return; } if (r.img) URL.revokeObjectURL(r.img.url); r.img = sq; draw(); };
          const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true', 'data-cp-img-input': String(i + 1), onChange: (ev) => { const fl = ev.target.files && ev.target.files[0]; ev.target.value = ''; take(fl); } });
          const box = h('button', { type: 'button', class: 'cp-img' + (r.img ? ' has' : ''), disabled: off ? '' : null, 'data-cp-img': String(i + 1), 'aria-label': (r.img ? 'غيّر صورة «' : 'ارفع صورة «') + name + '»', title: off ? (r.id ? 'القسم اتعمل — الصورة من «تعديل» في تاب الأقسام' : 'القسم موجود على الموقع') : r.img ? 'غيّر الصورة' : 'ارفع صورة (مربعة)', onClick: () => input.click() },
            r.img ? h('img', { src: r.img.url, alt: '' }) : h('span', { class: 'cp-img-0' }, U.Icon('image', 'sm'), h('small', null, 'صورة')));
          if (!off) { box.addEventListener('dragover', (ev) => { ev.preventDefault(); box.classList.add('drop'); }); box.addEventListener('dragleave', () => box.classList.remove('drop'));
            box.addEventListener('drop', (ev) => { ev.preventDefault(); box.classList.remove('drop'); take(ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]); }); }
          return h('span', { class: 'cp-pic' }, box, input, r.img && !off ? h('button', { type: 'button', class: 'cp-img-x', 'aria-label': 'شيل صورة «' + name + '»', 'data-cp-img-x': String(i + 1), onClick: () => { URL.revokeObjectURL(r.img.url); r.img = null; draw(); } }, U.Icon('close', 'sm')) : null); };
        refs = [];
        const list = rows.map((r, i) => {
          const tag = h('span', { class: 'cp-tag', 'data-cp-tag': String(i + 1) }, tagOf(r, X[i]));
          const name = (f['en_' + r.k] || f['ar_' + r.k] || 'القسم ' + K.n0(i + 1)).trim();
          const can2 = !running && r.level < PD.PLAN_DEPTH && rows.length < PD.PLAN_MAX;
          const row = h('div', { class: 'cp-row lvl-' + Math.min(r.level - 1, 3) + (r.id && !r.was ? ' done' : '') + (!r.id && X[i].existing ? ' exists' : ''), role: 'listitem', 'data-cp-row': String(i + 1), 'data-cp-level': String(r.level), style: '--d:' + (r.level - 1) },
            h('span', { class: 'cp-dash', 'aria-hidden': 'true' }, r.level > 1 ? '-'.repeat(r.level - 1) : ''), pic(r, i),
            inp(r, 'en', 'الاسم بالإنجليزي', i, 'ltr'), inp(r, 'ar', 'الاسم بالعربي', i), h('span', { class: 'cp-acts' },
            can2 ? U.IconButton({ icon: 'plus', label: 'قسم فرعي تحت «' + name + '»', attrs: { 'data-cp-sub': String(i + 1) }, onClick: () => addRow(f, PD.planEnd(rows, i), r.level + 1, draw) }) : null,
            !running && !r.id ? U.IconButton({ icon: 'trash', label: 'شيل «' + name + '»' + (PD.planEnd(rows, i) - i > 1 ? ' واللي تحته' : ''), attrs: { 'data-cp-del': String(i + 1) },
              onClick: () => { const end = PD.planEnd(rows, i); if (rows.slice(i, end).some((x) => x.id)) { K.toast('في أقسام تحته اتعملت على الموقع — امسحها من تاب «الأقسام»', 'error'); return; } rows.splice(i, end - i).forEach((x) => { delete f['en_' + x.k]; delete f['ar_' + x.k]; delete e['en_' + x.k]; delete e['ar_' + x.k]; }); draw(); } }) : null), tag);
          refs.push({ row, tag }); return row;
        });
        sumEl = h('p', { class: 't-small help cp-sum', 'data-cp-sum': '' }, sumText(f));
        const under = L.find((c) => String(c.id) === String(f.under)) || null;
        if (focusK) { const k = focusK; focusK = null; setTimeout(() => { const el = document.getElementById('en_' + k); if (el) el.focus(); }, 0); }
        return [
          wanted && !hitUnder ? U.InlineNote({ kind: 'error', children: 'مالقيناش قسم باسم «' + wanted + '» على الموقع — اختار مكان الأقسام من القايمة، أو سيبها أقسام رئيسية جديدة.' }) : null,
          U.Select({ id: 'cp-under', label: 'مكان الأقسام', options: [{ value: '0', label: 'أقسام رئيسية جديدة (من غير أب)' }].concat(L.map((c) => ({ value: String(c.id), label: 'تحت: ' + c.path }))), value: String(f.under || '0'), disabled: locked,
            help: locked && !running ? 'المكان اتثبّت — في أقسام اتعملت.' : null, onChange: (v) => set('under', v, true) }),
          h('div', { class: 'cp-head', 'aria-hidden': 'true' }, h('span', { class: 'cp-dash' }), h('span', { class: 'cp-pic' }, 'الصورة'), h('span', { class: 'cp-cell' }, 'الاسم بالإنجليزي'), h('span', { class: 'cp-cell' }, 'الاسم بالعربي'), h('span', { class: 'cp-acts' })),
          rows.length ? h('div', { class: 'cp-list', role: 'list', 'aria-label': 'الأقسام اللي هتتعمل', 'data-cat-plan': '' }, list) : K.Empty('مفيش أقسام في المراجعة', 'ضيف قسم من الزرار اللي تحت.'),
          e._ ? h('p', { class: 't-small err-text', 'data-cp-err': 'all', role: 'alert' }, e._) : null,
          h('div', { class: 'cp-foot' }, !running && rows.length < PD.PLAN_MAX ? Button({ size: 'sm', icon: 'plus', label: under ? 'قسم تحت «' + under.name + '»' : 'قسم رئيسي', attrs: { 'data-cp-main': '' }, onClick: () => addRow(f, rows.length, 1, draw) }) : null, sumEl)];
      },
      validate: (f) => { const e = {}; const X = resolve(f); let fresh = 0;
        if (!rows.length) { e._ = 'ضيف قسم واحد على الأقل.'; return e; }
        rows.forEach((r, i) => { if (r.id) return; const x = X[i];
          if (x.existing) { if (x.dup) e['en_' + r.k] = 'الاسم ده مكتوب مرتين هنا'; return; }
          fresh += 1; const en = catNameErr(f['en_' + r.k], true); const ar = catNameErr(f['ar_' + r.k], true);
          if (en) e['en_' + r.k] = en; else if (x.dup) e['en_' + r.k] = 'الاسم ده مكتوب مرتين هنا'; if (ar) e['ar_' + r.k] = ar; });
        if (!fresh && !Object.keys(e).length) e._ = 'مفيش قسم جديد يتعمل — كل الأقسام دي موجودة على الموقع.';
        return e; },
      submit: (f, m) => {
        if (running) return false; running = true; m._busy = true; rows.forEach((r) => { r.err = ''; });
        const pill = K.busy('بنعمل الأقسام على الموقع…'); const show = () => { if (!closed && redraw) redraw(); };
        show();
        (async () => { let stop = null; let n = 0; const total = rows.filter((r) => !r.id).length;
          for (let i = 0; i < rows.length; i += 1) {
            if (closed) break; // the review was closed while it ran: what was made stays, nothing more is made
            const r = rows[i]; if (r.id) continue; const x = resolve(f)[i];
            if (x.existing) { r.id = x.existing; r.was = true; continue; }
            if (x.parentId == null) { r.err = 'القسم اللي فوقه ماتعملش'; stop = r; break; }
            n += 1; const en = String(f['en_' + r.k]).trim(); pill.set('بنعمل «' + en + '» — ' + K.n0(n) + ' من ' + K.n0(total));
            let res; try { res = await S0.createCategory({ name_en: en, name_ar: String(f['ar_' + r.k]).trim(), parent: x.parentId || 0, slug: null, image: r.img ? r.img.blob : null }); } catch (er) { res = { ok: false, reason: 'network' }; }
            if (!res || !res.ok) { r.err = catFail(res || {}); stop = r; break; }
            r.id = res.id; r.noAr = !res.arId; if (x.parentId) st.catOpen.add(x.parentId); show();
          }
          running = false; m._busy = false; const done = made();
          if (stop) { pill.fail('وقفنا عند «' + (String(f['en_' + stop.k] || '').trim() || 'قسم') + '» — ' + stop.err + (done ? ' (اتعمل ' + K.n0(done) + ')' : '')); show(); R(); return; }
          if (closed && rows.some((r) => !r.id)) { pill.done('المراجعة اتقفلت — اتعمل ' + K.n0(done) + ' والباقي ماتعملش', 'warning'); R(); return; }
          const noAr = rows.filter((r) => r.noAr).map((r) => String(f['en_' + r.k]).trim());
          pill.done(done ? 'اتعمل ' + K.n0(done) + (done > 2 && done < 11 ? ' أقسام' : ' قسم') + ' على الموقع' + (noAr.length ? ' — من غير الترجمة العربي: ' + noAr.join('، ') + ' (ضيفها من «تعديل»)' : '') : 'الأقسام دي موجودة على الموقع', noAr.length ? 'warning' : 'success');
          rows.forEach((r) => { if (r.id) st.catOpen.add(r.id); }); const u = Number(f.under) || 0; if (u) st.catOpen.add(u);
          m.close(); R(); })();
        return false; } });
    return true;
  }
  // the assistant's link: the «الأقسام» tab opens under the review, and the review waits for the site's categories (the names it matches)
  async function openPlan(input) {
    if (!can().add) return 'forbidden';
    if (!PR()) return 'unready'; PR().ensure();
    if (location.hash.slice(1) !== 'products-cats') location.hash = 'products-cats';
    for (let i = 0; i < 80 && PR().state() !== 'ready'; i += 1) { if (PR().state() === 'error') return 'unready'; await new Promise((r) => setTimeout(r, 100)); }
    if (PR().state() !== 'ready') return 'unready';
    return planCategories(input);
  }
  async function editCat(c) {
    const S0 = window.IBStudio; if (!S0 || !S0.categoryGet) { K.toast(MSG.network, 'error'); return; }
    if (st.busy) { K.toast(MSG.busy, 'error'); return; }
    st.busy = true; let r; try { r = await S0.categoryGet(c.id); } finally { st.busy = false; }
    if (!r.ok) { K.toast(r.reason === 'missing' ? 'القسم ده مش موجود على الموقع — هيتشال مع المزامنة الجاية' : 'ماقدرناش نجيب القسم — ' + catFail(r), 'error'); return; }
    const cur = r.category || {}; const ar = r.ar || null; const en0 = catName(cur.name || c.name); const ar0 = ar ? catName(ar.name) : '';
    const siblings = PR().categories().filter((x) => x.id !== c.id && String(x.parentId || '') === String(c.parentId || ''));
    let img = null;
    const slug0 = c.slug || '';
    K.form({ title: 'تعديل القسم «' + c.name + '»', submitLabel: 'احفظ على الموقع', values: { en: en0, ar: ar0, slug: slug0 },
      onClose: () => { if (img) URL.revokeObjectURL(img.url); },
      note: U.InlineNote({ kind: 'warning', children: 'التعديل بيتكتب على ووكومرس نفسه — القسم وترجمته العربي.' + (ar ? '' : ' القسم ده مالوش ترجمة عربي لسه: اكتب الاسم العربي وهتتعمل.') }),
      fields: (f, e, set, draw) => [K.two(K.field.text('en', 'اسم القسم بالإنجليزي', f, e, set, { required: true }), K.field.text('ar', 'اسم القسم بالعربي', f, e, set, { required: !!ar })),
        slugField(f, e, set, c.slug === 'bundles' ? { disabled: true, help: 'الـ Slug «bundles» ثابت — صفحة العروض المجمعة على الموقع بتتقري بيه' } : null), // B5: §3.3
        catImageField(() => img, (v) => { img = v; draw(); }, cur.image || null, { hint: () => String(f.en || f.ar || '').trim() }), // category-ai decision 2: the AI image only
        cur.count != null ? h('p', { class: 't-small help', style: 'margin:0' }, 'على الموقع: ' + K.n0(cur.count) + ' منتج منشور في القسم ده.') : null],
      validate: (f) => { const e = {}; const en = catNameErr(f.en, true); const a = catNameErr(f.ar, !!ar); if (en) e.en = en; if (a) e.ar = a; const sl = slugErr(f.slug); if (sl) e.slug = sl;
        else if (f.slug && String(f.slug).trim() !== slug0 && PR().categories().some((x) => x.id !== c.id && x.slug === String(f.slug).trim())) e.slug = 'الـ Slug ده مستخدم في قسم تاني';
        if (!e.en && siblings.some((x) => x.name.trim().toLowerCase() === String(f.en).trim().toLowerCase())) e.en = 'في قسم بنفس الاسم هنا'; return e; },
      submit: (f, m) => {
        const nameEn = f.en.trim() !== en0 ? f.en.trim() : null; const nameAr = f.ar.trim() && f.ar.trim() !== ar0 ? f.ar.trim() : null; const slugNew = String(f.slug || '').trim() && String(f.slug).trim() !== slug0 ? String(f.slug).trim() : null;
        if (!nameEn && !nameAr && !img && !slugNew) { K.toast('مفيش حاجة اتغيرت', ''); return true; }
        m._busy = true;
        S0.categoryUpdate({ id: c.id, name_en: nameEn, name_ar: nameAr, slug: slugNew, image: img ? img.blob : null }).then((u) => { m._busy = false;
          if (!u.ok) { K.toast('القسم ماتعدّلش — ' + catFail(u), 'error'); return; }
          m.close();
          const arWhy = { not_linked: 'مش مربوطة بالقسم ده على الموقع', mismatch: 'الموقع رد بالقسم الإنجليزي — رجّعنا اسمه زي ما كان', none: 'مالوش ترجمة' };
          const arNote = (nameAr || img || slugNew) && u.ar !== 'ok' && u.ar !== 'made' ? ' — الترجمة العربي ماتعدّلتش (' + (arWhy[u.ar] || u.ar) + ')'
            : u.arSlug === 'different' ? ' — بس الموقع ماخلّاش الـ Slug العربي زي الإنجليزي' : ''; // decision 1: a changed slug goes to the Arabic too
          K.toast('اتعدّل القسم على الموقع' + arNote, arNote ? 'error' : 'success'); R(); });
        return false; } });
  }
  function catBlocked(title, text, action) {
    const m = U.Modal({ title, body: [h('p', { class: 't-body', style: 'margin:0' }, text)], footer: [action ? Button({ label: action.label, onClick: () => { m.close(); action.run(); } }) : null, Button({ type: 'primary', label: 'تمام', onClick: () => m.close() })].filter(Boolean) });
    m.el.setAttribute('data-cat-blocked', ''); return m;
  }
  function delCat(c) {
    const M = catModel(); const n = M.sum(c.id).size; const ch = (M.kids.get(c.id) || []).length;
    if (n) { catBlocked('القسم «' + c.name + '» مايتحذفش دلوقتي', 'فيه ' + K.n0(n) + ' منتج (فيه أو في الأقسام اللي تحته) — انقلهم لقسم تاني الأول، وبعدين احذفه.', { label: 'اعرض المنتجات', run: () => catProducts(c) }); return; }
    if (ch) { catBlocked('القسم «' + c.name + '» مايتحذفش دلوقتي', 'تحته ' + subsLabel(ch) + ' — احذفهم الأول، وبعدين احذفه.'); return; }
    K.confirm({ title: 'حذف القسم «' + c.name + '» نهائي؟', text: 'القسم هيتحذف من الموقع هو وترجمته العربي. ووكومرس مالوش سلة للأقسام — مش هيرجع.', okLabel: 'احذف القسم', okType: 'danger',
      onOk: async () => {
        const S0 = window.IBStudio; if (!S0 || !S0.categoryDelete) { K.toast(MSG.network, 'error'); return; }
        if (st.busy) { K.toast(MSG.busy, 'error'); return; }
        st.busy = true; let r; try { r = await S0.categoryDelete(c.id, c.name); } finally { st.busy = false; }
        // Safwat 22 Dec (category-delete plan decision 2): the Arabic products still left in its Arabic twin went with it — said in the toast
        if (r.ok) { st.catOpen.delete(c.id); K.toast('اتحذف القسم «' + c.name + '» من الموقع' + (r.arLeft ? ' — واتشال كمان من ' + K.n0(r.arLeft) + ' منتج في النسخة العربي كان لسه فيه' : ''), 'success'); R(); return; }
        if (r.reason === 'conflict') {
          const k = r.count != null ? K.n0(r.count) + ' ' : '';
          // the products the site itself holds in it, by name (the server sends up to 10): the ones the page does not know of
          const named = (r.products || []).filter((p) => p && p.name).slice(0, 5).map((p) => '«' + p.name + '»' + (p.sku ? ' (' + p.sku + ')' : '')).join('، ');
          const more = named && r.count > Math.min(5, (r.products || []).length) ? ' …' : '';
          const used = named ? (r.where === 'site_ar' ? 'فيه ' + k + 'منتج متعمل بالعربي بس في القسم ده على الموقع: ' : 'فيه ' + k + 'منتج على الموقع في القسم ده: ') + named + more + ' — شيلهم منه الأول.'
            : 'فيه ' + k + 'منتج على الموقع (ممكن مسودات أو في المهملات) — انقلهم لقسم تاني الأول.';
          catBlocked('القسم «' + c.name + '» ماتحذفش', r.error === 'has_children' ? 'تحته ' + k + 'قسم فرعي على الموقع — احذفهم الأول.' : r.error === 'has_makers' ? 'القسم ده «فئة أساسية» لـ ' + k + 'مبتكر — شيله من بياناتهم الأول.' : used);
          return;
        }
        K.toast('القسم ماتحذفش — ' + catFail(r), 'error');
      } });
  }
  // the category's products (in it and under it) with a bulk bar: نقل لقسم تاني (this category's branch swapped for the picked ones) ·
  // إضافة لقسم · إزالة من القسم (its branch taken off; a product left with no category is refused) · مسودة · نشر — products.bulk
  function catProducts(c) {
    const M = catModel(); const ids = M.sum(c.id); const branch = new Set(M.subtree(c.id));
    const list = all().filter((p) => ids.has(p.id)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    if (!list.length) { K.toast('مفيش منتجات في القسم ده', ''); return; }
    const C = can(); const sel = new Set(); let pq = '';
    const m = U.Modal({ title: 'منتجات «' + c.name + '» · ' + K.n0(list.length), body: [], footer: [] }); m.el.classList.add('wide'); m.el.setAttribute('data-cat-prods-pop', String(c.id));
    const inBranch = (p) => (p.categoryIds || []).filter((x) => branch.has(x)).map((x) => (M.byId.get(x) || {}).name).filter(Boolean);
    // owner batch 14 Nov decision 9: a search by the name or the SKU over the category's products
    const pqIn = h('input', { type: 'search', class: 'input cat-prods-q', placeholder: 'دوّر بالاسم أو الـ SKU…', 'aria-label': 'دوّر في منتجات القسم', 'data-cat-prods-q': '', onInput: (e) => { pq = e.target.value.trim().toLowerCase(); draw(); setTimeout(() => { pqIn.focus(); }, 0); } });
    const draw = () => {
      const shown = pq ? list.filter((p) => nameOf(p).toLowerCase().includes(pq) || String(p.sku || '').toLowerCase().includes(pq)) : list;
      const chosen = list.filter((p) => sel.has(p.id)); const allOn = shown.length > 0 && shown.every((p) => sel.has(p.id));
      const bar = chosen.length ? h('div', { class: 'bulk-bar', role: 'region', 'aria-label': 'إجراءات على المحدد', 'data-cat-bulk': '' }, h('b', null, 'محدد ' + K.n0(chosen.length)), h('span', { class: 'grow' }),
        Button({ size: 'sm', label: 'نقل لقسم تاني', onClick: () => catBulk(chosen, c, branch, 'move', m) }), Button({ size: 'sm', label: 'إضافة لقسم', onClick: () => catBulk(chosen, c, branch, 'add', m) }),
        Button({ size: 'sm', label: 'إزالة من القسم', onClick: () => catBulk(chosen, c, branch, 'remove', m) }),
        Button({ size: 'sm', label: 'تحويل لمسودة', onClick: () => { m.close(); toDraft(chosen); } }), Button({ size: 'sm', label: 'نشر', onClick: () => { m.close(); publish(chosen); } }),
        Button({ size: 'sm', label: 'إلغاء التحديد', onClick: () => { sel.clear(); draw(); } })) : null;
      const rows = shown.map((p) => [C.bulk ? K.Checkbox({ label: '', checked: sel.has(p.id), onChange: (v) => { if (v) sel.add(p.id); else sel.delete(p.id); draw(); } }) : '',
        h('span', { class: 'prod' }, Thumb(p.img), h('b', null, nameOf(p))), h('span', { dir: 'ltr', class: 't-small' }, p.sku || '—'), h('span', { class: 't-small' }, inBranch(p).join('، ') || '—'), siteTag(p)]);
      const head = C.bulk ? K.Checkbox({ label: '', checked: allOn, onChange: (v) => { shown.forEach((p) => (v ? sel.add(p.id) : sel.delete(p.id))); draw(); } }) : '';
      m.setBody(...[pqIn, bar, !shown.length ? h('p', { class: 't-small help', 'data-cat-prods-none': '' }, 'مفيش منتج بالاسم أو الـ SKU ده') : null, C.bulk ? null : h('p', { class: 't-small help', style: 'margin:0 0 8px' }, 'التعديل الجماعي محتاج صلاحية «تعديل جماعي».'), U.Table({ cls: 'dt cat-prods', headers: [head, 'المنتج', 'SKU', 'القسم', 'الحالة'], rows })].filter(Boolean));
    };
    m.setFooter(Button({ type: 'text', label: 'افتح في السجل', onClick: () => { m.close(); clearFilters(); st.f.category = [c.path]; st.status = 'all'; go('products-records'); } }), Button({ label: 'قفل', onClick: () => m.close() }));
    draw();
  }
  function catBulk(l, c, branch, mode, m) {
    const plan = (p, targets) => { const cur = p.categoryIds || []; const kept = mode === 'add' ? cur : cur.filter((x) => !branch.has(x)); return mode === 'remove' ? kept : [...new Set(kept.concat(targets))]; };
    const run = (targets) => {
      const empty = l.filter((p) => !plan(p, targets).length);
      if (empty.length) { K.toast(names(empty) + ' ' + (empty.length === 1 ? 'مالوش' : 'مالهمش') + ' قسم غيره — استخدم «نقل لقسم تاني»', 'error'); return; }
      m.close();
      write((pg) => batch(l, (p) => { const nx = plan(p, targets); return nx.join() !== (p.categoryIds || []).join() ? { categories: nx } : {}; }, pg),
        mode === 'move' ? 'اتنقلوا للقسم الجديد' : mode === 'add' ? 'اتضافوا للقسم' : 'اتشالوا من «' + c.name + '»', null, l.length);
    };
    if (mode === 'remove') { K.confirm({ title: 'إزالة ' + (l.length === 1 ? 'منتج' : l.length + ' منتجات') + ' من «' + c.name + '»؟', text: names(l) + ' مش هيظهروا في القسم ده ولا في الأقسام اللي تحته على الموقع.', okLabel: 'شيلهم من القسم', onOk: () => run([]) }); return; }
    const PK = window.IBCatsPicker; if (!PK) { K.toast(MSG.network, 'error'); return; }
    PK(mode === 'move' ? 'نقل ' + (l.length === 1 ? 'منتج' : l.length + ' منتجات') + ' لقسم تاني' : 'إضافة ' + (l.length === 1 ? 'منتج' : l.length + ' منتجات') + ' لقسم', [], (picked) => { const t = picked.map(Number).filter((x) => !(mode === 'move' && branch.has(x))); if (!t.length) { K.toast('اختار قسم على الأقل' + (mode === 'move' ? ' برّه «' + c.name + '»' : ''), 'error'); return; } run(t); }, { noNew: true });
  }
  function trashView() {
    const C = can(); const T = trashRows();
    const sel = [...st.sel].map((id) => T.find((t) => t.id === id)).filter(Boolean);
    const rows = T.map((t) => { const left = PD.trashDaysLeft(String(t.trashedAt || K.TODAY).slice(0, 10), K.TODAY);
      return [C.trash ? K.Checkbox({ label: '', checked: st.sel.has(t.id), onChange: (v) => pickRange(T.map((x) => x.id), t.id, v) }) : '', h('span', { class: 'prod' }, Thumb(t.img), h('span', null, h('b', null, nameOf(t)))), h('span', { dir: 'ltr', class: 't-small' }, t.sku || '—'), t.vendor || '—', t.trashedAt ? K.dshort(String(t.trashedAt).slice(0, 10)) : '—',
        h('span', { class: 'stk' }, K.Num(left + ' يوم'), PD.trashSoon(left) ? Tag('error', 'قرب يتمسح') : null), C.trash ? h('span', { class: 'acts-inline' }, Button({ size: 'sm', label: 'رجّعه', attrs: { 'data-restore': String(t.id) }, onClick: () => restore([t]) })) : '']; });
    return [statusChips(), U.InlineNote({ kind: 'warning', children: 'المنتجات هنا مش ظاهرة على الموقع، وووردبريس بيمسحها نهائي لوحده بعد ' + PD.TRASH_DAYS + ' يوم من نقلها للمهملات. المسح النهائي مش من السيستم.' }),
      sel.length ? h('div', { class: 'bulk-bar' }, h('b', null, 'محدد ' + K.n0(sel.length)), h('span', { class: 'grow' }), Button({ size: 'sm', label: 'رجّع كمسودة', onClick: () => restore(sel) }), Button({ size: 'sm', label: 'إلغاء التحديد', onClick: () => { st.sel.clear(); R(); } })) : null,
      h('section', { class: 'card sec' }, h('div', { class: 'sec-b' }, T.length ? U.Table({ cls: 'dt', headers: ['', 'المنتج', 'SKU', 'المبتكر', 'اتنقل للمهملات', 'باقي على المسح', ''], rows }) : K.Empty('المهملات فاضية', 'المنتجات اللي بتتمسح بتفضل هنا 30 يوم وتقدر ترجعها.'))),
      h('p', { class: 't-small help' }, '«رجّعه» بيرجّع المنتج كمسودة، وتنشره بعد ما تراجعه من «تعديل».')];
  }
  function openSite(url) { const u = safeSrc(url); if (!u) return; const w = window.open(u, '_blank', 'noopener,noreferrer'); if (w) w.opener = null; }

  // ---------------- actions / popups ----------------
  // Safwat 22 Dec (2026-12-23-same-name-products.md): most products share their name with others — two of one name in a sentence carry their
  // size and SKU, and the delete's confirmation shows each one: its photo, its name, its size, colour and SKU
  const factsOf = (p) => (window.IBProductFind ? window.IBProductFind.facts(p).line : '');
  const LTR = (s) => '\u2066' + s + '\u2069'; // a SKU inside an Arabic line
  const whoIs = (p) => [factsOf(p), p.sku ? LTR(p.sku) : ''].filter(Boolean).join(' · ');
  const names = (l) => { const twin = (p) => l.some((q) => q !== p && nameOf(q) === nameOf(p)); return l.slice(0, 5).map((p) => '«' + nameOf(p) + '»' + (twin(p) && whoIs(p) ? ' (' + whoIs(p) + ')' : '')).join(' و') + (l.length > 5 ? ' و' + (l.length - 5) + ' كمان' : ''); };
  const WHO_MAX = 60;
  const whoList = (l) => h('ul', { class: 'pr-who', 'data-pr-who': String(l.length) }, l.slice(0, WHO_MAX).map((p) => h('li', { 'data-pr-who-id': String(p.id) }, Thumb(p.img), h('span', null, h('b', null, nameOf(p)), whoIs(p) ? h('small', null, whoIs(p)) : null))),
    l.length > WHO_MAX ? h('li', { class: 'more' }, 'و' + K.n0(l.length - WHO_MAX) + ' كمان') : null);
  // the brand in both places (the owner 15 Nov — comments plan decision 81): the WooCommerce brand is saved either way; when the
  // «Product Brand» attribute did not follow, the member is told (ok / same say nothing)
  const brandAttrNote = (state) => (state === 'no_attribute' ? 'البراند اتحفظ، بس الموقع مافيهوش خاصية Brand (pa_brand) تتحط فيها'
    : state === 'failed' || state === 'partial' ? 'البراند اتحفظ، بس خاصية Brand على المنتج ماتحدّثتش — احفظ البراند تاني' : '');
  // one write at a time; the popup stays open until the site answers (a refusal keeps it open with the reason)
  // more than 10 products (one request): a progress popup «اتعدل X من Y…» while the requests go one after the other. Safwat 27 Dec
  // (2026-12-27-products-fixes.md decision 1): what did not go through is said by name in the same popup with «جرّب الناقص تاني» — the
  // same values again (r.failedUpdates), never computed a second time. → true (all of it) · 'partial' · false
  async function write(run, okMsg, m, total) {
    if (st.busy) { K.toast(MSG.busy, 'error'); return false; }
    st.busy = true; let pm = null;
    const prog = (done, all) => { if (!pm) return; pm.setBody(U.ProgressBar('brand', all ? done / all : 0), h('p', { class: 't-small', style: 'margin:8px 0 0', 'data-progress': '' }, 'تم ' + K.n0(done) + ' من ' + K.n0(all) + '…')); };
    if (total > 10) { if (m) m.close(); m = null; pm = U.Modal({ title: 'بنعدّل على الموقع…', body: [], footer: [], canClose: () => false }); prog(0, total); }
    try {
      const r = await run(prog);
      if (!r.ok) { K.toast(fail(r), 'error'); return false; }
      if (r.result === 'skipped') { K.toast(MSG[r.reason] || MSG.push_disabled, 'error'); if (m) m.close(); return false; }
      const failed = (r.failedIds || []).concat(r.arFailedIds || []); const ba = brandAttrNote(r.brandAttr); const left = r.failedUpdates || [];
      st.sel.clear(); if (m) m.close(); R();
      if (left.length) { if (pm) { pm.close(); pm = null; } leftPopup(r, okMsg, total || left.length); if (ba) K.toast(ba, 'error'); return 'partial'; }
      if (r.arFailed) { K.toast('اتحفظ في النسخة الإنجليزي بس — العربي ماتحدّثش، جرّب تاني', 'error'); return 'partial'; }
      K.toast((failed.length ? okMsg + ' — ماتحفظش في ' + failed.length + ' منتج' : okMsg) + (ba ? ' — ' + ba : ''), failed.length || ba ? 'error' : 'success');
      return failed.length ? 'partial' : true;
    } finally { st.busy = false; if (pm) pm.close(); }
  }
  function leftPopup(r, okMsg, total) {
    const left = r.failedUpdates; const arOnly = new Set((r.arFailedIds || []).map(Number));
    const li = (u) => { const p = byId(u.id); return h('li', { 'data-left-id': String(u.id) }, Thumb(p && p.img), h('span', null, h('b', null, p ? nameOf(p) : '#' + u.id), h('small', null, [p && p.sku, arOnly.has(Number(u.id)) ? 'اتحفظ بالإنجليزي بس — العربي ماتحدّثش' : 'ماتحفظش'].filter(Boolean).join(' · ')))); };
    const m = U.Modal({ title: K.n0(left.length) + ' منتج ماكملش من ' + K.n0(Math.max(total, left.length)), body: [
      h('div', { 'data-write-left': String(left.length) }, U.InlineNote({ kind: 'warning', children: (total > left.length ? 'الباقي اتحفظ (' + K.n0(total - left.length) + ' منتج). ' : '') + 'الموقع اتأخر أو ماقبلش التعديل على المنتجات دي. «جرّب الناقص تاني» بيبعت نفس القيم بالظبط ليهم هما بس.' }),
        h('ul', { class: 'pr-who' }, left.slice(0, WHO_MAX).map(li), left.length > WHO_MAX ? h('li', { class: 'more' }, 'و' + K.n0(left.length - WHO_MAX) + ' كمان') : null))],
      footer: [Button({ type: 'text', label: 'إغلاق', onClick: () => m.close() }), Button({ type: 'primary', label: 'جرّب الناقص تاني', attrs: { 'data-write-again': '' }, onClick: () => { m.close(); write((pg) => PR().batch(left, pg), okMsg, null, left.length); } })] });
  }
  // several products → products_batch (products.bulk); one product (its row menu / its page) → product_save (products.edit)
  const batch = (l, fields, onProgress) => {
    const ups = l.map((p) => Object.assign({ id: p.id }, typeof fields === 'function' ? fields(p) : fields)).filter((u) => Object.keys(u).length > 1);
    if (ups.length === 1 && l.length === 1) { const { id, ...f } = ups[0]; return PR().save(id, { fields: f }).then((r) => Object.assign({ failedIds: [] }, r)); }
    return PR().batch(ups, onProgress);
  };
  // Safwat 19 Dec (confirmed-word decision 10): products of one maker to draft / back on the shop → ask to set his follow-up label
  const oneMakerOf = (l) => { const ids = [...new Set(l.map((p) => p.vendorId).filter(Boolean).map(String))]; return ids.length === 1 && l.every((p) => p.vendorId) ? ids[0] : null; };
  const followUp = (l, kind) => { const vid = oneMakerOf(l); if (vid && window.IBMakerLabels && window.IBMakerLabels.askAfter) setTimeout(() => window.IBMakerLabels.askAfter(vid, kind), 0); };
  function toDraft(l) { K.confirm({ title: 'تحويل ' + (l.length === 1 ? 'المنتج' : l.length + ' منتجات') + ' لمسودة؟', text: names(l) + ' هيختفوا من الموقع لحد ما تنشرهم تاني. الأوردرات القديمة مش هتتأثر.', okLabel: 'حوّل لمسودة', onOk: async () => { if ((await write((pg) => batch(l, { status: 'draft' }, pg), 'اتحولوا لمسودة على الموقع', null, l.length)) === true) followUp(l, 'paused'); } }); }
  // comments decision 59 (the owner 15 Nov — «اضافة حالة pending review … في التعديل الجماعي — سميها تحويل لفي انتظار المراجعة»): the
  // products that are not there already go to WooCommerce's «pending» (off the shop until someone publishes them)
  function toPending(l) {
    const go = l.filter((p) => !allIs(p, 'pending'));
    if (!go.length) { K.toast(l.length === 1 ? 'المنتج «في انتظار المراجعة» أصلًا' : 'المنتجات دي «في انتظار المراجعة» أصلًا', 'error'); return; }
    K.confirm({ title: 'تحويل ' + (go.length === 1 ? 'المنتج' : go.length + ' منتجات') + ' لـ «في انتظار المراجعة»؟', text: names(go) + (go.some((p) => siteSt(p) === 'publish') ? ' — المنشور منهم هيختفي من الموقع لحد ما يتراجع ويتنشر تاني.' : ' — هيفضلوا مش ظاهرين على الموقع لحد ما يتراجعوا ويتنشروا.'),
      okLabel: 'حوّل لفي انتظار المراجعة', onOk: () => write((pg) => batch(go, { status: 'pending' }, pg), 'اتحوّلوا لـ «في انتظار المراجعة»', null, go.length) });
  }
  function publish(l) { K.confirm({ title: 'نشر ' + (l.length === 1 ? 'المنتج' : l.length + ' منتجات') + ' على الموقع؟', text: names(l) + ' هيظهروا للعملاء على الموقع.' + (l.some((p) => [p.wooStatus, p.arStatus].includes('pending')) ? ' المنتجات «في انتظار المراجعة» بتتوافق عليها بالنشر.' : ''), okLabel: 'انشر', onOk: async () => { if (await write((pg) => batch(l, { status: 'publish' }, pg), 'اتنشر على الموقع', null, l.length)) followUp(l, 'active'); } }); }
  function toTrash(l) {
    const F = window.IBProductFind; const one = l.length === 1;
    K.confirm({ title: 'مسح ' + (one ? 'المنتج' : F ? F.count(l.length) : l.length + ' منتجات') + '؟', text: (one ? 'هيتنقل لسلة المهملات في ووكومرس ويختفي من الموقع. تقدر ترجّعه خلال ' : 'هيتنقلوا لسلة المهملات في ووكومرس ويختفوا من الموقع. تقدر ترجّعهم خلال ') + PD.TRASH_DAYS + ' يوم.', body: whoList(l), okLabel: 'انقل للمهملات', okType: 'danger',
      onOk: () => write((pg) => PR().trashIds(l.map((p) => p.id), pg), 'اتنقلوا للمهملات', null, l.length) });
  }
  function restore(l) { write((pg) => PR().restore(l.map((p) => p.id), pg), 'رجعوا كمسودة', null, l.length); }
  // phase 12 T2 (decision 2): «تكرار كمنتج جديد» — a draft copy on the site (woo-sync product_duplicate, products.add) under a new studio SKU, then its edit page
  function duplicate(p) {
    if (!can().add) { K.toast('مش مسموحلك تضيف منتجات — اطلب صلاحية «إضافة منتجات»', 'error'); return; }
    K.confirm({ title: 'تكرار «' + nameOf(p) + '» كمنتج جديد؟', text: 'هتتعمل نسخة مسودة على الموقع بنفس البيانات والصور والأقسام والتركيبات والترجمة العربي، بـ SKU جديد من مسلسل الاستوديو، وعلى نفس المبتكر. الاسم هيبقى «' + nameOf(p) + ' (نسخة)» لحد ما تغيّره.', okLabel: 'اعمل النسخة',
      onOk: async () => {
        let made = null;
        const ok = await write(async () => { const r = await PR().duplicate(p.id); if (r.ok && r.result === 'ok') made = r; return Object.assign({ failedIds: [] }, r); }, 'اتعملت النسخة كمسودة', null, 1);
        if (ok && made && made.id) { if (made.arCode) K.toast('الترجمة العربي ماتعملتش للنسخة (' + made.arCode + ') — ضيفها من صفحة المنتج.', 'error'); go('products-edit-' + made.id); }
      } });
  }
  function moveBrand(l) {
    const brands = PR().brands().slice().sort((a, b) => a.name.localeCompare(b.name));
    K.form({ title: 'نقل ' + (l.length === 1 ? 'منتج' : l.length + ' منتجات') + ' لبراند تاني', values: { brand: '' }, submitLabel: 'انقل المنتجات',
      note: h('p', { class: 't-small help', style: 'margin:0' }, names(l)),
      fields: (f, e, set) => [K.field.select('brand', 'البراند الجديد', brands.map((b) => ({ value: String(b.id), label: b.name })), f, e, set, { required: true, help: 'بيتحفظ على الموقع في المكانين: براند المنتج (WooCommerce Brands) وخاصية Brand.' }),
        U.InlineNote({ children: 'المتجر على Dokan (المبتكر اللي بيتحاسب على المنتج) مش بيتغير من هنا — بيفضل زي ما هو. والـ SKU والسعر كمان.' })],
      validate: (f) => K.req(f, ['brand'], { brand: 'اختار البراند' }),
      submit: (f, m) => { write((pg) => batch(l, { brands: [Number(f.brand)] }, pg), 'اتنقلوا لـ ' + ((brands.find((b) => String(b.id) === f.brand) || {}).name || 'البراند'), m, l.length); return false; } });
  }
  // bulk price (Figma 703:4632): زيادة/نقص · نسبة/قيمة · على سعر المبتكر أو نسبة إبتكر (sensitive.commission) أو الخصم الوهمي.
  // Variable products are priced per variation (their page); a product without a sale price or a visible rate is left out.
  // the owner 17 Nov («عايز احجمها اخلي تعديل السعر بال bulk يبقي لمنتجات مبتكر واحد بس بحيث انا متلغبطش»): every picked product of one
  // maker, for every kind of change — a mix is refused before the popup opens and the member fixes the selection himself
  const oneMaker = (l) => new Set(l.map((p) => (p.vendorId == null ? '' : String(p.vendorId)))).size === 1 && l.every((p) => p.vendorId != null);
  // why an edit cannot open on these products ('' = it can): the bulk bar's own refusals, and the chat's steps ask the same before they
  // open it (Safwat 30 Nov — «عايز يبقي فيه حاجة اقدر ارجع او اعدل عشان اعدل الايرور ده»: the reason shows in the chat's card, with «غيّر»)
  function editWhy(what, l) {
    if (what === 'price') {
      if (!oneMaker(l)) return 'حدد منتجات مبتكر واحد بس — تعديل السعر بالجملة لمنتجات مبتكر واحد في المرة';
      if (!l.some((p) => p.type !== 'Variable' && p.sale)) return 'المنتجات دي Variable أو من غير سعر — السعر بيتعدل من صفحة كل منتج';
    }
    if (what === 'stock' && !l.some((p) => p.type !== 'Variable')) return 'مخزون المنتجات الـ Variable بيتعدل لكل تركيبة من صفحة المنتج';
    if (what === 'maker') { const V = window.IBVendors; if (!(V && V.store && V.store.all ? V.store.all() : []).some((v) => v.wooVendorId)) return 'مفيش مبتكرين بمتجر على الموقع لسه'; }
    return '';
  }
  function bulkPrice(l) {
    const why = editWhy('price', l); if (why) { K.toast(why, 'error'); return; }
    // Safwat 19 Dec (docs/superpowers/plans/2026-12-19-price-cats.md decision 1): the products' main categories as checkable chips over the
    // preview — «كل المنتجات» and each category with its count, all checked at the start; a chip's name opens its products under it, each
    // with its own tick. The popup works on what is left checked (everything below is recomputed — rate scopes, makers, the preview).
    const L0 = l.slice(); const C = can();
    let isIn = () => true; let explicitCats = () => null; // the category tree below (Safwat 23 Dec) fills them once the site's categories are read
    let simple, items, scopes, makers, extras, pickedIds;
    // decision 12: the vendor price = the sale price − Dokan's commission on it (the product's own, else the store's / category's)
    // decision 16: «سعر المبتكر» / «نسبة إبتكر» give the new maker price / rate → the sale price by priceFromVendor (the fee before the
    // division, up to the next 10) and the regular = sale + a random 15–30% (one per product, the same in the preview and the save)
    const withRate = (p) => { const c = PR().commissionParams(p); return Object.assign({}, p, { rate: c ? c.rate || 0 : null, fee: c ? c.fee : 0, vendorPrice: c ? PR().vendorPriceOf(p) : null, markup: PD.randomMarkup(), disc: p.regular && p.regular > p.sale ? Math.round((1 - p.sale / p.regular) * 100) : 0 }); };
    const TG = (C.commission ? [['vendor', 'سعر المبتكر'], ['rate', 'نسبة إبتكر']] : []).concat([['discount', 'الخصم الوهمي']]);
    const next = (p, o) => {
      if (o.target === 'discount') { const d = Math.min(90, Math.max(0, o.mode === 'pct' ? +(p.disc * (1 + (o.dir * o.amount) / 100)).toFixed(1) : p.disc + o.dir * o.amount)); return { sale: p.sale, regular: Math.round(p.sale / (1 - d / 100)), disc: d }; }
      if (p.rate == null || p.vendorPrice == null) return null;
      const r = PD.bulkPrice(p, o); const pr = PD.priceFromVendor(r.vendorPrice, { rate: r.rate, fee: p.fee, markup: p.markup, fake: fakeNow() });
      return pr ? { sale: pr.sale, regular: pr.regular, rate: r.rate, vendorPrice: r.vendorPrice } : null;
    };
    // comments 15 Nov decision 82 (the owner on this popup — «لما اعدل نسبة ابتكر … يظهرلي تحتيها ال vendors التاابعين للبراندات دي و المقدار اللي
    // هزوده يزيد علي الفيندور كله لو انا محدد كل منتجات الفيندور ده … و في حالة تحديد قسم معين … يظهرلي الاقسام … و كل اللي انا بقوله ده مرتبط
    // بالنسبة بتاعة المبتكرين» · «و سع عرض الpopup ده»): «نسبة إبتكر» here is the maker's own commission. Under the amount the popup lists
    // the makers of the picked products (with their brands) and what moves for each — his whole commission when every product of his
    // is picked, the categories when the picked ones are all his products of them, the price alone for what is left — and «طبّق»
    // writes those commissions first (IBVendors.store.setCommission → vendor_commission_set + his Dokan store), then the prices.
    const Vs = window.IBVendors; const canRate = !!(C.commission && Vs && Vs.store && Vs.store.canRate && Vs.store.canRate());
    const catsAll = PR().categories(); const catBy = new Map(catsAll.map((c) => [Number(c.id), c])); const parentOf = (id) => { const c = catBy.get(Number(id)); return c && c.parentId != null ? Number(c.parentId) : null; };
    const catName = (id) => (catBy.get(Number(id)) || {}).name || '#' + id;
    // the owner 17 Nov: the category the records are filtered on is the one whose rate moves (else the deepest one the picked share); an
    // Arabic-only product's terms count as their English category (0121 — PR().categoryEn)
    const focus0 = catsAll.filter((c) => st.f.category.includes(c.path)).map((c) => Number(c.id));
    // Safwat 23 Dec (docs/superpowers/plans/2026-12-19-price-cats.md decision 5 — «لما اختار قسم يجيبلي تحته الاقسام الفرعية عشان اقدر احدد هنغير انهي
    // نسبة في انهي كاتيجوري فرعي»): the chips are the main categories, and an open one shows its sub-categories as a tree (a tick each, + / −
    // down to the last level, a last level opens its products). A product is in when one of its deepest categories has no unticked step
    // on its way up and the product itself is ticked. Once something is unticked, «نسبة إبتكر» moves exactly the ticked categories: a
    // category with all of it ticked moves as one (its subs with a rate of their own follow it — ratePlan), a partly ticked one hands
    // over to its ticked subs (decision 5, «زي ما معلّم»).
    const enOf = (id) => { const n = Number(id); if (catBy.has(n)) return n; const e = PR().categoryEn ? PR().categoryEn(n) : null; return e != null && catBy.has(Number(e)) ? Number(e) : null; };
    const chainOf = (id) => { const l = []; const seen = new Set(); let cur = id; while (cur != null && !seen.has(cur)) { seen.add(cur); l.push(cur); cur = parentOf(cur); } return l; }; // the category up to its main one
    const NONE = 'none';
    const leavesOf = new Map(L0.map((p) => { const ids = [...new Set((p.categoryIds || []).map(enOf).filter((c) => c != null))].filter((c) => !/^uncategori[sz]ed$/i.test(catName(c)));
      const ups = new Set(ids.flatMap((c) => chainOf(c).slice(1))); const lv = ids.filter((c) => !ups.has(c)); return [String(p.id), lv.length ? lv.map(chainOf) : [[NONE]]]; }));
    const chains = (p) => leavesOf.get(String(p.id)) || [[NONE]];
    const kids = new Map(); const rootsN = new Map(); const under = new Map(); // node → its children · main → products · node → products under it
    L0.forEach((p) => chains(p).forEach((ch) => { const root = ch[ch.length - 1];
      ch.forEach((n, i) => { if (!under.has(n)) under.set(n, new Set()); under.get(n).add(p); if (i + 1 < ch.length) { const up = ch[i + 1]; if (!kids.has(up)) kids.set(up, new Set()); kids.get(up).add(n); } });
      rootsN.set(root, true); }));
    const nOf = (n) => (under.get(n) || new Set()).size;
    const ROOTS = [...rootsN.keys()].sort((a, b) => (a === NONE) - (b === NONE) || nOf(b) - nOf(a) || String(nodeName(a)).localeCompare(String(nodeName(b))));
    function nodeName(n) { return n === NONE ? 'من غير قسم' : catName(n); }
    const kidsOf = (n) => [...(kids.get(n) || [])].sort((a, b) => nOf(b) - nOf(a) || String(nodeName(a)).localeCompare(String(nodeName(b))));
    // pick: the categories ticked on by their own box — the level «نسبة إبتكر» moves at (Safwat 23 Dec, decision 6 — «اللي علّمته بالظبط»):
    // at the start every main category is picked; x / reveal: the chips bar's scroll kept across the form's redraws, the chip to bring into view
    const pk = { off: new Set(), offP: new Set(), open: null, exp: new Set(), pick: new Set(ROOTS), x: 0, reveal: null };
    const viaOk = (p, n) => !pk.offP.has(String(p.id)) && chains(p).some((ch) => (n == null || ch.includes(n)) && !ch.some((x) => pk.off.has(x)));
    isIn = (p) => viaOk(p, null);
    const stateOf = (n) => { const ps = [...(under.get(n) || [])]; const k = ps.filter((p) => viaOk(p, n)).length; return !k ? 'off' : k === ps.length ? 'on' : 'mixed'; };
    const direct = (n) => [...(under.get(n) || [])].filter((p) => chains(p).some((ch) => ch[0] === n)); // products whose deepest category is n
    function tickOn(n) {
      // a step above that is off comes back on with only this branch under it
      const ch = n === NONE ? [NONE] : chainOf(n);
      for (let i = ch.length - 1; i > 0; i--) { const a = ch[i]; if (!pk.off.has(a)) continue; pk.off.delete(a); kidsOf(a).forEach((k) => { if (k !== ch[i - 1]) pk.off.add(k); }); }
      const down = (x) => { pk.off.delete(x); kidsOf(x).forEach(down); }; down(n);
      (under.get(n) || new Set()).forEach((p) => pk.offP.delete(String(p.id)));
    }
    const below = (n) => kidsOf(n).flatMap((k) => [k].concat(below(k)));
    // a category's own box: off → it and everything under it out (and no longer picked); on → it and everything under it in, picked at its level
    const toggleNode = (n) => { const sub = below(n); if (stateOf(n) === 'on') { pk.off.add(n); pk.pick.delete(n); sub.forEach((x) => pk.pick.delete(x)); return; }
      tickOn(n); sub.forEach((x) => pk.pick.delete(x)); pk.pick.add(n); };
    // what «نسبة إبتكر» moves once the ticks were touched — the level the ticks were made at (decision 6): a fully ticked category that was
    // picked (or with nothing picked under it — a part handed over to) moves as one; one whose ticks came from a sub picked under it hands
    // over to its subs (tick «Wall Lamp» → «Wall Lamp», not «LIGHTING» it fills); a partly ticked one gives its ticked subs (a last level
    // partly ticked moves as one; its own ticked products = their price only)
    const pickedUnder = (n) => below(n).some((x) => pk.pick.has(x) && stateOf(x) !== 'off');
    const movesOf = (n) => { const s0 = stateOf(n); if (s0 === 'off') return [];
      if (s0 === 'on' && (pk.pick.has(n) || !pickedUnder(n))) return [n];
      if (!kidsOf(n).length) return [n]; return kidsOf(n).filter((k) => stateOf(k) !== 'off').flatMap(movesOf); };
    const untouched = () => !pk.off.size && !pk.offP.size && pk.pick.size === ROOTS.length && ROOTS.every((r) => pk.pick.has(r));
    explicitCats = () => (untouched() ? null : ROOTS.flatMap(movesOf).filter((c) => c !== NONE));
    const focus = () => explicitCats() || focus0; // [] (nothing to move) stays [] — rateScopes gets explicit too
    const plansOf = (o) => makers.map((mk) => Object.assign({}, mk, { plan: mk.v && mk.v.ratesVisible ? PD.ratePlan(mk.sc, mk.v, o, parentOf) : null }));
    // the owner 17 Nov («يتحسب سعرهم هما كمان»): a category's rate moves for all his products in it — the ones not picked get their price
    // recalculated with it (simple ones with a price; their own rate shifts by the same points)
    const extraOf = (vid) => { const sc = scopes.find((x) => String(x.vendorId) === String(vid)); const want = new Set(((sc && sc.affected) || []).map(String));
      return PR().list().filter((p) => want.has(String(p.id)) && !pickedIds.has(String(p.id)) && p.type !== 'Variable' && p.sale).map(withRate); };
    function recompute() {
      l = L0.filter(isIn); simple = l.filter((p) => p.type !== 'Variable' && p.sale); items = simple.map(withRate);
      scopes = canRate ? PD.rateScopes(l, PR().list(), parentOf, { toEn: (id) => (PR().categoryEn ? PR().categoryEn(id) : (catBy.has(Number(id)) ? Number(id) : null)), focus: focus(), explicit: explicitCats() != null }) : [];
        makers = scopes.map((sc) => { const v = Vs.store.get(sc.vendorId); const mine = l.filter((p) => String(p.vendorId) === String(sc.vendorId));
          return { sc, v, name: (v && v.name) || (mine[0] && mine[0].vendor) || 'مبتكر', brands: [...new Set(mine.reduce((a, p) => a.concat(p.brands || []), []))] }; });
      pickedIds = new Set(l.map((p) => String(p.id)));
      extras = new Map(makers.map((mk) => [String(mk.sc.vendorId), extraOf(mk.sc.vendorId)]));
    }
    recompute();
    const extrasFor = (o) => plansOf(o).filter((mk) => mk.plan && mk.plan.changed && !mk.sc.whole).flatMap((mk) => extras.get(String(mk.sc.vendorId)) || []);
    const pc = (n) => String(n).replace(/\.0+$/, '') + '%';
    // owner 16 Nov («ظبط ال ui بشكل احترافي و منظم»): a card per maker — his name and brands with what moves for him (a chip), the
    // products picked, then every rate that moves as a cell in a grid (the name over «before ← after»), the notes under it
    // a sub-category is named with the categories over it (decision 6 — «Decor» under «Best Seller» is not the main «Decor»)
    const upsOf = (id) => chainOf(Number(id)).slice(1).reverse().map(catName);
    const pathOf = (id) => upsOf(id).concat([catName(id)]).join(' › ');
    const moves = (ln) => { const ups = ln.kind === 'general' ? [] : upsOf(ln.id); const nm = ln.kind === 'general' ? 'النسبة العامة' : catName(ln.id);
      return h('div', { class: 'bp-move', 'data-bp-line': ln.kind === 'general' ? 'general' : String(ln.id), title: ups.concat([nm]).join(' › ') },
        ups.length ? h('span', { class: 'bp-move-up' }, ups.join(' › ') + ' ›') : null,
        h('span', { class: 'bp-move-name' }, nm),
        h('span', { class: 'bp-fromto', dir: 'rtl' }, h('span', { class: 'bp-from' }, U.num(pc(ln.from))), ' ← ', h('b', { class: 'bp-to' + (ln.to > ln.from ? ' up' : ln.to < ln.from ? ' down' : '') }, U.num(pc(ln.to))))); };
    const SCOPE = { whole: ['النسبة كلها', 'نسبته العامة وأقسامه'], cats: ['أقسام بعينها', 'نسبة الأقسام دي بس'], price: ['السعر بس', 'نسبته زي ما هي'] };
    function makersBox(o) {
      const cards = plansOf(o).map((mk) => { const sc = mk.sc; const pl = mk.plan; const kind = !pl ? 'price' : sc.whole ? 'whole' : 'cats';
        const what = sc.whole ? h('span', null, U.num('كل منتجاته (' + K.n0(sc.total) + ')'))
          : sc.cats.length ? h('span', { class: 'bp-cats' }, h('span', null, 'نسبة القسم'), sc.cats.map((id) => { const ups = upsOf(id); return h('span', { class: 'chip bp-cat', 'data-bp-pick': String(id), title: pathOf(id) }, ups.length ? h('span', { class: 'bp-cat-up' }, ups.join(' › ') + ' › ') : null, h('span', null, catName(id))); }),
            h('span', { class: 'help' }, U.num('(' + K.n0((sc.affected || []).length) + ' منتج عنده فيه)')),
            sc.rest ? h('span', { class: 'help' }, U.num('و' + K.n0(sc.rest) + ' منتج متفرق')) : null)
          : h('span', null, U.num(K.n0(sc.picked) + ' من ' + K.n0(sc.total) + ' منتج (متفرقين)'));
        const notes = [
          !pl ? (mk.v && mk.v.rate == null ? 'مالوش نسبة عامة متسجلة — السعر بس' : 'السعر بس — نسبة المبتكر زي ما هي') : null,
          pl && !sc.whole && mk.v.commissionType !== 'category_based' ? 'عمولته هتبقى «حسب القسم» — الباقي على النسبة العامة' : null,
          pl && sc.rest ? U.num(sc.rest + ' منتج متفرق: سعره بس') : null].filter(Boolean);
        return h('div', { class: 'bp-mk', 'data-bp-maker': String(sc.vendorId), 'data-bp-scope': kind },
          h('div', { class: 'bp-mk-head' },
            h('div', { class: 'bp-mk-who' }, h('b', null, mk.name), mk.brands.length ? h('small', { class: 'help bp-brands' }, 'البراندات: ' + mk.brands.join('، ')) : null),
            h('span', { class: 'bp-scope ' + kind, title: SCOPE[kind][1] }, SCOPE[kind][0])),
          h('div', { class: 'bp-mk-what' }, h('span', { class: 'bp-lab' }, 'المتحدد'), what),
          pl ? h('div', { class: 'bp-grid' }, pl.lines.map(moves)) : null,
          notes.length || (pl && pl.over) ? h('div', { class: 'bp-notes' }, notes.map((t) => h('small', { class: 'help' }, t)), pl && pl.over ? h('small', { class: 'bp-over' }, 'النسبة هتعدّي 65% — قلّل المقدار') : null) : null); });
      return U.FieldShell({ id: 'bp-mk', label: U.num('المبتكرين اللي نسبتهم هتتغير (' + cards.length + ')'), help: 'النسبة بتتغير في السيستم وعلى متجر المبتكر في Dokan من النهارده (للأوردرات الجديدة)، وأسعار المنتجات المحددة بتتحسب عليها.' },
        h('div', { class: 'bp-makers', 'data-bp-makers': String(cards.length), 'data-no-cols': '', 'data-no-tq': '' }, cards));
    }
    // a maker's commission written like his «الاتفاق التجاري»: the outcome comes back as ib:vendors { id, reason } (refused) or { id, written, push }
    const commit = (id, input) => new Promise((resolve) => {
      const t = setTimeout(() => { document.removeEventListener('ib:vendors', on); resolve({ timeout: true }); }, 30000);
      function on(e) { const d = (e && e.detail) || {}; if (String(d.id) !== String(id) || !(d.reason || d.written)) return; clearTimeout(t); document.removeEventListener('ib:vendors', on); resolve(d); }
      document.addEventListener('ib:vendors', on);
      try { Vs.store.setCommission(id, input, Vs.store.actor ? Vs.store.actor() : null); } catch (err) { clearTimeout(t); document.removeEventListener('ib:vendors', on); resolve({ reason: 'threw' }); }
    });
    async function applyRates(o, m) {
      const todo = plansOf(o).filter((mk) => mk.plan && mk.plan.changed); const failed = new Set(); const pill = K.busy ? K.busy('بنغيّر نسبة المبتكرين…') : null; let i = 0;
      m._busy = true;
      for (const mk of todo) { i += 1; if (pill && pill.set) pill.set('بنغيّر نسبة المبتكرين… ' + K.n0(i) + ' من ' + K.n0(todo.length));
        const d = await commit(mk.sc.vendorId, mk.plan.input); if (d.reason || d.timeout) failed.add(String(mk.sc.vendorId)); }
      m._busy = false;
      const okN = todo.length - failed.size;
      if (pill) { if (failed.size) pill.fail('نسبة ' + K.n0(failed.size) + ' مبتكر ما اتغيّرتش — أسعار منتجاته زي ما هي'); else if (todo.length) pill.done('اتغيّرت نسبة ' + K.n0(okN) + ' مبتكر'); else pill.close(); }
      // the prices follow: every picked product but the ones of a maker whose commission did not move
      const list = items.concat(extrasFor(o)).filter((p) => !failed.has(String(p.vendorId)));
      if (!list.length) { if (m) m.close(); return; }
      write((pg) => batch(list, (p) => { const r = next(p, o); return r ? { sale_price: String(r.sale), regular_price: String(r.regular) } : {}; }, pg), 'اتعدل السعر على الموقع' + (okN ? ' ونسبة ' + K.n0(okN) + ' مبتكر' : ''), m, list.length);
    }
    // decision 1: the chips — a checkbox and the name on each; the name opens its products (a tick each) under the bar
    function catsBar(draw) {
      const redo = () => { recompute(); draw(); };
      const allOn = !pk.off.size && !pk.offP.size;
      const box = (on, mixed, label, toggle) => h('button', { type: 'button', class: 'bp-ck' + (on ? ' on' : '') + (mixed ? ' mixed' : ''), role: 'checkbox', 'aria-checked': mixed ? 'mixed' : String(on), 'aria-label': label, onClick: toggle },
        mixed ? h('span', { class: 'bp-dash', 'aria-hidden': 'true' }) : on ? Icon('check', 'sm') : null);
      const key = (n) => (n === NONE ? 'من غير قسم' : nodeName(n)); // the chip's key = the main category's name (as before)
      const chip = (k, label, n, st0, toggle, openable) => h('div', { class: 'bp-cchip' + (st0 !== 'off' ? ' on' : '') + (openable && pk.open === k ? ' open' : ''), 'data-bp-cat': k },
        box(st0 === 'on', st0 === 'mixed', label, toggle),
        h('button', { type: 'button', class: 'bp-cname', 'aria-expanded': openable ? String(pk.open === k) : null, disabled: openable ? null : '', onClick: () => { if (!openable) return; pk.open = pk.open === k ? null : k; pk.reveal = pk.open; draw(); } },
          h('span', null, label), h('span', { class: 'bp-cn' }, U.num('(' + K.n0(n) + ')')), openable ? Icon(pk.open === k ? 'chevU' : 'chevD', 'sm') : null));
      // «كل المنتجات»: off = every main category out (the open tree closes); on = back to the start (every main category in and picked)
      const chips = [chip('*', 'كل المنتجات', L0.length, allOn ? 'on' : l.length ? 'mixed' : 'off', () => { if (allOn) { ROOTS.forEach((r) => pk.off.add(r)); pk.pick.clear(); pk.open = null; } else { pk.off.clear(); pk.offP.clear(); pk.pick = new Set(ROOTS); } redo(); }, false)]
        // decision 6 (Safwat 23 Dec — «القسم اللي بعلّمه»): ticking a main category opens its sub-categories under the bar and closes the open
        // one (a main category with no subs closes it too); unticking the open one closes it — its name still opens / closes it
        .concat(ROOTS.map((r) => chip(key(r), key(r), nOf(r), stateOf(r), () => { toggleNode(r); const k = key(r);
          if (stateOf(r) !== 'off') { pk.open = kidsOf(r).length ? k : null; pk.reveal = pk.open; } else if (pk.open === k) pk.open = null;
          redo(); }, kidsOf(r).length > 0)));
      // a sub-category row: + / − (when it has subs), its tick, name and count; open = its subs (categories only — no product rows)
      // the rows look like the «الأقسام» tab (Safwat 23 Dec: «زي صفحة الاقسام سهم و الوان»): the level's beige, «-» / «--» / «---», the arrow
      // (▾, turned while closed), the count as a pill — the main category is the green head
      const lvl = (depth) => Math.min(depth + 1, 3);
      const tog = (n, open) => h('button', { type: 'button', class: 'cat-tog bp-tog', 'aria-expanded': String(open), 'aria-label': (open ? 'اقفل ' : 'افتح ') + nodeName(n),
        onClick: () => { if (open) pk.exp.delete(n); else pk.exp.add(n); draw(); } }, h('span', { class: 'chev', 'aria-hidden': 'true' }, '▾'));
      const subsWord = (k) => (k === 1 ? 'قسم فرعي' : k === 2 ? 'قسمين فرعيين' : K.n0(k) + ' أقسام فرعية');
      const pill = (k) => h('span', { class: 'bp-pill' }, U.num(K.n0(k) + ' منتج'));
      const nodeRow = (n, depth) => { const ks = kidsOf(n); const open = pk.exp.has(n); const s0 = stateOf(n); // categories only (Safwat 23 Dec: «مش عايز منتجات»)
        const row = h('div', { class: 'bp-node cat-sub lvl-' + lvl(depth) + (s0 !== 'off' ? ' on' : ''), 'data-bp-node': String(n), style: '--d:' + (depth + 1) },
          box(s0 === 'on', s0 === 'mixed', nodeName(n), () => { toggleNode(n); redo(); }),
          h('span', { class: 'cat-dash', 'aria-hidden': 'true' }, '-'.repeat(lvl(depth))),
          ks.length ? tog(n, open) : h('span', { class: 'cat-tog sp', 'aria-hidden': 'true' }),
          h('span', { class: 'bp-nname' }, nodeName(n)), ks.length ? h('span', { class: 'bp-subs' }, U.num(subsWord(ks.length))) : null,
          h('span', { class: 'grow' }), pill(nOf(n)));
        if (!open) return [row];
        return [row].concat(ks.flatMap((k) => nodeRow(k, depth + 1)), ownRow(n, depth + 1)); };
      // the products sitting in a category that has subs (not in any sub): one row «‹القسم› نفسه» — a category row, not products; while the
      // category is only partly ticked they get their price only (its own rate moves only when all of it is ticked)
      function ownRow(n, depth) { const own = direct(n); if (!own.length || !kidsOf(n).length) return [];
        const k = own.filter((p) => viaOk(p, n)).length; const s0 = !k ? 'off' : k === own.length ? 'on' : 'mixed';
        const toggle = () => { if (s0 === 'on') own.forEach((p) => pk.offP.add(String(p.id)));
          else { const offNow = !own.some((p) => viaOk(p, n)) && chainOf(n).some((x) => pk.off.has(x)); if (offNow) { tickOn(n); kidsOf(n).forEach((c) => pk.off.add(c)); } own.forEach((p) => pk.offP.delete(String(p.id))); } redo(); };
        return [h('div', { class: 'bp-node bp-own-row cat-sub lvl-' + lvl(depth) + (s0 !== 'off' ? ' on' : ''), 'data-bp-node': 'own:' + n, style: '--d:' + (depth + 1) },
          box(s0 === 'on', s0 === 'mixed', nodeName(n) + ' نفسه', toggle), h('span', { class: 'cat-dash', 'aria-hidden': 'true' }, '-'.repeat(lvl(depth))), h('span', { class: 'cat-tog sp', 'aria-hidden': 'true' }),
          h('span', { class: 'bp-nname' }, '«' + nodeName(n) + '» نفسه'), h('span', { class: 'bp-subs' }, 'من غير قسم فرعي'), h('span', { class: 'grow' }), pill(own.length))]; }
      const openRoot = ROOTS.find((r) => key(r) === pk.open && kidsOf(r).length);
      const panel = openRoot == null ? null : h('div', { class: 'bp-tree', role: 'group', 'aria-label': 'الأقسام الفرعية — ' + key(openRoot), 'data-bp-tree': key(openRoot) },
        h('div', { class: 'bp-tree-head cat-main-h' }, box(stateOf(openRoot) === 'on', stateOf(openRoot) === 'mixed', key(openRoot), () => { toggleNode(openRoot); redo(); }),
          h('b', { class: 'bp-nname' }, key(openRoot)), h('span', { class: 'bp-subs' }, U.num(subsWord(kidsOf(openRoot).length))), h('span', { class: 'grow' }), pill(nOf(openRoot)),
          U.IconButton({ icon: 'close', label: 'اقفل أقسام «' + key(openRoot) + '»', attrs: { 'data-bp-tree-x': '' }, onClick: () => { pk.open = null; draw(); } })),
        h('div', { class: 'bp-tree-note' }, 'علّم الأقسام الفرعية اللي هتتعدّل — ' + (f0() === 'rate' ? 'نسبة القسم المتعلّم بس هي اللي بتتغيّر' : 'منتجات المتعلّم بس اللي بتتعدّل')),
        kidsOf(openRoot).flatMap((k) => nodeRow(k, 0)), ownRow(openRoot, 0));
      // the bar keeps its place across the form's redraws (it was back at its start after every tick — the open chip half hidden), and a
      // chip that just opened comes fully into view (the form's body is replaced synchronously: the microtask runs once it is in the page)
      const bar = h('div', { class: 'bp-cats-bar', role: 'group', 'aria-label': 'الأقسام', 'data-bp-cats': '' }, chips);
      bar.addEventListener('scroll', () => { pk.x = bar.scrollLeft; }, { passive: true });
      queueMicrotask(() => { if (!bar.isConnected) return; bar.scrollLeft = pk.x; const rv = pk.reveal; pk.reveal = null; if (rv == null) return;
        const c = [...bar.querySelectorAll('[data-bp-cat]')].find((x) => x.getAttribute('data-bp-cat') === rv); if (!c) return;
        const br = bar.getBoundingClientRect(); const cr = c.getBoundingClientRect(); const pad = 12;
        if (cr.left < br.left + pad) bar.scrollLeft -= br.left + pad - cr.left; else if (cr.right > br.right - pad) bar.scrollLeft += cr.right - (br.right - pad);
        pk.x = bar.scrollLeft; });
      return U.FieldShell({ id: 'bp-cats', label: h('span', null, 'الأقسام', h('small', { class: 'help' }, U.num(' — ' + K.n0(l.length) + ' من ' + K.n0(L0.length) + ' منتج متحدد'))) },
        h('div', { class: 'bp-cats-wrap' }, bar, panel));
    }
    let f0 = () => '';
    // the owner 16 Nov («كاتب نسبة ابتكر هزودها مثلا 10% ليه ظاهرلي انها هتزيد 4% من 40 بقت 44 بدل 50»): Ibtekr's rate and the fake
    // discount are percentages already — the amount moves them by points (40% + 10 = 50%); «نسبة % / قيمة» is for the maker price only
    const unitOf = (f) => (f.target === 'vendor' ? f.mode : 'value');
    K.form({ title: 'تعديل سعر ' + (simple.length === 1 ? 'منتج' : simple.length + ' منتجات'), wide: 'bp-modal', values: { target: TG[0][0], dir: '1', mode: 'pct', amount: '10' },
      submitLabel: (f) => (f.target === 'rate' && Number(f.amount) > 0 && plansOf({ target: 'rate', mode: unitOf(f), dir: Number(f.dir), amount: Number(f.amount) }).some((x) => x.plan && x.plan.changed) ? 'طبّق السعر والنسبة' : 'طبّق السعر'),
      fields: (f, e, set, draw) => { f0 = () => f.target; const opt = { target: f.target, mode: unitOf(f), dir: Number(f.dir), amount: Number(f.amount) }; const ok = Number(f.amount) > 0;
        // the owner 17 Nov («زودلي عمودى لل sku و عمود للمبتكر بشكل احترافي و منظم»): the product with its picture, then its SKU and maker
        const more = f.target === 'rate' && ok ? extrasFor(opt) : []; const shown = items.concat(more);
        const rows = ok ? shown.slice(0, 8).map((p) => { const r = next(p, opt); return [h('span', { class: 'prod bp-prod' }, Thumb(p.img), h('b', null, nameOf(p))), h('span', { dir: 'ltr', class: 'bp-sku' }, p.sku || '—'), h('span', { class: 'bp-maker' }, p.vendor || '—'), !r ? 'مالوش نسبة ظاهرة' : f.target === 'vendor' ? K.n0(p.vendorPrice) + ' ← ' + K.n0(r.vendorPrice) : f.target === 'rate' ? p.rate + '% ← ' + r.rate + '%' : p.disc + '% ← ' + r.disc + '%', r ? K.n0(p.sale) + ' ← ' + K.n0(r.sale) : '—']; }) : [];
        const seg = (key, opts) => h('div', { class: 'chips', role: 'radiogroup' }, opts.map(([v, lab]) => chipBtn(lab, f[key] === v, () => { f[key] = v; draw(); }, { role: 'radio', 'aria-checked': String(f[key] === v) })));
        return [U.FieldShell({ id: 'bp-t', label: 'تعدّل إيه؟', required: true, help: (C.commission ? 'سعر المبتكر أو النسبة بيحسبوا سعر البيع (لفوق لأقرب 10) وقبل الخصم (' + (fakeNow() ? 'بشرايح «الخصم الوهمي»' : '+15–30% عشوائي') + ') · النسبة والخصم بالنقط (%)' : 'الخصم الوهمي بيغيّر السعر قبل الخصم بس — سعر البيع زي ما هو') }, seg('target', TG)),
          K.two(U.FieldShell({ id: 'bp-d', label: 'زيادة ولا نقص' }, seg('dir', [['1', 'زيادة'], ['-1', 'نقص']])), f.target === 'vendor' ? U.FieldShell({ id: 'bp-m', label: 'بنسبة ولا بقيمة' }, seg('mode', [['pct', 'نسبة %'], ['value', 'قيمة (ج.م)']])) : null),
          K.field.text('amount', 'المقدار', f, e, (k, v) => { set(k, v); draw(); }, { required: true, inputmode: 'numeric', help: f.target === 'vendor' ? 'مثال: 10' + (f.mode === 'pct' ? '%' : ' ج.م') + ' ' + (f.dir === '1' ? 'زيادة' : 'نقص') + ' على سعر المبتكر' : 'بالنقط: 10 ' + (f.dir === '1' ? 'زيادة يعني 40% تبقى 50%' : 'نقص يعني 40% تبقى 30%') + ' (' + TG.find((x) => x[0] === f.target)[1] + ')' }),
          L0.length > 1 ? catsBar(draw) : null,
          f.target === 'rate' && ok && makers.length ? makersBox(opt) : null,
          rows.length ? U.FieldShell({ id: 'bp-p', label: h('span', null, 'قبل ← بعد', shown.length > rows.length ? U.num(' (أول ' + rows.length + ' من ' + shown.length + ')') : null) }, h('div', { class: 'bp-preview' }, U.Table({ cls: 'dt', headers: ['المنتج', 'SKU', 'المبتكر', TG.find((x) => x[0] === f.target)[1], 'سعر البيع'], rows }))) : null,
          U.InlineNote({ children: 'هيتطبق على ' + simple.length + ' منتجات وبيتحدث على ووكومرس بعد التأكيد.' + (simple.length < l.length ? ' (' + (l.length - simple.length) + ' Variable أو من غير سعر برّه التعديل ده.)' : '') }),
          more.length ? h('div', { 'data-bp-extra': String(more.length) }, U.InlineNote({ kind: 'warning', children: U.num('و' + more.length + ' منتج تاني للمبتكر في نفس القسم مش متحدد — نسبة القسم بتتغيّر عليهم كمان فسعرهم هيتحسب على النسبة الجديدة.') })) : null]; },
      validate: (f) => { if (!items.length) return { amount: 'اختار قسم أو منتج واحد على الأقل من الأقسام' }; if (!(Number(f.amount) > 0)) return { amount: 'اكتب رقم أكبر من صفر' };
        if (f.target === 'rate' && plansOf({ target: 'rate', mode: unitOf(f), dir: Number(f.dir), amount: Number(f.amount) }).some((x) => x.plan && x.plan.over)) return { amount: 'النسبة الجديدة هتعدّي 65% عند مبتكر — قلّل المقدار' };
        return {}; },
      submit: (f, m) => { const o = { target: f.target, mode: unitOf(f), dir: Number(f.dir), amount: Number(f.amount) };
        if (f.target === 'rate' && plansOf(o).some((x) => x.plan && x.plan.changed)) { applyRates(o, m); return false; }
        write((pg) => batch(items, (p) => { const r = next(p, o); return r ? { sale_price: String(r.sale), regular_price: String(r.regular) } : {}; }, pg), 'اتعدل السعر على الموقع', m, items.length); return false; } });
  }
  // bulk stock (Figma 703:4703): الكمية / زوّد-قلّل / حسب الطلب، والتنبيه 0–5 (decision 8) — and from Safwat 21 Dec (product-stock
  // decision 17) the popup asks first where the stock is: «عندنا» (pieces received into the hub as «متاح للبيع» — أمانة or ملك ابتكر —
  // through IBInventory.addLot, no place asked: it is optional), «عند المبتكر» (the maker's ready pieces, product_stock_set), or the old
  // «على الموقع بإيدك» (the site's own quantity for the Simple products that do not speak); a row per SKU — a Variable product a row per
  // variation (read live, up to 15 products) — then «يسمع على الموقع؟» and «لما يخلص» (setSiteSync per product)
  function bulkStock(l) {
    const P = PR(); const C = can(); const INV = window.IBInventory; const invOk = !!(INV && INV.can && INV.can().edit && INV.addLot);
    const simple = l.filter((p) => p.type !== 'Variable'); const vars = l.filter((p) => p.type === 'Variable'); const capVar = vars.slice(0, 15);
    const siteSimple = simple.filter((p) => !realOf(p).sync);
    const varName = (v) => (v.attributes || []).map((a) => a.option).filter(Boolean).join(' · ');
    const rowsOf = (f) => simple.filter((p) => p.sku).map((p) => ({ sku: p.sku, name: nameOf(p), pid: p.id, vendorId: p.vendorId, vid: null })).concat(f.vr || []);
    const pick = (f, r) => (f.q[r.sku] != null ? f.q[r.sku] : f.where === 'maker' ? String(P.stockOf(r.sku).maker || 0) : '');
    const num4 = (x) => /^\d{1,4}$/.test(digits(String(x || '').trim()));
    K.form({ title: 'تعديل مخزون ' + (l.length === 1 ? 'منتج' : l.length + ' منتجات'), wide: true,
      values: { where: invOk ? 'hub' : 'maker', own: 'أمانة', sync: false, when: 'demand', mode: 'set', qty: '10', alert: '3', q: {}, vr: capVar.length ? null : [] },
      submitLabel: (f) => (f.where === 'site' ? 'احفظ المخزون' : f.where === 'hub' ? 'سجّل في المخزن' : 'احفظ'),
      fields: (f, e, set, draw) => {
        if (f.vr == null && !f._ld) { f._ld = true;
          Promise.all(capVar.map((p) => P.fetchLive(p.id).then((r) => (r && r.ok ? r.variations : []).filter((v) => v && v.sku).map((v) => ({ sku: v.sku, name: nameOf(p) + (varName(v) ? ' — ' + varName(v) : ''), pid: p.id, vendorId: p.vendorId, vid: v.id }))).catch(() => [])))
            .then((ls) => { f.vr = [].concat(...ls); draw(); }); }
        const where = [{ value: 'hub', label: 'عندنا في المخزن', hint: invOk ? 'بتتسجّل قطع «متاح للبيع» في المخزن — المكان بتحطه بعدين من المخزن لو عايز.' : 'محتاج صلاحية «تعديل المخزن».' },
          { value: 'maker', label: 'عند المبتكر', hint: 'قطع جاهزة عنده — الرقم بيتكتب على المنتج ومابيدخلش المخزن.' },
          { value: 'site', label: 'على الموقع بإيدك', hint: 'الكمية على ووكومرس نفسه للمنتجات الـ Simple اللي مش بتسمع من المخزون.' }];
        const out = [K.Radios({ label: 'فين المخزون؟', value: f.where, onChange: (v) => { if (v === 'hub' && !invOk) { K.toast('محتاج صلاحية «تعديل المخزن»', 'error'); return; } f.q = {}; set('where', v, true); }, options: where })];
        if (f.where === 'site') {
          if (!siteSimple.length) out.push(U.InlineNote({ kind: 'warning', children: 'مفيش منتج Simple هنا الكمية بتاعته بتتكتب بإيدك — الـ Variable لكل تركيبة من صفحة المنتج، واللي بيسمع على الموقع بيتظبط لوحده.' }));
          else out.push(K.Radios({ value: f.mode, onChange: (v) => set('mode', v, true), options: [{ value: 'set', label: 'حدد الكمية' }, { value: 'add', label: 'زوّد / قلّل' }, { value: 'demand', label: 'حسب الطلب (بيتصنع بعد الأوردر)', hint: 'المنتج يفضل متاح للشراء ومدة التصنيع بتظهر للعميل.' }] }),
            f.mode !== 'demand' ? K.field.text('qty', f.mode === 'add' ? 'الزيادة (سالب للنقص)' : 'الكمية', f, e, set, { required: true, inputmode: 'numeric' }) : null,
            // comments decision 60 (the owner 15 Nov — «التنبيه يتشال لو اخترت تعديل المخزون حسب الطلب»): no quantity = nothing to warn about
            f.mode !== 'demand' ? K.field.select('alert', 'التنبيه: نبّهني لما الكمية توصل لـ', ['0', '1', '2', '3', '4', '5'].map((x) => ({ value: x, label: x === '0' ? '0 — من غير تنبيه' : x + (x === '1' ? ' قطعة' : ' قطع') })), f, e, set, { help: 'من 0 لـ 5' }) : null,
            siteSimple.length < l.length ? U.InlineNote({ children: (l.length - siteSimple.length) + ' منتج برّه التعديل ده — الـ Variable مخزونهم لكل تركيبة، واللي بيسمع على الموقع بيتظبط لوحده.' }) : null);
          return out;
        }
        if (f.where === 'hub') out.push(K.Radios({ label: 'القطع دي', value: f.own, onChange: (v) => set('own', v, true), options: [{ value: 'أمانة', label: 'أمانة', hint: 'بتاعة المبتكر — فلوسها بعد البيع' }, { value: 'ملك', label: 'ملك ابتكر', hint: 'دفعنا تمنها' }] }));
        if (f.vr == null) out.push(U.InlineNote({ children: 'بنقرا تركيبات المنتجات الـ Variable من الموقع…' }));
        const rows = rowsOf(f);
        if (!rows.length && f.vr != null) out.push(U.InlineNote({ kind: 'warning', children: 'المنتجات دي من غير SKU — حط لها SKU الأول عشان مخزونها يتحسب.' }));
        else if (rows.length) {
          const t = U.Table({ cls: 'dt stk-bulk', headers: ['المنتج', 'SKU', f.where === 'hub' ? 'عندنا دلوقتي' : 'عند المبتكر دلوقتي', f.where === 'hub' ? 'قطع جديدة' : 'العدد'],
            rows: rows.map((r, i) => { const x = P.stockOf(r.sku);
              return [h('span', { class: 't-small' }, r.name), h('span', { dir: 'ltr', class: 't-small' }, r.sku), K.Num(K.n0(f.where === 'hub' ? x.hub : x.maker)),
                U.TextInput({ id: 'bq' + i, label: '', value: pick(f, r), inputmode: 'numeric', placeholder: f.where === 'hub' ? '0' : '', onInput: (v) => { f.q[r.sku] = v; } })]; }) });
          t.setAttribute('data-no-tq', ''); t.setAttribute('data-no-cols', ''); out.push(h('div', { class: 'stk-bulk-wrap', 'data-stk-bulk': f.where }, t));
        }
        if (vars.length > capVar.length) out.push(U.InlineNote({ children: (vars.length - capVar.length) + ' منتج Variable زيادة عن 15 — عدّلهم على دفعة تانية.' }));
        if (e.q) out.push(h('div', { class: 'err-msg', role: 'alert' }, e.q));
        if (C.edit) {
          out.push(K.Checkbox({ label: 'المخزون ده يسمع على الموقع (الكمية = عندنا + عند المبتكر)', checked: !!f.sync, onChange: (v) => set('sync', v, true) }));
          if (f.sync) out.push(K.Radios({ label: 'لما يخلص', value: f.when, onChange: (v) => set('when', v, true), options: [{ value: 'out', label: 'يبان «نفد» (Out of stock) على الموقع' }, { value: 'demand', label: 'يرجع حسب الطلب زي ما كان' }] }));
        }
        return out;
      },
      validate: (f) => {
        if (f.where === 'site') { if (!siteSimple.length) return { qty: 'مفيش منتجات هنا تتعدّل كده' }; return f.mode === 'demand' ? {} : !/^-?\d+$/.test(String(f.qty).trim()) || (f.mode === 'set' && Number(f.qty) < 0) ? { qty: 'اكتب رقم صحيح' } : {}; }
        if (f.vr == null) return { q: 'استنى لحد ما التركيبات تتقري' };
        const typed = Object.keys(f.q).filter((k) => String(f.q[k]).trim() !== '');
        if (typed.some((k) => !num4(f.q[k]))) return { q: 'اكتب رقم من 0 لـ 9999 في كل خانة' };
        if (f.where === 'hub' && !typed.some((k) => Number(digits(f.q[k])) > 0) && !f.sync) return { q: 'اكتب عدد القطع الجديدة لمنتج واحد على الأقل' };
        if (f.where === 'maker' && !typed.length && !f.sync) return { q: 'غيّر عدد منتج واحد على الأقل' };
        return {};
      },
      submit: (f, m) => {
        if (f.where === 'site') { const alert = Number(f.alert);
          write((pg) => batch(siteSimple, (p) => (f.mode === 'demand' ? { manage_stock: false, stock_status: 'onbackorder' }
            : { manage_stock: true, stock_quantity: Math.max(0, f.mode === 'add' ? (p.stock || 0) + Number(f.qty) : Number(f.qty)), backorders: 'no', low_stock_amount: alert }), pg), 'اتحفظ المخزون على ووكومرس', m, siteSimple.length); return false; }
        if (m._busy) return false; m._busy = true;
        (async () => {
          const rows = rowsOf(f); let ok = 0; let bad = 0; const touched = [];
          for (const r of rows) {
            const raw = f.q[r.sku]; if (raw == null || String(raw).trim() === '') continue; const n = Number(digits(raw));
            if (f.where === 'hub') { if (!(n > 0)) continue;
              const res = await INV.addLot({ key: INV.newKey(), sku: r.sku, name: r.name, vendorId: r.vendorId, reason: 'متاح للبيع', status: 'متاح', mode: f.own, since: INV.today(), cost: 0, note: 'من صفحة المنتجات' },
                { type: 'in', qty: n, label: 'دخول — للبيع', reason: 'متاح للبيع', ref: '—' });
              if (res && res.ok) { ok++; touched.push(r.sku); } else bad++;
            } else { if (n === (P.stockOf(r.sku).maker || 0)) continue; const res = await P.setMakerStock([r.sku], n); if (res.ok) { ok++; touched.push(r.sku); } else bad++; }
          }
          if (f.where === 'hub') { await P.loadStock(); if (touched.length) await P.pushStock(touched); }
          let syncBad = 0;
          if (f.sync) { const by = new Map(); rows.forEach((r) => { if (!by.has(r.pid)) by.set(r.pid, []); by.get(r.pid).push({ sku: r.sku, variationId: r.vid }); });
            for (const [pid, items] of by) { const res = await P.setSiteSync(pid, items, true, f.when); if (!res.ok) syncBad++; } }
          m._busy = false; st.sel.clear(); m.close(); R();
          const what = f.where === 'hub' ? 'اتسجّل في المخزن ' + K.n0(ok) + ' منتج' : 'اتحفظ «عند المبتكر» لـ ' + K.n0(ok) + ' منتج';
          K.toast(what + (f.sync ? ' — والمخزون بقى يسمع على الموقع' : '') + (bad || syncBad ? ' — ماتحفظش في ' + K.n0(bad + syncBad) : ''), bad || syncBad ? 'error' : 'success');
        })();
        return false;
      } });
  }
  // the owner (1 Nov): the products' maker on the site — Dokan's post_author, the studio's own way (products.bulk, like the
  // other bulk writes); the brand shown on the product, the price and the SKU stay
  function moveVendor(l, opts = {}) {
    const skip = new Set((opts.exclude || []).map(String));
    const V = window.IBVendors; const vendors = (V && V.store && V.store.all ? V.store.all() : []).filter((v) => v.wooVendorId && !skip.has(String(v.id))).sort((a, b) => a.name.localeCompare(b.name));
    if (!vendors.length) { K.toast('مفيش مبتكرين بمتجر على الموقع لسه', 'error'); return; }
    K.form({ title: 'نقل ' + (l.length === 1 ? 'منتج' : l.length + ' منتجات') + ' لمبتكر تاني', values: { vendor: '' }, submitLabel: 'انقل المنتجات',
      note: h('p', { class: 't-small help', style: 'margin:0' }, names(l)),
      fields: (f, e, set) => [K.field.select('vendor', 'المبتكر الجديد', vendors.map((v) => ({ value: String(v.id), label: v.name })), f, e, set, { required: true, help: 'المبتكر اللي بيتحاسب على المنتج (متجره على Dokan) — المنتج وترجمته العربي بيتنقلوا.' }),
        U.InlineNote({ kind: 'warning', children: 'البراند الظاهر على المنتج والسعر والـ SKU مش بيتغيروا — المتجر بس.' })],
      validate: (f) => K.req(f, ['vendor'], { vendor: 'اختار المبتكر' }),
      submit: (f, m) => { write(() => PR().moveVendor(l.map((p) => p.id), f.vendor), 'اتنقلوا لـ ' + ((vendors.find((v) => String(v.id) === f.vendor) || {}).name || 'المبتكر'), m, l.length).then((ok) => { if (ok && opts.after) opts.after(); }); return false; } });
  }
  // phase 5.5 (the owner's prototype v2, 31 Oct): the makers page and the maker's drawer act on his products with this page's own popups
  const makerItems = (ids) => { const S = new Set((ids || []).map(String)); return PR() && PR().state() === 'ready' ? PR().list().filter((p) => p.vendorId && S.has(String(p.vendorId))) : []; };
  function copyLinks(l) {
    const text = l.map((p) => p.permalink).filter(Boolean).join('\n'); if (!text) { K.toast('المنتجات دي ملهاش رابط على الموقع لسه', 'error'); return; }
    window.__lastCopy = text; const ok = () => K.toast(l.length === 1 ? 'اتنسخ رابط المنتج' : 'اتنسخت ' + l.length + ' روابط', 'success');
    try { navigator.clipboard.writeText(text).then(ok, ok); } catch (e) { ok(); }
  }
  // the records filtered on one maker (his name, as the «المبتكر» select filters)
  function openRecords(filter) {
    if (PR()) PR().ensure();
    st.status = 'all'; st.q = ''; st.sel.clear(); st.f = { vendor: filter && filter.vendor ? [filter.vendor] : [], brand: [], category: [], stock: [], type: [], status: [], price: [], sales: [], size: [] };
    go('products-records');
  }
  const makerMove = (ids, after) => { const l = makerItems(ids); if (!l.length) { K.toast((ids.length === 1 ? 'المبتكر ده ملوش' : 'المبتكرين دول ملهمش') + ' منتجات على الموقع', 'error'); return; } moveVendor(l, { exclude: ids, after }); };
  const makerPrice = (ids) => { const l = makerItems(ids); if (!l.length) { K.toast((ids.length === 1 ? 'المبتكر ده ملوش' : 'المبتكرين دول ملهمش') + ' منتجات على الموقع', 'error'); return; } bulkPrice(l); };
  // the owner (2 Nov): the maker on the product page itself — a select of the makers with a store; a change moves the product
  // (and its Arabic translation) on the site at once through products_vendor (products.bulk), after a confirmation; it is not
  // part of «احفظ على الموقع» (another permission, another write), so unsaved edits are saved first
  // phase 13 decision 52 (owner 10 Nov — «Maker + product override»): the product's own making days for the sub-order delay; empty =
  // the maker's «مدة التجهيز». Saved on its own when the field is left (IBProducts.setLeadDays), not with «احفظ على الموقع» — the
  // site does not hold it.
  const leadSt = { id: null, v: undefined, busy: false };
  function leadField(id, rec, C) {
    const V = window.IBVendors; const mk = rec && rec.vendorId && V && V.store && V.store.get ? V.store.get(rec.vendorId) : null; const makerDays = mk && mk.leadDays ? mk.leadDays : 7;
    if (leadSt.id !== String(id)) { leadSt.id = String(id); leadSt.v = undefined; PR().leadDays(id).then((v) => { if (leadSt.id === String(id)) { leadSt.v = v; R(); } }); }
    let typed = leadSt.v == null ? '' : String(leadSt.v);
    const el = U.TextInput({ id: 'e-lead', label: 'مدة التصنيع (يوم)', value: typed, inputmode: 'numeric', placeholder: 'مدة المبتكر: ' + makerDays, disabled: !C.edit || leadSt.busy || leadSt.v === undefined,
      help: C.edit ? 'للتأخير في الأوردرات: لو فاضية بتتحسب مدة المبتكر (' + makerDays + ' يوم). بتتحفظ لوحدها أول ما تسيب الخانة' : 'تعديلها محتاج صلاحية تعديل المنتجات', onInput: (v) => { typed = v; } });
    const input = el.querySelector('input');
    if (input) input.addEventListener('change', async () => {
      const raw = String(typed).trim(); const next = raw === '' ? null : Number(raw.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      if ((next === null && leadSt.v == null) || next === leadSt.v) return;
      leadSt.busy = true; const r = await PR().setLeadDays(id, next); leadSt.busy = false;
      if (r.ok) { leadSt.v = r.days; K.toast(r.days == null ? 'رجعت لمدة المبتكر (' + makerDays + ' يوم)' : 'اتحفظت مدة التصنيع: ' + r.days + ' يوم', 'success'); }
      else K.toast(r.message || (r.reason === 'forbidden' ? 'مفيش صلاحية' : 'ماتحفظتش — جرّب تاني'), 'error');
      R();
    });
    return el;
  }
  function makerField(id, p, rec, C) {
    const V = window.IBVendors; const makers = (V && V.store && V.store.all ? V.store.all() : []).filter((v) => v.wooVendorId).sort((a, b) => a.name.localeCompare(b.name));
    const byStore = p.store && p.store.id != null ? makers.find((v) => Number(v.wooVendorId) === Number(p.store.id)) : null;
    const cur = rec && rec.vendorId && makers.some((v) => String(v.id) === String(rec.vendorId)) ? String(rec.vendorId) : byStore ? String(byStore.id) : '';
    const curName = (rec && rec.vendor) || (p.store && p.store.shop_name) || '';
    const opts = (cur ? [] : [{ value: '', label: curName || '—' }]).concat(makers.map((v) => ({ value: String(v.id), label: v.name })));
    const move = (v) => {
      const to = makers.find((m) => String(m.id) === v); if (!to) { R(); return; }
      if (dirtyCount()) { K.toast('احفظ تعديلاتك الأول وبعدين غيّر المبتكر', 'error'); R(); return; }
      K.confirm({ title: 'نقل المنتج لـ «' + to.name + '»؟', text: 'المنتج وترجمته العربي هيتنقلوا لمتجر المبتكر ده على Dokan دلوقتي. البراند الظاهر على المنتج والسعر والـ SKU مش بيتغيروا.', okLabel: 'انقل المنتج',
        onOk: async () => { const ok = await write(() => PR().moveVendor([id], v), 'اتنقل لـ ' + to.name, null, 1); if (ok) { st.live = null; st.liveFor = null; fetchLive(id); } R(); } });
      R(); // the select shows the current maker until the move is confirmed and done
    };
    return U.Select({ id: 'e-maker', label: 'المبتكر (متجر Dokan)', options: opts, value: cur, disabled: !C.bulk || st.saving || !makers.length,
      help: C.bulk ? 'تغييره بينقل المنتج على الموقع فورًا' : 'نقل المنتج لمبتكر تاني محتاج صلاحية التعديل الجماعي', onChange: (v) => { if (v && v !== cur) move(v); } });
  }
  // the owner (1 Nov): the categories picked on the site's tree (the studio's picker — a search box, the branches with +/−, a
  // child ticks its parents), several at once; add / replace / remove
  function changeCat(l) {
    const cats = PR().categories(); const pathOf = (id) => ((cats.find((c) => c.id === Number(id)) || {}).path || String(id));
    let chosen = [];
    K.form({ title: 'تغيير قسم ' + (l.length === 1 ? 'منتج' : l.length + ' منتجات'), values: { mode: 'add' }, submitLabel: 'غيّر القسم', wide: true,
      fields: (f, e, set, draw) => [U.FieldShell({ id: 'cc-cats', label: 'الأقسام', required: true, error: e.cats, help: 'اكتب اسم القسم في البحث وهيظهر مع شجرته — علّم اللي عايزه، والفرعي بيعلّم اللي فوقه لوحده.' },
          h('div', { class: 'chips', 'data-cc-chosen': '' }, chosen.map((id) => h('span', { class: 'chip', title: pathOf(id) }, pathOf(id))),
            Button({ size: 'sm', label: chosen.length ? 'عدّل الأقسام' : 'اختار الأقسام من الشجرة', attrs: { 'data-cc-pick': '' }, onClick: () => { const PK = window.IBCatsPicker; if (!PK) { K.toast(MSG.network, 'error'); return; } PK('أقسام ' + (l.length === 1 ? nameOf(l[0]) : l.length + ' منتجات'), chosen, (ids) => { chosen = ids.map(Number); delete e.cats; draw(); }, { noNew: true }); } }))), // B4: no «+ قسم جديد» here
        K.Radios({ value: f.mode, onChange: (v) => { f.mode = v; draw(); }, options: [{ value: 'add', label: 'ضيفها جنب الأقسام الحالية', hint: 'المنتج هيظهر في كلهم' }, { value: 'replace', label: 'بدّل الأقسام الحالية بيها' }, { value: 'remove', label: 'شيلها من المنتجات' }] })],
      validate: () => (chosen.length ? {} : { cats: 'اختار قسم على الأقل' }),
      submit: (f, m) => { const ids = chosen.slice();
        write((pg) => batch(l, (p) => { const cur = p.categoryIds; const nx = f.mode === 'replace' ? ids : f.mode === 'remove' ? cur.filter((x) => !ids.includes(x)) : [...new Set(cur.concat(ids))]; return nx.length && nx.join() !== cur.join() ? { categories: nx } : {}; }, pg), 'اتغير القسم', m, l.length); return false; } });
  }

  // ---------------- edit (the product live from the site) ----------------
  function fetchLive(id) {
    if (st.loadingLive) return;
    st.loadingLive = true; st.liveErr = '';
    PR().fetchLive(id).then((r) => {
      st.loadingLive = false;
      if (st.editId !== id) return;
      if (!r.ok) { st.liveErr = fail(r); } else { st.live = r; st.liveFor = id; st.draft = toDraft_(r); resetCalc(); }
      if (window.IBPages.current === 'products' && st.view === 'edit') R();
    });
  }
  const s = (v) => (v == null ? '' : String(v));
  function toDraft_(r) {
    const p = r.product; const ar = r.ar || {};
    return { name: p.name, sku: p.sku, status: p.status, featured: p.featured, weight: p.weight, regular: p.regular_price, sale: p.sale_price, manage: p.manage_stock, qty: s(p.stock_quantity),
      onDemand: p.stock_status === 'onbackorder' || (p.manage_stock && p.backorders && p.backorders !== 'no'), alert: s(p.low_stock_amount), cats: p.categories.map((c) => c.id), brands: p.brands.map((b) => b.id),
      images: p.images.map((i) => i.id), short: p.short_description, desc: p.description, arName: s(ar.name), arShort: s(ar.short_description), arDesc: s(ar.description),
      seoTitle: s(p.seo_title), seoDesc: s(p.seo_description), arSeoTitle: s(ar.seo_title), arSeoDesc: s(ar.seo_description),
      vars: r.variations.map((v) => ({ id: v.id, regular: v.regular_price, sale: v.sale_price, qty: s(v.stock_quantity), onDemand: v.stock_status === 'onbackorder' || (v.manage_stock && v.backorders && v.backorders !== 'no') })) };
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // the changes of the draft against the product as it was read → { fields, ar, variations } (only what changed)
  // product-stock decision 20: while the site takes its stock from «الجاهز فعلًا» (auto), no stock field of the site is ever sent by
  // hand — the product's own (siteLocked) or a variation that speaks (its SKU synced): a figure typed before the switch never overwrites
  // the server's
  const syncedSku = (sku) => !!(sku && PR().stockReady && PR().stockReady() && PR().stockOf && PR().stockOf(sku).sync);
  function changes() {
    const d = st.draft, o = toDraft_(st.live); const fields = {}; const ar = {}; const variations = [];
    const locked = siteLocked(st.live.product);
    if (d.name !== o.name) fields.name = d.name.trim();
    if (d.sku !== o.sku) fields.sku = d.sku.trim();
    if (d.status !== o.status) fields.status = d.status;
    if (d.featured !== o.featured) fields.featured = d.featured;
    if (d.weight !== o.weight) fields.weight = d.weight.trim();
    if (d.regular !== o.regular) fields.regular_price = d.regular.trim();
    if (d.sale !== o.sale) fields.sale_price = d.sale.trim();
    if (!locked && (d.onDemand !== o.onDemand || (!d.onDemand && (d.qty !== o.qty || d.manage !== o.manage)))) {
      if (d.onDemand) Object.assign(fields, { manage_stock: false, stock_status: 'onbackorder' });
      else if (d.manage) Object.assign(fields, { manage_stock: true, stock_quantity: Number(d.qty) || 0, backorders: 'no' });
      else Object.assign(fields, { manage_stock: false, stock_status: 'instock' });
    }
    if (!locked && d.alert !== o.alert) fields.low_stock_amount = d.alert === '' ? null : Number(d.alert);
    if (!same(d.cats, o.cats)) fields.categories = d.cats.slice();
    if (!same(d.brands, o.brands)) fields.brands = d.brands.slice();
    if (!same(d.images, o.images)) fields.images = d.images.slice();
    if (d.short !== o.short) fields.short_description = d.short;
    if (d.desc !== o.desc) fields.description = d.desc;
    if (d.arName !== o.arName) ar.name = d.arName.trim();
    if (d.arShort !== o.arShort) ar.short_description = d.arShort;
    if (d.arDesc !== o.arDesc) ar.description = d.arDesc;
    if (d.seoTitle !== o.seoTitle) fields.seo_title = d.seoTitle.trim();
    if (d.seoDesc !== o.seoDesc) fields.seo_description = d.seoDesc.trim();
    if (d.arSeoTitle !== o.arSeoTitle) ar.seo_title = d.arSeoTitle.trim();
    if (d.arSeoDesc !== o.arSeoDesc) ar.seo_description = d.arSeoDesc.trim();
    d.vars.forEach((v, i) => { const w = o.vars[i]; if (!w || same(v, w)) return; const x = { id: v.id }; const lv = (st.live.variations || [])[i];
      if (v.regular !== w.regular) x.regular_price = v.regular.trim(); if (v.sale !== w.sale) x.sale_price = v.sale.trim();
      if (!(lv && syncedSku(lv.sku)) && (v.onDemand !== w.onDemand || v.qty !== w.qty)) Object.assign(x, v.onDemand ? { manage_stock: false, stock_status: 'onbackorder' } : { manage_stock: true, stock_quantity: Number(v.qty) || 0, backorders: 'no' });
      if (Object.keys(x).length > 1) variations.push(x); });
    return { fields, ar, variations };
  }
  const dirtyCount = () => { if (!st.draft || !st.live) return 0; const c = changes(); return Object.keys(c.fields).length + Object.keys(c.ar).length + c.variations.length; };
  const NUM = /^\s*\d+(\.\d{1,2})?\s*$/;
  function checkDraft() {
    const d = st.draft; const e = {};
    if (!d.name.trim()) e.name = 'الاسم مطلوب';
    if (/[<>]/.test(d.name) || /[<>]/.test(d.arName)) e.name = 'الاسم مايكونش فيه < أو >';
    if (d.regular.trim() && !NUM.test(d.regular)) e.regular = 'اكتب رقم';
    if (d.sale.trim() && !NUM.test(d.sale)) e.sale = 'اكتب رقم';
    if (!e.regular && !e.sale && d.sale.trim() && d.regular.trim() && Number(d.sale) > Number(d.regular)) e.sale = 'سعر البيع أكبر من السعر قبل الخصم';
    if (!siteLocked(st.live.product) && !d.onDemand && d.manage && !/^\s*\d+\s*$/.test(d.qty)) e.qty = 'اكتب رقم صحيح';
    if (d.weight.trim() && !/^\s*\d{1,5}(\.\d{1,3})?\s*$/.test(d.weight)) e.weight = 'اكتب الوزن بالكيلو (رقم)';
    // phase 5.1: SEO is plain text (the server refuses < >), at most 200 / 500 characters, and only the Rank Math
    // variables of SEO_VARS in _shared/woo-products.js: with those taken out, a `%` must be followed by a space or end the text
    const SEO_VARS = ['title', 'sep', 'sitename', 'sitedesc', 'excerpt', 'primary_category', 'category', 'wc_price', 'wc_sku', 'wc_brand', 'currentyear', 'currentmonth'];
    const varRe = new RegExp('%(?:' + SEO_VARS.join('|') + ')%', 'g');
    for (const [k, max] of [['seoTitle', 200], ['seoDesc', 500], ['arSeoTitle', 200], ['arSeoDesc', 500]]) {
      const bad = /%\S+/.exec(d[k].replace(varRe, ' '));
      if (/[<>]/.test(d[k])) e[k] = 'من غير < أو >'; else if (d[k].trim().length > max) e[k] = 'أطول من ' + max + ' حرف';
      else if (bad) e[k] = '«' + bad[0] + '» مش مسموح: بعد % لازم مسافة، والمتغيرات المسموحة بس ' + SEO_VARS.map((v) => '%' + v + '%').join(' ');
    }
    return e;
  }
  async function save() {
    const errs = checkDraft(); st.errs = errs;
    if (Object.keys(errs).length) { K.toast('صحّح الحقول اللي عليها علامة', 'error'); R(); return; }
    const c = changes(); if (!Object.keys(c.fields).length && !Object.keys(c.ar).length && !c.variations.length) { K.toast('مافيش تعديلات'); return; }
    if (st.saving) return; st.saving = true; R();
    const r = await PR().save(st.editId, c);
    st.saving = false;
    if (!r.ok) { K.toast(fail(r), 'error'); R(); return; }
    if (r.result === 'skipped') { K.toast(MSG[r.reason] || MSG.push_disabled, 'error'); R(); return; }
    const ba = brandAttrNote(r.brandAttr); const vf = r.counts && r.counts.variations_failed;
    K.toast((vf ? 'اتحفظ — بس ' + vf + ' تركيبة ماتحفظتش' : 'اتحفظ على الموقع') + (ba ? ' — ' + ba : ''), vf || ba ? 'error' : 'success');
    st.live = null; st.draft = null; st.liveFor = null; st.errs = {}; fetchLive(st.editId); R();
  }
  const discard = () => { st.draft = toDraft_(st.live); st.errs = {}; resetCalc(); R(); };
  // the Arabic translation on another status than the product (a translation added after the product was published, as the
  // live 182053 / 182057 on 31 Oct): a note and one button that writes the product's status to both (the save writes the
  // shared fields on the translation too; the product itself does not change)
  function arStatusNote(p, dis) {
    const ar = st.live.ar; if (!ar || !ar.status || ar.status === p.status) return null;
    const label = (s) => window.IBProducts.STATUS[s] || s;
    const align = async () => {
      if (st.saving) return; st.saving = true; R();
      const r = await PR().save(st.editId, { fields: { status: p.status } });
      st.saving = false;
      if (!r.ok) { K.toast(fail(r), 'error'); R(); return; }
      if (r.result === 'skipped') { K.toast(MSG[r.reason] || MSG.push_disabled, 'error'); R(); return; }
      K.toast('النسخة العربي بقت «' + label(p.status) + '»', 'success');
      st.live = null; st.draft = null; st.liveFor = null; fetchLive(st.editId); R();
    };
    return U.InlineNote({ kind: 'warning', children: [h('span', null, 'النسخة العربي «' + label(ar.status) + '» والإنجليزي «' + label(p.status) + '». '),
      dis ? null : Button({ type: 'text', size: 'sm', label: st.saving ? 'بنحفظ…' : 'خلّي العربي «' + label(p.status) + '» كمان', disabled: st.saving, attrs: { 'data-par-status': '' }, onClick: align })] });
  }
  // decision 16 (the owner, 28 Oct): the maker's price is typed for the calculation only (never stored) → the sale price =
  // (maker + fee) ÷ (1 − rate) up to the next 10, the regular («قبل الخصم», shown crossed) = sale + 15–30% at random up to the
  // next 10. One random markup per product / variation while the page is open, so pressing «احسب» again gives the same prices.
  function resetCalc() { st.vin = null; st.vinErr = ''; st.vvin = {}; st.vvErr = {}; st.marks = {}; }
  const digits = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[٬,]/g, '').trim();
  function fromVendor(params, val, key) {
    const t = digits(val); if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    st.marks = st.marks || {}; if (st.marks[key] == null) st.marks[key] = PD.randomMarkup();
    return PD.priceFromVendor(Number(t), { rate: params.rate || 0, fee: params.fee || 0, markup: st.marks[key], fake: fakeNow() });
  }
  // «الخصم الوهمي» بالشرايح (the owner 15 Nov — fake-discount plan decision 4): «قبل الخصم» = the sale price + its tier's addition from
  // the settings' default (الإعدادات › إعدادات المبتكرين); a price with no tier, or no tiers at all, = the old sale + 15–30%
  function fakeNow() { return window.IBFakeDiscount ? window.IBFakeDiscount.rule() : null; }
  const fakeHelp = () => (fakeNow() ? 'سعر البيع + زيادة شريحته من «الخصم الوهمي»' : 'سعر البيع + 15–30%');
  const paramsLabel = (c) => (c.source === 'product' ? 'عمولة المنتج' : c.source === 'category' ? 'نسبة القسم' : 'نسبة المتجر') + (c.rate != null ? ' ' + c.rate + '%' : '') + (c.fee ? ' + ' + K.n0(c.fee) + ' ج.م' : '');
  const calcHelp = (c) => 'سعر البيع = (سعر المبتكر' + (c.fee ? ' + ' + K.n0(c.fee) : '') + ') ÷ ' + (c.rate ? (1 - c.rate / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '') : '1') + ' لفوق لأقرب 10 · قبل الخصم = ' + fakeHelp() + ' · ' + paramsLabel(c);
  function editView() {
    const id = st.editId; const C = can(); const rec = byId(id);
    st.hadRec = !!rec;
    // Safwat 2 Dec (2026-12-02-inv-product.md): opened from another page's log (the inventory's) = «رجوع» goes back there
    const bk = st.back && st.back.id === st.editId ? st.back : null;
    const back = Button({ type: 'text', size: 'sm', label: '→ ' + (bk ? bk.label : 'رجوع للسجل'), attrs: { 'data-pe-back': bk ? bk.hash : 'products-records' },
      onClick: () => leaveGuard(() => { if (bk) { st.back = null; location.hash = bk.hash; } else go('products-records'); }) });
    if (!st.live || st.liveFor !== id) {
      if (!st.loadingLive && !st.liveErr) fetchLive(id);
      return [back, st.liveErr ? K.Empty('مقدرناش نفتح المنتج', st.liveErr, Button({ size: 'sm', label: 'جرّب تاني', onClick: () => { st.liveErr = ''; R(); } })) : U.InlineNote({ children: 'بنجيب المنتج من الموقع…' })];
    }
    const p = st.live.product; const d = st.draft; const errs = st.errs || {}; const dis = !C.edit;
    const mark = (redraw) => { const n = dirtyCount(); const b = document.querySelector('#pg-products .unsaved b'); if (b && !redraw) b.textContent = 'عندك ' + n + ' تعديلات مش محفوظة'; else R(); };
    const inp = (idk, label, key, o = {}) => U.TextInput(Object.assign({ id: 'e-' + idk, label, value: d[key], error: errs[key], disabled: dis, onInput: (v) => { const was = dirtyCount(); d[key] = v; mark(!was !== !dirtyCount()); } }, o));
    const area = (idk, label, key, rows) => U.Textarea({ id: 'e-' + idk, label, value: d[key], rows, help: 'تاجات تنسيق بس (p، strong، ul/li…) ولينكات https — أي حاجة تانية بتترفض.', onInput: (v) => { if (dis) return; const was = dirtyCount(); d[key] = v; mark(!was !== !dirtyCount()); } });
    const status = rec ? rec.status : (window.IBProducts.STATUS[p.status] || p.status);
    const meta = h('div', { class: 'meta' }, h('span', { dir: 'ltr', class: 't-small' }, p.sku || '—'), h('span', { class: 't-small help' }, '· ' + ((rec && rec.vendor) || (p.store && p.store.shop_name) || '—')), rec ? siteTag(rec) : Tag(STATUS_TONE[status] || 'neutral', status),
      p.modified ? h('span', { class: 't-small help' }, 'آخر تعديل على الموقع ' + K.dshort(p.modified.slice(0, 10))) : null);
    const acts = [p.permalink ? Button({ label: 'افتح على الموقع', icon: 'link', onClick: () => openSite(p.permalink) }) : null,
      rec ? K.RowMenu([{ label: 'تكرار كمنتج جديد', icon: 'copy', run: () => duplicate(rec) }, C.edit ? { label: 'نقل لبراند تاني', icon: 'tag', run: () => moveBrand([rec]) } : null,
        C.edit ? ((rec ? siteSt(rec) : p.status) === 'publish' ? { label: 'تحويل لمسودة', icon: 'eyeoff', run: () => toDraft([rec]) } : { label: 'نشر', icon: 'eye', run: () => publish([rec]) }) : null,
        C.edit && rec && rec.twin && oneLang(rec) ? { label: 'انشره باللغتين', icon: 'eye', run: () => publish([rec]) } : null,
        C.trash ? { label: 'مسح', icon: 'trash', danger: true, run: () => toTrash([rec]) } : null], 'إجراءات المنتج') : null,
      C.edit ? Button({ type: 'primary', label: st.saving ? 'بنحفظ…' : 'احفظ على الموقع', disabled: st.saving, attrs: { 'data-psave': '' }, onClick: save }) : null];
    const firstImg = (p.images[0] || {}).src;
    const head = h('div', { class: 'page-head row edit-head' }, h('div', { class: 'eh-l' }, Thumb(firstImg, 'lg2'), h('div', null, back, h('h1', { class: 't-h3' }, [p.name, d.arName].filter(Boolean).join(' · ')), meta)), h('div', { class: 'actions' }, acts));
    const tabs = K.MainTabs({ items: ETABS.filter(([k]) => k !== 'variants' || p.type === 'variable').map(([k, label]) => ({ id: k, label })), active: st.etab, onChange: (k) => { st.etab = k; setHash('products-edit-' + id + '-' + k); R(); }, label: 'أقسام المنتج' });
    // comments decision 53 (the owner 15 Nov — «نظبط ال ui بشكل منظم و احترافي»): every tab = its cards beside one rail (the status
    // card and the product's summary), so the status and the figures are in sight whatever is being edited and no form is drawn twice
    const sec = (title, ...rows) => h('div', { class: 'pe-sec' }, h('h3', { class: 'pe-sec-h' }, title), rows);
    let main;
    if (st.etab === 'data') main = Card('البيانات الأساسية', null, [
      sec('الاسم', K.two(inp('en', 'الاسم (EN)', 'name', { required: true }), st.live.ar ? inp('ar', 'الاسم (AR)', 'arName') : U.InlineNote({ children: 'المنتج ده ملوش ترجمة عربي على الموقع.' }))),
      sec('التعريف', K.two(inp('sku', 'SKU', 'sku', { help: 'تغيير الـ SKU بيغيّر الباركود واللينكات القديمة.' }), inp('w', 'الوزن (كجم)', 'weight', { inputmode: 'decimal' })),
        K.two(U.TextInput({ id: 'e-type', label: 'النوع', value: p.type === 'variable' ? 'Variable' : p.type === 'simple' ? 'Simple' : p.type, disabled: true, onInput: () => {}, help: 'النوع بيتغير من الاستوديو بس' }), leadField(id, rec, C))),
      sec('البراند والمبتكر', K.two(U.Select({ id: 'e-brand', label: 'البراند', options: [{ value: '', label: '—' }].concat(PR().brands().map((b) => ({ value: String(b.id), label: b.name }))), value: d.brands[0] != null ? String(d.brands[0]) : '', disabled: dis, help: 'بيتحفظ على الموقع في المكانين: براند المنتج (WooCommerce Brands) وخاصية Brand', onChange: (v) => { d.brands = v ? [Number(v)] : []; R(); } }),
        makerField(id, p, rec, C)))]);
    else if (st.etab === 'price') main = priceCards(p, inp, dis, rec);
    else if (st.etab === 'images') main = imagesCard(p, dis);
    else if (st.etab === 'variants') main = variantsCard(dis, rec);
    else if (st.etab === 'cats') main = catsCard(dis);
    else if (st.etab === 'desc') main = [Card('الأوصاف (EN)', null, [area('short', 'وصف قصير', 'short', 4), area('desc', 'الوصف', 'desc', 8)]), st.live.ar ? Card('الأوصاف (AR)', null, [area('ars', 'وصف قصير (AR)', 'arShort', 4), area('ard', 'الوصف (AR)', 'arDesc', 8)]) : null, sellerCard(id, rec),
      window.IBAI && window.IBAI.can().write ? h('div', null, Button({ size: 'sm', icon: 'sparkle', label: 'اكتب بالذكاء الاصطناعي', attrs: { 'data-pai': '' }, onClick: () => leaveGuard(() => go('products-tool-content-' + id)) })) : null];
    else main = seoCard(p, dis);
    const body = h('div', { class: 'side-layout pe-layout', 'data-pe': st.etab }, h('div', { class: 'grow stack pe-main' }, main), editRail(p, dis, rec, status));
    const n = dirtyCount();
    return [head, tabs, body, n && C.edit ? h('div', { class: 'unsaved', role: 'status' }, h('b', null, 'عندك ' + n + ' تعديلات مش محفوظة'), Button({ type: 'text', size: 'sm', label: 'تجاهل', onClick: discard }), Button({ type: 'primary', size: 'sm', label: 'احفظ على الموقع', disabled: st.saving, onClick: save })) : null];
  }
  // «البائع الذكي» (2026-12-26-smart-seller.md task 1): the line the seller says on this product's page — kept in the system (IBSellerLines,
  // 0310), not on the site, so it is saved by its own button and never by «احفظ على الموقع». A kept line whose product's facts changed since
  // it was written (size · colour · material · brand · style · the best-seller tag) is «محتاج مراجعة» and the line from the data is said.
  const sl = { id: null, row: null, ar: '', en: '', state: 'idle', note: '' };
  const SL_FROM = { instinct: 'من حزمة إنستينكت', manual: 'مكتوب بإيد الفريق', auto: 'اتكتب تلقائي من البيانات' };
  function sellerFacts(rec) {
    const SL = window.IBSellerLine; if (!SL || !rec) return null;
    return SL.factsOf({ name: rec.name, attrs: rec.attrs, brand: rec.brands, best: SL.bestOf(rec.cats) });
  }
  function sellerCard(id, rec) {
    const L = window.IBSellerLines; const SL = window.IBSellerLine; if (!L || !SL || !rec) return null;
    if (sl.id !== id) {
      Object.assign(sl, { id, row: null, ar: '', en: '', state: 'loading', note: '' });
      L.get(id).then((r) => { if (sl.id !== id) return; if (!r.ok) { sl.state = r.reason === 'not_ready' ? 'off' : 'error'; sl.note = r.message; } else { sl.row = r.row; sl.ar = (r.row && r.row.ar) || ''; sl.en = (r.row && r.row.en) || ''; sl.state = 'ready'; } R(); });
    }
    const title = 'كلام البائع الذكي';
    if (sl.state === 'off') return null; // 0310 not on this server yet
    if (sl.state === 'loading') return Card(title, null, U.InlineNote({ children: 'بنحمّل الكلام…' }));
    if (sl.state === 'error') return Card(title, null, U.InlineNote({ kind: 'warning', children: sl.note || 'مقدرناش نجيب الكلام.' }));
    const facts = sellerFacts(rec); const may = L.can(); const now = SL.pick(sl.row, facts, 'ar'); const nowEn = SL.pick(sl.row, facts, 'en');
    const status = !sl.row ? Tag('neutral', 'مفيش كلام مكتوب — بيتقال التلقائي')
      : now.stale ? Tag('orange', 'محتاج مراجعة — بيانات المنتج اتغيّرت من ساعة ما اتكتب') : Tag('success', SL_FROM[sl.row.source] || 'محفوظ');
    const said = h('div', { class: 'stack', 'data-seller-now': '' }, h('div', { class: 'muted small' }, 'اللي بيتقال على صفحة المنتج دلوقتي:'),
      h('p', { class: 'small', style: 'margin:0', 'data-seller-ar': '' }, now.text), h('p', { class: 'small muted', dir: 'ltr', style: 'margin:0;text-align:left', 'data-seller-en': '' }, nowEn.text));
    if (!may) return Card(title, 'البائع الذكي بيقول الكلام ده لزوار صفحة المنتج. تعديله لنفس ناس «تخيّل».', [h('div', null, status), said]);
    const box = (idk, label, key, dir) => h('div', { class: 'stack', style: 'gap:4px' }, U.Textarea({ id: 'seller-' + idk, label, value: sl[key], rows: 3, maxlength: 600,
      help: 'جملتين بالمصري عن القطعة من بياناتها — من غير «أفضل» ولا أسعار ولا وعود، ومن غير < >. الضمان بيتقال في الترحيب مش هنا.', onInput: (v) => { sl[key] = v; sl.note = ''; const c = document.querySelector('[data-seller-count="' + key + '"]'); if (c) c.textContent = v.length + ' / 600'; } }),
      h('div', { class: 'muted small', 'data-seller-count': key, style: 'text-align:end' + (dir === 'ltr' ? ';direction:ltr' : '') }, String(sl[key].length) + ' / 600'));
    const save = async () => {
      sl.state = 'saving'; R();
      const r = await L.save(id, { ar: sl.ar, en: sl.en }, facts);
      sl.state = 'ready'; sl.note = r.ok ? 'اتحفظ — هيتقال على صفحة المنتج.' : r.message;
      if (r.ok) { const g = await L.get(id, true); if (g.ok) sl.row = g.row; }
      R();
    };
    const reset = async () => {
      const r = await L.remove(id); sl.note = r.ok ? 'رجع للكلام التلقائي من بيانات المنتج.' : r.message;
      if (r.ok) Object.assign(sl, { row: null, ar: '', en: '' }); R();
    };
    return Card(title, 'البائع الذكي بيقول الكلام ده لزوار صفحة المنتج بعد الترحيب. بيتحفظ في السيستم بزراره هنا — مش مع «احفظ على الموقع».', [
      h('div', null, status), box('ar', 'بالعربي', 'ar', 'rtl'), box('en', 'بالإنجليزي', 'en', 'ltr'), said,
      sl.note ? U.InlineNote({ kind: /اتحفظ|رجع/.test(sl.note) ? 'success' : 'warning', children: sl.note }) : null,
      h('div', { class: 'row', style: 'display:flex;gap:8px;flex-wrap:wrap' },
        Button({ type: 'primary', size: 'sm', label: sl.state === 'saving' ? 'بنحفظ…' : 'احفظ الكلام', disabled: sl.state === 'saving' || !sl.ar.trim(), attrs: { 'data-seller-save': '' }, onClick: save }),
        sl.row ? Button({ size: 'sm', label: 'رجّع للتلقائي', attrs: { 'data-seller-reset': '' }, onClick: reset }) : null,
        !sl.ar.trim() ? Button({ type: 'text', size: 'sm', label: 'ابدأ من التلقائي', attrs: { 'data-seller-fill': '' }, onClick: () => { sl.ar = SL.autoLine(facts, 'ar'); sl.en = SL.autoLine(facts, 'en'); R(); } }) : null)]);
  }

  // phase 5.1 (prototype 1793199492, the «SEO» tab): Rank Math's page title / description for each language — empty = Rank
  // Math's default template; a counter against the lengths Google shows (about 60 / 160) and a search-result preview
  function seoCard(p, dis) {
    const d = st.draft; const errs = st.errs || {};
    const count = (v, ideal) => { const n = v.trim().length; return n + ' / ' + ideal + ' حرف' + (n > ideal ? ' — جوجل هيقص الباقي' : '') + ' · فاضي = قالب Rank Math الافتراضي'; };
    const field = (idk, label, key, ideal, area) => {
      const o = { id: 'e-' + idk, label, value: d[key], error: errs[key], disabled: dis, help: count(d[key], ideal),
        onInput: (v) => { if (dis) return; const was = dirtyCount(); d[key] = v; const el = document.getElementById('e-' + idk); const hp = el && el.closest('.field').querySelector('.help'); if (hp) hp.textContent = count(v, ideal); const pv = document.querySelector('[data-seo-prev="' + key + '"]'); if (pv) pv.textContent = v.trim() || pv.dataset.fallback; if (!was !== !dirtyCount()) R(); else { const b = document.querySelector('#pg-products .unsaved b'); if (b) b.textContent = 'عندك ' + dirtyCount() + ' تعديلات مش محفوظة'; } } };
      return area ? U.Textarea(Object.assign(o, { rows: 3 })) : U.TextInput(o);
    };
    const preview = (titleKey, descKey, name, url) => h('div', { class: 'seo-prev', 'aria-label': 'شكلها في جوجل' },
      h('small', { dir: 'ltr', class: 't-small help' }, url || ''), h('b', { 'data-seo-prev': titleKey, 'data-fallback': name }, d[titleKey].trim() || name),
      h('span', { class: 't-small', 'data-seo-prev': descKey, 'data-fallback': '—' }, d[descKey].trim() || '—'));
    return [Card('SEO (EN)', 'عنوان ووصف صفحة المنتج في نتايج البحث (Rank Math).', [field('seo-t', 'عنوان الصفحة', 'seoTitle', 60), field('seo-d', 'وصف الصفحة', 'seoDesc', 160, true), preview('seoTitle', 'seoDesc', p.name, p.permalink)]),
      st.live.ar ? Card('SEO (AR)', null, [field('seo-at', 'عنوان الصفحة (AR)', 'arSeoTitle', 60), field('seo-ad', 'وصف الصفحة (AR)', 'arSeoDesc', 160, true), preview('arSeoTitle', 'arSeoDesc', d.arName || p.name, '')]) : U.InlineNote({ children: 'المنتج ده ملوش ترجمة عربي على الموقع.' })];
  }
  // the figures of a simple product's price as it is typed now: Dokan's commission on the sale price (the product's own, else the
  // category's / the store's) and what is left for the maker (decision 12)
  function priceNow(rec) {
    const d = st.draft; const sale = Number(d.sale || d.regular) || 0; const cm = rec && sale ? PR().commissionOf(Object.assign({}, rec, { sale })) : null;
    const src = cm ? (cm.source === 'product' ? 'عمولة المنتج' : cm.source === 'category' ? 'نسبة القسم' : 'نسبة المتجر') + (cm.rate != null ? ' ' + cm.rate + '%' : '') + (cm.fee ? ' + ' + K.n0(cm.fee) : '') : '';
    return { sale, cm, src, vp: cm ? Math.round((sale - cm.amount) * 100) / 100 : null };
  }
  const stockNow = (d) => (d.onDemand ? 'حسب الطلب' : d.manage ? PD.stockState(Number(d.qty) || 0, false, d.alert === '' ? 3 : Number(d.alert)) : 'متاح');
  // decision 20: the site's stock while it takes it from «الجاهز فعلًا» — what the server last wrote (the draft's fields are not in play)
  const autoSite = (r) => h('span', { class: 'stk', 'data-site-auto': '' }, r.pushError ? Tag('error', 'ماتبعتش للموقع') : r.waiting ? Tag('warning', 'مستني يتبعت')
    : r.site > 0 ? Tag('success', 'متاح') : r.whenOut === 'out' ? Tag('error', 'نفد') : Tag('info', 'حسب الطلب'),
    h('span', { class: 't-small help' }, (!r.pushError && !r.waiting && r.site > 0 ? K.n0(r.site) + ' قطعة · ' : '') + 'تلقائي'));
  // the rail of every tab (comments decision 53): «الحالة والظهور» and the product's summary — the prices, the maker's price and
  // Ibtekr's commission (sensitive.commission), the stock, the categories and the pictures as the draft has them now
  const designUi = () => { const p = window.IBPages.all().design; return (p && p.api) || null; };
  function editRail(p, dis, rec, status) {
    const d = st.draft; const C = can(); const isVar = p.type === 'variable';
    const range = (key) => { const l = d.vars.map((v) => Number(v[key])).filter((x) => x > 0); if (!l.length) return '—'; const lo = Math.min(...l), hi = Math.max(...l); return lo === hi ? money(lo) : K.n0(lo) + ' – ' + money(hi); };
    const now = isVar ? null : priceNow(rec);
    const row = (k, label, value) => (value == null ? null : [h('dt', null, label), h('dd', { 'data-pe-sum': k }, value)]);
    const stock = isVar ? (d.vars.some((v) => v.onDemand) ? 'حسب الطلب' : PD.stockState(d.vars.reduce((a, v) => a + (Number(v.qty) || 0), 0), false, 3)) : stockNow(d);
    const cats = PR().categories().filter((c) => d.cats.includes(c.id));
    const jump = (tab, label) => h('button', { type: 'button', class: 'link-btn', onClick: () => { st.etab = tab; setHash('products-edit-' + st.editId + '-' + tab); R(); window.scrollTo(0, 0); } }, label);
    return h('div', { class: 'stack side-card pe-rail' },
      Card('الحالة والظهور', null, [U.Select({ id: 'e-status', label: 'الحالة', options: [{ value: 'publish', label: 'منشور' }, { value: 'draft', label: 'مسودة' }, { value: 'pending', label: 'في انتظار المراجعة' }].concat(['publish', 'draft', 'pending'].includes(p.status) ? [] : [{ value: p.status, label: status }]), value: d.status, disabled: dis, onChange: (v) => { d.status = v; R(); } }),
        K.Switch({ id: 'e-feat', label: 'منتج مميز', checked: d.featured, disabled: dis, onChange: (v) => { d.featured = v; R(); } }),
        arStatusNote(p, dis)]),
      Card('ملخص المنتج', null, [h('dl', { class: 'kv pe-sum', 'data-pe-summary': '' },
        row('sale', 'سعر البيع', isVar ? range('sale') : d.sale ? h('b', { class: 'brand-t' }, K.Num(money(Number(d.sale)))) : '—'),
        row('regular', 'قبل الخصم', isVar ? range('regular') : d.regular ? K.Num(money(Number(d.regular))) : '—'),
        C.commission && now && now.vp != null ? row('maker', 'سعر المبتكر', K.Num(money(now.vp))) : null,
        C.commission && now && now.cm ? row('fee', 'عمولة إبتكر', K.Num(money(now.cm.amount))) : null,
        row('stock', 'على الموقع', siteLocked(p) ? autoSite(PR().stockFor(p)) : h('span', { class: 'stk' }, Tag(STOCK_TONE[stock], stock), !isVar && !d.onDemand && d.manage ? h('span', { class: 't-small help num' }, K.n0(Number(d.qty) || 0) + ' قطعة') : null)),
        PR().stockReady && PR().stockReady() ? row('real', 'جاهز فعلًا', (() => { const r = PR().stockFor(p); return r.kind === 'demand' ? Tag('neutral', REAL.demand) : h('span', { class: 'stk' }, r.hub ? Tag('success', REAL.hub + ' · ' + K.n0(r.hub)) : null, r.maker ? Tag('info', REAL.maker + ' · ' + K.n0(r.maker)) : null); })()) : null,
        row('cats', 'الأقسام', cats.length ? h('span', { title: cats.map((c) => c.path).join(' · ') }, cats.length === 1 ? cats[0].name || cats[0].path : K.n0(cats.length) + ' أقسام') : '—'),
        row('images', 'الصور', d.images.length ? K.n0(d.images.length) + (d.images.length === 1 ? ' صورة' : ' صور') : 'مفيش صور'),
        isVar ? row('vars', 'التركيبات', K.n0(d.vars.length)) : null),
      st.etab === 'price' || st.etab === 'variants' ? null : h('div', { class: 'pe-jump' }, jump(isVar ? 'variants' : 'price', 'عدّل السعر والمخزون'))]), designUi() ? designUi().railCard(rec || { id: p.id }) : null);
  }
  // «السعر والمخزون» (comments decisions 53 and 54): a price card and a stock card. The maker's price is a field of its own (the owner
  // 15 Nov — «ممكن اعدل سعر المبتكر من هنا كمان … و يحسب حساباته لوحده»): it opens on what the maker gets from the price now, and
  // typing it writes the two prices at once by decision 16 — sale = (maker + fee) ÷ (1 − rate) up to the next 10, «قبل الخصم» by the
  // fake-discount rule; a sale price typed by hand puts the maker's price back on what that price leaves him. It is never stored.
  // Safwat 19 Dec (product-stock stage 1): «الجاهز فعلًا» — the hub's pieces ready for sale by owner, what orders hold of them, and
  // the maker's ready pieces typed here (on the product's own SKU — a Variable product's parent — products.edit F or the admin, 0271).
  // Our own figures: they reach the site only when «الموقع بياخد المخزون منين؟» says «تلقائي» (sourceBlock). The hub's pieces take the
  // product's name and maker from the mirror's record (rec) — the product read live from the site carries neither (decision 20).
  function readyBlock(p, rec, r, C, isVar, vars) {
    const R2 = PR(); const INV = window.IBInventory; const invOk = !!(INV && INV.can && INV.can().edit && INV.addLot);
    const pname = rec ? nameOf(rec) : p.name || ('#' + p.id); const vendorId = (rec && rec.vendorId) || null;
    const box = (attr, label, value, cls) => h('div', { class: 'pe-box' + (cls ? ' ' + cls : ''), [attr]: '' }, h('span', { class: 't-small' }, label), h('b', null, K.Num(K.n0(value))));
    const kids = [];
    if (!r) { kids.push(stockWait()); return kids; }
    kids.push(h('div', { class: 'pe-boxes stk-boxes', 'data-real-stock': r.kind },
      box('data-rs-mine', 'عندنا — ملك ابتكر', r.mine, r.mine ? 'brand' : ''), box('data-rs-trust', 'عندنا — أمانة', r.trust),
      box('data-rs-held', 'محجوز لأوردرات', r.held), box('data-rs-maker', 'عند المبتكر', r.maker)));
    kids.push(h('div', { class: 'stk' }, h('span', { class: 't-small help' }, 'دلوقتي:'), Tag(r.kind === 'hub' ? 'success' : r.kind === 'maker' ? 'info' : 'neutral', REAL[r.kind]),
      r.kind === 'demand' ? h('span', { class: 't-small help' }, 'مفيش قطع جاهزة — بيتصنع بعد الأوردر') : null));
    if (!isVar && !p.sku) kids.push(U.InlineNote({ children: 'المنتج ده من غير SKU — حط له SKU الأول عشان مخزونه يتحسب.' }));
    else if (isVar && !vars.length) kids.push(U.InlineNote({ children: 'التركيبات من غير SKU — حط لكل تركيبة SKU الأول عشان مخزونها يتحسب.' }));
    else if (C.edit) {
      if (!isVar) {
        const v = st.mk != null ? st.mk : String(R2.stockOf(p.sku).maker || 0);
        const bad = st.mk != null && !(/^\d{1,4}$/.test(digits(st.mk)));
        const hv = st.hub != null ? st.hub : String(R2.stockOf(p.sku).hub || 0);
        const hbad = st.hub != null && !(/^\d{1,4}$/.test(digits(st.hub)));
        const hubCh = st.hub != null && !hbad && Number(digits(st.hub)) !== (R2.stockOf(p.sku).hub || 0);
        kids.push(h('div', { class: 'stk-mk' },
          invOk ? U.TextInput({ id: 'e-hub', label: 'قطع عندنا في المخزن', value: hv, inputmode: 'numeric', error: hbad ? 'اكتب رقم من 0 لـ 9999' : '', onInput: (x) => { st.hub = x; R(); } }) : null,
          U.TextInput({ id: 'e-mk', label: 'قطع جاهزة عند المبتكر', value: v, inputmode: 'numeric', error: bad ? 'اكتب رقم من 0 لـ 9999' : '', onInput: (x) => { st.mk = x; R(); } }),
          Button({ size: 'sm', type: 'primary', label: st.mkSaving ? 'بنحفظ…' : 'احفظ', disabled: st.mkSaving || (st.mk == null && !hubCh) || bad || hbad, attrs: { 'data-mk-save': '' }, onClick: async () => {
            const hubTo = hubCh ? [{ sku: p.sku, name: pname, vendorId, from: R2.stockOf(p.sku).hub || 0, to: Number(digits(st.hub)) }] : [];
            if (st.mk != null) { st.mkSaving = true; R(); const res = await R2.setMakerStock([p.sku], Number(digits(st.mk))); st.mkSaving = false;
              if (res.ok) { st.mk = null; K.toast('اتحفظ — القطع الجاهزة عند المبتكر'); if (!hubTo.length) askSync(p, [{ sku: p.sku }]); } else { K.toast(res.reason === 'forbidden' ? 'مش من صلاحياتك' : 'ماتحفظش — جرّب تاني', 'error'); R(); return; } R(); }
            if (hubTo.length) hubChange(hubTo, () => { st.hub = null; askSync(p, [{ sku: p.sku }]); }); } })),
          h('p', { class: 't-small help' }, invOk ? 'دول أرقامنا: «عندنا» بيتسجّل في المخزن (استلام أو شيل بسبب) و«عند المبتكر» رقم الفريق — بيتحفظوا بـ «احفظ» اللي جنبهم.' : 'ده رقم الفريق — بيتحفظ بـ «احفظ» اللي جنبه.'));
      } else {
        // stage 2: a Variable product's ready pieces are per variation (the site counts each variation on its own); Safwat 21 Dec
        // (decision 19): «عندنا» per variation too, a box like the maker's — the change goes through hubChange (received / taken out)
        st.mkv = st.mkv || {}; st.hubv = st.hubv || {};
        const val = (v) => (st.mkv[v.sku] != null ? st.mkv[v.sku] : String(R2.stockOf(v.sku).maker || 0));
        const badOf = (v) => st.mkv[v.sku] != null && !(/^\d{1,4}$/.test(digits(st.mkv[v.sku])));
        const hval = (v) => (st.hubv[v.sku] != null ? st.hubv[v.sku] : String(R2.stockOf(v.sku).hub || 0));
        const hbadOf = (v) => st.hubv[v.sku] != null && !(/^\d{1,4}$/.test(digits(st.hubv[v.sku])));
        const changed = vars.filter((v) => st.mkv[v.sku] != null);
        const hubCh = vars.filter((v) => st.hubv[v.sku] != null && !hbadOf(v) && Number(digits(st.hubv[v.sku])) !== (R2.stockOf(v.sku).hub || 0));
        const rows = vars.map((v, i) => { const x = R2.stockOf(v.sku);
          return [vname(v) || '—', h('span', { dir: 'ltr', class: 't-small' }, v.sku),
            invOk ? U.TextInput({ id: 'e-hubv' + i, label: '', value: hval(v), inputmode: 'numeric', error: hbadOf(v) ? '0 لـ 9999' : '', onInput: (t) => { st.hubv[v.sku] = t; R(); } }) : K.Num(K.n0(x.hub)),
            U.TextInput({ id: 'e-mkv' + i, label: '', value: val(v), inputmode: 'numeric', error: badOf(v) ? '0 لـ 9999' : '', onInput: (t) => { st.mkv[v.sku] = t; R(); } })]; });
        kids.push(h('div', { class: 'stk-mkv', 'data-mk-vars': '' }, U.Table({ cls: 'dt', headers: ['التركيبة', 'SKU', 'عندنا', 'جاهز عند المبتكر'], rows }),
          Button({ size: 'sm', type: 'primary', label: st.mkSaving ? 'بنحفظ…' : 'احفظ', disabled: st.mkSaving || (!changed.length && !hubCh.length) || changed.some(badOf) || vars.some(hbadOf), attrs: { 'data-mk-save': '' }, onClick: async () => {
            const items = vars.map((v) => ({ sku: v.sku, variationId: v.id }));
            const hubTo = hubCh.map((v) => ({ sku: v.sku, name: pname + (vname(v) ? ' — ' + vname(v) : ''), vendorId, from: R2.stockOf(v.sku).hub || 0, to: Number(digits(st.hubv[v.sku])) }));
            if (changed.length) { st.mkSaving = true; R(); let bad = null;
              for (const v of changed) { const res = await R2.setMakerStock([v.sku], Number(digits(st.mkv[v.sku]))); if (res.ok) delete st.mkv[v.sku]; else bad = res; }
              st.mkSaving = false; if (!bad) { K.toast('اتحفظ — القطع الجاهزة عند المبتكر'); if (!hubTo.length) askSync(p, items); } else { K.toast(bad.reason === 'forbidden' ? 'مش من صلاحياتك' : 'ماتحفظش — جرّب تاني', 'error'); R(); return; } R(); }
            if (hubTo.length) hubChange(hubTo, () => { st.hubv = {}; askSync(p, items); }); } })));
      }
    } else if (r.maker) kids.push(h('p', { class: 't-small help' }, 'القطع الجاهزة عند المبتكر بيكتبها اللي عنده تعديل المنتجات.'));
    return kids;
  }
  const vname = (v) => ((v && v.attributes) || []).map((a) => a.option).join(' · ');
  // the figures not read yet — or the read failed, with «جرّب تاني»
  const stockWait = () => (PR().stockFailed && PR().stockFailed() ? U.InlineNote({ kind: 'error', children: 'مقدرناش نحمّل المخزون', action: Button({ size: 'sm', label: 'جرّب تاني', attrs: { 'data-stock-retry': '' }, onClick: async () => { await PR().loadStock(); R(); } }) })
    : U.InlineNote({ children: 'بنحمّل المخزون…' }));
  // Safwat 21 Dec (product-stock decision 20 — «اي الفرق بين تتبع كمية "المخزون على الموقع" و "الجاهز فعلًا" حاسس فيه تضارب بينهم؟»,
  // he chose «كارت واحد باختيار»): one «المخزون» card — «الجاهز فعلًا» (our own figures and their fields) first, then «الموقع بياخد
  // المخزون منين؟» (sourceBlock): the site's own fields show in «بإيدي» only, so the two never stand side by side as if both drove the site.
  // The variations' little table is a form, not a data table: no search / columns / head line (data-no-tq / data-no-cols, th: false).
  function stockCard(p, rec, inp, dis) {
    const C = can(); const R2 = PR(); const r = R2.stockReady && R2.stockReady() && R2.stockFor ? R2.stockFor(p) : null;
    const isVar = p.type === 'variable';
    const vars = isVar ? ((st.live && st.live.variations) || []).filter((v) => v && v.sku) : [];
    const sec = (title, attr, kids) => h('div', { class: 'pe-sec', [attr]: '' }, h('h3', { class: 'pe-sec-h' }, title), kids);
    const card = Card('المخزون', 'القطع الجاهزة عندنا وعند المبتكر — والموقع بياخد المخزون منين.', [
      sec('الجاهز فعلًا', 'data-stock-ready', readyBlock(p, rec, r, C, isVar, vars)),
      sec('الموقع بياخد المخزون منين؟', 'data-stock-source', sourceBlock(p, r, C, isVar, vars, inp, dis))], null, null, { cols: false, th: false });
    card.setAttribute('data-no-tq', ''); card.setAttribute('data-no-cols', ''); card.setAttribute('data-stock-card', ''); return card;
  }
  // Safwat 19 Dec (product-stock stage 2, 0273): «المخزون يسمع على الموقع» — per product, off by default. On, the site shows the ready
  // pieces (عندنا + عند المبتكر, less what new orders took) and a new order takes from them; «لما يخلص» = back to on-demand, or «نفد».
  // The figure is the server's (product_stock_due) and woo-sync writes it; off = the site goes back to what it had before.
  // decision 17: after the maker's pieces are typed on a product that does not speak to the site yet — «يسمع على الموقع؟» and «لما يخلص»
  // Safwat 21 Dec (product-stock decision 19 — «ليه مقدرش اعدل الكمية من هنا»): «عندنا» on the product page is typed like the maker's
  // pieces, but it is the hub's own record: more = pieces received «متاح للبيع» (أمانة / ملك ابتكر — asked), fewer = an «out» move with
  // a reason (the hub's «شيل من المخزن» list), taken from the pieces not held for an order — the chosen owner first. Every change is a
  // move on «حركات المخزن»; then the stock is read again and pushed to the site where it speaks.
  const REMOVE_DEF = ['طلعت أوردر ونسيت أسجلها', 'حصلها تلف من التخزين', 'حصلها تلف من الشحن', 'أخرى'];
  function hubChange(list, done) {
    const INV = window.IBInventory; const R2 = PR(); if (!INV || !list.length) return;
    const S0 = window.IBSettings; const L0 = S0 && S0.listOf ? S0.listOf('invRemove') : []; const reasons = L0 && L0.length ? L0 : REMOVE_DEF;
    const up = list.filter((x) => x.to > x.from); const down = list.filter((x) => x.to < x.from);
    const line = (x) => h('li', null, x.name + ': ' + K.n0(x.from) + ' ← ' + K.n0(x.to));
    K.form({ title: 'تعديل «عندنا» في المخزن', values: { own: 'أمانة', reason: '', other: '' }, submitLabel: 'سجّل في المخزن',
      note: h('div', { class: 't-small help' }, h('ul', { style: 'margin:0;padding-inline-start:18px', 'data-hub-lines': '' }, list.map(line))),
      fields: (f, e, set) => [K.Radios({ label: up.length ? 'القطع اللي داخلة' : 'تتشال من قطع', value: f.own, onChange: (v) => set('own', v, true), options: [{ value: 'أمانة', label: 'أمانة', hint: 'بتاعة المبتكر — فلوسها بعد البيع' }, { value: 'ملك', label: 'ملك ابتكر', hint: 'دفعنا تمنها' }] }),
        down.length ? K.Radios({ label: 'سبب الشيل *', value: f.reason, onChange: (v) => set('reason', v, true), options: reasons.map((x) => ({ value: x, label: x })) }) : null, e.reason ? h('div', { class: 'err-msg', role: 'alert' }, e.reason) : null,
        down.length && f.reason === 'أخرى' ? K.field.text('other', 'اكتب السبب', f, e, set, { required: true }) : null],
      validate: (f) => (!down.length ? {} : !f.reason ? { reason: 'اختار السبب' } : f.reason === 'أخرى' && String(f.other).trim().length < 2 ? { other: 'اكتب السبب' } : {}),
      submit: (f, m) => { if (m._busy) return false; m._busy = true;
        (async () => {
          let bad = 0; const touched = []; const why = f.reason === 'أخرى' ? String(f.other).trim().slice(0, 120) : f.reason;
          for (const x of up) {
            const res = await INV.addLot({ key: INV.newKey(), sku: x.sku, name: x.name, vendorId: x.vendorId, reason: 'متاح للبيع', status: 'متاح', mode: f.own, since: INV.today(), cost: 0, note: 'من صفحة المنتج' },
              { type: 'in', qty: x.to - x.from, label: 'دخول — للبيع', reason: 'متاح للبيع', ref: '—' });
            if (res && res.ok) touched.push(x.sku); else bad++; }
          if (down.length) {
            if (INV.state && INV.state() !== 'ready') await INV.load();
            const now = K.stockNow ? K.stockNow() : [];
            const want = f.own === 'ملك' ? 'ملك ابتكر' : 'أمانة';
            for (const x of down) {
              let need = x.from - x.to;
              const lots = now.filter((l) => l.sku === x.sku && l.reason === 'متاح للبيع' && !l.closed && (Number(l.available) || 0) > 0)
                .sort((a, b) => (a.mode === want ? 0 : 1) - (b.mode === want ? 0 : 1));
              for (const l of lots) { if (need <= 0) break; const n = Math.min(need, Number(l.available) || 0);
                const res = await INV.addMove({ key: l.key, type: 'out', qty: n, label: 'شيل من المخزن', reason: why, ref: '—', note: why, name: l.name, sku: l.sku });
                if (res && res.ok) need -= n; else { bad++; break; } }
              if (need > 0) bad++; else touched.push(x.sku); }
          }
          await R2.loadStock(); if (touched.length) await R2.pushStock(touched);
          if (INV.load) INV.load({ quiet: true });
          m._busy = false; m.close(); R();
          K.toast(bad ? 'اتسجّل جزء — ' + K.n0(bad) + ' ماتسجّلش (القطع المحجوزة لأوردرات مابتتشالش)' : 'اتسجّل في المخزن', bad ? 'error' : 'success');
          if (!bad && done) done();
        })();
        return false; } });
  }
  function askSync(p, items) {
    const R2 = PR(); const r = R2.stockFor(p); if (r.sync || !can().edit || !items.length) return;
    K.form({ title: 'المخزون ده يسمع على الموقع؟', values: { on: 'no', when: 'demand' }, submitLabel: 'تمام',
      note: h('p', { class: 't-small help', style: 'margin:0' }, 'الموقع هيبان عليه ' + K.n0(r.hub + r.maker) + ' قطعة (عندنا + عند المبتكر)، وكل أوردر جديد هيخصم منهم.'),
      fields: (f, e, set) => [K.Radios({ value: f.on, onChange: (v) => set('on', v, true), options: [{ value: 'yes', label: 'أيوه، خليه يسمع على الموقع' }, { value: 'no', label: 'لأ، سيب الموقع زي ما هو' }] }),
        f.on === 'yes' ? K.Radios({ label: 'لما يخلص', value: f.when, onChange: (v) => set('when', v, true), options: [{ value: 'out', label: 'يبان «نفد» (Out of stock) على الموقع' }, { value: 'demand', label: 'يرجع حسب الطلب زي ما كان' }] }) : null],
      submit: (f) => { if (f.on !== 'yes') return true;
        R2.setSiteSync(p.id, items, true, f.when).then((res) => { K.toast(!res.ok ? (res.reason === 'forbidden' ? 'مش من صلاحياتك' : 'ماتحفظش — جرّب تاني') : res.push === 'failed' ? 'اتحفظ — بس الموقع ماردّش، هنجرّب تاني لوحدنا' : 'المخزون بقى يسمع على الموقع', !res.ok || res.push === 'failed' ? 'error' : 'success'); R(); });
        return true; } });
  }
  // decision 20: after the source changes, the site's own stock fields are read again (going manual, the server put back what the site had
  // before the first write — decision 11; going auto, it wrote the figure): on the product read and on the draft, the rest of the draft
  // (prices, names… not saved yet) left as it is. A typed site figure from before never stays behind to be saved over the auto one.
  async function siteStockAgain() {
    const id = st.editId; const res = await PR().fetchLive(id);
    if (!res || !res.ok || st.editId !== id || !st.live || st.liveFor !== id) return;
    const KEYS = ['manage_stock', 'stock_quantity', 'stock_status', 'backorders', 'low_stock_amount'];
    KEYS.forEach((k) => { if (res.product && k in res.product) st.live.product[k] = res.product[k]; });
    (st.live.variations || []).forEach((v) => { const w = (res.variations || []).find((x) => x.id === v.id); if (w) KEYS.forEach((k) => { if (k in w) v[k] = w[k]; }); });
    const o = toDraft_(st.live); const d = st.draft;
    if (d) { d.manage = o.manage; d.qty = o.qty; d.onDemand = o.onDemand; d.alert = o.alert;
      (d.vars || []).forEach((v) => { const w = o.vars.find((x) => x.id === v.id); if (w) { v.qty = w.qty; v.onDemand = w.onDemand; } }); }
    R();
  }
  // the words of what the site shows (PD.siteShows) and of a gap against the ready pieces
  const siteSays = (s) => (s.kind === 'open' ? '«متاح» من غير عدد' : s.kind === 'out' ? '«نفد»' : s.kind === 'demand' && !(s.qty > 0) ? '«حسب الطلب»' : K.n0(s.qty) + ' قطعة');
  const gapText = (s, n) => 'الموقع بيقول ' + siteSays(s) + (n > 0 ? '، والجاهز فعلًا ' + K.n0(n) + ' قطعة' : '، ومفيش قطع جاهزة عندنا ولا عند المبتكر');
  // decision 20: «الموقع بياخد المخزون منين؟» — «من الجاهز فعلًا — تلقائي» (product_stock_sync_set on: the server writes the figure,
  // stage 2: عندنا + عند المبتكر less what new orders took, «لما يخلص» = back to on-demand or «نفد») or «بإيدي على الموقع» (the site's own
  // fields — حسب الطلب / تتبع الكمية — in this mode only, saved with «احفظ على الموقع»; a Variable product's in «المتغيرات»). Going auto
  // asks first with the figure; going manual does not (decision 11). In manual, a site that says something else than the ready pieces
  // (PD.siteGap) gets a line saying so, with «خلّيه تلقائي».
  function sourceBlock(p, r, C, isVar, vars, inp, dis) {
    const R2 = PR(); const d = st.draft; const ready = !!r;
    const items = isVar ? vars.map((v) => ({ sku: v.sku, variationId: v.id })) : p.sku ? [{ sku: p.sku }] : [];
    const auto = ready && r.sync; const when = ready && r.whenOut === 'out' ? 'out' : 'demand';
    const may = ready && C.edit && items.length > 0;
    const run = async (on, w) => {
      if (st.ssBusy) return;
      st.ssBusy = true; R(); const res = await R2.setSiteSync(p.id, items, on, w); st.ssBusy = false;
      if (!res.ok) K.toast(res.reason === 'forbidden' ? 'مش من صلاحياتك' : 'ماتحفظش — جرّب تاني', 'error');
      else if (res.push === 'off') K.toast('اتحفظ — والكتابة على الموقع مقفولة دلوقتي، هتتبعت أول ما تتفتح');
      else if (res.push === 'failed') K.toast('اتحفظ — بس الموقع ماردّش، هنجرّب تاني لوحدنا', 'error');
      else K.toast(!on ? 'بقى بإيدك — رجّعنا الموقع زي ما كان قبل التلقائي' : w === when || !r.sync ? 'الموقع بقى بياخد المخزون من الجاهز فعلًا' : 'اتحفظ');
      R(); if (res.ok) siteStockAgain();
    };
    const goAuto = () => { if (st.ssBusy || !may) return;
      K.confirm({ title: 'الموقع ياخد المخزون من الجاهز فعلًا؟', text: 'الموقع هيبان عليه ' + K.n0(r.hub + r.maker) + ' قطعة جاهزة (عندنا + عند المبتكر)، وكل أوردر جديد هيخصم منهم. ولما يخلصوا: ' + (when === 'out' ? 'المنتج يبان «نفد».' : 'يرجع حسب الطلب.'), okLabel: 'شغّل', onOk: () => run(true, when) }); };
    const kids = [];
    // the figures not in yet: nothing about the site's own fields (an auto product must never show them as if they were in play)
    if (!ready) return h('div', { class: 'stk-site stk-src', 'data-site-sync': 'wait' }, h('p', { class: 't-small help' }, 'بنستنى أرقام المخزون عشان نعرف الموقع بياخده منين.'));
    if (may) {
      const radios = K.Radios({ name: 'الموقع بياخد المخزون منين؟', value: auto ? 'auto' : 'manual', onChange: (v) => { if (st.ssBusy || v === (auto ? 'auto' : 'manual')) return; if (v === 'auto') goAuto(); else run(false, when); },
        options: [{ value: 'auto', label: 'من الجاهز فعلًا — تلقائي', hint: 'الموقع بيبان عليه اللي عندنا + اللي عند المبتكر، وكل أوردر جديد بيخصم منهم لوحده' },
          { value: 'manual', label: 'بإيدي على الموقع', hint: 'إنت اللي بتحدد «حسب الطلب» أو الكمية اللي العميل بيشوفها' }] });
      if (st.ssBusy) radios.querySelectorAll('[role=radio]').forEach((b) => { b.disabled = true; });
      kids.push(radios);
    } else if (ready && auto) kids.push(h('p', { class: 't-small' }, h('b', null, 'تلقائي — '), 'الموقع بياخد المخزون من الجاهز فعلًا.'));
    else kids.push(h('p', { class: 't-small' }, h('b', null, 'بإيدك على الموقع — '), ready && C.edit && !items.length ? 'التلقائي محتاج SKU للمنتج (أو لكل تركيبة).' : 'الموقع بيبان عليه اللي مكتوب عليه.'));
    if (auto) {
      if (may) kids.push(h('div', { class: 'chips stk-when', role: 'group', 'aria-label': 'لما المخزون يخلص' }, h('span', { class: 't-small help' }, 'لما يخلص:'),
        chipBtn('يرجع حسب الطلب', when === 'demand', () => { if (when !== 'demand') run(true, 'demand'); }, { 'data-when': 'demand' }),
        chipBtn('يبان «نفد»', when === 'out', () => { if (when !== 'out') run(true, 'out'); }, { 'data-when': 'out' })));
      else kids.push(h('p', { class: 't-small help' }, 'ولما يخلص ' + (when === 'out' ? 'بيبان «نفد».' : 'بيرجع حسب الطلب.')));
      const state = r.pushError ? h('span', { class: 'stk' }, Tag('danger', 'ماتبعتش للموقع'), h('span', { class: 't-small help' }, r.pushError === 'sku_mismatch' ? 'الـ SKU على الموقع مختلف — راجعه' : 'هنجرّب تاني لوحدنا'))
        : r.waiting ? h('span', { class: 'stk' }, Tag('warning', 'مستني يتبعت للموقع'))
        : r.pushedAt ? h('span', { class: 'stk' }, Tag('success', 'على الموقع'), h('span', { class: 't-small help' }, r.site > 0 ? 'بيبان ' + K.n0(r.site) + ' قطعة' : when === 'out' ? 'نفد' : 'حسب الطلب')) : null;
      if (state) kids.push(state);
      kids.push(h('p', { class: 't-small help' }, 'الرقم اللي على الموقع بيتحسب لوحده من الجاهز فعلًا فوق، وكل أوردر جديد بياخد من المخزن الأول وبعدين من المبتكر. عايز تكتبه بإيدك؟ اختار «بإيدي على الموقع».'));
    } else {
      // the gap: the site as it was read (not the unsaved draft) against what the auto would write — per SKU (the product's own; each variation's)
      const gaps = !ready ? [] : isVar ? vars.map((v) => { const n = R2.stockOf(v.sku).total; const s = PD.siteGap(v, n); return s ? { v, s, n } : null; }).filter(Boolean)
        : p.sku ? [R2.stockOf(p.sku).total].map((n) => { const s = PD.siteGap(st.live.product, n); return s ? { s, n } : null; }).filter(Boolean) : [];
      if (gaps.length) kids.push(U.InlineNote({ kind: 'warning',
        children: h('span', { class: 'stk-gap', 'data-stock-gap': '' }, isVar ? [h('b', null, gaps.length === 1 ? 'تركيبة الموقع فيها بيقول غير الجاهز فعلًا:' : K.n0(gaps.length) + ' تركيبات الموقع فيهم بيقول غير الجاهز فعلًا:'),
          ...gaps.slice(0, 4).map((g) => h('span', { class: 'stk-gap-l' }, (vname(g.v) || g.v.sku) + ': ' + gapText(g.s, g.n) + '.')), gaps.length > 4 ? h('span', { class: 'stk-gap-l' }, 'و' + K.n0(gaps.length - 4) + ' تانيين') : null]
          : h('span', null, gapText(gaps[0].s, gaps[0].n) + '.')),
        action: may ? Button({ size: 'sm', label: 'خلّيه تلقائي', disabled: st.ssBusy, attrs: { 'data-stock-auto': '' }, onClick: goAuto }) : null }));
      if (isVar) kids.push(h('p', { class: 't-small help' }, 'مخزون الموقع بإيدك بيتعدل لكل تركيبة من تاب «المتغيرات» — ',
        h('button', { type: 'button', class: 'link-btn', 'data-stock-vars': '', onClick: () => { st.etab = 'variants'; setHash('products-edit-' + st.editId + '-variants'); R(); window.scrollTo(0, 0); } }, 'افتح «المتغيرات»')));
      else {
        const stockState = stockNow(d);
        const qty = (v) => { if (dis) return; d.qty = v; R(); };
        kids.push(h('div', { class: 'stk-manual', 'data-stock-manual': '' },
          K.Switch({ id: 'e-dem', label: 'حسب الطلب (بيتصنع بعد الأوردر)', checked: d.onDemand, disabled: dis, onChange: (v) => { d.onDemand = v; R(); } }),
          d.onDemand ? null : K.Switch({ id: 'e-man', label: 'تتبع الكمية', checked: d.manage, disabled: dis, onChange: (v) => { d.manage = v; R(); } }),
          !d.onDemand && d.manage ? K.two(inp('stk', 'الكمية على الموقع', 'qty', { inputmode: 'numeric', onInput: qty }), U.Select({ id: 'e-al', label: 'نبّهني تحت', options: [{ value: '', label: 'افتراضي الموقع' }].concat(['0', '1', '2', '3', '4', '5'].map((x) => ({ value: x, label: x }))), value: d.alert, disabled: dis, onChange: (v) => { d.alert = v; R(); } })) : null,
          h('div', { class: 'stk' }, h('span', { class: 't-small help' }, 'حالة المخزون على الموقع:'), Tag(STOCK_TONE[stockState], stockState)),
          h('p', { class: 't-small help' }, 'ده اللي العميل بيشوفه على الموقع — بيتحفظ مع «احفظ على الموقع».')));
      }
    }
    return h('div', { class: 'stk-site stk-src', 'data-site-sync': auto ? 'on' : 'off' }, kids);
  }
  const siteLocked = (p) => { const R2 = PR(); return !!(R2.stockReady && R2.stockReady() && R2.stockFor && R2.stockFor(p).sync); };
  function priceCards(p, inp, dis, rec) {
    const d = st.draft; const C = can();
    if (p.type === 'variable') return [Card('السعر', null, [U.InlineNote({ children: 'السعر بيتعدل لكل تركيبة من تاب «المتغيرات».' })]), stockCard(p, rec, inp, dis)];
    const now = priceNow(rec); const cm = now.cm; const vp = now.vp;
    const params = C.commission && rec && !dis ? PR().commissionParams(rec) : null;
    const typed = (key) => (v) => { if (dis) return; d[key] = v; if (key === 'sale') { st.vin = null; st.vinErr = ''; } R(); };
    const maker = params ? U.TextInput({ id: 'e-vin', label: 'سعر المبتكر', value: st.vin != null ? st.vin : vp != null ? String(vp) : '', inputmode: 'decimal', error: st.vinErr,
      onInput: (v) => { st.vin = v; const t = digits(v); const r = t && Number(t) > 0 ? fromVendor(params, v, 'p') : null;
        if (r) { st.vinErr = ''; d.sale = String(r.sale); d.regular = String(r.regular); } else st.vinErr = t === '' ? '' : 'اكتب سعر المبتكر رقم أكبر من صفر';
        R(); } }) : null;
    const off = Number(d.regular) > 0 && Number(d.sale) > 0 && Number(d.regular) > Number(d.sale) ? Math.round((1 - Number(d.sale) / Number(d.regular)) * 100) : null;
    const box = (attr, label, value, cls) => h('div', { class: 'pe-box' + (cls ? ' ' + cls : ''), [attr]: '' }, h('span', { class: 't-small' }, label), h('b', null, value));
    return [Card('السعر', params ? 'اكتب سعر المبتكر والسعرين بيتحسبوا لوحدهم — أو اكتب سعر البيع بإيدك.' : null, [
      h('div', { class: 'pe-calc', 'data-vcalc': '' }, h('div', { class: 'pe-prices' + (maker ? '' : ' two') }, maker, inp('sale', 'سعر البيع', 'sale', { inputmode: 'numeric', onInput: typed('sale') }), inp('reg', 'قبل الخصم', 'regular', { inputmode: 'numeric', onInput: typed('regular') })),
        params ? h('p', { class: 't-small help pe-formula' }, calcHelp(params)) : null),
      C.commission && vp != null || off != null ? h('div', { class: 'pe-boxes' },
        C.commission && vp != null ? box('data-commission', 'عمولة إبتكر (' + now.src + ')', K.Num(K.n0(cm.amount) + ' ج.م'), 'brand') : null,
        C.commission && vp != null ? box('data-vprice', 'المبتكر بياخد', K.Num(K.n0(vp) + ' ج.م')) : null,
        off != null ? box('data-poff', 'الخصم الظاهر للعميل', K.Num(off + '%')) : null) : null]),
      stockCard(p, rec, inp, dis)];
  }
  // comments decision 55 (the owner 15 Nov — «ممكن يبقي فيه اضافة صورة من الجهاز كمان»): the member's own pictures onto the product —
  // written on the site at once (woo-sync product_images_add, products.edit), after the product's own images; unsaved edits are saved
  // first (the page reads the product again after the upload)
  const UP_MAX = 12;
  function uploadFromDevice(p) {
    if (st.uploading) return;
    if (dirtyCount()) { K.toast('احفظ تعديلاتك الأول وبعدين ارفع الصور', 'error'); return; }
    const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true, class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true', 'data-pup-file': '' });
    input.addEventListener('change', async () => {
      const files = [...(input.files || [])]; input.remove(); if (!files.length) return;
      if (files.length > UP_MAX) { K.toast('اختار ' + UP_MAX + ' صورة بالكتير في المرة', 'error'); return; }
      st.uploading = true; R();
      const r = await PR().uploadImages(p.id, files);
      st.uploading = false;
      if (!r.ok && !r.count) { K.toast(r.reason === 'not_image' ? 'في ملف مش صورة مقروءة — ارفع PNG أو JPEG أو WebP' : fail(r), 'error'); R(); return; }
      if (r.result === 'skipped') { K.toast(MSG[r.reason] || MSG.push_disabled, 'error'); R(); return; }
      K.toast(r.failed ? 'اترفعت ' + K.n0(r.count) + ' صورة — ' + K.n0(r.failed) + ' ماترفعتش، جرّب تاني' : r.count === 1 ? 'اترفعت الصورة على المنتج' : 'اترفعت ' + K.n0(r.count) + ' صور على المنتج', r.failed ? 'error' : 'success');
      if (st.editId === p.id) { st.live = null; st.draft = null; st.liveFor = null; st.imgSel = null; fetchLive(p.id); }
      R();
    });
    document.body.appendChild(input); input.click();
  }
  function imagesCard(p, dis) {
    const d = st.draft; const imgs = d.images.map((iid) => p.images.find((i) => i.id === iid)).filter(Boolean);
    const sel = st.imgSel != null && st.imgSel < imgs.length ? st.imgSel : null;
    const up = !dis ? Button({ size: 'sm', icon: 'upload', label: st.uploading ? 'بنرفع…' : 'ارفع صور من الجهاز', disabled: !!st.uploading, attrs: { 'data-pup': '' }, onClick: () => uploadFromDevice(p) }) : null;
    const ai = !dis && window.IBImages && window.IBImages.can().tool ? Button({ size: 'sm', icon: 'sparkle', label: 'ولّد صور بالذكاء الاصطناعي', attrs: { 'data-pimg': '' }, onClick: () => leaveGuard(() => go('products-tool-images-' + p.id)) }) : null;
    return Card('صور المنتج', 'أول صورة هي الرئيسية — دوس على صورة عشان ترتّبها أو تشيلها.', [
      up || ai ? h('div', { class: 'acts-inline start pe-img-acts' }, up, ai, h('span', { class: 't-small help' }, 'الصور الجديدة بتترفع على الموقع على طول — الترتيب والشيل مع «احفظ على الموقع».')) : null,
      h('div', { class: 'img-grid' }, imgs.map((im, i) => h('button', { type: 'button', class: 'img-it' + (sel === i ? ' on' : ''), 'aria-pressed': String(sel === i), 'aria-label': 'الصورة ' + (i + 1) + (i === 0 ? ' — الرئيسية' : ''), onClick: () => { st.imgSel = sel === i ? null : i; R(); } }, Thumb(im.src, 'xl'), h('span', { class: 'img-n num', 'aria-hidden': 'true' }, String(i + 1)), i === 0 ? Tag('brand', 'رئيسية') : null, h('figcaption', { dir: 'ltr' }, im.name || ('#' + im.id))))),
      !imgs.length ? K.Empty('مفيش صور', dis ? 'المنتج ده لسه من غير صور.' : 'ارفع صور من جهازك، أو اعملها بأداة الصور (بالـ AI) أو مع استوديو المنتجات.') : null,
      sel != null && !dis ? h('div', { class: 'sel-acts' }, h('b', null, 'الصورة ' + (sel + 1) + ' محددة:'), sel ? Button({ size: 'sm', label: 'خليها الرئيسية', onClick: () => { const x = d.images.splice(sel, 1)[0]; d.images.unshift(x); st.imgSel = 0; R(); } }) : null,
        sel ? Button({ size: 'sm', label: '→ قدّم', onClick: () => { const x = d.images.splice(sel, 1)[0]; d.images.splice(sel - 1, 0, x); st.imgSel = sel - 1; R(); } }) : null,
        sel < imgs.length - 1 ? Button({ size: 'sm', label: 'أخّر ←', onClick: () => { const x = d.images.splice(sel, 1)[0]; d.images.splice(sel + 1, 0, x); st.imgSel = sel + 1; R(); } }) : null,
        Button({ type: 'danger', size: 'sm', label: 'شيلها', onClick: () => { d.images.splice(sel, 1); st.imgSel = null; R(); } })) : null]);
  }
  function variantsCard(dis, rec) {
    const d = st.draft; const vs = st.live.variations;
    if (!vs.length) return Card('التركيبات', null, [K.Empty('مفيش تركيبات', 'إضافة تركيبات مع الاستوديو.')]);
    // decision 16: a maker price per variation (for the calculation only) → its sale and regular prices. Comments decision 54: the
    // field opens on what the variation's price leaves the maker now and writes the two prices as it is typed; a sale price typed
    // by hand puts it back on what that price leaves him.
    const params = can().commission && rec && !dis ? PR().commissionParams(rec) : null; st.vvin = st.vvin || {}; st.vvErr = st.vvErr || {};
    const nowVp = (v) => { const sale = Number(v.sale || v.regular); return params && sale ? String(Math.round((sale - (sale * (params.rate || 0) / 100 + params.fee)) * 100) / 100) : ''; };
    const rows = d.vars.map((v, i) => { const lv = vs[i]; const ss = v.onDemand ? 'حسب الطلب' : PD.stockState(Number(v.qty) || 0, false, 3);
      const upd = (k) => (x) => { v[k] = x; if (k === 'sale') { delete st.vvin[v.id]; delete st.vvErr[v.id]; } R(); };
      const vin = params ? [U.TextInput({ id: 'vv-v' + i, label: '', value: st.vvin[v.id] != null ? st.vvin[v.id] : nowVp(v), inputmode: 'decimal', error: st.vvErr[v.id], onInput: (x) => { st.vvin[v.id] = x; const t = digits(x); const r = t && Number(t) > 0 ? fromVendor(params, x, 'v' + v.id) : null;
        if (r) { delete st.vvErr[v.id]; v.sale = String(r.sale); v.regular = String(r.regular); } else if (t === '') delete st.vvErr[v.id]; else st.vvErr[v.id] = 'اكتب رقم';
        R(); } })] : [];
      return [lv.attributes.map((a) => a.option).join(' · ') || '—', h('span', { dir: 'ltr', class: 't-small' }, lv.sku || '—')].concat(vin, [U.TextInput({ id: 'vv-r' + i, label: '', value: v.regular, inputmode: 'numeric', disabled: dis, onInput: upd('regular') }), U.TextInput({ id: 'vv-s' + i, label: '', value: v.sale, inputmode: 'numeric', disabled: dis, onInput: upd('sale') }),
        // stage 2: a variation whose stock speaks on the site is set from «الجاهز فعلًا» (the price tab), not by hand here
        ...(lv.sku && PR().stockOf && PR().stockOf(lv.sku).sync ? [h('span', { class: 't-small help', 'data-vv-synced': '' }, 'من «الجاهز فعلًا»'), '—', Tag('info', 'بيسمع على الموقع')]
          : [v.onDemand ? '—' : U.TextInput({ id: 'vv-q' + i, label: '', value: v.qty, inputmode: 'numeric', disabled: dis, onInput: upd('qty') }), K.Switch({ id: 'vv-d' + i, label: 'حسب الطلب', checked: v.onDemand, disabled: dis, onChange: (x) => { v.onDemand = x; R(); } }), Tag(STOCK_TONE[ss], ss)])]); });
    const headers = ['التركيبة', 'SKU'].concat(params ? ['سعر المبتكر'] : [], ['قبل الخصم', 'سعر البيع', 'المخزون', 'حسب الطلب', 'الحالة']);
    return Card('التركيبات (' + vs.length + ')', 'السعر والمخزون بيتحدثوا على ووكومرس أول ما تحفظ. إضافة أو شيل تركيبة مع الاستوديو.', [
      params ? h('div', { class: 'pe-calc', 'data-vcalc': '' }, h('p', { class: 't-small help pe-formula' }, 'اكتب سعر المبتكر قدام التركيبة والسعرين بيتحسبوا لوحدهم. ' + calcHelp(params))) : null,
      U.Table({ cls: 'dt', headers, rows })]);
  }
  function catsCard(dis) {
    const d = st.draft; const cats = PR().categories(); const on = new Set(d.cats);
    const chosen = cats.filter((c) => on.has(c.id));
    return Card('الأقسام', 'تقدر تختار أكتر من قسم — المنتج بيظهر في كلهم.', [h('div', { class: 'chips', role: 'group', 'aria-label': 'الأقسام المختارة' }, chosen.length ? chosen.map((c) => chipBtn(c.path + (dis ? '' : ' ×'), true, () => { if (dis) return; d.cats = d.cats.filter((x) => x !== c.id); R(); })) : h('span', { class: 'help' }, 'مفيش أقسام')),
      // the owner 16 Nov («فلتر الشجرة»): the categories from the site's tree (search, + / −, the sub ticks its parents)
      dis ? null : window.IBCatField ? window.IBCatField({ id: 'e-addcat', label: 'ضيف أو شيل أقسام', ids: d.cats, title: 'أقسام المنتج', placeholder: 'اختار الأقسام من الشجرة', onPick: (ids) => { d.cats = ids; R(); } })
        : U.Select({ id: 'e-addcat', label: 'ضيف قسم', options: cats.filter((c) => !on.has(c.id)).map((c) => ({ value: String(c.id), label: c.path })), value: '', placeholder: 'اختار قسم…', onChange: (v) => { if (v) { d.cats = d.cats.concat(Number(v)); R(); } } })]);
  }
  // leaving an edit with unsaved changes asks first (the prototype's guard)
  function leaveGuard(proceed) {
    if (st.view !== 'edit' || !dirtyCount() || !document.querySelector('#pg-products:not([hidden])')) { proceed(); return; }
    const m = U.Modal({ title: 'عندك ' + dirtyCount() + ' تعديلات مش محفوظة', body: [h('p', { style: 'margin:0' }, 'لو خرجت دلوقتي التعديلات دي هتضيع. تحب تعمل إيه؟')],
      footer: [Button({ type: 'primary', label: 'ارجع للتعديل', onClick: () => m.close() }), Button({ type: 'danger', label: 'اخرج من غير حفظ', attrs: { 'data-leave': '' }, onClick: () => { m.close(); discard(); proceed(); } })] });
  }

  // ---------------- view ----------------
  const fresh = () => { const P = PR(); return U.FreshnessNote(P && P.state() === 'loading' ? 'بنحمّل المنتجات…' : 'متزامن مع ووكومرس — التعديل بيتكتب على الموقع مباشرة'); };
  // ---------------- «التقارير» (decision 20: the prototype's products reports on real data) ----------------
  // The best sellers and the categories come from our orders in the range (products_report, 0022 — not «ملغي» / «استرجاع» / «فشل»);
  // out of stock from the mirror (product level: the variations are not mirrored). The range is the reports page's (block 28).
  // phase 5.5 decision 5 (owner 1 Nov): «تخصيص التقارير» — the member picks up to 8 cards from the list; shown on two rows (4 + 4); saved per member (user_prefs products.kpis)
  // Safwat 1 Dec [#18] (dec1-requests 4.6): the squares picker is gone — every card of the list is drawn (the ones outside these four
  // start hidden) and «تخصيص التقارير», the one drag list, shows / hides / orders them (8 number cards at most). What a member picked
  // before (user_prefs products.kpis) is that list's start for him (block 28's seed)
  const KPI_DEF = ['sold', 'distinct', 'out', 'topcat'];
  const sumBy = (l, key, val) => { const m = {}; l.forEach((x) => { m[x[key]] = (m[x[key]] || 0) + (Number(x[val]) || 0); }); return Object.entries(m).sort((x, y) => y[1] - x[1]); };
  const KPIS = [
    { id: 'sold', group: 'المبيعات في الفترة', label: 'قطع اتباعت', hint: 'عدد القطع في الفترة (من غير الملغي والمسترجع)', calc: (c) => ({ value: K.n0(c.rep.qty), unit: 'قطعة', note: 'من ' + K.n0(c.rep.orders) + ' أوردر في الفترة · من غير الملغي والمسترجع', details: c.rep.top.length ? () => ({ title: 'قطع اتباعت — ' + K.n0(c.rep.qty), sub: 'أعلى 20 منتج في الفترة', headers: c.topH, rows: c.topRowsTxt }) : null }) },
    { id: 'distinct', group: 'المبيعات في الفترة', label: 'منتجات اتباعت', hint: 'كام منتج مختلف اتباع', calc: (c) => ({ value: K.n0(c.rep.distinct), unit: 'منتج', note: 'إيراد ' + money(c.rep.revenue) }) },
    { id: 'revenue', group: 'المبيعات في الفترة', label: 'إيراد المنتجات', hint: 'إجمالي قيمة القطع اللي اتباعت', calc: (c) => ({ value: K.n0(c.rep.revenue), unit: 'ج.م', note: 'من ' + K.n0(c.rep.qty) + ' قطعة' }) },
    { id: 'avg', group: 'المبيعات في الفترة', label: 'متوسط سعر القطعة', hint: 'الإيراد ÷ القطع', calc: (c) => ({ value: c.rep.qty ? K.n0(c.rep.revenue / c.rep.qty) : '—', unit: 'ج.م', note: 'في الفترة' }) },
    { id: 'topprod', group: 'المبيعات في الفترة', label: 'أكتر منتج مبيعًا', hint: 'المنتج رقم 1 بعدد القطع', calc: (c) => { const t = c.rep.top[0]; return { value: t ? t.name : '—', note: t ? K.n0(t.qty) + ' قطعة · ' + money(t.revenue) : 'مفيش مبيعات' }; } },
    { id: 'topvendor', group: 'المبيعات في الفترة', label: 'أكتر مبتكر مبيعًا', hint: 'المبتكر بأعلى إيراد في الفترة (من أعلى 20 منتج)', calc: (c) => { const v = sumBy(c.rep.top, 'vendor', 'revenue'); return { value: v[0] ? v[0][0] || '—' : '—', note: v[0] ? money(v[0][1]) + ' من أعلى 20 منتج' : 'مفيش مبيعات' }; } },
    { id: 'topcat', group: 'المبيعات في الفترة', label: 'أكتر قسم مبيعًا', hint: 'من أوردراتنا في الفترة', calc: (c) => ({ value: c.cats[0] ? c.cats[0].name : '—', note: c.cats[0] ? [K.n0(c.cats[0].sold) + ' قطعة · ', h('span', { class: 'num' }, c.pct(c.cats[0].share)), ' من القطع'] : 'مفيش مبيعات في الفترة' }) },
    { id: 'out', group: 'المخزون', label: 'منتجات نفد مخزونها', hint: 'من المنتجات اللي ليها قطع «متاح للبيع» في المخزون', calc: (c) => ({ value: K.n0(c.out.length), unit: 'منتج', note: 'من المنتجات اللي ليها مخزون متسجّل — الباقي حسب الطلب', details: c.out.length ? () => ({ title: 'منتجات نفد مخزونها', sub: 'من صفحة المخزون', headers: c.outH, rows: c.outRowsTxt }) : null }) },
    { id: 'low', group: 'المخزون', label: 'مخزون قرب يخلص', hint: 'أقل من 3 قطع «متاح للبيع» في المخزون', calc: (c) => { const l = c.low || []; return { value: K.n0(l.length), unit: 'منتج', note: 'أقل من 3 قطع في المخزون · محتاج تعيد الطلب', details: l.length ? () => ({ title: 'مخزون قرب يخلص', sub: 'من صفحة المخزون', headers: c.outH, rows: l.map((p) => [nameOf(p), p.sku || '—', p.vendor || '—', siteLabel(p), K.n0(p.invQty), K.n0(p.sales)]) }) : null }; } }, // the meeting of 23 Nov [#34]
    { id: 'ondemand', group: 'المخزون', label: 'حسب الطلب', hint: 'منتجات بتتصنع بعد الأوردر', calc: (c) => { const l = c.prods.filter((p) => p.onDemand); return { value: K.n0(l.length), unit: 'منتج', note: 'من ' + K.n0(c.prods.length) + ' منتج' }; } },
    { id: 'published', group: 'الكتالوج', label: 'منتجات منشورة', hint: 'ظاهرة على الموقع بلغة واحدة على الأقل', calc: (c) => ({ value: K.n0(c.prods.filter((p) => siteSt(p) === 'publish').length), unit: 'منتج', note: liveNote(c.prods), details: oneLangDetails(c.prods) }) },
    { id: 'drafts', group: 'الكتالوج', label: 'مسودات', hint: 'مش ظاهرة في أي لغة', calc: (c) => { const l = c.prods.filter((p) => siteSt(p) === 'draft'); return { value: K.n0(l.length), unit: 'منتج', note: 'مش ظاهرة في أي لغة · محتاجة مراجعة ونشر', details: l.length ? () => ({ title: 'مسودات — ' + l.length, sub: 'من كتالوج ووكومرس', headers: ['المنتج', 'SKU', 'المبتكر'], rows: l.map((p) => [nameOf(p), p.sku, p.vendor || '—']) }) : null }; } },
    { id: 'never', group: 'الكتالوج', label: 'ما اتباعتش ولا مرة', hint: 'منتجات مرات شرائها صفر', calc: (c) => { const l = c.prods.filter((p) => !p.sales); return { value: K.n0(l.length), unit: 'منتج', note: 'فرصة للتسويق أو المراجعة', details: l.length ? () => ({ title: 'ما اتباعتش ولا مرة — ' + l.length, sub: 'من كتالوج ووكومرس', headers: ['المنتج', 'SKU', 'المبتكر', 'الحالة'], rows: l.map((p) => [nameOf(p), p.sku, p.vendor || '—', siteLabel(p) || '—']) }) : null }; } },
    { id: 'bestever', group: 'الكتالوج', label: 'الأكثر مبيعًا على الإطلاق', hint: 'بعدد مرات الشراء من البداية', calc: (c) => { const l = c.prods.slice().sort((x, y) => y.sales - x.sales); return { value: l[0] ? nameOf(l[0]) : '—', note: l[0] ? K.n0(l[0].sales) + ' مرة شراء' : '' }; } },
  ];
  // phase 9 (docs/superpowers/plans/2026-11-05-phase-9-reports.md, decision 7): the reports page's «تقارير المنتجات» tab draws these same
  // blocks — one source. reportBody(redraw) → { blocks, ctx (the KPI picker's, once the report is in), exp (the CSV of the best sellers) };
  // redraw = what «جرّب تاني» redraws (this page's R, or the reports page)
  // the meeting of 23 Nov [#35]: the stock page's pieces «متاح للبيع» per SKU (IBKit.stockNow — what the stock page counts), loaded once
  function invBySku() {
    const KK = window.IBKit; const Inv = window.IBInventory; if (Inv && Inv.state && Inv.state() === 'idle' && Inv.load) Inv.load().then(() => { if (window.IBPages.current === 'products' || window.IBPages.current === 'reports') (R)(); }, () => {});
    const m = new Map(); (KK && KK.stockNow ? KK.stockNow() : []).filter((x) => x.reason === 'متاح للبيع' && String(x.sku || '').trim()).forEach((x) => { const k = String(x.sku).trim(); m.set(k, (m.get(k) || 0) + Math.max(0, Number(x.onHand) || 0)); });
    return m;
  }
  // [#34]: the orders of the period with a sold product — its SKU, a variation of it (SKU-…) or, without a SKU, its name
  const ordersData = () => (window.IBOrders && window.IBOrders.data ? (window.IBOrders.data() || {}).orders || [] : []);
  const lineOf = (x) => (s) => (x.sku ? s.sku === x.sku || String(s.sku || '').indexOf(x.sku + '-') === 0 : s.prod === x.name);
  function productOrders(x, from, to) {
    const os = ordersData().filter((o) => o.date >= from && o.date <= to && (o.subs || []).some(lineOf(x))).sort((a, b) => (a.date < b.date ? 1 : -1));
    const LBS = (st) => { const S0 = window.IBSettings; return S0 && S0.statusLabel ? S0.statusLabel('order', st) : st; };
    U.DetailsModal({ title: 'أوردرات ' + x.name + ' — ' + os.length, sub: 'الفترة: ' + K.dlabel(from) + ' – ' + K.dlabel(to) + ' · اضغط على أي أوردر يفتحه',
      headers: ['رقم الأوردر', 'التاريخ', 'العميل', 'الحالة', 'القطع', 'قيمة السطور'], keep: true,
      rows: os.map((o) => { const ls = o.subs.filter(lineOf(x)); return ['#' + o.id, o.date, o.name || '—', LBS(o.st), String(ls.reduce((t, s) => t + (Number(s.qty) || 0), 0)), money(ls.reduce((t, s) => t + (Number(s.tot) || 0), 0))]; }),
      onRow: (i) => { const O = window.OrdersApp; if (O && O.peek) O.peek(String(os[i].id)); }, source: 'أوردراتنا في الفترة (بتاريخ الأوردر)' });
  }
  function returnsOf(from, to) {
    const m = new Map(); ordersData().filter((o) => o.date >= from && o.date <= to).forEach((o) => (o.subs || []).filter((s) => /^مرتجع/.test(String(s.ss || ''))).forEach((s) => {
      const k = s.sku || s.prod; const x = m.get(k) || { name: s.prod, sku: s.sku, vendor: s.vendor, qty: 0, value: 0, orders: [] }; x.qty += Number(s.qty) || 0; x.value += Number(s.tot) || 0; if (!x.orders.includes(o.id)) x.orders.push(o.id); m.set(k, x); }));
    return [...m.values()].sort((a, b) => b.qty - a.qty || b.value - a.value);
  }
  function reportBody(redraw) {
    const P = PR(); const RB = window.IBReportBlocks;
    const rg = RB ? RB.get() : null; const from = rg ? rg.from : null; const to = rg ? rg.to : null;
    const rep = from ? P.report(from, to) : null;
    if (!rep) {
      const failed = from && P.reportFailed(from, to);
      return { blocks: [failed ? K.Empty('مقدرناش نحسب التقارير', 'في مشكلة في الاتصال.', Button({ size: 'sm', label: 'جرّب تاني', onClick: () => { P.reportRetry(from, to); (redraw || R)(); } })) : U.InlineNote({ children: 'بنحسب التقارير…' })], ctx: null, exp: null };
    }
    // the meeting of 23 Nov [#35] (Safwat: «صفحة المخزون عندنا»): every product is made to order but the ones with pieces «متاح للبيع» recorded
    // on the stock page — those alone are counted (their quantity from there); a draft / pending product is never shown
    const inv = invBySku(); const tracked = all().filter((p) => p.status !== 'مسودة' && p.status !== 'في انتظار المراجعة' && p.sku && inv.has(String(p.sku).trim()))
      .map((p) => Object.assign({}, p, { invQty: inv.get(String(p.sku).trim()) }));
    const out = tracked.filter((p) => p.invQty <= 0).sort((a, b) => (b.sales || 0) - (a.sales || 0));
    const low = tracked.filter((p) => p.invQty > 0 && p.invQty < 3).sort((a, b) => a.invQty - b.invQty); // [#34]: «قرب يخلص» = less than 3 pieces
    const cats = PD.categoriesRank(rep.cats); const catTop = cats.slice(0, 15);
    const per = 'الفترة: ' + K.dlabel(from) + ' – ' + K.dlabel(to); // the period on the big tables' line (2026-11-13-table-head.md)
    const openRec = (id, label) => (id ? h('button', { type: 'button', class: 'link-btn', onClick: () => go('products-edit-' + id + '-data') }, label) : label);
    const sku = (x, n) => h('span', { dir: 'ltr', class: 't-small' }, x + (n > 1 ? ' +' + (n - 1) : ''));
    // [#34]: a sold product's «تفاصيل» = the orders of the period with it (its SKU or a variation of it)
    const topH = ['#', 'المنتج', 'SKU', 'المبتكر', 'مرات البيع (قطع)', 'الأوردرات', 'الإيراد', ''];
    const detBtn = (x) => h('button', { type: 'button', class: 'link-btn', 'data-prod-orders': x.sku || x.name, onClick: () => productOrders(x, from, to) }, 'تفاصيل');
    const topRows = rep.top.map((x, i) => [K.n0(i + 1), openRec(x.id, x.name), sku(x.sku, x.skuCount), x.vendor, K.n0(x.qty), K.n0(x.orders), money(x.revenue), detBtn(x)]);
    const outH = ['المنتج', 'SKU', 'المبتكر', 'الحالة', 'في المخزن', 'مرات الشراء'];
    const outRows = out.map((p) => [openRec(p.id, nameOf(p)), sku(p.sku || '—', 1), p.vendor || '—', siteTag(p), K.n0(p.invQty), K.n0(p.sales)]);
    const lowRows = low.map((p) => [openRec(p.id, nameOf(p)), sku(p.sku || '—', 1), p.vendor || '—', siteTag(p), K.n0(p.invQty), K.n0(p.sales)]);
    // [#34] (Safwat: «المنتجات بحالة مرتجع»): the order lines «مرتجع للمخزن» / «مرتجع للمبتكر» of the period's orders, by product
    const rets = returnsOf(from, to);
    const retH = ['المنتج', 'SKU', 'المبتكر', 'القطع', 'القيمة', 'الأوردرات'];
    const retRows = rets.map((x) => [x.name, sku(x.sku || '—', 1), x.vendor || '—', K.n0(x.qty), money(x.value), K.n0(x.orders.length)]);
    const catH = ['#', 'القسم', 'القطع المباعة', 'النسبة', 'الإيراد', 'الأوردرات', 'المنتجات'];
    const pct = (v) => Math.round(v * 1000) / 10 + '%';
    const catRows = catTop.map((c) => [K.n0(c.rank), c.name, K.n0(c.sold), pct(c.share), money(c.revenue), K.n0(c.orders), K.n0(c.products)]);
    const byStatus = [...out.reduce((m, p) => m.set(siteLabel(p), (m.get(siteLabel(p)) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
    const maxC = catTop.length ? catTop[0].sold || 1 : 1;
    const kpiCtx = { rep, out, low, cats, pct, prods: all(), topH, outH, topRowsTxt: rep.top.map((x, i) => [K.n0(i + 1), x.name, x.sku, x.vendor, K.n0(x.qty), K.n0(x.orders), money(x.revenue), '']), outRowsTxt: out.map((p) => [nameOf(p), p.sku || '—', p.vendor || '—', siteLabel(p), K.n0(p.invQty), K.n0(p.sales)]) };
    const exp = { label: 'المنتجات الأكثر مبيعًا', headers: topH.slice(0, 7), rows: rep.top.map((x, i) => [i + 1, x.name, x.sku, x.vendor, x.qty, x.orders, x.revenue]) };
    return { ctx: kpiCtx, exp, blocks: [
      h('div', { class: 'cards', 'data-rgroup': 'kpis', 'data-prod-kpis': String(KPIS.length) }, KPIS.map((k) => { let v; try { v = k.calc(kpiCtx); } catch (e) { v = { value: '—' }; }
        const el = U.KpiTile({ label: k.label, value: typeof v.value === 'string' ? v.value : String(v.value), unit: v.unit, compare: 'off', note: v.note, details: v.details || null });
        el.setAttribute('data-pn-id', 'kpi:' + k.id); if (!KPI_DEF.includes(k.id)) el.setAttribute('data-pn-off', ''); return el; })),
      stockCards(),
      Card('المنتجات الأكثر مبيعًا — أعلى 20', '', rep.top.length ? U.Table({ cls: 'dt rp-top', headers: topH, rows: topRows }) : K.Empty('مفيش مبيعات في الفترة دي', 'غيّر الفترة من فوق.'), null, null, { when: per, noun: ['منتج', 'المنتجات'] }),
      h('div', { class: 'charts', 'data-rgroup': 'charts' },
        U.ChartCard({ title: 'الأقسام الأكثر مبيعًا', subtitle: 'القطع المباعة · أعلى 10', footnote: 'المنتج اللي في أكتر من قسم بيتحسب في كل قسم · الأقسام اللي ليها نفس الاسم اتجمعت', body: catTop.length ? h('div', { class: 'bars' }, catTop.slice(0, 10).map((c, i) => U.BarRow({ tone: i === 0 ? 'brand' : i < 3 ? 'gold' : 'neutral', label: c.name, value: K.n0(c.sold), pct: c.sold / maxC }))) : K.Empty('مفيش مبيعات', 'غيّر الفترة من فوق.') }),
        U.ChartCard({ title: 'المخزون اللي خلص', subtitle: K.n0(out.length) + ' منتج حسب الحالة', footnote: '«حسب الطلب» مش بيتحسب نفد · التركيبات لوحدها مش ظاهرة هنا (المنتج بيظهر لما كل تركيباته تخلص)', body: out.length ? h('div', { class: 'bars' }, byStatus.map(([k, n], i) => U.BarRow({ tone: i === 0 ? 'brand' : 'gold', label: k, value: K.n0(n), pct: n / out.length }))) : K.Empty('كله متاح', 'مفيش منتج نفد مخزونه.') })),
      h('div', { 'data-rp-out': '' }, Card('منتجات نفد مخزونها', '', out.length ? U.Table({ cls: 'dt rp-out', headers: outH, rows: outRows }) : K.Empty('مفيش منتج نفد', inv.size ? 'المنتجات اللي ليها قطع «متاح للبيع» في المخزون كلها لسه فيها.' : 'كل المنتجات حسب الطلب — مفيش منتج ليه قطع «متاح للبيع» متسجّلة في المخزون.'), null, null, { noun: ['منتج', 'المنتجات'] })),
      h('div', { 'data-rp-low': '' }, Card('مخزون قرب يخلص (أقل من 3 قطع)', '', low.length ? U.Table({ cls: 'dt rp-low', headers: outH, rows: lowRows }) : K.Empty('مفيش منتج قرب يخلص', 'من المنتجات اللي ليها قطع «متاح للبيع» في المخزون.'), null, null, { noun: ['منتج', 'المنتجات'] })),
      h('div', { 'data-rp-returns': '' }, Card('المرتجعات', '', retRows.length ? U.Table({ cls: 'dt rp-ret', headers: retH, rows: retRows }) : K.Empty('مفيش مرتجعات في الفترة دي', 'غيّر الفترة من فوق.'), null, null, { when: per, noun: ['منتج', 'المنتجات'] })),
      Card('الأقسام الأكثر مبيعًا', '', catTop.length ? U.Table({ cls: 'dt rp-cats', headers: catH, rows: catRows }) : K.Empty('مفيش مبيعات في الفترة دي', 'غيّر الفترة من فوق.'), null, null, { when: per, noun: ['قسم', 'الأقسام'], count: [catTop.length, cats.length] }),
      h('p', { class: 'source t-small help' }, 'المصدر: أوردراتنا (الأوردر بتاريخه بتوقيت القاهرة، والسطر على الترجمة العربية بيتحسب على المنتج الإنجليزي) · كتالوج ووكومرس للمخزون.')] };
  }
  // decision 62: «نظرة عامة» — the catalog now (products, published, drafts / pending, out of stock and still published) and, in the
  // reports period, the best sellers and the best categories (the reports tab's own numbers: products_report)
  function overviewView() {
    const P = PR(); const L = all(); const RB = window.IBReportBlocks; const rg = RB ? RB.get() : null;
    const by = (k) => L.filter((p) => siteSt(p) === k).length; // decision 1: the pair's state on the site
    const rep = rg && rg.from ? P.report(rg.from, rg.to) : null;
    const failed = rg && rg.from && !rep && P.reportFailed(rg.from, rg.to);
    const openRec = (id, label) => (id ? h('button', { type: 'button', class: 'link-btn', onClick: () => go('products-edit-' + id + '-data') }, label) : label);
    const wait = () => (failed ? K.Empty('مقدرناش نحسب المبيعات', 'في مشكلة في الاتصال.', Button({ size: 'sm', label: 'جرّب تاني', onClick: () => { P.reportRetry(rg.from, rg.to); R(); } })) : U.InlineNote({ children: 'بنحسب المبيعات…' })); // one per card
    const cats = rep ? PD.categoriesRank(rep.cats).slice(0, 10) : [];
    // a top-10 list: no automatic filter / sort / columns button in its header (the kit leaves an own-filter / data-no-cols card alone)
    const small = (el) => { el.classList.add('own-filter'); el.setAttribute('data-no-cols', ''); return el; };
    return [
      h('div', { class: 'toolbar pr-rep-bar' }, RB ? RB.range() : null, h('span', { class: 't-small help' }, 'الفترة للأكثر مبيعًا — زي صفحة التقارير')),
      h('div', { class: 'cards', 'data-prod-ov': '' },
        U.KpiTile({ label: 'المنتجات', value: K.n0(L.length), unit: 'منتج', compare: 'off', note: 'في السجل (من غير المهملات)' }),
        U.KpiTile({ label: 'منشور', value: K.n0(by('publish')), unit: 'منتج', compare: 'off', note: liveNote(L), details: oneLangDetails(L) }),
        U.KpiTile({ label: 'مسودة / في انتظار المراجعة', value: K.n0(by('draft') + by('pending')), unit: 'منتج', compare: 'off', note: 'مش ظاهر في أي لغة' }),
        null), // B3 (the owner, 11 Nov — «… ستوكه … ملوش لازمة»): no out-of-stock tile or table here
      // B3 (the owner, 11 Nov — «صغر ال width … جدولين جمب بعض»): the two tables side by side on a wide screen, narrower (no SKU)
      h('div', { class: 'pr-ov-two', 'data-ov-two': '' },
        small(Card('المنتجات الأكثر مبيعًا — أعلى 10', rep ? K.n0(Math.min(10, rep.top.length)) + ' منتج' : '', !rep ? wait() : rep.top.length ? U.Table({ cls: 'dt ov-top', headers: ['#', 'المنتج', 'المبتكر', 'القطع', 'الإيراد'], rows: rep.top.slice(0, 10).map((x, i) => [K.n0(i + 1), openRec(x.id, x.name), x.vendor, K.n0(x.qty), money(x.revenue)]) }) : K.Empty('مفيش مبيعات في الفترة دي', 'غيّر الفترة من فوق.'))),
        small(Card('الأقسام الأكثر مبيعًا — أعلى 10', rep ? K.n0(cats.length) + ' قسم' : '', !rep ? wait() : cats.length ? U.Table({ cls: 'dt ov-cats', headers: ['#', 'القسم', 'القطع المباعة', 'الإيراد', 'الأوردرات'], rows: cats.map((c) => [K.n0(c.rank), c.name, K.n0(c.sold), money(c.revenue), K.n0(c.orders)]) }) : K.Empty('مفيش مبيعات في الفترة دي', 'غيّر الفترة من فوق.')))),
      h('p', { class: 'source t-small help' }, 'المصدر: مرآة كتالوج ووكومرس للحالة (المنتج منشور لو نسخة منه على الأقل منشورة — العربي أو الإنجليزي) · أوردراتنا في الفترة للأكثر مبيعًا.')];
  }
  // decision 62: «سجل الحركة» — who changed which product: edits, bulk edits, trash / restore, duplicates, new products from the studio,
  // images, making days, new categories (IBProducts.loadLog — activity_log under its RLS)
  const LOG_LABEL = { 'product.save': 'تعديل منتج', 'product.bulk': 'تعديل جماعي', 'product.trash': 'نقل للمهملات', 'product.restore': 'رجوع من المهملات', 'product.duplicate': 'تكرار كمنتج جديد', 'product.create': 'منتج جديد (الاستوديو)', 'product.images.add': 'إضافة صور', 'product.lead': 'مدة التصنيع', 'product.category.create': 'قسم جديد', 'product.category.update': 'تعديل قسم', 'product.category.delete': 'حذف قسم' };
  // B3 (the owner, 11 Nov — «سجل الحركة … ال ui مش مظبوط»): the card like the other tables — its title and count, a dropdown per filter
  // (the move · by whom, several picks each, «اعرض N حركة») and «تحديث» in its header, the table under it
  // comments decision 80 (the owner 15 Nov — «كل سجلات الحركات يبقي فيها فلتر التاريخ»): the log's own period — the system's picker above
  // the table (IBReportBlocks.logPeriod('products')); with a period the server is asked for that period's rows, else the newest 200
  let logAsked = null; st.logF = st.logF || { kind: [], by: [] }; // logAsked: the period the log was last asked for ('' = the newest)
  function logView() {
    const P = PR(); const RB = window.IBReportBlocks; const per = RB && RB.logRange ? RB.logRange('products') : null; const perKey = per ? per.from + '|' + per.to : '';
    if (logAsked !== perKey && P.loadLog) { logAsked = perKey; P.loadLog(per).then(() => { if (window.IBPages.current === 'products' && st.view === 'log') R(); }); }
    const raw = P.log ? P.log() : null; const all0 = (raw || []).filter((e) => !RB || !RB.logIn || RB.logIn('products', e.at));
    const who = (e) => e.actor || '—';
    const pass = (f) => (e) => (!f.kind.length || f.kind.includes(e.action)) && (!f.by.length || f.by.includes(who(e)));
    const rows = all0.filter(pass(st.logF));
    const kinds = Object.keys(LOG_LABEL).filter((k) => all0.some((e) => e.action === k)).map((k) => [k, LOG_LABEL[k]]);
    const people = [...new Set(all0.map(who))].sort((a, b) => a.localeCompare(b, 'ar')).map((x) => [x, x]);
    const logFilter = K.FilterMenu({ id: 'plog', label: 'فلتر سجل الحركة', noun: 'حركة', value: st.logF, groups: [{ key: 'kind', label: 'الحركة', options: kinds }, { key: 'by', label: 'بواسطة', options: people }],
      count: (d) => all0.filter(pass(Object.assign({ kind: [], by: [] }, d))).length, onApply: (d) => { st.logF = Object.assign({ kind: [], by: [] }, d); R(); } }); // the owner 12 Nov: one «فلتر»
    const when = (iso) => { try { return new Date(iso).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(iso || '').slice(0, 16); } };
    const body = raw == null ? U.InlineNote({ children: 'بنحمّل سجل الحركة…' }) : rows.length ? U.Table({ cls: 'dt plog', headers: ['الوقت', 'الحركة', 'المنتجات / التفاصيل', 'بواسطة'], rows: rows.map((e) => [when(e.at), h('span', { 'data-plog-row': e.action }, LOG_LABEL[e.action] || e.action), e.productId ? h('button', { type: 'button', class: 'link-btn', onClick: () => go('products-edit-' + e.productId + '-data') }, e.text || '#' + e.productId) : e.text || '—', who(e)]) })
      : K.Empty(all0.length ? 'مفيش حركات بالفلاتر دي' : per ? 'مفيش حركات في الفترة دي' : 'لسه مفيش حركات', all0.length ? 'غيّر الفلاتر من فوق.' : per ? 'غيّر الفترة من فوق الجدول، أو اضغط «كل الفترات».' : 'التعديل والمهملات والتكرار والصور ومدة التصنيع بيتسجلوا هنا.');
    // «تحديث» (the page's own button) before the kit's «بحث» · «فلتر» — the head's order (2026-12-23-ui-rhythm.md R2; the live check, decision 6)
    const actions = h('span', { class: 'acts-inline' }, Button({ type: 'text', size: 'sm', icon: 'refresh', label: 'تحديث', attrs: { 'data-plog-refresh': '' }, onClick: () => { logAsked = null; R(); } }),
      logFilter);
    return [RB && RB.logPeriod ? RB.logPeriod('products') : null, K.TableSection({ title: 'سجل الحركة', sub: raw == null ? '' : K.n0(rows.length) + ' من ' + K.n0(all0.length) + ' حركة', actions, body, cls: 'own-filter plog-card' }),
      h('p', { class: 'source t-small help' }, 'المصدر: سجل النشاط — أرقام المنتجات وأسماء الحقول بس · ' + (per ? 'حركات الفترة المختارة' : 'آخر 200 حركة — اختار فترة من فوق لحركات أقدم') + ' (الأدمن بيشوف الكل، والباقي حركاتهم).')].filter(Boolean);
  }
  function reportsView() {
    const RB = window.IBReportBlocks;
    const body = reportBody(R);
    const bar = h('div', { class: 'toolbar pr-rep-bar' }, RB ? RB.range() : null, h('span', { class: 't-small help grow' }, 'الأكثر مبيعًا والأقسام من أوردراتنا في الفترة (من غير الملغي والمسترجع والفاشل) · المخزون من كتالوج ووكومرس دلوقتي.'));
    return [bar, RB && RB.compare ? RB.compare('products') : null].concat(body.blocks); // comments decision 14: the comparison card under the period
  }
  // the reports page's tab (phase 9): the same blocks once the mirror is in; the picker is this page's (user_prefs products.kpis)
  function reportBlocks(redraw) {
    const P = PR(); if (!P || !can().view) return { blocks: [K.Empty('مش مسموحلك تشوف المنتجات', 'اطلب صلاحية «المنتجات» من الأدمن.')], ctx: null, exp: null };
    P.ensure();
    if (P.state() === 'error') return { blocks: [K.Empty('مقدرناش نحمّل المنتجات', 'في مشكلة في الاتصال.', Button({ size: 'sm', label: 'جرّب تاني', onClick: () => { P.load(); if (redraw) redraw(); } }))], ctx: null, exp: null };
    if (P.state() !== 'ready') return { blocks: [U.InlineNote({ children: 'بنحمّل المنتجات…' })], ctx: null, exp: null };
    return reportBody(redraw);
  }
  // phase 13 decision 62 (owner 11 Nov — «نظرة عامة وسجل الحركة وسجل المنتجات بدل السجل ٤،١٥٢، وإضافة بعد نظرة عامة وسجل الحركة قبل التقارير»)
  const TAB_HASH = { overview: 'products-overview', add: 'products-add', records: 'products-records', cats: 'products-cats', log: 'products-log', reports: 'products-reports' };
  const mainTabs = () => K.MainTabs({ items: [{ id: 'overview', label: 'نظرة عامة' }, { id: 'add', label: 'إضافة' }, { id: 'records', label: 'سجل المنتجات' }, { id: 'cats', label: 'الأقسام' }, { id: 'log', label: 'سجل الحركة' }, { id: 'reports', label: 'التقارير' }], active: st.tab, onChange: (id) => go(TAB_HASH[id] || 'products-records'), label: 'أقسام المنتجات' });
  function view() {
    const P = PR(); const C = can();
    // decision 3: the page needs products.view (orders.view reads the mirror for the orders screen only)
    if (!P || !C.view) return [K.PageHead('المنتجات', null, null), K.Empty('مش مسموحلك تشوف المنتجات', 'اطلب صلاحية «المنتجات» من الأدمن.')];
    P.ensure();
    if (st.view === 'edit') return editView();
    if (st.view === 'studio' && window.IBStudioView) return window.IBStudioView.view(K.PageHead('المنتجات', null, null));
    if (st.view === 'flow' && window.IBFlowView) return window.IBFlowView.view(K.PageHead('المنتجات', null, null));
    if (st.view === 'tool-content' && window.IBContentView) return window.IBContentView.view();
    if (st.view === 'tool-images' && window.IBImagesView) return window.IBImagesView.view();
    // «تخصيص التقارير» (phase 10 decision 22; Safwat 1 Dec [#18, #19]: ONE button on every tab — the reports tab too, its cards in the same list)
    const custom = true; const pkey = 'products:' + st.view;
    const head = K.PageHead('المنتجات', 'عدّل المنتجات اللي على الموقع. البيانات والصور متخزنة على ووكومرس.', [custom && K.PanelButton ? K.PanelButton(pkey, 'المنتجات — ' + (st.view === 'add' ? 'الإضافة' : st.view === 'cats' ? 'الأقسام' : st.view === 'overview' ? 'نظرة عامة' : st.view === 'log' ? 'سجل الحركة' : st.view === 'trash' ? 'المحذوفات' : st.view === 'reports' ? 'التقارير' : 'السجل'), () => document.querySelector('#pg-products .panel'), R) : null, Button({ type: 'brand', label: '+ دفعة منتجات جديدة', onClick: startStudio })]);
    head.firstChild.append(fresh());
    let body;
    if (P.state() === 'error') body = [K.Empty('مقدرناش نحمّل المنتجات', 'في مشكلة في الاتصال.', Button({ size: 'sm', label: 'جرّب تاني', onClick: () => P.load() }))];
    else if (P.state() !== 'ready' && st.view !== 'add') body = [U.InlineNote({ children: 'بنحمّل المنتجات…' })];
    else body = st.view === 'add' ? addView() : st.view === 'trash' ? trashView() : st.view === 'reports' ? reportsView() : st.view === 'cats' ? catsView() : st.view === 'overview' ? overviewView() : st.view === 'log' ? logView() : recordsView();
    const panel = h('div', { class: 'panel', role: 'tabpanel', 'aria-labelledby': 'tab-' + st.tab }, ...body.filter(Boolean));
    if (custom && K.applyPanelPrefs) setTimeout(() => K.applyPanelPrefs(pkey, panel), 0);
    return [head, mainTabs(), panel];
  }
  // the edit page is not drawn again under the member's typing — but for once: when it was opened by its link before the list came
  // (no record yet → no maker, no commission figures, no categories), it is drawn when the product's record arrives
  // decision 20: the product page redraws when the stock figures come (or fail) — opened straight from a link, the mirror arrives first
  // and the figures after it; the page used to wait on «بنحمّل المخزون…» until something else drew it
  document.addEventListener('ib:products', (e) => { if (window.IBPages.current !== 'products') return; if (st.view !== 'edit') R(); else if ((e.detail && e.detail.stock) || (!st.hadRec && byId(st.editId))) R(); });
  // a deep link opened before the sign-in finished: draw again once the permissions are known
  document.addEventListener('ib:directory', () => { if (window.IBPages.current === 'products') R(); });

  window.IBPages.register('products', { title: 'المنتجات', hash: (hs) => route(hs), defaultHash, view, canLeave: (proceed) => leaveGuard(proceed), api: { st, go, catsView, catModel, newCat, editCat, delCat, catProducts, /* B5: the bundles page draws the site's tree with these */ /* the page a product was opened from (its «رجوع») */ backFrom: (id, hash, label) => { st.back = /^[a-z0-9-]{1,60}$/.test(String(hash)) ? { id: Number(id), hash: String(hash), label: String(label || 'رجوع') } : null; }, planCategories: openPlan, ensure: () => { if (PR()) PR().ensure(); }, ready: () => !!PR() && PR().state() === 'ready', makerItems, openRecords, openEdit: (id) => go('products-edit-' + id), copyLinks, reportBlocks, editWhy, bulkPrice, makerPrice, makerMove, toDraft, publish, toTrash, moveBrand, moveVendor, changeCat, bulkStock, thumb: (p) => Thumb(p.img) } });
})();
