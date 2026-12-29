/* «الطرف التالت» — the shops beside the site (Safwat 27–28 Dec; brief-bundles-thirdparty-seller-28-dec.md §2.2 and his decisions there).
   Not a block: IBPages.register('thirdparty'). On IBThirdParty (the RPCs of 0329) and IBThirdPartyRules (the pure rules — the same file
   the server runs). Two screens, no third:
   - the list: the four shops, each with its state, its products, its review queue, its orders, its commission and its last sync — and the
     numbers above them. The shops are four and fixed: there is no «+ ربط قناة».
   - one shop: «المنتجات والأقسام» (the matching: SKU → barcode → name, a name alone is «محتاجة مراجعة», and the price on the shop computed
     from the share Ibtekr keeps), «الأوردرات» and «التقرير». The keys are NOT here: they are saved in «الإعدادات › الربط بالمنصات»
     (Safwat 14 Nov — 0099), and this page only says the state and the way there.
   The price is never copied from the site: it is computed backwards (rules.platformPriceFromSite), kept with its numbers in tp_prices, and
   shown beside what it leaves Ibtekr. Nothing here calls a shop: the keys are the Vault's, and the pull / push are the server's. */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button, Icon } = U;
  const T = () => window.IBThirdParty, R = () => window.IBThirdPartyRules;
  const st = { key: null, tab: 'products', head: null, shop: null, rows: null, err: '', busy: false, q: '', filter: 'all', pulling: false, lastPull: null };
  const money = (n) => (n == null || n === '' ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  // C7: the day is the member's day, not the UTC date of the server's timestamp — yyyy-mm-dd in the browser's own zone
  const localDay = (v) => { const d = v instanceof Date ? v : new Date(v); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA'); };
  const when = (v) => (v ? K.dlabel(localDay(v)) : '—');
  // «منتج / منتجين / ٣ منتجات» — the system's own counting, not «2 منتج»
  const count = (n, one, two, many) => { const v = Number(n) || 0; return v === 1 ? one : v === 2 ? two : K.n0(v) + ' ' + many; };
  const rerender = () => { if (window.IBPages && window.IBPages.current === 'thirdparty') window.IBPages.render('thirdparty'); };
  const say = (m, kind) => K.toast(m, kind);
  const TABS = [{ id: 'products', label: 'المنتجات والأقسام' }, { id: 'orders', label: 'الأوردرات' }, { id: 'report', label: 'التقرير' }];
  const STATE_TONE = { connected: 'success', needs_link: 'orange', errors: 'error', unsupported: 'neutral' };
  const openSettings = () => { location.hash = '#settings-integrations'; };

  function parse(hs) {
    const m = /^thirdparty(?:-([a-z]+))?(?:-([a-z]+))?$/.exec(String(hs || ''));
    if (!m) return null;
    const key = R() && R().isPlatform(m[1]) ? m[1] : null;
    const tab = TABS.some((t) => t.id === m[2]) ? m[2] : 'products';
    return { key, tab };
  }
  async function load() {
    if (!T()) return; st.busy = true; st.err = '';
    const s = await T().state();
    if (!s.ok) { st.busy = false; st.err = s.message; rerender(); return; }
    st.head = s;
    if (st.key) {
      const [c, p] = await Promise.all([T().store(st.key), T().products(st.key, { state: st.filter === 'all' ? null : st.filter, q: st.q || null })]);
      st.shop = c.ok ? c.store : null; if (!c.ok) st.err = c.message;
      st.rows = p.ok ? p.rows : null; if (!p.ok) st.err = p.message;
    }
    st.busy = false; rerender();
  }

  // ---------------------------------------------------------------- the list
  function shopCard(c) {
    const can = T().can(); // «العمولة» is the commission's (review H1-8) — the card asks the same as the shop's own commission card
    const tone = STATE_TONE[c.state] || 'neutral';
    return h('div', { class: 'card sec thp-card', 'data-thp-store': c.key },
      h('div', { class: 'sec-h' }, h('div', null, h('h2', { class: 't-h5' }, R().soldOnLabel(c.key)),
        h('div', { class: 't-small sub' }, c.last_sync_at ? 'آخر مزامنة: ' + when(c.last_sync_at) : 'لسه ما اتزامنتش')), h('div', { class: 'acts' }, K.Tag(tone, R().tpStateLabel(c.state)))),
      h('div', { class: 'sec-b' },
        h('div', { class: 'thp-facts' },
          fact('المنتجات', K.n0(c.products || 0)), fact('محتاجة مراجعة', K.n0(c.review || 0)),
          fact('الأوردرات', K.n0(c.orders || 0)), can.commission ? fact('العمولة', c.rate == null ? 'مش مسجلة' : money(c.rate) + '%') : null),
        c.last_error ? h('p', { class: 't-small thp-err', role: 'alert' }, Icon('alert', 'sm'), c.last_error) : null,
        h('div', { class: 'thp-acts' }, Button({ type: c.state === 'connected' ? 'default' : 'primary', label: 'ادخل المتجر', onClick: () => go(c.key) }))));
  }
  const fact = (label, value) => h('span', { class: 'thp-fact' }, h('small', null, label), h('b', null, value));
  const METHOD = { sku: 'SKU', barcode: 'باركود', name: 'الاسم', manual: 'يدوي' }; // the match's way in words — never the stored key (the table and «قارن»)
  function listView() {
    const k = (st.head && st.head.kpis) || {};
    const cards = (st.head && st.head.stores) || [];
    return [
      K.PageHead('الطرف التالت', 'المتاجر اللي بتبيع جنب الموقع: أمازون · نون · جوميا · Etsy. المنتجات والأوردرات والعمولة في مكان واحد.', null),
      h('div', { class: 'cards' },
        K.Stat('متاجر متصلة', k.stores_connected || 0, 'من 4'),
        K.Stat('أوردرات المتاجر', K.n0(k.orders_30 || 0), 'آخر 30 يوم'),
        K.Stat('منتجات مربوطة', K.n0(k.products || 0), ''),
        K.Stat('محتاجة مراجعة', K.n0(k.review || 0), k.faults ? K.n0(k.faults) + ' عطل' : '')),
      st.err ? h('p', { class: 't-small thp-err', role: 'alert' }, st.err) : null,
      h('div', { class: 'thp-grid', 'data-teach-skip': '' }, cards.map(shopCard)), // the four shop cards are data — one «كارت المتجر» in the map
      h('p', { class: 't-small sub' }, 'مفاتيح المتاجر بتتحفظ في «الإعدادات › الربط بالمنصات»، ومفيش نسخة منها هنا.'),
    ];
  }

  // ---------------------------------------------------------------- one shop
  function statusCard() {
    const can = T().can();
    const c = st.shop || {};
    const rate = (c.rates || [])[0];
    return h('div', { class: 'card sec' },
      h('div', { class: 'sec-h' }, h('h2', { class: 't-h5' }, 'حالة الربط'), h('div', { class: 'acts' }, K.Tag(STATE_TONE[c.state] || 'neutral', R().tpStateLabel(c.state)))),
      h('div', { class: 'sec-b' },
        h('div', { class: 'thp-facts' }, fact('آخر مزامنة', c.last_sync_at ? when(c.last_sync_at) : 'لسه ما اتزامنتش'),
          can.commission ? fact('العمولة', rate ? money(rate.pct) + '%' : 'مش مسجلة') : null),
        c.last_error ? h('p', { class: 't-small thp-err', role: 'alert' }, Icon('alert', 'sm'), c.last_error) : null,
        h('div', { class: 'thp-acts' }, Button({ type: 'default', label: 'الربط من الإعدادات', onClick: openSettings })),
        h('p', { class: 't-small sub' }, 'مفاتيح ' + R().soldOnLabel(st.key) + ' مكانها في «الإعدادات › الربط بالمنصات» وبس. الصفحة دي بتقول الحالة وبتقرا اللي جاي من المتجر.')));
  }
  function rateDialog() {
    const input = h('input', { class: 'input', type: 'number', min: '0', max: '99.99', step: '0.01', placeholder: '15' });
    const m = U.Modal({ title: 'نسبة عمولة ' + R().soldOnLabel(st.key), body: [h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'النسبة %'), input),
      h('p', { class: 't-small help' }, 'بتتسجل بتاريخ النهارده، والسعر على المتجر بيتحسب بيها من أول لحظة.')],
      footer: [Button({ type: 'default', label: 'إلغاء', onClick: () => m.close() }), Button({ type: 'primary', label: 'حفظ', onClick: async () => {
        const r = await T().rateSet(st.key, null, input.value); m.close(); say(r.ok ? 'اتحفظت' : r.message, r.ok ? 'ok' : 'error'); if (r.ok) load();
      } })] });
  }
  function priceDialog(row) {
    const can = T().can(); const rates = (st.shop && st.shop.rates) || [];
    const commission = R().rateOf(rates, st.key, null);
    const maker = h('input', { class: 'input', type: 'number', min: '0', step: '1', value: row.maker == null ? '' : row.maker, placeholder: 'سعر المبتكر' });
    const margin = h('input', { class: 'input', type: 'number', min: '0', max: '99', step: '0.1', value: row.margin == null ? '' : row.margin, placeholder: 'نسبة ابتكر' });
    const out = h('div', { class: 'thp-out' });
    const calc = () => {
      const M = Number(maker.value), mg = margin.value === '' ? null : Number(margin.value);
      const r = R().platformPrice({ makerPrice: M, commissionPct: commission, marginPct: mg == null ? (M > 0 ? 20 : 0) : mg });
      out.replaceChildren(...(r.unknown
        ? [h('p', { class: 't-small thp-err' }, 'مش ممكن يتحسب: ' + (r.reason === 'commission' ? 'العمولة مش مسجلة' : r.reason === 'margin' ? 'الهامش + العمولة عدّوا 100%' : 'سعر المبتكر مطلوب'))]
        : [fact('السعر على ' + R().soldOnLabel(st.key), money(r.price) + ' ج.م'), fact('نصيب ابتكر', money(r.ibtekr) + ' ج.م'), fact('الهامش الفعلي', money(r.marginPct) + '%'), fact('العمولة', money(r.commission) + '%')]));
      return r;
    };
    maker.addEventListener('input', calc); margin.addEventListener('input', calc);
    const m = U.Modal({ title: 'سعر «' + (row.product_name || row.product_sku || '') + '» على ' + R().soldOnLabel(st.key),
      body: [h('p', { class: 't-small sub' }, 'السعر مش بيتنقل من الموقع: بيتحسب عكسيًا من نصيب المبتكر + عمولة المتجر، والفرق كله على نصيب ابتكر.'),
        h('div', { class: 'g2' }, h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'سعر المبتكر'), maker), h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'نسبة ابتكر %'), margin)), out],
      footer: [Button({ type: 'default', label: 'إغلاق', onClick: () => m.close() }), Button({ type: 'primary', label: 'احفظ السعر', onClick: async () => {
        const r = calc(); if (r.unknown) { say('الحساب مش مكتمل', 'error'); return; }
        const res = await T().priceSet(st.key, row.product_id, { price: r.price, commission: commission, margin: r.marginPct, maker: Number(maker.value) });
        m.close(); say(res.ok ? 'اتحفظ في سجل المنتج' : res.message, res.ok ? 'ok' : 'error'); if (res.ok) load();
      } })] });
    if (!can.commission) say('نسب العمولة مش ظاهرة ليك — الحساب هيقف على «مش معروفة».', 'error');
    calc();
  }
  // «اسحب منتجات جوميا» (T2): the server reads the catalogue and writes the matching — the page only asks and then reads the rows back.
  // The line under the bar is the run's own numbers, and the cards' numbers are tp_products' after the reload.
  async function pullNow() {
    if (st.pulling) return;
    st.pulling = true; st.err = ''; rerender();
    const r = await T().pullProducts(st.key);
    st.pulling = false;
    if (!r.ok) { st.err = r.message; say(r.message, 'error'); rerender(); return; }
    st.lastPull = r;
    say('اتسحب ' + K.n0(r.read) + ' صف من ' + R().soldOnLabel(st.key) + (r.stopped === 'more' || r.stopped === 'time' ? ' — كمّل من مكانه' : ''), 'ok');
    st.rows = null; await load();
  }
  function pullLine() {
    const p = st.lastPull; if (!p) return null;
    return h('div', { class: 'thp-facts', 'data-thp-last-pull': '' },
      fact('مربوط', K.n0(p.matched)), fact('محتاجة مراجعة', K.n0(p.review)), fact('مش لاقيينه', K.n0(p.unmatched)),
      fact('آخر سحب', K.n0(p.pages) + (p.pages === 1 ? ' صفحة' : ' صفحات')));
  }
  // «قارن»: the shop's image beside ours. A name-only match is decided here, and the same popup shows what a pull wrote.
  function compareDialog(r) {
    const can = T().can();
    const side = (title, img, name, sku) => h('figure', null,
      img ? h('img', { src: img, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('div', { class: 'thp-none' }, 'مفيش صورة'),
      h('figcaption', null, name || '—', h('small', null, (title ? title + ' · ' : '') + (sku || 'بدون SKU'))));
    const m = U.Modal({ title: 'قارن — ' + (r.product_name || r.channel_name || 'صف من المتجر'),
      body: [h('div', { class: 'thp-compare' },
          side('عندنا', r.product_image, r.product_name, r.product_sku),
          side(R().soldOnLabel(st.key), r.channel_image, r.channel_name, r.channel_sku)),
        h('div', { class: 'thp-facts' }, fact('الطريقة', METHOD[r.method] || '—'), fact('الحالة', r.state === 'matched' ? 'مطابق' : r.state === 'review' ? 'محتاجة مراجعة' : 'مش لاقيينه'),
          r.variation_id ? fact('تركيبة', r.variation_id) : null)],
      footer: [Button({ type: 'default', label: 'إغلاق', onClick: () => m.close() }),
        // a name that agrees is the admin's to confirm; nothing that agrees is the admin's to link; a link is the admin's to take off
        can.manage && r.state === 'review' && r.channel_ref ? Button({ type: 'primary', label: 'أكّد المطابقة', onClick: async (ev) => {
          const el = ev && ev.currentTarget; if (el) { el.disabled = true; el.setAttribute('aria-busy', 'true'); }
          const res = await T().confirm(st.key, r.channel_ref); m.close(); say(res.ok ? 'اتأكدت المطابقة' : res.message, res.ok ? 'ok' : 'error'); if (res.ok) load();
          if (el && !res.ok) { el.disabled = false; el.removeAttribute('aria-busy'); }
        } }) : null,
        can.manage && r.state === 'unmatched' && r.channel_ref ? Button({ type: 'primary', label: 'اربط بمنتج', onClick: () => { m.close(); linkDialog(r); } }) : null,
        can.manage && r.product_id && r.channel_ref ? Button({ type: 'text', label: 'فك الربط', onClick: async (ev) => {
          const el = ev && ev.currentTarget; if (el) { el.disabled = true; el.setAttribute('aria-busy', 'true'); }
          const res = await T().unlinkRef(st.key, r.channel_ref); m.close(); say(res.ok ? 'اتفك — السحب مش هيربطه تاني' : res.message, res.ok ? 'ok' : 'error'); if (res.ok) load();
          if (el && !res.ok) { el.disabled = false; el.removeAttribute('aria-busy'); }
        } }) : null,
        can.manage && r.product_id && !r.channel_ref ? Button({ type: 'text', label: 'فك الربط', onClick: () => { m.close(); unlinkAsk(r); } }) : null] });
  }
  // «اربط بمنتج»: the admin types a SKU or a name, picks one of ours by the register's own search (IBProductFind — the rule for every
  // place that picks a product by name), and — when the product has variations — says which one. The row is linked by its own ref.
  let findIx = null;
  // the register «اربط بمنتج» searches (IBProductFind, as marketing.js keeps it): built once the products are READY — never on a list
  // still loading — and thrown away when the products, the makers' names or the settings change (single = the system's own mode)
  function productIndex() {
    const P = window.IBProducts;
    if (!P || !window.IBProductFind || !P.list) return null;
    if (P.state && P.state() !== 'ready') { findIx = null; if (P.ensure) P.ensure(); return null; } // the next keystroke asks again
    if (!findIx) findIx = window.IBProductFind.index(P.list(), { single: !!(window.IBSettings && window.IBSettings.single && window.IBSettings.single()) });
    return findIx;
  }
  ['ib:products', 'ib:vendors', 'ib:settings'].forEach((ev) => document.addEventListener(ev, () => { findIx = null; }));
  function linkDialog(row) {
    const q = h('input', { class: 'input', id: 'thp-link-q', type: 'search', placeholder: 'SKU أو اسم المنتج', value: '', 'aria-label': 'ابحث عن منتج بالاسم أو الـSKU' });
    const out = h('div', { class: 'thp-pick' });
    const vars = h('div', { class: 'thp-pick' });
    let pick = null; let variation = null;
    const chosen = () => (pick ? [pick.id, variation || (row.variation_id || null)] : [null, null]);
    const renderVars = (rows) => {
      vars.replaceChildren(...(rows && rows.length
        ? [h('span', { class: 'flabel' }, 'التركيبة'), h('div', { class: 'thp-pick' }, ...rows.map((v) => h('button', { type: 'button', class: 'thp-pick-row' + (variation === String(v.id) ? ' on' : ''),
            onClick: () => { variation = String(v.id); renderVars(rows); } }, h('span', null, h('b', null, v.sku || ('#' + v.id)), h('small', null, [v.name, v.stock_status].filter(Boolean).join(' · '))))))]
        : []));
    };
    const render = (rows) => {
      out.replaceChildren(...(rows.length
        // a result is IBProductFind's product ({ name, img, type: 'Variable' | 'Simple', sizes, colors, price, makerName, sku }): its name, then
        // line / priceText (facts() reads a register record, not this) — and a Variable one asks for its variation
        ? rows.map((r) => { const F = window.IBProductFind;
          return h('button', { type: 'button', class: 'thp-pick-row' + (pick && pick.id === r.id ? ' on' : ''), onClick: async () => {
            pick = r; variation = null; render(rows); renderVars([]);
            if (r.type === 'Variable') { const res = await T().variations(r.id); if (res.ok) renderVars(res.rows || []); else say(res.message, 'error'); }
          } }, r.img ? h('img', { src: r.img, alt: '', loading: 'lazy' }) : null,
            h('span', null, h('b', null, r.name || r.sku || ('#' + r.id)), h('small', null, [F.line(r), F.priceText(r), r.makerName, r.sku].filter(Boolean).join(' · ')))); })
        : [h('p', { class: 't-small sub' }, 'اكتب حرفين على الأقل من الـSKU أو الاسم')]));
    };
    const search = () => {
      const text = String(q.value || '').trim(); if (text.length < 2) { render([]); return; }
      const ix = productIndex(); if (!ix) { out.replaceChildren(h('p', { class: 't-small sub' }, 'بنقرا المنتجات…')); return; }
      render((window.IBProductFind.find(ix, text) || []).slice(0, 20)); // the words as said, then word by word (the chat's own search)
    };
    let t = null;
    q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 250); });
    // the products may still be loading when the box is typed in: the search runs again once they are here — v3 stayed on «بنقرا
    // المنتجات…» until the next keystroke — and the listener leaves with the popup
    const onReady = () => { if (!q.isConnected) { document.removeEventListener('ib:products', onReady); return; } findIx = null; search(); };
    document.addEventListener('ib:products', onReady);
    productIndex(); // the products start loading with the popup, before the first letter
    render([]);
    const m = U.Modal({ title: 'اربط «' + (row.channel_name || row.channel_sku || '') + '» بمنتج',
      body: [h('p', { class: 't-small sub' }, 'الصف ده مالوش منتج عندنا. اختار المنتج اللي هو هو — والربط بيتحفظ بمرجع الصف في المتجر، فالسحب مايغيّروش.'),
        h('div', { class: 'field thp-link-q' }, h('label', { class: 'search-field' }, Icon('search', 'sm'), q)), out, vars],
      footer: [Button({ type: 'default', label: 'إلغاء', onClick: () => m.close() }), Button({ type: 'primary', label: 'اربط', onClick: async (ev) => {
        if (!pick) { say('اختار منتج الأول', 'error'); return; }
        if (pick.type === 'Variable' && !variation && !row.variation_id) { say('اختار التركيبة الأول', 'error'); return; }
        const el = ev && ev.currentTarget; if (el) { el.disabled = true; el.setAttribute('aria-busy', 'true'); }
        const [, v] = chosen();
        const res = await T().linkRef(st.key, row.channel_ref, pick.id, v);
        if (!res.ok) { if (el) { el.disabled = false; el.removeAttribute('aria-busy'); } say(res.message, 'error'); return; }
        m.close(); say('اتربط', 'ok'); load();
      } })] });
  }
  function productsTab() {
    const rows = st.rows || [];
    const can = T().can();
    const chip = (s) => K.Tag(s === 'matched' ? 'success' : s === 'review' ? 'orange' : 'neutral', s === 'matched' ? 'مطابق' : s === 'review' ? 'محتاجة مراجعة' : 'مش لاقيينه');
    // a row the shop no longer lists, and a link the admin took off: said beside the state, never by hiding the row
    const marks = (r) => h('span', { class: 'thp-marks' }, chip(r.state),
      r.gone ? K.Tag('neutral', 'اتشال من المتجر') : null, r.link_refused ? K.Tag('orange', 'الربط مرفوض') : null);
    const head = ['منتجنا', 'SKU المتجر', 'ASIN', 'الطريقة', 'الحالة', 'السعر على المتجر'];
    if (can.commission) head.push('الهامش');
    head.push('');
    const body = st.rows == null ? h('p', { class: 't-small' }, 'بنحمّل منتجات المتجر…')
      : rows.length ? h('div', { class: 'thp-scroll' }, U.Table({ cls: 'dt', headers: head, rows: rows.map((r) => {
        const line = [
          r.product_id
            ? h('button', { type: 'button', class: 'link-btn', onClick: () => { location.hash = 'products-edit-' + r.product_id + '-data'; } }, r.product_name || r.product_sku || ('#' + r.product_id))
            : h('span', { class: 't-small sub' }, r.channel_name || '—'), // a row of the shop with no product of ours: «مش لاقيينه»
          r.channel_sku || '—', r.asin || '—', METHOD[r.method] || '—', marks(r), r.price == null ? '—' : money(r.price) + ' ج.م'];
        if (can.commission) line.push(r.margin_pct == null ? '—' : money(r.margin_pct) + '%');
        line.push(h('span', { class: 'thp-row-acts' },
          Button({ type: 'text', label: 'قارن', onClick: () => compareDialog(r) }),
          can.manage && can.commission ? Button({ type: 'text', label: 'السعر', onClick: () => priceDialog(r) }) : null,
          can.manage && r.product_id && r.channel_ref ? Button({ type: 'text', label: 'فك', onClick: () => unlinkRefAsk(r) }) : null,
          can.manage && r.product_id && !r.channel_ref ? Button({ type: 'text', label: 'فك', onClick: () => unlinkAsk(r) }) : null));
        return line;
      }) }))
      : h('p', { class: 't-small sub' }, 'لسه مفيش منتجات اتسحبت من ' + R().soldOnLabel(st.key) + ' — بتوصل لما مطابقة المنتجات تشتغل بعد ما الحساب يتربط.');
    return [
      h('div', { class: 'thp-bar with-bar' },
        K.SubTabs({ items: [{ id: 'all', label: 'الكل' }, { id: 'matched', label: 'مطابق' }, { id: 'review', label: 'مراجعة' }, { id: 'unmatched', label: 'مش لاقيينه' }], active: st.filter, onChange: (id) => { st.filter = id; st.rows = null; load(); }, label: 'حالة المطابقة' }),
        h('input', { class: 'input thp-q', type: 'search', placeholder: 'ابحث بـ SKU أو الاسم', value: st.q,
          onInput: (e) => { st.q = e.target.value; clearTimeout(st.qT); st.qT = setTimeout(() => { st.rows = null; load(); }, 350); } }),
        st.key === 'jumia' && can.manage
          ? Button({ type: 'primary', label: st.pulling ? 'بنسحب…' : 'اسحب منتجات جوميا', disabled: st.pulling, onClick: pullNow })
          : st.key === 'jumia'
            ? Button({ type: 'default', label: 'اسحب منتجات جوميا', disabled: true, attrs: { title: 'السحب للي عنده «إدارة الطرف التالت»', 'aria-disabled': 'true' } })
            : Button({ type: 'default', label: 'مزامنة المنتجات', disabled: true, attrs: { title: 'بتشتغل مع حزمة المتجر', 'aria-disabled': 'true' } }),
        Button({ type: 'default', label: 'حمّل شيت المتجر', onClick: exportSheet })),
      pullLine(),
      K.TableSection({ title: 'المنتجات', sub: R().soldOnLabel(st.key) + ' · ' + (rows.length ? count(rows.length, 'منتج واحد', 'منتجين', 'منتج') : 'مفيش صفوف'), body, cls: 'thp-products', noun: ['منتج', 'المنتجات'] }),
      h('p', { class: 't-small sub' }, 'المطابقة بالترتيب: SKU ← باركود ← الاسم. الاسم لوحده ما بياكّدش مطابقة، بيروح لمراجعتك. الصور مقاساتها من صفحة كل متجر.'),
    ];
  }
  // a row the shop wrote: taking its link off keeps the row and marks it refused, and the pull never links it again (tp_product_unlink_ref)
  function unlinkRefAsk(r) {
    K.confirm({ title: 'تفك ربط الصف ده؟', text: '«' + (r.channel_name || r.channel_sku || '') + '» هيفضل في القايمة وعليه «الربط مرفوض»، والسحب الجاي ماهيربطهوش تاني. المنتج نفسه ما بيتغيّرش.', cancelLabel: 'سيبه', okLabel: 'فك الربط', okType: 'danger',
      onOk: async () => { const res = await T().unlinkRef(st.key, r.channel_ref); say(res.ok ? 'اتفك — الصف فضل وعليه «الربط مرفوض»' : res.message, res.ok ? 'ok' : 'error'); if (res.ok) load(); } });
  }
  function unlinkAsk(r) {
    K.confirm({ title: 'تفك الربط؟', text: '«' + (r.product_name || r.product_sku) + '» هيتشال من ' + R().soldOnLabel(st.key) + '. السعر المسجل في سجله بيفضل.', cancelLabel: 'سيبها', okLabel: 'فك الربط', okType: 'danger',
      onOk: async () => { const res = await T().unlink(st.key, r.product_id); say(res.ok ? 'اتفك' : res.message, res.ok ? 'ok' : 'error'); if (res.ok) load(); } });
  }
  async function exportSheet() {
    const rows = st.rows || [];
    if (!rows.length) { say('مفيش منتجات مربوطة تتحول', 'error'); return; }
    const aoa = [R().sheetHeaders(st.key)].concat(rows.map((r) => R().sheetRow({ sku: r.product_sku || r.channel_sku, asin: r.asin, listing_id: r.asin, channel_sku: r.channel_sku, name: r.product_name || r.channel_name, images: r.product_image ? [r.product_image] : [], qty: '' }, st.key, r.price)));
    K.xlsxExport('thirdparty-' + st.key + '-' + localDay(new Date()) + '.csv', R().soldOnLabel(st.key), aoa);
    say('الشيت اتحمّل — ' + K.n0(rows.length) + ' صف');
  }
  function ordersTab() {
    return [K.TableSection({ title: 'الأوردرات', sub: R().soldOnLabel(st.key) + ' · الأوردرات اللي جاية من المتجر بتدخل السيستم بأوردر كامل، وعمود «المتجر» هو اللي بيفرّقها.',
      body: h('p', { class: 't-small sub' }, 'لسه ما اتسحبتش أوردرات من المتجر ده — السحب بيتفعّل لما سحب الأوردرات يشتغل بعد الربط.') }),
      h('div', { class: 'thp-acts' }, Button({ type: 'default', label: 'اسحب الأوردرات', disabled: true, attrs: { title: 'بيشتغل مع سحب الأوردرات', 'aria-disabled': 'true' } }),
        h('span', { class: 't-small sub' }, 'السحب بيشتغل مع سحب الأوردرات من المنصة'))];
  }
  function reportTab() {
    return [K.TableSection({ title: 'التقرير', sub: R().soldOnLabel(st.key) + ' · المبيعات والصافي بعد عمولة المتجر', body: h('p', { class: 't-small sub' }, 'التقرير بيتفتح بعد أول سحب أوردرات — الأرقام من أوردرات المتجر نفسها، مش تقدير.') })];
  }
  function shopView() {
    const c = st.shop || {};
    const can = T().can();
    const body = st.tab === 'products' ? productsTab() : st.tab === 'orders' ? ordersTab() : reportTab();
    const rates = h('div', { class: 'card sec' },
      h('div', { class: 'sec-h' }, h('h2', { class: 't-h5' }, 'العمولة'), h('div', { class: 't-small sub' }, 'لكل متجر، ولكل قسم لو حبيت — بتاريخ سريان زي نسب المبتكرين')),
      h('div', { class: 'sec-b' }, can.commission
        ? h('div', null, U.Table({ cls: 'dt', headers: ['القسم', 'النسبة', 'من تاريخ'], rows: (c.rates || []).length ? (c.rates || []).map((r) => [r.category_id == null ? 'كل المتجر' : '#' + r.category_id, money(r.pct) + '%', when(r.since)]) : [['—', 'لسه ما اتسجلتش', '—']] }),
          can.manage ? h('div', { class: 'thp-acts' }, Button({ type: 'default', label: '+ نسبة', onClick: rateDialog })) : null)
        : h('p', { class: 't-small sub' }, 'نسب العمولة بتظهر وتتعدل للي عنده «تعديل نسب العمولة».')));
    return [
      h('div', { class: 'thp-head' }, K.PageHead(R().soldOnLabel(st.key),
        R().tpStateLabel(c.state) + (c.counts ? ' · ' + count(c.counts.products, 'منتج', 'منتجين', 'منتج') + ' · ' + count(c.counts.orders, 'أوردر', 'أوردرين', 'أوردر') : ''),
        Button({ type: 'text', label: '→ كل المتاجر', onClick: () => go(null) }))),
      statusCard(),
      K.MainTabs({ items: TABS, active: st.tab, onChange: (id) => { st.tab = id; st.rows = null; load(); }, label: 'أقسام المتجر' }),
      st.err ? h('p', { class: 't-small thp-err', role: 'alert' }, st.err) : null,
      ...(st.tab === 'products' ? [rates] : []), // an element is not iterable: the card goes in a list of its own
      ...body,
    ];
  }
  function view() {
    if (st.busy && !st.head) return [h('p', { class: 't-small' }, 'بنحمّل…')];
    return st.key ? shopView() : listView();
  }
  function go(key) {
    st.key = key || null; st.tab = 'products'; st.rows = null; st.shop = null; st.filter = 'all'; st.q = '';
    location.hash = key ? 'thirdparty-' + key + '-products' : 'thirdparty';
    if (key) load(); else rerender();
  }
  function route(hs) {
    const p = parse(hs); if (!p) return false;
    const changed = p.key !== st.key || p.tab !== st.tab;
    st.key = p.key; st.tab = p.tab;
    if (changed || !st.head) { st.rows = null; st.shop = null; load(); }
    return true;
  }
  window.IBPages.register('thirdparty', { title: 'الطرف التالت', hash: route, defaultHash: () => (st.key ? 'thirdparty-' + st.key + '-' + st.tab : 'thirdparty'), view });
  document.addEventListener('ib:thirdparty', () => load());
})();
