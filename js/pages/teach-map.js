/* «المعلم الذكي» بيعرف السيستم كله (Safwat 6 Dec — «اي سوال في اي حاجة ليها علاقة باي صفحة او عنصر في السيستم عنوا ليها اجابة»;
   docs/superpowers/plans/2026-12-06-teacher-everything.md). Not a block.
   The map: every page of the side menu (and «ملفي», the header) → its tabs → its cards, by the names on the screen, each with its words
   (IBTeachData — app/js/pages/teach-map-data.js); the settings come from the settings' own tours (IBTourSteps.settingsMap — one source).
     IBTeachMap.entries()     → every page / tab / sub-tab / card / term: { id, kind, page, tab, sub, name, text, also, tours, cond, path }
     IBTeachMap.get(id)       → one entry;  IBTeachMap.named(name) → the entries with that name (the same card on several pages)
     IBTeachMap.detect(text)  → { id } of what is asked about, { id: 'here' } («الصفحة دي»), { id: 'menu' } (the system, no name) — or null
     IBTeachMap.find(id)      → the thing on the screen now (a card's head or box, a tab, the side menu's page) — or null
     IBTeachMap.screen()      → what is on the screen now: { page, tab, sub, cards: [names], buttons: [names] } (the completeness test, «اشرحلي الصفحة دي»)
     buttons (phase 3): IBTeachData.BUTTONS — each page's action buttons by their words on the screen ('' = on every tab of the page) — and
     IBTeachData.KIT — the kit's shared buttons and the families that repeat by the name inside them (a marker `sel` or a shape `pat`), once
     IBTeachMap.spec(id)      → how «وريني على الشاشة» walks to it (IBTourSteps builds the steps: the page, the tab, the card(s) looked at)
   Nothing here presses, types or saves anything — it reads the page. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBTeachMap = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const fold = (s) => String(s == null ? '' : s).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[؟?!.,،:;()«»"'\/\\|]/g, ' ').replace(/\s+/g, ' ').trim();
  // a name as the screen draws it today: its counts, its months and its numbers are not part of it («أوردرات الفترة (3)»,
  // «مرتبات ديسمبر 2026», «الأوردرات آخر 5 أسابيع», «… — الفترة: 1 ديسمبر …») — the kit's own rule for a block's id (panelId)
  const MONTHS = /يناير|فبراير|مارس|أبريل|إبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر/g;
  const shape = (s) => String(s == null ? '' : s).replace(/\s+—\s+[^—]*[\d٠-٩][^—]*$/, '').replace(/\s*\([\d٠-٩]+\)\s*$/, '').replace(MONTHS, '‹شهر›')
    .replace(/[\d٠-٩]+(?:[.,][\d٠-٩]+)*/g, '#').replace(/\s+/g, ' ').trim();
  const key = (s) => fold(shape(s));
  // a button's name as the screen writes it (phase 3 — decision 7): its count, a lone number, a «(0)», its «+», its arrows and a «soon»
  // tag are not part of it («+ دفعة منتجات جديدة» · «1 بيستخدمه دلوقتي» · «كل الاقتراحات (0) والقواعد» · «ربط soon»)
  const bshape = (s) => shape(String(s == null ? '' : s).replace(/[‹›↗↙→←]/g, ' ').replace(/\s+soon\s*$/i, '')).replace(/\(\s*#\s*\)/g, ' ')
    .replace(/(^|\s)#(?=\s|$)/g, ' ').replace(/^\s*\+\s*/, '').replace(/\s+/g, ' ').trim();
  const bkey = (s) => fold(bshape(s));

  // ---------------------------------------------------------------- the map
  const D = () => w.IBTeachData || { PAGES: [], TERMS: [] };
  const TS = () => w.IBTourSteps;
  let built = null; let builtFrom = null;
  // the settings: its four tabs and the sections under them (settingsMap), each section's cards (its tours' «كارت «X»: …» steps)
  function settingsPage() {
    const S = TS(); const map = S && S.settingsMap ? S.settingsMap() : []; if (!map.length) return null;
    const CARD = /^كارت «(.+?)»: (.+)$/;
    const tabs = map.map((g) => ({ name: g.group, text: 'تاب «' + g.group + '» في الإعدادات: ' + g.sections.map((s) => '«' + s.name + '»').join(' · ') + '.',
      cards: g.sections.map((s) => { const cards = []; const seen = {};
        s.tours.forEach((tid) => (S.textsOf(tid) || []).forEach((t) => { const m = CARD.exec(t); if (m && !seen[m[1]]) { seen[m[1]] = 1; cards.push({ name: m[1], text: m[2] }); } }));
        return { name: s.name, settings: s.id, text: 'قسم «' + s.name + '» في الإعدادات — «تفاصيل» بيفتحه' + (cards.length ? ': ' + cards.map((c) => '«' + c.name + '»').join(' · ') + '.' : '.'), tours: s.tours.slice(), parts: cards }; }) }));
    return { id: 'settings', nav: 'settings', name: 'الإعدادات', text: 'إعدادات السيستم كله بأربع تابات — الشركة والفريق · الربط والأدوات · التشغيل · الأمان والبيانات — وكل قسم كارت بـ «تفاصيل». الإعدادات بيعدّلها الأدمن بس.', admin: true, tabs };
  }
  function build() {
    const src = D(); const S = TS();
    if (built && builtFrom === src && (!S || built._set)) return built;
    const out = []; const byId = {};
    const put = (e) => { if (byId[e.id]) return byId[e.id]; byId[e.id] = e; out.push(e); return e; };
    const pages = (src.PAGES || []).slice(); const sp = settingsPage(); if (sp && !pages.some((p) => p.id === 'settings')) pages.push(sp);
    pages.forEach((p) => {
      const pe = put({ id: 'p:' + p.id, kind: 'page', page: p.id, nav: p.nav || '', name: p.name, text: p.text || '', also: p.also || [], tours: p.tours || [], path: [p.name], admin: !!p.admin, via: p.via || '' });
      (p.tabs || []).forEach((t) => {
        const tk = t.name ? key(t.name) : '';
        const te = t.name ? put({ id: 't:' + p.id + ':' + tk, kind: 'tab', page: p.id, tab: t.name, name: t.name, text: t.text || '', also: t.also || [], tours: t.tours || [], cond: t.cond || '', path: [p.name, t.name], admin: !!p.admin, parent: pe.id, anySub: !!t.anySub }) : pe;
        const cardsOf = (L, sub, owner) => (L || []).forEach((c) => {
          const ck = key(c.on || c.name);
          const ce = put({ id: 'c:' + p.id + ':' + tk + ':' + (sub ? key(sub) + ':' : '') + ck, kind: 'card', page: p.id, tab: t.name || '', sub: sub || '', name: c.name, on: c.on || c.name, text: c.text || '', also: c.also || [], tours: c.tours || [], cond: c.cond || '',
            path: [p.name].concat(t.name ? [t.name] : [], sub ? [sub] : [], [c.name]), admin: !!p.admin, settings: c.settings || '', parent: (owner || te).id, sel: c.sel || '', mirror: !!c.mirror });
          (c.parts || []).forEach((x) => put({ id: ce.id + '/' + key(x.name), kind: 'card', page: p.id, tab: t.name || '', sub: sub || '', name: x.name, on: x.on || x.name, text: x.text || '', also: x.also || [], tours: x.tours || ce.tours, cond: x.cond || 'part',
            path: ce.path.concat([x.name]), admin: !!p.admin, settings: c.settings || '', secName: c.name, parent: ce.id, part: true, sel: x.sel || '' }));
        });
        cardsOf(t.cards);
        (t.subs || []).forEach((s) => { const se = put({ id: te.id + '>' + key(s.name), kind: 'sub', page: p.id, tab: t.name || '', sub: s.name, name: s.name, text: s.text || '', also: s.also || [], tours: s.tours || [], cond: s.cond || '', path: [p.name].concat(t.name ? [t.name] : [], [s.name]), admin: !!p.admin, parent: te.id });
          cardsOf(s.cards, s.name, se); return se; });
      });
    });
    (src.TERMS || []).forEach((g) => put({ id: 'g:' + key(g.name), kind: 'term', page: '', name: g.name, text: g.text || '', also: g.also || [], tours: g.tours || [], where: g.where || [], path: ['معنى'] }));
    // the buttons (phase 3): BUTTONS[page][where] — '' = the page's own (on every tab of it), 'tab' or 'tab › sub' = that tab's
    const lost = []; const BT = src.BUTTONS || {};
    Object.keys(BT).forEach((pid) => { const pe = byId['p:' + pid]; if (!pe) { lost.push(pid); return; }
      Object.keys(BT[pid]).forEach((where) => {
        const parts = where ? where.split(' › ') : []; const tn = parts[0] || ''; const sn = parts[1] || '';
        const te = tn ? byId['t:' + pid + ':' + key(tn)] : pe; const owner = sn ? (te ? byId[te.id + '>' + key(sn)] : null) : te;
        if (!owner) { lost.push(pid + ' › ' + where); return; }
        (BT[pid][where] || []).forEach((b) => put({ id: 'b:' + pid + ':' + (tn ? key(tn) : '') + ':' + (sn ? key(sn) + ':' : '') + bkey(b.on || b.name), kind: 'button', page: pid, tab: tn, sub: sn,
          name: b.name, on: b.on || b.name, text: b.text || '', also: b.also || [], tours: b.tours || [], cond: b.cond || '', path: pe.path.concat(tn ? [tn] : [], sn ? [sn] : [], [b.name]),
          admin: pe.admin, parent: owner.id, sel: b.sel || '', every: !tn }));
      }); });
    // the kit's own buttons (and the families of buttons that repeat by the name inside them): once, wherever they are
    (src.KIT || []).forEach((g) => put({ id: 'k:' + key(g.name), kind: 'kit', page: '', name: g.name, text: g.text || '', also: g.also || [], tours: g.tours || [], sel: g.sel || '', pat: g.pat || '', path: ['زراير السيستم'] }));
    built = out; built._set = !!sp; built.byId = byId; built.lost = lost; builtFrom = src;
    return built;
  }
  const entries = () => build();
  const get = (id) => build().byId[id] || null;
  const named = (name) => { const k = key(name); return build().filter((e) => key(e.on || e.name) === k || (e.also || []).some((a) => key(a) === k)); };

  // ---------------------------------------------------------------- the question
  // «يعني إيه / إيه معنى / إيه هو / فين / بيعمل إيه / فايدة / اشرح …» and a name from the map; a numbers question («كام» · «قد إيه» ·
  // an order's number) is the engine's, not the teacher's
  const ASK = /(^|\s)(يعني ايه|ايه معني|معني|ايه هو|ايه هي|ايه ده|ايه دي|ايه الحكايه|فين|بيعمل ايه|بتعمل ايه|بيعرض ايه|بتعرض ايه|بيوريني ايه|بتوريني ايه|فايده|فايدته|فايدتها|لازمته|لازمتها|لزمته|اشرح|اشرحلي|اشرحهولي|اشرحهالي|وضحلي|عرفني|explain|what is|whats|what s|where is|wheres|where s|meaning)(\s|$)/;
  const DATA = /(^|\s)(كام|قد ايه|اد ايه|how many|how much)(\s|$)|[\d٠-٩]{3,}/;
  const MEAN = /(^|\s)(يعني ايه|ايه معني|معني|ايه هو|ايه هي|what is|whats|what s|meaning)(\s|$)/; const WHERE = /(^|\s)(فين|where is|wheres|where s)(\s|$)/;
  const HERE = /(الصفحه|التاب|الشاشه) (دي|ده|اللي انا فيها|اللي قدامي)|(^|\s)اللي قدامي(\s|$)|this page/;
  const SYSTEM = /(^|\s)(السيستم|النظام|الصفحات|البرنامج)(\s|$)/;
  const BTN_SAID = /(^|\s)(ال)?(زرار|زراير|زر|button|btn)(\s|$)/;
  const STOP = new Set(['ال', 'في', 'على', 'علي', 'من', 'عن', 'ده', 'دي', 'دا', 'اللي', 'و', 'يا', 'هو', 'هي', 'ايه', 'يعني', 'فين', 'بتاع', 'بتاعه', 'بتاعت', 'the', 'a', 'of', 'is', 'in']);
  const words = (s) => fold(s).split(' ').filter((x) => x && !STOP.has(x)).map((x) => (x.length > 3 && x.startsWith('ال') ? x.slice(2) : x));
  const wset = (L) => new Set(L.flatMap((x) => words(x)));
  const Q_WORDS = wset(['يعني ايه معني هو هي ده دي الحكايه فين بيعمل بتعمل بيعرض بتعرض بيوريني بتوريني فايده فايدته فايدتها لازمته لازمتها لزمته اشرح اشرحلي اشرحهولي اشرحهالي وضحلي عرفني explain what is whats s where wheres meaning']);
  const FILL = wset(['بتاعي بتاعتي بتاعنا بالظبط كده ممكن لو سمحت عايز عاوز اعرف انا اقدر الاقي القي الاقيه الاقيها تقولي قولي لي ليا السيستم النظام الصفحه صفحه التاب تاب الكارت كارت الزرار زرار الزراير زراير الزر زر لما بدوس عليه اضغط موجود موجوده مكان مكانه مكانها فيه فيها جوه بيبقي بيكون او please the page tab card button']);
  const ALONE = wset(['السيستم النظام الصفحات البرنامج الشاشه اللي قدامي فيها كله كلها']);
  const NOW_WORD = /^(ال)?(شغال|شغاله|نهارده|امبارح|بكره|متاخر|متاخره|مفتوح|مفتوحه|جديد|جديده|اخر|كل|عندي|عندنا)$/;
  // the old words a member may still say — the screen says the new ones (15 Nov: «طلب»; 1 Dec: «تخصيص التقارير»); read, never shown
  const OLD_WORDS = [[/(ال)?تذاكر( الفريق)?/g, 'طلبات الفريق'], [/تذكر[ةه]/g, 'طلب'], [/تخصيص اللوح[ةه]/g, 'تخصيص التقارير']];
  const said = (text) => OLD_WORDS.reduce((x, [re, to]) => x.replace(re, to), String(text == null ? '' : text));
  function detect(text, here) {
    const t = fold(said(text)); if (!t || DATA.test(t)) return null;
    const alone = () => !words(t).some((x) => !Q_WORDS.has(x) && !FILL.has(x) && !ALONE.has(x));
    if (!ASK.test(t)) return HERE.test(t) && alone() ? { id: 'here' } : null; // «إيه اللي قدامي ده؟»
    // the best name in the question: the longest one said whole, then the most words of one; the page the member is on wins a tie
    const cur = here || (w.IBPages && w.IBPages.current) || '';
    let best = null;
    build().forEach((e) => {
      [e.name].concat(e.also || []).forEach((n) => {
        const k = fold(n.replace(/#/g, '')).replace(/\s+/g, ' ').trim(); if (!k || k.length < 3) return;
        let score = 0;
        if ((' ' + t + ' ').includes(' ' + k + ' ')) score = 100 + k.length;
        else { const W = words(n); if (!W.length) return; const T = new Set(words(t)); const hit = W.filter((x) => T.has(x)).length; if (hit === W.length && W.length >= 2) score = 50 + hit * 5; else return; }
        // the same name in several places: the page the member is on first, then a page before a tab before a card («فين المرتبات» = the
        // tab), a part inside a card last; «يعني إيه» = the system's word first, «فين» = a place first; a copy (`mirror`) after its home
        if (e.page && e.page === cur) score += 3;
        score += e.part ? 0 : e.kind === 'page' ? 3 : e.kind === 'tab' ? 2 : e.kind === 'term' ? (MEAN.test(t) ? 5 : WHERE.test(t) ? -1 : 0) : 1;
        if (e.mirror) score -= 2;
        if (e.kind === 'button' || e.kind === 'kit' || (e.kind === 'card' && e.sel)) score += (BTN_SAID.test(t) ? 5 : -3) + (e.kind === 'kit' ? 1 : 0); // «فين الإعدادات» = the page; «زرار الإعدادات» = the button; the kit's own before another page's button of that name
        if (!best || score > best.score) best = { id: e.id, score, n };
      });
    });
    // the question is about that name and nothing else: what is left after the question's own words, the name and the fillers is at
    // most one word, and not one about the data now («فين الحملات اللي شغالة» / «… النهارده» stay the engine's and the assistants')
    if (best) { const N = new Set(words(best.n)); const left = words(t).filter((x) => !N.has(x) && !Q_WORDS.has(x) && !FILL.has(x));
      if (left.length <= 1 && !(left.length && NOW_WORD.test(left[0]))) return { id: best.id }; return null; }
    // «اشرحلي الصفحة دي» / «اشرحلي السيستم» said alone (more words — «اشرحلي أستخدم السيستم» — are the «إزاي…» guides' as before)
    if (!alone()) return null;
    if (HERE.test(t)) return { id: 'here' };
    if (SYSTEM.test(t)) return { id: 'menu' };
    return null;
  }

  // ---------------------------------------------------------------- the screen
  const doc = () => w.document;
  const vis = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = w.getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none'; };
  // the page's own area: its <main> (each page has its own), the orders page's shadow root
  const mainEl = () => { const d = doc(); return d ? [...d.querySelectorAll('main.content')].find(vis) || null : null; };
  const rootsNow = () => { const d = doc(); if (!d) return []; const m = mainEl(); const out = m ? [m] : []; const o = d.getElementById('orders'); if (o && o.shadowRoot && vis(o)) out.push(o.shadowRoot); return out; };
  // a card's head: the kit's titles (a section's h2, a number card's label, a table's / chart's title); never a popup's, a drawer's, a menu's,
  // a table's own cells, an empty state's line, the page's own title (h1) or the short reports' zone title
  const HEAD = 'h2, h3, h4, .kpi-label, .t-h5, .t-h6';
  const NOT_HEAD = '.drawer, .scrim, .modal, .menu, .ai-panel, table, [role="dialog"], .sidebar, .topbar, .empty, .sr-title, [data-teach-skip], .ibt-tip, .tch-card';
  const ownText = (el) => [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeType === 1 && !n.matches('.sub, small, .t-small, .cnt, .badge, button, .help, .tag, .pill, svg, .ic') ? n.textContent : '')).join(' ').replace(/\s+/g, ' ').trim();
  const headsNow = () => rootsNow().flatMap((r) => [...r.querySelectorAll(HEAD)]).filter((el) => vis(el) && !el.closest(NOT_HEAD)).map((el) => ({ el, name: ownText(el) })).filter((x) => x.name);
  const boxOf = (head) => head.closest('.card, section, .table-card, .chart-card, .kpi, .cat-card, .sum-card, .vsection') || head;
  // the main tabs: the page's first tab list; a sub-tab: its second (the auto-reply's kinds, a team's own tabs)
  const tabLists = () => rootsNow().flatMap((r) => [...r.querySelectorAll('[role="tablist"]')]).filter((l) => vis(l) && !l.closest(NOT_HEAD));
  const tabName = (t) => ownText(t) || String(t.textContent || '').replace(/\s+/g, ' ').trim();
  const onTab = (l) => { const t = l ? [...l.querySelectorAll('[role="tab"]')].find((x) => x.getAttribute('aria-selected') === 'true') : null; return t ? shape(tabName(t)).replace(/\s*#$/, '').trim() : ''; };
  const pageNow = () => (w.IBPages && w.IBPages.current) || '';
  // the page's action buttons (phase 3): the kit's buttons with a name (`.btn` by its words, `.icon-btn` by its aria-label) in the page's own
  // area — never in a popup, a drawer, a menu, a table, an empty state or a tab list; the kit's shared ones (KIT: a marker or a family's
  // shape) apart
  const BTN = 'button.btn, button.icon-btn, a.btn';
  const NOT_BTN = NOT_HEAD + ', [role="tablist"]';
  const btnLabel = (el) => { const t = String(el.textContent || '').replace(/\s+/g, ' ').trim(); return el.classList.contains('icon-btn') || !t ? el.getAttribute('aria-label') || el.getAttribute('title') || t : t; };
  const buttonsNow = () => rootsNow().flatMap((r) => [...r.querySelectorAll(BTN)]).filter((el) => vis(el) && !el.closest(NOT_BTN))
    .map((el) => { const label = btnLabel(el); return { el, label, aria: el.getAttribute('aria-label') || '', key: bkey(label) }; }).filter((x) => x.key);
  const kitRe = {}; const reOf = (g) => (kitRe[g.pat] = kitRe[g.pat] || new RegExp(g.pat));
  // a family by the button's words or its aria-label («+ رد» = «رد ذكي جديد في «…»»)
  const kitOf = (x) => (D().KIT || []).find((g) => (g.sel && x.el.matches(g.sel)) || (g.pat && (reOf(g).test(bshape(x.label)) || (x.aria && reOf(g).test(bshape(x.aria)))))) || null;
  function screen() {
    const L = tabLists(); const heads = headsNow();
    return { page: pageNow(), tab: onTab(L[0]), sub: onTab(L[1]), cards: [...new Set(heads.map((x) => shape(x.name)))],
      buttons: [...new Set(buttonsNow().filter((x) => !kitOf(x)).map((x) => bshape(x.label)))] };
  }
  // the thing on the screen for an entry: a card by its head (its whole box, or its head alone when taller than most of the screen),
  // a tab by its name, a page by the side menu's button; the entry's own selector when the screen names it otherwise (the orders page)
  function find(id) {
    const e = get(id); const d = doc(); if (!e || !d) return null;
    if (e.kind === 'page') return d.querySelector('.sidebar .nav-item[data-page="' + (e.nav || e.page) + '"]') || mainEl();
    if (e.kind === 'tab' || e.kind === 'sub') { const L = tabLists(); const list = e.kind === 'tab' ? L[0] : L[1]; const k = key(e.name);
      return list ? [...list.querySelectorAll('[role="tab"]')].find((t) => key(tabName(t)).replace(/\s*#$/, '').trim() === k) || null : null; }
    if (e.kind === 'kit') { const g = (D().KIT || []).find((x) => key(x.name) === key(e.name)); const hit = g ? buttonsNow().find((x) => kitOf(x) === g) : null;
      if (hit) return hit.el; if (g && g.sel) for (const r of rootsNow()) { const x = [...r.querySelectorAll(g.sel)].find((el) => vis(el) && !el.closest(NOT_BTN)); if (x) return x; } return null; }
    if (e.kind === 'button') { if (e.sel) { for (const r of rootsNow()) { const x = r.querySelector(e.sel); if (x && vis(x)) return x; } return null; }
      const ks = [e.on || e.name].concat(e.also || []).map(bkey); const hit = buttonsNow().find((x) => ks.includes(x.key)); return hit ? hit.el : null; }
    if (e.kind !== 'card') return null;
    if (e.sel) { for (const r of (e.page === 'header' ? [d] : rootsNow())) { const x = r.querySelector(e.sel); if (x && vis(x)) return x; } return null; }
    const k = key(e.on || e.name); const hit = headsNow().find((x) => key(x.name) === k); if (!hit) return null;
    const box = boxOf(hit.el); const tall = box.getBoundingClientRect().height > (w.innerHeight || 800) * 0.7;
    return tall ? hit.el : box;
  }
  // «وريني على الشاشة»: the page, its tab (and sub-tab), then the card(s) looked at — IBTourSteps turns it into steps
  function spec(id) {
    const all = /\/all$/.test(String(id)); const e = get(all ? String(id).replace(/\/all$/, '') : id); if (!e) return null;
    const P = get('p:' + e.page); if (!P) return null;
    const tabE = e.kind === 'tab' ? e : e.tab ? get('t:' + e.page + ':' + key(e.tab)) : null;
    // «اشرحلي التاب كله»: the cards always there (one shown only sometimes is asked about by itself — its step says why it may be missing)
    const cards = all ? entries().filter((x) => x.kind === 'card' && !x.part && !x.cond && x.parent === e.id) : e.kind === 'card' || e.kind === 'button' ? [e] : [];
    const look = (c) => ({ text: '«' + c.name + '»: ' + c.text, find: () => find(c.id), lost: c.cond ? 'مش ظاهر دلوقتي — ' + condWord(c.cond) + '.' : '' });
    return { page: e.page, nav: P.nav || e.page, navLabel: P.name, via: P.via || '', settings: e.settings ? { sec: e.settings, group: e.tab, label: e.secName || e.name, open: !!e.part } : null,
      tab: tabE && tabE.page !== 'settings' ? tabE.name : '', settingsTab: tabE && tabE.page === 'settings' ? tabE.name : '', sub: e.sub || '',
      title: all ? 'اشرحلي «' + e.name + '»' : 'فين «' + e.name + '»', done: all ? 'كده شفت «' + e.name + '» كله ✓' : 'ده «' + e.name + '» ✓',
      looks: (all ? cards : cards.length ? cards : [e]).map((c) => (c.kind === 'card' ? look(c) : { text: '«' + c.name + '»: ' + c.text, find: () => find(c.id) })) };
  }
  const COND = { data: 'بيظهر لما يبقى فيه بيانات', admin: 'للأدمن بس', perm: 'محتاج صلاحية الصفحة دي', state: 'بيظهر في حالة معيّنة بس', part: 'جزء من الكارت اللي فوقه', period: 'بيظهر لما الفترة يبقى فيها حاجة',
    role: 'بيظهر حسب دورك', custom: 'بيظهر لو اخترته من «تخصيص التقارير»' };
  const condWord = (c) => COND[c] || String(c);
  // the tab the member is on now, as an entry («اشرحلي الصفحة دي»)
  function hereId() {
    const s = screen(); if (!s.page) return '';
    const pg = get('p:' + s.page); if (!pg) return '';
    const t = s.tab ? get('t:' + s.page + ':' + key(s.tab)) : null;
    return t ? t.id : pg.id;
  }
  return { entries, get, named, detect, find, screen, spec, hereId, condWord, _key: key, _fold: fold, _shape: shape, _bkey: bkey, _bshape: bshape };
});
