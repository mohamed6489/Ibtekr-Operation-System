// «عناوين جوجل» — عنوان كل صفحة ووصفها في اللغتين (brief-SF-029 §3).
// العدّاد بيعدّ **نفس النص اللي بيتحفظ**، والقالب بيتملا لو الخانة فاضية، والنتيجة بتتشوف زي ما جوجل بيعرضها.
(function () {
  'use strict';
  const { h } = window.IBUI;

  /** حدود جوجل: العنوان 60 حرف والوصف 160 — اللي بعدهم بيتقص. */
  const LIMITS = { title: 60, description: 160 };

  /** العدّاد: حروف الكود بوينت، فالاسم العربي اللي فيه تشكيل بيتعدّ صح. */
  const countOf = (text) => Array.from(String(text == null ? '' : text)).length;

  /** حالة الخانة: فاضية (بتاخد القالب) · مضبوطة · طويلة. */
  function stateOf(which, text) {
    const n = countOf(text);
    const max = LIMITS[which];
    if (!n) return { n, max, state: 'empty' };
    return { n, max, state: n > max ? 'long' : 'ok' };
  }

  /** القالب: بيتملا بالاسم والقسم والعدد. */
  function fill(template, vars) {
    return String(template || '').replace(/\{(الاسم|القسم|العدد)\}/g, (m, k) => String((vars && vars[k]) || ''));
  }

  /** صف واحد: العنوان أو الوصف، والعدّاد، وشكل النتيجة. */
  function rowNode(which, label, value, template) {
    const st = stateOf(which, value);
    const shown = value || fill(template, {});
    return h(
      'div',
      { class: 'sfg-row', 'data-seo-row': which, 'data-seo-state': st.state },
      h('label', { class: 'sfg-label' }, label),
      h('textarea', {
        class: 'sfg-input',
        'data-seo-field': which,
        rows: which === 'title' ? 2 : 3,
        value: String(value == null ? '' : value),
        placeholder: fill(template, {}),
        oninput: (e) => {
          e.target.setAttribute('data-seo-len', String(countOf(e.target.value)));
        },
      }),
      h('span', { class: 'sfg-count', 'data-seo-count': which }, st.n + ' / ' + st.max),
      h(
        'span',
        { class: 'sfg-state', 'data-seo-state-word': st.state },
        st.state === 'empty'
          ? 'فاضية — هتاخد القالب'
          : st.state === 'long'
          ? 'أطول من ' + st.max + ' — جوجل هيقصها'
          : 'مضبوطة',
      ),
      h('p', { class: 'sfg-look', 'data-seo-look': which }, shown.slice(0, st.max + 20)),
    );
  }

  /** الصفحة: صف العنوان وصف الوصف، لكل لغة. */
  function view(cfg) {
    const o = cfg || {};
    return [
      h(
        'div',
        { class: 'sfg' },
        h('h3', { class: 'sfd-h' }, o.title || 'عنوان الصفحة'),
        h('p', { class: 'sfd-note' }, 'الفاضي بياخد القالب. العدّاد بيعدّ النص اللي هيتحفظ بالحرف.'),
        h('p', { class: 'sfd-note sfg-path', 'data-seo-path': '' }, o.path || ''),
        rowNode('title', 'العنوان', o.seoTitle, o.titleTemplate),
        rowNode('description', 'الوصف', o.seoDescription, o.descTemplate),
      ),
    ];
  }

  window.IBStoreGoogle = { view, countOf, stateOf, fill, rowNode, LIMITS };
})();
