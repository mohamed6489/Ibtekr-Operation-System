// «النصوص» — every word the shop says (brief-SF-038-v1 §4). The list comes from storefront/words/ (508 keys, generated
// into store-words-list.js), and the panel stores **only the words that were changed**: { en|ar: { list: [{key,text}] } }.
// So a word the owner never touched follows the code when the code changes, and «رجّع الأصلي» is deleting the row.
// A text that lost a variable the original has, or invented one, is refused by the server with its key — the same rule the
// panel shows before saving.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = {
    live: null,
    draft: null,
    version: 0,
    loading: false,
    loaded: false,
    err: '',
    bad: null,
    savedAt: '',
    busy: false,
    q: '',
    lang: 'ar',
    only: 'all',
  };

  const base = () => (window.IBStoreWords || []);
  const listOf = (lang) => {
    st.draft = st.draft || { both: {}, en: {}, ar: {} };
    st.draft[lang] = st.draft[lang] || {};
    if (!Array.isArray(st.draft[lang].list)) st.draft[lang].list = [];
    return st.draft[lang].list;
  };
  const changedOf = (lang) => new Map(listOf(lang).map((r) => [r.key, r.text]));
  const textOf = (row, lang) => {
    const m = changedOf(lang);
    return m.has(row.key) ? m.get(row.key) : row[lang];
  };
  const setText = (row, lang, text) => {
    const list = listOf(lang);
    const at = list.findIndex((r) => r.key === row.key);
    if (text === row[lang]) { if (at >= 0) list.splice(at, 1); }
    // back to the code's own word: the row goes
    else if (at >= 0) list[at].text = text;
    else list.push({ key: row.key, text });
    st.savedAt = '';
  };
  const isChanged = (row, lang) => changedOf(lang).has(row.key);
  const varsOf = (text) => Array.from(new Set([...String(text).matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]))).sort();

  /** The rows on the screen: the search, and «المتغيّر بس» when it is on. */
  function shown() {
    const q = st.q.trim().toLowerCase();
    return base().filter((row) => {
      if (st.only === 'changed' && !isChanged(row, st.lang)) return false;
      if (!q) return true;
      return row.key.toLowerCase().includes(q) || String(row.en).toLowerCase().includes(q) ||
        String(row.ar).includes(st.q.trim());
    }).slice(0, 200);
  }

  async function load() {
    st.loading = true;
    const r = await S().doc('texts', '');
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح النصوص' : 'مقدرناش نجيب النصوص — جرّب تاني';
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
  const clock = () => {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };
  async function save() {
    st.busy = true;
    draw();
    const r = await S().save('texts', '', st.draft, st.version);
    st.busy = false;
    if (r.ok) {
      st.version = Number(r.data.version);
      st.bad = null;
      st.savedAt = clock();
    } else if (r.reason === 'invalid') st.bad = r.bad;
    else if (r.reason === 'stale') st.err = 'حد تاني حفظ قبلك — حمّل النصوص تاني.';
    else st.err = 'مقدرناش نحفظ — جرّب تاني';
    draw();
  }
  async function publish() {
    st.busy = true;
    draw();
    const r = await S().publish('texts', '', st.version, '');
    st.busy = false;
    if (r.ok) {
      st.version = Number(r.data.version);
      st.live = JSON.parse(JSON.stringify(st.draft));
      st.savedAt = '';
      st.bad = null;
    } else if (r.reason === 'invalid') st.bad = r.bad;
    else if (r.reason === 'stale') st.err = 'حد تاني نشر قبلك — حمّل النصوص تاني.';
    else st.err = 'مقدرناش ننشر — جرّب تاني';
    draw();
  }

  /** The count as a sentence, like the overview's orders: what is on the screen, and how many words were changed. */
  function countSaid(shownNow) {
    const changed = listOf(st.lang).length;
    const changedSaid = changed === 0
      ? 'مفيش كلمة متغيّرة'
      : changed === 1
      ? 'كلمة واحدة متغيّرة'
      : `${K.n0(changed)} كلمة متغيّرة`;
    const shownSaid = shownNow === base().length
      ? `كل ${K.n0(base().length)} كلمة`
      : `بيبان ${K.n0(shownNow)} من ${K.n0(base().length)}`;
    return `${shownSaid} · ${changedSaid}`;
  }

  function view() {
    if (!st.loaded && !st.loading) load();
    const can = S() ? S().can().edit : false;
    const rows = shown();
    const body = st.loading && !st.loaded
      ? [U.InlineNote({ children: 'بنحمّل النصوص…' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        st.bad ? U.InlineNote({ tone: 'danger', children: st.bad.path + ' — ' + st.bad.why }) : null,
        h(
          'div',
          { class: 'sft-tools' },
          h('input', {
            class: 'sft-q',
            'data-texts-q': '',
            placeholder: 'دوّر في الكلام…',
            value: st.q,
            oninput: (e) => {
              st.q = e.target.value;
              draw();
            },
          }),
          K.MainTabs({
            items: [{ id: 'ar', label: 'عربي' }, { id: 'en', label: 'إنجليزي' }],
            active: st.lang,
            label: 'لغة النص',
            onChange: (id) => {
              st.lang = id;
              draw();
            },
          }),
          Button({
            label: st.only === 'changed' ? 'المتغيّر بس ✓' : 'المتغيّر بس',
            attrs: { 'data-texts-only': '' },
            onClick: () => {
              st.only = st.only === 'changed' ? 'all' : 'changed';
              draw();
            },
          }),
        ),
        h(
          'section',
          { class: 'sfd-lang', 'data-texts-list': st.lang },
          ...rows.map((row) =>
            h(
              'div',
              { class: 'sft-row' + (isChanged(row, st.lang) ? ' changed' : ''), 'data-text-row': row.key },
              h('code', { class: 'sft-key' }, row.key),
              h(
                'div',
                { class: 'sft-words' },
                h('div', { class: 'sft-orig' }, 'الأصلي: ' + String(row[st.lang] || '—')),
                h('textarea', {
                  'data-text-box': row.key,
                  rows: 2,
                  oninput: (e) => {
                    setText(row, st.lang, e.target.value);
                    st.changedNow = true;
                  },
                }, textOf(row, st.lang)),
              ),
              isChanged(row, st.lang)
                ? Button({
                  label: 'رجّع الأصلي',
                  attrs: { 'data-text-restore': row.key },
                  onClick: () => {
                    setText(row, st.lang, row[st.lang]);
                    draw();
                  },
                })
                : null,
            )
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
          h('span', { class: 'sft-count', 'data-texts-count': '' }, countSaid(rows.length)),
        ),
        h(
          'p',
          { class: 'sfd-note' },
          'بيتخزن اللي اتغيّر بس. كلمة رجعت لأصلها بتتشال من المتخزن، وبتتبع الكود تاني لو الكود اتغيّر.',
        ),
      ];
    return [K.PageHead('النصوص', 'كل كلمة على الموقع — بالعربي والإنجليزي، والأصلي جنبها'), ...body];
  }

  window.IBStoreTexts = { state: st, load, view, varsOf };
})();
