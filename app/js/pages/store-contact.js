// «التواصل» — the first document on the store panel (brief-SF-022-v1 §1): WhatsApp · phone · mail · hours, the four
// keys of brief-SF-014 §4 and not `code_channel` (the number that sends sign-in codes never reaches the site).
// It is a money document: changing the WhatsApp number turns every customer and every guarantor, so it is published
// with store.money and its publish raises an alert for the admin.
(function () {
  'use strict';
  const K = window.IBKit, U = window.IBUI;
  const doc = () =>
    window.IBStoreDoc.make({
      kind: 'contact',
      key: '',
      title: 'التواصل',
      note: 'الرقم والإيميل والمواعيد اللي بيشوفها العميل على الموقع',
      site: window.IBSITE || 'https://ibtekr.club',
      can: () => (window.IBShop ? window.IBShop.can().money : false),
    });
  const one = { st: null, made: null };
  const made = () => (one.made || (one.made = doc()));

  /** The screen: the shared document form, drawn with «التواصل»'s own title. */
  function view() {
    const d = made();
    if (!d.st.loaded && !d.st.loading) d.load();
    return window.IBStoreDoc.screen(
      {
        kind: 'contact',
        title: 'التواصل',
        note: 'الرقم والإيميل والمواعيد اللي بيشوفها العميل على الموقع',
        can: () => (window.IBShop ? window.IBShop.can().money : false),
        save: d.save,
        publish: d.publish,
        look: d.look,
      },
      d.st,
      d.draw,
    );
  }

  window.IBStoreContact = { view, made };
})();
