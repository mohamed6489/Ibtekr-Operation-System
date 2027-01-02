// «إيميلات الأوردر» — الستة في مستند واحد (brief-SF-027 §2): الموضوع والجملة والزرار ومفتاح التشغيل لكل نوع،
// باللغتين. النشر بيطلع الستة مع بعض — عشان الزبون مايقراش صوتين في نفس الأوردر.
// المتغيّرات المسموحة في الكلام (ستة، مكتوبة في store-mail.js): {الاسم} · {رقم_الأوردر} · {الإجمالي} ·
// {وقت_التوصيل} · {رقم_التتبع} · {رابط_المتابعة}.
(function () {
  'use strict';
  const { h } = window.IBUI; // زي store-doc.js: `h` مش global
  const doc = () =>
    window.IBStoreDoc.make({
      kind: 'mails',
      key: '',
      title: 'إيميلات الأوردر',
      note: 'الستة بيطلعوا مع بعض: كل نوع ليه موضوعه وجملته وزراره، ومفتاح لوحده',
      site: window.IBSITE || 'https://ibtekr.club',
      can: () => (window.IBShop ? window.IBShop.can().view : false),
    });
  const one = { st: null, made: null, kind: 'placed', lang: 'ar' };

  /**
   * المعاينة: إطار `srcdoc` بـ`sandbox` فاضي — خامل تمامًا (مفيش سكربت ولا same-origin)، لأن اللي جوّه
   * HTML كتبه التاجر. والـHTML نفسه من `IBStoreMail.preview` = نفس `build` اللي المُرسِل بيستخدمه.
   */
  function mailPreview(st, draw) {
    const lib = window.IBStoreMail;
    if (!lib || typeof lib.preview !== 'function') return null;
    const doc = st.draft || st.live || {};
    const words = lib.wordsFor(doc, one.kind, one.lang);
    const out = lib.preview({ kind: one.kind, lang: one.lang, words, site: window.IBSITE || 'https://ibtekr.club' });
    const pick = (field, list, cur, label) =>
      h(
        'label',
        { class: 'sfd-pick' },
        label,
        h('select', {
          ['data-preview-' + field]: '',
          onchange: (e) => {
            one[field] = e.target.value;
            draw();
          },
        }, list.map((v) => h('option', { value: v, selected: v === cur }, v))),
      );
    return h(
      'section',
      { class: 'sfd-preview', 'data-mail-preview': '' },
      h('h3', { class: 'sfd-h' }, 'شكل الرسالة عند الزبون'),
      h(
        'div',
        { class: 'sfd-picks' },
        pick('kind', window.IBStoreMails.KINDS, one.kind, 'النوع'),
        pick('lang', ['ar', 'en'], one.lang, 'اللغة'),
      ),
      h('iframe', {
        class: 'sfd-frame',
        'data-mail-frame': '',
        srcdoc: out.html,
        sandbox: out.sandbox,
        title: 'معاينة الإيميل',
        style: 'width:100%;height:560px;border:1px solid #e3e3e3;background:#fff',
      }),
      h('p', { class: 'sfd-note' }, 'دي نفس الرسالة اللي بتتبعت بالحرف، على أوردر وهمي.'),
    );
  }
  const made = () => (one.made || (one.made = doc()));

  /** الشاشة: نفس نموذج المستند المشترك، بعنوانها هي. */
  function view() {
    const d = made();
    if (!d.st.loaded && !d.st.loading) d.load();
    return window.IBStoreDoc.screen(
      {
        kind: 'mails',
        title: 'إيميلات الأوردر',
        note: 'الستة بيطلعوا مع بعض: كل نوع ليه موضوعه وجملته وزراره، ومفتاح لوحده',
        can: () => (window.IBShop ? window.IBShop.can().view : false),
        save: d.save,
        publish: d.publish,
        look: d.look,
        preview: mailPreview,
      },
      d.st,
      d.draw,
    );
  }

  window.IBStoreMails = {
    view,
    made,
    preview: mailPreview,
    KINDS: ['placed', 'confirmed', 'shipped', 'done', 'cancelled', 'refunded'],
  };
})();
