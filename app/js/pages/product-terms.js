// شاشة الكلمات (SF-040 §2) — صفحة في القايمة: الكلمة · لونها · عدد المنتجات · «مالهاش عربي» · «شبه بعض».
// المنطق في `product-terms-rows.js` والكلام في `product-terms-words.js` (الاتنين متستنين من غير متصفح)، والصفحة بترسم بس.
import { countsOf, rowsOf } from './product-terms-rows.js';
import { sayTerm, taxLabel } from './product-terms-words.js';

(function () {
  'use strict';
  const U = () => window.IBUI, K = () => window.IBKit, P = () => window.IBPages;
  const st = { rows: null, list: [], loading: false, err: '', taxonomy: '', q: '', note: '' };
  const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'ar');
  const say = (key) => sayTerm(key, lang());
  const draw = () => {
    if (P() && P().current === 'terms') P().render('terms');
  };
  const canAdd = () =>
    !!(window.IBDirectory && window.IBDirectory.perm && window.IBDirectory.perm('products.add') === 'F');

  async function load() {
    const cl = window.IBSupabase && window.IBSupabase.client;
    if (!cl) {
      st.err = 'network';
      return;
    }
    st.loading = true;
    draw();
    try {
      const { data, error } = await cl.rpc('shop_terms_list');
      if (error) {
        st.err = String(error.message || 'failed');
        st.loading = false;
        draw();
        return;
      }
      st.list = Array.isArray(data) ? data : [];
      st.rows = rowsOf(st.list, { taxonomy: st.taxonomy, q: st.q });
      st.err = '';
    } catch (e) {
      st.err = 'failed';
    }
    st.loading = false;
    draw();
  }

  function view() {
    const { h, Button } = U();
    if (st.rows === null && !st.loading) load();
    const rows = st.rows || [];
    const c = countsOf(rows);
    const taxonomies = [...new Set(st.list.map((t) => t.taxonomy))].sort();
    const head = h(
      'div',
      { class: 'page-head row' },
      h(
        'div',
        { class: 'title-block' },
        h('h1', { class: 't-h3' }, say('title')),
        h(
          'p',
          { class: 't-small', 'data-terms-counts': '' },
          `${K().n0(c.terms)} · ${say('no_ar')}: ${K().n0(c.no_ar)} · ${say('similar')}: ${K().n0(c.similar)}`,
        ),
      ),
      h(
        'div',
        { class: 'actions' },
        Button({
          type: 'text',
          label: say('filter_all'),
          onClick: () => {
            st.taxonomy = '';
            st.q = '';
            load();
          },
        }),
      ),
    );
    const filters = h(
      'div',
      { class: 'toolbar' },
      h(
        'select',
        {
          class: 'input',
          'data-terms-tax': '',
          onChange: (e) => {
            st.taxonomy = e.target.value;
            st.rows = rowsOf(st.list, { taxonomy: st.taxonomy, q: st.q });
            draw();
          },
        },
        h('option', { value: '' }, say('filter_all')),
        taxonomies.map((t) => h('option', { value: t, selected: t === st.taxonomy }, t)),
      ),
      h('input', {
        class: 'input',
        type: 'search',
        placeholder: say('search'),
        value: st.q,
        onInput: (e) => {
          st.q = e.target.value;
          st.rows = rowsOf(st.list, { taxonomy: st.taxonomy, q: st.q });
          draw();
        },
      }),
    );
    // في «كل الخصايص» فيه كلمات بنفس الاسم في خصايص مختلفة (Camel في اللون و Camel في المقاس) — الصف لازم يقول تبع إيه
    const all = !st.taxonomy;
    const table = h(
      'table',
      { class: 'table', 'data-terms-table': '' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          all ? h('th', {}, say('col_tax')) : null,
          h('th', {}, say('col_word')),
          h('th', {}, say('col_color')),
          h('th', {}, say('col_uses')),
          h('th', {}, say('no_ar')),
          h('th', {}, say('similar')),
        ),
      ),
      h(
        'tbody',
        {},
        rows.length
          ? rows.map((r) =>
            h(
              'tr',
              { 'data-term': String(r.id) },
              all ? h('td', { 'data-term-tax': r.taxonomy }, taxLabel(r.taxonomy, lang())) : null,
              h(
                'td',
                {},
                r.name,
                r.name_ar && r.name_ar !== r.name
                  ? h('span', { class: 't-small', dir: 'rtl' }, ' · ' + r.name_ar)
                  : null,
              ),
              h(
                'td',
                {},
                r.color ? h('span', { class: 'swatch', style: 'background:' + r.color, title: r.color }) : '—',
              ),
              h('td', {}, K().n0(r.uses)),
              h('td', {}, r.no_ar ? say('no_ar') : ''),
              h('td', {}, r.similar ? say('similar') : ''),
            )
          )
          : h('tr', {}, h('td', { colspan: all ? '6' : '5' }, say('empty'))),
      ),
    );
    return [
      head,
      filters,
      st.note ? h('p', { class: 't-small' }, st.note) : null,
      st.loading ? h('p', { class: 't-small' }, '…') : null,
      table,
    ].filter(Boolean); // a page's view is its list of nodes
  }

  if (P() && P().register) {
    P().register('terms', { title: 'الكلمات', hash: (hs) => /^terms$/.test(hs), defaultHash: () => 'terms', view });
    // الصفحة دي ملف module، فبتتنفّذ بعد ما الشل رسم (28-app.js بيحط `<main id="pg-ID">` لكل صفحة مسجّلة وقت الرسم) — فبنحط الـhost بنفسنا
    const host = () => {
      if (document.getElementById('pg-terms')) return true;
      const m = document.querySelector('.main');
      if (!m) return false;
      const el = document.createElement('main');
      el.className = 'content mod';
      el.id = 'pg-terms';
      el.hidden = true;
      m.appendChild(el);
      return true;
    };
    host();
    if (/^#?terms/.test(location.hash) && host()) P().render('terms', false);
  }
})();
