// «الصور» — the shop's picture library (brief-SF-026-v1 §4): what we have, where each one is used, and the two names that
// stand for it. The rows are `shop_media` — one row per path, and the path carries the picture's own fingerprint, so the
// same picture twice is one row. The alt is saved in place (no draft/publish: a name is not a design decision), and a
// picture that is used somewhere is never deleted — that is the server's rule, and this screen says it before you try.
// «مش مستعملة» and «خفّف القديم» wait for their server side (SF-026 §7): the screen says so rather than showing a button
// that would do nothing.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const M = () => window.IBMediaPath;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = { rows: null, loading: false, loaded: false, err: '', q: '', busy: '', savedAt: '', alt: {} };

  const sizeSaid = (bytes) => {
    const one = Number(bytes) || 0;
    if (one >= 1024 * 1024) return (one / (1024 * 1024)).toFixed(1) + ' ميجا';
    if (one >= 1024) return Math.round(one / 1024) + ' كيلو';
    return one + ' بايت';
  };
  const setOf = (row) => (M() && row ? M().setOf([row]) : '');

  async function load() {
    st.loading = true;
    const r = await S().mediaRows({ q: st.q.trim() || undefined, limit: 120 });
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح الصور' : 'مقدرناش نجيب الصور — جرّب تاني';
      draw();
      return;
    }
    st.rows = Array.isArray(r.data) ? r.data : [];
    st.err = '';
    draw();
  }

  /** The alt of one row, saved where it is: the row keeps every other column, and the name is all that changes. */
  async function saveAlt(row) {
    const alt = st.alt[row.path] || { alt_ar: row.alt_ar, alt_en: row.alt_en };
    st.busy = row.path;
    draw();
    const r = await S().mediaSave({
      path: row.path,
      url: row.url,
      kind: row.kind,
      alt_ar: alt.alt_ar || null,
      alt_en: alt.alt_en || null,
      bytes: row.bytes,
      w: row.w,
      h: row.h,
      set_name: row.set_name,
    });
    st.busy = '';
    if (r.ok) {
      row.alt_ar = alt.alt_ar || null;
      row.alt_en = alt.alt_en || null;
      st.savedAt = row.path;
    } else st.err = r.reason === 'forbidden' ? 'مش مسموحلك تعدّل الاسم' : 'مقدرناش نحفظ الاسم — جرّب تاني';
    draw();
  }

  const altOf = (row) => st.alt[row.path] || { alt_ar: row.alt_ar || '', alt_en: row.alt_en || '' };
  const setAlt = (row, lang, value) => {
    st.alt[row.path] = { ...altOf(row), [lang]: value };
    st.savedAt = '';
  };

  const countSaid = (shown) => {
    const all = (st.rows || []).length;
    const shownSaid = shown === all ? `كل ${K.n0(all)} صورة` : `بيبان ${K.n0(shown)} من ${K.n0(all)} صورة`;
    return shownSaid + ' · ' + (all ? 'المسار هو المفتاح، ونفس الصورة مرتين = صورة واحدة' : 'مفيش صور لسه');
  };

  function view() {
    if (!st.loaded && !st.loading) load();
    const can = S() ? S().can().edit : false;
    const rows = (st.rows || []).filter((row) => {
      const q = st.q.trim().toLowerCase();
      if (!q) return true;
      return String(row.path).toLowerCase().includes(q) || String(row.alt_ar || '').includes(st.q.trim()) ||
        String(row.alt_en || '').toLowerCase().includes(q);
    });
    const body = st.loading && !st.loaded
      ? [U.InlineNote({ children: 'بنحمّل الصور…' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        h(
          'div',
          { class: 'sft-tools' },
          h('input', {
            class: 'sft-q',
            'data-media-q': '',
            placeholder: 'دوّر بالمسار أو بالاسم…',
            value: st.q,
            oninput: (e) => {
              st.q = e.target.value;
              draw();
            },
          }),
        ),
        h(
          'section',
          { class: 'sfd-lang', 'data-media-list': '' },
          ...(rows.length
            ? rows.map((row) =>
              h(
                'div',
                { class: 'sft-row' + (st.savedAt === row.path ? ' changed' : ''), 'data-media-row': row.path },
                h('img', { src: row.url, alt: row.alt_ar || row.alt_en || '', width: 96, height: 72, loading: 'lazy' }),
                h('code', { class: 'sft-key' }, row.path),
                h(
                  'div',
                  { class: 'sft-words' },
                  h(
                    'div',
                    { class: 'sft-orig' },
                    `${sizeSaid(row.bytes)}${row.w && row.h ? ' · ' + row.w + '×' + row.h : ''}${
                      setOf(row) ? ' · مقاساته: ' + setOf(row) : ''
                    }`,
                  ),
                  h(
                    'label',
                    { class: 'sfd-row' },
                    h('span', {}, 'الاسم بالعربي'),
                    h('input', {
                      'data-media-alt-ar': row.path,
                      value: altOf(row).alt_ar,
                      oninput: (e) => setAlt(row, 'alt_ar', e.target.value),
                    }),
                  ),
                  h(
                    'label',
                    { class: 'sfd-row' },
                    h('span', {}, 'الاسم بالإنجليزي'),
                    h('input', {
                      'data-media-alt-en': row.path,
                      value: altOf(row).alt_en,
                      oninput: (e) => setAlt(row, 'alt_en', e.target.value),
                    }),
                  ),
                ),
                Button({
                  label: st.busy === row.path ? 'بيتحفظ…' : 'احفظ الاسم',
                  disabled: !can || !!st.busy,
                  attrs: { 'data-media-save': row.path },
                  onClick: () => saveAlt(row),
                }),
              )
            )
            : [
              U.InlineNote({ children: st.q ? 'مفيش صورة بالبحث ده' : 'مفيش صور لسه — أول صورة تترفع من صفحة المنتج' }),
            ]),
        ),
        h(
          'div',
          { class: 'sfd-bar' },
          h('span', { class: 'sfd-said', 'data-media-said': '' }, st.savedAt ? 'الاسم اتحفظ' : 'الاسم بيتحفظ في مكانه'),
          h('span', { class: 'sft-count', 'data-media-count': '' }, countSaid(rows.length)),
        ),
        h(
          'p',
          { class: 'sfd-note' },
          'صورة مستعملة ممنوعة من المسح. «مش مستعملة» و«خفّف القديم» لسه مالهومش سيرفر (SF-026 §7) — مفيش زرار بيعمل حاجة ولا حاجة.',
        ),
      ];
    return [K.PageHead('الصور', 'كل صورة عندنا: مسارها ومقاساتها والاسم اللي بيقف مكانها'), ...body];
  }

  window.IBStorePicture = { state: st, load, view, sizeSaid, setOf };
})();
