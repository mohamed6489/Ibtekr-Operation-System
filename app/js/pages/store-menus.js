// «القوايم» — the shop's menus (brief-SF-038-v1 §3): three levels, in both languages, each row a label and a link picked
// from the site, and where it hides. Reordering is with «فوق»/«تحت» and «جوّه»/«برّه» buttons rather than a drag: they work
// with a keyboard too, and a drag that only works with a mouse is not a control a team can rely on.
// A link to a page the site does not have gets a warning beside it — it is not refused (the page may be coming), it is said.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = {
    kind: 'menus',
    live: null,
    draft: null,
    version: 0,
    loading: false,
    loaded: false,
    err: '',
    bad: null,
    savedAt: '',
    busy: false,
    lang: 'ar',
    paths: null,
  };

  const itemsOf = (lang) => {
    st.draft = st.draft || { both: {}, en: {}, ar: {} };
    st.draft[lang] = st.draft[lang] || {};
    if (!Array.isArray(st.draft[lang].items)) st.draft[lang].items = [];
    return st.draft[lang].items;
  };
  const clock = () => {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };
  const HIDE = [['none', 'في كل مكان'], ['mobile', 'مخفي على الموبايل'], ['desktop', 'مخفي على الكمبيوتر']];

  /** The site's own addresses, for the link's list — read once from the links the shop already answers with. */
  async function paths() {
    if (st.paths) return st.paths;
    st.paths = [];
    try {
      const links = await (window.IBSupabase && window.IBSupabase.client
        ? window.IBSupabase.client.rpc('sf_links')
        : Promise.resolve({ data: null }));
      const rows = (links && links.data && links.data.rows) || [];
      // only the paths of the language being edited: a row and the row under it carry the same prefix
      st.allPaths = rows.filter((r) =>
        (r.lang || 'en') === 'en' || (r.lang || 'en') === 'ar'
      );
      st.paths = Array.from(
        new Set(st.allPaths.filter((r) => (r.lang || 'en') === st.lang).map((r) => r.path).filter(Boolean)),
      ).slice(0, 400);
    } catch (e) {
      st.paths = [];
    }
    return st.paths;
  }
  const pathsNow = () => {
    if (!st.allPaths) return st.paths || [];
    return Array.from(
      new Set(st.allPaths.filter((r) => (r.lang || 'en') === st.lang).map((r) => r.path).filter(Boolean)),
    ).slice(0, 400);
  };
  const known = (to) => {
    const list = pathsNow();
    return !list.length || list.includes(to);
  };

  /** One row, and the rows under it — three levels at most, the same shape the document's check uses. */
  function rowsOf(list, depth, at) {
    return list.map((row, i) => {
      const path = at.concat(i);
      const up = () => move(path, -1);
      const down = () => move(path, 1);
      const into = () => indent(path);
      const out = () => outdent(path);
      return [
        h(
          'div',
          { class: 'sfm-row depth-' + depth, 'data-menu-row': path.join('.'), 'data-depth': String(depth) },
          h('input', {
            class: 'sfm-label',
            value: row.label || '',
            'data-menu-label': '',
            'aria-label': 'الاسم',
            oninput: (e) => {
              row.label = e.target.value;
              st.savedAt = '';
            },
          }),
          h('input', {
            class: 'sfm-to',
            value: row.to || '',
            'data-menu-to': '',
            'aria-label': 'اللينك',
            list: 'sfm-paths',
            oninput: (e) => {
              row.to = e.target.value;
              st.savedAt = '';
              draw();
            },
          }),
          h('select', {
            class: 'sfm-hide',
            'data-menu-hide': '',
            'aria-label': 'الإخفاء',
            onchange: (e) => {
              row.hide = e.target.value;
              draw();
            },
          }, ...HIDE.map(([v, t]) => h('option', { value: v, selected: (row.hide || 'none') === v }, t))),
          h(
            'span',
            { class: 'sfm-btns' },
            Button({ label: '↑', attrs: { 'aria-label': 'فوق', 'data-menu-up': '' }, onClick: up }),
            Button({ label: '↓', attrs: { 'aria-label': 'تحت', 'data-menu-down': '' }, onClick: down }),
            Button({ label: '→', attrs: { 'aria-label': 'جوّه', 'data-menu-in': '' }, onClick: into }),
            Button({ label: '←', attrs: { 'aria-label': 'برّه', 'data-menu-out': '' }, onClick: out }),
            Button({ label: '✕', attrs: { 'aria-label': 'امسح', 'data-menu-del': '' }, onClick: () => remove(path) }),
          ),
          row.to && !known(row.to)
            ? h('span', { class: 'sfm-warn', 'data-menu-warn': '' }, 'الصفحة دي مش على الموقع')
            : null,
        ),
        ...(Array.isArray(row.sub) && depth < 3 ? rowsOf(row.sub, depth + 1, path).flat() : []),
      ];
    }).flat();
  }

  const parentOf = (path) => {
    const list = itemsOf(st.lang);
    let here = list;
    for (const i of path.slice(0, -1)) here = here[i].sub;
    return { here, i: path[path.length - 1], row: here[path[path.length - 1]] };
  };
  function move(path, by) {
    const { here, i } = parentOf(path);
    const j = i + by;
    if (j < 0 || j >= here.length) return;
    const [one] = here.splice(i, 1);
    here.splice(j, 0, one);
    st.savedAt = '';
    draw();
  }
  function indent(path) {
    const { here, i, row } = parentOf(path);
    if (i === 0) return; // a level's first row has nothing above it to go into
    const above = here[i - 1];
    above.sub = Array.isArray(above.sub) ? above.sub : [];
    here.splice(i, 1);
    above.sub.push(row);
    st.savedAt = '';
    draw();
  }
  function outdent(path) {
    if (path.length < 2) return;
    const { here, i, row } = parentOf(path);
    here.splice(i, 1);
    const up = parentOf(path.slice(0, -1));
    up.here.splice(up.i + 1, 0, row);
    st.savedAt = '';
    draw();
  }
  function remove(path) {
    const { here, i } = parentOf(path);
    here.splice(i, 1);
    st.savedAt = '';
    draw();
  }
  function add() {
    itemsOf(st.lang).push({ label: '', to: '', hide: 'none' });
    st.savedAt = '';
    draw();
  }

  async function load() {
    st.loading = true;
    const r = await S().doc('menus', '');
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح القوايم' : 'مقدرناش نجيب القوايم — جرّب تاني';
      draw();
      return;
    }
    const d = r.data || {};
    const copy = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
    st.live = copy(d.live);
    st.draft = copy(d.draft || d.live) || { both: {}, en: {}, ar: {} };
    st.version = Number(d.version) || 0;
    st.err = '';
    paths();
    draw();
  }
  async function save() {
    st.busy = true;
    draw();
    const r = await S().save('menus', '', st.draft, st.version);
    st.busy = false;
    if (r.ok) {
      st.version = Number(r.data.version);
      st.bad = null;
      st.savedAt = clock();
    } else if (r.reason === 'invalid') st.bad = r.bad;
    else if (r.reason === 'stale') st.err = 'حد تاني حفظ قبلك — حمّل القوايم تاني.';
    else st.err = 'مقدرناش نحفظ — جرّب تاني';
    draw();
  }
  async function publish() {
    st.busy = true;
    draw();
    const r = await S().publish('menus', '', st.version, '');
    st.busy = false;
    if (r.ok) {
      st.version = Number(r.data.version);
      st.live = JSON.parse(JSON.stringify(st.draft));
      st.savedAt = '';
      st.bad = null;
    } else if (r.reason === 'invalid') st.bad = r.bad;
    else if (r.reason === 'stale') st.err = 'حد تاني نشر قبلك — حمّل القوايم تاني.';
    else st.err = 'مقدرناش ننشر — جرّب تاني';
    draw();
  }

  function view() {
    if (!st.loaded && !st.loading) load();
    const can = S() ? S().can().edit : false;
    const body = st.loading && !st.loaded
      ? [U.InlineNote({ children: 'بنحمّل القوايم…' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        st.bad ? U.InlineNote({ tone: 'danger', children: st.bad.path + ' — ' + st.bad.why }) : null,
        K.MainTabs({
          items: [{ id: 'ar', label: 'عربي' }, { id: 'en', label: 'إنجليزي' }],
          active: st.lang,
          label: 'لغة القايمة',
          onChange: (id) => {
            st.lang = id;
            st.paths = null;
            paths();
            draw();
          },
        }),
        h(
          'datalist',
          { id: 'sfm-paths', 'data-menu-paths': st.lang },
          ...pathsNow().map((p) => h('option', { value: p })),
        ),
        h('section', { class: 'sfd-lang', 'data-menu-list': st.lang }, ...rowsOf(itemsOf(st.lang), 1, [])),
        h(
          'div',
          { class: 'sfd-bar' },
          Button({ label: 'ضيف سطر', attrs: { 'data-menu-add': '' }, onClick: add }),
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
        ),
        h('p', { class: 'sfd-note' }, 'تلات مستويات بالكتير. «→» بيدخّل السطر جوّه اللي فوقه، و«←» بيطلّعه.'),
      ];
    return [K.PageHead('القوايم', 'قوايم الموقع في اللغتين — تلات مستويات، وإخفاء على الموبايل أو الكمبيوتر'), ...body];
  }

  window.IBStoreMenus = { state: st, load, view, itemsOf };
})();
