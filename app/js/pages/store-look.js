// «الشكل» — the shop's look (brief-SF-038-v1 §2): eight colours, a corner, a badge. No free CSS box: the ten field kinds
// have no stylesheet among them, and the file the site loads is built from these eight by look-css.js.
// The contrast is measured **where the colour is set**, not on save: under every colour that is written on another, the
// number and what it needs, with the gold's pairs shown as a warning and not a refusal (they ship at 2.37 today).
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop, L = () => window.IBLookCss, D = () => window.IBDocShapes;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = {
    kind: 'look',
    live: null,
    draft: null,
    version: 0,
    shape: null,
    loading: false,
    loaded: false,
    err: '',
    bad: null,
    savedAt: '',
    busy: false,
  };

  const COLOURS = [
    ['brand_default', 'الأخضر الأساسي'],
    ['brand_hover', 'الأخضر عند اللمس'],
    ['action_default', 'لون الأزرار'],
    ['action_hover', 'لون الأزرار عند اللمس'],
    ['bg_base', 'خلفية الصفحة'],
    ['bg_tint', 'الخلفية الثانية'],
    ['text_primary', 'لون الكلام'],
    ['text_on_brand', 'الكلام فوق الأخضر'],
  ];
  const NAME = Object.fromEntries(COLOURS);
  const RADII = [['sharp', 'مربعة'], ['soft', 'خفيفة'], ['round', 'دايرة'], ['pill', 'كبسولة']];
  const BADGES = [['circle', 'دايرة'], ['rect', 'مستطيل'], ['none', 'من غير شارة']];

  /** The contrast lines under one colour: every pair it is part of, its number, and whether that number is short. */
  function contrastLines(key) {
    const look = st.draft || {};
    const pairs = (L() ? L().warnOf(look) : []).filter((p) => p.on === key || p.under === key);
    if (!pairs.length) return null;
    return h(
      'ul',
      { class: 'sfd-ratios', 'data-ratios-for': key },
      ...pairs.map((p) =>
        h(
          'li',
          {
            class: p.short ? (p.refuse ? 'short hard' : 'short warn') : 'ok',
            'data-ratio': p.on + '>' + p.under,
          },
          `${NAME[p.on] || p.on} على ${NAME[p.under] || p.under}: ${p.ratio} (المطلوب ${p.least})${
            p.short ? (p.refuse ? ' — قليل، مش هينشر' : ' — أقل من المطلوب، بيتحفظ وبس') : ''
          }`,
        )
      ),
    );
  }

  const set = (key, value) => {
    st.draft = st.draft || { both: {}, en: {}, ar: {} };
    st.draft.both = st.draft.both || {};
    if (value === '' || value == null) delete st.draft.both[key];
    else st.draft.both[key] = value;
    st.savedAt = '';
    draw();
  };

  function view() {
    if (!st.loaded && !st.loading) load();
    const can = S() ? S().can().edit : false;
    const body = st.loading && !st.loaded
      ? [U.InlineNote({ children: 'بنحمّل الشكل…' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        st.bad ? U.InlineNote({ tone: 'danger', children: st.bad.path + ' — ' + st.bad.why }) : null,
        h(
          'section',
          { class: 'sfd-lang' },
          h('h3', { class: 'sfd-h' }, 'الألوان'),
          ...COLOURS.map(([key, label]) =>
            h(
              'div',
              { class: 'sfd-colour' },
              h(
                'label',
                { class: 'sfd-row' },
                h('span', {}, label),
                h('input', {
                  type: 'color',
                  'data-field': key,
                  value: (st.draft && st.draft.both && st.draft.both[key]) || '#000000',
                  oninput: (e) => set(key, e.target.value),
                }),
              ),
              contrastLines(key),
            )
          ),
        ),
        h(
          'section',
          { class: 'sfd-lang' },
          h('h3', { class: 'sfd-h' }, 'الشكل'),
          h(
            'label',
            { class: 'sfd-row' },
            h('span', {}, 'استدارة الزراير'),
            h(
              'select',
              { 'data-field': 'radius', onchange: (e) => set('radius', e.target.value) },
              ...RADII.map(([v, t]) =>
                h('option', { value: v, selected: (st.draft && st.draft.both && st.draft.both.radius) === v }, t)
              ),
            ),
          ),
          h(
            'label',
            { class: 'sfd-row' },
            h('span', {}, 'الشارة'),
            h(
              'select',
              { 'data-field': 'badge', onchange: (e) => set('badge', e.target.value) },
              ...BADGES.map(([v, t]) =>
                h('option', { value: v, selected: (st.draft && st.draft.both && st.draft.both.badge) === v }, t)
              ),
            ),
          ),
        ),
        h(
          'div',
          { class: 'sfd-bar' },
          Button({
            type: 'primary',
            label: 'احفظ كمسودة',
            disabled: !can || st.busy,
            attrs: { 'data-doc-save': '' },
            onClick: save,
          }),
          Button({ label: 'شوفها', attrs: { 'data-doc-look': '' }, onClick: look }),
          Button({
            type: 'primary',
            label: 'انشر',
            disabled: !can || st.busy,
            attrs: { 'data-doc-publish': '' },
            onClick: publish,
          }),
          h(
            'span',
            { class: 'sfd-said', 'data-doc-said': '' },
            st.busy ? 'بيتحفظ…' : st.savedAt ? 'محفوظ كمسودة ' + st.savedAt : 'المنشور هو اللي على الموقع',
          ),
        ),
        h(
          'p',
          { class: 'sfd-note' },
          'الملف اللي الموقع بيحمّله اسمه بصمة محتواه: المظهر القديم بيفضل شغّال لحد ما الكاش كله يتجدد.',
        ),
      ];
    return [K.PageHead('الشكل', 'ألوان الموقع واستدارة الزراير والشارة — من غير أي كود'), ...body];
  }

  async function load() {
    st.loading = true;
    const r = await S().doc('look', '');
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح الشكل' : 'مقدرناش نجيب الشكل — جرّب تاني';
      draw();
      return;
    }
    const d = r.data || {};
    const copy = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
    st.live = copy(d.live);
    st.draft = copy(d.draft || d.live) || { both: {}, en: {}, ar: {} };
    st.version = Number(d.version) || 0;
    st.err = '';
    draw();
  }

  async function save() {
    st.busy = true;
    draw();
    const r = await S().save('look', '', st.draft, st.version);
    st.busy = false;
    if (r.ok) {
      st.version = Number(r.data.version);
      st.bad = null;
      st.savedAt = K.clock ? K.clock(new Date()) : '';
    } else if (r.reason === 'invalid') st.bad = r.bad;
    else if (r.reason === 'stale') st.err = 'حد تاني حفظ قبلك — حمّل الشكل تاني.';
    else st.err = 'مقدرناش نحفظ — جرّب تاني';
    draw();
  }

  async function publish() {
    st.busy = true;
    draw();
    const r = await S().publish('look', '', st.version, '');
    st.busy = false;
    if (r.ok) {
      st.version = Number(r.data.version);
      st.live = JSON.parse(JSON.stringify(st.draft));
      st.savedAt = '';
      st.bad = null;
    } else if (r.reason === 'invalid') st.bad = r.bad;
    else if (r.reason === 'stale') st.err = 'حد تاني نشر قبلك — حمّل الشكل تاني.';
    else st.err = 'مقدرناش ننشر — جرّب تاني';
    draw();
  }

  async function look() {
    const r = await S().previewOpen();
    if (!r.ok || !r.data) return;
    const base = String(window.IBSITE || 'https://ibtekr.club').replace(/\/+$/, '');
    try {
      window.open(base + '/_sf/look-draft.css?preview=' + encodeURIComponent(r.data.token), '_blank', 'noopener');
    } catch (e) { /* a popup the browser refused */ }
  }

  window.IBStoreLook = { state: st, load, view };
})();
