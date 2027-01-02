// «التحويلات» — المسارات القديمة اللي بتوصل لحاجة (brief-SF-029 §4).
// القاعدة اللي بتحمي: الدفعة كلها بترفض لو سطر واحد غلط، فالشاشة **لازم** تقول أنهي سطر وليه —
// رقم السطر، والقديم والجديد، والسبب بكلام التاجر، قبل الحفظ مش بعده.
(function () {
  'use strict';
  const { h } = window.IBUI;
  const st = { rows: [], checked: null, ask: '', busy: false, err: '', said: '' };

  /** صف واحد: رقمه، والقديم والجديد، وحالته/سببه. */
  function rowNode(r, at) {
    const ok = r.ok !== false;
    return h(
      'li',
      {
        class: 'sfm-row' + (ok ? '' : ' sfm-bad'),
        'data-move-row': String(at + 1),
        'data-from': r.from || '',
        'data-to': r.to || '',
        'data-ok': ok ? '1' : '0',
      },
      h('span', { class: 'sfm-n' }, '#' + (at + 1)),
      h('code', { class: 'sfm-from' }, r.from || ''),
      h('span', { class: 'sfm-arrow' }, '←'),
      h('code', { class: 'sfm-to' }, r.to || ''),
      ok ? null : h('span', { class: 'sfm-why', 'data-move-why': '' }, r.why || 'سطر مش سليم'),
    );
  }

  /** الصفوف: المنشورة، أو نتيجة الفحص لو فيه فحص. */
  function renderRows() {
    const list = st.checked || st.rows;
    if (!list.length) return h('p', { class: 'sfd-note', 'data-moves-empty': '' }, 'مفيش تحويلات لسه.');
    const bad = list.filter((r) => r.ok === false).length;
    return [
      bad
        ? h(
          'p',
          { class: 'sfd-note sfm-sum', 'data-moves-bad': String(bad) },
          'الدفعة فيها ' + bad + ' سطر مش سليم — مفيش حاجة هتتحفظ غير لما يتصلّح. السطر مكتوب برقمه تحت.',
        )
        : null,
      h('ul', { class: 'sfm-list', 'data-moves-list': '' }, list.map(rowNode)),
    ];
  }

  function view() {
    if (!st.rows.length && !st.busy) load();
    return [
      h(
        'div',
        { class: 'sfm' },
        h('h3', { class: 'sfd-h' }, 'التحويلات'),
        h(
          'p',
          { class: 'sfd-note' },
          'المسار القديم بيوصل للمسار الجديد بـ301. الهدف لازم يكون مسار على موقعنا وبيفتح.',
        ),
        st.err ? h('p', { class: 'sfd-note sfm-err', 'data-moves-err': '' }, st.err) : null,
        h(
          'div',
          { class: 'sfm-bar' },
          h('input', {
            class: 'sfm-ask',
            'data-moves-ask': '',
            value: st.ask,
            placeholder: 'دوّر على مسار…',
            oninput: (e) => {
              st.ask = e.target.value;
            },
          }),
          h('button', { class: 'sf-btn', 'data-moves-check': '', onclick: () => check() }, 'افحص'),
          h('button', { class: 'sf-btn sf-btn-gold', 'data-moves-save': '', onclick: () => save() }, 'احفظ السليم بس'),
          st.said ? h('span', { class: 'sfm-said', 'data-moves-said': '' }, st.said) : null,
        ),
        ...(Array.isArray(renderRows()) ? renderRows() : [renderRows()]),
      ),
    ];
  }

  /** قراية القايمة من الداتابيز. */
  async function load() {
    st.busy = true;
    try {
      const out = await window.IBShop.moveList(st.ask);
      st.rows = Array.isArray(out) ? out : [];
      st.checked = null;
      st.err = '';
    } catch (e) {
      st.err = 'القايمة ماجتش من الداتابيز — مش «مفيش تحويلات».';
    } finally {
      st.busy = false;
      redraw();
    }
  }

  /** الفحص قبل الحفظ: كل سطر بقراره وسببه. */
  async function check() {
    try {
      const rows = await window.IBShop.moveCheck(st.rows.map((r) => ({ from: r.from, to: r.to })));
      st.checked = Array.isArray(rows) ? rows : [];
      st.said = '';
      st.err = '';
    } catch (e) {
      st.err = 'الفحص ماجاش — مفيش حفظ قبل ما ييجي.';
    }
    redraw();
  }

  /** الحفظ: الدالة بترفض الدفعة كلها لو سطر غلط، والشاشة بتقول السبب. */
  async function save() {
    try {
      const out = await window.IBShop.moveSave(st.rows.map((r) => ({ from: r.from, to: r.to })));
      const bad = (out && out.bad) || [];
      if (bad.length) {
        st.checked = bad;
        st.said = 'مفيش حاجة اتحفظت: ' + bad.length + ' سطر مش سليم.';
      } else {
        st.said = 'اتحفظ ' + ((out && out.saved) || 0) + ' تحويل.';
        st.checked = null;
        await load();
      }
    } catch (e) {
      st.err = 'الحفظ مارجعش — مفيش تأكيد إنه اتحفظ.';
    }
    redraw();
  }

  function redraw() {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  }

  window.IBStoreMoves = { view, state: st, load, check, save, renderRows };
})();
