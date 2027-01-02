// «منتجات فيها مشكلة» (SF-041 §4) — كل منتج منشور وفيه حاجة ناقصة، وبكل مشكلة خانتها: السعر · الصورة · القسم · المبتكر.
// القراية من `shop_product_problems(page)`، والصف بيودّي للمنتج نفسه — الشاشة مابتصلّحش، بتقول فين.
import { sayTerm } from './product-terms-words.js';

(function () {
  'use strict';
  const U = () => window.IBUI, K = () => window.IBKit, P = () => window.IBPages;
  const st = { page: 1, rows: null, total: 0, loading: false, err: '' };
  const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'ar');
  const say = (key) => sayTerm(key, lang());
  const draw = () => {
    if (P() && P().current === 'problems') P().render('problems');
  };
  // كلمة كل فحص: نفس اللي `shop_product_check` بترجّعه (`price_missing` …)
  const WORD = {
    name_missing: { ar: 'الاسم ناقص', en: 'No name' },
    price_missing: { ar: 'السعر ناقص', en: 'No price' },
    picture_missing: { ar: 'مفيش صورة', en: 'No picture' },
    category_missing: { ar: 'مفيش قسم', en: 'No category' },
    maker_missing: { ar: 'مفيش مبتكر', en: 'No maker' },
    sale_not_below: { ar: 'الخصم أعلى من السعر', en: 'Sale above price' },
    discount_deep: { ar: 'الخصم عميق', en: 'Deep discount' },
    variation_no_price: { ar: 'تركيبة من غير سعر', en: 'A variation has no price' },
    sku_taken: { ar: 'الـSKU متكرر', en: 'Duplicate SKU' },
    no_description: { ar: 'مفيش وصف', en: 'No description' },
  };
  const wordOf = (w) => (WORD[w] ? WORD[w][lang() === 'ar' ? 'ar' : 'en'] : String(w || ''));
  const FIELD = {
    price_missing: 'regular_price',
    sale_not_below: 'sale_price',
    discount_deep: 'sale_price',
    picture_missing: 'images',
    category_missing: 'categories',
    maker_missing: 'vendor_id',
    name_missing: 'name',
    variation_no_price: 'variations',
  };

  async function load() {
    const cl = window.IBSupabase && window.IBSupabase.client;
    if (!cl) {
      st.err = 'network';
      return;
    }
    st.loading = true;
    draw();
    try {
      const { data, error } = await cl.rpc('shop_product_problems', { p_page: st.page });
      if (error) {
        st.err = String(error.message || 'failed');
        st.loading = false;
        draw();
        return;
      }
      st.rows = Array.isArray(data && data.rows) ? data.rows : [];
      st.total = Number(data && data.total) || st.rows.length;
      st.err = '';
    } catch (e) {
      st.err = 'failed';
    }
    st.loading = false;
    draw();
  }

  // الصفحة اللي بعدها موجودة لما العدد الكلي يقول كده — مش لما الصفحة دي مليانة (آخر صفحة ممكن تكون ناقصة)
  const more = () => st.page < Math.max(1, Math.ceil(st.total / 50));

  function view() {
    const { h, Button } = U();
    if (st.rows === null && !st.loading) load();
    const rows = st.rows || [];
    const open = (id, field) => {
      // «كل مشكلة بتفتح خانتها»: المنتج في محرّره، والخانة اللي عليها المشكلة
      try {
        location.hash = '#products/' + id + (field ? '/' + field : '');
      } catch (e) { /* sandboxed */ }
      if (window.IBProducts && window.IBProducts.get) {
        try {
          window.IBProducts.get(id);
        } catch (e) { /* the page opens it */ }
      }
    };
    const head = h(
      'div',
      { class: 'page-head row' },
      h(
        'div',
        { class: 'title-block' },
        h('h1', { class: 't-h3' }, 'منتجات فيها مشكلة'),
        h(
          'p',
          { class: 't-small', 'data-problems-counts': '' },
          st.total
            ? `${K().n0(st.total)} منتج · صفحة ${K().n0(st.page)} من ${K().n0(Math.max(1, Math.ceil(st.total / 50)))}`
            : '',
        ),
      ),
      h(
        'div',
        { class: 'actions' },
        // **المفعّل والواقف بيتشكلوا مختلفين** (مراجعة): الاتنين كانوا نفس الرمادي، فاللي في صفحة 1 مش عارف فيه صفحة 2 ولا لأ
        Button({
          type: st.page <= 1 ? 'text' : 'default',
          label: 'اللي قبل',
          disabled: st.page <= 1,
          attrs: { 'data-page-prev': '' },
          onClick: () => {
            st.page -= 1;
            load();
          },
        }),
        Button({
          type: more() ? 'default' : 'text',
          label: 'اللي بعده',
          disabled: !more(),
          attrs: { 'data-page-next': '' },
          onClick: () => {
            st.page += 1;
            load();
          },
        }),
      ),
    );
    const table = h(
      'table',
      { class: 'table', 'data-problems-table': '' },
      h('thead', {}, h('tr', {}, h('th', {}, 'المنتج'), h('th', {}, 'المشاكل'))),
      h(
        'tbody',
        {},
        rows.length
          ? rows.map((r) =>
            h(
              'tr',
              { 'data-problem': String(r.id) },
              h('td', {}, r.name || '#' + r.id),
              h(
                'td',
                {},
                (r.checks || []).map((c) =>
                  h('button', {
                    type: 'button',
                    class: 'chip' + (c.stops ? ' stop' : ' warn'),
                    'data-check': c.word,
                    'data-stops': c.stops ? '1' : '0',
                    title: c.stops ? 'بيمنع النشر — المنتج مش على الموقع' : 'تنبيه، مش بيمنع',
                    onClick: () => open(r.id, FIELD[c.word] || null),
                  }, c.stops ? wordOf(c.word) + ' · واقف' : wordOf(c.word))
                ),
              ),
            )
          )
          : h('tr', {}, h('td', { colspan: '2' }, 'مفيش منتجات فيها مشكلة')),
      ),
    );
    return [
      head,
      st.err ? h('p', { class: 't-small' }, 'مقدرناش نقرا القايمة') : null,
      st.loading ? h('p', { class: 't-small' }, '…') : null,
      table,
    ].filter(Boolean);
  }

  if (P() && P().register) {
    P().register('problems', {
      title: 'منتجات فيها مشكلة',
      hash: (hs) => /^problems$/.test(hs),
      defaultHash: () => 'problems',
      view,
    });
    const host = () => {
      if (document.getElementById('pg-problems')) return true;
      const m = document.querySelector('.main');
      if (!m) return false;
      const el = document.createElement('main');
      el.className = 'content mod';
      el.id = 'pg-problems';
      el.hidden = true;
      m.appendChild(el);
      return true;
    };
    host();
    if (/^#?problems/.test(location.hash) && host()) P().render('problems', false);
  }
})();
