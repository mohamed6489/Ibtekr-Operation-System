// «الكوبونات» — مستند فلوس (brief-SF-024-v1 §4): القايمة بحالتها وشروطها بالكلام، والفورم بكل خانات `shop_coupons`،
// والتحذيرات قبل الحفظ، وتأكيد بكتابة الكود تاني (24.4). الكود بيتقفل ومابيتغيّرش بعد أول استعمال — والمسح مش موجود:
// «اقفله» هو اللي بيحصل.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = {
    rows: null,
    loading: false,
    loaded: false,
    err: '',
    q: '',
    state: '',
    said: '',
    form: null,
    confirm: '',
  };

  const STATE_SAID = { live: 'شغّال', soon: 'هيبدأ', done: 'خلص', off: 'مقفول' };
  // العدّ بيتكتب بالعربي بقواعده الخمسة، من `K.say` — مش `n === 1 ? … : …`
  // الحالة الصفرية جملة كاملة، مش كلمة تتعلّق على فعل: «اتستعمل ماستعملش» بتقول الحاجة وعكسها
  const USES = { zero: 'لسه ما اتستعملش', one: 'اتستعمل مرة واحدة', two: 'اتستعمل مرتين', few: 'مرات', many: 'مرة' };
  const COUPONS = { zero: 'مفيش كوبونات', one: 'كوبون واحد', two: 'كوبونين', few: 'كوبونات', many: 'كوبون' };
  const KIND_SAID = { percent: 'نسبة %', cart: 'مبلغ ثابت' };

  async function load() {
    st.loading = true;
    const r = await S().couponList({ q: st.q, state: st.state });
    st.loading = false;
    st.loaded = true;
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح الكوبونات' : 'مقدرناش نجيب الكوبونات — جرّب تاني';
      draw();
      return;
    }
    st.rows = Array.isArray(r.data) ? r.data : [];
    st.err = '';
    draw();
  }

  /** Eight characters, and never O · 0 · I · 1 — a code is read off a screen and typed on a phone. */
  function newCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 8; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
  }

  const blank = () => ({
    code: '',
    kind: 'percent',
    amount: '',
    starts_at: '',
    ends_at: '',
    least: '',
    most: '',
    alone: false,
    no_sale: false,
    first_only: false,
    is_public: false,
    is_on: true,
    uses: '',
    uses_each: '',
    note: '',
    isNew: true,
  });

  const openForm = (row) => {
    st.form = row
      ? {
        code: row.code,
        kind: row.kind,
        amount: String(row.amount),
        starts_at: row.starts_at || '',
        ends_at: row.ends_at || '',
        least: row.least == null ? '' : String(row.least),
        most: row.most == null ? '' : String(row.most),
        alone: !!row.alone,
        no_sale: !!row.no_sale,
        first_only: !!row.first_only,
        is_public: !!row.is_public,
        is_on: !!row.is_on,
        uses: row.uses == null ? '' : String(row.uses),
        uses_each: row.uses_each == null ? '' : String(row.uses_each),
        note: row.note || '',
        isNew: false,
        used: row.used,
      }
      : { ...blank(), code: newCode() };
    st.confirm = '';
    st.said = '';
    draw();
  };

  /** The warnings that come before a save: each says what it costs, and none of them blocks (§4). */
  const warningsOf = (f) => {
    const out = [];
    if (f.kind === 'cart' && f.least === '') out.push('مبلغ ثابت من غير حد أدنى — أي سلة تاخده');
    if (f.kind === 'percent' && Number(f.amount) > 30) out.push('نسبة فوق 30% — راجع الحسبة قبل ما تنشر');
    if (f.ends_at === '' && f.uses === '') out.push('من غير ميعاد نهاية ومن غير عدد — الكود بيفضل شغّال لحد ما تقفله');
    return out;
  };

  /** The warnings redraw as you type, without redrawing the form: a full redraw on every keystroke loses the cursor. */
  function paintWarns() {
    const el = document.querySelector('[data-cp-warn]');
    if (!el) return;
    el.innerHTML = '';
    warningsOf(st.form || {}).forEach((w) => {
      const d = document.createElement('div');
      d.textContent = '⚠ ' + w;
      el.appendChild(d);
    });
  }

  async function save() {
    const f = st.form;
    if (!f) return;
    if (f.isNew && st.confirm.trim().toUpperCase() !== f.code.trim().toUpperCase()) {
      st.err = 'اكتب الكود تاني زي ما هو قبل الحفظ';
      draw();
      return;
    }
    const payload = {
      code: f.code,
      kind: f.kind,
      amount: Number(f.amount),
      starts_at: f.starts_at || null,
      ends_at: f.ends_at || null,
      least: f.least === '' ? null : Number(f.least),
      most: f.most === '' ? null : Number(f.most),
      alone: f.alone,
      no_sale: f.no_sale,
      first_only: f.first_only,
      is_public: f.is_public,
      is_on: f.is_on,
      uses: f.uses === '' ? null : Number(f.uses),
      uses_each: f.uses_each === '' ? null : Number(f.uses_each),
      note: f.note || null,
    };
    const r = await S().couponSave(payload);
    if (!r.ok) {
      st.err = r.reason === 'forbidden' ? 'مش مسموحلك تحفظ كوبون' : 'مقدرناش نحفظ — جرّب تاني';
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
    st.said = `اتحفظ — ${f.code} ${STATE_SAID[(r.data && r.data.state) || 'live'] || ''}`;
    st.form = null;
    st.confirm = '';
    await load();
  }

  async function switchOne(row, on) {
    const r = await S().couponOn(row.code, on);
    if (!r.ok) {
      st.err = 'مقدرناش نغيّره — جرّب تاني';
      draw();
      return;
    }
    st.said = on ? `اتفتح — ${row.code} بقى بيتحسب من تاني` : `اتقفل — ${row.code} مابقاش بيتحسب، وسجله فاضل`;
    await load();
  }

  const field = (label, key, type = 'text', extra = {}) =>
    h(
      'label',
      { class: 'sft-f' },
      h('span', {}, label),
      h('input', {
        type,
        value: st.form[key] == null ? '' : String(st.form[key]),
        'data-cp-f': key,
        oninput: (e) => {
          st.form[key] = e.target.value;
          paintWarns();
        },
        ...extra,
      }),
    );

  const flag = (label, key) =>
    h(
      'label',
      { class: 'sft-f sft-check' },
      h('input', {
        type: 'checkbox',
        checked: !!st.form[key],
        'data-cp-f': key,
        onchange: (e) => {
          st.form[key] = e.target.checked;
        },
      }),
      h('span', {}, label),
    );

  function formView() {
    const f = st.form;
    const warns = warningsOf(f);
    return h(
      'section',
      { class: 'sfd-lang sft-tpl', 'data-cp-form': '' },
      h(
        'div',
        { class: 'sft-tpl-head' },
        h('strong', {}, f.isNew ? 'كوبون جديد' : `تعديل ${f.code}`),
        h(
          'span',
          { class: 'sfd-said' },
          f.isNew
            ? 'الكود بيتكتب مرة واحدة ومابيتغيّرش بعد أول استعمال'
            : (f.used ? `اتستعمل ${K.n0(f.used)} مرة — الكود والخصم والشروط مقفولين` : 'لسه ماستعملش — تقدر تعدّله'),
        ),
      ),
      h(
        'div',
        { class: 'sft-tpl-fields' },
        field('الكود', 'code', 'text', { maxlength: '30' }),
        h(
          'label',
          { class: 'sft-f' },
          h('span', {}, 'الخصم'),
          h(
            'select',
            {
              'data-cp-f': 'kind',
              onchange: (e) => {
                st.form.kind = e.target.value;
                paintWarns();
              },
            },
            h('option', { value: 'percent', selected: f.kind === 'percent' }, 'نسبة %'),
            h('option', { value: 'cart', selected: f.kind === 'cart' }, 'مبلغ ثابت'),
          ),
        ),
        field('القيمة', 'amount', 'number'),
        field('من مبلغ', 'least', 'number'),
        field('لحد مبلغ', 'most', 'number'),
        field('يبدأ', 'starts_at', 'datetime-local'),
        field('ينتهي', 'ends_at', 'datetime-local'),
        field('عدد الاستعمالات', 'uses', 'number'),
        field('لكل زبون', 'uses_each', 'number'),
      ),
      h(
        'div',
        { class: 'sft-tpl-fields' },
        flag('لأول أوردر', 'first_only'),
        flag('مايتجمعش مع غيره', 'alone'),
        flag('مابيسريش على اللي عليه خصم', 'no_sale'),
        flag('بيبان على الموقع', 'is_public'),
        flag('شغّال', 'is_on'),
      ),
      h(
        'label',
        { class: 'sft-f' },
        h('span', {}, 'ملحوظة'),
        h('input', {
          value: f.note || '',
          'data-cp-f': 'note',
          oninput: (e) => {
            st.form.note = e.target.value;
          },
        }),
      ),
      h('div', { class: 'sfd-said', 'data-cp-warn': '' }, ...warns.map((w) => h('div', {}, `⚠ ${w}`))),
      f.isNew
        ? h(
          'label',
          { class: 'sft-f' },
          h('span', {}, 'اكتب الكود تاني للتأكيد'),
          h('input', {
            value: st.confirm,
            'data-cp-confirm': '',
            oninput: (e) => {
              st.confirm = e.target.value;
            },
          }),
        )
        : null,
      h(
        'div',
        { class: 'sft-tpl-btns' },
        Button({ label: 'احفظ', attrs: { 'data-cp-save': '' }, onClick: save }),
        Button({
          label: 'إلغاء',
          attrs: { 'data-cp-cancel': '' },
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
    // خطأ في الحفظ بيظهر فوق الفورم ومابيمسحوش: اللي كتبه بيفضل مكانه عشان يصلّحه
    const body = st.loading && !st.loaded ? [U.InlineNote({ children: 'بنحمّل الكوبونات…' })] : [
      st.err ? U.InlineNote({ tone: 'danger', children: st.err }) : null,
      h(
        'div',
        { class: 'sft-tools' },
        h('input', {
          class: 'sft-q',
          'data-cp-q': '',
          placeholder: 'دوّر بالكود…',
          value: st.q,
          oninput: (e) => {
            st.q = e.target.value;
          },
        }),
        h(
          'select',
          {
            'data-cp-state': '',
            onchange: (e) => {
              st.state = e.target.value;
              load();
            },
          },
          h('option', { value: '', selected: st.state === '' }, 'كل الحالات'),
          ...Object.keys(STATE_SAID).map((k) => h('option', { value: k, selected: st.state === k }, STATE_SAID[k])),
        ),
        Button({ label: 'ابحث', attrs: { 'data-cp-find': '' }, onClick: () => load() }),
        can ? Button({ label: 'كوبون جديد', attrs: { 'data-cp-new': '' }, onClick: () => openForm(null) }) : null,
        h('span', { class: 'sft-count', 'data-cp-count': '' }, K.say(rows.length, COUPONS)),
      ),
      st.form ? formView() : null,
      h(
        'section',
        { class: 'sfd-lang', 'data-cp-list': '' },
        ...(rows.length
          ? rows.map((row) =>
            h(
              'div',
              { class: 'sft-row', 'data-cp-row': row.code },
              h(
                'div',
                {},
                h('strong', { 'data-cp-code': row.code }, row.code),
                h('div', { class: 'sfd-said', 'data-cp-words': row.code }, (row.words || []).join(' · ')),
                h(
                  'span',
                  { class: 'sfd-said', 'data-cp-meta': row.code },
                  `${STATE_SAID[row.state] || row.state} · ${
                    row.used ? 'اتستعمل ' + K.say(row.used, USES).replace('اتستعمل ', '') : USES.zero
                  }`,
                ),
              ),
              h(
                'div',
                { class: 'sft-tpl-btns' },
                // زرار واحد، واللي بيطبق بس: اللي شغّال بيتقفل، واللي مقفول بيتفتح — مش الاتنين وواحد منهم مابيعملش حاجة
                can
                  ? Button({ label: 'افتحه', attrs: { 'data-cp-open': row.code }, onClick: () => openForm(row) })
                  : null,
                can
                  ? (row.is_on
                    ? Button({
                      label: 'اقفله',
                      attrs: { 'data-cp-close': row.code },
                      onClick: () => switchOne(row, false),
                    })
                    : Button({ label: 'شغّله', attrs: { 'data-cp-on': row.code }, onClick: () => switchOne(row, true) }))
                  : null,
              ),
            )
          )
          : [U.InlineNote({ children: 'مفيش كوبونات بالبحث ده.' })]),
      ),
      h(
        'div',
        { class: 'sfd-bar' },
        h('span', { class: 'sfd-said', 'data-cp-said': '' }, st.said || 'الكود مايتكتبش كامل في أي سجل — أول حرفين بس'),
      ),
    ];
    return [K.PageHead('الكوبونات', 'الكود وخصمه وشروطه، ومين استعمله — والسجل بيحفظ أول حرفين بس'), ...body];
  }

  window.IBStoreCoupons = { state: st, load, view };
})();
