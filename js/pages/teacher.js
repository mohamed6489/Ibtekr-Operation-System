/* «المعلم الذكي» — his answer in a chat (docs/superpowers/plans/2026-11-28-teacher.md). Not a block.
   A «إزاي…» to the teacher (his tab in «الذكاء الاصطناعي») or to «المدير العام» (the header) = the live tutorial on the screen (IBTour)
   and, in the chat, this card: what is being shown, its steps in short, «ابدأ الشرح تاني» and «الخطوات مكتوبة» (the written steps in a
   small popup — no pictures). A «إزاي…» the tours don't know = the list to pick from.
   The settings (Safwat 1 Dec — docs/superpowers/plans/2026-12-01-dec1-requests.md phase 5): the list's settings part is the settings
   page's own split (its tabs, its cards — IBTourSteps.settingsMap), each member sees what he may edit; a settings card has «افتح المكان
   في الإعدادات» — the section opens by the page's own state and the thing is marked, nothing is pressed or saved; a tour the member has
   no right to do says he needs the admin.
     IBTeacher.card(id, o)   → the card (o.start() — how this chat starts the tour: the header closes its panel first)
     IBTeacher.menu(onPick)  → the tours to pick from, by element
     IBTeacher.may(id) / lead(id) → may the member do it, and the chat's line over the card
     IBTeacher.openPlace(id) → the place in the settings, marked
     IBTeacher.intro()       → his first words */
