/* «العروض المجمعة» — the bundles' page in the right-hand menu (Safwat 29 Dec: «المفروض تبقى موجودة في القائمة الرئيسية على اليمين،
   وظاهر فيها العروض المجمعة بحيث إن أنا أقدر أشوف المنتجات بتاعة العروض المجمعة وأضيف أقسام للعروض المجمعة» — brief-B5-v2.md §1).
   Not a block: IBPages.register('bundles'). Two tabs, and nothing is written to the site from here:
   - «العروض»: every bundle saved in studio_batches (type «Bundle»), each with its picture and name, its pieces, the offer price (the
     admin's alone — Safwat 28 Dec, 0354: another member sees no number at all), its category, its stock and its state. A draft says
     what it is short of, in the words of the fifth step's own list (IBBundleRules.missingOf — one rule, page and server).
   - «الأقسام»: the site's categories, the branch under the main category «العروض المجمعة» (the fixed slug `bundles`) only. The tree
     is the products page's own (catsView({ root })), never a copy, and the main category is made from here with the same form and the
     same way (woo-sync category_create) when the site does not have it yet.
   The numbers are read from the products' own records every time the page is drawn (IBFlowView.readBundle): the batch keeps its pieces'
   ids and how many of each, never a price. The page's pieces, prices, stock and «ناقص» all come from the flow's own functions. */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button, Icon } = U;
  const ST = () => window.IBStudio, F = () => window.IBFlowView, R0 = () => window.IBBundleRules, P = () => window.IBProducts;
  const st = { tab: 'offers', q: '', filter: 'all', rows: null, loading: false, loaded: false, err: '', forbidden: false, open: new Set() };
  const draw = () => { if (window.IBPages && window.IBPages.current === 'bundles') window.IBPages.render('bundles'); };
  const money = (n) => (n == null || n === '' || !Number.isFinite(Number(n)) ? '—' : K.n0(n) + ' ج.م');
  const canAdd = () => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm('products.add') === 'F' : false);
  const admin = () => (F() && F().bndlAdmin ? F().bndlAdmin() : false);
  const catsOf = () => (P() && P().categories ? P().categories() : []);
  const catOf = (id) => catsOf().find((c) => c.id === Number(id)) || null;
  const rootCat = () => catsOf().find((c) => !c.parentId && c.slug === 'bundles') || null;
  const safeSrc = (s) => (typeof s === 'string' && s.startsWith('https://') ? s : '');
  const Thumb = (path, cls) => { const u = path ? safeSrc(ST() && ST().imageUrl ? ST().imageUrl(path) : '') : '';
    return u ? h('span', { class: 'thumb ' + (cls || '') }, h('img', { src: u, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }))
      : h('span', { class: 'thumb empty-img ' + (cls || ''), role: 'img', 'aria-label': 'من غير صورة' }, Icon('image', 'sm')); };
  // «قطعتين» / «3 قطع» — the system's own counting, never «2 قطعة»
  const piecesLabel = (n) => { const v = Number(n) || 0; return v === 1 ? 'قطعة واحدة' : v === 2 ? 'قطعتين' : K.n0(v) + ' قطع'; };

  // ---------------- routing ----------------
  function route(hs) {
    const m = /^bundles(?:-(offers|cats))?$/.exec(String(hs || ''));
    if (!m) return false;
    st.tab = m[1] === 'cats' ? 'cats' : 'offers';
    return true;
  }
  const defaultHash = () => (st.tab === 'cats' ? 'bundles-cats' : 'bundles');
  const setTab = (id) => { st.tab = id; try { history.replaceState(null, '', '#' + (id === 'cats' ? 'bundles-cats' : 'bundles')); } catch (e) { /* sandbox */ } draw(); };

  // ---------------- the data ----------------
  async function load() {
    if (st.loading) return;
    st.loading = true; st.err = '';
    if (P() && P().ensure) P().ensure(); // the pieces and the tree are read from the products' own mirror
    let r = { ok: false, reason: 'network', rows: [] };
    try { r = ST() && ST().bundles ? await ST().bundles() : r; } catch (e) { r = { ok: false, reason: 'network', rows: [] }; }
    st.loading = false; st.loaded = true;
    if (!r.ok) { st.rows = null; st.forbidden = false; st.err = r.reason === 'forbidden' ? 'مش مسموحلك تشوف العروض المجمعة' : 'مقدرناش نجيب العروض المجمعة — جرّب تاني'; draw(); return; }
    st.rows = r.rows || []; st.forbidden = !!r.forbidden; st.err = ''; draw();
  }
  const ensure = () => { if (!st.loading && !st.loaded) load(); };

  // one saved bundle as the page shows it — every number from the flow's own functions, never worked out again here
  function model() {
    const FL = F(), BR = R0(); const isAdmin = admin();
    return (st.rows || []).map((row) => {
      const b = row.bundle && typeof row.bundle === 'object' ? row.bundle : {};
      const read = FL && FL.readBundle ? FL.readBundle(b) : { pieces: [], gone: [], out: [] };
      const cust = BR && BR.customerOf ? BR.customerOf(read.pieces, b.discountPct) : { price: null, listTotal: null, unknown: true };
      const stock = BR && BR.stockOf ? BR.stockOf(read.pieces) : null;
      const missing = BR && BR.missingOf ? BR.missingOf(b, read.pieces) : [];
      const name = String(b.nameAr || b.nameEn || row.title || 'طقم من غير اسم');
      // what the member's own search reads: the two names, the pieces' names and their SKUs (from the products' records)
      const skus = read.pieces.map((p) => { const rec = P() && P().get ? P().get(p.productId) : null; return (rec && rec.sku) || ''; }).filter(Boolean);
      const text = [name, b.nameEn || '', row.title || ''].concat(read.pieces.map((p) => p.name), skus).join(' ').toLowerCase();
      return { row, b, read, cust, stock, missing, name, nameEn: String(b.nameEn || ''), text, cat: catOf(b.categoryId), ready: missing.length === 0, isAdmin };
    });
  }
  // how many bundles sit in each category (its own and the ones under it) — the tree's number
  function countMap() {
    const byId = new Map(catsOf().map((c) => [c.id, c])); const n = new Map();
    (st.rows || []).forEach((row) => {
      let id = Number((row.bundle || {}).categoryId) || 0; const seen = new Set();
      while (id && byId.has(id) && !seen.has(id)) { seen.add(id); n.set(id, (n.get(id) || 0) + 1); id = byId.get(id).parentId || 0; }
    });
    return n;
  }
  // the category's page on the site: its origin from the site's own permalinks (never a domain written here) and WooCommerce's own
  // /product-category/ path. No permalink known = no link (the item is not drawn), never a guessed address.
  function linkOf(c) {
    if (!c || !c.slug) return null;
    const one = (P() && P().list ? P().list() : []).find((p) => /^https:\/\//.test(p.permalink || ''));
    if (!one) return null;
    try { return new URL(one.permalink).origin + '/product-category/' + encodeURIComponent(c.slug) + '/'; } catch (e) { return null; }
  }

  // ---------------- «العروض» ----------------
  function chips(list) {
    const ready = list.filter((x) => x.ready).length;
    const items = [['all', 'الكل', list.length], ['ready', 'جاهزة للنشر', ready], ['draft', 'مسودات', list.length - ready]];
    return h('div', { class: 'bndl-chips', role: 'group', 'aria-label': 'فلتر العروض' }, items.map(([id, label, n]) =>
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(st.filter === id), 'data-bundle-filter': id,
        onClick: () => { st.filter = id; draw(); } }, label + ' ' + K.n0(n))));
  }
  function searchBox() {
    return h('label', { class: 'search-field bndl-search' }, Icon('search', 'sm'),
      h('input', { type: 'search', class: 'input', id: 'bndl-page-q', placeholder: 'دوّر باسم العرض أو القطعة أو الـ SKU', 'aria-label': 'ابحث في العروض المجمعة', value: st.q,
        'data-bundle-page-q': '', onInput: (e) => { st.q = e.target.value; clearTimeout(st.qt); st.qt = setTimeout(() => { const box = document.querySelector('[data-bundle-rows]'); if (box) box.replaceChildren(...rowNodes()); }, 200); } }));
  }
  function priceCell(x) {
    if (!x.isAdmin) return Number(x.b.discountPct) > 0 ? h('span', { class: 't-small' }, 'اتحدد') : h('span', { class: 't-small sub' }, 'مستني الأدمن');
    if (x.cust.unknown) return h('span', { class: 't-small sub' }, 'مش ظاهر');
    return h('span', { class: 'bndl-price' }, h('b', null, money(x.cust.price)), x.cust.listTotal && x.cust.listTotal > x.cust.price ? h('small', { class: 't-small sub' }, 'بدل ' + money(x.cust.listTotal)) : null);
  }
  function stateCell(x) {
    const words = F() && F().missingWords ? F().missingWords(x.missing, x.isAdmin) : x.missing;
    return h('div', { class: 'bndl-state' }, x.ready ? K.Tag('success', 'جاهز للنشر') : K.Tag('neutral', 'مسودة'),
      words.length ? h('small', { class: 't-small' }, 'ناقص: ' + words.join(' · ')) : null,
      x.read.out.length ? h('div', { class: 'bndl-warn' }, x.read.out.map((n) => K.Tag('orange', n))) : null,
      x.read.gone.length ? h('div', { class: 'bndl-warn' }, x.read.gone.map((g) => K.Tag('error', 'قطعة اتشالت من الموقع'))) : null);
  }
  function openFlow(x) { if (F() && F().openBundle) F().openBundle(x.row.id, Math.max(1, Math.min(5, Number(x.row.step) || 1))); }
  function rowCells(x) {
    const recs = x.read.pieces.map((p) => (P() && P().get ? P().get(p.productId) : null)).filter(Boolean);
    return [
      h('span', { class: 'bndl-name' }, Thumb(x.b.main, 'bndl-thumb'), h('span', { class: 'bndl-nm' }, h('b', null, x.name), x.nameEn && x.nameEn !== x.name ? h('small', { class: 't-small sub', dir: 'ltr' }, x.nameEn) : null)),
      h('span', { class: 'bndl-pieces' }, h('span', { class: 'bndl-thumbs' }, recs.slice(0, 3).map((r) => Thumb(r.img, 'bndl-mini'))), h('small', { class: 't-small' }, piecesLabel(x.read.pieces.length))),
      priceCell(x),
      h('span', { class: 't-small' }, x.cat ? x.cat.name : '—'),
      h('span', { class: 'bndl-stock' }, x.stock == null ? (x.read.pieces.some((p) => p.demand) ? 'بالطلب' : 'مش معروف') : K.n0(x.stock)),
      stateCell(x),
      h('span', { class: 'acts-inline' }, Button({ size: 'sm', type: x.ready ? 'default' : 'primary', label: x.ready ? 'تعديل' : 'كمّل', attrs: { 'data-bundle-open': x.row.id }, onClick: () => openFlow(x) }),
        h('span', { class: 'bndl-menu' }, K.RowMenu([{ label: 'مسح', icon: 'trash', danger: true, run: () => remove(x) }], 'إجراءات ' + x.name))),
    ];
  }
  function remove(x) {
    K.confirm({ title: 'تحذف «' + x.name + '»؟', text: 'العرض بيختفي من الصفحة ومن «الشغل المحفوظ». حاجة اتنشرت على الموقع مابتتمسحش من هنا.', okLabel: 'احذف', okType: 'danger',
      onOk: async () => { const r = ST() && ST().archive ? await ST().archive(x.row.id) : { ok: false }; K.toast(r.ok ? 'اتشال العرض' : 'ماتشالش — جرّب تاني', r.ok ? 'success' : 'error'); if (r.ok) load(); } });
  }
  function shownList(list) {
    const q = st.q.trim().toLowerCase();
    return list.filter((x) => (st.filter === 'ready' ? x.ready : st.filter === 'draft' ? !x.ready : true) && (!q || x.text.includes(q)));
  }
  function rowNodes() {
    const list = model(); const shown = shownList(list);
    if (!shown.length) return [K.Empty(st.q || st.filter !== 'all' ? 'مفيش عرض بالوصف ده' : 'لسه مفيش عروض مجمعة',
      st.q || st.filter !== 'all' ? 'جرّب كلمة تانية أو شيل الفلتر.' : 'اعمل أول عرض مجمّع — منتجات موجودة بتتباع مع بعض بسعر عرض.',
      canAdd() && !st.q && st.filter === 'all' ? Button({ type: 'primary', icon: 'plus', label: 'عرض مجمّع جديد', onClick: start }) : null)];
    return [h('div', { class: 'scroll-x bndl-table' }, U.Table({ cls: 'dt', headers: ['العرض', 'القطع', 'السعر', 'القسم', 'المتاح', 'الحالة', ''],
      rows: shown.map(rowCells) }))];
  }
  function offersTab() {
    if (st.loading) return [U.InlineNote({ children: 'بنحمّل العروض…' })];
    if (st.err) return [h('p', { class: 't-small bndl-err', role: 'alert' }, st.err), Button({ type: 'default', label: 'جرّب تاني', onClick: () => { st.loaded = false; load(); } })];
    if (st.forbidden) return [K.Empty('العروض بتظهر هنا لما تتنشر', 'الشوف والإضافة لصلاحية «إضافة منتجات». اطلبها من الأدمن لو محتاجها.')];
    const list = model();
    return [
      h('p', { class: 't-small sub bndl-note' }, Icon('alert', 'sm'), 'العروض محفوظة على السيستم. النشر على الموقع هيتفتح بعد تجربة الطقم على موقع التجربة.'),
      h('div', { class: 'bndl-bar' }, chips(list), h('span', { class: 'grow' }), searchBox()),
      h('div', { class: 'bndl-rows', 'data-bundle-rows': '' }, ...rowNodes()),
    ];
  }

  // ---------------- «الأقسام» ----------------
  function catsTab() {
    const root = rootCat();
    if (!root) {
      return [
        K.Empty('لسه مفيش قسم «العروض المجمعة» على الموقع', 'القسم الرئيسي بيتعمل مرة واحدة، وبعد كده كل أقسام العروض بتتحط تحته.',
          canAdd() ? Button({ type: 'primary', icon: 'plus', label: 'اعمل القسم الرئيسي', attrs: { 'data-bundle-mkroot': '' }, onClick: makeRoot }) : null),
      ];
    }
    const api = window.IBPages.all().products && window.IBPages.all().products.api;
    if (!api || !api.catsView) return [U.InlineNote({ children: 'بنفتح الأقسام…' })];
    const n = countMap();
    return api.catsView({ root: root.id, counts: (c) => n.get(c.id) || 0, unit: 'عرض', linkOf, bulk: false });
  }
  // the main category, with the products page's own form — its two names and `bundles` already written, and the member presses
  function makeRoot() {
    const api = window.IBPages.all().products && window.IBPages.all().products.api;
    if (!api || !api.newCat) { K.toast('الأقسام مش جاهزة لسه — جرّب تاني', 'error'); return; }
    api.newCat(null, { title: 'قسم «العروض المجمعة» على الموقع', submitLabel: 'اعمل القسم', values: { en: 'Bundles', ar: 'العروض المجمعة', slug: 'bundles' },
      after: () => { st.loaded = false; if (P() && P().load) P().load({ quiet: true }); draw(); } });
  }

  // ---------------- the page ----------------
  function view() {
    ensure();
    const head = K.PageHead('العروض المجمعة', 'منتجات موجودة بتتباع مع بعض بسعر عرض',
      canAdd() ? Button({ type: 'primary', icon: 'plus', label: 'عرض مجمّع جديد', attrs: { 'data-bundle-new': '' }, onClick: start }) : null);
    const tabs = K.MainTabs({ items: [{ id: 'offers', label: 'العروض' }, { id: 'cats', label: 'الأقسام' }], active: st.tab, label: 'أقسام العروض المجمعة', onChange: setTab });
    return [head, tabs, ...[st.tab === 'cats' ? catsTab() : offersTab()].flat()]; // a tab's body is its own list: flat, never a list inside the page's
  }
  function start() { if (F() && F().startBundle) F().startBundle(); }

  document.addEventListener('ib:studio', () => { if (window.IBPages && window.IBPages.current === 'bundles') { st.loaded = false; load(); } });
  document.addEventListener('ib:products', () => { if (window.IBPages && window.IBPages.current === 'bundles') draw(); });
  document.addEventListener('ib:directory', () => { if (window.IBPages && window.IBPages.current === 'bundles') draw(); });

  window.IBBundles = { state: st, model, load, rootCat, linkOf };
  window.IBPages.register('bundles', { title: 'العروض المجمعة', hash: route, defaultHash, view });
})();
