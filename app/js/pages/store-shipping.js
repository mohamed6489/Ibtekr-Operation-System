// «الشحن» — مستند فلوس (brief-SF-024-v1 §2): المناطق ومحافظاتها وأسعار الكلاس، والشحن المجاني. نفس شاشة المستند
// المشتركة (SF-022)، بس بمفتاح `store.money`: تغيير سعر شحن بيغيّر اللي الزبون بيدفعه، فمش `store.edit`.
// الفحص اللي فوق الشكل (محافظة في منطقتين · سعر سالب · منطقة من غير محافظات) في `shop_more_shipping` في الداتابيز،
// والشاشة بتعرض اللي الداتابيز بترجّعه، مش حكم من عندها.
(function () {
  'use strict';
  const doc = () =>
    window.IBStoreDoc.make({
      kind: 'shipping',
      key: '',
      title: 'الشحن',
      note: 'المناطق ومحافظاتها وأسعار الكلاس، والشحن المجاني من مبلغ',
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
        kind: 'shipping',
        title: 'الشحن',
        note: 'المناطق ومحافظاتها وأسعار الكلاس، والشحن المجاني من مبلغ',
        can: () => (window.IBShop ? window.IBShop.can().money : false),
        save: d.save,
        publish: d.publish,
        look: d.look,
      },
      d.st,
      d.draw,
    );
  }
  window.IBStoreShipping = { view, made };
})();
