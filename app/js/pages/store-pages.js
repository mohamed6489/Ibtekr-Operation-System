// «الصفحات» — every page and article the shop has (brief-SF-023-v1 §2): the home, the pages, the articles, each with its
// two addresses and its state (منشورة · مسودة · ناقصة ترجمة). The number is the document's key and never changes; the
// address is what a visitor reads and may change (the old one keeps a 301).
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = { rows: null, loading: false, loaded: false, err: '', q: '', kind: 'all', copied: '' };

  const STATE = { published: 'منشورة', draft: 'مسودة', missing: 'ناقصة ترجمة' };
  const open = (no) => {
    try {
      history.replaceState(null, '', '#shop-text-page-' + no);
    } catch (e) { /* sandbox */ }
    draw();
  };
  const copy = async (path) => {
    try {
      await navigator.clipboard.writeText(path);
      st.copied = path;
    } catch (e) {
      st.copied = '';
    }
    draw();
  };

  async function load() {
    st.loading = true;
    const r = await S().pagesList();
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح الصفحات' : 'مقدرناش نجيب الصفحات — جرّب تاني';
      draw();
      return;
    }
    st.rows = Array.isArray(r.data) ? r.data : [];
    st.err = '';
    draw();
  }

  /** The rows on the screen: the search over both titles and the address, and the kind. */
  const shown = () =>
    (st.rows || []).filter((row) => {
      if (st.kind !== 'all' && (row.kind || 'page') !== st.kind) return false;
      const q = st.q.trim().toLowerCase();
      if (!q) return true;
      return String(row.path || '').toLowerCase().includes(q) || String(row.title_en || '').toLowerCase().includes(q) ||
        String(row.title_ar || '').includes(st.q.trim());
    });

  const countSaid = (n) => (n === 1 ? 'صفحة واحدة' : `${K.n0(n)} صفحة`);

  function view() {
    if (!st.loaded && !st.loading) load();
    const can = S() ? S().can().edit : false;
    const rows = shown();
    const body = st.loading && !st.loaded
      ? [U.InlineNote({ children: 'بنحمّل الصفحات…' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        h(
          'div',
          { class: 'sft-tools' },
          h('input', {
            class: 'sft-q',
            'data-pages-q': '',
            placeholder: 'دوّر بالعنوان أو باللينك…',
            value: st.q,
            oninput: (e) => {
              st.q = e.target.value;
              draw();
            },
          }),
          K.MainTabs({
            items: [{ id: 'all', label: 'الكل' }, { id: 'page', label: 'صفحات' }, { id: 'post', label: 'مقالات' }],
            active: st.kind,
            label: 'نوع الصفحة',
            onChange: (id) => {
              st.kind = id;
              draw();
            },
          }),
          Button({
            type: 'primary',
            label: 'صفحة جديدة',
            disabled: !can,
            attrs: { 'data-page-new': '' },
            onClick: () => open('new'),
          }),
        ),
        h(
          'section',
          { class: 'sfd-lang', 'data-pages-list': '' },
          ...(rows.length
            ? rows.map((row) =>
              h(
                'div',
                { class: 'sft-row', 'data-page-row': String(row.no) },
                h(
                  'div',
                  { class: 'sft-words' },
                  h('strong', { 'data-page-title': String(row.no) }, row.title_ar || row.title_en || '(بلا عنوان)'),
                  h('div', { class: 'sft-orig' }, `${row.path}${row.ar_path ? ' · ' + row.ar_path : ''}`),
                  h('span', { class: 'sfd-said', 'data-page-state': String(row.no) }, STATE[row.state] || row.state),
                ),
                Button({
                  label: 'انسخ اللينك',
                  attrs: { 'data-page-copy': String(row.no) },
                  onClick: () => copy(row.path),
                }),
                Button({
                  label: 'افتح',
                  disabled: !can,
                  attrs: { 'data-page-open': String(row.no) },
                  onClick: () => open(row.no),
                }),
              )
            )
            : [U.InlineNote({ children: st.q || st.kind !== 'all' ? 'مفيش صفحة بالبحث ده' : 'مفيش صفحات لسه' })]),
        ),
        h(
          'div',
          { class: 'sfd-bar' },
          h('span', { class: 'sft-count', 'data-pages-count': '' }, countSaid(rows.length)),
          h(
            'span',
            { class: 'sfd-said', 'data-pages-copied': '' },
            st.copied ? 'اتنسخ: ' + st.copied : 'اللينك اللي بيتنسخ هو عنوان الصفحة',
          ),
        ),
      ];
    return [K.PageHead('الصفحات', 'الهوم والصفحات والمقالات — رقم ثابت، عنوان بيتغيّر، وحالة'), ...body];
  }

  window.IBStorePages = { state: st, load, view, shown };
})();
