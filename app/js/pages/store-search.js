// «البحث» — الكلام المرادف، والنتايج المثبّتة، والأقسام الأشهر (brief-SF-030 §3).
// الكلمة في مجموعة واحدة بس، والنتيجة المثبّتة لمنتج مخفي أو ممسوح بتتساب — والشاشة بتقول كده للتاجر.
(function () {
  'use strict';
  const { h } = window.IBUI;
  const st = {
    groups: [],
    pins: { en: [], ar: [] },
    popular: { en: [], ar: [] },
    lang: 'ar',
    try: '',
    tryOut: '',
    saved: '',
    busy: false,
    loaded: false,
  };

  /** القراية: مستند `search` المنشور. أول فتحة بس. */
  async function load() {
    if (st.loaded) return st;
    try {
      fromDoc(await window.IBShop.doc('search', ''));
      st.loaded = true;
    } catch (e) {
      st.saved = 'البحث ماجاش: ' + ((e && e.message) || 'خطأ');
    }
    return st;
  }

  const fromDoc = (doc) => {
    const d = doc || {};
    st.groups = ((d.both && d.both.groups) || []).map((g) => ({
      words: (g.words || []).map((w) => w.word || w).filter(Boolean),
    }));
    for (const lg of ['en', 'ar']) {
      st.pins[lg] = ((d[lg] && d[lg].pins) || []).map((p) => ({
        words: p.words || '',
        ids: p.ids || '',
        gone: p.gone || 0,
      }));
      st.popular[lg] = ((d[lg] && d[lg].popular) || []).map((p) => ({ label: p.label || '', to: p.to || '' }));
    }
    return st;
  };

  /** المسار: لازم يبدأ بـ`/` أو يكون https — الكلمة اللي مش مسار بترجع بكلامها على الصف. */
  const badPath = (to) => {
    const v = String(to || '').trim();
    if (!v) return 'محتاج رابط';
    return /^\//.test(v) || /^https:\/\//i.test(v) ? '' : 'لازم يبدأ بـ/ — ده مش رابط';
  };

  /** كلمة في مجموعتين = رفض بكلامه، قبل أي حفظ. */
  const twice = () => {
    const seen = new Map();
    for (const g of st.groups) {
      for (const w of g.words) {
        const k = String(w).trim().toLowerCase();
        if (!k) continue;
        if (seen.has(k)) return seen.get(k);
        seen.set(k, String(w).trim());
      }
    }
    return '';
  };

  async function save() {
    for (const lg of ['en', 'ar']) {
      const bad = st.popular[lg].findIndex((p) => badPath(p.to));
      if (bad >= 0) {
        st.saved = 'الأقسام الأشهر (' + lg + '): الصف ' + (bad + 1) + ' — ' + badPath(st.popular[lg][bad].to);
        return st.saved;
      }
      const noWord = st.pins[lg].findIndex((p) => !String(p.words || '').trim());
      if (noWord >= 0) {
        st.saved = 'نتيجة مثبّتة (' + lg + '): الصف ' + (noWord + 1) + ' محتاج كلمة';
        return st.saved;
      }
    }
    const dup = twice();
    if (dup) {
      st.saved = 'الكلمة «' + dup + '» في مجموعتين — لازم تبقى في واحدة';
      return st.saved;
    }
    st.busy = true;
    try {
      const out = await window.IBShop.searchSave({ groups: st.groups, pins: st.pins, popular: st.popular });
      st.saved = out && out.ok ? 'اتحفظ' : (out && out.why) || 'الحفظ مارجعش بنتيجة';
    } catch (e) {
      st.saved = 'الحفظ ماحصلش: ' + ((e && e.message) || 'خطأ');
    } finally {
      st.busy = false;
    }
    return st.saved;
  }

  async function tryWord() {
    const w = String(st.try || '').trim();
    if (!w) {
      st.tryOut = 'اكتب كلمة الأول';
      return st.tryOut;
    }
    try {
      const out = await window.IBShop.searchTry(w);
      st.tryOut = out && out.count
        ? '«' + w + '» بتلاقي ' + out.count + ' نتيجة'
        : '«' + w + '» مفيش لها نتايج في المنشور';
    } catch (e) {
      st.tryOut = 'التجربة ماحصلتش: ' + ((e && e.message) || 'خطأ');
    }
    return st.tryOut;
  }

  const groupRow = (g, i) =>
    h(
      'li',
      { class: 'sfs-group', 'data-group': String(i) },
      h('input', {
        class: 'input',
        'data-group-words': String(i),
        value: g.words.join('، '),
        oninput: (e) => {
          g.words = e.target.value.split(/[،,]/).map((w) => w.trim()).filter(Boolean);
        },
      }),
      h('span', { class: 'sfd-note' }, 'من 2 لـ12 كلمة، مفصولة بفاصلة'),
    );

  function view() {
    if (!st.loaded) load().then(() => window.IBPages.render('shop'));
    const lg = st.lang;
    return [
      h(
        'div',
        { class: 'sfs', 'data-search-screen': '' },
        h('h3', { class: 'sfd-h' }, 'البحث'),
        h('p', { class: 'sfd-note' }, 'الكلام المرادف بيوسّع البحث. الكلمة في مجموعة واحدة بس.'),
        h('ul', { class: 'sfs-list', 'data-groups': '' }, st.groups.map(groupRow)),
        h('button', {
          class: 'btn btn-quiet',
          'data-group-add': '',
          onclick: () => {
            st.groups.push({ words: [] });
            window.IBPages.render('shop');
          },
        }, '+ مجموعة'),
        h('h4', { class: 'sfd-h' }, 'نتايج مثبّتة'),
        h('p', { class: 'sfd-note' }, 'الكلمة دي بتطلّع المنتجات دي الأول. المنتج المخفي أو الممسوح بيتساب.'),
        h(
          'ul',
          { class: 'sfs-list', 'data-pins': '' },
          st.pins[lg].map((p, i) =>
            h(
              'li',
              { class: 'sfs-pin', 'data-pin': String(i) },
              h('input', {
                class: 'input',
                'data-pin-words': String(i),
                value: p.words,
                placeholder: 'الكلمة',
                oninput: (e) => {
                  p.words = e.target.value;
                },
              }),
              h('input', {
                class: 'input',
                'data-pin-ids': String(i),
                value: p.ids,
                placeholder: 'أرقام المنتجات',
                oninput: (e) => {
                  p.ids = e.target.value;
                },
              }),
              p.gone
                ? h(
                  'span',
                  { class: 'sfs-gone', 'data-pin-gone': String(i) },
                  p.gone + ' منتج منها مخفي أو ممسوح — بيتساب',
                )
                : null,
            )
          ),
        ),
        h('h4', { class: 'sfd-h' }, 'الأقسام الأشهر'),
        h(
          'ul',
          { class: 'sfs-list', 'data-popular': '' },
          st.popular[lg].map((p, i) =>
            h(
              'li',
              { class: 'sfs-pop', 'data-pop': String(i) },
              h('input', {
                class: 'input',
                'data-pop-label': String(i),
                value: p.label,
                placeholder: 'الاسم',
                oninput: (e) => {
                  p.label = e.target.value;
                },
              }),
              h('input', {
                class: 'input',
                'data-pop-to': String(i),
                value: p.to,
                placeholder: '/ar/category/…',
                oninput: (e) => {
                  p.to = e.target.value;
                },
              }),
              badPath(p.to) ? h('span', { class: 'sfs-bad', 'data-pop-bad': String(i) }, badPath(p.to)) : null,
            )
          ),
        ),
        h('h4', { class: 'sfd-h' }, 'جرّب كلمة'),
        h(
          'div',
          { class: 'sfd-actions' },
          h('input', {
            class: 'input',
            'data-search-try': '',
            value: st.try,
            placeholder: 'كلمة',
            oninput: (e) => {
              st.try = e.target.value;
            },
          }),
          h('button', {
            class: 'btn btn-quiet',
            'data-search-try-go': '',
            onclick: () => tryWord().then(() => window.IBPages.render('shop')),
          }, 'جرّب'),
          h('span', { class: 'sfd-note', 'data-search-try-out': '' }, st.tryOut),
        ),
        h(
          'div',
          { class: 'sfd-actions' },
          h('button', {
            class: 'btn',
            'data-search-save': '',
            onclick: () => save().then(() => window.IBPages.render('shop')),
          }, 'حفظ'),
          h('span', { class: 'sff-saved', 'data-search-saved': '' }, st.saved),
        ),
      ),
    ];
  }

  window.IBStoreSearch = { view, save, load, tryWord, fromDoc, badPath, twice, state: st };
})();
