/* «الخطط والأفكار» (AM-001 — brief-AM-v3.md / answer-AM-v1.md، خطة docs/superpowers/plans/2026-12-29-marketing-assistants.md).
   الشاشة جوه «التسويق › الخطة الإعلانية» كاختيار تاني جنب «الأسابيع» (#marketing-plans): قايمة الخطط والأفكار ببحث وبالحالة (وباقي
   الفلاتر والترتيب من الكيت)، وخطة جديدة بالإيد، وتفاصيل الخطة ونقلاتها.
   اللي بيتحفظ في mkt_plans (0400)، والقراية والكتابة من IBPlans (adapter/marketing-plans.js) — والسيرفر هو اللي بيحط الكود ويمسك
   الصلاحيات والنقلات. الصرف والنشر مش هنا: «افتح كامبين من الخطة» بيفتح «كامبين جديدة» متملّية، والكامبين واحدة مهما اتضغط.
   Pure helpers are exported (node, the tests): kinds, statuses, inputOf, validate, filterOf, shareOf, statusCan, piecesOf. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBMktPlans = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const U = () => w.IBUI || {};
  const K = () => w.IBKit || {};
  const D = () => w.IBPlans || null;
  const S = () => w.IBSettings || null;

  const KINDS = Object.freeze([['campaign', 'كامبين'], ['blog', 'مقال / بلوج'], ['vlog', 'فيديو / فلوج'], ['event', 'معرض'], ['print', 'مطبوعات']]);
  const STATUS = Object.freeze({ idea: 'فكرة', draft: 'مسودة', approved: 'معتمدة', done: 'خلصت', dropped: 'اتشالت' });
  const STATUS_TONE = Object.freeze({ idea: 'info', draft: 'gold', approved: 'success', done: 'brand', dropped: 'neutral' });
  const STATUS_ORDER = Object.freeze(['idea', 'draft', 'approved', 'done', 'dropped']);
  const GOALS = Object.freeze(['منتج جديد', 'مجموعة جديدة', 'وعي بخدمة', 'عرض / خصم']);
  const MAX_SOURCES = 6; const NAME_MAX = 120; const IDEA_MAX = 2000; const WHY_MAX = 600; const AUD_MAX = 600; const BUDGET_MAX = 1000000;

  const clean = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  // «٣٬٠٠٠» and «3,000» are the same number
  const num = (v) => { const t = String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٬\s]/g, '').replace('٫', '.'); return t === '' || !Number.isFinite(Number(t)) ? null : Number(t); };
  const fold = (v) => (K().foldAr ? K().foldAr(v) : String(v == null ? '' : v).toLowerCase()); // «احمد» finds «أحمد»
  const dayL = (d) => (!d ? '—' : K().dlabel ? K().dlabel(d) : d); // «30 ديسمبر 2026»
  const money = (v) => (v == null ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const iso = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const kindName = (k) => (KINDS.find((x) => x[0] === k) || [, k])[1];
  // the settings win when they have a «plan» list; a statusLabel that only echoes the code is not a name
  const statusName = (s) => { const L = S(); try { if (L && L.statusLabel) { const v = L.statusLabel('plan', s); if (v && v !== s) return v; } } catch (e) { /* not loaded */ } return STATUS[s] || s; };
  const tone = (s) => STATUS_TONE[s] || 'neutral';

  /** What the form holds → what mkt_plan_put takes. Empty stays null (a field nobody filled is not a zero). */
  function inputOf(f, o) {
    const x = f || {};
    const src = (Array.isArray(x.sources) ? x.sources : []).map((s) => ({ title: clean(s && s.title, 120), url: String((s && s.url) || '').trim().slice(0, 500) }))
      .filter((s) => s.title || s.url).slice(0, MAX_SOURCES);
    return { id: (o && o.id) || null, seen: (o && o.seen) || null, status: x.status === 'draft' ? 'draft' : 'idea',
      name: clean(x.name, NAME_MAX), kind: KINDS.some((k) => k[0] === x.kind) ? x.kind : 'campaign',
      idea: clean(x.idea, IDEA_MAX) || null, why: clean(x.why, WHY_MAX) || null,
      goal: GOALS.includes(x.goal) ? x.goal : null, budget: num(x.budget), audience: clean(x.audience, AUD_MAX) || null,
      regions: (Array.isArray(x.regions) ? x.regions : []).map(String).filter(Boolean),
      from_day: iso(x.fromDay), to_day: iso(x.toDay),
      sources: src };
  }

  /** The form's own check before the server's: a field name → the message (the server has the last word). */
  function validate(f) {
    const e = {}; const x = f || {};
    const name = clean(x.name, NAME_MAX + 1);
    if (!name) e.name = 'اكتب اسم للخطة'; else if (name.length > NAME_MAX) e.name = 'الاسم أقصاه ' + NAME_MAX + ' حرف';
    if (!KINDS.some((k) => k[0] === x.kind)) e.kind = 'اختار نوع الخطة';
    if (String(x.idea || '').length > IDEA_MAX) e.idea = 'الفكرة أقصاها ' + IDEA_MAX + ' حرف';
    if (String(x.why || '').length > WHY_MAX) e.why = 'السبب أقصاه ' + WHY_MAX + ' حرف';
    if (x.budget != null && String(x.budget).trim() !== '') { const b = num(x.budget); if (b == null || b < 0 || b > BUDGET_MAX) e.budget = 'اكتب رقم من 0 لمليون'; }
    if (String(x.audience || '').length > AUD_MAX) e.audience = 'الجمهور أقصاه ' + AUD_MAX + ' حرف';
    if (iso(x.fromDay) && iso(x.toDay) && x.toDay < x.fromDay) e.toDay = 'لازم يكون بعد يوم البداية';
    const src = (Array.isArray(x.sources) ? x.sources : []).filter((s) => s && (String(s.title || '').trim() || String(s.url || '').trim()));
    if (src.length > MAX_SOURCES) e.sources = 'المصادر لحد ' + MAX_SOURCES;
    else if (src.some((s) => !/^https:\/\/[^\s<>"]+$/.test(String(s.url || '').trim()))) e.sources = 'كل مصدر محتاج لينك بيبدأ بـ https';
    else if (src.some((s) => !clean(s.title, 120))) e.sources = 'اكتب عنوان لكل مصدر';
    return e;
  }

  /** The list by the toolbar: a word in the name / the idea / the code, and a status — «الكل» is every plan but the dropped ones. */
  function filterOf(rows, q) {
    const f = q || {}; const word = fold(f.q).trim();
    return (Array.isArray(rows) ? rows : []).filter((x) => {
      if (!x) return false;
      if (!f.status || f.status === 'all' ? x.status === 'dropped' : x.status !== f.status) return false;
      return !word || fold((x.name || '') + ' ' + (x.idea || '') + ' ' + (x.code || '')).includes(word);
    });
  }

  /** The share file: the same table the screen shows (IBShare.open draws the PDF and the sheet from it); who(plan) names its maker. */
  function shareOf(rows, who) {
    return { headers: ['الاسم', 'الكود', 'النوع', 'الحالة', 'الهدف', 'الميزانية (ج.م)', 'تبدأ', 'تخلص', 'الجمهور', 'جهّزها', 'آخر تعديل'],
      rows: (Array.isArray(rows) ? rows : []).map((x) => [x.name || '—', x.code || '—', kindName(x.kind), statusName(x.status), x.goal || '—', money(x.budget),
        dayL(x.fromDay), dayL(x.toDay), x.audience || '—', (who && who(x)) || '—', dayL(dayOf(x.updatedAt))]) };
  }

  /** «2 بوست · 1 مقال»: what a plan's `pieces` counts, in words ('' = nothing planned). */
  const PIECES = [['post', 'بوست'], ['carousel', 'كاروسيل'], ['video', 'فيديو'], ['blog', 'مقال'], ['print', 'مطبوع']];
  const piecesOf = (p) => PIECES.filter(([k]) => p && Number(p[k]) > 0).map(([k, l]) => Number(p[k]) + ' ' + l).join(' · ');

  /** Which status moves the member may press from where (the server checks the same, and «اعتمد» needs marketing.publish). */
  function statusCan(from, to, mayPublish) {
    if (!STATUS[to] || !STATUS[from] || from === to) return false;
    if (to === 'approved' && !mayPublish) return false;
    return (from === 'idea' && (to === 'draft' || to === 'dropped'))
      || (from === 'draft' && (to === 'approved' || to === 'dropped'))
      || (from === 'approved' && (to === 'done' || to === 'draft' || to === 'dropped'))
      || (from === 'done' && (to === 'draft' || to === 'dropped'))
      || (from === 'dropped' && to === 'draft');
  }

  const dayOf = (iso2) => { if (!iso2) return ''; const d = new Date(iso2); if (isNaN(d)) return ''; try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d); } catch (e) { return String(iso2).slice(0, 10); } };

  // ---------------------------------------------------------------- the screen (only in the browser)
  // AM-002: the same sentence and the same date words the plans screen uses — the card in the chat says them too (no second list in
  // marketing.js), and a saved plan that fell back to a draft says why in these words
  const SAVED_DRAFT = 'اتحفظت، ورجعت مسودة لحد ما تتعتمد تاني';
  const PURE = { KINDS, STATUS, STATUS_TONE, STATUS_ORDER, GOALS, MAX_SOURCES, inputOf, validate, filterOf, shareOf, statusCan, kindName, statusName, piecesOf, tone, dayL, SAVED_DRAFT, regionsOf: (x) => (Array.isArray(x) ? x : []).map((r) => D().stateName(r)).join(' · ') };
  if (typeof document === 'undefined') return Object.freeze(PURE);
  const h = (...a) => U().h(...a);
  const Button = (o) => U().Button(o);
  const chip = (label, on, onClick, attrs) => h('button', Object.assign({ type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(!!on), 'aria-pressed': String(!!on), onClick }, attrs || {}), label);
  const M = { q: '', status: 'all', busy: false, err: null, opened: false };
  let ctx = { redraw: () => {}, openCampaign: null, agentName: null };
  const rows = () => (D() ? D().rows() : []);
  const agentName = (id) => (ctx.agentName && ctx.agentName(id)) || id;
  const memberName = (id) => { const T = w.IBTickets; const n = id && T && T.nameOf ? T.nameOf(id) : ''; return n && n !== '—' ? n : ''; };
  // «جهّزها»: the assistant that wrote it, or the member who did
  const who = (x) => (x.agentId ? agentName(x.agentId) : memberName(x.createdBy)) || '—';

  // the page draws itself whole: the search box keeps its focus and its caret
  function redraw() {
    const a = document.activeElement; const at = a && a.id === 'plans-q' ? [a.selectionStart, a.selectionEnd] : null;
    ctx.redraw();
    const q = at && document.getElementById('plans-q'); if (q && q !== document.activeElement) { q.focus({ preventScroll: true }); try { q.setSelectionRange(at[0], at[1]); } catch (e) { /* not a text box */ } }
  }
  async function read() { // the draw that calls it says «بنجيب الخطط…» already
    M.busy = true; M.err = null;
    const [r] = await Promise.all([D().load(), D().states()]);
    M.busy = false; M.opened = true; M.err = r.ok ? null : r.message; redraw();
  }
  // a teammate's change (the adapter read the list again), and the sign-out: the next member starts from nothing
  document.addEventListener('ib:plans', (e) => {
    if (e.detail && e.detail.cleared) { Object.assign(M, { q: '', status: 'all', err: null, opened: false }); return; }
    if (M.opened && !M.busy && document.querySelector('[data-plans-bar]') && !document.querySelector('.scrim')) redraw();
  });

  // ---------- the form: a plan written by hand (the assistant writes its own through the server)
  function openForm(x) {
    const isNew = !x; const src = x && x.sources.length ? x.sources.map((s) => ({ title: s.title || '', url: s.url || '' })) : [{ title: '', url: '' }];
    const values = x ? { name: x.name, kind: x.kind, status: x.status, idea: x.idea, why: x.why, goal: x.goal, budget: x.budget == null ? '' : String(x.budget), audience: x.audience, fromDay: x.fromDay || '', toDay: x.toDay || '', regions: x.regions.slice(), sources: src }
      : { name: '', kind: 'campaign', status: 'draft', idea: '', why: '', goal: '', budget: '', audience: '', fromDay: '', toDay: '', regions: [], sources: src };
    const F = K().field;
    const pick = (id, label, key, list, f, set, required) => U().FieldShell({ id, label, required }, h('div', { class: 'chips', role: 'radiogroup', 'aria-label': label, ['data-' + id]: '' },
      list.map(([v, l]) => chip(l, (f[key] || '') === v, () => set(key, v, true), { 'data-v': v }))));
    K().form({ title: isNew ? 'خطة أو فكرة جديدة' : 'تعديل «' + x.name + '»', wide: true, submitLabel: isNew ? 'احفظ' : 'احفظ التعديل', values, validate,
      note: x && x.status === 'approved' ? U().InlineNote({ kind: 'warning', children: D().can().publish ? 'الخطة معتمدة. لو غيّرت الميزانية أو الأيام هترجع مسودة وتتعتمد تاني.' : 'الخطة معتمدة. أي تعديل منك هيرجّعها مسودة لحد ما تتعتمد تاني.' }) : null,
      fields: (f, e, set, draw) => {
        const L = f.sources; const srcRow = (s, i) => h('div', { class: 'plans-src', 'data-plan-src': String(i) },
          h('div', { class: 'input' }, h('input', { id: 'plan-src-t' + i, placeholder: 'العنوان: ترند، معرض، منافس', maxlength: '120', value: s.title, 'aria-label': 'عنوان المصدر ' + (i + 1), onInput: (ev) => { s.title = ev.target.value; } })),
          h('div', { class: 'input' }, h('input', { id: 'plan-src-u' + i, placeholder: 'https://', maxlength: '500', value: s.url, 'aria-label': 'لينك المصدر ' + (i + 1), dir: 'ltr', inputmode: 'url', onInput: (ev) => { s.url = ev.target.value; } })),
          L.length > 1 ? U().IconButton({ icon: 'close', label: 'شيل المصدر ' + (i + 1), onClick: () => { L.splice(i, 1); draw(); } }) : null);
        return [
          F.text('name', 'الاسم', f, e, set, { required: true, maxlength: NAME_MAX }),
          K().two(pick('plan-kind', 'النوع', 'kind', KINDS, f, set, true), isNew ? pick('plan-status', 'احفظها كـ', 'status', [['draft', 'خطة (مسودة)'], ['idea', 'فكرة لسه']], f, set) : pick('plan-goal', 'الهدف', 'goal', GOAL_PICK, f, set)),
          isNew ? pick('plan-goal', 'الهدف', 'goal', GOAL_PICK, f, set) : null,
          F.area('idea', 'الفكرة', f, e, set, { rows: 3, maxlength: IDEA_MAX, help: 'إيه اللي هيتعمل، ولمين، وبإيه' }),
          F.area('why', 'ليه دلوقتي', f, e, set, { rows: 2, maxlength: WHY_MAX, help: 'السبب: ترند أو معرض أو رقم' }),
          h('div', { class: 'plans-3' }, F.text('budget', 'الميزانية', f, e, set, { inputmode: 'decimal', maxlength: 12, suffix: 'ج.م', help: 'رقم تخطيط بس، مفيش صرف' }), F.date('fromDay', 'تبدأ يوم', f, e, set), F.date('toDay', 'تخلص يوم', f, e, set)),
          K().two(F.area('audience', 'الجمهور', f, e, set, { rows: 2, maxlength: AUD_MAX }),
            K().MultiPick({ id: 'plan-regions', label: 'المناطق', field: true, options: D().statesNow().map((s) => [s.code, s.name]), value: f.regions, onChange: (v) => { f.regions = v; }, placeholder: 'اختار المحافظات' })),
          U().FieldShell({ id: 'plan-src', label: 'المصادر', error: e.sources, help: 'لحد ' + MAX_SOURCES + '، وكل واحد عنوان ولينك' }, h('div', { class: 'stack', 'data-plan-sources': '' }, L.map(srcRow),
            L.length < MAX_SOURCES ? h('div', null, Button({ size: 'sm', type: 'text', icon: 'plus', label: 'مصدر كمان', onClick: () => { L.push({ title: '', url: '' }); draw(); } })) : null))].filter(Boolean);
      },
      submit: (f, m) => {
        if (m.busy) return false; m.busy = true;
        (async () => {
          const r = await D().save(inputOf(f, { id: x && x.id, seen: x && x.updatedAt })); m.busy = false;
          if (!r.ok) { K().toast(r.reason === 'stale' ? 'حد تاني عدّل الخطة دي وانت بتكتب — انسخ كلامك واقفل وافتحها تاني' : r.message, 'error'); if (r.reason === 'stale') D().load(); return; }
          m.close(); K().toast(r.backToDraft ? SAVED_DRAFT : 'اتحفظت', 'success'); redraw();
        })();
        return false;
      } });
  }
  const GOAL_PICK = [['', 'من غير هدف']].concat(GOALS.map((g) => [g, g]));

  // ---------- the details and the moves
  function openDetail(x) {
    const C = D().can(); let m = null;
    const line = (l, v) => (v == null || v === '' || v === '—' ? null : h('div', { class: 'kvc' }, h('span', { class: 't-small' }, l), h('b', null, v)));
    const move = (to, label, type) => (C.create && statusCan(x.status, to, C.publish) ? Button({ type: type || 'default', label, attrs: { 'data-plan-move': to }, onClick: async () => {
      if (m.busy) return; m.busy = true; const r = await D().setStatus(x.id, to, x.updatedAt); m.busy = false;
      if (!r.ok) { K().toast(r.message, 'error'); if (r.reason === 'stale') { m.close(); D().load(); } return; }
      m.close(); K().toast('الحالة بقت «' + statusName(r.status) + '»', 'success'); redraw(); } }) : null);
    const camp = (label, type) => Button({ type, icon: 'megaphone', label, attrs: { 'data-plan-camp': '' }, onClick: () => { m.close(); ctx.openCampaign(x); } });
    const head = (t) => h('h3', { class: 't-h6' }, t);
    const list = [line('الهدف', x.goal), line('الميزانية', x.budget == null ? null : money(x.budget) + ' ج.م'), line('تبدأ', dayL(x.fromDay)), line('تخلص', dayL(x.toDay)), line('الجمهور', x.audience),
      line('المناطق', PURE.regionsOf(x.regions)), line('القطع', piecesOf(x.pieces)), line('المنتجات', x.products.length ? K().n0(x.products.length) : null),
      line('جهّزها', x.agentId && memberName(x.createdBy) ? agentName(x.agentId) + ' مع ' + memberName(x.createdBy) : who(x)), line('آخر تعديل', dayL(dayOf(x.updatedAt)))].filter(Boolean);
    m = U().Modal({ title: x.name, body: [
      h('div', { class: 'acts-inline start' }, K().Tag(tone(x.status), statusName(x.status)), K().Tag('neutral', kindName(x.kind)), h('span', { class: 't-small help', 'data-plan-code': x.code }, x.code)),
      x.idea ? h('p', { class: 't-body plans-text' }, x.idea) : null,
      x.why ? h('p', { class: 't-small plans-text' }, h('b', null, 'ليه دلوقتي: '), x.why) : null,
      h('div', { class: 'kvg' }, list),
      x.sources.length ? h('div', { class: 'stack' }, head('المصادر'), h('ul', { class: 'plans-list' }, x.sources.map((s) => h('li', null, /^https:\/\//.test(s.url || '') ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title || s.url) : s.title)))) : null,
      x.steps.length ? h('div', { class: 'stack' }, head('الخطوات'), h('ol', { class: 'plans-list' }, x.steps.map((s) => h('li', null, String((s && s.title) || ''), s && s.agent ? h('small', { class: 'help' }, ' — ' + agentName(s.agent)) : null)))) : null].filter(Boolean),
    footer: [move('dropped', 'شيلها', 'text'), move('draft', x.status === 'idea' ? 'خليها مسودة' : 'رجّعها مسودة'),
      C.create && x.status !== 'dropped' ? Button({ icon: 'edit', label: 'تعديل', attrs: { 'data-plan-edit': '' }, onClick: () => { m.close(); openForm(x); } }) : null,
      move('done', 'خلصت'), move('approved', 'اعتمد', 'primary'),
      // one campaign for a plan: the one it has, or a new one once the plan is approved
      ctx.openCampaign && C.create && x.campaignId ? camp('افتح الكامبين', x.status === 'approved' ? 'primary' : 'default') : ctx.openCampaign && C.create && x.status === 'approved' ? camp('افتح كامبين من الخطة', 'primary') : null].filter(Boolean) });
    m.el.classList.add('wide'); m.el.dataset.plan = x.id;
  }

  // ---------- the view
  function tab(c) {
    Object.assign(ctx, c || {});
    if (!M.opened && !M.busy) read();
    const C = D().can(); const all = rows(); const L = filterOf(all, M);
    const q = h('input', { type: 'search', id: 'plans-q', placeholder: 'دوّر باسم الخطة أو الفكرة أو الكود', 'aria-label': 'بحث في الخطط والأفكار', value: M.q });
    q.addEventListener('input', () => { M.q = q.value; redraw(); });
    const bar = h('div', { class: 'toolbar', 'data-plans-bar': '' }, h('label', { class: 'search search-field' }, U().Icon('search', 'sm'), q),
      h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'الحالة', 'data-plans-status': '' }, [['all', 'الكل']].concat(STATUS_ORDER.map((s) => [s, statusName(s)])).map(([v, l]) =>
        chip(l + ' (' + filterOf(all, { status: v }).length + ')', M.status === v, () => { M.status = v; redraw(); }, { 'data-status': v }))),
      h('span', { class: 'grow' }),
      L.length ? Button({ icon: 'share', label: 'مشاركة', attrs: { 'data-plans-share': '' }, onClick: () => { const sh = shareOf(L, who); w.IBShare.open({ title: 'الخطط والأفكار', sub: K().n0(L.length) + ' خطة وفكرة', name: 'الخطط والأفكار', headers: sh.headers, rows: sh.rows }); } }) : null,
      C.create ? Button({ type: 'brand', icon: 'plus', label: 'خطة جديدة', attrs: { 'data-plans-add': '' }, onClick: () => openForm(null) }) : null);
    const body = M.err ? h('div', { class: 'stack', 'data-plans-err': '' }, h('p', { class: 'err-msg', role: 'alert' }, 'الخطط ماتحمّلتش — ' + M.err), h('div', null, Button({ size: 'sm', icon: 'refresh', label: 'جرّب تاني', onClick: () => { read(); redraw(); } })))
      : !M.opened ? h('p', { class: 't-small help', 'data-plans-loading': '' }, 'بنجيب الخطط…')
        : !L.length ? K().Empty(all.length ? 'مفيش خطة بالاختيار ده' : 'لسه مفيش خطط ولا أفكار', all.length ? 'جرّب كلمة تانية أو حالة تانية.' : 'اكتب أول خطة أو فكرة من «خطة جديدة».')
          : U().Table({ cls: 'dt plans-tbl', headers: ['الاسم', 'النوع', 'الحالة', 'الميزانية (ج.م)', 'تبدأ', 'تخلص', 'جهّزها', 'آخر تعديل', ''], rows: L.map((x) => [
            h('button', { type: 'button', class: 'plans-name link-btn', 'data-plan-open': x.id, onClick: () => openDetail(x) }, h('b', null, x.name), h('small', { class: 'help' }, x.code)),
            kindName(x.kind), K().Tag(tone(x.status), statusName(x.status)), K().Num(money(x.budget)), dayL(x.fromDay), dayL(x.toDay), who(x), dayL(dayOf(x.updatedAt)),
            K().RowMenu([{ label: 'التفاصيل', icon: 'eye', run: () => openDetail(x) }, C.create && x.status !== 'dropped' ? { label: 'تعديل', icon: 'edit', run: () => openForm(x) } : null,
              C.create && x.campaignId && ctx.openCampaign ? { label: 'افتح الكامبين', icon: 'megaphone', run: () => ctx.openCampaign(x) } : null].filter(Boolean))]) });
    return [bar, K().Section('الخطط والأفكار', [body], null, { sub: 'خطط التسويق وأفكاره وحالة كل واحدة — الصرف والنشر من الكامبين نفسها', noun: ['خطة', 'الخطط والأفكار'], count: L.length === all.length ? null : [L.length, all.length] })];
  }

  return Object.freeze(Object.assign(PURE, { tab, openForm, openDetail }));
});
