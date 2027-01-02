// «الفيدز» — عناوين قديمة بالحرف، وكل واحد شكله ولغته ومفتاحه (brief-SF-028 §4).
// تحت كل فيد: كام منتج دخل، وكام لأ وليه (`sf_feed_say`) — عشان التاجر يعرف ليه منتج مش ظاهر لجوجل.
(function () {
  'use strict';
  const { h } = window.IBUI;
  const doc = () =>
    window.IBStoreDoc.make({
      kind: 'feeds',
      key: '',
      title: 'الفيدز',
      note: 'العناوين زي ما هي عند جوجل وميتا وتيك توك بالحرف — تغييرها يقطع الفيد',
      site: window.IBSITE || 'https://ibtekr.club',
      can: () => (window.IBShop ? window.IBShop.can().view : false),
    });
  const one = { made: null, said: {} };
  const made = () => (one.made || (one.made = doc()));

  /**
   * بيقرا كام دخل وكام لأ لكل فيد — مرة واحدة لكل مسار في الجلسة، وبيرجّع هل في جديد.
   * (الرسم بيتنادى تاني بس لو في عدّ جديد، وإلا الشاشة بتلف على نفسها.)
   */
  async function counts(st) {
    const list = (((st.draft || st.live || {}).both || {}).list) || [];
    let changed = false;
    for (const f of list) {
      if (!f || !f.path || one.said[f.path]) continue;
      let r = null;
      try {
        r = await window.IBShop.say(f.path);
      } catch (e) {
        r = null;
      }
      one.said[f.path] = r || { in: null, out: null, why: {} };
      changed = true;
    }
    return changed;
  }

  /** القايمة مش قابلة للتحرير من شاشة المستندات (بترسم `t:'list'` كخانة واحدة) — التاجر لازم يعرف ده من الشاشة نفسها. */
  function noEditor() {
    return h(
      'p',
      { class: 'sfd-note sff-no-editor', 'data-feeds-no-editor': '' },
      'مفيش محرّر صفوف في اللوحة لسه: الفيد اللي متسجّل بيتقرا وينشر زي ما هو، ' +
        'وأي إضافة أو تعديل محتاج حد يشتغل على بيانات الفيدز مباشرة.',
    );
  }

  function said(st) {
    const list = (((st.draft || st.live || {}).both || {}).list) || [];
    if (!list.length) return [h('p', { class: 'sfd-note', 'data-feeds-empty': '' }, 'مفيش فيد لسه.')];
    return h(
      'ul',
      { class: 'sff-said', 'data-feeds-said': '' },
      list.filter(Boolean).map((f) => {
        const c = one.said[f.path];
        const state = f.on === false ? 'off' : 'on';
        const why = c && c.why
          ? Object.entries(c.why).filter(([, n]) => n > 0).map(([k, n]) => k + ' ' + n).join(' · ')
          : '';
        return h(
          'li',
          { class: 'sff-' + state, 'data-feed': f.path, 'data-state': state },
          (f.on === false ? 'مقفول' : 'شغّال') + ' · ' +
            (c ? 'داخل ' + c.in + ' · خارج ' + c.out + (why ? ' (' + why + ')' : '') : 'بنعدّ…'),
        );
      }),
    );
  }

  function view() {
    const d = made();
    if (!d.st.loaded && !d.st.loading) d.load();
    counts(d.st).then((changed) => {
      if (changed) d.draw();
    }).catch(() => {});
    return window.IBStoreDoc.screen(
      {
        kind: 'feeds',
        title: 'الفيدز',
        note: 'العناوين زي ما هي عند جوجل وميتا وتيك توك بالحرف — تغييرها يقطع الفيد',
        can: () => (window.IBShop ? window.IBShop.can().view : false),
        save: d.save,
        publish: d.publish,
        look: d.look,
        // شاشة المستندات بتحوّل اللي بيرجع لنص، فالمعاينة بتترمي في `div` واحد — و`said` بترجّع عقدة واحدة أو أكتر
        preview: (st) => {
          const parts = said(st);
          return h(
            'div',
            { class: 'sff-preview', 'data-feeds-preview': '' },
            ...(Array.isArray(parts) ? parts : [parts]),
          );
        },
        lead: () => noEditor(),
      },
      d.st,
      d.draw,
    );
  }

  window.IBStoreFeeds = { view, made, counts };
})();
