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
  const INTRO = 'أنا المعلم الذكي — اسألني «إزاي…» في أي حاجة في السيستم (إزاي أضيف منتج · إزاي أوافق على طلب سحب · إزاي أطلع تقرير)، وأنا أشرحهالك على الشاشة نفسها: العلامة الدهبي بتوريك تدوس فين، ولما تدوس بتنقل للي بعدها. واسألني «يعني إيه…» أو «فين…» أو «… بيعمل إيه» عن أي صفحة أو تاب أو كارت، أو «اشرحلي الصفحة دي». أنا مابدوسش ولا بحفظ حاجة بدالك.';
  // 2026-11-30-teacher-to-the-end.md: the bulk bar's tours (several products at once); the settings' own come from the page's split
  const GROUPS = [['المنتجات', ['add.product', 'edit.product', 'delete.product']],
    ['الطقم (عرض مجمّع)', ['add.bundle']], // B2 (28 Dec): pieces that already live on the site, sold together at one offer price
    ['المنتجات بالكلام', ['ai.products.move', 'ai.products.draft', 'ai.products.add']],
    ['مجموعة منتجات مرة واحدة', ['bulk.edit', 'bulk.price', 'bulk.stock', 'bulk.brand', 'bulk.maker', 'bulk.category', 'bulk.draft', 'bulk.pending', 'bulk.publish', 'bulk.delete']],
    ['المبتكرين', ['add.maker', 'edit.maker', 'delete.maker', 'settle.maker', 'maker.label']],
    ['طلبات السحب', ['approve.withdraw', 'reject.withdraw']], ['الأرقام المالية', ['add.money', 'edit.money', 'delete.money']],
    // phase 2b (2026-12-06-teacher-everything.md): what came after the first tours — the subscriptions' ⋮, a member's day by day and a
    // salary's numbers, the orders' quick filters and archive (below), the bell, a custom report
    ['الاشتراكات', ['sub.add', 'sub.renew', 'sub.edit', 'sub.hold', 'sub.pause', 'sub.resume', 'sub.cycle', 'sub.delete']], ['الأقسام', ['add.category', 'edit.category', 'delete.category']],
    ['الفريق', ['add.member', 'edit.member', 'delete.member']], ['الحضور والمرتبات', ['hr.log', 'hr.payedit']],
    ['الطرف التالت', ['tp.enter', 'tp.rate', 'tp.price', 'tp.unlink', 'tp.sheet', 'tp.settings']],
    ['الأوردرات', ['add.order', 'edit.order', 'delete.order', 'ord.quick', 'ord.quick.edit', 'ord.archive', 'ord.unarchive']], ['الأوردرات الفرعية', ['add.sub', 'edit.sub', 'delete.sub']],
    ['التصميمات', ['add.design', 'edit.design', 'delete.design']], ['العملاء', ['add.customer', 'edit.customer', 'delete.customer']], ['الرسايل', ['cs.msg.delete']],
    ['شرايح العملاء والحملات', ['seg.add', 'camp.add', 'camp.pause', 'camp.live', 'camp.number', 'camp.safety']], // 2026-12-22-campaign-safety.md
    ['طلبات الإجازة والسلفة', ['add.hr', 'edit.hr', 'delete.hr']], ['المخزن', ['add.lot', 'edit.lot', 'delete.lot', 'count.add', 'count.cancel']], ['تخيّل', ['imagine.look', 'imagine.buttons', 'imagine.shop', 'imagine.on']], ['بوابة المبتكرين', ['portal.decide', 'portal.approvers', 'portal.welcome', 'portal.sendlogin']], ['البراندات', ['add.brand', 'edit.brand', 'delete.brand']], ['البائع الذكي', ['seller.words', 'seller.occasion', 'seller.offer']], // seller-words-0326-review §4-1: one place for the words, and its two popups
    ['التقارير', ['report', 'report.custom', 'report.build', 'report.who', 'report.whatsapp', 'report.off']], ['الجرس', ['bell.read', 'report.read']], // 0320 (28 Dec): the weekly report's five walks
    ['الذكاء الاصطناعي', ['add.ai', 'photo.find', 'legal.ask']], // 0322 (28 Dec): the legal assistant
    // «الرد الآلي» — its page's own actions (2026-12-06-teacher-everything.md phase 2; its quick replies are its settings' — the settings list)
    ['الرد الآلي', ['ar.add.reply', 'ar.add.ask', 'ar.add.req', 'ar.edit', 'ar.delete', 'ar.move', 'ar.sub', 'ar.toggle', 'ar.bulk', 'ar.try', 'ar.learn']]];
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
    // a group whose tours are not written yet has no heading («الطرف التالت» was one with nothing under it)
    const groups = GROUPS.map(([label, ids]) => [label, ids.filter((id) => S.get && S.titleOf(id))]).filter(([, ids]) => ids.length)
      .map(([label, ids]) => h('div', { class: 'tch-grp' }, h('small', { class: 'help' }, label), h('div', { class: 'tch-chips' }, ids.map((id) => chip(S, h, id, onPick)))));
    // the settings: the page's tabs, and under each its cards — the member's own (what he may edit); the rest is the admin's
    const map = S.settingsMap ? S.settingsMap() : []; let hidden = 0;
    const sets = map.map((g) => { const secs = g.sections.map((s) => { const ids = s.tours.filter((id) => S.titleOf(id)); const mine = ids.filter(may); hidden += ids.length - mine.length;
      return mine.length ? h('div', { class: 'tch-set-sec', 'data-tch-set-sec': s.id }, h('b', { class: 'tch-set-name' }, s.name), h('div', { class: 'tch-chips' }, mine.map((id) => chip(S, h, id, onPick)))) : null; }).filter(Boolean);
      return secs.length ? h('div', { class: 'tch-set-grp', 'data-tch-set-grp': g.group }, h('small', { class: 'help' }, 'الإعدادات › ' + g.group), secs) : null; }).filter(Boolean);
    const rest = hidden ? h('p', { class: 't-small help tch-set-rest', 'data-tch-set-rest': '' }, 'باقي الإعدادات بيعدّلها الأدمن بس — لو محتاج حاجة منها كلّم الأدمن.') : null;
    return h('div', { class: 'tch-menu', 'data-tch-menu': '' }, groups, sets.length || rest ? h('div', { class: 'tch-set', 'data-tch-set': '' }, sets, rest) : null);
  }
  // ---- «إيه ده / فين ده / بيعمل إيه» about any page, tab or card (Safwat 6 Dec — «اي سوال في اي حاجة ليها علاقة باي صفحة او عنصر في
  // السيستم عنوا ليها اجابة»; 2026-12-06-teacher-everything.md): the answer from the system's map (IBTeachMap) — where it is, what it
  // shows, «وريني على الشاشة» (a live tour to it: the page, the tab, the card — the member presses, the teacher never does), the tab
  // walked card by card, the «إزاي…» tours about it, and the other places with the same name
  const M = () => w.IBTeachMap;
  // a page the member does not see in the side menu (its view right is «مش مسموح») has no «وريني»; «ملفي» and the header are everyone's
  const pageSeen = (pg) => { if (!pg || pg === 'profile' || pg === 'header') return true; const d = w.document; return !d || !d.querySelector('.sidebar') || !!d.querySelector('.sidebar .nav-item[data-page="' + pg + '"]'); };
  function ask(text) {
    const T = M(); const d = T && T.detect ? T.detect(text) : null; if (!d) return null;
    let id = d.id; if (id === 'here') id = T.hereId() || 'menu';
    if (id === 'menu') return { id, lead: 'دي صفحات السيستم — اختار صفحة وأنا أوريك تاباتها وكروتها، أو اسألني عن أي حاجة باسمها:' };
    const e = T.get(id); if (!e) return null;
    return { id, lead: e.kind === 'term' ? 'معنى «' + e.name + '» في السيستم:' : e.kind === 'kit' ? 'زرار «' + e.name + '» — بتلاقيه في أكتر من صفحة:'
      : e.kind === 'button' ? 'ده زرار في «' + e.path.slice(0, -1).join(' › ') + '»:' : (e.path.length > 1 ? 'ده في «' + e.path.slice(0, -1).join(' › ') + '»:' : 'دي صفحة «' + e.name + '»:') };
  }
  const placeIds = (id) => ({ one: 'place:' + id, all: 'place:' + id + '/all' });
  function place(id, o) {
    const u = U(); const T = M(); const S = T2(); if (!u || !T) return null; const { h } = u; const x = o || {};
    const start = (tid) => { if (x.start) x.start(tid); else if (w.IBTour) w.IBTour.start(tid); };
    const chip = (label, tid, attrs) => h('button', Object.assign({ type: 'button', class: 'chip tch-chip', onClick: () => start(tid) }, attrs || {}), label);
    if (id === 'menu') { // the system: every page of the map, its tabs under it
      const pages = T.entries().filter((e) => e.kind === 'page' && pageSeen(e.page));
      return h('div', { class: 'tch-card tch-place', 'data-tch-place': 'menu' }, h('div', { class: 'tch-t' }, h('span', { class: 'tch-av' }, capMark()), h('b', null, 'خريطة السيستم')),
        h('div', { class: 'tch-map' }, pages.map((p) => { const tabs = T.entries().filter((e) => e.kind === 'tab' && e.parent === p.id);
          return h('details', { class: 'tch-map-p', 'data-tch-map': p.page }, h('summary', null, p.name), h('p', { class: 'tch-txt' }, p.text),
            h('div', { class: 'tch-chips' }, chip('وريني الصفحة', placeIds(p.id).one, { 'data-tch-go': p.id }), tabs.map((t) => chip(t.name, placeIds(t.id).all, { 'data-tch-go': t.id })))); })));
    }
    const e = T.get(id); if (!e) return null;
    const seen = pageSeen(e.page); const mayIt = !S || !S.may || S.may(placeIds(id).one);
    const leaf = e.kind === 'card' || e.kind === 'button' || e.kind === 'kit'; const flat = e.kind === 'term' || e.kind === 'kit'; // a word / a kit button: no one place to walk to
    const kids = leaf ? [] : T.entries().filter((c) => c.parent === e.id && (c.kind === 'card' || c.kind === 'tab' || c.kind === 'sub') && !c.part);
    const btns = leaf ? [] : T.entries().filter((c) => c.parent === e.id && c.kind === 'button'); // the tab's (or the page's own) buttons — phase 3
    // the same name elsewhere — not its own card under it nor the tab it sits in (they are «اللي فيه» / the path already)
    const others = T.named(e.name).filter((c) => c.id !== e.id && c.kind !== 'term' && c.parent !== e.id && c.id !== e.parent);
    const tours = (e.tours || []).filter((tid) => S && S.titleOf && S.titleOf(tid));
    const where = (e.where || []).map((wid) => T.get(wid)).filter(Boolean);
    const note = !seen ? 'الصفحة دي مش ظاهرة عندك — محتاج صلاحيتها من الأدمن.' : !mayIt ? 'ده من الإعدادات — والإعدادات بيعدّلها الأدمن بس.' : e.cond ? 'ملحوظة: ' + T.condWord(e.cond) + '.' : '';
    return h('div', { class: 'tch-card tch-place', 'data-tch-place': id },
      h('div', { class: 'tch-t' }, h('span', { class: 'tch-av' }, capMark()), h('b', null, e.name)),
      e.path.length > 1 ? h('div', { class: 'tch-path', 'data-tch-path': '' }, e.path.slice(0, -1).map((s, i) => [i ? h('span', { class: 'sep', 'aria-hidden': 'true' }, '›') : null, h('span', null, s)])) : null,
      h('p', { class: 'tch-txt', 'data-tch-txt': '' }, e.text),
      note ? h('p', { class: 'tch-note t-small' }, note) : null,
      flat ? null : h('div', { class: 'tch-acts' },
        seen && mayIt ? u.Button({ size: 'sm', type: 'primary', icon: 'eye', label: 'وريني على الشاشة', attrs: { 'data-tch-show': id }, onClick: () => start(placeIds(id).one) }) : null,
        seen && mayIt && kids.filter((c) => c.kind === 'card').length > 1 && (e.kind === 'tab' || e.kind === 'sub') ? u.Button({ size: 'sm', icon: 'play', label: 'اشرحلي التاب كله', attrs: { 'data-tch-all': id }, onClick: () => start(placeIds(id).all) }) : null,
        seen && mayIt ? h('button', { type: 'button', class: 'linkish tch-link', 'data-tch-written-open': placeIds(id).one, onClick: () => written(placeIds(id).one) }, 'الخطوات مكتوبة') : null),
      kids.length && seen && mayIt ? h('div', { class: 'tch-sub' }, h('small', { class: 'help' }, e.kind === 'page' ? 'تاباتها' : 'اللي فيه'), h('div', { class: 'tch-chips' }, kids.map((c) => chip(c.name, placeIds(c.id).one, { 'data-tch-go': c.id })))) : null,
      btns.length && seen && mayIt ? h('div', { class: 'tch-sub' }, h('small', { class: 'help' }, 'الزراير'), h('div', { class: 'tch-chips', 'data-tch-btns': '' }, btns.map((c) => chip(c.name, placeIds(c.id).one, { 'data-tch-go': c.id })))) : null,
      where.length ? h('div', { class: 'tch-sub' }, h('small', { class: 'help' }, 'بتلاقيه في'), h('div', { class: 'tch-chips' }, where.filter((c) => pageSeen(c.page)).map((c) => chip(c.path.join(' › '), placeIds(c.id).one, { 'data-tch-go': c.id })))) : null,
      tours.length ? h('div', { class: 'tch-sub' }, h('small', { class: 'help' }, 'إزاي…'), h('div', { class: 'tch-chips' }, tours.map((tid) => chip(S.titleOf(tid).replace(/^إزاي /, ''), tid, { 'data-tch-pick': tid })))) : null,
      others.length ? h('div', { class: 'tch-sub' }, h('small', { class: 'help' }, 'كمان موجود في'), h('div', { class: 'tch-chips' }, others.filter((c) => pageSeen(c.page)).map((c) => chip(c.path.slice(0, -1).join(' › ') || c.name, placeIds(c.id).one, { 'data-tch-go': c.id })))) : null);
  }
  function T2() { return w.IBTourSteps; }
  w.IBTeacher = { card, menu, intro: () => INTRO, written, GROUPS, may, lead, openPlace, unmark, ask, place };
})(typeof window !== 'undefined' ? window : globalThis);
