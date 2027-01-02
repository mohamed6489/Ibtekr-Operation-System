// One document of the store panel (brief-SF-022-v1 §5): the form drawn from the shape, the draft, the difference
// between it and what is published, «شوفها», «انشر», and the history. The same screen serves every kind — the shape is
// the only thing that changes, and it comes from IBDocShapes (store-lib-doc-shapes.js), the same bytes the database's
// shop_doc_ok reads. Nothing here decides whether a value is right: it asks the shape, and the server asks it again.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop, D = () => window.IBDocShapes;
  const LABEL = {
    required: 'مطلوب',
    'too-long': 'أطول من الحد',
    'too-short': 'أقصر من الحد',
    'not-text': 'نص مطلوب',
    'not-a-number': 'رقم مطلوب',
    'too-big': 'أكبر من الحد',
    'too-small': 'أصغر من الحد',
    'not-a-bool': 'اختيار مطلوب',
    'not-a-choice': 'اختيار من القايمة',
    'not-a-list': 'قايمة مطلوبة',
    'too-many': 'أكتر من الحد',
    'too-few': 'أقل من الحد',
    'not-a-color': 'لون بصيغة #rrggbb',
    'not-a-link': 'لينك من الموقع أو https',
    'unknown': 'خانة مش في الشكل',
    'not-an-object': 'شكل غلط',
    'not-a-product': 'منتج مش رقم',
    'unknown-kind': 'نوع مش معروف',
  };
  const say = (bad) => (bad ? `${bad.path} — ${LABEL[bad.why] || bad.why}` : '');

  const state = (kind) => ({
    kind,
    key: '',
    live: null,
    draft: null,
    version: 0,
    shape: null,
    history: null,
    loading: false,
    loaded: false,
    err: '',
    bad: null,
    savedAt: '',
    busy: false,
  });

  /** The form: the shape's fields of one language, plus the shared ones, each drawn by its own type. */
  function fields(st, lang, onEdit) {
    const shape = st.shape || {};
    // «مشترك» holds the fields both languages share; a language holds only its own — never the shared ones twice
    const spec = shape[lang] || {};
    const val = ((st.draft || {})[lang]) || {};
    return Object.keys(spec).map((key) => {
      const one = spec[key];
      const v = val[key];
      const common = { 'data-field': key, 'aria-label': one.label || key };
      const set = (x) => onEdit(lang, key, x);
      if (one.t === 'bool') {
        return h(
          'label',
          { class: 'sfd-row' },
          h('input', Object.assign({ type: 'checkbox', checked: !!v, onchange: (e) => set(e.target.checked) }, common)),
          h('span', {}, one.label || key),
        );
      }
      if (one.t === 'rich') {
        return h(
          'label',
          { class: 'sfd-row' },
          h('span', {}, one.label || key),
          h(
            'textarea',
            Object.assign({ rows: 4, value: v == null ? '' : String(v), oninput: (e) => set(e.target.value) }, common),
          ),
        );
      }
      if (one.t === 'choice') {
        return h(
          'label',
          { class: 'sfd-row' },
          h('span', {}, one.label || key),
          h(
            'select',
            Object.assign({ onchange: (e) => set(e.target.value) }, common),
            h('option', { value: '' }, '—'),
            (one.of || []).map((x) => h('option', { value: x, selected: v === x }, x)),
          ),
        );
      }
      return h(
        'label',
        { class: 'sfd-row' },
        h('span', {}, one.label || key),
        h(
          'input',
          Object.assign({
            type: one.t === 'number' ? 'number' : 'text',
            value: v == null ? '' : String(v),
            oninput: (e) => set(one.t === 'number' ? Number(e.target.value) : e.target.value),
          }, common),
        ),
      );
    });
  }

  /** What changed since the published one: the field names, in the panel's words, never the values. */
  function diffOf(st) {
    const shape = st.shape || {};
    const names = new Set();
    ['both', 'en', 'ar'].forEach((lang) => {
      const spec = Object.assign({}, shape.both || {}, shape[lang] || {});
      Object.keys(spec).forEach((key) => {
        const a = ((st.live || {})[lang] || {})[key];
        const b = ((st.draft || {})[lang] || {})[key];
        if (JSON.stringify(a) !== JSON.stringify(b)) names.add(spec[key].label || key);
      });
    });
    return Array.from(names);
  }

  function screen(cfg, st, draw) {
    const kind = cfg.kind;
    const edit = cfg.can();
    const set = (lang, key, value) => {
      st.draft = st.draft || D().blank();
      st.draft[lang] = st.draft[lang] || {};
      if (value === '' || value == null) delete st.draft[lang][key];
      else st.draft[lang][key] = value;
      st.savedAt = '';
      draw();
    };
    const shape = st.shape || {};
    const both = Object.keys(shape.both || {}).length;
    const tabs = ['both', 'ar', 'en'].filter((l) => l === 'both' ? both : Object.keys(shape[l] || {}).length);
    return [
      K.PageHead(cfg.title, cfg.note),
      st.err ? U.InlineNote({ tone: 'danger', children: st.err }) : null,
      st.loading && !st.loaded ? U.InlineNote({ children: 'بنحمّل المستند…' }) : null,
      // سطر بيخص الشاشة كلها (مش المعاينة): بيتحط فوق الحقول وفي كل حالة — فاضي أو مليان
      cfg.lead ? cfg.lead(st) : null,
      st.bad ? U.InlineNote({ tone: 'danger', children: say(st.bad) }) : null,
      ...tabs.map((lang) =>
        h(
          'section',
          { class: 'sfd-lang', 'data-lang': lang },
          h('h3', { class: 'sfd-h' }, lang === 'both' ? 'مشترك' : lang === 'ar' ? 'عربي' : 'إنجليزي'),
          ...fields(st, lang, set),
        )
      ),
      // معاينة (اختيارية): الشاشة اللي ليها مخرج بصري بتحطه هنا — بين الحقول والنشر
      cfg.preview ? cfg.preview(st, draw) : null,
      h(
        'div',
        { class: 'sfd-bar' },
        // دهبي واحد في الشاشة، وللحاجة اللي ليها أثر: النشر. الحفظ مسودة متكرر وبيترجع عنه، فستاندر.
        Button({
          label: 'احفظ كمسودة',
          disabled: !edit || st.busy,
          attrs: { 'data-doc-save': '' },
          onClick: () => cfg.save(st, draw),
        }),
        Button({ label: 'شوفها', attrs: { 'data-doc-look': '' }, onClick: () => cfg.look(st) }),
        Button({
          type: 'primary',
          label: 'انشر',
          disabled: !edit || st.busy,
          attrs: { 'data-doc-publish': '' },
          onClick: () => cfg.publish(st, draw),
        }),
        h(
          'span',
          { class: 'sfd-said', 'data-doc-said': '' },
          st.busy
            ? 'بيتحفظ…'
            : st.savedAt
            ? 'محفوظ كمسودة ' + st.savedAt
            : (diffOf(st).length ? 'فيه تعديل لسه منتشرش' : 'المنشور هو اللي على الموقع'),
        ),
      ),
      // the line is always there: with the change, or saying there is none — a line that appears and disappears is a line
      // the member has to hunt for, and the tour that teaches it has nothing to ring before the first edit
      h(
        'p',
        { class: 'sfd-diff' + (diffOf(st).length ? '' : ' none'), 'data-doc-diff': '' },
        diffOf(st).length
          ? 'اللي هيتغير: ' + diffOf(st).join(' · ')
          : 'مفيش تغيير لسه — اللي على الموقع هو اللي في الفورم',
      ),
      h('p', { class: 'sfd-note' }, 'بيبان لكل الزوار في خمس دقايق بالكتير بعد النشر.'),
    ];
  }

  /** The state of one document and the four things a member does to it. */
  function make(cfg) {
    const st = state(cfg.kind);
    const draw = () => {
      if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
    };
    const load = async () => {
      st.loading = true;
      const r = await S().doc(cfg.kind, cfg.key || '');
      st.loading = false;
      st.loaded = true;
      if (!r.ok) {
        st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح المستند ده' : 'مقدرناش نجيب المستند — جرّب تاني';
        draw();
        return;
      }
      const d = r.data || {};
      // a copy, not the answer's own object: the draft is edited in place, and sharing it with `live` would make every
      // edit look published (the browser run caught exactly that)
      const copy = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
      st.live = copy(d.live);
      st.draft = copy(d.draft || d.live) || D().blank();
      st.version = Number(d.version) || 0;
      st.shape = d.shape || (D().SHAPES[cfg.kind] || {}).shape || null;
      st.err = '';
      const hist = await S().historyOf(cfg.kind, cfg.key || '');
      st.history = hist.ok ? (hist.data || []) : [];
      draw();
    };
    const save = async (s, redraw) => {
      s.busy = true;
      redraw(); // the bar says «بيتحفظ…» while the answer is on its way
      const r = await S().save(cfg.kind, cfg.key || '', s.draft, s.version);
      s.busy = false;
      if (r.ok) {
        s.version = Number(r.data.version);
        s.bad = null;
        s.savedAt = K.clock ? K.clock(new Date()) : '';
      } else if (r.reason === 'invalid') s.bad = r.bad;
      else if (r.reason === 'stale') s.err = 'حد تاني حفظ قبلك — «هات نسخته» من التاريخ.';
      else s.err = 'مقدرناش نحفظ — جرّب تاني';
      redraw();
    };
    const publish = async (s, redraw) => {
      s.busy = true;
      redraw();
      const r = await S().publish(cfg.kind, cfg.key || '', s.version, '');
      s.busy = false;
      // the published copy is a copy too: sharing it with the working draft would hide the next change
      if (r.ok) {
        s.version = Number(r.data.version);
        s.live = JSON.parse(JSON.stringify(s.draft));
        s.savedAt = '';
        s.bad = null;
      } else if (r.reason === 'stale') s.err = 'حد تاني نشر قبلك — حمّل المستند تاني.';
      else if (r.reason === 'nothing') s.err = 'مفيش مسودة تنشر.';
      else if (r.reason === 'invalid') s.bad = r.bad;
      else s.err = 'مقدرناش ننشر — جرّب تاني';
      redraw();
    };
    const look = async (s) => {
      const r = await S().previewOpen();
      if (!r.ok || !r.data || !r.data.token) return;
      const base = String(cfg.site || '').replace(/\/+$/, '');
      try {
        window.open(base + '/?preview=' + encodeURIComponent(r.data.token), '_blank', 'noopener');
      } catch (e) { /* a popup the browser refused */ }
    };
    return { st, load, draw, save, publish, look };
  }

  window.IBStoreDoc = { make, screen, diffOf, say, state };
})();
