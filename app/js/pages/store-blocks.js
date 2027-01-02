// «المركّب» — the composer (brief-SF-023-v1 §2): the blocks of one page on one side, the form of the chosen block on the
// other, and the site itself in a frame with a preview key. **The form is made from the block's shape** (doc-shapes'
// `BLOCKS`), so a new block is a shape and a drawing — not a new screen.
//   · one block at a time: ↑ ↓ (order) · نسخ · إخفاء على الموبايل/الكمبيوتر · ✕ (delete)
//   · the fields are the shape's own ten kinds: words · rich · number · bool · choice · color · link · pic · ask · list
//   · «احفظ كمسودة» writes the document (`shop_doc_save`), «انشر» puts it on the site (`shop_publish`)
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop, D = () => window.IBDocShapes;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = {
    no: null,
    lang: 'ar',
    doc: null,
    version: 0,
    shape: null,
    loading: false,
    loaded: false,
    err: '',
    busy: false,
    savedAt: '',
    pick: null,
    at: -1,
    q: '',
    frame: null,
    fw: 1440,
    frameErr: '',
  };

  const blank = () => ({ both: { path: '' }, en: { blocks: [] }, ar: { blocks: [] } });
  const langOf = () => st.doc[st.lang] = st.doc[st.lang] || {};
  const blocksOf = () => {
    const one = langOf();
    if (!Array.isArray(one.blocks)) one.blocks = [];
    return one.blocks;
  };
  const kinds = () => (D() ? D().BLOCK_TYPES : []);

  // The member's words for the keys. A kind or a field is named in Arabic on screen; the key stays in a `title` for
  // whoever debugs, and nowhere else — an owner adding a quote should not have to learn that a quote is `quotes`.
  const KIND_NAMES = {
    banner: 'بانر',
    tiles: 'مربعات',
    products: 'منتجات',
    brands: 'ماركات',
    story: 'حكايتنا',
    club: 'النادي',
    posts: 'مقالات',
    photos: 'صور',
    prose: 'نص',
    feature: 'منتج مميز',
    points: 'نقاط',
    team: 'الفريق',
    look: 'لوك',
    video: 'فيديو',
    quotes: 'اقتباسات',
    faq: 'أسئلة وأجوبة',
    form: 'فورم',
    coupons: 'كوبونات',
    imagine: 'ابني أوضتك',
  };
  const FIELD_NAMES = {
    slides: 'الشرايح',
    items: 'العناصر',
    ask: 'السؤال',
    tab: 'اسم التاب',
    title: 'العنوان',
    rich: 'الكلام',
    pic: 'الصورة',
    to: 'الرابط',
    kicker: 'السطر الصغير',
    words: 'الكلام',
    price: 'السعر',
    was: 'السعر قبل الخصم',
    button: 'الزرار',
    label: 'الاسم',
    count: 'العدد جنبه',
    layout: 'الشكل',
    most: 'أقصى عدد',
    topic: 'الموضوع',
    name: 'الاسم',
    role: 'الدور',
    x: 'بالعرض %',
    y: 'بالطول %',
    id: 'الرقم',
    spots: 'النقط',
    q: 'السؤال',
    groups: 'المجموعات',
    form: 'الفورم',
    n: 'الرقم',
    kicker2: '',
    sub: 'تحته',
    hide: 'الإخفاء',
    day: 'اليوم',
    image: 'الصورة',
    path: 'العنوان',
  };
  const kindName = (k) => KIND_NAMES[k] || 'بلوك';
  const fieldName = (k, spec) => (spec && spec.label) || FIELD_NAMES[k] || 'خانة';
  const specOf = (kind) => (D() && D().BLOCKS ? D().BLOCKS[kind] : null);

  async function load(no) {
    st.no = no;
    st.loading = true;
    st.loaded = false;
    st.err = '';
    if (String(no) === 'new') {
      st.doc = blank();
      st.version = 0;
      st.loading = false;
      st.loaded = true;
      st.pick = null;
      st.at = -1;
      draw();
      return;
    }
    const r = await S().doc('page', String(no));
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح الصفحة' : 'مقدرناش نجيب الصفحة — جرّب تاني';
      draw();
      return;
    }
    const d = r.data || {};
    st.doc = JSON.parse(JSON.stringify(d.draft || d.live || blank()));
    st.version = Number(d.version) || 0;
    st.shape = d.shape || null;
    draw();
  }

  async function save(publish) {
    st.busy = true;
    draw();
    const r = publish
      ? await S().publish('page', String(st.no), st.version, '')
      : await S().save('page', String(st.no), st.doc, st.version);
    st.busy = false;
    if (r.ok) {
      st.version = Number(r.data.version) || st.version;
      st.savedAt = publish ? 'اتنشرت' : 'اتحفظت كمسودة';
      st.err = '';
    } else if (r.reason === 'invalid') {
      st.err = r.bad && r.bad.path ? r.bad.path + ' — ' + r.bad.why : 'المستند فيه خانة غلط';
    } else if (r.reason === 'stale') st.err = 'حد تاني حفظ قبلك — حمّل الصفحة تاني.';
    else st.err = 'مقدرناش نحفظ — جرّب تاني';
    draw();
  }

  /** «شكل الصفحة»: the site itself at this page's address, with the preview key — a phone and a computer wide. */
  async function look(w) {
    st.fw = w || st.fw;
    const r = await S().previewOpen();
    if (!r.ok || !r.data || !r.data.token) {
      st.frameErr = 'مقدرناش نفتح معاينة — جرّب تاني';
      draw();
      return;
    }
    const base = String(window.IBSITE || 'https://ibtekr.club').replace(/\/+$/, '');
    const path = (st.doc.both && st.doc.both.path) || '/';
    st.frameErr = '';
    st.frame = { src: base + path + '?preview=' + encodeURIComponent(r.data.token), token: r.data.token };
    draw();
  }

  const set = (where, key, value) => {
    const box = where === 'both'
      ? (st.doc.both = st.doc.both || {})
      : where === 'block'
      ? (blocksOf()[st.at] = blocksOf()[st.at] || { kind: 'words' })
      : langOf();
    if (value === '' || value == null) delete box[key];
    else box[key] = value;
    st.savedAt = '';
    draw();
  };

  /** One field of the shape, as the control its kind asks for. */
  function field(key, spec, where, value) {
    const t = spec.t || 'words';
    const label = fieldName(key, spec);
    const put = (v) => set(where, key, v);
    if (t === 'rich') {
      return h(
        'div',
        { class: 'sfb-field' },
        h('label', {}, label),
        window.IBStoreWordsBox
          ? window.IBStoreWordsBox.box(value || [], put, { label })
          : h('textarea', { rows: 4, oninput: (e) => put(e.target.value) }, value || ''),
      );
    }
    if (t === 'bool') {
      return h(
        'label',
        { class: 'sfb-check' },
        h('input', {
          type: 'checkbox',
          checked: !!value,
          'data-block-field': key,
          title: key,
          onchange: (e) => put(e.target.checked),
        }),
        ' ',
        label,
      );
    }
    if (t === 'choice') {
      return h(
        'label',
        { class: 'sfb-field' },
        label,
        h('select', {
          'data-block-field': key,
          title: key,
          onchange: (e) => put(e.target.value),
        }, ...(spec.of || []).map((one) => h('option', { value: one, selected: value === one }, one))),
      );
    }
    // `ask` is a question the site answers from the shop's own lists; the composer stores the question, and says where
    // the number comes from rather than inventing one here (the ask→count reader is not in this package).
    if (t === 'ask') {
      return h(
        'div',
        { class: 'sfb-field' },
        h('label', {}, label),
        h('input', {
          'data-block-field': key,
          title: key,
          value: value == null ? '' : value,
          placeholder: 'أقل من ٥٠٠ جنيه',
          oninput: (e) => put(e.target.value),
        }),
        h(
          'span',
          { class: 'sfd-said', 'data-block-ask-said': '' },
          value ? 'السؤال محفوظ — العدد بيطلع من المتجر نفسه وقت العرض' : 'لسه مفيش سؤال',
        ),
      );
    }
    if (t === 'number') {
      return h(
        'label',
        { class: 'sfb-field' },
        label,
        h('input', {
          type: 'number',
          'data-block-field': key,
          title: key,
          value: value == null ? '' : value,
          oninput: (e) => put(e.target.value === '' ? null : Number(e.target.value)),
        }),
      );
    }
    return h(
      'label',
      { class: 'sfb-field' },
      label,
      h('input', {
        'data-block-field': key,
        title: key,
        value: value == null ? '' : value,
        oninput: (e) => put(e.target.value),
      }),
    );
  }

  /** One list of the shape: a row per item, with its own fields, and «ضيف» / «شيل». */
  function listOf(key, spec, where, items) {
    const rows = Array.isArray(items) ? items : [];
    const write = (next) => set(where, key, next);
    const each = spec.each || {};
    const rowOf = (one, i) =>
      h(
        'div',
        { class: 'sfb-item' },
        ...Object.keys(each).map((k) => field(k, each[k], where, one[k])),
        Button({
          label: 'شيل',
          attrs: { 'data-block-item-drop': key + '.' + i },
          onClick: () => write(rows.filter((_, j) => j !== i)),
        }),
      );
    return h(
      'div',
      { class: 'sfb-list', title: key },
      h('h4', {}, fieldName(key, spec)),
      ...rows.map(rowOf),
      Button({ label: 'ضيف سطر', attrs: { 'data-block-item-add': key }, onClick: () => write(rows.concat([{}])) }),
    );
  }

  /** The form of the chosen block: its shape's fields, one control each. */
  function formOf() {
    if (st.at < 0) return [U.InlineNote({ children: 'اختار بلوك من القايمة، أو ضيف واحد.' })];
    const block = blocksOf()[st.at];
    if (!block) return [];
    const spec = specOf(block.kind) || {};
    return [
      h('h3', { class: 'sfd-h', title: block.kind }, 'بلوك: ' + kindName(block.kind)),
      h(
        'label',
        { class: 'sfb-field' },
        'الإخفاء',
        h(
          'select',
          {
            'data-block-field': 'hide',
            onchange: (e) => {
              block.hide = e.target.value || undefined;
              st.savedAt = '';
              draw();
            },
          },
          ...['none', 'mobile', 'desktop'].map((v) =>
            h(
              'option',
              { value: v, selected: (block.hide || 'none') === v },
              v === 'none' ? 'بيبان في الكل' : v === 'mobile' ? 'موبايل بس' : 'كمبيوتر بس',
            )
          ),
        ),
      ),
      ...Object.keys(spec).map((
        k,
      ) => (spec[k].t === 'list' ? listOf(k, spec[k], 'block', block[k]) : field(k, spec[k], 'block', block[k]))),
    ];
  }

  const blocksHtml = () => {
    const rows = blocksOf();
    return h(
      'div',
      { class: 'sfb-list-side', 'data-blocks': '' },
      h(
        'div',
        { class: 'sfb-add' },
        h(
          'select',
          {
            'data-block-kind': '',
            onchange: (e) => {
              st.q = e.target.value;
            },
          },
          h('option', { value: '' }, 'ضيف بلوك…'),
          ...kinds().map((k) => h('option', { value: k, title: k }, kindName(k))),
        ),
        Button({
          label: 'ضيف',
          attrs: { 'data-block-add': '' },
          onClick: () => {
            if (!st.q) return;
            const rows2 = blocksOf();
            rows2.push({ kind: st.q });
            st.at = rows2.length - 1;
            st.q = '';
            st.savedAt = '';
            draw();
          },
        }),
      ),
      ...rows.map((one, i) =>
        h(
          'div',
          { class: 'sfb-row' + (i === st.at ? ' on' : ''), 'data-block-row': String(i) },
          h(
            'button',
            {
              type: 'button',
              class: 'sfb-name',
              'data-block-pick': String(i),
              title: one.kind,
              onclick: () => {
                st.at = i;
                draw();
              },
            },
            `${i + 1}. ${kindName(one.kind)}${
              one.hide === 'mobile' ? ' (موبايل بس)' : one.hide === 'desktop' ? ' (كمبيوتر بس)' : ''
            }`,
          ),
          h('button', {
            type: 'button',
            class: 'sfb-mini',
            'data-block-up': String(i),
            onclick: () => {
              if (i > 0) {
                const a = rows;
                [a[i - 1], a[i]] = [a[i], a[i - 1]];
                st.at = i - 1;
                draw();
              }
            },
          }, '↑'),
          h('button', {
            type: 'button',
            class: 'sfb-mini',
            'data-block-down': String(i),
            onclick: () => {
              if (i < rows.length - 1) {
                const a = rows;
                [a[i + 1], a[i]] = [a[i], a[i + 1]];
                st.at = i + 1;
                draw();
              }
            },
          }, '↓'),
          h('button', {
            type: 'button',
            class: 'sfb-mini',
            'data-block-drop': String(i),
            onclick: () => {
              rows.splice(i, 1);
              st.at = -1;
              st.savedAt = '';
              draw();
            },
          }, '✕'),
        )
      ),
    );
  };

  function view() {
    if (st.loading && !st.loaded) return [U.InlineNote({ children: 'بنحمّل الصفحة…' })];
    if (st.err && !st.doc) return [U.InlineNote({ tone: 'danger', children: st.err })];
    const can = S() ? S().can().edit : false;
    const both = st.doc.both || {};
    return [
      st.err ? U.InlineNote({ tone: 'danger', children: st.err }) : null,
      h(
        'div',
        { class: 'sfb-head' },
        h(
          'label',
          { class: 'sfb-field' },
          'العنوان',
          h('input', {
            'data-page-path': '',
            value: both.path || '',
            oninput: (e) => set('both', 'path', e.target.value),
          }),
        ),
        h(
          'label',
          { class: 'sfb-field' },
          'صورة المشاركة',
          h('input', {
            'data-page-image': '',
            value: both.image || '',
            placeholder: '/media/…',
            oninput: (e) => set('both', 'image', e.target.value),
          }),
        ),
        K.MainTabs({
          items: [{ id: 'ar', label: 'عربي' }, { id: 'en', label: 'إنجليزي' }],
          active: st.lang,
          label: 'لغة الصفحة',
          onChange: (id) => {
            st.lang = id;
            st.at = -1;
            draw();
          },
        }),
      ),
      h(
        'div',
        { class: 'sfb-lang' },
        h(
          'label',
          { class: 'sfb-field' },
          'العنوان في التاب',
          h('input', {
            'data-page-title': st.lang,
            value: langOf().title || '',
            oninput: (e) => set('lang', 'title', e.target.value),
          }),
        ),
        h(
          'label',
          { class: 'sfb-field' },
          'الاسم',
          h('input', {
            'data-page-name': st.lang,
            value: langOf().name || '',
            oninput: (e) => set('lang', 'name', e.target.value),
          }),
        ),
        h(
          'label',
          { class: 'sfb-field' },
          'وصف جوجل',
          h('input', {
            'data-page-seo': st.lang,
            value: langOf().seo_description || '',
            oninput: (e) => set('lang', 'seo_description', e.target.value),
          }),
        ),
      ),
      h('div', { class: 'sfb-two' }, blocksHtml(), h('div', { class: 'sfb-form', 'data-block-form': '' }, ...formOf())),
      h(
        'section',
        { class: 'sfb-look', 'data-page-look': '' },
        h(
          'div',
          { class: 'sfb-look-bar' },
          h('h3', {}, 'شكل الصفحة'),
          Button({ label: 'شوف الشكل', attrs: { 'data-page-look-open': '' }, onClick: () => look(st.fw) }),
          Button({
            label: 'موبايل',
            attrs: { 'data-page-look-w': '390' },
            onClick: () => {
              st.fw = 390;
              if (st.frame) look(390);
              else draw();
            },
          }),
          Button({
            label: 'كمبيوتر',
            attrs: { 'data-page-look-w': '1440' },
            onClick: () => {
              st.fw = 1440;
              if (st.frame) look(1440);
              else draw();
            },
          }),
        ),
        st.frameErr ? U.InlineNote({ tone: 'danger', children: st.frameErr }) : null,
        st.frame
          ? h('iframe', {
            class: 'sfb-frame',
            'data-preview-frame': '',
            title: 'معاينة الصفحة',
            width: String(st.fw),
            style: 'width:' + st.fw + 'px',
            src: st.frame.src,
          })
          : U.InlineNote({ children: 'المعاينة بتفتح باللينك اللي بيقرأ المسودة — اضغط «شوف الشكل».' }),
      ),
      h(
        'div',
        { class: 'sfd-bar' },
        Button({
          type: 'primary',
          label: 'احفظ كمسودة',
          disabled: !can || st.busy,
          attrs: { 'data-page-save': '' },
          onClick: () => save(false),
        }),
        Button({
          type: 'primary',
          label: 'انشر',
          disabled: !can || st.busy,
          attrs: { 'data-page-publish': '' },
          onClick: () => save(true),
        }),
        h(
          'span',
          { class: 'sfd-said', 'data-page-said': '' },
          st.busy ? 'بيتحفظ…' : st.savedAt || 'المستند هو اللي بيتحفظ، والموقع بياخده بالنشر',
        ),
      ),
    ];
  }

  window.IBStoreBlocks = { state: st, load, view, blank };
})();
