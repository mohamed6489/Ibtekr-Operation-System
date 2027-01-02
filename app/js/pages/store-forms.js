// «الفورمز» — الأربعة اللي على الموقع: شغّال ولا لأ، والدور اللي بيستقبل، ولينك عقد المبتكر (brief-SF-030 §2).
// الدور **مابيطلعش للموقع**: `shop_part_forms` بترجّع الاسم والحالة بس، والشاشة دي مكانه.
(function () {
  'use strict';
  const { h } = window.IBUI;
  const KINDS = [
    { id: 'help', label: 'المساعدة', where: 'صفحة المساعدة والمواضيع والتوصيل' },
    { id: 'short', label: 'تواصل سريع', where: '«عننا» و«العضوية»' },
    { id: 'contact', label: 'التواصل', where: 'صفحة التواصل' },
    { id: 'vendor', label: 'انضمام مبتكر', where: 'فورم المبتكرين (إنجليزي)' },
  ];
  // الحالة بتبدأ مبنية من الأنواع نفسها: أول رسمة قبل ما الداتابيز تجيب حاجة مابتقعش
  const st = {
    kinds: Object.fromEntries(KINDS.map((k) => [k.id, { on: true, role: '' }])),
    contract: '',
    saved: '',
    busy: false,
    loaded: false,
    roles: [],
  };

  /** القراية: مستند `forms` المنشور. أول فتحة بس. */
  async function load() {
    if (st.loaded) return st;
    try {
      fromDoc(await window.IBShop.doc('forms', ''));
      st.roles = await window.IBShop.roles();
      st.loaded = true;
    } catch (e) {
      st.saved = 'الإعدادات ماجتش: ' + ((e && e.message) || 'خطأ');
    }
    return st;
  }

  /** الحالة من الداتابيز: كل نوع شغّال ولا لأ، ودوره، ولينك العقد. */
  const fromDoc = (doc) => {
    const both = (doc && doc.both) || {};
    const byName = {};
    for (const one of both.kinds || []) byName[one.name] = one;
    st.contract = both.contract || '';
    st.kinds = Object.fromEntries(KINDS.map((k) => [k.id, {
      on: byName[k.id] ? byName[k.id].on !== false : true,
      role: byName[k.id] ? String(byName[k.id].role || '') : '',
    }]));
    return st;
  };

  /** الحفظ: نفس الشكل اللي `doc-shapes` بتقبله، والقالب بيرجّع الرفض بكلامه. */
  async function save() {
    st.busy = true;
    try {
      const out = await window.IBShop.formSave({
        contract: st.contract,
        kinds: KINDS.map((k) => ({ name: k.id, on: !!st.kinds[k.id].on, role: st.kinds[k.id].role || '' })),
      });
      st.saved = out && out.ok ? 'اتحفظ' : (out && out.why) || 'الحفظ مارجعش بنتيجة';
    } catch (e) {
      st.saved = 'الحفظ ماحصلش: ' + ((e && e.message) || 'خطأ');
    } finally {
      st.busy = false;
    }
    return st.saved;
  }

  /** الدور مكتوب ومش في الأدوار = ناقص (الفاضي = الافتراضي بتاع النوع، مش ناقص). */
  function missingRole(id, role) {
    const name = String(role || '').trim();
    if (!name) return false;
    if (!st.roles.length) return false; // لسه ماجابتش الأدوار: مانقولش حاجة غلط
    return !st.roles.some((r) => r.name === name || r.id === name);
  }

  function row(k) {
    const one = st.kinds[k.id];
    return h(
      'tr',
      { class: 'sff-row', 'data-form-kind': k.id },
      h('td', {}, h('b', {}, k.label), h('span', { class: 'sfd-note' }, ' — ' + k.where)),
      h(
        'td',
        {},
        h(
          'label',
          { class: 'sff-switch' },
          h('input', {
            type: 'checkbox',
            'data-form-on': k.id,
            checked: one.on ? '' : null,
            onchange: (e) => {
              one.on = !!e.target.checked;
            },
          }),
          one.on ? 'شغّال' : 'مقفول',
        ),
      ),
      h(
        'td',
        {},
        h('input', {
          class: 'input',
          'data-form-role': k.id,
          value: one.role,
          placeholder: k.id === 'vendor' ? 'vendors_followup' : 'cs',
          oninput: (e) => {
            one.role = e.target.value;
          },
        }),
        // الدور اللي مش موجود: الطلب بيتعمل ورايح للإدارة — والشاشة بتقولها بكلام، مش بتسيبها تبان شغّالة
        missingRole(k.id, one.role)
          ? h(
            'span',
            { class: 'sff-missing', 'data-form-missing': k.id },
            'الدور «' + one.role + '» مش موجود — الطلبات هتروح للإدارة، والتنبيه بيتفتح',
          )
          : null,
      ),
    );
  }

  function view() {
    if (!st.loaded) load().then(() => window.IBPages.render('shop'));
    return [
      h(
        'div',
        { class: 'sff', 'data-forms-screen': '' },
        h('h3', { class: 'sfd-h' }, 'الفورمز على الموقع'),
        h('p', { class: 'sfd-note' }, 'المقفول مابيظهرش على الموقع. الدور اللي بيستقبل الطلبات مابيطلعش للزوار.'),
        h(
          'div',
          { class: 'scroll-x' },
          h(
            'table',
            { class: 'sff-table' },
            h(
              'thead',
              {},
              h('tr', {}, h('th', {}, 'الفورم'), h('th', {}, 'الحالة'), h('th', {}, 'الدور اللي بيستقبل')),
            ),
            h('tbody', {}, KINDS.map(row)),
          ),
        ),
        h('label', { class: 'sfd-label' }, 'لينك عقد المبتكر (PDF)'),
        h('input', {
          class: 'input',
          'data-form-contract': '',
          value: st.contract,
          placeholder: 'https://…',
          oninput: (e) => {
            st.contract = e.target.value;
          },
        }),
        h(
          'div',
          { class: 'sfd-actions' },
          h('button', {
            class: 'btn',
            'data-form-save': '',
            onclick: () => save().then(() => window.IBPages.render('shop')),
          }, 'حفظ'),
          h('span', { class: 'sff-saved', 'data-form-saved': '' }, st.saved),
        ),
      ),
    ];
  }

  window.IBStoreForms = { view, save, load, fromDoc, missingRole, state: st, KINDS };
})();
