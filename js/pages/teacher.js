/* «المعلم الذكي» — his answer in a chat (docs/superpowers/plans/2026-11-28-teacher.md). Not a block.
   A «إزاي…» to the teacher (his tab in «الذكاء الاصطناعي») or to «المدير العام» (the header) = the live tutorial on the screen (IBTour)
   and, in the chat, this card: what is being shown, its steps in short, «ابدأ الشرح تاني» and «الخطوات مكتوبة» (the written steps in a
   small popup — no pictures). A «إزاي…» the tours don't know = the list to pick from.
     IBTeacher.card(id, o)   → the card (o.start() — how this chat starts the tour: the header closes its panel first)
     IBTeacher.menu(onPick)  → the tours to pick from, by element
     IBTeacher.intro()       → his first words */
(function (root) {
  'use strict';
  const w = root;
  const U = () => w.IBUI; const T = () => w.IBTourSteps;
  const INTRO = 'أنا المعلم الذكي — اسألني «إزاي…» في أي حاجة في السيستم (إزاي أضيف منتج · إزاي أوافق على طلب سحب · إزاي أطلع تقرير)، وأنا أشرحهالك على الشاشة نفسها: العلامة الدهبي بتوريك تدوس فين، ولما تدوس بتنقل للي بعدها. أنا مابدوسش ولا بحفظ حاجة بدالك.';
  // 2026-11-30-teacher-to-the-end.md: the bulk bar's tours (several products at once) and the settings' own
  const GROUPS = [['المنتجات', ['add.product', 'edit.product', 'delete.product']],
    ['مجموعة منتجات مرة واحدة', ['bulk.edit', 'bulk.price', 'bulk.stock', 'bulk.brand', 'bulk.maker', 'bulk.category', 'bulk.draft', 'bulk.pending', 'bulk.publish', 'bulk.delete']],
    ['المبتكرين', ['add.maker', 'edit.maker', 'delete.maker', 'settle.maker']],
    ['طلبات السحب', ['approve.withdraw', 'reject.withdraw']], ['الأرقام المالية', ['add.money', 'edit.money', 'delete.money']], ['الأقسام', ['add.category', 'edit.category', 'delete.category']],
    ['الفريق', ['add.member', 'edit.member', 'delete.member']], ['الأوردرات', ['add.order', 'edit.order', 'delete.order']], ['الأوردرات الفرعية', ['add.sub', 'edit.sub', 'delete.sub']],
    ['التصميمات', ['add.design', 'edit.design', 'delete.design']], ['العملاء', ['add.customer', 'edit.customer', 'delete.customer']],
    ['طلبات الإجازة والسلفة', ['add.hr', 'edit.hr', 'delete.hr']], ['المخزن', ['add.lot', 'edit.lot', 'delete.lot']], ['البراندات', ['add.brand', 'edit.brand', 'delete.brand']], ['التقارير', ['report']],
    ['الإعدادات', ['add.integration', 'edit.integration', 'delete.integration', 'add.role', 'edit.role', 'delete.role', 'add.alert', 'edit.alert', 'delete.alert',
      'add.list', 'edit.list', 'delete.list', 'add.ai', 'edit.ai', 'delete.ai', 'add.quick', 'edit.quick', 'delete.quick', 'add.setting', 'edit.setting', 'delete.setting']]];
  const capMark = () => (w.IBTour && w.IBTour.capIcon ? w.IBTour.capIcon() : null);
  // the written steps: the tour's own, to its end (2026-11-30-teacher-to-the-end.md), else the guide's words (IBHowTo)
  function written(id) {
    const u = U(); const H = w.IBHowTo; const g = H && H.GUIDES ? H.GUIDES[id] : null; const title = (T() && T().titleOf(id)) || (g && g.title) || 'الخطوات';
    const mine = T() ? T().textsOf(id) : []; const lines = mine.length ? mine : g ? g.steps.map((s) => s.text) : [];
    if (!u || !u.Modal) return;
    u.Modal({ title, body: [u.h('ol', { class: 'tch-written', 'data-tch-written': id }, lines.map((t) => u.h('li', null, t)))] });
  }
  function card(id, o) {
    const u = U(); const S = T(); if (!u || !S) return null; const { h } = u; const x = o || {};
    const title = S.titleOf(id); const steps = S.textsOf(id); const live = w.IBTour && w.IBTour.running() === id;
    const start = () => { if (x.start) x.start(id); else if (w.IBTour) w.IBTour.start(id); };
    return h('div', { class: 'tch-card', 'data-tch-card': id },
      h('div', { class: 'tch-t' }, h('span', { class: 'tch-av' }, capMark()), h('b', null, 'شرح لايف: ' + title)),
      h('ol', { class: 'tch-steps' }, steps.map((t, i) => h('li', { class: i === 0 ? 'on' : '' }, t))),
      h('p', { class: 'tch-live' + (live ? ' on' : '') }, h('i'), live ? 'الشرح شغّال على الشاشة — اتبع العلامة الدهبي' : 'الشرح بيتعمل على الشاشة نفسها — العلامة الدهبي بتوريك تدوس فين'),
      h('div', { class: 'tch-acts' },
        u.Button({ size: 'sm', type: 'primary', icon: 'play', label: live ? 'ابدأ من الأول' : 'ابدأ الشرح', attrs: { 'data-tch-start': id }, onClick: start }),
        h('button', { type: 'button', class: 'linkish tch-link', 'data-tch-written-open': id, onClick: () => written(id) }, 'الخطوات مكتوبة')));
  }
  function menu(onPick) {
    const u = U(); const S = T(); if (!u || !S) return null; const { h } = u;
    return h('div', { class: 'tch-menu', 'data-tch-menu': '' }, GROUPS.map(([label, ids]) => h('div', { class: 'tch-grp' }, h('small', { class: 'help' }, label),
      h('div', { class: 'tch-chips' }, ids.filter((id) => S.get && S.titleOf(id)).map((id) => h('button', { type: 'button', class: 'chip tch-chip', 'data-tch-pick': id, onClick: () => onPick(id) }, S.titleOf(id).replace(/^إزاي /, '')))))));
  }
  w.IBTeacher = { card, menu, intro: () => INTRO, written, GROUPS };
})(typeof window !== 'undefined' ? window : globalThis);
