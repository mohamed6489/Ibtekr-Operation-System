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
   ids and how many of each, never a price. The page's pieces, prices, stock and «ناقص» all come from the flow's own functions — and
   until the products are here the page only says it is loading: «اتشالت من الموقع» or «لسه مفيش قسم» would be a wrong word for a second.
   The page's own classes are bnp- (bndl- is the five steps' — css/flow.css). */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button, Icon } = U;
  const ST = () => window.IBStudio, F = () => window.IBFlowView, R0 = () => window.IBBundleRules, P = () => window.IBProducts;
  const st = { tab: 'offers', q: '', filter: 'all', rows: null, loading: false, loaded: false, again: false, err: '', forbidden: false };
  const draw = () => { if (window.IBPages && window.IBPages.current === 'bundles') window.IBPages.render('bundles'); };
  const money = (n) => (n == null || n === '' || !Number.isFinite(Number(n)) ? '—' : K.n0(n) + ' ج.م');
  const canAdd = () => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm('products.add') === 'F' : false);
  // who is asking — the page opened by its address is drawn before the member's own row is here, and until then nobody may anything
  const known = () => !!(window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me());
  const admin = () => (F() && F().bndlAdmin ? F().bndlAdmin() : false);
  const catsOf = () => (P() && P().categories ? P().categories() : []);
  const catOf = (id) => catsOf().find((c) => c.id === Number(id)) || null;
  const rootCat = () => catsOf().find((c) => !c.parentId && c.slug === 'bundles') || null;
  const safeSrc = (s) => (typeof s === 'string' && s.startsWith('https://') ? s : '');
  // a product's picture is the site's own https address; a bundle's is a path in the studio's bucket (IBStudio.imageUrl signs those only)
  const srcOf = (p) => safeSrc(p) || (p && ST() && ST().imageUrl ? safeSrc(ST().imageUrl(p)) : '');
  const Thumb = (p, cls) => { const u = srcOf(p);
    return u ? h('span', { class: 'thumb ' + (cls || '') }, h('img', { src: u, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }))
      : h('span', { class: 'thumb empty-img ' + (cls || ''), role: 'img', 'aria-label': 'من غير صورة' }, Icon('image', 'sm')); };
  // «قطعتين» / «3 قطع» / «11 قطعة» — the system's own counting; an empty bundle has no number yet: «—», never «0»
  const piecesLabel = (n) => { const v = Number(n) || 0; return !v ? '—' : v === 1 ? 'قطعة واحدة' : v === 2 ? 'قطعتين' : K.n0(v) + (v <= 10 ? ' قطع' : ' قطعة'); };
  const short = (t) => { const x = String(t || ''); return x.length > 34 ? x.slice(0, 32).trim() + '…' : x; };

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
  // read again quietly: what is on the screen stays until the new answer is here, and a change that comes while it is being read is read after
  async function load() {
    if (st.loading) { st.again = true; return; }
    st.loading = true; st.loaded = true; st.err = ''; st.as = canAdd();
    let r = { ok: false, reason: 'network', rows: [] };
    try { r = ST() && ST().bundles ? await ST().bundles() : r; } catch (e) { r = { ok: false, reason: 'network', rows: [] }; }
    st.loading = false;
    if (r.ok) { st.rows = r.rows || []; st.forbidden = !!r.forbidden; }
    else if (!st.rows) { st.forbidden = false; st.err = r.reason === 'forbidden' ? 'مش مسموحلك تشوف العروض المجمعة' : 'مقدرناش نجيب العروض المجمعة — جرّب تاني'; }
    if (st.again) { st.again = false; load(); return; }
    draw();
  }
  const ensure = () => { if (!known()) return; if (P() && P().ensure) P().ensure(); if (!st.loaded) load(); }; // the pieces and the tree are the products' own mirror's
  // the member and the products' mirror: 'ready' · 'wait' · 'error' — nothing is said about a piece, a category or a permission before both
  const mirror = () => { if (!known()) return 'wait'; const x = P() && P().state ? P().state() : 'ready'; return x === 'ready' ? 'ready' : x === 'error' ? 'error' : 'wait'; };
  const failed = (text, again) => [h('p', { class: 't-small bnp-err', role: 'alert' }, text), Button({ type: 'default', label: 'جرّب تاني', attrs: { 'data-bundle-again': '' }, onClick: again })];

  // one saved bundle as the page shows it — every number from the flow's own functions, never worked out again here
  function model() {
    const FL = F(), BR = R0(); const isAdmin = admin();
    return (st.rows || []).map((row) => {
      const b = row.bundle && typeof row.bundle === 'object' ? row.bundle : {};
      const read = FL && FL.readBundle ? FL.readBundle(b) : { pieces: [], gone: [], out: [] };
      const cust = BR && BR.customerOf ? BR.customerOf(read.pieces, b.discountPct) : { price: null, listTotal: null, unknown: true };
      const stock = BR && BR.stockOf ? BR.stockOf(read.pieces) : null;
      const missing = FL && FL.bundleMissing ? FL.bundleMissing(b, read.pieces) : [];
      const name = String(b.nameAr || b.nameEn || row.title || 'طقم من غير اسم');
      // what the member's own search reads: the two names, the pieces' names and their SKUs (from the products' records)
      const skus = read.pieces.map((p) => { const rec = P() && P().get ? P().get(p.productId) : null; return (rec && rec.sku) || ''; }).filter(Boolean);
      const text = [name, b.nameEn || '', row.title || ''].concat(read.pieces.map((p) => p.name), skus).join(' ').toLowerCase();
      return { row, b, read, cust, stock, missing, name, nameEn: String(b.nameEn || ''), text, cat: catOf(b.categoryId), ready: missing.length === 0, isAdmin };
    });
  }
  // how many bundles sit in each category (its own and the ones under it) — the tree's number; null = not known (the list is not read
  // yet, or it is not this member's to read), and the tree writes no number then
  function countMap() {
    if (!st.rows || st.forbidden) return null;
    const byId = new Map(catsOf().map((c) => [c.id, c])); const n = new Map();
    (st.rows || []).forEach((row) => {
      let id = Number((row.bundle || {}).categoryId) || 0; const seen = new Set();
      while (id && byId.has(id) && !seen.has(id)) { seen.add(id); n.set(id, (n.get(id) || 0) + 1); id = byId.get(id).parentId || 0; }
    });
    return n;
  }
  // the category's page on the site: its origin from the site's own permalinks (never a domain written here) and WooCommerce's own
  // /product-category/ path with the categories above it, as the site writes it. No permalink known = no link, never a guessed address.
  function linkOf(c) {
    if (!c || !c.slug) return null;
    const one = (P() && P().list ? P().list() : []).find((p) => /^https:\/\//.test(p.permalink || ''));
    if (!one) return null;
    const path = []; const seen = new Set();
    for (let x = c; x && !seen.has(x.id); x = x.parentId ? catOf(x.parentId) : null) { seen.add(x.id); if (!x.slug) return null; path.unshift(encodeURIComponent(x.slug)); }
    try { return new URL(one.permalink).origin + '/product-category/' + path.join('/') + '/'; } catch (e) { return null; }
  }
  const see = (c) => { const u = linkOf(c); if (u) window.open(u, '_blank', 'noopener'); };

  // ---------------- «العروض» ----------------
  function chips(list) {
    const ready = list.filter((x) => x.ready).length;
    const items = [['all', 'الكل', list.length], ['ready', 'جاهزة للنشر', ready], ['draft', 'مسودات', list.length - ready]];
    return h('div', { class: 'bnp-chips', role: 'group', 'aria-label': 'فلتر العروض' }, items.map(([id, label, n]) =>
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(st.filter === id), 'data-bundle-filter': id,
        onClick: () => { st.filter = id; draw(); } }, label + ' ' + K.n0(n))));
  }
  function searchBox() {
    return h('label', { class: 'search-field bnp-search' }, Icon('search', 'sm'),
      h('input', { type: 'search', class: 'input', id: 'bndl-page-q', placeholder: 'دوّر باسم العرض أو القطعة أو الـ SKU', 'aria-label': 'ابحث في العروض المجمعة', value: st.q,
        'data-bundle-page-q': '', onInput: (e) => { st.q = e.target.value; clearTimeout(st.qt); st.qt = setTimeout(() => { const box = document.querySelector('[data-bundle-rows]'); if (box) box.replaceChildren(...rowNodes()); }, 200); } }));
  }
  function priceCell(x) {
    if (x.isAdmin && !x.read.pieces.length) return '—'; // no pieces = no price yet, never «0 ج.م»
    if (!x.isAdmin) return Number(x.b.discountPct) > 0 ? h('span', { class: 't-small' }, 'اتحدد') : h('span', { class: 't-small sub' }, 'مستني الأدمن');
    if (x.cust.unknown) return h('span', { class: 't-small sub' }, 'مش ظاهر');
    return h('span', { class: 'bnp-price' }, h('b', null, money(x.cust.price)), x.cust.listTotal && x.cust.listTotal > x.cust.price ? h('small', { class: 't-small sub' }, 'بدل ' + money(x.cust.listTotal)) : null);
  }
  function stateCell(x) {
    const words = F() && F().missingWords ? F().missingWords(x.missing, x.isAdmin) : x.missing;
    return h('div', { class: 'bnp-state' }, x.ready ? K.Tag('success', 'جاهز للنشر') : K.Tag('neutral', 'مسودة'),
      words.length ? h('small', { class: 't-small' }, 'ناقص: ' + words.join(' · ')) : null,
      // a piece that ran out, or left the site: by its name (one the site has no record of any more, by its number)
      x.read.out.length ? h('div', { class: 'bnp-warn' }, x.read.out.map((n) => h('span', { title: n }, K.Tag('orange', 'خلصت: ' + short(n))))) : null,
      x.read.gone.length ? h('div', { class: 'bnp-warn' }, x.read.gone.map((g) => h('span', { title: g.name || '#' + g.productId }, K.Tag('error', 'اتشالت من الموقع: ' + (g.name ? short(g.name) : '#' + g.productId))))) : null);
  }
  function openFlow(x) { if (F() && F().openBundle) F().openBundle(x.row.id, Math.max(1, Math.min(5, Number(x.row.step) || 1))); }
  function rowCells(x) {
    const recs = x.read.pieces.map((p) => (P() && P().get ? P().get(p.productId) : null)).filter(Boolean);
    return [
      h('span', { class: 'bnp-name' }, Thumb(x.b.main, 'bnp-thumb'), h('span', { class: 'bnp-nm' }, h('b', null, x.name), x.nameEn && x.nameEn !== x.name ? h('small', { class: 't-small sub', dir: 'ltr' }, x.nameEn) : null)),
      h('span', { class: 'bnp-pieces' }, h('span', { class: 'bnp-thumbs' }, recs.slice(0, 3).map((r) => Thumb(r.img, 'bnp-mini'))), h('small', { class: 't-small' }, piecesLabel(x.read.pieces.length + x.read.gone.length))),
      priceCell(x),
      h('span', { class: 't-small' }, x.cat ? x.cat.name : '—'),
      h('span', { class: 'bnp-stock' }, !x.read.pieces.length ? '—' : x.stock == null ? (x.read.pieces.some((p) => p.demand) ? 'بالطلب' : 'مش معروف') : K.n0(x.stock)),
      stateCell(x),
      h('span', { class: 'acts-inline bnp-acts' }, Button({ size: 'sm', type: x.ready ? 'default' : 'primary', label: x.ready ? 'تعديل' : 'كمّل', attrs: { 'data-bundle-open': x.row.id }, onClick: () => openFlow(x) }),
        h('span', { class: 'bnp-menu' }, K.RowMenu([{ label: 'مسح', icon: 'trash', danger: true, run: () => remove(x) }], 'إجراءات ' + x.name))),
    ];
  }
  function remove(x) {
    K.confirm({ title: 'تحذف «' + x.name + '»؟', text: 'العرض بيختفي من الصفحة. قطعه نفسها على الموقع مابيحصلهاش حاجة.', okLabel: 'احذف', okType: 'danger',
      onOk: async () => { const r = ST() && ST().archive ? await ST().archive(x.row.id) : { ok: false }; K.toast(r.ok ? 'اتشال العرض' : 'ماتشالش — جرّب تاني', r.ok ? 'success' : 'error'); } }); // archive says «ib:studio»: the list is read again by it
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
    return [h('div', { class: 'scroll-x bnp-table' }, U.Table({ cls: 'dt', headers: ['العرض', 'القطع', 'السعر', 'القسم', 'المتاح', 'الحالة', ''],
      rows: shown.map(rowCells) }))];
  }
  function offersTab() {
    if (st.err) return failed(st.err, () => { load(); draw(); });
    if (!st.rows) return [U.InlineNote({ children: 'بنحمّل العروض…' })];
    if (st.forbidden) return [K.Empty('العروض بتظهر هنا لما تتنشر', 'الشوف والإضافة لصلاحية «إضافة منتجات». اطلبها من الأدمن لو محتاجها.')];
    const list = model();
    return [
      h('p', { class: 't-small sub bnp-note' }, Icon('alert', 'sm'), 'العروض محفوظة على السيستم. النشر على الموقع هيتفتح بعد تجربة الطقم على موقع التجربة.'),
      h('div', { class: 'bnp-bar' }, chips(list), h('span', { class: 'grow' }), searchBox()),
      h('div', { class: 'bnp-rows', 'data-bundle-rows': '' }, ...rowNodes()),
    ];
  }

  // ---------------- «الأقسام» ----------------
  function catsTab() {
    const root = rootCat(); const n = countMap();
    if (!root) {
      return [
        K.Empty('لسه مفيش قسم «العروض المجمعة» على الموقع', 'القسم الرئيسي بيتعمل مرة واحدة، وبعد كده كل أقسام العروض بتتحط تحته.',
          canAdd() ? Button({ type: 'primary', icon: 'plus', label: 'اعمل القسم الرئيسي', attrs: { 'data-bundle-mkroot': '' }, onClick: makeRoot }) : null),
      ];
    }
    const api = window.IBPages.all().products && window.IBPages.all().products.api;
    if (!api || !api.catsView) return [U.InlineNote({ children: 'بنفتح الأقسام…' })];
    // the main category itself: its page on the site is the bundles' page there, and its names and picture are edited from here — never
    // its slug (the page and the site find it by `bundles`) and never «حذف»
    const top = h('div', { class: 'bnp-root', 'data-bundle-root': String(root.id) },
      h('span', null, h('small', { class: 't-small sub' }, 'القسم الرئيسي على الموقع'), h('b', null, root.name)), h('span', { class: 'grow' }),
      linkOf(root) ? Button({ type: 'default', size: 'sm', icon: 'eye', label: 'شوف صفحة العروض', attrs: { 'data-bundle-root-see': '' }, onClick: () => see(root) }) : null,
      canAdd() ? Button({ type: 'text', size: 'sm', icon: 'edit', label: 'تعديل', attrs: { 'data-bundle-root-edit': '' }, onClick: () => api.editCat(root) }) : null);
    return [top, ...api.catsView({ root: root.id, counts: n ? (c) => n.get(c.id) || 0 : () => null, unit: 'عرض', linkOf, bulk: false })];
  }
  // the main category, with the products page's own form — its two names and `bundles` already written, and the member presses
  function makeRoot() {
    const api = window.IBPages.all().products && window.IBPages.all().products.api;
    if (!api || !api.newCat) { K.toast('الأقسام مش جاهزة لسه — جرّب تاني', 'error'); return; }
    api.newCat(null, { title: 'قسم «العروض المجمعة» على الموقع', submitLabel: 'اعمل القسم', values: { en: 'Bundles', ar: 'العروض المجمعة', slug: 'bundles' },
      lockSlug: 'الـ Slug «bundles» ثابت — الصفحة دي والموقع بيعرفوا القسم بيه' });
  }

  // ---------------- the page ----------------
  function view() {
    ensure();
    const head = K.PageHead('العروض المجمعة', 'منتجات موجودة بتتباع مع بعض بسعر عرض',
      canAdd() ? Button({ type: 'primary', icon: 'plus', label: 'عرض مجمّع جديد', attrs: { 'data-bundle-new': '' }, onClick: start }) : null);
    const tabs = K.MainTabs({ items: [{ id: 'offers', label: 'العروض' }, { id: 'cats', label: 'الأقسام' }], active: st.tab, label: 'أقسام العروض المجمعة', onChange: setTab });
    const m = mirror();
    const body = m === 'error' ? failed('مقدرناش نجيب منتجات الموقع — العروض بتتقري منها', () => { P().load(); draw(); })
      : m === 'wait' ? [U.InlineNote({ children: st.tab === 'cats' ? 'بنحمّل الأقسام…' : 'بنحمّل العروض…' })] : st.tab === 'cats' ? catsTab() : offersTab();
    return [head, tabs, ...body.flat()]; // a tab's body is its own list: flat, never a list inside the page's
  }
  function start() { if (F() && F().startBundle) F().startBundle(); }

  // a batch written anywhere (the steps, another member — live) = the list is old: read again now when the page is open, else the next time
  // it opens. A picture's link, a color or the site's styles say nothing about the list: the page is only drawn.
  document.addEventListener('ib:studio', (e) => { const d = (e && e.detail) || {}; const here = window.IBPages && window.IBPages.current === 'bundles';
    if (d.url || d.colors || d.styles || d.brands) { if (here && d.url) draw(); return; }
    if (here && st.loaded) load(); else st.loaded = false; });
  document.addEventListener('ib:products', () => { if (window.IBPages && window.IBPages.current === 'bundles') draw(); });
  // the member's row came, or his permission changed: what was read as somebody who may not add is read again
  document.addEventListener('ib:directory', () => { if (st.loaded && st.as !== canAdd()) { st.rows = null; st.forbidden = false; st.loaded = false; } draw(); });

  window.IBBundles = { state: st, model, load, rootCat, linkOf };
  window.IBPages.register('bundles', { title: 'العروض المجمعة', hash: route, defaultHash, view });
})();
