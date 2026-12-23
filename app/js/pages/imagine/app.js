/* «تخيّل مع ابتكر» — the customer's page (docs/superpowers/plans/2026-12-23-imagine.md, phase 2; the journey and the words from the
   prototype «تخيّل مع ابتكر»). Room type first, then the details (style, colours), the budget last, then the looks that fit and a look
   with its numbered pieces — each a link to its page on the site. Built with DOM nodes only (never innerHTML from data); the links and
   pictures come from the server already checked (https). Routes: #start · #q/<step> · #results · #look/<room>/<id>. */
(function () {
  'use strict';
  const API = window.IBImagineAPI;
  const root = document.getElementById('imagine');
  if (!root || !API) return;

  // ---------------------------------------------------------------- tiny DOM helpers
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of kids.flat(Infinity)) { if (c === null || c === undefined || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
    return el;
  }
  const SVG = 'http://www.w3.org/2000/svg';
  const ICONS = {
    back: 'M9 6l6 6-6 6', next: 'M15 6l-6 6 6 6', check: 'M5 12l5 5 9-10', ext: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    room: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6',
    info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', copy: 'M9 9h10v10H9zM5 15V5h10', redo: 'M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4',
  };
  function icon(name) {
    const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'im-ic');
    const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', ICONS[name] || ''); s.append(p); return s;
  }
  const nf = (n) => new Intl.NumberFormat('ar-EG').format(Math.round(Number(n) || 0));
  const money = (n) => nf(n) + ' ج.م';

  // ---------------------------------------------------------------- the words (the prototype's, Egyptian)
  const T = {
    title: 'تخيّل مع ابتكر', newOn: 'جديد على ابتكر',
    lead: 'جاوب على كام سؤال عن ذوقك، ونوريك غرف كاملة متصممة من قطع صنّاع ابتكر. دوس على أي قطعة في الصورة تعرف تفاصيلها وتروح لصفحتها.',
    how: [['اختار الغرفة', 'نوع الغرفة اللي بتفكر فيها'], ['ذوقك وميزانيتك', 'الستايل والألوان والميزانية'], ['شوف التصميمات', 'غرف كاملة من منتجات حقيقية']],
    furn: 'الأثاث', fashion: 'الفاشون', soon: 'قريبًا', fashionSoon: 'الفاشون جاي قريب — لوكات هاند ميد كاملة تشوفها قبل ما تشتري.',
    start: 'صمّم غرفتك', steps: { room: 'الغرفة', styles: 'الستايل', colors: 'الألوان', budget: 'الميزانية' },
    qRoom: 'أنهي غرفة بتفكر فيها؟', qStyles: 'إيه الطابع اللي بتحبه؟', qColors: 'أنهي ألوان بترتاحلها؟', qBudget: 'ميزانيتك قد إيه؟',
    many: 'اختار واحدة أو أكتر — أو تخطّى', one: 'اختار واحدة', budgetHint: 'سعر الغرفة كاملة بكل قطعها', anyBudget: 'أي ميزانية', above: 'وأكتر',
    next: 'التالي', back: 'رجوع', skip: 'تخطّي', results: 'اعرض التصميمات', need: 'اختار عشان تكمّل',
    picks: 'اخترنا لك', picksSub: 'أقرب التصميمات لاختياراتك', match: 'تطابق', edit: 'عدّل اختياراتك', reset: 'ابدأ من الأول',
    none: 'لسه مفيش تصميمات للغرفة دي.', noneSub: 'جرّب غرفة تانية أو ارجع بعد شوية — الفريق بيضيف تصميمات جديدة.',
    pieces: (n) => nf(n) + ' قطع', lookPrice: 'سعر الغرفة كاملة', inBudget: 'في ميزانيتك', overBudget: 'أعلى من ميزانيتك',
    inPhoto: 'القطع في الصورة', tapDot: 'دوس على الرقم تشوف القطعة', viewP: 'صفحة المنتج', oos: 'نفد', backList: 'رجوع للتصميمات',
    note: 'تنويه', disclaimer: 'الصورة دي مولّدة بالذكاء الاصطناعي وممكن ماتعكسش بالظبط مقاس المنتج أو لونه أو تفاصيل شغله اليدوي. ارجع لصفحة المنتج للتفاصيل الدقيقة.',
    copy: 'انسخ الرابط', copied: 'اتنسخ الرابط', loading: 'بنجهّز التصميمات…',
    off: 'تخيّل جاي قريب', offSub: 'بنجهّز تجربة جديدة تشوف فيها غرف كاملة من قطع صنّاع ابتكر قبل ما تشتري.', shop: 'روح للمتجر',
    fail: 'حصلت مشكلة في التحميل.', retry: 'جرّب تاني', busy: 'في طلبات كتير دلوقتي — جرّب كمان شوية.',
    why: { style: 'نفس ستايلك', color: 'ألوانك', budget: 'في ميزانيتك' }, aiImg: 'مولّدة بالذكاء الاصطناعي',
  };
  const SHOP = 'https://ibtekr.club/shop/';
  const STEPS = ['room', 'styles', 'colors', 'budget'];

  // ---------------------------------------------------------------- state
  const S = { cfg: null, a: { room: null, styles: [], colors: [], budget: null }, looks: null, loading: false, error: null, room: null };
  const opt = (k, v) => ((S.cfg && S.cfg[k]) || []).find((o) => o.v === v);
  const label = (k, v) => { const o = opt(k, v); return o ? o.ar : v; };

  function route() { return (location.hash || '#start').slice(1); }
  function go(r) { if (route() === r) draw(); else location.hash = r; }

  // ---------------------------------------------------------------- the shell
  function header() {
    const logo = window.IBLogo && window.IBLogo.Logo ? window.IBLogo.Logo({ tone: 'color', width: 120 }) : h('b', null, 'Ibtekr');
    return h('header', { class: 'im-head' },
      h('a', { class: 'im-brand', href: 'https://ibtekr.club/', 'aria-label': 'ابتكر — المتجر' }, logo),
      h('a', { class: 'im-home', href: '#start', 'aria-label': T.title }, icon('spark'), h('span', null, T.title)));
  }
  function page(...kids) { root.replaceChildren(header(), h('main', { class: 'im-main' }, kids)); window.scrollTo(0, 0); }
  function btn(text, attrs, ic, icEnd) { return h('button', Object.assign({ type: 'button', class: 'btn btn-default im-btn' }, attrs || {}), ic ? icon(ic) : null, h('span', null, text), icEnd ? icon(icEnd) : null); }

  function loading() { page(h('div', { class: 'im-state', role: 'status' }, window.IBLoader && window.IBLoader.mark ? window.IBLoader.mark(28) : null, h('p', null, T.loading))); }
  function failed(err, again) {
    page(h('div', { class: 'im-state', role: 'alert' }, h('p', { class: 'im-state-t' }, err === 'busy' ? T.busy : T.fail), btn(T.retry, { class: 'btn btn-brand im-btn', onClick: again }, 'redo')));
  }

  // ---------------------------------------------------------------- start
  function startView() {
    const tabs = h('div', { class: 'im-tabs', role: 'tablist', 'aria-label': T.title },
      h('button', { type: 'button', role: 'tab', class: 'im-tab', 'aria-selected': 'true' }, T.furn),
      h('button', { type: 'button', role: 'tab', class: 'im-tab', 'aria-selected': 'false', 'data-im-fashion': '',
        onClick: (e) => { const n = root.querySelector('[data-im-soon]'); if (n) n.hidden = false; e.currentTarget.blur(); } }, T.fashion, h('span', { class: 'im-soon' }, T.soon)));
    page(
      h('section', { class: 'im-hero' },
        h('span', { class: 'im-kicker' }, T.newOn),
        h('h1', null, T.title),
        h('p', { class: 'im-lead' }, T.lead),
        tabs,
        h('p', { class: 'im-note im-soon-note', 'data-im-soon': '', hidden: true }, icon('info'), h('span', null, T.fashionSoon)),
        h('div', { class: 'im-how' }, T.how.map(([b, s], i) => h('div', { class: 'im-how-i' }, h('span', { class: 'im-num' }, nf(i + 1)), h('div', null, h('b', null, b), h('span', null, s))))),
        h('button', { type: 'button', class: 'btn btn-brand im-btn im-cta', 'data-im-start': '', onClick: () => go('q/room') }, icon('room'), h('span', null, T.start))));
  }

  // ---------------------------------------------------------------- the questions
  function stepper(cur) {
    const i = STEPS.indexOf(cur);
    return h('ol', { class: 'im-steps', 'aria-label': T.start }, STEPS.map((k, j) => h('li', { class: j < i ? 'done' : j === i ? 'cur' : '', 'aria-current': j === i ? 'step' : false },
      h('span', { class: 'im-num' }, j < i ? icon('check') : nf(j + 1)), h('span', { class: 'im-step-l' }, T.steps[k]))));
  }
  const canNext = (k) => (k === 'room' ? !!S.a.room : true);
  function toggle(list, v) { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); else list.push(v); }

  function stepBody(k) {
    if (k === 'room') {
      return [h('h1', null, T.qRoom), h('p', { class: 'im-sub' }, T.one),
        h('div', { class: 'im-grid im-rooms', role: 'radiogroup', 'aria-label': T.qRoom }, S.cfg.rooms.map((o) => h('button', {
          type: 'button', role: 'radio', class: 'im-opt im-room', 'aria-checked': S.a.room === o.v ? 'true' : 'false', 'data-im-room': o.v,
          onClick: () => { S.a.room = o.v; API.track('room', o.v); draw(); } }, icon('room'), h('span', null, o.ar))))];
    }
    if (k === 'styles') {
      return [h('h1', null, T.qStyles), h('p', { class: 'im-sub' }, T.many),
        h('div', { class: 'im-chips', role: 'group', 'aria-label': T.qStyles }, S.cfg.styles.map((o) => h('button', {
          type: 'button', class: 'im-chip', 'aria-pressed': S.a.styles.includes(o.v) ? 'true' : 'false', 'data-im-style': o.v,
          onClick: () => { toggle(S.a.styles, o.v); if (S.a.styles.includes(o.v)) API.track('style', o.v); draw(); } }, o.ar)))];
    }
    if (k === 'colors') {
      return [h('h1', null, T.qColors), h('p', { class: 'im-sub' }, T.many),
        h('div', { class: 'im-grid im-colors', role: 'group', 'aria-label': T.qColors }, S.cfg.colors.map((o) => h('button', {
          type: 'button', class: 'im-opt im-color', 'aria-pressed': S.a.colors.includes(o.v) ? 'true' : 'false', 'data-im-color': o.v,
          onClick: () => { toggle(S.a.colors, o.v); if (S.a.colors.includes(o.v)) API.track('color', o.v); draw(); } },
          h('span', { class: 'im-sw', 'aria-hidden': 'true' }, (o.sw || []).map((c) => h('i', { style: { background: /^#[0-9a-f]{6}$/i.test(c) ? c : 'transparent' } }))),
          h('span', null, o.ar))))];
    }
    const range = (o) => (o.max === null || o.max === undefined ? money(o.min) + ' ' + T.above : o.min > 0 ? money(o.min) + ' – ' + money(o.max) : 'لحد ' + money(o.max));
    return [h('h1', null, T.qBudget), h('p', { class: 'im-sub' }, T.budgetHint),
      h('div', { class: 'im-grid im-budgets', role: 'radiogroup', 'aria-label': T.qBudget },
        S.cfg.budgets.map((o) => h('button', {
          type: 'button', role: 'radio', class: 'im-opt im-budget', 'aria-checked': S.a.budget === o.v ? 'true' : 'false', 'data-im-budget': o.v,
          onClick: () => { S.a.budget = S.a.budget === o.v ? null : o.v; if (S.a.budget) API.track('budget', o.v); draw(); } },
          h('b', null, o.ar), h('span', { class: 'im-range' }, range(o)))),
        h('button', { type: 'button', role: 'radio', class: 'im-opt im-budget', 'aria-checked': S.a.budget === null ? 'true' : 'false', 'data-im-budget': '',
          onClick: () => { S.a.budget = null; draw(); } }, h('b', null, T.anyBudget)))];
  }

  function questionView(k) {
    if (k !== 'room' && !S.a.room) return go('q/room');
    const i = STEPS.indexOf(k); const last = i === STEPS.length - 1; const ok = canNext(k);
    page(
      h('div', { class: 'im-wiz' }, stepper(k), h('section', { class: 'im-card' }, stepBody(k))),
      h('div', { class: 'im-foot' }, h('div', { class: 'im-foot-in' },
        btn(T.back, { 'data-im-back': '', onClick: () => go(i ? 'q/' + STEPS[i - 1] : 'start') }, 'back'),
        ok ? null : h('span', { class: 'im-need' }, T.need),
        h('button', { type: 'button', class: 'btn btn-brand im-btn', 'data-im-next': '', disabled: !ok,
          onClick: () => (last ? find() : go('q/' + STEPS[i + 1])) }, h('span', null, last ? T.results : T.next), icon('next')))));
  }

  // ---------------------------------------------------------------- results
  async function find() {
    S.loading = true; S.looks = null; S.error = null; loading();
    const r = await API.looks({ room: S.a.room, styles: S.a.styles, colors: S.a.colors, budget: S.a.budget });
    S.loading = false;
    if (!r.ok) { S.error = r.error; if (r.error === 'off') { S.cfg.on = false; return go('start'); } return failed(r.error, find); }
    S.looks = Array.isArray(r.looks) ? r.looks : []; S.room = S.a.room;
    go('results');
  }

  function summary() {
    const parts = [label('rooms', S.a.room), ...S.a.styles.map((v) => label('styles', v)), ...S.a.colors.map((v) => label('colors', v))];
    if (S.a.budget) parts.push(label('budgets', S.a.budget));
    return h('div', { class: 'im-tags' }, parts.map((p) => h('span', { class: 'im-tag' }, p)));
  }

  function lookCard(L) {
    return h('article', { class: 'im-look-card card', 'data-im-look': L.id },
      h('a', { class: 'im-media', href: '#look/' + encodeURIComponent(L.room) + '/' + encodeURIComponent(L.id), 'aria-label': L.title },
        h('img', { src: L.image, alt: L.title, loading: 'lazy' }), h('span', { class: 'im-ai' }, icon('spark'), T.aiImg)),
      h('div', { class: 'im-look-b' },
        h('div', { class: 'im-match' }, h('b', null, nf(L.pct) + '٪'), ' ' + T.match, h('span', { class: 'im-bar', 'aria-hidden': 'true' }, h('i', { style: { width: Math.max(0, Math.min(100, L.pct)) + '%' } }))),
        h('h3', null, h('a', { href: '#look/' + encodeURIComponent(L.room) + '/' + encodeURIComponent(L.id) }, L.title)),
        L.reasons && L.reasons.length ? h('div', { class: 'im-why' }, L.reasons.map((x) => h('span', { class: 'im-tag ok' }, icon('check'), T.why[x] || x))) : null,
        h('div', { class: 'im-thumbs' }, L.items.slice(0, 5).map((it) => (it.image ? h('img', { src: it.image, alt: '', loading: 'lazy' }) : null)), h('span', null, T.pieces(L.items.length))),
        h('div', { class: 'im-price' }, h('span', null, T.lookPrice), h('b', null, money(L.total)),
          L.in_budget === false ? h('span', { class: 'im-tag warn' }, T.overBudget) : null)));
  }

  function resultsView() {
    if (!S.looks) return S.a.room ? find() : go('start');
    page(
      h('section', { class: 'im-res-head' },
        h('div', null, h('h1', null, T.picks), h('p', { class: 'im-sub' }, T.picksSub), summary()),
        h('div', { class: 'im-res-actions' },
          btn(T.edit, { 'data-im-edit': '', onClick: () => go('q/room') }, 'back'),
          btn(T.reset, { 'data-im-reset': '', onClick: () => { S.a = { room: null, styles: [], colors: [], budget: null }; S.looks = null; go('start'); } }, 'redo'))),
      S.looks.length ? h('div', { class: 'im-looks' }, S.looks.map(lookCard))
        : h('div', { class: 'im-state im-empty' }, h('p', { class: 'im-state-t' }, T.none), h('p', null, T.noneSub), btn(T.edit, { class: 'btn btn-brand im-btn', onClick: () => go('q/room') }, 'back')));
  }

  // ---------------------------------------------------------------- one look
  async function lookView(room, id) {
    if (!S.looks || S.room !== room) {
      if (!opt('rooms', room)) return go('start');
      S.a.room = room; loading();
      const r = await API.looks({ room, styles: S.a.styles, colors: S.a.colors, budget: S.a.budget });
      if (!r.ok) { if (r.error === 'off') { S.cfg.on = false; return go('start'); } return failed(r.error, () => lookView(room, id)); }
      S.looks = r.looks || []; S.room = room;
    }
    const L = S.looks.find((x) => x.id === id);
    if (!L) return go('results');
    API.track('look', L.id);
    const scene = h('div', { class: 'im-scene' }, h('img', { src: L.image, alt: L.title }), h('span', { class: 'im-ai' }, icon('spark'), T.aiImg),
      L.items.map((it, k) => (it.x === null || it.y === null ? null : h('button', {
        type: 'button', class: 'im-dot', style: { insetInlineStart: 'auto', left: it.x + '%', top: it.y + '%' }, 'data-im-dot': it.id, 'aria-label': (k + 1) + ' — ' + it.name,
        onClick: () => { const row = root.querySelector('[data-im-item="' + it.id + '"]'); if (row) { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); row.classList.add('hl'); setTimeout(() => row.classList.remove('hl'), 1600); } } }, h('span', null, nf(k + 1))))));
    const items = h('ol', { class: 'im-items' }, L.items.map((it, k) => h('li', { class: 'im-item' + (it.in_stock ? '' : ' oos'), 'data-im-item': it.id },
      h('span', { class: 'im-th' }, it.image ? h('img', { src: it.image, alt: '', loading: 'lazy' }) : null, h('span', { class: 'im-num' }, nf(k + 1))),
      h('div', { class: 'im-item-b' },
        h('b', null, it.name),
        h('div', { class: 'im-item-f' }, it.in_stock ? (it.price ? h('span', { class: 'im-pr' }, money(it.price)) : null) : h('span', { class: 'im-tag warn' }, T.oos),
          h('a', { class: 'btn btn-default im-btn im-link', href: it.url, target: '_blank', rel: 'noopener', 'data-im-product': it.id,
            onClick: () => API.track('product', it.id) }, h('span', null, T.viewP), icon('ext')))))));
    page(
      h('nav', { class: 'im-crumbs', 'aria-label': 'مسار الصفحة' }, h('a', { href: '#results', 'data-im-backlist': '' }, icon('back'), T.backList)),
      h('div', { class: 'im-look' },
        h('div', { class: 'im-look-main' }, scene,
          h('div', { class: 'im-look-t' }, h('span', { class: 'im-tag' }, label('rooms', L.room)), h('h1', null, L.title)),
          L.descr ? h('p', { class: 'im-desc' }, L.descr) : null,
          h('p', { class: 'im-note' }, icon('info'), h('span', null, h('b', null, T.note + ': '), T.disclaimer)),
          btn(T.copy, { 'data-im-copy': '', onClick: async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(location.href); b.lastChild && (b.querySelector('span').textContent = T.copied); } catch (err) { /* the address bar has it */ } } }, 'copy')),
        h('aside', { class: 'im-panel card', 'aria-label': T.inPhoto },
          h('div', { class: 'im-panel-h' }, h('h2', null, T.inPhoto), h('span', { class: 'im-sub' }, T.tapDot)),
          items,
          h('div', { class: 'im-total' }, h('span', null, T.lookPrice), h('b', null, money(L.total))))));
  }

  // ---------------------------------------------------------------- the page off
  function offView() {
    page(h('section', { class: 'im-hero im-off' }, h('span', { class: 'im-kicker' }, T.soon), h('h1', null, T.off), h('p', { class: 'im-lead' }, T.offSub),
      h('a', { class: 'btn btn-brand im-btn im-cta', href: SHOP }, h('span', null, T.shop), icon('ext'))));
  }

  // ---------------------------------------------------------------- the router
  async function boot() {
    loading();
    const r = await API.config();
    if (!r.ok) return failed(r.error, boot);
    S.cfg = r;
    if (S.cfg.on) API.track('open');
    draw();
    window.addEventListener('hashchange', draw);
  }
  function draw() {
    if (!S.cfg) return;
    if (!S.cfg.on) return offView();
    const r = route();
    if (r.startsWith('q/') && STEPS.includes(r.slice(2))) return questionView(r.slice(2));
    if (r === 'results') return resultsView();
    const m = /^look\/([^/]+)\/([0-9a-f-]{36})$/.exec(r);
    if (m) return lookView(decodeURIComponent(m[1]), m[2]);
    return startView();
  }
  window.IBImagine = { state: S, draw };
  boot();
})();
