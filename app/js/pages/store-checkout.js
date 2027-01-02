// «الدفع» — مستند فلوس (brief-SF-024-v1 §3): طرق الدفع بترتيبها، والعربون، والشروط والضمان، والوعد. نفس شاشة المستند
// المشتركة (SF-022)، بمفتاح `store.money`: الطريقة والعربون بيغيّروا اللي الزبون بيدفعه. «عند الاستلام» شغّالة،
// والباقي بيبان «لسه ماتربطش» — الشكل مابيقولش إن طريقة بتتحصّل، ده في الكود.
(function () {
  'use strict';
  const doc = () =>
    window.IBStoreDoc.make({
      kind: 'checkout',
      key: '',
      title: 'الدفع',
      note: 'طرق الدفع والعربون والشروط والضمان',
      site: window.IBSITE || 'https://ibtekr.club',
      can: () => (window.IBShop ? window.IBShop.can().money : false),
    });
  const one = { st: null, made: null };
  const made = () => (one.made || (one.made = doc()));
  function view() {
    const d = made();
    if (!d.st.loaded && !d.st.loading) d.load();
    return window.IBStoreDoc.screen(
      {
        kind: 'checkout',
        title: 'الدفع',
        note: 'طرق الدفع والعربون والشروط والضمان',
        can: () => (window.IBShop ? window.IBShop.can().money : false),
        save: d.save,
        publish: d.publish,
        look: d.look,
      },
      d.st,
      d.draw,
    );
  }
  window.IBStoreCheckout = { view, made };
})();
