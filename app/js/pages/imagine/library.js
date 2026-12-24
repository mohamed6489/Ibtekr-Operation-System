/* «تخيّل مع ابتكر» — the panel's «التصميمات» (decision 35 in docs/superpowers/plans/2026-12-23-imagine.md). Runs after admin.js on
   app/imagine-admin.html, on the page's own globals (app.js) and IBImagineAdmin (panel.js).
   The library: a card for every design with its picture (or its pieces), what it is and what it costs — found by its name or by a piece in it.
   The editor: one design in four steps — الأوضة · القطع · الصورة · النشر — with its card beside them as it changes. A draft is saved by itself
   on the way from step to step; what customers already see changes only by «احفظ التغييرات». */
(function () {
  'use strict';
  const A = window.IBImagineAdmin; const $ = (id) => document.getElementById(id);
  const MAX = 10; // the pieces of one design (the server's own — imagine_look_save)
  const ST = { pub: ['منشور', 'b-green'], draft: ['مسودة', 'b-gold'], hidden: ['مخفي', ''] };
  const put = panelPut, keep = panelKeep, words = panelWords, fold = panelFold, textOf = panelText;
  const picOf = (L) => (hasImg(L) ? `<img src="${esc(smallPic(L))}" alt="" loading="lazy" decoding="async">` : `<span class="lbc-c n${Math.min(4, lookItems(L).length)}">${lookItems(L).slice(0, 4).map((it) => `<img src="${pimg(it.id)}" alt="" loading="lazy" decoding="async">`).join('') || ic('image')}</span>`);
  const nameOf = (L) => lv(L.title) || 'تصميم من غير اسم';

  // ================================================================ the library
  const LB = { q: '', st: 'all', room: 'all', sel: new Set(), run: '', busy: false };
  const STATES = [['all', 'الكل'], ['pub', 'منشور'], ['draft', 'مسودة'], ['hidden', 'مخفي'], ['nopic', 'من غير صورة']];
  const inState = (L, st) => st === 'all' || (st === 'nopic' ? !hasImg(L) : L.status === st);
  const newest = () => [...A.rooms()].sort((a, b) => (b.at || '9').localeCompare(a.at || '9')); // (one made in this visit has no stamp yet: first)
  function listed(but) { // but = the filter left out (each chip counts what the others leave)
    const w = words(LB.q); return newest().filter((L) => (but === 'st' || inState(L, LB.st)) && (LB.room === 'all' || L.room === LB.room)
      && (!w.length || w.every((x) => fold(nameOf(L) + ' ' + L.title.en).includes(x)) || lookItems(L).some((it) => w.every((x) => textOf(P(it.id)).includes(x)))));
  }
  function card(L) {
    const [st, tone] = ST[L.status] || ST.draft, name = esc(nameOf(L)), id = esc(L.id), on = LB.sel.has(L.id);
    return `<article class="lbc${on ? ' sel' : ''}" data-lb="${id}"><a class="lbc-p" href="#admin-edit-${id}" tabindex="-1" aria-hidden="true">${picOf(L)}<span class="tag ${tone}">${st}</span>${hasImg(L) ? '' : '<span class="tag b-warn lbc-n">من غير صورة</span>'}</a>
      <label class="lbc-ck"><input type="checkbox" class="tcheck" data-lb-sel="${id}" ${on ? 'checked' : ''} aria-label="حدّد «${name}»"></label>
      <div class="lbc-b"><h3><a href="#admin-edit-${id}">${name}</a></h3><p class="xs muted">${esc(roomName(L.room) || 'من غير غرفة')} · ${L10().pieces(nf(L.items.length))}</p>${L.oos ? `<p class="xs lbc-w">${ic('info', 's')}فيه قطعة خلصت</p>` : ''}
        <div class="row between"><b>${money(lookTotal(L))}</b><span class="rel"><button class="icon-btn sq" type="button" data-menu="${id}" aria-label="إجراءات «${name}»" aria-haspopup="menu">${ic('dots', 's')}</button></span></div></div></article>`;
  }
  function library() {
    if (!$('lbGrid')) {
      adminShell('admin-library', panelHead('التصميمات', 'التصميمات الجاهزة اللي العميل بيختار منها. دوس على أي تصميم عشان تعدّله.', `<a class="btn btn-gold" href="#admin-new-room">${ic('plus')}تصميم جديد</a>`)
        + `<div id="lbKept"></div><div class="lb-top"><label class="search"><span class="sr">دوّر في التصميمات</span>${ic('search')}<input id="lbQ" type="search" placeholder="دوّر باسم التصميم أو قطعة فيه…" value="${esc(LB.q)}"></label><select class="inp-s" id="lbRoom" aria-label="الغرفة"></select><div class="chips" id="lbSt" role="group" aria-label="الحالة"></div></div>
        <div id="lbRun" role="status" aria-live="polite"></div><div class="lbg" id="lbGrid"></div><div class="hs-bar lb-bar" id="lbBar" hidden></div>`);
    }
    for (const id of [...LB.sel]) if (!lookById(id)) LB.sel.delete(id);
    const rest = listed('st'), rows = rest.filter((L) => inState(L, LB.st)); const c = document.querySelector('.ptabs .cnt'); if (c) c.textContent = nf(A.rooms().length);
    put($('lbKept'), left ? `<div class="callout">${ic('info')}<span>«${esc(nameOf(left.d))}» فيه تغييرات لسه ماتحفظتش — العميل شايف القديم.</span><span class="row"><button class="btn btn-ghost btn-s" type="button" data-left="drop">تجاهلها</button><a class="btn btn-line btn-s" href="#admin-edit-${esc(left.d.id)}">كمّل</a></span></div>` : '');
    put($('lbRoom'), `<option value="all">كل الغرف</option>${roomOpts().map((o) => `<option value="${esc(o.v)}">${esc(roomName(o.v))}</option>`).join('')}`); $('lbRoom').value = LB.room;
    put($('lbSt'), STATES.map(([k, l]) => { const n = rest.filter((L) => inState(L, k)).length; return n || k === 'all' || LB.st === k ? `<button class="chip" type="button" data-lb-st="${k}" aria-pressed="${LB.st === k}">${l} <span class="num">${nf(n)}</span></button>` : ''; }).join(''));
    put($('lbRun'), LB.run ? `<div class="callout">${LB.busy ? '<span class="spin"></span>' : ic('info')}<span>${esc(LB.run)}</span></div>` : '');
    put($('lbGrid'), rows.length ? rows.map(card).join('') : A.rooms().length ? `<div class="empty">${ic('search')}<b>مفيش تصميمات بالاختيارات دي</b><button class="btn btn-line" type="button" data-lb-clear>وريني الكل</button></div>`
      : `<div class="empty">${ic('grid')}<b>لسه مفيش تصميمات</b><p class="small">اعمل أول تصميم في أربع خطوات، أو ابدأ بالتصميمات الجاهزة من «نظرة عامة».</p><a class="btn btn-gold" href="#admin-new-room">${ic('plus')}تصميم جديد</a></div>`);
    const sel = [...LB.sel].map(lookById), bare = sel.filter((L) => !hasImg(L)).length, bar = $('lbBar'); bar.hidden = !sel.length;
    put(bar, sel.length ? `<span class="row"><b>${L10().designs(nf(sel.length))}</b>${rows.some((L) => !LB.sel.has(L.id)) ? `<button class="btn hs-un btn-s" type="button" data-lb-all>اختار الكل (${nf(rows.length)})</button>` : ''}<button class="btn hs-un btn-s" type="button" data-lb-none>إلغاء التحديد</button></span>
      <span class="row">${bare ? `<button class="btn btn-gold btn-s" type="button" data-lb-gen ${LB.busy ? 'disabled' : ''}>${ic('spark', 's')}ولّد صور ${bare === sel.length ? 'هم' : nf(bare)}</button>` : ''}<button class="btn hs-un btn-s" type="button" data-lb-set="pub">انشر</button><button class="btn hs-un btn-s" type="button" data-lb-set="hidden">اخفي</button></span>` : '');
  }
  function menu(btn) {
    const was = document.querySelector('.menu'); document.querySelectorAll('.menu').forEach((m) => m.remove()); if (was && btn.parentElement.contains(was)) return;
    const L = lookById(btn.dataset.menu), m = document.createElement('div'), row = (act, icon, l, cls) => `<button type="button" role="menuitem" data-act="${act}" data-id="${esc(L.id)}" class="${cls || ''}">${ic(icon, 's')}${l}</button>`; m.className = 'menu'; m.setAttribute('role', 'menu');
    m.innerHTML = row('view', 'eye', 'شوفه زي العميل') + row('dup', 'dup', 'اعمل نسخة') + (L.status === 'pub' ? row('hide', 'eyeoff', 'اخفيه من الصفحة') : row('pub', 'eye', 'انشره')) + row('del', 'trash', 'احذفه', 'dang');
    btn.parentElement.append(m); const r = m.getBoundingClientRect(); if (r.bottom > window.innerHeight - 8 && btn.getBoundingClientRect().top > r.height + 70) m.classList.add('up'); m.firstElementChild.focus({ preventScroll: true });
  }
  const lacks = (L) => (!L.items.length ? 2 : !L.room ? 1 : !hasImg(L) ? 3 : 0); // the step that is missing before a design can be published
  function setStatus(list, to) {
    const can = to === 'pub' ? list.filter((L) => !lacks(L)) : list, no = list.length - can.length, now = can.filter((L) => L.status !== to); now.forEach((L) => { L.status = to; }); if (now.length) persist(); library();
    toast((now.length ? (to === 'pub' ? 'اتنشر ' : 'اتخفى ') + L10().designs(nf(now.length)) : no ? '' : to === 'pub' ? 'منشورين أصلًا' : 'مخفيين أصلًا') + (no ? (now.length ? ' — و' : '') + L10().designs(nf(no)) + ' ناقصهم صورة أو قطع، فمااتنشروش' : ''), no ? 6000 : 0);
  }
  async function remove(id) {
    const L = lookById(id); if (!L) return; const yes = await panelAsk({ title: 'تحذف «' + esc(nameOf(L)) + '»؟', text: 'هيتشال من الصفحة ومن هنا. المنتجات نفسها مش هتتأثر على الموقع.', yes: 'احذفه', danger: true }); if (!yes) return;
    S.looks = S.looks.filter((l) => l.id !== id); LB.sel.delete(id); if (ED && S.draft && S.draft.id === id) { S.draft = null; ED = null; } persist(); toast('اتحذف'); go('admin-library');
  }
  function copy(id) {
    const L = lookById(id), c = clone(L); Object.assign(c, { id: 'r-' + Date.now().toString(36), status: 'draft', updated_at: null, at: null, title: { ar: (L.title.ar + ' (نسخة)').slice(0, 80), en: L.title.en ? (L.title.en + ' (copy)').slice(0, 80) : '' } });
    S.looks.unshift(c); persist(); toast('اتعملت نسخة كمسودة'); if (route() === 'admin-library') library(); else go('admin-library');
  }
  async function bulkGen() {
    if (LB.busy) return; const ids = [...LB.sel].filter((id) => lookById(id) && !hasImg(lookById(id))); LB.busy = true; const say = (t) => { LB.run = t; if (route() === 'admin-library') library(); };
    try { LB.run = await A.generate(ids, say); } finally { LB.busy = false; if (route() === 'admin-library') library(); }
  }

  // ================================================================ the editor
  let ED = null; // the open design's side of the page: its step, what the picker shows, what is being saved or made (the design itself = S.draft)
  let left = null; // a published design whose changes were not saved when the browser's «back» took the member away: { d, e }
  let count = 0;
  const NAMES = ['', 'الأوضة', 'القطع', 'الصورة', 'النشر'];
  const styleOpts = () => qq('room', 'styles').opts || [], colorOpts = () => qq('room', 'colors').opts || [], lightOpts = () => qq('room', 'light').opts || [];
  const onEditor = () => /^admin-(new|edit)-/.test(route());
  const autoName = (d) => { const r = roomOpts().find((o) => o.v === d.room), s = styleOpts().find((o) => o.v === d.styles[0]); return { ar: [r ? r.ar : 'تصميم جديد', s && s.ar].filter(Boolean).join(' · ').slice(0, 80), en: [r ? r.en : 'New design', s && s.en].filter(Boolean).join(' · ').slice(0, 80) }; };
  const named = (d) => { const a = autoName(d); for (const l of ['ar', 'en']) if (!ED.typed[l]) d.title[l] = a[l]; return d; };
  const total = (d) => d.items.reduce((s, it) => s + (P(it.id) ? P(it.id).price * it.qty : 0), 0);
  const worth = () => !!S.draft && S.draft.items.length > 0; // something to keep
  const dirty = () => !!S.draft && !!ED && A.sig(named(S.draft)) !== ED.saved;
  const spots = (d) => d.items.filter((it) => (d.hotspots || {})[it.id]).length;

  function open(d, step) {
    const first = d.items.findIndex((it) => it.id === d.hero); if (first > 0) d.items.unshift(d.items.splice(first, 1)[0]); d.hero = d.items.length ? d.items[0].id : null; // the first piece is the main one
    const a = autoName(d); S.draft = d;
    ED = { key: ++count, step, typed: { ar: !!d.title.ar && d.title.ar !== a.ar, en: !!d.title.en && d.title.en !== a.en }, saved: '', q: '', cat: 0, f: {}, sort: 'fit', shown: 30, seed: 0, sug: '', undo: '', pop: 0, hot: 0, notes: '', gen: { busy: false, say: '' }, price: { key: '' }, busy: '', lang: 'ar', big: false };
    ED.saved = d.isNew ? '' : A.sig(named(d)); if (d.isNew) ED.saved = A.sig(d); hotNext();
  }
  function page(r) {
    if (r === 'admin-queue' || r.startsWith('admin-library')) {
      const f = r === 'admin-queue' ? 'nopic' : r.slice(14); if (f) { if (STATES.some((s) => s[0] === f)) Object.assign(LB, { st: f, room: 'all', q: '' }); history.replaceState(null, '', '#admin-library'); }
      return library();
    }
    if (r.startsWith('admin-new')) { if (!S.draft || !ED || !S.draft.isNew) open({ id: 'r-' + Date.now().toString(36), kind: 'room', title: { ar: '', en: '' }, desc: { ar: '', en: '' }, items: [], hero: null, styles: [], colors: [], room: null, light: null, status: 'draft', image: null, thumb: null, imagePath: null, hotspots: {}, oos: null, isNew: true }, 1); return editor(); }
    const id = r.slice(11);
    if (!S.draft || !ED || String(S.draft.id) !== id) {
      if (left && String(left.d.id) === id) { S.draft = left.d; ED = left.e; left = null; } else { const L = lookById(id); if (!L) return go('admin-library'); const d = clone(L); open(d, lacks(d) || 4); }
    }
    return editor();
  }
  function editor() {
    if (ED.hold) return; // a hand is on a piece: drawn when it lets go
    if (!$('ed') || $('ed').dataset.of !== String(ED.key)) {
      adminShell('admin-library', `<div class="ed" id="ed" data-of="${ED.key}"><div id="edHead"></div><nav id="edSteps" aria-label="خطوات التصميم"></nav><div class="ed-g"><div class="ed-m" id="edMain"></div><aside class="ed-s" id="edSide" aria-label="شكله عند العميل"></aside></div><div class="ed-foot" id="edFoot"></div></div>`);
    }
    paint();
  }
  function paint() {
    const d = named(S.draft); $('ed').dataset.step = String(ED.step);
    keep(() => {
      put($('edHead'), headHtml(d)); put($('edSteps'), stepsHtml(d));
      [null, step1, step2, step3, step4][ED.step](d);
      if (ED.step < 4) put($('edSide'), `<div class="lbl">شكله عند العميل</div>${d.items.length || hasImg(d) ? `<div inert>${lookCard({ ...d, status: 'pub' })}</div>` : `<div class="box empty">${ic('image')}<p class="small">أول ما تختار قطع هتشوف التصميم هنا.</p></div>`}`);
      foot();
    });
  }
  function headHtml(d) {
    const [st, tone] = ST[d.status] || ST.draft;
    return `<div class="ed-h"><a class="icon-btn sq" href="#admin-library" aria-label="رجوع للتصميمات">${ic('back', 'flip')}</a><div><h1>${d.isNew ? 'تصميم جديد' : esc(nameOf(d))}</h1>${d.isNew ? '' : `<span class="tag ${tone}">${st}</span>`}</div>
      ${d.isNew ? '' : `<span class="row"><button class="btn btn-ghost btn-s" type="button" data-act="dup" data-id="${esc(d.id)}">${ic('dup', 's')}<span>نسخة</span></button><button class="btn btn-ghost btn-s ed-del" type="button" data-act="del" data-id="${esc(d.id)}">${ic('trash', 's')}<span>احذف</span></button></span>`}</div>`;
  }
  function stepsHtml(d) {
    const n = d.items.length, state = ['', [roomName(d.room), d.styles.map((v) => optLabel('room', 'styles', v)).join('، ')].filter(Boolean).join(' · ') || 'اختار الأوضة', n ? L10().pieces(nf(n)) : 'لسه مفيش قطع', hasImg(d) ? (spots(d) === n ? 'جاهزة' : nf(spots(d)) + ' من ' + nf(n) + ' نقط') : 'لسه من غير صورة', (ST[d.status] || ST.draft)[0]];
    const done = [0, !!d.room, n > 0, hasImg(d), d.status === 'pub'];
    return `<ol class="ed-st">${[1, 2, 3, 4].map((i) => `<li><button type="button" data-ed-step="${i}" ${ED.step === i ? 'aria-current="step"' : ''} class="${done[i] ? 'ok' : ''}"><span class="ed-n num">${done[i] && ED.step !== i ? ic('check', 's') : nf(i)}</span><span class="ed-l"><b>${NAMES[i]}</b><span class="xs muted">${esc(state[i])}</span></span></button></li>`).join('')}</ol>`;
  }
  function foot() {
    const el = $('edFoot'); if (!el) return; const d = S.draft, s = ED.step, seen = d.status === 'pub', un = dirty();
    const say = ED.busy ? `<span class="spin"></span>${ED.busy}` : un && worth() ? (seen ? 'تغييرات العميل لسه مش شايفها' : 'تغييرات لسه ماتحفظتش') : d.isNew ? '' : seen ? `${ic('check', 's')}منشور` : `${ic('check', 's')}محفوظ`;
    const save = (l, gold) => `<button class="btn ${gold ? 'btn-gold' : 'btn-line'}" type="button" data-ed-save ${ED.busy || (!un && !d.isNew) || !worth() ? 'disabled' : ''}>${l}</button>`;
    const act = s < 4 ? (seen && un ? save('احفظ التغييرات') : '') + `<button class="btn btn-gold" type="button" data-ed-step="${s + 1}">التالي: ${NAMES[s + 1]}${ic('chev', 'flip s')}</button>`
      : seen ? `<button class="btn btn-ghost" type="button" data-ed-hide ${ED.busy ? 'disabled' : ''}>اخفيه من الصفحة</button>${save('احفظ التغييرات', true)}` : `${save(d.status === 'hidden' ? 'احفظ من غير نشر' : 'احفظ مسودة')}<button class="btn btn-gold" type="button" data-ed-pub ${ED.busy ? 'disabled' : ''}>${ic('check')}انشر</button>`;
    put(el, `${s === 2 ? trayHtml(d) : ''}<div class="ed-f">${s > 1 ? `<button class="btn btn-ghost" type="button" data-ed-step="${s - 1}" aria-label="رجوع: ${NAMES[s - 1]}">${ic('back', 'flip s')}<span>رجوع</span></button>` : '<span></span>'}<span class="small ed-say${un && worth() ? ' un' : ''}" role="status">${say}</span><span class="row">${act}</span></div>`);
  }

  // ---------------------------------------------------------------- 1 · الأوضة: the room, the styles, the colours, the light
  function step1(d) {
    const tile = (kind, o, on, pic, multi) => `<button class="ed-t" type="button" data-ed-${kind}="${esc(o.v)}" ${multi ? `aria-pressed="${on}"` : `role="radio" aria-checked="${on}"`}><span class="ed-tp">${pic}</span><b>${esc(lv(o))}</b></button>`;
    const img = (src, icon) => (src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ic(icon));
    const styleImg = (v) => { const L = S.looks.find((l) => hasImg(l) && l.styles[0] === v) || S.looks.find((l) => hasImg(l) && l.styles.includes(v)); if (L) return smallPic(L); const s = STYLES.find((x) => x.v === v), p = s && P(s.img); return p ? pimg(p.id) : (Object.values(S.data.products).find((x) => !x.oos && (x.styles || []).includes(v)) || {}).img || ''; };
    put($('edMain'), `<section class="box"><div class="h2">الأوضة</div><div class="ed-ts r" role="radiogroup" aria-label="الأوضة">${roomOpts().map((o) => tile('room', { v: o.v, ar: roomName(o.v), en: o.en }, d.room === o.v, img(roomPic(o.v), 'room'))).join('')}</div></section>
      <section class="box"><div class="h2">الستايل <span class="small muted">واحد أو أكتر</span></div><div class="ed-ts">${styleOpts().map((o) => tile('style', o, d.styles.includes(o.v), img(styleImg(o.v), 'style'), true)).join('')}</div></section>
      <section class="box"><div class="h2">الألوان <span class="small muted">واحد أو أكتر</span></div><div class="ed-ts">${colorOpts().map((o) => tile('color', o, d.colors.includes(o.v), `<span class="ed-sw">${bars(o.sw || [])}</span>`, true)).join('')}</div></section>
      <section class="box"><div class="h2">الإضاءة <span class="small muted">لو عايز</span></div><div class="chips">${lightOpts().map((o) => `<button class="chip" type="button" data-ed-light="${esc(o.v)}" aria-pressed="${d.light === o.v}">${esc(lv(o))}</button>`).join('')}</div></section>`);
  }

  // ---------------------------------------------------------------- 2 · القطع: the store's pieces, found by place, words, price, style — and the tray
  const shelfP = () => Object.values(S.data.products).filter((p) => !p.oos && p.price > 0 && (p.cat || (p.cats || []).length));
  const above = (p) => { const s = new Set(); for (const c of p.cats || [p.cat]) for (let x = c, i = 0; x && node(x) && i < 9; x = node(x).parent, i++) s.add(x); return s; }; // every place it stands in, up to the root
  const roomCats = (room) => { const R0 = room && roles()[room]; return R0 ? [...R0.furn, R0.rug, R0.cush, ...R0.light, ...R0.decor].flatMap((r) => r.cats) : []; };
  function found() {
    const d = S.draft, f = ED.f, w = words(ED.q), at = new Map();
    const base = shelfP().filter((p) => (f.min == null || p.price >= f.min) && (f.max == null || p.price <= f.max) && (!f.style || (p.styles || []).includes(f.style)) && (!f.color || (p.colors || []).some((c) => colorName(c) === f.color)) && (!f.maker || p.maker === f.maker) && w.every((x) => textOf(p).includes(x)));
    const n = new Map(); for (const p of base) { const s = above(p); at.set(p, s); for (const c of s) n.set(c, (n.get(c) || 0) + 1); }
    const list = ED.cat ? base.filter((p) => at.get(p).has(ED.cat)) : base;
    if (ED.sort !== 'fit') list.sort((a, b) => (ED.sort === 'low' ? a.price - b.price : b.price - a.price));
    else {
      const mine = roomCats(d.room), score = new Map(list.map((p) => [p, d.styles.reduce((s, v) => s + ((p.styles || []).includes(v) ? 3 : (p.styles || []).some((x) => (STYLE_NEAR[v] || []).includes(x)) ? 1.2 : 0), 0) + (mine.some((c) => at.get(p).has(c)) ? 2 : 0) + (p.dims ? 0.4 : 0)]));
      list.sort((a, b) => score.get(b) - score.get(a) || b.id - a.id);
    }
    return { list, n, all: base.length };
  }
  const filters = () => { const f = ED.f; return [f.min != null ? ['min', 'من ' + money(f.min)] : 0, f.max != null ? ['max', 'لحد ' + money(f.max)] : 0, f.style ? ['style', esc(optLabel('room', 'styles', f.style))] : 0, f.color ? ['color', esc(f.color)] : 0, f.maker ? ['maker', `<bdi>${esc(f.maker)}</bdi>`] : 0].filter(Boolean); };
  function catRows(x) {
    const path = []; for (let c = ED.cat; c && node(c); c = node(c).parent) path.unshift(c);
    return [S.data.roots, ...path.map((c) => node(c).kids || [])].map((ids, i) => {
      const own = ids.filter((c) => node(c) && (x.n.get(c) || path[i] === c)).sort((a, b) => (x.n.get(b) || 0) - (x.n.get(a) || 0)); if (!own.length) return '';
      const up = i ? path[i - 1] : 0, chip = (c, l, k, on) => `<button class="chip" type="button" data-pk-cat="${c}" aria-pressed="${on}">${l} <span class="num">${nf(k)}</span></button>`;
      return `<div class="pk-r" role="group" aria-label="${i ? 'أقسام ' + esc(lv(node(up))) : 'الأقسام'}">${chip(up, i ? 'كل ' + esc(lv(node(up))) : 'الكل', i ? x.n.get(up) || 0 : x.all, ED.cat === up)}${own.map((c) => chip(c, esc(lv(node(c))), x.n.get(c) || 0, path[i] === c)).join('')}</div>`;
    }).join('');
  }
  const pieceTile = (p) => `<button class="ptile" type="button" data-pk="${p.id}"><img src="${pimg(p.id)}" alt="" loading="lazy" decoding="async"><div><b>${esc(pname(p))}</b><span class="xs muted"><bdi>${esc(p.maker)}</bdi></span>${p.dims ? `<span class="xs muted">${dimTxt(p)}</span>` : ''}<span class="small pr">${priceOf(p)}</span></div></button>`;
  function suggestLabel(d) { return !d.items.length ? 'اقترحلي قطع' : ED.sug === JSON.stringify(d.items) ? 'اقتراح تاني' : d.items.length < MAX ? 'كمّل الناقص' : ''; }
  function step2(d) {
    put($('edMain'), `<section class="box pk"><div class="pk-top"><div class="pk-t"><label class="search"><span class="sr">دوّر في القطع</span>${ic('search')}<input id="pkQ" type="search" placeholder="دوّر بقطعة أو صانع أو قسم…"></label>
        <span class="row"><button class="btn btn-line" type="button" id="pkF"></button><select class="inp-s" id="pkSort" aria-label="الترتيب"><option value="fit">الأنسب للأوضة</option><option value="low">السعر: الأقل</option><option value="high">السعر: الأعلى</option></select><button class="btn btn-green" type="button" id="pkSug" data-pk-suggest></button></span></div>
      <div id="pkCats"></div><div id="pkOn"></div></div><p class="small muted" id="pkN" role="status"></p><div class="pgrid" id="pkGrid"></div><div id="pkMore"></div></section>`);
    const q = $('pkQ'); if (q.value !== ED.q) q.value = ED.q; $('pkSort').value = ED.sort; const fs = filters(), sug = suggestLabel(d);
    put($('pkF'), `${ic('sliders', 's')}فلتر${fs.length ? ` <span class="num">(${nf(fs.length)})</span>` : ''}`); put($('pkSug'), `${ic('spark', 's')}${sug}`); $('pkSug').hidden = !sug;
    const x = found(), rest = x.list.length - ED.shown;
    if (put($('pkCats'), catRows(x))) $('pkCats').querySelectorAll('.pk-r').forEach((r) => { const on = r.querySelector('[aria-pressed=true]'); if (on && r.scrollWidth > r.clientWidth) { const a = on.getBoundingClientRect(), b = r.getBoundingClientRect(); r.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; } });
    put($('pkOn'), fs.length ? `<div class="chips">${fs.map(([k, l]) => `<span class="chip on">${l}<button class="x" type="button" data-pf-off="${k}" aria-label="شيل الفلتر">×</button></span>`).join('')}<button class="btn btn-ghost btn-s" type="button" data-pf-clear>امسح الفلاتر</button></div>` : '');
    put($('pkN'), x.list.length ? L10().pieces(nf(x.list.length)) + (ED.sort === 'fit' && (d.room || d.styles.length) ? ' — الأنسب لـ ' + esc([roomName(d.room), d.styles.map((v) => optLabel('room', 'styles', v)).join('، ')].filter(Boolean).join(' · ')) + ' الأول' : '') : '');
    put($('pkGrid'), x.list.length ? x.list.slice(0, ED.shown).map(pieceTile).join('') : `<div class="empty">${ic('search')}<b>مفيش قطع بالاختيارات دي</b>${fs.length || ED.cat || ED.q ? '<button class="btn btn-line" type="button" data-pk-all>وريني كل القطع</button>' : ''}</div>`);
    put($('pkMore'), rest > 0 ? `<button class="btn btn-line" type="button" data-pk-more>وريني كمان (${nf(rest)})</button>` : '');
    const has = new Set(d.items.map((it) => it.id)); $('pkGrid').querySelectorAll('[data-pk]').forEach((b) => b.setAttribute('aria-pressed', String(has.has(Number(b.dataset.pk)))));
  }
  function filterSheet() {
    const f = ED.f, all = shelfP(), st = new Set(all.flatMap((p) => p.styles || [])), co = new Map(); for (const p of all) for (const c of new Set((p.colors || []).map(colorName))) co.set(c, (co.get(c) || 0) + 1); // a colour by its name: «gray» and «grey» are one
    const makers = [...new Set(all.map((p) => p.maker).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const chips = (k, list) => `<div class="chips">${list.map(([v, l]) => `<button class="chip" type="button" data-pf="${k}" data-v="${esc(v)}" aria-pressed="${f[k] === v}">${esc(l)}</button>`).join('')}</div>`;
    panelSheet({ id: 'pfT', title: 'فلتر القطع', body: `<div class="two keep"><div class="field"><label for="pfMin">السعر من (ج.م)</label><input class="inp ltr num" id="pfMin" type="number" inputmode="numeric" min="0" step="100" value="${f.min ?? ''}"></div><div class="field"><label for="pfMax">لحد</label><input class="inp ltr num" id="pfMax" type="number" inputmode="numeric" min="0" step="100" value="${f.max ?? ''}"></div></div>
        <div class="field"><span class="lab">الستايل</span>${chips('style', styleOpts().filter((o) => st.has(o.v)).map((o) => [o.v, lv(o)]))}</div><div class="field"><span class="lab">اللون</span>${chips('color', [...co].sort((a, b) => b[1] - a[1]).map(([c]) => [c, c]))}</div>
        <div class="field"><label for="pfMaker">الصانع</label><select class="inp" id="pfMaker"><option value="">كل الصنّاع</option>${makers.map((m) => `<option ${f.maker === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>`,
      foot: '<button class="btn btn-ghost" type="button" data-pf-clear>امسح الفلاتر</button><button class="btn btn-gold" type="button" data-close id="pfGo"></button>' });
    filterCount();
  }
  const filterCount = () => { const b = $('pfGo'); if (b) b.innerHTML = 'اعرض ' + L10().pieces(nf(found().list.length)); };
  // what is in the design changed: the first piece is the main one, a piece that left takes its dot
  function changed(d) {
    d.hero = d.items.length ? d.items[0].id : null; for (const id of Object.keys(d.hotspots || {})) if (!d.items.some((it) => String(it.id) === id)) delete d.hotspots[id];
    d.oos = (d.items.find((it) => isOOS(it.id)) || {}).id || null; if (ED.pop && !d.items.some((it) => it.id === ED.pop)) ED.pop = 0; hotNext(); paint();
  }
  function toggle(id) {
    const d = S.draft, i = d.items.findIndex((it) => it.id === id); if (i < 0 && d.items.length >= MAX) { toast('التصميم لحد ' + nf(MAX) + ' قطع — شيل قطعة الأول.'); return; }
    ED.undo = ''; if (i >= 0) d.items.splice(i, 1); else d.items.push({ id, qty: 1 }); changed(d); const t = $('edFoot').querySelector('.tray ul'); if (t && i < 0) t.scrollLeft = -t.scrollWidth;
  }
  // «اقترحلي قطع»: the same engine that builds the customer's room (designRoom) — a whole room, or only the kinds it lacks
  function suggest() {
    const d = S.draft; if (!d.room || !roles()[d.room]) { toast(d.room ? '«ابني أوضتك» مالهاش قواعد للغرفة دي — اختار القطع بإيدك.' : 'اختار الأوضة الأول.'); if (!d.room) step(1); return; }
    const was = JSON.stringify(d.items), again = d.items.length && ED.sug === was, st = { ...ST0(), room: d.room, style: d.styles[0] || 'natural', L: 5, W: 4, seed: 0 };
    if (!d.items.length || again) {
      if (again) { st.seed = ++ED.seed; st.prev = d.items.map((it) => it.id); }
      const r = designRoom(st).slice(0, MAX); if (!r.length) { toast('مفيش قطع مناسبة دلوقتي — اختار بإيدك.'); return; }
      d.items = [...r].sort((a, b) => Number(b.main) - Number(a.main)).map((x) => ({ id: x.id, qty: Math.min(9, x.qty || 1) }));
    } else {
      const used = new Set(d.items.map((it) => it.id)); let n = 0;
      for (const r of roleList(st)) { if (d.items.length >= MAX) break; if (d.items.some((it) => P(it.id) && r.cats.some((c) => inNode(P(it.id), c)))) continue; const c = candidates(r, st, P(d.items[0].id), used)[0]; if (!c) continue; used.add(c.p.id); d.items.push({ id: c.p.id, qty: qtyOf(r, st) }); n++; }
      if (!n) { toast('التصميم فيه كل أنواع القطع بتاعة «' + roomName(d.room) + '».'); return; } toast('اتضاف ' + L10().pieces(nf(n)));
    }
    ED.undo = was; ED.sug = JSON.stringify(d.items); changed(d);
  }
  function trayHtml(d) {
    const pop = ED.pop && d.items.find((it) => it.id === ED.pop), at = pop ? d.items.indexOf(pop) : -1, p = pop && P(pop.id);
    return `<div class="tray">${pop ? `<div class="tr-pop" role="dialog" aria-label="${esc(pname(p))}"><img src="${pimg(p.id)}" alt=""><div class="tr-t"><b class="small">${esc(pname(p))}</b><span class="xs muted">${money(p.price)}${p.dims ? ' · ' + dimTxt(p) : ''}</span></div><button class="icon-btn sq" type="button" data-tr-close aria-label="اقفل">${ic('close', 's')}</button>
        <div class="row tr-a"><span class="qty"><button type="button" id="tr-q-" data-tr-q="-1" aria-label="قلّل" ${pop.qty > 1 ? '' : 'disabled'}>${ic('minus', 's')}</button><span class="num">${nf(pop.qty)}</span><button type="button" id="tr-q+" data-tr-q="1" aria-label="زوّد" ${pop.qty < 9 ? '' : 'disabled'}>${ic('plus', 's')}</button></span>
          <button class="btn btn-line btn-s" type="button" data-tr-to="0" ${at ? '' : 'disabled'}>${ic('store', 's')}خليها الأساسية</button><button class="btn btn-line btn-s" type="button" id="tr-up" data-tr-to="${at - 1}" ${at ? '' : 'disabled'}>قدّمها</button><button class="btn btn-line btn-s" type="button" id="tr-dn" data-tr-to="${at + 1}" ${at < d.items.length - 1 ? '' : 'disabled'}>أخّرها</button><button class="btn btn-danger btn-s" type="button" data-tr-rm>${ic('trash', 's')}شيلها</button></div></div>` : ''}
      ${d.items.length ? `<ul aria-label="القطع المختارة بترتيبها — اسحب عشان ترتّب">${d.items.map((it, i) => { const x = P(it.id); return `<li><button type="button" class="tr${isOOS(it.id) ? ' oos' : ''}" id="tr-${it.id}" data-tr="${it.id}" aria-expanded="${ED.pop === it.id}" aria-label="${esc(pname(x))} — رقم ${nf(i + 1)}${i ? '' : '، القطعة الأساسية'}${isOOS(it.id) ? '، خلصت' : ''}" title="${esc(pname(x))}"><img src="${pimg(it.id)}" alt="" draggable="false"><span class="tr-n num">${nf(i + 1)}</span>${it.qty > 1 ? `<span class="tr-x num">×${nf(it.qty)}</span>` : ''}${isOOS(it.id) ? '<span class="tr-m bad">خلصت</span>' : i ? '' : '<span class="tr-m">الأساسية</span>'}</button></li>`; }).join('')}</ul>`
    : '<p class="small tray-e">القطع اللي هتختارها هتبان هنا، وأول واحدة هي القطعة الأساسية.</p>'}
      <div class="tray-s"><b>${money(total(d))}</b><span class="xs">${nf(d.items.length)} من ${nf(MAX)} قطع</span>${ED.undo ? '<button class="btn hs-un btn-s" type="button" data-tr-undo>تراجع</button>' : ''}</div></div>`;
  }
  function moveItem(from, to) { const d = S.draft; if (to < 0 || to >= d.items.length || from === to) return; d.items.splice(to, 0, d.items.splice(from, 1)[0]); ED.undo = ''; changed(d); }
  // a piece of the tray carried to its place: a mouse at once, a finger after it rests on it (a quick one slides the tray)
  function carry(e, b) {
    if (e.button) return; const ul = b.closest('ul'), li = b.parentElement, all = [...ul.children], from = all.indexOf(li), mouse = e.pointerType === 'mouse', x0 = e.clientX; let on = false, to = from, pos = [], step = 0, wait = 0;
    const begin = () => { on = true; ED.hold = true; const r = all.map((x) => x.getBoundingClientRect()); pos = r.map((q) => q.left + q.width / 2); step = all.length > 1 ? Math.abs(pos[1] - pos[0]) : 0; ul.classList.add('sorting'); li.classList.add('drag'); };
    if (!mouse) wait = setTimeout(begin, 280);
    const move = (ev) => {
      const dx = ev.clientX - x0; if (!on) { if (mouse && Math.abs(dx) > 5) begin(); else { if (!mouse && Math.abs(dx) > 8) end(ev, true); return; } }
      li.style.transform = `translateX(${dx}px)`; const c = pos[from] + dx; to = pos.filter((p, i) => i !== from && p > c).length; // right to left: what stands before is on the right
      all.forEach((x, i) => { if (i !== from) x.style.transform = i > from && i <= to ? `translateX(${step}px)` : i < from && i >= to ? `translateX(${-step}px)` : ''; });
    };
    const end = (ev, off) => {
      clearTimeout(wait); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); if (!on) return;
      ul.classList.remove('sorting'); all.forEach((x) => { x.style.transform = ''; x.classList.remove('drag'); }); ED.hold = false; carried = Date.now(); if (off !== true && ev.type === 'pointerup' && to !== from) moveItem(from, to); else paint();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  let carried = 0; // the press that ended a carry is not a press on the piece

  // ---------------------------------------------------------------- 3 · الصورة: made by the team's tool or brought from the device, and a dot on every piece
  const priceKey = (d) => JSON.stringify([d.room, d.styles, d.colors, d.items.slice(0, 5).map((it) => it.id), (A.cfg().ai || {})]);
  // the next piece without a dot is the one in the hand
  function hotNext() { const d = S.draft, bare = d.items.filter((it) => !(d.hotspots || {})[it.id]); if (!d.items.some((it) => it.id === ED.hot) || (d.hotspots || {})[ED.hot]) ED.hot = bare.length ? bare[0].id : 0; } // (after the last one nothing stays in hand: a press on the picture moves no dot)
  async function price(d) { // asked by itself, once for what the picture will be made of — nothing is spent by asking
    const me = ED, key = priceKey(d); if (me.price.key === key) return; me.price = { key, busy: true }; const x = await A.quoteFor(d, ''); if (me.price.key !== key) return;
    me.price = x.ok ? { key, text: x.text } : { key, bad: x.message, reason: x.reason }; if (me === ED && me.step === 3) paint();
  }
  function genCard(d) {
    const tool = A.toolName(), refs = d.items.slice(0, 5), g = ED.gen, p = ED.price, paid = A.isPaid(d) && !g.busy, again = hasImg(d);
    const body = !tool ? `<p class="small">لسه مفيش أداة صور مختارة للتصميمات.</p><a class="btn btn-line" href="#admin-ai">اختارها من «الصور والتكلفة»</a>`
      : !d.items.length ? '<p class="small">اختار القطع الأول — هي مراجع الصورة.</p><button class="btn btn-line" type="button" data-ed-step="2">روح للقطع</button>'
        : !d.room ? '<p class="small">اختار الأوضة الأول.</p><button class="btn btn-line" type="button" data-ed-step="1">روح للأوضة</button>'
          : `<p class="small muted">بتتعمل بـ ${esc(tool)} من ${refs.length > 1 ? 'أول ' + L10().pieces(nf(refs.length)) + ' (الأساسية الأول)' : 'صورة القطعة'}، على الأوضة والستايل والألوان اللي اخترتهم.</p><div class="thumbs gen-r">${refs.map((it) => `<img src="${pimg(it.id)}" alt="${esc(pname(P(it.id)))}" title="${esc(pname(P(it.id)))}">`).join('')}</div>
          <div class="field"><label for="genNotes">تعليمات للصورة <span class="muted">(لو عايز)</span></label><textarea class="inp" id="genNotes" maxlength="300" placeholder="مثلًا: ضوء الصبح، والكنبة جنب الشباك" ${g.busy ? 'disabled' : ''}>${esc(ED.notes)}</textarea></div>
          ${g.say ? `<p class="small gen-s" role="status">${g.busy ? '<span class="spin"></span>' : ic('info', 's')}<span>${esc(g.say)}</span></p>` : ''}
          ${p.bad && !paid ? `<p class="small err-t">${esc(p.bad)}</p>` : ''}
          <button class="btn btn-gold" type="button" id="genGo" data-gen ${g.busy || d.isNew || (!paid && !p.text) ? 'disabled' : ''}>${ic('spark')}${g.busy ? 'بنولّد…' : d.isNew ? 'بنحفظ التصميم الأول…' : paid ? 'هات الصورة اللي اتعملت — من غير صرف' : p.busy ? 'بنسأل عن السعر…' : (again ? 'ولّد صورة تانية' : 'ولّد الصورة') + (p.text ? ` · <bdi dir="ltr">${esc(p.text)}</bdi>` : '')}</button>
          ${p.bad && !paid && !['no_tool', 'model_gone', 'space', 'not_linked', 'not_configured'].includes(p.reason) ? '<button class="btn btn-ghost btn-s" type="button" data-gen-price>اسأل عن السعر تاني</button>' : ''}`;
    return `<section class="box gen"><div class="h2">${ic('spark', 's')}${again ? 'صورة تانية بالذكاء الاصطناعي' : 'ولّدها بالذكاء الاصطناعي'}</div>${body}</section>`;
  }
  const upCard = (again) => `<label class="hs-up gen-up" id="upBox">${ic('upload')}<span><b>${again ? 'غيّر الصورة بواحدة من عندك' : 'ارفع صورة من عندك'}</b><span class="xs muted">اسحبها هنا أو اختارها — JPG أو PNG أو WebP، والعرضي أحسن (٤:٣)</span></span><input type="file" accept="image/jpeg,image/png,image/webp" id="upImg"></label>`;
  function step3(d) {
    if (!hasImg(d)) { put($('edMain'), '<div class="gen-2" id="edGen"></div>'); put($('edGen'), genCard(d) + `<section class="box gen"><div class="h2">${ic('upload', 's')}صورة جاهزة عندك</div>${upCard(false)}<p class="xs muted">صورة الأوضة نفسها وفيها القطع. بعد ما تتحط هتعلّم مكان كل قطعة عليها.</p></section>`); }
    else {
      put($('edMain'), `<section class="box sc"><div class="row between"><div class="h2">أماكن القطع على الصورة</div><span class="tag" id="scN"></span></div><p class="small" id="scSay" role="status"></p><ul class="dock" id="dock" aria-label="القطع"></ul><div class="ed-scene" id="edScene"><img id="scImg" alt=""><div id="scDots"></div></div></section>
        <details class="box gen-more" id="genMore"><summary>غيّر الصورة${ic('chev', 's')}</summary><div class="gen-2" id="edGen"></div></details>`);
      const im = $('scImg'); if (im.getAttribute('src') !== d.image) im.src = d.image; const hot = d.items.find((it) => it.id === ED.hot), n = spots(d), all = n === d.items.length;
      const tag = $('scN'); tag.textContent = nf(n) + ' من ' + nf(d.items.length); tag.className = 'tag ' + (all && n ? 'b-ok' : 'b-warn');
      put($('scSay'), !d.items.length ? 'مفيش قطع في التصميم لسه.' : hot && !d.hotspots[hot.id] ? `دوس على مكان <b>«${esc(pname(P(hot.id)))}»</b> في الصورة، أو اسحبها عليها.` : hot ? `اسحب نقطة <b>«${esc(pname(P(hot.id)))}»</b> أو دوس على مكانها الجديد. <button class="btn btn-ghost btn-s" type="button" data-spot-off="${hot.id}">شيل النقطة</button>` : 'كل قطعة عليها نقطتها. اسحب أي نقطة لو عايز تظبط مكانها.');
      put($('scDots'), d.items.map((it, i) => { const h = d.hotspots[it.id]; return h ? `<button type="button" class="dot num${it.id === ED.hot ? ' on' : ''}" id="spot-${it.id}" data-spot="${it.id}" style="left:${Number(h[0])}%;top:${Number(h[1])}%" aria-label="نقطة «${esc(pname(P(it.id)))}» — بتتحرك بالأسهم">${nf(i + 1)}</button>` : ''; }).join(''));
      put($('dock'), d.items.map((it, i) => { const h = d.hotspots[it.id]; return `<li><button type="button" class="dk${h ? ' ok' : ''}" id="dock-${it.id}" data-dock="${it.id}" aria-pressed="${it.id === ED.hot}"><span class="dk-p"><img src="${pimg(it.id)}" alt="" draggable="false"><span class="tr-n num">${nf(i + 1)}</span></span><span class="xs">${esc(pname(P(it.id)))}</span>${h ? ic('check', 's') : ''}</button></li>`; }).join(''));
      put($('edGen'), genCard(d) + `<section class="box gen"><div class="h2">${ic('upload', 's')}صورة من عندك</div>${upCard(true)}<button class="btn btn-ghost" type="button" data-pic-off>${ic('trash', 's')}شيل الصورة خالص</button></section>`); if (ED.gen.busy) $('genMore').open = true;
    }
    if (A.toolName() && d.items.length && d.room && !A.isPaid(d)) price(d);
  }
  const clamp = (v) => Math.round(Math.max(1, Math.min(99, v)) * 10) / 10;
  function spotAt(id, cx, cy) { const r = $('edScene').getBoundingClientRect(); S.draft.hotspots = { ...(S.draft.hotspots || {}), [id]: [clamp((cx - r.left) / r.width * 100), clamp((cy - r.top) / r.height * 100)] }; }
  const inScene = (x, y) => { const s = $('edScene'), r = s && s.getBoundingClientRect(); return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  // a dot carried over the picture, or a piece brought to it from the row under it
  function carrySpot(e, b) {
    if (e.button) return; const id = Number(b.dataset.spot || b.dataset.dock), fromDock = !!b.dataset.dock; if (fromDock && e.pointerType !== 'mouse') return; // a finger slides the row: it presses the piece, then its place
    if (!fromDock) e.preventDefault(); const x0 = e.clientX, y0 = e.clientY; let on = false, ghost = null;
    const move = (ev) => {
      if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; on = true; ED.hold = true; ED.hot = id; if (fromDock) { ghost = document.createElement('span'); ghost.className = 'dot num on ghost'; ghost.textContent = b.querySelector('.tr-n').textContent; document.body.append(ghost); } else b.classList.add('on'); }
      if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; $('edScene').classList.toggle('over', inScene(ev.clientX, ev.clientY)); } else { spotAt(id, ev.clientX, ev.clientY); const h = S.draft.hotspots[id]; b.style.left = h[0] + '%'; b.style.top = h[1] + '%'; }
    };
    const end = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); if (!on) return;
      ED.hold = false; carried = Date.now(); if (ghost) { ghost.remove(); $('edScene').classList.remove('over'); if (ev.type === 'pointerup' && inScene(ev.clientX, ev.clientY)) { spotAt(id, ev.clientX, ev.clientY); hotNext(); } } paint();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  async function generate() {
    const me = ED, d = S.draft; if (me.gen.busy) return; if (dirty() && d.status !== 'pub') { if (!(await save())) return; } if (S.draft !== d) return;
    const paid = A.isPaid(d); me.gen = { busy: true, say: paid ? 'بنجيب الصورة…' : 'بنولّد الصورة — بتاخد من نص دقيقة لدقيقتين. كمّل شغلك في الخطوات التانية لو حبيت.' }; paint();
    const x = await A.makeFor(d, me.notes); me.gen = { busy: false, say: x.ok ? '' : x.message }; const here = ED === me && S.draft === d;
    if (!x.ok) { if (here) paint(); toast(x.message, 7000); return; }
    if (x.later) { toast('صورة «' + nameOf(d) + '» جاهزة — افتح التصميم عشان تحطها.', 7000); return; }
    if (!here) return; hotNext(); if (d.status !== 'pub') await save(); else paint(); toast(d.status === 'pub' ? 'الصورة جاهزة — حط النقط، وبعدين «احفظ التغييرات»' : 'الصورة جاهزة — حط النقط على القطع', 5000);
  }
  // a picture of the team's: light enough to keep (the two light copies are made with the save)
  function take(file) {
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) { toast('الصورة لازم تبقى JPG أو PNG أو WebP.'); return; }
    const fr = new FileReader(), im = new Image(), d = S.draft; fr.onload = () => { im.src = fr.result; }; im.onerror = () => toast(L10().badPhoto);
    im.onload = () => {
      const k = Math.min(1, 1800 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      if (S.draft !== d) return; Object.assign(d, { image: c.toDataURL('image/jpeg', 0.88), imageSrc: 'upload', hotspots: {} }); d.thumb = d.image; ED.hot = 0; hotNext(); paint(); if (d.status !== 'pub') save();
    };
    fr.readAsDataURL(file);
  }

  // ---------------------------------------------------------------- 4 · النشر: its words, what is missing, and the page itself on a phone and a computer
  const LIM = { title: 80, desc: 300 };
  function step4(d) {
    const box = (k, l, label, area) => { const id = 'd' + (k === 'title' ? 't' : 'd') + (l === 'ar' ? 'Ar' : 'En'), v = d[k][l] || ''; const at = `class="inp${l === 'en' ? ' ltr' : ''}" id="${id}" dir="${l === 'en' ? 'ltr' : 'rtl'}" data-df="${k}.${l}" maxlength="${LIM[k]}"`; return `<div class="field"><label for="${id}">${label}<span class="ct num" id="${id}-c"></span></label>${area ? `<textarea ${at}>${esc(v)}</textarea>` : `<input ${at} value="${esc(v)}">`}</div>`; };
    put($('edMain'), `<section class="box form"><div class="h2">الاسم والوصف</div><div class="two">${box('title', 'ar', 'الاسم بالعربي')}${box('title', 'en', 'بالإنجليزي')}</div><p class="xs muted" id="edAuto"></p><div class="two">${box('desc', 'ar', 'الوصف بالعربي', true)}${box('desc', 'en', 'بالإنجليزي', true)}</div></section><section class="box"><div class="h2" id="edOkT"></div><ul class="todo" id="edOk"></ul></section>`);
    for (const [id, v] of [['dtAr', d.title.ar], ['dtEn', d.title.en], ['ddAr', d.desc.ar], ['ddEn', d.desc.en]]) if ($(id).value !== v) $(id).value = v || '';
    counts(); ready(d);
    if (!$('edPv')) {
      put($('edSide'), `<div class="hs-pv" id="edPv"><div class="row between hs-pvh"><div class="seg" role="group" aria-label="المقاس"><button type="button" data-pv="phone">${ic('phone', 's')}موبايل</button><button type="button" data-pv="desktop">${ic('desktop', 's')}كمبيوتر</button></div><div class="seg" role="group" aria-label="اللغة"><button type="button" data-pv-l="ar">عربي</button><button type="button" data-pv-l="en">EN</button></div><button class="btn btn-gold hs-back" type="button" data-pv="phone">${ic('back', 'flip')}رجوع للتصميم</button></div><div class="hs-dev" id="edDev"><iframe id="edFrame" title="معاينة التصميم" src="imagine.html?preview=1"></iframe></div></div>`);
      live = false; size();
    }
    const pv = $('edPv'); pv.classList.toggle('big', ED.big); document.body.classList.toggle('hs-lock', ED.big); pv.querySelectorAll('[data-pv]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.pv === 'desktop') === ED.big))); pv.querySelectorAll('[data-pv-l]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pvL === ED.lang))); send();
  }
  const counts = () => { for (const [id, k] of [['dtAr', 'title'], ['dtEn', 'title'], ['ddAr', 'desc'], ['ddEn', 'desc']]) { const n = $(id).value.length, c = $(id + '-c'); c.textContent = n > LIM[k] * 0.8 ? nf(n) + ' / ' + nf(LIM[k]) : ''; } const e = $('edAuto'); if (e) e.textContent = ED.typed.ar ? '' : 'اسم تلقائي من الأوضة والستايل — اكتب اسم من عندك لو حبيت.'; };
  function ready(d) {
    const n = d.items.length, k = spots(d); const line = (ok, name, text, step, must) => `<li class="${ok ? 'ok' : must ? 'no' : ''}">${ic(ok ? 'ok' : 'todo')}<span><b>${name}</b><span class="xs muted">${text}</span></span>${ok ? '' : step ? `<button class="btn btn-line btn-s" type="button" data-ed-step="${step}">كمّلها</button>` : ''}</li>`;
    const list = [[!!d.room, 'الأوضة', d.room ? esc(roomName(d.room)) : 'لازم تختارها', 1, 1], [n > 0, 'القطع', n ? L10().pieces(nf(n)) + ' · ' + money(total(d)) : 'لازم قطعة واحدة على الأقل', 2, 1], [hasImg(d), 'الصورة', hasImg(d) ? 'جاهزة' : 'لازم صورة', 3, 1], [n > 0 && hasImg(d) && k === n, 'النقط على القطع', nf(k) + ' من ' + nf(n), 3, 0]];
    if (d.oos) list.push([false, 'قطعة خلصت: ' + esc(pname(P(d.oos))), S.settings.oos === 'alt' ? 'العميل هيشوف بديل من نفس القسم' : 'بدّلها من «القطع»', 2, 0]); if (!(d.desc.ar || '').trim()) list.push([false, 'الوصف بالعربي', 'سطر أو اتنين بيساعدوا العميل', 0, 0]);
    const must = list.filter((x) => x[4] && !x[0]).length; put($('edOkT'), must ? 'ناقص قبل النشر' : d.status === 'pub' ? 'التصميم على الصفحة' : 'جاهز للنشر'); put($('edOk'), list.map((x) => line(...x)).join(''));
  }
  // the customer's own page in a frame, with this design as it is now
  let live = false, due = 0;
  function send() { const f = $('edFrame'); if (!f || !live) return; f.contentWindow.postMessage(clone({ type: 'ib-imagine-preview', ...A.previewLook(S.draft), lang: ED.lang }), location.origin); }
  const later = () => { clearTimeout(due); due = setTimeout(() => { if (ED && ED.step === 4) send(); }, 200); };
  const size = () => { if (ED && $('edDev')) panelFrame($('edDev'), $('edFrame'), ED.big); };
  window.addEventListener('resize', size);
  window.addEventListener('message', (e) => { const f = $('edFrame'); if (e.origin === location.origin && f && e.source === f.contentWindow && e.data && e.data.type === 'ib-imagine-preview-ready') { live = true; send(); } });

  // ---------------------------------------------------------------- saving, going from step to step, leaving
  function step(n) {
    if (!ED || n < 1 || n > 4) return; if (ED.step === 4 && ED.big) { ED.big = false; document.body.classList.remove('hs-lock'); } ED.step = n; ED.pop = 0; const d = S.draft; if (n === 3) hotNext();
    paint(); window.scrollTo(0, 0); const b = document.querySelector('#edSteps [aria-current]'); if (b) b.focus({ preventScroll: true });
    if (d.status !== 'pub' && worth() && dirty()) save();
  }
  async function save(status) {
    const me = ED, d = S.draft; if (!me || !d || !worth()) return false; while (me.saving) await me.saving;
    if (!status && !d.isNew && A.sig(d) === me.saved) return true;
    let open2; me.saving = new Promise((ok) => { open2 = ok; }); me.busy = status === 'pub' ? 'بننشر…' : 'بنحفظ…'; if (ED === me) foot();
    const x = await A.saveOne(named2(me, d), status); me.saving = null; open2(); me.busy = '';
    if (!x.ok) { if (ED === me) { paint(); refused(x, d, status); } else toast('«' + nameOf(d) + '» ماتحفظش — ' + x.message, 7000); return false; }
    const L = lookById(x.id); me.saved = L ? A.sig(L) : A.sig(d); if (/^admin-new/.test(route()) && ED === me) history.replaceState(null, '', '#admin-edit-' + x.id); if (ED === me && onEditor()) paint(); return true;
  }
  const named2 = (me, d) => { const was = ED; ED = me; named(d); ED = was; return d; }; // the names by the design's own state, open or just left
  async function refused(x, d, status) {
    if (x.reason === 'stale') {
      const mine = await panelAsk({ title: 'حد تاني حفظ التصميم ده من شوية', text: 'نسختك هنا لسه زي ما هي. تحفظها فوق نسخته، ولا تفتح نسخته وتسيب بتاعتك؟', yes: 'احفظ نسختي فوقها', no: 'افتح نسخته', stay: 'ارجع لنسختي' }); if (mine === null) return; const L = await A.reread(d.id); if (S.draft !== d) return; // (closed: my copy stays as it is, not saved)
      if (!L) { toast('مقدرناش نقرا نسخته — جرّب تاني.', 6000); return; } if (mine) { d.updated_at = L.updated_at; save(status); } else { open(clone(L), ED.step); editor(); toast('دي النسخة اللي على السيرفر دلوقتي'); } return;
    }
    if (x.reason === 'missing') { d.id = 'r-' + Date.now().toString(36); d.isNew = true; d.updated_at = null; history.replaceState(null, '', '#admin-new-room'); toast('التصميم ده اتمسح من حد تاني — لو حفظته هيتعمل من جديد.', 7000); paint(); return; }
    toast(x.message, 7000);
  }
  async function publish() {
    const d = S.draft, need = lacks(d); if (need) { toast(need === 1 ? 'اختار الأوضة الأول.' : need === 2 ? 'ضيف قطع الأول.' : 'التصميم محتاج صورة قبل النشر.', 5000); step(need); return; }
    if (!(await save('pub'))) return; const link = A.linkOf('look-' + S.draft.id), off = A.cfg().on !== true;
    panelSheet({ id: 'pubT', ask: true, title: 'التصميم بقى على الصفحة', sub: off ? 'الصفحة نفسها لسه مقفولة للعملاء — بتتشغّل من <a href="index.html#imagine-settings" target="_top">«التشغيل والصلاحيات»</a>.' : 'العميل شايفه من دلوقتي.', body: `<div class="row between pub-l"><code class="ltr" dir="ltr">${esc(link.replace(/^https?:\/\//, ''))}</code><button class="btn btn-line btn-s" type="button" data-hs-copy="${esc(link)}">${ic('copy', 's')}انسخ اللينك</button></div>`, foot: `<a class="btn btn-line" href="#admin-new-room" data-pub-new>${ic('plus', 's')}تصميم جديد</a><a class="btn btn-gold" href="#admin-library" data-close>خلصت</a>` });
  }
  // what customers already see is not left half changed without a word (a draft is saved by itself — the hashchange under)
  panelGuard({ on: () => !!ED && onEditor() && !!S.draft && S.draft.status === 'pub' && worth() && dirty(), text: 'التصميم منشور، والعميل لسه شايف القديم.', save: () => save(), drop: () => { ED.saved = A.sig(named(S.draft)); } });

  // ---------------------------------------------------------------- the events
  window.addEventListener('hashchange', () => {
    const r = route(); document.querySelectorAll('.menu').forEach((m) => m.remove()); if (!ED || !S.draft) return; if (/^admin-new/.test(r) ? S.draft.isNew : r === 'admin-edit-' + S.draft.id) return;
    document.body.classList.remove('hs-lock'); const d = S.draft, me = ED; if (worth() && dirty()) { if (d.status === 'pub') left = { d, e: me }; else save().then((ok) => { if (ok && ED !== me) toast('«' + nameOf(d) + '» اتحفظ كمسودة'); }); } S.draft = null; ED = null; if (/^admin-(new|edit|library)/.test(r)) render();
  });
  window.addEventListener('beforeunload', (e) => { if ((ED && S.draft && S.draft.status !== 'pub' && worth() && dirty()) || left) { e.preventDefault(); e.returnValue = ''; } }); // (a published one: the guard's)

  document.addEventListener('click', async (e) => {
    const t = e.target.closest && e.target.closest('button,a,label'); const menuAt = e.target.closest && e.target.closest('.menu,[data-menu]'); if (!menuAt) document.querySelectorAll('.menu').forEach((m) => m.remove());
    if (ED && onEditor() && ED.step === 2 && ED.pop && !e.target.closest('.tray') && !layer.innerHTML) { ED.pop = 0; foot(); }
    if (ED && onEditor() && ED.step === 3 && ED.hot && !t && Date.now() - carried > 120 && e.target.closest('#edScene')) { const had = (S.draft.hotspots || {})[ED.hot]; spotAt(ED.hot, e.clientX, e.clientY); if (!had) hotNext(); paint(); return; }
    if (!t || t.disabled) return; const x = t.dataset;
    if (x.menu) { menu(t); return; }
    if (x.act) {
      document.querySelectorAll('.menu').forEach((m) => m.remove()); if (x.act === 'view') go('look-' + x.id); else if (x.act === 'dup') copy(x.id); else if (x.act === 'del') remove(x.id); else if (x.act === 'hide') setStatus([lookById(x.id)], 'hidden');
      else if (x.act === 'pub') { const L = lookById(x.id), need = lacks(L); if (!need) setStatus([L], 'pub'); else { go('admin-edit-' + L.id); toast(need === 3 ? 'التصميم محتاج صورة قبل النشر.' : 'كمّل التصميم الأول.', 5000); } } return;
    }
    if (route() === 'admin-library') {
      if (x.lbSt) { LB.st = x.lbSt; library(); return; } if ('lbClear' in x) { Object.assign(LB, { st: 'all', room: 'all', q: '' }); $('lbQ').value = ''; library(); return; }
      if ('lbNone' in x) { LB.sel.clear(); library(); return; } if ('lbAll' in x) { listed().forEach((L) => LB.sel.add(L.id)); library(); return; }
      if (x.lbSet) { setStatus([...LB.sel].map(lookById).filter(Boolean), x.lbSet); return; } if ('lbGen' in x) { bulkGen(); return; } if (x.left) { left = null; library(); return; }
    }
    if ('pubNew' in x || (t.tagName === 'A' && 'close' in x)) { closeLayer(); return; }
    if (!ED || !S.draft || !onEditor()) return; const d = S.draft;
    if (x.edStep) { step(Number(x.edStep)); return; }
    if ('edSave' in x) { if (await save()) toast(d.status === 'pub' ? 'اتحفظ — العميل شايف التغييرات دلوقتي' : 'اتحفظ'); return; }
    if ('edPub' in x) { publish(); return; } if ('edHide' in x) { if (await save('hidden')) toast('اتخفى من الصفحة'); return; }
    if (x.edRoom) { d.room = x.edRoom; paint(); return; } if (x.edLight) { d.light = d.light === x.edLight ? null : x.edLight; paint(); return; }
    for (const [k, v] of [['styles', x.edStyle], ['colors', x.edColor]]) if (v) { const i = d[k].indexOf(v); if (i >= 0) d[k].splice(i, 1); else d[k].push(v); paint(); return; }
    if (x.pk) { toggle(Number(x.pk)); return; } if (x.pkCat !== undefined) { ED.cat = Number(x.pkCat) || 0; ED.shown = 30; paint(); return; } if ('pkMore' in x) { ED.shown += 30; paint(); return; } if ('pkAll' in x) { Object.assign(ED, { f: {}, cat: 0, q: '', shown: 30 }); paint(); return; }
    if ('pkSuggest' in x) { suggest(); return; } if (t.id === 'pkF') { filterSheet(); return; }
    if (x.pf) { ED.f[x.pf] = ED.f[x.pf] === x.v ? null : x.v; layer.querySelectorAll(`[data-pf="${x.pf}"]`).forEach((b) => b.setAttribute('aria-pressed', String(ED.f[x.pf] === b.dataset.v))); ED.shown = 30; filterCount(); paint(); return; }
    if (x.pfOff) { ED.f[x.pfOff] = null; paint(); return; } if ('pfClear' in x) { ED.f = {}; if (layer.innerHTML) filterSheet(); paint(); return; }
    if (x.tr) { if (Date.now() - carried < 120) return; ED.pop = ED.pop === Number(x.tr) ? 0 : Number(x.tr); foot(); return; } if ('trClose' in x) { ED.pop = 0; foot(); return; } if ('trUndo' in x) { d.items = JSON.parse(ED.undo); ED.undo = ''; changed(d); return; }
    if (x.trQ || x.trTo !== undefined || 'trRm' in x) {
      const i = d.items.findIndex((it) => it.id === ED.pop); if (i < 0) return; if (x.trQ) { d.items[i].qty = Math.max(1, Math.min(9, d.items[i].qty + Number(x.trQ))); keep(() => paint()); } else if (x.trTo !== undefined) moveItem(i, Number(x.trTo)); else toggle(ED.pop); return;
    }
    if (x.dock) { if (Date.now() - carried < 120) return; ED.hot = Number(x.dock); paint(); return; } if (x.spot) { ED.hot = Number(x.spot); paint(); return; } if (x.spotOff) { delete d.hotspots[x.spotOff]; ED.hot = Number(x.spotOff); paint(); return; }
    if ('gen' in x) { generate(); return; } if ('genPrice' in x) { ED.price = { key: '' }; paint(); return; }
    if ('picOff' in x) { Object.assign(d, { image: null, thumb: null, imagePath: null, hotspots: {} }); paint(); return; }
    if (x.pv) { ED.big = x.pv === 'desktop'; paint(); size(); return; } if (x.pvL) { ED.lang = x.pvL; paint(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target, x = t.dataset || {}; if (t.id === 'lbQ') { LB.q = t.value; library(); return; } if (!ED || !S.draft || !onEditor()) return; const d = S.draft;
    if (t.id === 'pkQ') { ED.q = t.value; ED.shown = 30; paint(); return; } if (t.id === 'genNotes') { ED.notes = t.value; return; }
    if (t.id === 'pfMin' || t.id === 'pfMax') { const v = t.value.trim() === '' ? null : Math.max(0, Number(t.value) || 0); ED.f[t.id === 'pfMin' ? 'min' : 'max'] = v; ED.shown = 30; filterCount(); paint(); return; }
    if (x.df) { const [k, l] = x.df.split('.'), v = t.value.replace(/[<>]/g, ''); if (v !== t.value) t.value = v; d[k][l] = v; if (k === 'title') { ED.typed[l] = !!v.trim(); if (!v.trim()) d[k][l] = ''; } counts(); ready(d); put($('edHead'), headHtml(d)); foot(); later(); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target, x = t.dataset || {}; if (x.lbSel) { if (t.checked) LB.sel.add(x.lbSel); else LB.sel.delete(x.lbSel); keep(library); return; } if (t.id === 'lbRoom') { LB.room = t.value; library(); return; }
    if (!ED || !S.draft || !onEditor()) return; if (t.id === 'pkSort') { ED.sort = t.value; ED.shown = 30; paint(); return; } if (t.id === 'pfMaker') { ED.f.maker = t.value || null; ED.shown = 30; filterCount(); paint(); return; }
    if (t.id === 'upImg' && t.files[0]) { take(t.files[0]); return; } if (x.df && x.df.startsWith('title') && !t.value.trim()) paint(); // left empty: the automatic name comes back
  });
  document.addEventListener('pointerdown', (e) => { if (!ED || !onEditor() || !e.target.closest) return; const tr = e.target.closest('.tray [data-tr]'), sp = e.target.closest('[data-spot],[data-dock]'); if (tr) carry(e, tr); else if (sp) carrySpot(e, sp); });
  document.addEventListener('touchmove', (e) => { if (ED && ED.hold && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (e) => { if (ED && e.target.closest && e.target.closest('.tray [data-tr],[data-spot]')) e.preventDefault(); }); // a finger resting on a piece carries it
  for (const type of ['dragover', 'dragleave', 'drop']) document.addEventListener(type, (e) => { const b = ED && $('upBox'); if (!b) return; const on = e.target.closest && e.target.closest('#upBox,#edScene'); if (type !== 'dragleave' && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); b.classList.toggle('over', type === 'dragover' && !!on); if (type === 'drop' && on && e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); });
  document.addEventListener('keydown', (e) => {
    const on = e.target.closest && e.target; if (e.key === 'Escape' && ED && onEditor() && !layer.innerHTML) { if (ED.big) { ED.big = false; paint(); size(); } else if (ED.pop) { const b = $('tr-' + ED.pop); ED.pop = 0; foot(); if (b) { const n = $(b.id); if (n) n.focus({ preventScroll: true }); } } return; }
    const m = on && on.closest('.menu'); if (m && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const l = [...m.children], i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); return; }
    const sp = ED && on && on.closest('[data-spot]'); if (!sp || !onEditor()) return; const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], id = sp.dataset.spot;
    if (by) { e.preventDefault(); const h = S.draft.hotspots[id], k = e.shiftKey ? 5 : 1; S.draft.hotspots[id] = [clamp(h[0] + by[0] * k), clamp(h[1] + by[1] * k)]; ED.hot = Number(id); paint(); const b = $('spot-' + id); if (b) b.focus({ preventScroll: true }); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delete S.draft.hotspots[id]; ED.hot = Number(id); paint(); const b = $('dock-' + id); if (b) b.focus({ preventScroll: true }); }
  });

  window.IBImagineLibrary = { page };
})();
