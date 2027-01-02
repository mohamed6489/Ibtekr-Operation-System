// «خانات التخصيص» — مستند فلوس (brief-SF-024-v1 §5): الخانة بنوعها واسمها وحدودها وسعرها وعلى أنهي منتجات،
// و«هتبان على كام منتج» بيتحسب من الداتابيز نفسها (`shop_field_shown`) قبل ما تحفظ. الخانة اللي عليها أوردرات
// مابتتمسحش — بتتقفل، والأوردر القديم بيفضل شايف كلامها.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = { rows: null, loading: false, loaded: false, err: '', said: '', form: null };

  const KIND_SAID = { size: 'مقاس', text: 'كلام', photos: 'صور', number: 'رقم', choice: 'اختيار' };
  const PRODUCTS = { zero: 'مفيش منتجات', one: 'منتج واحد', two: 'منتجين', few: 'منتجات', many: 'منتج' };
  const FIELDS = { zero: 'مفيش خانات', one: 'خانة واحدة', two: 'خانتين', few: 'خانات', many: 'خانة' };
  const PRICE_SAID = { none: 'من غير سعر', add: 'زيادة', meter: 'بالمتر' };

  async function load() {
    st.loading = true;
    const r = await S().fieldList();
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح الخانات' : 'مقدرناش نجيب الخانات — جرّب تاني';
      draw();
      return;
    }
    st.rows = Array.isArray(r.data) ? r.data : [];
    st.err = '';
    draw();
  }

  const blank = () => ({
    id: '',
    kind: 'text',
    label_ar: '',
    label_en: '',
    note_ar: '',
    note_en: '',
    required: false,
    price: { kind: 'none' },
    is_on: true,
    isNew: true,
    shown: 0,
  });

  const openForm = (row) => {
    st.form = row
      ? {
        id: row.id,
        kind: row.kind,
        label_ar: row.label_ar || '',
        label_en: row.label_en || '',
        note_ar: row.note_ar || '',
        note_en: row.note_en || '',
        required: !!row.required,
        price: row.price || { kind: 'none' },
        is_on: !!row.is_on,
        isNew: false,
        shown: row.shown || 0,
      }
      : { ...blank(), id: 'f' + Math.random().toString(36).slice(2, 8) };
    st.said = '';
    draw();
  };

  async function save() {
    const f = st.form;
    if (!f) return;
    const r = await S().fieldSave({
      id: f.id,
      kind: f.kind,
      label_ar: f.label_ar,
      label_en: f.label_en,
      note_ar: f.note_ar,
      note_en: f.note_en,
      required: f.required,
      price: f.price,
      is_on: f.is_on,
    });
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تحفظ خانة' : 'مقدرناش نحفظ — جرّب تاني';
      draw();
      return;
    }
    const bad = r.data && r.data.bad;
    if (bad) {
      st.err = `الخانة «${bad.path}» مرفوضة: ${bad.why}`;
      draw();
      return;
    }
    st.err = '';
    st.said = `اتحفظت — هتبان على ${K.say((r.data && r.data.shown) || 0, PRODUCTS)}`;
    st.form = null;
    await load();
  }

  async function closeOne(row) {
    const r = await S().fieldClose(row.id);
    if (!r.ok) {
      st.err = 'مقدرناش نقفلها — جرّب تاني';
      draw();
      return;
    }
    st.said = 'اتقفلت — الأوردرات القديمة لسه شايفة كلامها';
    await load();
  }

  const field = (label, key, extra = {}) =>
    h(
      'label',
      { class: 'sft-f' },
      h('span', {}, label),
      h('input', {
        value: st.form[key] || '',
        'data-fd-f': key,
        oninput: (e) => {
          st.form[key] = e.target.value;
        },
        ...extra,
      }),
    );

  function formView() {
    const f = st.form;
    return h(
      'section',
      { class: 'sfd-lang sft-tpl', 'data-fd-form': '' },
      h(
        'div',
        { class: 'sft-tpl-head' },
        h('strong', {}, f.isNew ? 'خانة جديدة' : `تعديل ${f.label_ar || f.label_en || f.id}`),
        h(
          'span',
          { class: 'sfd-said' },
          f.isNew
            ? 'النوع بيتحدد مرة واحدة ومابيتغيّرش بعد كده'
            : `هتبان على ${K.say(f.shown || 0, PRODUCTS)} — النوع ثابت`,
        ),
      ),
      h(
        'div',
        { class: 'sft-tpl-fields' },
        h(
          'label',
          { class: 'sft-f' },
          h('span', {}, 'النوع'),
          h('select', {
            'data-fd-f': 'kind',
            disabled: !f.isNew,
            onchange: (e) => {
              st.form.kind = e.target.value;
            },
          }, ...Object.keys(KIND_SAID).map((k) => h('option', { value: k, selected: f.kind === k }, KIND_SAID[k]))),
        ),
        field('الاسم بالعربي', 'label_ar'),
        field('الاسم بالإنجليزي', 'label_en'),
        field('ملحوظة بالعربي', 'note_ar'),
        field('ملحوظة بالإنجليزي', 'note_en'),
        h(
          'label',
          { class: 'sft-f' },
          h('span', {}, 'السعر'),
          h(
            'select',
            {
              'data-fd-f': 'price-kind',
              onchange: (e) => {
                st.form.price = { ...(st.form.price || {}), kind: e.target.value };
                draw();
              },
            },
            ...Object.keys(PRICE_SAID).map((k) =>
              h('option', { value: k, selected: (f.price || {}).kind === k }, PRICE_SAID[k])
            ),
          ),
        ),
        (f.price || {}).kind && f.price.kind !== 'none'
          ? h(
            'label',
            { class: 'sft-f' },
            h('span', {}, 'قيمة السعر'),
            h('input', {
              type: 'number',
              value: f.price.amount == null ? '' : String(f.price.amount),
              'data-fd-f': 'price-amount',
              oninput: (e) => {
                st.form.price = { kind: st.form.price.kind, amount: Number(e.target.value) };
              },
            }),
          )
          : null,
      ),
      h(
        'div',
        { class: 'sft-tpl-fields' },
        h(
          'label',
          { class: 'sft-f sft-check' },
          h('input', {
            type: 'checkbox',
            checked: !!f.required,
            'data-fd-f': 'required',
            onchange: (e) => {
              st.form.required = e.target.checked;
            },
          }),
          h('span', {}, 'إجبارية'),
        ),
        h(
          'label',
          { class: 'sft-f sft-check' },
          h('input', {
            type: 'checkbox',
            checked: !!f.is_on,
            'data-fd-f': 'is_on',
            onchange: (e) => {
              st.form.is_on = e.target.checked;
            },
          }),
          h('span', {}, 'شغّالة'),
        ),
      ),
      h(
        'div',
        { class: 'sft-tpl-btns' },
        Button({ label: 'احفظ', attrs: { 'data-fd-save': '' }, onClick: save }),
        Button({
          label: 'إلغاء',
          attrs: { 'data-fd-cancel': '' },
          onClick: () => {
            st.form = null;
            st.err = '';
            draw();
          },
        }),
      ),
    );
  }

  function view() {
    if (!st.loaded && !st.loading) load();
    const can = S() ? S().can().money : false;
    const rows = st.rows || [];
    const body = st.loading && !st.loaded
      ? [U.InlineNote({ children: 'بنحمّل الخانات…' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        h(
          'div',
          { class: 'sft-tools' },
          can
            ? Button({
              label: 'خانة جديدة',
              attrs: { 'data-fd-new': '' },
              onClick: () => openForm(null),
            })
            : null,
          h('span', { class: 'sft-count', 'data-fd-count': '' }, K.say(rows.length, FIELDS)),
        ),
        st.form ? formView() : null,
        h(
          'section',
          { class: 'sfd-lang', 'data-fd-list': '' },
          ...(rows.length
            ? rows.map((row) =>
              h(
                'div',
                { class: 'sft-row', 'data-fd-row': row.id },
                h(
                  'div',
                  {},
                  h('strong', { 'data-fd-label': row.id }, row.label_ar || row.label_en || row.id),
                  h(
                    'div',
                    { class: 'sfd-said' },
                    `${KIND_SAID[row.kind] || row.kind} · ${PRICE_SAID[(row.price || {}).kind] || 'من غير سعر'}${
                      row.required ? ' · إجبارية' : ''
                    }`,
                  ),
                  h(
                    'span',
                    { class: 'sfd-said', 'data-fd-shown': row.id },
                    `${row.shown ? 'هتبان على ' + K.say(row.shown, PRODUCTS) : 'مش بتبان على أي منتج'}${
                      row.is_on ? '' : ' · مقفولة'
                    }`,
                  ),
                ),
                h(
                  'div',
                  { class: 'sft-tpl-btns' },
                  can
                    ? Button({ label: 'افتحها', attrs: { 'data-fd-open': row.id }, onClick: () => openForm(row) })
                    : null,
                  can && row.is_on
                    ? Button({ label: 'اقفلها', attrs: { 'data-fd-close': row.id }, onClick: () => closeOne(row) })
                    : null,
                ),
              )
            )
            : [U.InlineNote({ children: 'مفيش خانات لسه — أول واحدة من «خانة جديدة».' })]),
        ),
        h(
          'div',
          { class: 'sfd-bar' },
          h(
            'span',
            { class: 'sfd-said', 'data-fd-said': '' },
            st.said || 'الخانة اللي عليها أوردرات بتتقفل ومابتتمسحش',
          ),
        ),
      ];
    return [
      K.PageHead('خانات التخصيص', 'الاسم والحدود والسعر، وعلى كام منتج هتبان — من غير ما تحفظ عشان تعرف'),
      ...body,
    ];
  }

  window.IBStoreFields = { state: st, load, view };
})();
