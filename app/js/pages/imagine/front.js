/* «تخيّل مع ابتكر» — two pages of the team's panel: «الواجهة الرئيسية» (decision 28 in docs/superpowers/plans/2026-12-23-imagine.md) and
   «لينكات الصفحة» (decision 27). Runs after admin.js on app/imagine-admin.html, on the same globals.
   «الواجهة الرئيسية»: the sections of the customer's first page as a list the team drags, hides and opens to write, with the page itself
   beside it — app/imagine.html?preview=1 in a frame, fed from the panel's own data after every change (boot.js showPreview), so a change is
   seen before it is saved. The model is home.js's (of / diff): the draft lives here until «احفظ» or «ارجع للمحفوظ». */
(function () {
  'use strict';
  const H = window.IBImagineHome; const A = window.IBImagineAdmin; const DB = () => window.IBImagineData;
  Object.assign(I, {
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9"/><path d="M10 20v-5h4v5"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
    desktop: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16v4"/>',
    banner: '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M6.5 14.5h5M6.5 10.5h8"/>',
    grow: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  });
  const SEC = {
    hero: ['image', 'الواجهة', 'أول حاجة العميل بيشوفها: العنوان والصورة والزراير'],
    tiers: ['tag', 'شريط الخصم', 'قيم الخصم على السلة'],
    how: ['list', 'إزاي بيشتغل', 'التلات خطوات'],
    rooms: ['room', 'الغرف', 'كارت لكل غرفة'],
    designs: ['grid', 'التصميمات الجاهزة', 'كروت التصميمات المنشورة'],
  };
  const TONE = { green: 'أخضر', beige: 'بيج', gold: 'دهبي' };
  const LINK = /^https:\/\/(www\.)?ibtekr\.club(\/[A-Za-z0-9%/_.~-]{0,250})?$/;
  const st = { open: null, lang: 'ar', view: 'phone', pane: 'edit', big: false, busy: false, url: null };
  let d = null; // the draft: { full — home.js of() with every room in it, saved — what the server has, as text, fresh — files uploaded here }

  const isBan = (k) => k.startsWith('banner:'); const banOf = (k) => d.full.banners.find((b) => 'banner:' + b.id === k);
  const nameOf = (k) => (isBan(k) ? 'بانر' : SEC[k][1]);
  const say = (o) => (o ? (st.lang === 'en' ? o.en || o.ar : o.ar) || '' : '');
  const idOf = (path) => 'hs-' + path.replace(/[^A-Za-z0-9]+/g, '-');
  function draft() {
    const full = H.of(S.home); const own = new Map(full.rooms.items.map((r) => [r.v, r]));
    full.rooms.items = roomOpts().map((o) => own.get(o.v) || { v: o.v, on: true, name: null, img: null });
    d = { full, saved: JSON.stringify(H.diff(full)), fresh: new Set() };
  }
  const now = () => H.diff(d.full);
  const dirty = () => !!d && JSON.stringify(now()) !== d.saved;
  const pub = () => S.looks.filter((L) => isPub(L));

  // ---------------------------------------------------------------- one place of the draft by its path: «hero.title2», «how.steps.1.text»,
  // «rooms.items.living.name», «banners.b1.cta»
  function spot(path) {
    const parts = path.split('.'); let o = d.full;
    for (const p of parts.slice(0, -1)) o = Array.isArray(o) ? o.find((x) => x && (x.v === p || x.id === p)) || o[Number(p)] : o[p];
    return [o, parts[parts.length - 1]];
  }
  const get = (path) => { const [o, k] = spot(path); return o ? o[k] : undefined; };
  const set = (path, v) => { const [o, k] = spot(path); if (o) o[k] = v; };

  // ---------------------------------------------------------------- the fields
  const bi = (path, label, max, opt) => {
    const o = opt || {}; const v = get(path) || {}; const id = idOf(path); const ph = o.ph || {};
    const box = (l) => {
      const val = v[l] || ''; const a = `class="inp${l === 'en' ? ' ltr' : ''}" id="${id}-${l}" data-hs="${esc(path)}" data-hs-l="${l}" maxlength="${max}" placeholder="${esc(ph[l] || (l === 'en' ? 'بالإنجليزي' : 'بالعربي'))}" aria-label="${esc(label)} ${l === 'en' ? 'بالإنجليزي' : 'بالعربي'}"`;
      return `<div class="hs-l"><span class="hs-lt" aria-hidden="true">${l === 'en' ? 'EN' : 'ع'}</span>${o.area ? `<textarea ${a} dir="${l === 'en' ? 'ltr' : 'rtl'}">${esc(val)}</textarea>` : `<input ${a} dir="${l === 'en' ? 'ltr' : 'rtl'}" value="${esc(val)}">`}<span class="hs-c num" data-hs-c>${left(val, max)}</span></div>`;
    };
    return `<div class="field"><span class="lab">${label}</span><div class="two">${box('ar')}${box('en')}</div>${o.hint ? `<p class="xs muted">${o.hint}</p>` : ''}</div>`;
  };
  const left = (v, max) => (v.length > max * 0.8 ? nf(v.length) + ' / ' + nf(max) : '');
  const group = (title, inner, extra) => `<div class="hs-gp"><div class="row between"><h3>${title}</h3>${extra || ''}</div>${inner}</div>`;
  const onoff = (path, on, label, sr) => `<label class="switch"><input type="checkbox" id="${idOf(path)}" data-hs-on="${esc(path)}" ${on ? 'checked' : ''}>${label ? `<span>${label}</span>` : `<span class="sr">${sr}</span>`}</label>`;

  // where a button goes: the two studios, the designs, a room's, one design, or a page of the store itself
  function goes(path) {
    const v = get(path) || ''; const id = idOf(path); const web = st.url === path || /^https:/.test(v);
    const opt = (val, text) => `<option value="${esc(val)}" ${!web && v === val ? 'selected' : ''}>${esc(text)}</option>`;
    const known = ['studio:room', 'studio:piece', 'designs', ...roomOpts().map((o) => 'room:' + o.v), ...pub().map((L) => 'look:' + L.id)].includes(v);
    return `<div class="field"><label for="${id}">بيروح فين لما العميل يدوس</label><select class="inp" id="${id}" data-hs-to="${esc(path)}">
      ${!v && !web ? '<option value="" selected>اختار المكان…</option>' : ''}${v && !web && !known ? `<option value="${esc(v)}" selected>المكان اللي كان مختار مابقاش موجود</option>` : ''}
      <optgroup label="يبدأ يفرّش">${opt('studio:room', 'يفرّش غرفة كاملة')}${opt('studio:piece', 'يختار قطعة لأوضة عنده')}</optgroup>
      <optgroup label="التصميمات">${opt('designs', 'كل التصميمات الجاهزة')}${roomOpts().map((o) => opt('room:' + o.v, 'تصميمات «' + roomName(o.v) + '»')).join('')}</optgroup>
      ${pub().length ? `<optgroup label="تصميم معيّن">${pub().map((L) => opt('look:' + L.id, lv(L.title))).join('')}</optgroup>` : ''}
      <optgroup label="الموقع"><option value="web" ${web ? 'selected' : ''}>صفحة على ibtekr.club…</option></optgroup></select>
      ${web ? `<input class="inp ltr" id="${id}-url" dir="ltr" data-hs-url="${esc(path)}" placeholder="https://ibtekr.club/…" value="${esc(/^https:/.test(v) ? v : '')}" aria-label="لينك الصفحة"><p class="xs muted" data-hs-urlnote>افتح الصفحة على الموقع وانسخ لينكها من فوق.</p>` : ''}</div>`;
  }
  // a picture: the automatic one, a design's, or the team's own file
  function shown(path) {
    const ref = get(path); const own = chosenPic(ref);
    if (own) return { src: own[0], ref, what: own[2] ? 'صورة «' + lv(own[2].title) + '»' : 'صورة رفعتها' };
    const auto = path === 'hero.img' ? designPic() : path.startsWith('rooms.') ? designPic((L) => L.room === path.split('.')[2]) : null;
    if (auto) return { src: auto[0], ref, what: ref ? 'الصورة المختارة مش متاحة — ظاهر بدلها «' + lv(auto[2].title) + '»' : 'تلقائي — صورة «' + lv(auto[2].title) + '»' };
    const o = path.startsWith('rooms.') && roomOpts().find((x) => x.v === path.split('.')[2]); const p = o && P(o.img);
    return { src: p ? pimg(o.img) : '', ref, what: p ? 'تلقائي — صورة منتج' : path.startsWith('banners.') ? 'من غير صورة' : 'تلقائي — أول تصميم منشور بصورة' };
  }
  const thumb = (src, icon) => `<span class="hs-th">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ic(icon || 'image')}</span>`;
  function pic(path) {
    const x = shown(path); const none = path.startsWith('banners.');
    return `<div class="hs-pic">${thumb(x.src)}<div class="hs-pic-t"><span class="small">${esc(x.what)}</span><div class="row"><button class="btn btn-line btn-s" type="button" id="${idOf(path)}" data-hs-pick="${esc(path)}">${ic('image', 's')}${x.ref || !none ? 'غيّر الصورة' : 'اختار صورة'}</button>${x.ref ? `<button class="btn btn-ghost btn-s" type="button" data-hs-auto="${esc(path)}">${none ? 'شيل الصورة' : 'رجّع التلقائي'}</button>` : ''}</div></div></div>`;
  }

  // ---------------------------------------------------------------- the sections' forms
  const button = (path, title, note) => { const c = get(path); return `<div class="hs-btn${c.on ? '' : ' off'}"><div class="row between"><b class="small">${title}${note ? ` <span class="muted">${note}</span>` : ''}</b>${onoff(path + '.on', c.on, c.on ? 'ظاهر' : 'مخفي')}</div>${c.on ? bi(path + '.text', 'الكلام اللي على الزرار', H.MAX.hero.cta) + goes(path + '.to') : ''}</div>`; };
  const FORMS = {
    hero: () => group('الكلام', bi('hero.eyebrow', 'السطر الصغير فوق العنوان', H.MAX.hero.eyebrow) + bi('hero.title', 'العنوان', H.MAX.hero.title, { ph: S.settings.name, hint: 'لو سبته فاضي بياخد اسم الميزة من «البيع والتنويه».' })
        + bi('hero.title2', 'السطر اللي تحت العنوان', H.MAX.hero.title2) + bi('hero.lead', 'الوصف', H.MAX.hero.lead, { area: true }))
      + group('الصورة', pic('hero.img') + onoff('hero.card', d.full.hero.card, 'اعرض القطعة الأساسية بسعرها فوق الصورة'))
      + group('الزراير', button('hero.cta1', 'الزرار الأول', '(الدهبي)') + button('hero.cta2', 'الزرار التاني')),
    tiers: () => bi('tiers.title', 'العنوان', H.MAX.tiers.title)
      + `<div class="callout">${ic('info')}<span>القيم ونسب الخصم بتتغيّر من <a href="#admin-discounts">«إعدادات الخصم»</a>.${S.settings.coupon ? '' : ' الشريط لسه مش ظاهر للعميل: كوبونات الموقع ماتعملتش — اعملها من هناك بـ «حدّث الكوبونات على الموقع».'}</span></div>`,
    how: () => d.full.how.steps.map((s, i) => group('الخطوة ' + nf(i + 1), bi('how.steps.' + i + '.title', 'العنوان', H.MAX.how.title) + bi('how.steps.' + i + '.text', 'الشرح', H.MAX.how.text))).join(''),
    rooms: () => group('الكلام', bi('rooms.title', 'العنوان', H.MAX.rooms.title) + bi('rooms.sub', 'السطر اللي تحته', H.MAX.rooms.sub))
      + group('الغرف', `<div class="hs-rooms">${d.full.rooms.items.map((r) => {
        const o = roomOpts().find((x) => x.v === r.v) || {}; const n = pub().filter((L) => L.room === r.v).length; const p = 'rooms.items.' + r.v; const x = shown(p + '.img');
        return `<div class="hs-room${r.on ? '' : ' off'}"><button type="button" class="hs-thb" id="${idOf(p + '.img')}" data-hs-pick="${esc(p)}.img" aria-label="غيّر صورة «${esc(lv(o))}»" title="${esc(x.what)}">${thumb(x.src, 'room')}<span class="hs-ed-i">${ic('edit', 's')}</span></button>
          <div class="hs-room-t"><div class="row between"><b>${esc(lv(o))}</b><span class="row"><span class="tag ${n ? '' : 'b-warn'}">${n ? L10().designs(nf(n)) : 'مش ظاهرة — مفيش تصميم منشور'}</span>${onoff(p + '.on', r.on, '', 'اعرض «' + esc(lv(o)) + '»')}</span></div>${r.on ? bi(p + '.name', 'اسم تاني للكارت', H.MAX.rooms.name, { ph: { ar: o.ar, en: o.en } }) : ''}</div></div>`;
      }).join('')}</div>`, '<a class="small" href="#admin-questions">أسامي الغرف الأساسية وترتيبها</a>'),
    designs: () => group('الكلام', bi('designs.title', 'العنوان', H.MAX.designs.title) + bi('designs.sub', 'السطر اللي تحته', H.MAX.designs.sub))
      + group('تصميمات بتظهر الأول', (d.full.designs.first.length ? `<div class="hs-first">${d.full.designs.first.map((id, i, a) => { const L = lookById(id); return `<div class="hs-f">${thumb(L ? smallPic(L) || pimg(heroOf(L)) : '')}<span><b>${esc(L ? lv(L.title) : 'تصميم اتمسح')}</b><span class="xs muted">${L ? esc(labelOf(L) || '') + (isPub(L) ? '' : ' · مش منشور — مش ظاهر للعميل') : ''}</span></span>
          <span class="row"><button class="icon-btn sq" type="button" id="hs-fu-${i}" data-hs-first="${i}" data-by="-1" aria-label="قدّمه" ${i ? '' : 'disabled'}>${ic('up', 's')}</button><button class="icon-btn sq" type="button" id="hs-fd-${i}" data-hs-first="${i}" data-by="1" aria-label="أخّره" ${i < a.length - 1 ? '' : 'disabled'}>${ic('down', 's')}</button><button class="icon-btn sq" type="button" data-hs-unfirst="${i}" aria-label="شيله من الأول">${ic('close', 's')}</button></span></div>`; }).join('')}</div>` : '<p class="small muted">الترتيب تلقائي: تصميم من كل غرفة بالدور. لو عايز تصميمات معيّنة تظهر الأول اختارها هنا.</p>')
        + `<div><button class="btn btn-line btn-s" type="button" id="hs-first-add" data-hs-firstpick>${ic('plus', 's')}اختار تصميمات</button></div>`),
  };
  const banForm = (b) => { const p = 'banners.' + b.id; return group('الكلام', bi(p + '.title', 'العنوان', H.MAX.banner.title) + bi(p + '.text', 'الكلام اللي تحته', H.MAX.banner.text, { area: true }))
    + group('الصورة واللون', pic(p + '.img') + `<div class="field"><span class="lab">لون البانر</span><div class="row">${H.TONES.map((t) => `<button type="button" class="chip" id="${idOf(p + '.tone.' + t)}" data-hs-tone="${esc(b.id)}" data-v="${t}" aria-pressed="${b.tone === t}"><span class="hs-tone hs-t-${t}"></span>${TONE[t]}</button>`).join('')}</div></div>`)
    + group('الزرار', bi(p + '.cta', 'الكلام اللي على الزرار', H.MAX.banner.cta, { hint: 'سيبه فاضي لو البانر من غير زرار.' }) + goes(p + '.to')); };

  // ---------------------------------------------------------------- the list
  // a section the customer will not see even when it is on, and why
  function hushed(k) {
    if (k === 'tiers' && !S.settings.coupon) return 'مش ظاهر — الكوبونات لسه ماتعملتش على الموقع';
    if ((k === 'rooms' || k === 'designs') && !pub().length) return k === 'rooms' ? 'مش ظاهر — مفيش تصميمات منشورة' : '';
    return '';
  }
  function sumOf(k) {
    if (isBan(k)) return say(banOf(k).title) || 'من غير عنوان';
    const f = d.full; if (k === 'hero') return say(f.hero.title2) || say(f.hero.title) || SEC.hero[2];
    if (k === 'how') return f.how.steps.map((s) => say(s.title)).filter(Boolean).join(' · ') || SEC.how[2];
    return say(f[k].title) || SEC[k][2];
  }
  function touched(k) { // a section of the page's own that is not as it was made
    if (isBan(k)) return false; const x = now(); return !!x[k];
  }
  function card(k) {
    const off = d.full.off.includes(k); const open = st.open === k; const icon = isBan(k) ? 'banner' : SEC[k][0]; const why = off ? '' : hushed(k);
    return `<section class="hs-i${open ? ' open' : ''}${off ? ' off' : ''}" role="listitem" data-hk="${esc(k)}">
      <div class="hs-h"><button type="button" class="hs-grip" id="${idOf('grip.' + k)}" data-hs-grip="${esc(k)}" aria-label="انقل «${esc(nameOf(k))}» — اسحبه، أو بسهم فوق وتحت من الكيبورد">${ic('grip')}</button>
        <button type="button" class="hs-t" id="${idOf('open.' + k)}" data-hs-open="${esc(k)}" aria-expanded="${open}"><span class="hs-ic">${ic(icon)}</span><span class="hs-n"><b>${esc(nameOf(k))}</b><span class="xs muted" data-hs-sum>${esc(sumOf(k))}</span>${why ? `<span class="tag b-warn">${why}</span>` : ''}</span><span class="hs-do">${open ? 'اقفل' : 'تعديل'}${ic(open ? 'up' : 'down', 's')}</span></button>
        <label class="switch"><input type="checkbox" id="${idOf('show.' + k)}" data-hs-show="${esc(k)}" ${off ? '' : 'checked'} aria-label="اعرض «${esc(nameOf(k))}» للعميل"><span class="hs-sw">${off ? 'مخفي' : 'ظاهر'}</span></label></div>
      ${open ? `<div class="hs-b">${isBan(k) ? banForm(banOf(k)) : FORMS[k]()}<div class="row between hs-ft">${isBan(k) ? `<button class="btn btn-danger btn-s" type="button" data-hs-bandel="${esc(banOf(k).id)}">${ic('trash', 's')}احذف البانر</button>` : touched(k) ? `<button class="btn btn-ghost btn-s" type="button" data-hs-orig="${k}">${ic('refresh', 's')}رجّع كلام وصور القسم للأصلي</button>` : '<span></span>'}<button class="btn btn-line btn-s" type="button" data-hs-open="${esc(k)}">تمام</button></div></div>` : ''}</section>`;
  }

  // ---------------------------------------------------------------- drawing
  // the field keeps its cursor when the list draws itself again
  function keep(fn) {
    const a = document.activeElement; const id = a && a !== document.body ? a.id : ''; let s = null;
    try { s = id && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null; } catch (e) { s = null; }
    fn(); const b = id ? document.getElementById(id) : null; if (!b || b === document.activeElement) return;
    b.focus({ preventScroll: true }); if (s) { try { b.setSelectionRange(s[0], s[1]); } catch (e) { /* not a text field */ } }
  }
  const $ = (id) => document.getElementById(id);
  function paint(focus) {
    const list = $('hsList'); if (!list) return;
    keep(() => {
      list.innerHTML = d.full.order.map(card).join('');
      const n = d.full.banners.length; $('hsAdd').innerHTML = `<button class="btn btn-line" type="button" id="hs-ban" data-hs-ban ${n >= H.BANNERS_MAX ? 'disabled' : ''}>${ic('plus')}بانر جديد</button><span class="xs muted">${n >= H.BANNERS_MAX ? 'وصلت لآخر عدد: ' + nf(H.BANNERS_MAX) + ' بانرات.' : 'بانر بكلامك وصورتك وزراره، وتحطه في أي مكان في الصفحة.'}</span>`;
    });
    tools(); send(focus, !!focus);
  }
  // the parts that change with every letter: the bar of «احفظ» and the preview's own buttons
  function tools() {
    const bar = $('hsBar'); if (!bar) return; const on = dirty();
    bar.hidden = !on && !st.busy; bar.innerHTML = `<span>${st.busy ? 'بنحفظ…' : 'فيه تغييرات لسه ماتحفظتش — العميل لسه شايف القديم.'}</span><span class="row"><button class="btn hs-un" type="button" data-hs-undo ${st.busy ? 'disabled' : ''}>ارجع للمحفوظ</button><button class="btn btn-gold" type="button" id="hs-save" data-hs-save ${st.busy ? 'disabled' : ''}>${ic('check')}احفظ</button></span>`;
    const same = JSON.stringify(now()) === '{}'; const o = $('hsOrig'); if (o) o.disabled = same;
    const pv = $('hsPv'); pv.querySelectorAll('[data-hs-view]').forEach((b) => b.setAttribute('aria-pressed', String((st.big && b.dataset.hsView === 'desktop') || (!st.big && b.dataset.hsView === 'phone'))));
    pv.querySelectorAll('[data-hs-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hsLang === st.lang)));
    const hs = $('hs'); hs.dataset.pane = st.pane; hs.querySelectorAll('[data-hs-pane]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hsPane === st.pane)));
  }
  function mount() {
    st.big = false;
    adminShell('admin-home', `<div class="page-h"><div><h1>الواجهة الرئيسية</h1><p class="small muted" style="max-width:64ch">رتّب أقسام أول صفحة في «تخيّل» بالسحب، واخفي اللي مش محتاجه، وافتح أي قسم عشان تغيّر كلامه وصوره وزرايره. كل تغيير بيبان في المعاينة قبل ما تحفظ.</p></div>
        <button class="btn btn-ghost" type="button" id="hsOrig" data-hs-allorig>${ic('refresh', 's')}رجّع الصفحة كلها للأصلي</button></div>
      <div class="hs" id="hs" data-pane="${st.pane}">
        <div class="seg hs-panes" role="group" aria-label="التعديل أو المعاينة"><button type="button" data-hs-pane="edit">${ic('edit', 's')}التعديل</button><button type="button" data-hs-pane="see">${ic('eye', 's')}المعاينة</button></div>
        <div class="hs-g"><div class="hs-ed"><div class="hs-list" id="hsList" role="list" aria-label="أقسام الصفحة بترتيبها"></div><div class="hs-add" id="hsAdd"></div><p class="sr" role="status" id="hsSay"></p></div>
          <aside class="hs-pv" id="hsPv" aria-label="المعاينة"><div class="row between hs-pvh"><div class="seg" role="group" aria-label="المقاس"><button type="button" data-hs-view="phone">${ic('phone', 's')}موبايل</button><button type="button" data-hs-view="desktop">${ic('desktop', 's')}كمبيوتر</button></div>
            <div class="seg" role="group" aria-label="اللغة"><button type="button" data-hs-lang="ar">عربي</button><button type="button" data-hs-lang="en">EN</button></div><button class="btn btn-gold hs-back" type="button" data-hs-view="phone">${ic('back', 'flip')}رجوع للتعديل</button></div>
            <div class="hs-dev" id="hsDev"><iframe id="hsFrame" title="معاينة الواجهة الرئيسية" src="imagine.html?preview=1"></iframe></div><p class="xs muted hs-pvn">دوس على أي قسم في المعاينة عشان تعدّله.</p></aside></div>
        <div class="hs-bar" id="hsBar" role="status" hidden></div></div>`);
    ready = false; paint(); size();
    A.pics(H.picsOf(d.full)).then((any) => { if (any && $('hsList')) paint(); }); // the team's own files have links of some hours
  }
  function adminHome() { if (!d) draft(); if ($('hsList')) paint(); else mount(); }

  // ---------------------------------------------------------------- the preview: the page in a frame, drawn at its real width and made smaller
  let ready = false; let due = 0;
  const frame = () => $('hsFrame');
  function send(focus, go) {
    const f = frame(); if (!f || !ready) return;
    f.contentWindow.postMessage(JSON.parse(JSON.stringify({ type: 'ib-imagine-preview', ...A.previewData(now()), lang: st.lang, focus: focus || st.open, go: !!go })), location.origin);
  }
  const later = () => { clearTimeout(due); due = setTimeout(() => send(), 160); };
  function size() {
    const dev = $('hsDev'); const f = frame(); if (!dev || !f || !dev.clientWidth) return;
    const w = st.big ? 1280 : 390; const k = Math.min(1, dev.clientWidth / w); const h = st.big ? window.innerHeight - dev.getBoundingClientRect().top - 16 : Math.max(420, Math.min(760, window.innerHeight - 170));
    dev.style.height = Math.round(h) + 'px'; f.style.width = w + 'px'; f.style.height = Math.round(h / k) + 'px'; f.style.transform = 'scale(' + k + ')';
    f.style.left = Math.max(0, Math.round((dev.clientWidth - w * k) / 2)) + 'px';
  }
  window.addEventListener('resize', size);
  window.addEventListener('message', (e) => {
    const f = frame(); if (e.origin !== location.origin || !f || e.source !== f.contentWindow || !e.data) return;
    if (e.data.type === 'ib-imagine-preview-ready') { ready = true; send(); }
    if (e.data.type === 'ib-imagine-preview-pick' && d.full.order.includes(e.data.sec)) { st.pane = 'edit'; big(false); open(e.data.sec, true); }
  });
  function big(on) { st.big = on; const pv = $('hsPv'); if (pv) pv.classList.toggle('big', on); document.body.classList.toggle('hs-lock', on); tools(); size(); }
  function open(k, only) {
    st.open = st.open === k && !only ? null : k; st.url = null; paint(st.open);
    const el = st.open && document.querySelector(`[data-hk="${CSS.escape(k)}"]`); if (!el) return;
    const r = el.getBoundingClientRect(); if (r.top < 0 || r.top > window.innerHeight * 0.5) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // ---------------------------------------------------------------- the order: a drag of the six dots (a mouse or a finger), or the arrows on them
  function move(k, to) {
    const o = d.full.order; const at = o.indexOf(k); const n = Math.max(0, Math.min(o.length - 1, to)); if (at < 0 || at === n) return;
    o.splice(at, 1); o.splice(n, 0, k); paint(k); const say2 = $('hsSay'); if (say2) say2.textContent = 'قسم «' + nameOf(k) + '» بقى رقم ' + nf(n + 1) + ' من ' + nf(o.length);
  }
  function drag(e, grip) {
    if (e.button) return; e.preventDefault(); const list = $('hsList'); const k = grip.dataset.hsGrip;
    const moved = !!st.open; if (moved) { const y = grip.getBoundingClientRect().top; st.open = null; paint(); const g = $(grip.id); window.scrollBy(0, g.getBoundingClientRect().top - y); grip = g; } // closed first: a tall card is no thing to carry
    const all = [...list.children]; const from = all.findIndex((x) => x.dataset.hk === k); const me = all[from]; const rects = all.map((x) => { const r = x.getBoundingClientRect(); return { top: r.top + window.scrollY, h: r.height }; });
    const step = rects[from].h + (all.length > 1 ? Math.abs(rects[1].top - rects[0].top) - rects[0].h : 0); const gr = grip.getBoundingClientRect(); const y0 = gr.top + gr.height / 2 + window.scrollY; let to = from; let last = e.clientY; let raf = 0; // the card comes to the pointer
    list.classList.add('sorting'); me.classList.add('drag');
    const lay = () => {
      const dy = last + window.scrollY - y0; me.style.transform = `translateY(${dy}px)`; const mid = rects[from].top + dy + rects[from].h / 2;
      to = rects.reduce((n, r, i) => (i === from ? n : i < from ? n - (mid < r.top + r.h / 2 ? 1 : 0) : n + (mid > r.top + r.h / 2 ? 1 : 0)), from);
      all.forEach((x, i) => { if (i !== from) x.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; });
    };
    const run = () => { const m = last < 70 ? -9 : last > window.innerHeight - 70 ? 9 : 0; if (m) { window.scrollBy(0, m); lay(); } raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); // near an edge the page moves with it
    const on = (ev) => { last = ev.clientY; lay(); };
    const end = (ev) => {
      cancelAnimationFrame(raf); for (const t of ['pointermove', 'pointerup', 'pointercancel']) window.removeEventListener(t, t === 'pointermove' ? on : end);
      list.classList.remove('sorting'); all.forEach((x) => { x.style.transform = ''; x.classList.remove('drag'); });
      if (ev.type === 'pointerup' && to !== from) move(k, to);
      const g = $(idOf('grip.' + k)); if (g) g.focus({ preventScroll: true });
    };
    window.addEventListener('pointermove', on); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end); if (moved) lay();
  }

  // ---------------------------------------------------------------- the pictures: the automatic one, a design's, a file of the team's
  let picking = null; let upload = '';
  function picker(path) {
    picking = path; const cur = get(path); const list = pub().filter((L) => hasImg(L)); const none = path.startsWith('banners.');
    const tile = (ref, img, title, sub, icon) => `<button type="button" class="ptile" data-hs-ref="${esc(ref)}" aria-pressed="${(cur || '') === ref}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="hs-th">${ic(icon)}</span>`}<div><b>${esc(title)}</b><span class="xs muted">${esc(sub)}</span></div></button>`;
    openLayer(`<div class="scrim" data-close-scrim><div class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="hspk"><div class="sheet-head"><div class="row between"><div><h2 id="hspk">اختار الصورة</h2><p class="xs muted">صورة من عندك، أو صورة أي تصميم منشور.</p></div><button class="icon-btn" data-close aria-label="اقفل">${ic('close')}</button></div></div>
      <div class="sheet-body"><label class="hs-up${upload ? ' busy' : ''}">${upload ? '<span class="spin"></span>' : ic('upload')}<span><b>${upload || 'ارفع صورة من عندك'}</b><span class="xs muted">JPG أو PNG أو WebP لحد ٢٠ ميجا — السيستم بيخفّفها لوحده</span></span><input type="file" accept="image/jpeg,image/png,image/webp" id="hsFile" ${upload ? 'disabled' : ''}></label>
        <div class="pgrid">${tile('', '', none ? 'من غير صورة' : 'تلقائي', none ? 'كلام وزرار بس' : path === 'hero.img' ? 'أول تصميم منشور بصورة' : 'أول تصميم للغرفة', none ? 'close' : 'refresh')}${list.map((L) => tile('look:' + L.id, smallPic(L), lv(L.title), labelOf(L) || '')).join('')}</div>${list.length ? '' : '<p class="small muted">لسه مفيش تصميمات منشورة بصور.</p>'}</div></div></div>`);
  }
  async function take(file) {
    const path = picking; upload = 'بنرفع الصورة…'; picker(path);
    const x = await DB().upload(file, 'home'); upload = '';
    if (!x.ok) { toast(x.message, 6000); if ($('hsFile')) picker(path); return; }
    d.fresh.add(x.path); await A.pics([x.path]); set(path, x.path); if ($('hsFile')) closeLayer(); paint(st.open);
  }
  function firstPick() {
    const f = d.full.designs.first; const list = pub();
    openLayer(`<div class="scrim" data-close-scrim><div class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="hsft"><div class="sheet-head"><div class="row between"><div><h2 id="hsft">التصميمات اللي بتظهر الأول</h2><p class="xs muted">اختارهم بالترتيب — لحد ${nf(H.FIRST_MAX)}. الباقي بييجي وراهم لوحده.</p></div><button class="icon-btn" data-close aria-label="اقفل">${ic('close')}</button></div></div>
      <div class="sheet-body"><div class="pgrid">${list.map((L) => { const at = f.indexOf(L.id); return `<button type="button" class="ptile" id="hs-fp-${esc(L.id)}" data-hs-firstset="${esc(L.id)}" aria-pressed="${at >= 0}">${hasImg(L) ? `<img src="${esc(smallPic(L))}" alt="" loading="lazy">` : `<img src="${pimg(heroOf(L))}" alt="" loading="lazy">`}<div><b>${esc(lv(L.title))}</b><span class="xs muted">${at >= 0 ? 'رقم ' + nf(at + 1) : esc(labelOf(L) || '')}</span></div></button>`; }).join('')}</div>${list.length ? '' : '<p class="small muted">لسه مفيش تصميمات منشورة.</p>'}</div>
      <div class="sheet-foot"><span class="small muted">${f.length ? nf(f.length) + ' مختارين' : 'مفيش حاجة مختارة — الترتيب تلقائي'}</span><button class="btn btn-gold" data-close>تمام</button></div></div></div>`);
  }

  // ---------------------------------------------------------------- saving
  async function save() {
    const bad = check(); if (bad) { st.open = bad.k; paint(bad.k); toast(bad.say, 6000); const el = $(bad.id); if (el) { el.classList.add('bad'); el.focus(); } return false; }
    const was = JSON.parse(d.saved); const home = now(); st.busy = true; tools();
    const x = await A.homeSave(home); st.busy = false;
    if (!x.ok) { tools(); toast(x.message || 'ماتحفظش — جرّب تاني.', 6000); return false; }
    d.saved = JSON.stringify(home); const used = new Set(H.picsOf(d.full)); // files nobody names any more go
    for (const p of new Set([...d.fresh, ...H.picsOf(H.of(was))])) if (p.startsWith('home/') && !used.has(p)) DB().drop(p);
    d.fresh.clear(); tools(); toast('الواجهة الرئيسية اتحفظت — العميل شايفها كده دلوقتي'); return true;
  }
  // what the server would refuse, said on its field first
  function check() {
    for (const b of d.full.banners) {
      const k = 'banner:' + b.id; const p = 'banners.' + b.id;
      if (!b.title.ar.trim()) return { k, id: idOf(p + '.title') + '-ar', say: 'اكتب عنوان البانر بالعربي.' };
      if ((b.cta.ar.trim() || b.cta.en.trim()) && !b.to) return { k, id: idOf(p + '.to'), say: 'اختار زرار البانر بيروح فين.' };
    }
    if (st.url && !get(st.url)) return { k: st.url.startsWith('banners.') ? 'banner:' + st.url.split('.')[1] : 'hero', id: idOf(st.url) + '-url', say: 'اكتب لينك الصفحة من ibtekr.club.' };
    return null;
  }
  function undo() { for (const p of d.fresh) DB().drop(p); const o = st.open; draft(); st.url = null; st.open = o && d.full.order.includes(o) ? o : null; paint(); }
  function leave(href) {
    openLayer(`<div class="scrim" data-close-scrim><div class="sheet" style="width:min(460px,100%)" role="alertdialog" aria-modal="true" aria-labelledby="hslv"><div class="sheet-body"><h2 id="hslv" style="font-size:19px">فيه تغييرات لسه ماتحفظتش</h2><p class="small muted">لو خرجت من غير ما تحفظ، تغييرات «الواجهة الرئيسية» هتروح.</p></div>
      <div class="sheet-foot"><button class="btn btn-ghost" data-hs-go="drop" data-href="${esc(href)}">تجاهل التغييرات</button><button class="btn btn-gold" data-hs-go="save" data-href="${esc(href)}">${ic('check')}احفظ واخرج</button></div></div></div>`);
  }

  // ---------------------------------------------------------------- the events
  const inTab = () => route() === 'admin-home';
  document.addEventListener('click', async (e) => {
    const t = e.target.closest && e.target.closest('button,a'); if (!t) return; const x = t.dataset;
    if (inTab() && t.tagName === 'A' && (t.getAttribute('href') || '').startsWith('#') && t.getAttribute('href') !== '#admin-home' && dirty()) { e.preventDefault(); e.stopImmediatePropagation(); leave(t.getAttribute('href')); return; }
    if (x.hsGo) { if (x.hsGo === 'save') { t.disabled = true; if (!(await save())) { closeLayer(); return; } } else undo(); closeLayer(); location.hash = x.href; return; }
    if (x.hsCopy !== undefined) { const ok = await F.copy(x.hsCopy); toast(ok ? 'اللينك اتنسخ' : x.hsCopy, ok ? 0 : 9000); return; }
    if (!inTab() || !d) return;
    if (x.hsOpen) { open(x.hsOpen); return; }
    if (x.hsPane) { st.pane = x.hsPane; tools(); size(); return; }
    if (x.hsView) { big(x.hsView === 'desktop'); return; }
    if (x.hsLang) { st.lang = x.hsLang; paint(); return; }
    if ('hsSave' in x) { save(); return; }
    if ('hsUndo' in x) { undo(); toast('رجعت لآخر حاجة محفوظة'); return; }
    if ('hsAllorig' in x) { const keepFresh = d.fresh; const saved = d.saved; const was = S.home; S.home = {}; draft(); S.home = was; d.saved = saved; d.fresh = keepFresh; st.open = null; st.url = null; paint(); toast('الصفحة رجعت للأصلي — دوس «احفظ» عشان تثبت', 5000); return; }
    if (x.hsOrig) { const o = H.of({}); d.full[x.hsOrig] = o[x.hsOrig]; if (x.hsOrig === 'rooms') d.full.rooms.items = roomOpts().map((r) => ({ v: r.v, on: true, name: null, img: null })); st.url = null; paint(x.hsOrig); return; }
    if (x.hsPick) { picker(x.hsPick); return; }
    if (x.hsAuto) { set(x.hsAuto, null); paint(st.open); return; }
    if (x.hsRef !== undefined && picking) { set(picking, x.hsRef || null); closeLayer(); paint(st.open); return; }
    if ('hsFirstpick' in x) { firstPick(); return; }
    if (x.hsFirstset) { const f = d.full.designs.first; const i = f.indexOf(x.hsFirstset); if (i >= 0) f.splice(i, 1); else if (f.length < H.FIRST_MAX) f.push(x.hsFirstset); else { toast('لحد ' + nf(H.FIRST_MAX) + ' تصميم.'); return; } keep(firstPick); const b = $('hs-fp-' + x.hsFirstset); if (b) b.focus({ preventScroll: true }); paint('designs'); return; }
    if (x.hsFirst !== undefined) { const f = d.full.designs.first; const i = Number(x.hsFirst); const j = i + Number(x.by); if (j >= 0 && j < f.length) { [f[i], f[j]] = [f[j], f[i]]; paint('designs'); } return; }
    if (x.hsUnfirst !== undefined) { d.full.designs.first.splice(Number(x.hsUnfirst), 1); paint('designs'); return; }
    if (x.hsTone) { const b = d.full.banners.find((y) => y.id === x.hsTone); if (b) b.tone = x.v; paint(st.open); return; }
    if ('hsBan' in x) {
      if (d.full.banners.length >= H.BANNERS_MAX) return; let n = 1; while (d.full.banners.some((b) => b.id === 'b' + n)) n++;
      const b = { id: 'b' + n, title: { ar: '', en: '' }, text: { ar: '', en: '' }, cta: { ar: '', en: '' }, to: null, img: null, tone: H.TONES[d.full.banners.length % H.TONES.length] };
      d.full.banners.push(b); d.full.order.push('banner:' + b.id); open('banner:' + b.id, true); const el = $(idOf('banners.' + b.id + '.title') + '-ar'); if (el) el.focus({ preventScroll: true }); return;
    }
    if (x.hsBandel) { const k = 'banner:' + x.hsBandel; d.full.banners = d.full.banners.filter((b) => b.id !== x.hsBandel); d.full.order = d.full.order.filter((y) => y !== k); d.full.off = d.full.off.filter((y) => y !== k); st.open = null; if (st.url && st.url.startsWith('banners.' + x.hsBandel + '.')) st.url = null; paint(); toast('البانر اتشال — دوس «احفظ» عشان تثبت، أو «ارجع للمحفوظ»', 5000); }
  }, true);
  document.addEventListener('input', (e) => {
    const t = e.target; const x = t.dataset || {}; if (!inTab() || !d) return;
    if (x.hs) {
      const v = t.value.replace(/[<>]/g, ''); if (v !== t.value) t.value = v; const cur = get(x.hs) || { ar: '', en: '' }; const next = { ...cur, [x.hsL]: v };
      const bare = (x.hs === 'hero.title' || /^rooms\.items\.[^.]+\.name$/.test(x.hs)) && !next.ar.trim() && !next.en.trim(); set(x.hs, bare ? null : next); // these two have a name of their own under them
      const c = t.parentElement.querySelector('[data-hs-c]'); if (c) c.textContent = left(v, Number(t.maxLength)); t.classList.remove('bad');
      const h = t.closest('[data-hk]'); const s = h && h.querySelector('[data-hs-sum]'); if (s) s.textContent = sumOf(h.dataset.hk); tools(); later(); return;
    }
    if (x.hsUrl) {
      let v = t.value.trim(); try { const u = new URL(v); v = u.origin + u.pathname; } catch (_) { v = ''; } // the address alone: what is after ? or # is not kept
      const ok = LINK.test(v); set(x.hsUrl, ok ? v : null); t.classList.toggle('bad', !!t.value.trim() && !ok); const n = t.parentElement.querySelector('[data-hs-urlnote]');
      if (n) { n.classList.toggle('err-t', !!t.value.trim() && !ok); n.textContent = t.value.trim() && !ok ? 'اللينك لازم يكون لصفحة على ibtekr.club.' : 'افتح الصفحة على الموقع وانسخ لينكها من فوق.'; } tools(); later();
    }
  });
  document.addEventListener('change', (e) => {
    const t = e.target; const x = t.dataset || {}; if (!inTab() || !d) return;
    if (t.id === 'hsFile' && t.files[0]) { take(t.files[0]); return; }
    if (x.hsShow) { d.full.off = t.checked ? d.full.off.filter((k) => k !== x.hsShow) : [...d.full.off, x.hsShow]; paint(t.checked ? x.hsShow : null); return; }
    if (x.hsOn) { set(x.hsOn, t.checked); paint(st.open); return; }
    if (x.hsTo) { if (t.value === 'web') { st.url = x.hsTo; if (!/^https:/.test(get(x.hsTo) || '')) set(x.hsTo, null); } else { if (st.url === x.hsTo) st.url = null; set(x.hsTo, t.value || null); } paint(st.open); const u = $(idOf(x.hsTo) + '-url'); if (u && t.value === 'web') u.focus({ preventScroll: true }); }
  });
  document.addEventListener('pointerdown', (e) => { const g = e.target.closest && e.target.closest('[data-hs-grip]'); if (g && inTab() && d) drag(e, g); });
  document.addEventListener('keydown', (e) => {
    if (!inTab() || !d) return; if (e.key === 'Escape' && st.big && !layer.innerHTML) { big(false); return; }
    const g = e.target.closest && e.target.closest('[data-hs-grip]'); if (!g || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault(); move(g.dataset.hsGrip, d.full.order.indexOf(g.dataset.hsGrip) + (e.key === 'ArrowUp' ? -1 : 1));
  });
  window.addEventListener('beforeunload', (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('hashchange', () => { if (route() !== 'admin-home') { document.body.classList.remove('hs-lock'); if (d && !dirty()) { d = null; st.open = null; st.url = null; } } }); // back from the browser with changes: they wait here

  // ---------------------------------------------------------------- «لينكات الصفحة» (decision 27): the page's fixed address on the store (the
  // admin's — once on, the old address takes every visitor to it), and a link for the page, every room and every published design
  const SITE = /^https:\/\/(www\.)?ibtekr\.club\/[A-Za-z0-9%/_.~-]{1,250}$/; let site = null; let siteBusy = false;
  const plain = (v) => { try { const u = new URL(String(v).trim()); return u.origin + u.pathname; } catch (e) { return ''; } };
  const siteBad = () => (site.on && !site.ar.trim() ? 'ar' : ['ar', 'en'].find((l) => site[l].trim() && !SITE.test(plain(site[l]))) || null);
  function adminLinks() {
    const s = S.site || {}; const on = !!(s.on && s.ar); const adm = A.isAdmin(); if (!site) site = { on, ar: s.ar || '', en: s.en || '' };
    const base = { ar: on ? s.ar : new URL('imagine.html', location.href).href, en: on ? s.en || '' : '' }; const bad = siteBad();
    const same = site.on === on && plain(site.ar) === (s.ar || '') && plain(site.en) === (s.en || '');
    const copy = (l, h, what) => (base[l] ? `<button type="button" class="btn btn-line btn-s" data-hs-copy="${esc(base[l] + (h ? '#' + h : ''))}" aria-label="انسخ لينك ${esc(what)}${l === 'en' ? ' بالإنجليزي' : ''}">${ic('copy', 's')}${base.en ? (l === 'en' ? 'الإنجليزي' : 'العربي') : 'نسخ'}</button>` : '');
    const row = (img, name, sub, h, cls) => `<tr class="${cls || ''}"><td><div class="hs-lk">${img}<span><b>${esc(name)}</b><span class="xs muted">${esc(sub)}</span></span></div></td><td class="ltr hs-url" dir="ltr">${esc(base.ar.replace(/^https?:\/\//, '') + (h ? '#' + h : ''))}</td><td><div class="row hs-cp">${copy('ar', h, name)}${copy('en', h, name)}</div></td></tr>`;
    const th = (src, icon) => `<span class="hs-th s">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ic(icon)}</span>`;
    const rows = roomOpts().map((o) => { const list = pub().filter((L) => L.room === o.v); return !list.length ? '' : row(th(roomPic(o.v), 'room'), roomName(o.v), 'كل تصميمات الغرفة · ' + L10().designs(nf(list.length)), 'room-' + o.v, 'hs-rm') + list.map((L) => row(th(hasImg(L) ? smallPic(L) : pimg(heroOf(L)), 'image'), lv(L.title), 'تصميم في «' + roomName(o.v) + '»', 'look-' + L.id)).join(''); }).join('');
    const field = (l, label, ph) => `<div class="field"><label for="lk-${l}">${label}</label><input class="inp ltr${bad === l ? ' bad' : ''}" dir="ltr" id="lk-${l}" data-lk="${l}" placeholder="${ph}" value="${esc(site[l])}" ${adm ? '' : 'disabled'}></div>`;
    adminShell('admin-links', `<div class="page-h"><div><h1>لينكات الصفحة</h1><p class="small muted" style="max-width:64ch">لينك ثابت للصفحة، ولكل غرفة، ولكل تصميم — تحطهم في بانرات الموقع والإعلانات والرسايل.</p></div></div>
      <section class="box form"><div class="row between"><div class="h2" style="margin:0">${ic('store', 's')}عنوان الصفحة على الموقع</div><span class="tag ${on ? 'b-ok' : 'b-warn'}">${on ? 'شغّالة على الموقع' : 'لسه مش على الموقع'}</span></div>
        <p class="small muted">بعد ما صفحة «تخيّل» تتعمل على ibtekr.club اكتب لينكها هنا وشغّلها. من ساعتها اللينك القديم بيحوّل العميل لوحده على صفحة الموقع، على نفس الغرفة أو التصميم.</p>
        <div class="two">${field('ar', 'لينك الصفحة العربي', 'https://ibtekr.club/ar/imagine/')}${field('en', 'لينك الصفحة الإنجليزي', 'https://ibtekr.club/imagine/')}</div>
        ${bad ? `<p class="err-t" role="alert">${bad === 'ar' && !site.ar.trim() ? 'اكتب لينك الصفحة العربي الأول.' : 'اللينك لازم يكون لصفحة على ibtekr.club.'}</p>` : ''}
        ${adm ? `<div class="row between"><label class="switch"><input type="checkbox" id="lk-on" data-lk-on ${site.on ? 'checked' : ''}>العميل يدخل من صفحة الموقع</label><button type="button" class="btn btn-gold" id="lk-save" data-lk-save ${bad || same || siteBusy ? 'disabled' : ''}>${ic('check')}احفظ</button></div>` : `<p class="small muted">${ic('info', 's')} العنوان ده الأدمن بس اللي بيغيّره.</p>`}</section>
      <section class="box"><div class="h2">${ic('link', 's')}لينكات جاهزة</div><div class="tbl-w"><table class="hs-links"><thead><tr><th>المكان</th><th>اللينك</th><th>نسخ</th></tr></thead><tbody>${row(th('', 'home'), 'الصفحة كلها', 'بتفتح على الواجهة الرئيسية', '', 'hs-rm')}${rows}</tbody></table></div>${rows ? '' : '<p class="small muted" style="margin-top:10px">لينكات الغرف والتصميمات بتظهر هنا أول ما تنشر تصميم.</p>'}</section>`);
  }
  async function siteSave() {
    if (siteBad()) return; siteBusy = true; keep(adminLinks); const x = await A.siteSave({ on: site.on, ar: plain(site.ar), en: plain(site.en) }); siteBusy = false;
    if (x.ok) site = null; if (route() === 'admin-links') adminLinks(); toast(x.ok ? 'اتحفظ' : x.message || 'ماتحفظش — جرّب تاني.', x.ok ? 0 : 6000);
  }
  document.addEventListener('input', (e) => { const l = e.target.dataset && e.target.dataset.lk; if (l && site) { site[l] = e.target.value; keep(adminLinks); } });
  document.addEventListener('change', (e) => { if (e.target.dataset && 'lkOn' in e.target.dataset && site) { site.on = e.target.checked; keep(adminLinks); } });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-lk-save]'); if (b) siteSave(); });
  window.addEventListener('hashchange', () => { if (route() !== 'admin-links') site = null; });

  window.adminHome = adminHome; window.adminLinks = adminLinks;
})();
