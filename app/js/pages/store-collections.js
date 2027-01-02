// «المجموعات» — the shop's own collections (brief-SF-039-v1 §2 · 39.1): a rule or a hand-picked list, its two addresses,
// and its products **counted live** from the same function that fills it, so the number on this screen is the number on the
// page. Switching one off takes it out of the menus and off the site; the collection itself stays.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = { rows: null, loading: false, loaded: false, err: '', q: '', said: '' };

  async function load() {
    st.loading = true;
    const r = await S().collectionsRows();
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح المجموعات' : 'مقدرناش نجيب المجموعات — جرّب تاني';
      draw();
      return;
    }
    st.rows = Array.isArray(r.data) ? r.data : [];
    st.err = '';
    draw();
  }

  const shown = () =>
    (st.rows || []).filter((row) => {
      const q = st.q.trim().toLowerCase();
      if (!q) return true;
      return String(row.name_ar || '').includes(st.q.trim()) || String(row.name_en || '').toLowerCase().includes(q) ||
        String(row.slug_en || '').toLowerCase().includes(q);
    });

  const pathOf = (row, lang) =>
    (lang === 'ar' ? '/ar' : '') + '/collection/' +
    (lang === 'ar' ? row.slug_ar : row.slug_en) + '/';
  const countSaid = (n) => (n === 0 ? 'مفيش منتجات' : n === 1 ? 'منتج واحد' : `${K.n0(n)} منتج`);

  async function toggle(row) {
    const r = await S().collectionOn(row.id, !row.is_on);
    if (!r.ok) {
      st.err = 'مقدرناش نغيّرها — جرّب تاني';
      draw();
      return;
    }
    st.said = row.is_on ? 'اتقفلت — خرجت من القوايم والموقع' : 'اتفتحت — بقت في القوايم والموقع';
    await load();
  }

  function view() {
    if (!st.loaded && !st.loading) load();
    const can = S() ? S().can().edit : false;
    const rows = shown();
    const body = st.loading && !st.loaded
      ? [U.InlineNote({ children: 'بنحمّل المجموعات…' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        h(
          'div',
          { class: 'sft-tools' },
          h('input', {
            class: 'sft-q',
            'data-colls-q': '',
            placeholder: 'دوّر بالاسم أو باللينك…',
            value: st.q,
            oninput: (e) => {
              st.q = e.target.value;
              draw();
            },
          }),
          h(
            'span',
            { class: 'sft-count', 'data-colls-count': '' },
            rows.length === 1 ? 'مجموعة واحدة' : `${K.n0(rows.length)} مجموعة`,
          ),
        ),
        h(
          'section',
          { class: 'sfd-lang', 'data-colls-list': '' },
          ...(rows.length
            ? rows.map((row) =>
              h(
                'div',
                { class: 'sft-row', 'data-coll-row': String(row.id) },
                h(
                  'div',
                  {},
                  h('strong', { 'data-coll-name': String(row.id) }, row.name_ar || row.name_en || '(بلا اسم)'),
                  h('div', { class: 'sfd-said' }, `${pathOf(row, 'en')} · ${pathOf(row, 'ar')}`),
                  h(
                    'span',
                    { class: 'sfd-said', 'data-coll-count': String(row.id) },
                    `${countSaid(Number(row.count) || 0)} · ${row.kind === 'rule' ? 'بقاعدة' : 'بالإيد'}${
                      row.is_on ? '' : ' · مقفولة'
                    }`,
                  ),
                ),
                Button({
                  label: row.is_on ? 'اقفلها' : 'افتحها',
                  disabled: !can,
                  attrs: { 'data-coll-toggle': String(row.id) },
                  onClick: () => toggle(row),
                }),
              )
            )
            : [U.InlineNote({ children: 'مفيش مجموعات لسه — أول واحدة بتتعمل من قسم «المحتوى».' })]),
        ),
        h(
          'div',
          { class: 'sfd-bar' },
          h(
            'span',
            { class: 'sfd-said', 'data-colls-said': '' },
            st.said || 'العدد بيتحسب دلوقتي من نفس دالة المجموعة',
          ),
        ),
      ];
    return [
      K.PageHead('المجموعات', 'مجموعة بقاعدة بتتملى لوحدها، ومجموعة بالإيد — والعدد اللي هنا هو اللي على الصفحة'),
      ...body,
    ];
  }

  window.IBStoreCollections = { state: st, load, view };
})();
