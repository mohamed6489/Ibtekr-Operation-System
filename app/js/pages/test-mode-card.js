/* «وضع الاختبار» — the card in «الإعدادات › الربط بالمنصات › الذكاء الاصطناعي و API» (phase ط3 — Safwat 6 Dec: «الاختبار … التشغيل من
   الربط بالمنصات»; docs/superpowers/plans/2026-11-30-video-tools.md decision 73). Not a block: block 17 draws it in one line.
   The admin turns it on and off (settings row «test» { on } — IBSettings.save; the server says it to whoever makes campaigns with
   mkt_test_mode, 0229). While it is on, a campaign has a «خليها اختبار» switch on top; a test campaign runs every step on the test tools
   (the server's _shared/test-mode.js — Magnific, Higgsfield, the image makers and ElevenLabs answered in their own shapes) with nothing
   spent and nothing published. Turning it off hides the switch only — a test campaign stays a test one.
     IBTestModeCard.card(redraw)   the card (null for a member who is not the admin) */
(function () {
  'use strict';
  function card(redraw) {
    const U = window.IBUI, K = window.IBKit, S = window.IBSettings; if (!U || !K || !S || !S.can || !S.can().admin) return null;
    const { h, Button } = U; const on = (S.section('test') || {}).on === true;
    const flip = (v) => K.confirm({ title: v ? 'تشغّل وضع الاختبار؟' : 'توقف وضع الاختبار؟', okLabel: v ? 'شغّله' : 'وقفه', okType: v ? 'primary' : 'danger',
      text: v ? 'أي حد بيعمل كامبينات هيلاقي «خليها اختبار» فوق في الكامبين: الكامبين بتمشي بكل خطواتها وأدواتها الحقيقية بالشكل، والردود محاكاة من غير توليد حقيقي ومن غير صرف (السعر بس بيتسأل من الأداة، ببلاش)، والنشر مقفول فيها.'
        : 'مفتاح «خليها اختبار» هيختفي من الكامبينات الجديدة. الكامبينات اللي اتعملت اختبار بتفضل اختبار (من غير نشر).',
      onOk: async () => { const r = await S.save('test', { on: v }); K.toast(r && r.ok ? (v ? 'وضع الاختبار اشتغل' : 'وضع الاختبار وقف') : (r && r.message) || 'ماتحفظش — جرّب تاني', r && r.ok ? 'success' : 'error'); if (r && r.ok) { try { window.dispatchEvent(new CustomEvent('ib:test-mode', { detail: { on: v } })); } catch (e) { /* old browser */ } } if (typeof redraw === 'function') redraw(); } });
    return h('div', { class: 'card integ', 'data-integ': 'test-mode', 'data-test-mode': on ? 'on' : 'off' },
      h('div', { class: 'integ-h' }, h('span', { class: 'vlogo vlogo-md' }, '🧪'), h('div', null, h('b', null, 'وضع الاختبار'), h('div', { class: 't-small' }, 'محاكاة الكامبين من أولها لآخرها من غير صرف ولا نشر')),
        h('span', { class: 'grow' }), K.Tag(on ? 'success' : 'neutral', on ? 'شغّال' : 'متوقف')),
      h('div', { class: 't-small' }, 'الكلام والصور والمشاهد والمقاطع والتعليق والموسيقى والتجميع — بنفس الأدوات والموديلات والمدد، والرد بنفس شكل رد Magnific وHiggsfield، والتكلفة «اختبار — مفيش صرف». الكامبين التجريبية عليها «اختبار» ومش بتتنشر ولا بتتجدول.'),
      h('div', { class: 'acts-inline start' }, Button({ type: on ? 'default' : 'primary', size: 'sm', label: on ? 'وقّف وضع الاختبار' : 'شغّل وضع الاختبار', attrs: { 'data-test-mode-flip': on ? 'off' : 'on' }, onClick: () => flip(!on) })));
  }
  window.IBTestModeCard = { card };
})();