(function (root) {
  'use strict';
  const w = root;
  const U = () => w.IBUI; const T = () => w.IBTourSteps;
  const INTRO = 'أنا المعلم الذكي — اسألني «إزاي…» في أي حاجة في السيستم (إزاي أضيف منتج · إزاي أوافق على طلب سحب · إزاي أطلع تقرير)، وأنا أشرحهالك على الشاشة نفسها: العلامة الدهبي بتوريك تدوس فين، ولما تدوس بتنقل للي بعدها. أنا مابدوسش ولا بحفظ حاجة بدالك.';
  // 2026-11-30-teacher-to-the-end.md: the bulk bar's tours (several products at once); the settings' own come from the page's split
  const GROUPS = [['المنتجات', ['add.product', 'edit.product', 'delete.product']],
    ['مجموعة منتجات مرة واحدة', ['bulk.edit', 'bulk.price', 'bulk.stock', 'bulk.brand', 'bulk.maker', 'bulk.category', 'bulk.draft', 'bulk.pending', 'bulk.publish', 'bulk.delete']],
    ['المبتكرين', ['add.maker', 'edit.maker', 'delete.maker', 'settle.maker']],
    ['طلبات السحب', ['approve.withdraw', 'reject.withdraw']], ['الأرقام المالية', ['add.money', 'edit.money', 'delete.money']], ['الأقسام', ['add.category', 'edit.category', 'delete.category']],
    ['الفريق', ['add.member', 'edit.member', 'delete.member']], ['الأوردرات', ['add.order', 'edit.order', 'delete.order']], ['الأوردرات الفرعية', ['add.sub', 'edit.sub', 'delete.sub']],
    ['التصميمات', ['add.design', 'edit.design', 'delete.design']], ['العملاء', ['add.customer', 'edit.customer', 'delete.customer']],
    ['طلبات الإجازة والسلفة', ['add.hr', 'edit.hr', 'delete.hr']], ['المخزن', ['add.lot', 'edit.lot', 'delete.lot']], ['البراندات', ['add.brand', 'edit.brand', 'delete.brand']], ['التقارير', ['report']],
    ['الذكاء الاصطناعي', ['add.ai']]];
  const capMark = () => (w.IBTour && w.IBTour.capIcon ? w.IBTour.capIcon() : null);
  const may = (id) => { const S = T(); return !S || !S.may || S.may(id); };
  const placeOf = (id) => { const S = T(); return S && S.placeOf ? S.placeOf(id) : null; };
  const LEAD = 'هشرحهالك على الشاشة نفسها — اتبع العلامة الدهبي:'; const LEAD_NO = 'ده من الإعدادات — والإعدادات بيعدّلها الأدمن بس:';
  const lead = (id) => (may(id) ? LEAD : LEAD_NO);
  // the written steps: the tour's own, to its end (2026-11-30-teacher-to-the-end.md), else the guide's words (IBHowTo)
  function written(id) {
    const u = U(); const H = w.IBHowTo; const g = H && H.GUIDES ? H.GUIDES[id] : null; const title = (T() && T().titleOf(id)) || (g && g.title) || 'الخطوات';
    const mine = T() ? T().textsOf(id) : []; const lines = mine.length ? mine : g ? g.steps.map((s) => s.text) : [];
    if (!u || !u.Modal) return;
    u.Modal({ title, body: [u.h('ol', { class: 'tch-written', 'data-tch-written': id }, lines.map((t) => u.h('li', null, t)))] });
  }

  // ---- «افتح المكان في الإعدادات»: the section by the page's own state (its api — never a press), then a golden mark on the thing
  let spot = null; let spotRaf = 0; let spotOff = null;
  function unmark() { w.cancelAnimationFrame(spotRaf); if (spot) { spot.remove(); spot = null; } if (spotOff) { spotOff(); spotOff = null; } }
  function mark(el0, id, find) {
    unmark(); const d = w.document; let el = el0;
    const calm = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const see = (how) => { try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: how }); } catch (e) { /* an old browser */ } };
    const out = () => { const r = el.getBoundingClientRect(); return r.bottom < 60 || r.top > (w.innerHeight || 800) - 40; };
    see(calm ? 'auto' : 'smooth'); let seeAt = Date.now() + 700; // the page may draw itself again under the scroll (its data landed): looked at once more
    spot = d.createElement('div'); spot.className = 'tch-spot'; spot.setAttribute('data-tch-spot', id); spot.setAttribute('aria-hidden', 'true');
    const tag = d.createElement('span'); tag.className = 'tch-spot-tag'; tag.textContent = 'هنا'; spot.append(tag); d.body.append(spot);
    const until = Date.now() + 9000;
    // the page drew itself again (its data landed): the same thing, found again
    const place = () => { if (!spot) return; if (Date.now() > until) { unmark(); return; }
      if (!el.isConnected) { let again = null; try { again = find ? find() : null; } catch (e) { again = null; } if (again && again.isConnected) { el = again; seeAt = Date.now() + 250; } else { spot.style.opacity = '0'; spotRaf = w.requestAnimationFrame(place); return; } }
      spot.style.opacity = '1'; if (seeAt && Date.now() > seeAt) { seeAt = 0; if (out()) see('auto'); }
      const r = el.getBoundingClientRect(); const pad = 6; Object.assign(spot.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
      spotRaf = w.requestAnimationFrame(place); };
    place();
    // the member's own press, an Esc or another page: the mark has done its job
    const off = () => unmark(); const t = w.setTimeout(() => { d.addEventListener('click', off, true); d.addEventListener('keydown', off, true); w.addEventListener('hashchange', off); }, 400);
    spotOff = () => { w.clearTimeout(t); d.removeEventListener('click', off, true); d.removeEventListener('keydown', off, true); w.removeEventListener('hashchange', off); };
  }
  function openPlace(id) {
    const P = placeOf(id); if (!P || !may(id)) return false;
    if (w.IBTour && w.IBTour.running && w.IBTour.running()) w.IBTour.stop(false);
    if (P.sec) {
      const pg = w.IBPages && w.IBPages.all ? w.IBPages.all().settings : null; const api = pg && pg.api;
      if (api && api.openSection) api.openSection(P.sec, P.sub || ''); else w.location.hash = '#settings-' + P.sec;
    }
    let n = 0; const K = w.IBKit;
    const tick = () => { let el = null; try { el = P.find(); } catch (e) { el = null; }
      if (el && el.isConnected && el.getBoundingClientRect().width > 1) { mark(el, id, P.find); return; }
      if (++n < 50) w.setTimeout(tick, 120); else if (K && K.toast) K.toast('فتحتلك «' + P.label + '» — اللي بتدوّر عليه في الصفحة دي.', 'info'); };
    w.setTimeout(tick, 60);
    return true;
  }

  function card(id, o) {
    const u = U(); const S = T(); if (!u || !S) return null; const { h } = u; const x = o || {};
    const title = S.titleOf(id); const steps = S.textsOf(id);
    if (!may(id)) { // the settings are the admin's: no tour, no place — who to ask
      const P = S.placeOf ? S.placeOf(id) : null;
      return h('div', { class: 'tch-card tch-need', 'data-tch-card': id, 'data-tch-need': 'admin' },
        h('div', { class: 'tch-t' }, h('span', { class: 'tch-av' }, capMark()), h('b', null, title)),
        h('p', { class: 'tch-need-p' }, 'ده بيتعمل من «' + ((P && P.label) || 'الإعدادات') + '» — والإعدادات بيعدّلها الأدمن بس. محتاج الأدمن يعملهالك، أو يديك الصلاحية.'));
    }
    const live = w.IBTour && w.IBTour.running() === id; const P = placeOf(id);
    const start = () => { if (x.start) x.start(id); else if (w.IBTour) w.IBTour.start(id); };
    return h('div', { class: 'tch-card', 'data-tch-card': id },
      h('div', { class: 'tch-t' }, h('span', { class: 'tch-av' }, capMark()), h('b', null, 'شرح لايف: ' + title)),
      h('ol', { class: 'tch-steps' }, steps.map((t, i) => h('li', { class: i === 0 ? 'on' : '' }, t))),
      h('p', { class: 'tch-live' + (live ? ' on' : '') }, h('i'), live ? 'الشرح شغّال على الشاشة — اتبع العلامة الدهبي' : 'الشرح بيتعمل على الشاشة نفسها — العلامة الدهبي بتوريك تدوس فين'),
      h('div', { class: 'tch-acts' },
        u.Button({ size: 'sm', type: 'primary', icon: 'play', label: live ? 'ابدأ من الأول' : 'ابدأ الشرح', attrs: { 'data-tch-start': id }, onClick: start }),
        P ? u.Button({ size: 'sm', icon: 'external', label: P.sec ? 'افتح المكان في الإعدادات' : 'علّملي على المكان', attrs: { 'data-tch-open': id, title: P.label }, onClick: () => { if (x.open) x.open(id); else openPlace(id); } }) : null,
        h('button', { type: 'button', class: 'linkish tch-link', 'data-tch-written-open': id, onClick: () => written(id) }, 'الخطوات مكتوبة')));
  }
  const chip = (S, h, id, onPick) => h('button', { type: 'button', class: 'chip tch-chip', 'data-tch-pick': id, onClick: () => onPick(id) }, S.titleOf(id).replace(/^إزاي /, ''));
  function menu(onPick) {
    const u = U(); const S = T(); if (!u || !S) return null; const { h } = u;
    const groups = GROUPS.map(([label, ids]) => h('div', { class: 'tch-grp' }, h('small', { class: 'help' }, label),
      h('div', { class: 'tch-chips' }, ids.filter((id) => S.get && S.titleOf(id)).map((id) => chip(S, h, id, onPick)))));
    // the settings: the page's tabs, and under each its cards — the member's own (what he may edit); the rest is the admin's
    const map = S.settingsMap ? S.settingsMap() : []; let hidden = 0;
    const sets = map.map((g) => { const secs = g.sections.map((s) => { const ids = s.tours.filter((id) => S.titleOf(id)); const mine = ids.filter(may); hidden += ids.length - mine.length;
      return mine.length ? h('div', { class: 'tch-set-sec', 'data-tch-set-sec': s.id }, h('b', { class: 'tch-set-name' }, s.name), h('div', { class: 'tch-chips' }, mine.map((id) => chip(S, h, id, onPick)))) : null; }).filter(Boolean);
      return secs.length ? h('div', { class: 'tch-set-grp', 'data-tch-set-grp': g.group }, h('small', { class: 'help' }, 'الإعدادات › ' + g.group), secs) : null; }).filter(Boolean);
    const rest = hidden ? h('p', { class: 't-small help tch-set-rest', 'data-tch-set-rest': '' }, 'باقي الإعدادات بيعدّلها الأدمن بس — لو محتاج حاجة منها كلّم الأدمن.') : null;
    return h('div', { class: 'tch-menu', 'data-tch-menu': '' }, groups, sets.length || rest ? h('div', { class: 'tch-set', 'data-tch-set': '' }, sets, rest) : null);
  }
  w.IBTeacher = { card, menu, intro: () => INTRO, written, GROUPS, may, lead, openPlace, unmark };
})(typeof window !== 'undefined' ? window : globalThis);
