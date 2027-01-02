// «التتبّع» — أرقام المنصات في مستند واحد (brief-SF-028 §3): كل رقم بشكله، والخانة الفاضية = المنصة مش شغّالة.
// النشر بيطلّع تنبيه للأدمن (`tell`)، والشاشة بتقول لكل منصة: شغّالة ولا لأ — قبل الحفظ.
(function () {
  'use strict';
  const { h } = window.IBUI;
  const PLATFORMS = [
    { key: 'meta', label: 'ميتا', of: 'meta' },
    { key: 'tiktok', label: 'تيك توك', of: 'tiktok' },
    { key: 'ga4', label: 'جوجل (GA4)', of: 'ga4' },
    { key: 'ads', label: 'تحويلات جوجل', of: 'ads' },
    { key: 'clarity', label: 'Clarity', of: 'clarity' },
  ];
  const doc = () =>
    window.IBStoreDoc.make({
      kind: 'tracking',
      key: '',
      title: 'التتبّع',
      note: 'كل رقم بشكله، والخانة الفاضية = المنصة مش شغّالة (مفيش سكريبت ومفيش حدث)',
      site: window.IBSITE || 'https://ibtekr.club',
      can: () => (window.IBShop ? window.IBShop.can().view : false),
    });
  const one = { made: null };
  const made = () => (one.made || (one.made = doc()));

  /** حالة كل منصة زي ما هي في المسودة: شغّالة · رقمها مكسور · فاضية. */
  function states(st) {
    const both = ((st.draft || st.live || {}).both) || {};
    return PLATFORMS.map((p) => {
      const v = String(both[p.key] || '').trim();
      const ok = v ? window.IBDocShapes.pixelOk(p.of, v) : null;
      return { ...p, value: v, state: !v ? 'off' : ok ? 'on' : 'bad' };
    });
  }

  function statusLine(st) {
    const list = states(st);
    return h(
      'ul',
      { class: 'sft-state', 'data-track-state': '' },
      list.map((p) =>
        h('li', {
          class: 'sft-' + p.state,
          'data-platform': p.key,
          'data-state': p.state,
        }, p.label + ' — ' + (p.state === 'on' ? 'شغّالة' : p.state === 'bad' ? 'الرقم مكسور' : 'مقفولة'))
      ),
    );
  }

  function view() {
    const d = made();
    if (!d.st.loaded && !d.st.loading) d.load();
    return window.IBStoreDoc.screen(
      {
        kind: 'tracking',
        title: 'التتبّع',
        note: 'كل رقم بشكله، والخانة الفاضية = المنصة مش شغّالة (مفيش سكريبت ومفيش حدث)',
        can: () => (window.IBShop ? window.IBShop.can().view : false),
        save: d.save,
        publish: d.publish,
        look: d.look,
        preview: (st) => statusLine(st),
      },
      d.st,
      d.draw,
    );
  }

  window.IBStoreTrack = { view, made, PLATFORMS, states };
})();
