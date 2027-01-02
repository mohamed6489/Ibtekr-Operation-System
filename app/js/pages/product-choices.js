// شاشة الاختيارات والتركيبات (SF-041 §2) — صفحة على المنتج: خصايص من شاشة الكلمات ← قيم ← «اعمل التركيبات» ← جدول
// (سعر · خصم · SKU · صورة · شغّالة)، تعديل جماعي للعمود، والحفظ بـ`product_save` (`variations_add` / `variations_remove`).
// المنطق في `product-choices-model.js` (متستن من غير متصفح)، والصفحة بترسم وبتنادي بس.
import { applyBulk, buildVariations, BULK, changesOf, fieldLabel, rowState } from './product-choices-model.js';
import { sayTerm, taxLabel } from './product-terms-words.js';

(function () {
  'use strict';
  const U = () => window.IBUI, K = () => window.IBKit, P = () => window.IBPages;
  const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'ar');
  const say = (key) => sayTerm(key, lang());
  const st = {
    id: null,
    doc: null,
    terms: [],
    attrs: [],
    rows: [],
    before: [],
    picked: new Set(),
    bulk: { field: 'regular_price', value: '' },
    note: '',
    err: '',
    loading: false,
  };
  const draw = () => {
    if (P() && P().current === 'choices') P().render('choices');
  };
  const cl = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const nameOf = (taxonomy, id) => {
    const t = st.terms.find((x) => Number(x.id) === Number(id));
    return t ? (lang() === 'ar' ? t.name_ar || t.name_en : t.name_en || t.name_ar) : String(id);
  };
  const valuesOf = (taxonomy) => st.terms.filter((t) => t.taxonomy === taxonomy);
  // القيمة اللي بتتبعت للموقع = كلمة التاجر اللي بيخزّنها (الإنجليزي هنا)، مش الترجمة المعروضة.
  // نفس سبب عيب الـ`options`: لو بعتنا «زيتوني» الموقع هيخزّن العربي كقيمة خاصية.
  const canonOf = (taxonomy, id) => {
    const t = st.terms.find((x) => Number(x.id) === Number(id));
    return t ? String(t.name_en || t.name_ar || t.slug) : String(id);
  };
  const rawName = (t) => (lang() === 'ar' ? t.name_ar || t.name_en : t.name_en || t.name_ar);
  // قيمتين مختلفين بنفس الاسم المعروض = الشرحة مش بتفرّق بينهم، والاختيار بيبقى رمي عملة. الـslug بيفرّق.
  const chipWord = (tax, t) => {
    const n = rawName(t);
    const dup = valuesOf(tax).filter((x) => rawName(x) === n).length > 1;
    return dup ? `${n} (${t.slug})` : n;
  };
  // ترتيب الحقول في سطر التركيبة = ترتيب خصايص المنتج نفسه (نفس ترتيب الشرايح)، مش ترتيب المفاتيح في الـJSON
  const labelOf = (o) => {
    const inAttrs = st.attrs.map((a) => a.key).filter((k) => o && k in o);
    const extra = Object.keys(o || {}).filter((k) => !inAttrs.includes(k)).sort();
    const showVal = (k, v) => {
      const s2 = String(v == null ? '' : v).trim().toLowerCase();
      const t = st.terms.find((x) =>
        x.taxonomy === k &&
        [x.name_en, x.name_ar, x.slug].filter(Boolean).some((n) => String(n).trim().toLowerCase() === s2)
      );
      return t ? rawName(t) : v;
    };
    return [...inAttrs, ...extra].map((k) => `${taxLabel(k, lang())}: ${showVal(k, o[k])}`).join(' · ');
  };

  async function load(id) {
    const c = cl();
    if (!c) {
      st.err = 'network';
      return;
    }
    st.loading = true;
    st.id = Number(id) || null;
    draw();
    try {
      const [doc, terms] = await Promise.all([
        c.rpc('shop_product_doc', { p_id: st.id }),
        c.rpc('shop_terms_list'),
      ]);
      if (doc.error || terms.error) {
        st.err = 'failed';
        st.loading = false;
        draw();
        return;
      }
      st.doc = doc.data || null;
      st.terms = Array.isArray(terms.data) ? terms.data : [];
      const attrs = (st.doc && st.doc.fields && Array.isArray(st.doc.fields.attributes))
        ? st.doc.fields.attributes
        : [];
      st.attrs = attrs.map((a) => ({ key: String(a.key), ids: Array.isArray(a.terms) ? a.terms.map(Number) : [] }));
      st.before = Array.isArray(st.doc && st.doc.variations) ? st.doc.variations : [];
      st.rows = st.before.map((v) => ({
        id: v.id,
        options: v.options || {},
        regular_price: v.regular_price ?? '',
        sale_price: v.sale_price ?? '',
        sku: v.sku || '',
        picture: v.picture || '',
        is_on: v.is_on !== false,
      }));
      st.err = '';
    } catch (e) {
      st.err = 'failed';
    }
    st.loading = false;
    draw();
  }

  function build() {
    const attrs = st.attrs.filter((a) => a.ids.length).map((a) => ({
      key: a.key,
      values: a.ids.map((id) => canonOf(a.key, id)),
    }));
    const made = buildVariations(attrs);
    if (!made.length) {
      st.note = 'اختار خاصية وقيمها الأول';
      draw();
      return;
    }
    // المفتاح بالـid بتاع الكلمة مش بالاسم المعروض: التركيبة المحفوظة جاية من ووكومرس بالإنجليزي،
    // والشاشة بتبني بالعربي — فلازم نطابق الاسمين والslug على نفس الـid، وإلا كل تركيبة قديمة تتحسب جديدة.
    const idForName = (tax, v) => {
      const s = String(v == null ? '' : v).trim().toLowerCase();
      const t = st.terms.find((x) =>
        x.taxonomy === tax &&
        [x.name_en, x.name_ar, x.slug].filter(Boolean).some((n) => String(n).trim().toLowerCase() === s)
      );
      return t ? Number(t.id) : s;
    };
    const keyOf = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, idForName(k, o[k])]));
    const keep = new Map(st.rows.filter((r) => r.id).map((r) => [keyOf(r.options), r]));
    // `had` بيفضل بـoptions زي ما الموقع بعتها (`Brown` مش «بني»): لو بدّلناها، الحفظ هيبعت
    // أسماء عربية كقيم خصايص للموقع. العرض بس هو اللي بيترجم.
    st.rows = made.map((m) => {
      const had = keep.get(keyOf(m.options));
      return had ? { ...had } : m;
    });
    st.note = `اتعمل ${made.length} تركيبة`;
    draw();
  }

  async function save() {
    const c = cl();
    if (!c) return;
    const { variations_add, variations_remove, variations_edit } = changesOf(st.before, st.rows);
    if (!variations_add.length && !variations_remove.length && !variations_edit.length) {
      st.note = 'مفيش فرق';
      draw();
      return;
    }
    const clean = (rows) =>
      rows.map((r) => ({
        ...(r.id ? { id: r.id } : {}),
        options: r.options,
        regular_price: r.regular_price || null,
        sale_price: r.sale_price || null,
        sku: r.sku || null,
        picture: r.picture || null,
        is_on: r.is_on !== false,
      }));
    const body = {
      action: 'product_save',
      id: st.id,
      variations_add: clean(variations_add),
      variations_remove,
      variations_edit: clean(variations_edit),
    };
    try {
      const { data, error } = await c.functions.invoke('store-catalog', { body });
      if (error || !data) {
        st.note = 'مقدرناش نحفظ';
        draw();
        return;
      }
      st.note =
        `اتحفظ: ${variations_add.length} جديد · ${variations_remove.length} اتشال · ${variations_edit.length} اتعدّل`;
      await load(st.id);
    } catch (e) {
      st.note = 'مقدرناش نحفظ';
      draw();
    }
  }

  function view() {
    const { h, Button } = U();
    if (st.doc === null && !st.loading) {
      const id = /^choices\/(\d+)/.exec(location.hash.slice(1));
      if (id) load(id[1]);
    }
    const rows = st.rows;
    const name = (st.doc && st.doc.fields && st.doc.fields.name) || (st.id ? '#' + st.id : '');
    const head = h(
      'div',
      { class: 'page-head row' },
      h(
        'div',
        { class: 'title-block' },
        h('h1', { class: 't-h3' }, 'الاختيارات والتركيبات'),
        h('p', { class: 't-small', 'data-choices-product': '' }, name),
        st.note ? h('p', { class: 't-small', 'data-choices-note': '' }, st.note) : null,
      ),
      h(
        'div',
        { class: 'actions' },
        Button({ type: 'default', label: 'اعمل التركيبات', attrs: { 'data-choices-build': '' }, onClick: build }),
        Button({ type: 'primary', label: 'احفظ', attrs: { 'data-choices-save': '' }, onClick: save }),
      ),
    );
    // الخصايص: كل خاصية وقيمها من شاشة الكلمات
    const attrs = h(
      'div',
      { class: 'choices-attrs', 'data-choices-attrs': '' },
      st.attrs.map((a, i) =>
        h(
          'div',
          { class: 'field', 'data-attr': a.key },
          h('span', { class: 'flabel', 'data-attr-name': a.key }, taxLabel(a.key, lang())),
          h(
            'div',
            { class: 'chips' },
            valuesOf(a.key).slice(0, 40).map((t) => {
              const on = a.ids.includes(Number(t.id));
              return h('button', {
                type: 'button',
                class: 'chip' + (on ? ' on' : ''),
                'data-value': String(t.id),
                'aria-pressed': on ? 'true' : 'false',
                onClick: () => {
                  const ids = new Set(a.ids);
                  if (on) ids.delete(Number(t.id));
                  else ids.add(Number(t.id));
                  st.attrs[i] = { ...a, ids: [...ids] };
                  draw();
                },
              }, chipWord(a.key, t));
            }),
          ),
        )
      ),
    );
    // التعديل الجماعي
    const bulk = h(
      'div',
      { class: 'toolbar row choices-bulk', 'data-choices-bulk': '', style: 'flex-wrap:wrap;gap:8px' },
      h(
        'select',
        {
          class: 'input',
          style: 'max-width:200px;flex:1 1 140px;min-width:0',
          'data-bulk-field': '',
          onChange: (e) => {
            st.bulk.field = e.target.value;
          },
        },
        BULK.map((f) =>
          h('option', { value: f, 'data-bulk-opt': f, selected: f === st.bulk.field }, fieldLabel(f, lang()))
        ),
      ),
      h('input', {
        class: 'input',
        style: 'max-width:160px;flex:1 1 110px;min-width:0',
        'data-bulk-value': '',
        placeholder: 'القيمة',
        value: st.bulk.value,
        onInput: (e) => {
          st.bulk.value = e.target.value;
        },
      }),
      Button({
        type: 'default',
        label: 'طبّق على المختار',
        attrs: { 'data-bulk-apply': '' },
        onClick: () => {
          st.rows = applyBulk(st.rows, st.bulk.field, st.bulk.value, [...st.picked]);
          draw();
        },
      }),
    );
    const table = h(
      'div',
      { class: 'scroll-x', 'data-choices-box': '' },
      h(
        'table',
        { class: 'table', 'data-choices-table': '' },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            h('th', {}, ''),
            h('th', {}, 'التركيبة'),
            h('th', { 'data-col': 'regular_price' }, fieldLabel('regular_price', lang())),
            h('th', { 'data-col': 'sale_price' }, fieldLabel('sale_price', lang())),
            h('th', { 'data-col': 'sku' }, fieldLabel('sku', lang())),
            h('th', { 'data-col': 'is_on' }, fieldLabel('is_on', lang())),
            h('th', {}, ''),
          ),
        ),
        h(
          'tbody',
          {},
          rows.length
            ? rows.map((r, i) => {
              const state = rowState(r, false);
              const cell = (field, type) =>
                h(
                  'td',
                  {},
                  h('input', {
                    class: 'input',
                    type: type || 'text',
                    value: r[field] ?? '',
                    'data-row': String(i),
                    'data-field': field,
                    onInput: (e) => {
                      st.rows[i] = { ...st.rows[i], [field]: e.target.value };
                    },
                  }),
                );
              return h(
                'tr',
                { 'data-row': String(i), 'data-choice': r.id ? String(r.id) : 'new' },
                h(
                  'td',
                  {},
                  h('input', {
                    type: 'checkbox',
                    'data-pick': String(i),
                    checked: st.picked.has(i),
                    onChange: (e) => {
                      if (e.target.checked) st.picked.add(i);
                      else st.picked.delete(i);
                    },
                  }),
                ),
                h('td', { 'data-choice-label': '' }, labelOf(r.options)),
                cell('regular_price'),
                cell('sale_price'),
                cell('sku'),
                h(
                  'td',
                  {},
                  h('input', {
                    type: 'checkbox',
                    'data-on': String(i),
                    checked: r.is_on !== false,
                    onChange: (e) => {
                      st.rows[i] = { ...st.rows[i], is_on: e.target.checked };
                    },
                  }),
                ),
                h(
                  'td',
                  {},
                  r.id
                    ? h('button', {
                      type: 'button',
                      class: 'btn-link',
                      disabled: !state.deletable,
                      title: state.why === 'ordered' ? 'عليها أوردرات — بتتقفل' : '',
                      onClick: () => {
                        st.rows = st.rows.filter((_, j) => j !== i);
                        draw();
                      },
                    }, 'اشيل')
                    : '',
                ),
              );
            })
            : h('tr', {}, h('td', { colspan: '7' }, 'مفيش تركيبات لسه — اختار القيم واعمل التركيبات')),
        ),
      ),
    );
    return [
      head,
      attrs,
      rows.length ? bulk : null,
      st.err ? h('p', { class: 't-small' }, 'مقدرناش نجيب المنتج') : null,
      st.loading ? h('p', { class: 't-small' }, '…') : null,
      table,
    ].filter(Boolean);
  }

  if (P() && P().register) {
    P().register('choices', {
      title: 'الاختيارات والتركيبات',
      hash: (hs) => /^choices(\/|$)/.test(hs),
      defaultHash: () => 'choices/' + (st.id || ''),
      view,
    });
    const host = () => {
      if (document.getElementById('pg-choices')) return true;
      const m = document.querySelector('.main');
      if (!m) return false;
      const el = document.createElement('main');
      el.className = 'content mod';
      el.id = 'pg-choices';
      el.hidden = true;
      m.appendChild(el);
      return true;
    };
    host();
    if (/^#?choices/.test(location.hash) && host()) P().render('choices', false);
  }
})();
