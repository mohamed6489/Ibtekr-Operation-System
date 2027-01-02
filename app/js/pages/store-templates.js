// «الشكل» — شكل القسم وشكل المنتج (brief-SF-039-v1 §3 · 39.6): افتراضي للموقع كله، واستثناء لقسم بعينه (وكل اللي تحته)
// أو لمنتج بعينه. اللي مش مكتوب في الاستثناء بياخد اللي فوقه — فسطر بيقول نسخة المنتج بس مابيغيّرش أعمدة القسم.
// و«امسح» بتشيل السطر نفسه، فالشكل بيرجع للي فوقه بدل ما يتخزن كنسخة من القيمة.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = { rows: null, loading: false, loaded: false, err: '', said: '', add: { scope: 'category', ref: '' } };

  const LIST = ['side', 'top', 'tiles'];
  const PROD = ['side', 'stacked', 'made'];
  const saidList = { side: 'جنب بعض', top: 'فوق بعض', tiles: 'مربعات' };
  const saidProd = { side: 'العمود جنب الصور', stacked: 'العمود تحت الصور', made: 'الكلام الأول والصور بعده' };
  const scopeSaid = (scope) => (scope === 'site' ? 'الموقع كله' : scope === 'category' ? 'قسم' : 'منتج');

  async function load() {
    st.loading = true;
    const r = await S().templatesRows();
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح الشكل' : 'مقدرناش نجيب الشكل — جرّب تاني';
      draw();
      return;
    }
    st.rows = Array.isArray(r.data) ? r.data : [];
    st.err = '';
    draw();
  }

  const keyOf = (row) => `${row.scope}|${String(row.ref || '').toLowerCase()}`;
  const rowOf = (scope, ref) =>
    (st.rows || []).find((one) => keyOf(one) === `${scope}|${String(ref || '').toLowerCase()}`);
  const exceptions = () => (st.rows || []).filter((one) => one.scope !== 'site');
  const said = (
    row,
    field,
    list,
  ) => (row && row[field] != null ? list[row[field]] || row[field] : 'مش مكتوب — بياخد اللي فوقه');

  /** A select with an empty first choice: empty means «not written here», which is what inheritance is made of. */
  const pick = (row, field, options, list) =>
    h(
      'label',
      { class: 'sft-f' },
      h('span', {}, field === 'list_layout' ? 'شكل القسم' : 'شكل المنتج'),
      h(
        'select',
        { 'data-tpl-f': field, 'data-tpl-row': keyOf(row) },
        h('option', { value: '', selected: row[field] == null }, `(${said(row, field, list)})`),
        ...options.map((one) => h('option', { value: one, selected: row[field] === one }, list[one] || one)),
      ),
    );

  const num = (row, field, label, min, max) =>
    h(
      'label',
      { class: 'sft-f' },
      h('span', {}, label),
      h('input', {
        type: 'number',
        min: String(min),
        max: String(max),
        value: row[field] == null ? '' : String(row[field]),
        placeholder: 'بياخد اللي فوقه',
        'data-tpl-f': field,
        'data-tpl-row': keyOf(row),
      }),
    );

  /** A yes/no that also has a third state — «not written here». A bare checkbox has two states, so an empty one on an
   * exception reads as «no» while it actually inherits the default. Every field on the card speaks the same grammar. */
  const flag = (row, field, label) =>
    h(
      'label',
      { class: 'sft-f' },
      h('span', {}, label),
      h(
        'select',
        { 'data-tpl-f': field, 'data-tpl-row': keyOf(row) },
        row.scope === 'site' ? null : h('option', { value: '', selected: row[field] == null }, '(زي الافتراضي)'),
        h(
          'option',
          { value: 'true', selected: row[field] === true || (row.scope === 'site' && row[field] == null) },
          'آه',
        ),
        h('option', { value: 'false', selected: row[field] === false }, 'لأ'),
      ),
    );

  /** The six fields one row can write, in the order the page reads them. */
  const fieldsOf = (row) => [
    pick(row, 'list_layout', LIST, saidList),
    pick(row, 'product_layout', PROD, saidProd),
    num(row, 'columns', 'أعمدة القسم', 1, 6),
    num(row, 'count', 'عدد المنتجات', 1, 96),
    flag(row, 'show_was', 'السعر القديم مشطوب'),
    flag(row, 'add_button', 'زرار الإضافة'),
  ];

  /** Read one row's fields off the screen: empty string is «not written», never zero and never false. */
  function readOf(key) {
    const out = {};
    document.querySelectorAll(`[data-tpl-row="${key}"][data-tpl-f]`).forEach((el) => {
      const field = el.getAttribute('data-tpl-f');
      if (el.value === '') out[field] = null;
      else if (el.value === 'true') out[field] = true;
      else if (el.value === 'false') out[field] = false;
      else if (el.type === 'number') out[field] = Number(el.value);
      else out[field] = el.value;
    });
    return out;
  }

  async function save(row) {
    const key = keyOf(row);
    const r = await S().templateSave({ scope: row.scope, ref: row.ref || '', ...readOf(key) });
    if (!r.ok) {
      st.err = 'مقدرناش نحفظ — جرّب تاني';
      draw();
      return;
    }
    st.said = `${scopeSaid(row.scope)}${row.ref ? ' ' + row.ref : ''}: اتحفظ — الشكل بقى سايبه زي ما هو مكتوب فوق`;
    await load();
  }

  async function clear(row) {
    const r = await S().templateSave({ scope: row.scope, ref: row.ref || '', clear: true });
    if (!r.ok) {
      st.err = 'مقدرناش نشيله — جرّب تاني';
      draw();
      return;
    }
    st.said = `اتشال — ${scopeSaid(row.scope)}${row.ref ? ' ' + row.ref : ''} رجع للي فوقه`;
    await load();
  }

  async function addOne() {
    const scope = st.add.scope;
    const ref = st.add.ref.trim();
    if (!ref) {
      st.err = 'اكتب مسار القسم أو رقم المنتج';
      draw();
      return;
    }
    st.said = '';
    const r = await S().templateSave({ scope, ref });
    if (!r.ok) {
      st.err = 'مقدرناش نضيف — جرّب تاني';
      draw();
      return;
    }
    st.add.ref = '';
    st.said = `اتضاف استثناء لـ${scopeSaid(scope)} ${ref} — كل خانة فيه بتاخد اللي فوقها لحد ما تتكتب`;
    await load();
  }

  const rowHtml = (row, clearable) =>
    h(
      'section',
      { class: 'sfd-lang sft-tpl', 'data-tpl-card': keyOf(row) },
      h(
        'div',
        { class: 'sft-tpl-head' },
        h(
          'strong',
          { 'data-tpl-title': keyOf(row) },
          row.scope === 'site' ? 'الافتراضي — الموقع كله' : `${scopeSaid(row.scope)} ${row.ref}`,
        ),
        h(
          'span',
          { class: 'sfd-said' },
          row.scope === 'site'
            ? 'كل قسم وكل منتج مالهوش استثناء بياخد اللي هنا'
            : `اللي مش مكتوب هنا بياخد ${row.scope === 'product' ? 'شكل قسمه' : 'الافتراضي'}`,
        ),
      ),
      h('div', { class: 'sft-tpl-fields' }, ...fieldsOf(row)),
      h(
        'div',
        { class: 'sft-tpl-btns' },
        Button({ label: 'احفظ', attrs: { 'data-tpl-save': keyOf(row) }, onClick: () => save(row) }),
        clearable
          ? Button({
            label: 'امسح — يرجع للي فوقه',
            attrs: { 'data-tpl-clear': keyOf(row) },
            onClick: () => clear(row),
          })
          : null,
      ),
    );

  function view() {
    if (!st.loaded && !st.loading) load();
    const can = S() ? S().can().edit : false;
    const site = rowOf('site', '') ||
      {
        scope: 'site',
        ref: '',
        list_layout: null,
        product_layout: null,
        columns: null,
        count: null,
        show_was: null,
        add_button: null,
      };
    const body = st.loading && !st.loaded
      ? [U.InlineNote({ children: 'بنحمّل الشكل…' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        can ? rowHtml(site, false) : null,
        h('h3', { class: 'sfd-h3' }, 'استثناءات'),
        ...(exceptions().length
          ? exceptions().map((one) => rowHtml(one, true))
          : [U.InlineNote({ children: 'مفيش استثناءات — كل الأقسام وكل المنتجات على الافتراضي.' })]),
        can
          ? h(
            'section',
            { class: 'sfd-lang sft-tpl' },
            h('div', { class: 'sft-tpl-head' }, h('strong', {}, 'استثناء جديد')),
            h(
              'div',
              { class: 'sft-tpl-fields' },
              h(
                'label',
                { class: 'sft-f' },
                h('span', {}, 'لـ'),
                h(
                  'select',
                  {
                    'data-tpl-add': 'scope',
                    onchange: (e) => {
                      st.add.scope = e.target.value;
                    },
                  },
                  h('option', { value: 'category', selected: st.add.scope === 'category' }, 'قسم'),
                  h('option', { value: 'product', selected: st.add.scope === 'product' }, 'منتج'),
                ),
              ),
              h(
                'label',
                { class: 'sft-f' },
                h('span', {}, 'المسار أو الرقم'),
                h('input', {
                  'data-tpl-add': 'ref',
                  value: st.add.ref,
                  placeholder: '/product-category/decor/ أو 900',
                  oninput: (e) => {
                    st.add.ref = e.target.value;
                  },
                }),
              ),
            ),
            h(
              'div',
              { class: 'sft-tpl-btns' },
              Button({ label: 'أضف', attrs: { 'data-tpl-add-btn': '' }, onClick: addOne }),
            ),
          )
          : null,
        h(
          'div',
          { class: 'sfd-bar' },
          h(
            'span',
            { class: 'sfd-said', 'data-tpl-said': '' },
            st.said || 'الخانة اللي مش مكتوبة في الاستثناء بتاخد اللي فوقها، والمسح بيشيل السطر خالص',
          ),
        ),
      ];
    return [
      K.PageHead(
        'الشكل',
        'شكل القسم وشكل المنتج — افتراضي للموقع، واستثناء لقسم أو منتج، واللي مش مكتوب بياخد اللي فوقه',
      ),
      ...body,
    ];
  }

  window.IBStoreTemplates = { state: st, load, view };
})();
