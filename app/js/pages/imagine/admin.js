/* «تخيّل مع ابتكر» — the team's panel (decision 35 in docs/superpowers/plans/2026-12-23-imagine.md): four places in one green line —
   نظرة عامة (here) · التصميمات (library.js) · الزراير (buttons-page.js) · الإعدادات (here: a page of cards, then its six tabs — the first page
   and the links are front.js's, the pictures' tools pictures.js's). Runs after app.js on app/imagine-admin.html, on the same globals and
   always in Arabic; persist() goes to the server through IBImagineAdmin (panel.js). It began as the prototype's own admin (decision 21). */
(function () {
  'use strict';
  const A = window.IBImagineAdmin;
  const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" class="logo-svg" role="img" aria-label="Ibtekr Club" viewBox="0 0 163 26" fill="none"><g clip-path="url(#clip0_5987_99049)"><path d="M6.88675 -0.00390625H0V6.73687H6.88675V-0.00390625Z" fill="currentColor"></path><path d="M26.0941 -0.00390625V10.8172H19.2115V6.73687H10.332V-0.00390625H26.0941Z" fill="#C9A259"></path><path d="M26.0922 14.1819V25.5336H4.075C1.8256 25.5336 0 23.7467 0 21.5449V10.1016H6.88675V18.7928H19.2095V14.1819H26.0963H26.0922Z" fill="#C9A259"></path><path d="M39.1211 25.5353V-0.00390625H44.3941V25.5353H39.1211Z" fill="currentColor"></path><path d="M49.2425 25.5353V-0.00390625H59.6338C61.3657 -0.00390625 62.8571 0.207491 64.104 0.630285C65.351 1.05308 66.3249 1.73513 67.0258 2.66847C67.7267 3.60181 68.0772 4.85424 68.0772 6.42576C68.0772 7.4987 67.9671 8.40013 67.7512 9.13802C67.5352 9.87193 67.2051 10.4981 66.7569 11.0087C66.3127 11.5192 65.73 11.9859 65.0168 12.4127C65.7829 12.6879 66.4512 13.0549 67.0217 13.5175C67.5963 13.9802 68.0323 14.5905 68.338 15.3483C68.6436 16.1101 68.7984 17.1113 68.7984 18.3597C68.7984 19.7318 68.5825 20.8765 68.1505 21.8019C67.7186 22.7233 67.0992 23.4612 66.2964 24.0076C65.4936 24.5581 64.5564 24.9489 63.4887 25.1843C62.4211 25.4196 61.2475 25.5393 59.972 25.5393H49.2344L49.2425 25.5353ZM54.5156 10.7654H59.4422C60.3061 10.7654 61.007 10.6338 61.5449 10.3745C62.0788 10.1112 62.474 9.71239 62.7308 9.17791C62.9834 8.64343 63.1138 7.96138 63.1138 7.13972C63.1138 5.96707 62.8 5.12148 62.1766 4.59498C61.5531 4.07247 60.5792 3.80922 59.2548 3.80922H54.5156V10.7654ZM54.5156 21.7221H59.5971C60.4895 21.7221 61.2352 21.6144 61.8302 21.403C62.4292 21.1917 62.8856 20.8127 63.2075 20.2623C63.5254 19.7159 63.6843 18.954 63.6843 17.9808C63.6843 17.2309 63.558 16.6207 63.3013 16.15C63.0445 15.6754 62.7145 15.3204 62.307 15.0851C61.8995 14.8497 61.4471 14.6782 60.95 14.5785C60.4528 14.4788 59.9638 14.4309 59.4789 14.4309H54.5115V21.7221H54.5156Z" fill="currentColor"></path><path d="M77.3575 25.5353V4.37162H70.3281V-0.00390625H89.4317V4.37162H82.6305V25.5353H77.3575Z" fill="currentColor"></path><path d="M92.3008 25.5353V-0.00390625H109.644V4.29583H97.5698V10.5021H107.35V14.7261H97.5698V21.2315H109.644V25.5313H92.3008V25.5353Z" fill="currentColor"></path><path d="M113.352 25.5353V-0.00390625H118.625V10.7654L121.909 10.6896L127.105 -0.00390625H132.606L126.457 12.636L133.03 25.5393H127.374L121.95 15.3324L118.625 15.4081V25.5432H113.352V25.5353Z" fill="currentColor"></path><path d="M135.703 25.5353V-0.00390625H145.903C147.989 -0.00390625 149.742 0.259343 151.156 0.781853C152.57 1.30436 153.625 2.17787 154.326 3.39839C155.027 4.61891 155.377 6.27818 155.377 8.37221C155.377 10.2189 155.039 11.7705 154.367 13.0269C153.69 14.2873 152.667 15.2127 151.29 15.811L155.377 25.5353H149.839L146.4 16.9717H140.976V25.5353H135.703ZM140.972 12.7477H146.017C146.983 12.7477 147.761 12.5682 148.348 12.2053C148.935 11.8423 149.354 11.3318 149.607 10.6736C149.86 10.0115 149.99 9.25768 149.99 8.41209C149.99 7.01608 149.66 5.97106 148.996 5.26906C148.332 4.57105 147.301 4.22005 145.903 4.22005H140.976V12.7477H140.972Z" fill="currentColor"></path><path d="M162.998 24.1311C162.998 24.4143 162.961 24.6457 162.888 24.8251C162.814 25.0086 162.7 25.1522 162.545 25.2559C162.39 25.3596 162.195 25.4354 161.954 25.4753C161.714 25.5152 161.429 25.5351 161.099 25.5351C160.769 25.5351 160.475 25.5152 160.239 25.4753C159.998 25.4354 159.803 25.3596 159.648 25.2559C159.493 25.1522 159.379 25.0046 159.302 24.8212C159.224 24.6377 159.188 24.3984 159.188 24.1112C159.188 23.9955 159.196 23.8719 159.208 23.7482C159.224 23.6206 159.24 23.4969 159.261 23.3813C159.281 23.2616 159.302 23.1619 159.322 23.0781L159.917 23.0981C159.901 23.1699 159.888 23.2576 159.876 23.3613C159.864 23.469 159.856 23.5727 159.848 23.6844C159.839 23.7921 159.835 23.8958 159.835 23.9915C159.835 24.159 159.856 24.2986 159.901 24.4023C159.945 24.51 160.015 24.5898 160.117 24.6496C160.218 24.7095 160.349 24.7494 160.508 24.7693C160.667 24.7892 160.866 24.8012 161.099 24.8012C161.331 24.8012 161.527 24.7892 161.685 24.7693C161.844 24.7494 161.975 24.7095 162.073 24.6536C162.17 24.5978 162.244 24.514 162.289 24.4063C162.333 24.2986 162.358 24.159 162.358 23.9875C162.358 23.8479 162.35 23.6924 162.333 23.5209C162.317 23.3494 162.301 23.2098 162.289 23.0941L162.879 23.0781C162.896 23.1619 162.916 23.2616 162.937 23.3813C162.957 23.4969 162.973 23.6206 162.985 23.7522C162.998 23.8838 163.006 24.0115 163.006 24.1391L162.998 24.1311Z" fill="#C9A259"></path><path d="M162.938 17.9782H159.246V17.2482H162.302V15.8203H162.934V17.9782H162.938Z" fill="#C9A259"></path><path d="M162.995 9.15001C162.995 9.44517 162.954 9.69645 162.877 9.90386C162.799 10.1113 162.665 10.2668 162.481 10.3705C162.294 10.4782 162.05 10.5301 161.74 10.5301H159.25V9.80015H161.768C161.98 9.80015 162.135 9.74431 162.229 9.63263C162.323 9.52095 162.367 9.3614 162.367 9.15001C162.367 8.92664 162.323 8.75912 162.229 8.64744C162.135 8.53576 161.98 8.47992 161.768 8.47992H159.25V7.75H161.732C162.041 7.75 162.29 7.80185 162.477 7.90954C162.665 8.01724 162.799 8.17279 162.881 8.3802C162.962 8.58761 163.003 8.84288 163.003 9.15001H162.995Z" fill="#C9A259"></path><path d="M162.938 2.70055H159.246V1.26065C159.246 1.02134 159.279 0.813927 159.34 0.642416C159.401 0.470905 159.499 0.335292 159.633 0.239565C159.768 0.143838 159.951 0.0959741 160.175 0.0959741C160.33 0.0959741 160.46 0.111929 160.566 0.139849C160.672 0.171758 160.762 0.215633 160.835 0.275462C160.909 0.335292 160.978 0.419053 161.039 0.51478C161.08 0.407087 161.133 0.315349 161.198 0.235576C161.263 0.155804 161.353 0.0959741 161.463 0.0520993C161.573 0.00822438 161.72 -0.0117188 161.899 -0.0117188C162.099 -0.0117188 162.262 0.0201903 162.396 0.0800196C162.531 0.139849 162.636 0.22361 162.714 0.335292C162.791 0.446973 162.848 0.574609 162.885 0.722188C162.918 0.869768 162.938 1.0333 162.938 1.2088V2.69656V2.70055ZM160.807 1.97063V1.28857C160.807 1.16891 160.786 1.07319 160.75 0.997404C160.713 0.92162 160.656 0.869767 160.579 0.83387C160.501 0.797972 160.403 0.782018 160.285 0.782018C160.114 0.782018 159.992 0.825893 159.918 0.909654C159.841 0.997404 159.804 1.12903 159.804 1.31251V1.96664H160.811L160.807 1.97063ZM162.388 1.97063V1.26863C162.388 1.14498 162.372 1.04128 162.343 0.957517C162.31 0.873756 162.258 0.809938 162.18 0.766063C162.103 0.722188 161.993 0.698257 161.85 0.698257C161.74 0.698257 161.654 0.714211 161.585 0.750109C161.516 0.786006 161.467 0.829881 161.43 0.885722C161.398 0.941563 161.373 1.00538 161.357 1.07319C161.341 1.14099 161.337 1.2088 161.337 1.27661V1.96265H162.392L162.388 1.97063Z" fill="#C9A259"></path></g><defs><clipPath id="clip0_5987_99049"><rect width="163" height="25.5392" fill="white"></rect></clipPath></defs></svg>`;
  Object.assign(I, {
    sliders: '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.4"/><circle cx="9" cy="17" r="2.4"/>',
    tap: '<rect x="3" y="7.5" width="18" height="9" rx="4.5"/><path d="M8.5 12h7"/>',
    ruler: '<path d="M3 16.5 16.5 3 21 7.5 7.5 21z"/><path d="m7 12.5 2 2M10 9.5l2 2M13 6.5l2 2"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.6"/>',
    todo: '<circle cx="12" cy="12" r="9" stroke-dasharray="3.2 3.2"/>',
  });

  // ---------------------------------------------------------------- the four places, and the settings' tabs
  const AREAS = [['admin-overview', 'chart', 'نظرة عامة'], ['admin-library', 'grid', 'التصميمات'], ['admin-buttons', 'tap', 'الزراير'], ['admin-settings', 'sliders', 'الإعدادات']];
  // two pages about one thing stand behind one tab, as a small switch inside it; every address the panel ever had still opens
  const TABS = [
    { icon: 'home', name: 'الواجهة الرئيسية', text: 'أول صفحة بيشوفها العميل: الأقسام وترتيبها وكلامها وصورها.', pages: [['admin-home']] },
    { icon: 'list', name: 'الأسئلة والستايلات', text: 'اللي العميل بيختار منه: الغرف والألوان والستايلات والإضاءة.', pages: [['admin-questions', 'الأسئلة والاختيارات'], ['admin-palettes', 'ألوان كل ستايل']] },
    { icon: 'ruler', name: 'المقاسات والأقسام', text: '«ابني أوضتك» بتختار القطع إزاي: المقاسات وعدد القطع، ومن أنهي أقسام.', pages: [['admin-rules', 'المقاسات والعدد'], ['admin-mapping', 'الأقسام لكل غرفة']] },
    { icon: 'tag', name: 'البيع والخصم', text: 'خصم السلة وكوبوناته، رقم الواتساب، التنويه، والقطعة اللي تخلص.', pages: [['admin-discounts', 'الخصم'], ['admin-commerce', 'بيانات البيع']] },
    { icon: 'spark', name: 'الصور والتكلفة', text: 'الأداة اللي بتعمل صور التصميمات، وصور أوض العملاء وحدها في الأسبوع.', pages: [['admin-ai']] },
    { icon: 'link', name: 'اللينكات', text: 'عنوان الصفحة على الموقع، ولينك لكل غرفة ولكل تصميم.', pages: [['admin-links']] },
  ];
  const tabOf = (sec) => TABS.find((t) => t.pages.some((p) => p[0] === sec));
  const areaFor = (sec) => (AREAS.some((a) => a[0] === sec) ? sec : tabOf(sec) ? 'admin-settings' : 'admin-library');
  const customer = (cls) => `<a class="${cls}" href="${esc(A.pageHref())}" target="_blank" rel="noopener">${ic('eye', 's')}<span>صفحة العميل</span></a>`;

  function adminShell(sec, inner) {
    const area = areaFor(sec), tab = tabOf(sec); const here = (on) => (on ? ' aria-current="page"' : '');
    app.innerHTML = `<div class="admin"><header class="ptop"><div class="ptop-in"><span class="pbrand">${LOGO}</span>
        <nav class="ptabs" aria-label="لوحة التحكم">${AREAS.map(([h, icon, name]) => `<a href="#${h}"${here(area === h)}>${ic(icon)}<span>${name}</span>${h === 'admin-library' ? `<span class="cnt num">${nf(A.rooms().length)}</span>` : ''}</a>`).join('')}</nav>
        ${customer('plink')}</div></header>
      ${tab ? `<nav class="stabs" aria-label="الإعدادات"><div class="stabs-in">${TABS.map((t) => `<a href="#${t.pages[0][0]}"${here(t === tab)}>${ic(t.icon, 's')}<span>${t.name}</span></a>`).join('')}</div></nav>` : ''}
      <main class="main"><div class="in">${tab && tab.pages.length > 1 ? `<nav class="seg subs" aria-label="${tab.name}">${tab.pages.map(([h, name]) => `<a href="#${h}"${here(h === sec)}>${name}</a>`).join('')}</nav>` : ''}${inner}</div></main></div>`;
    // on a phone the settings' tabs slide: the one we are on is the one in view
    const bar = app.querySelector('.stabs-in'), on = bar && bar.querySelector('[aria-current]');
    if (on && bar.scrollWidth > bar.clientWidth) { const a = on.getBoundingClientRect(), b = bar.getBoundingClientRect(); bar.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; }
  }
  const head = (title, sub, extra) => `<div class="page-h"><div><h1>${title}</h1>${sub ? `<p class="small muted ph-s">${sub}</p>` : ''}</div>${extra ? `<div class="row">${extra}</div>` : ''}</div>`;
  const LIVE = 'كل تغيير هنا بيتحفظ على طول.';

  // ---------------------------------------------------------------- a sheet of ours, and a question with two answers (never the browser's own box)
  const sheet = (o) => openLayer(`<div class="scrim" data-close-scrim><div class="sheet${o.wide ? ' wide' : ''}${o.ask ? ' ask' : ''}" role="${o.ask ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="${o.id}">
    ${o.ask ? '' : sheetHead(o.id, o.title, o.sub)}<div class="sheet-body">${o.ask ? `${o.stay ? `<button class="icon-btn ask-x" type="button" data-close aria-label="${o.stay}" title="${o.stay}">${ic('close')}</button>` : ''}<h2 id="${o.id}">${o.title}</h2>${o.sub ? `<p class="small muted">${o.sub}</p>` : ''}` : ''}${o.body || ''}</div>${o.foot ? `<div class="sheet-foot">${o.foot}</div>` : ''}</div></div>`);
  let answer = null;
  /** ask({ title, text, yes, no, danger, stay }) → true for the first button, false for the other one, null for the ✕ (stay = its words),
      Escape or a press beside it: a question between two ways out does nothing when it is only closed. */
  function ask(o) {
    return new Promise((done) => {
      if (answer) answer(null); answer = done;
      sheet({ id: 'askT', ask: true, stay: o.stay, title: o.title, sub: o.text, foot: `<button class="btn btn-ghost" type="button" data-ask="0">${o.no || 'إلغاء'}</button><button class="btn ${o.danger ? 'btn-danger' : 'btn-gold'}" type="button" data-ask="1">${o.yes}</button>` });
      onLayerClose = () => { const f = answer; answer = null; if (f) f(null); };
    });
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-ask]'); if (!b || !answer) return; const f = answer; answer = null; closeLayer(); f(b.dataset.ask === '1'); });

  // ---------------------------------------------------------------- what the pages share
  // a part of a page drawn only when it is different: pictures do not blink and the page does not jump
  const drawn = new WeakMap();
  const put = (el, html) => { if (!el || drawn.get(el) === html) return false; drawn.set(el, html); el.innerHTML = html; return true; };
  // a page drawn again under the hand: the field keeps its cursor
  function keep(fn) {
    const a = document.activeElement, id = a && a !== document.body ? a.id : ''; let s = null; try { s = a.selectionStart == null ? null : [a.selectionStart, a.selectionEnd]; } catch (e) { s = null; }
    fn(); const b = id && document.getElementById(id); if (b && b !== document.activeElement) { b.focus({ preventScroll: true }); if (s) { try { b.setSelectionRange(s[0], s[1]); } catch (e) { /* not a text field */ } } }
  }
  // a piece is found as its name is said: no hamzas, no diacritics, ة = ه, ى = ي — by its two names, its maker and its places
  const fold = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064B-\u065F\u0670\u0640]/g, '').replace(/ٱ/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const texts = new Map(); // { product: its words, folded }
  const textOf = (p) => { let t = texts.get(p); if (!t) { t = fold([p.ar, p.en, p.maker, ...(p.cats || [p.cat]).map((c) => { const n = node(c); return n ? n.ar + ' ' + n.en : ''; })].join(' ')); texts.set(p, t); } return t; };
  const words = (q) => fold(q).split(/\s+/).filter(Boolean);
  // changes that are not saved are not left without a word: a page that keeps a draft says when it has one, how it is saved and dropped
  const guards = []; let going = null;
  /** guard({ on: () => there is something to lose, text, save: async () => saved, drop: () => … }) */
  const guard = (g) => guards.push(g);
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]'), to = a && a.getAttribute('href'); if (!a || to === location.hash) return; const g = guards.find((x) => x.on()); if (!g) return;
    e.preventDefault(); e.stopImmediatePropagation(); going = { g, to };
    sheet({ id: 'lvT', ask: true, stay: 'ارجع للصفحة', title: 'فيه تغييرات لسه ماتحفظتش', sub: g.text, foot: `<button class="btn btn-ghost" type="button" data-lv="drop">تجاهل التغييرات</button><button class="btn btn-gold" type="button" data-lv="save">${ic('check')}احفظ واخرج</button>` });
  }, true);
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-lv]'); if (!b || !going) return; const { g, to } = going;
    if (b.dataset.lv === 'save') { b.disabled = true; if (!(await g.save())) { going = null; closeLayer(); return; } } else g.drop(); // not saved: its page says why, and stays
    going = null; closeLayer(); location.hash = to;
  });
  window.addEventListener('beforeunload', (e) => { if (guards.some((g) => g.on())) { e.preventDefault(); e.returnValue = ''; } });
  // a link to a page of the system, pressed inside its frame: the system goes there itself (nothing is loaded again) — with work not saved the
  // browser's own way, which asks first
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[target="_top"][href^="index.html#"]'); if (!a || window.top === window || guards.some((g) => g.on())) return;
    try { window.top.location.hash = a.getAttribute('href').split('#')[1]; e.preventDefault(); } catch (x) { /* not the system's window: the link itself */ }
  });

  // the customer's page in a frame, drawn at its real width (a phone's 390, or a computer's 1280 over the whole window) and made smaller
  function frameSize(dev, f, big) {
    if (!dev || !f || !dev.clientWidth) return; const w = big ? 1280 : 390, k = Math.min(1, dev.clientWidth / w), h = big ? window.innerHeight - dev.getBoundingClientRect().top - 16 : Math.max(420, Math.min(760, window.innerHeight - 170));
    dev.style.height = Math.round(h) + 'px'; Object.assign(f.style, { width: w + 'px', height: Math.round(h / k) + 'px', transform: 'scale(' + k + ')', left: Math.max(0, Math.round((dev.clientWidth - w * k) / 2)) + 'px' });
  }

  // ---------------------------------------------------------------- «نظرة عامة»: what is missing for the customers, the numbers, what needs work
  const btns = () => IBImagineButtons.of(A.cfg().buttons);
  const btnsOn = () => { const b = btns(); return b.on && (b.all !== 'none' || Object.values(b.cats).some((v) => v !== 'none') || Object.values(b.products).some((v) => v !== 'none')); };
  function readiness() {
    const pub = S.looks.filter(isPub).length, on = A.cfg().on === true, site = !!(S.site && S.site.on && S.site.ar), shop = A.shop();
    return [
      [pub > 0, 'تصميمات منشورة', pub ? L10().designs(nf(pub)) + ' العميل شايفهم' : 'لسه مفيش ولا تصميم منشور', '#admin-library', 'افتح التصميمات'],
      [on, 'الصفحة شغّالة للعملاء', on ? 'أي حد معاه اللينك يقدر يفتحها' : 'مقفولة — اللي يفتح اللينك بيشوف «جاي قريب»', 'index.html#imagine-settings', 'افتح «التشغيل»'],
      [site, 'الصفحة جوه الموقع', site ? 'العميل بيدخل من ibtekr.club' : 'لسه بتفتح على لينك لوحدها', '#admin-links', 'افتح اللينكات'],
      [!!S.settings.coupon, 'كوبونات الخصم على الموقع', S.settings.coupon ? 'الخصم بينزل لوحده في السلة' : 'لسه ماتعملتش — الخصم مش ظاهر للعميل', '#admin-discounts', 'افتح الخصم'],
      [shop.on, 'صور أوض العملاء', shop.on ? 'لحد ' + nf(A.cfg().room_week) + ' صورة في الأسبوع' : shop.why || 'مقفولة — «جرّبها في أوضتك» محتاجة أداة وعدد في الأسبوع', '#admin-ai', 'افتح الصور والتكلفة'],
      [btnsOn(), 'الزراير على صفحات المنتجات', btnsOn() ? 'شغّالة' : 'مقفولة أو مفيش منتجات مختارة', '#admin-buttons', 'افتح الزراير'],
    ];
  }
  function readyCard() {
    const list = readiness(), done = list.filter((x) => x[0]).length, all = done === list.length;
    const line = ([ok, name, text, href, go]) => `<li class="${ok ? 'ok' : ''}">${ic(ok ? 'ok' : 'todo')}<span><b>${name}</b><span class="xs muted">${text}</span></span>${ok ? '' : `<a class="btn btn-line btn-s" href="${href}"${href[0] === '#' ? '' : ' target="_top"'}>${go}</a>`}</li>`;
    return `<details class="box rdy" ${all ? '' : 'open'}><summary><span class="h2">${all ? 'كل حاجة جاهزة للعملاء' : 'جاهز للعملاء؟'}</span><span class="rdy-n"><span class="progress" aria-hidden="true"><i style="width:${Math.round(done / list.length * 100)}%"></i></span><b class="small num">${nf(done)} من ${nf(list.length)}</b></span></summary>
      <ul>${[...list].sort((a, b) => a[0] - b[0]).map(line).join('')}</ul></details>`;
  }
  const kpi = (n, label) => `<div class="kpi"><div class="v num">${nf(n)}</div><div class="l">${label}</div></div>`;
  function popCard(kind, icon, name, on, off, rows, foot) {
    return `<section class="box popc" data-pop="${kind}"><div class="row between"><div class="h2">${ic(icon, 's')}${name}</div><span class="tag ${on ? 'b-ok' : ''}">${on ? 'شغّالة' : off}</span></div>
      <div class="popc-n">${rows.map(([n, l]) => `<div><b class="num">${nf(n)}</b><span class="xs muted">${l}</span></div>`).join('')}</div>${foot || ''}</section>`;
  }
  function weekLine() {
    const c = A.cfg(), cap = Number(c.room_week) || 0, used = Math.min(Number(c.room_used) || 0, cap || 0); if (!A.shop().set) return '';
    return `<div class="wk"><div class="row between small"><span>صور الأسبوع ده</span><b class="num">${nf(used)} من ${nf(cap)}</b></div><span class="progress" aria-hidden="true"><i class="${used >= cap ? 'full' : ''}" style="width:${Math.round(used / Math.max(1, cap) * 100)}%"></i></span>${used >= cap ? '<p class="xs muted">الأسبوع ده خلص — «جرّبها في أوضتك» بترجع يوم الاتنين.</p>' : ''}</div>`;
  }
  function adminOverview() {
    const n = A.sums(), st = S.looks.map((L) => ({ L, ...A.statsOf(L) }));
    const top = st.filter((x) => x.atc + x.views > 0).sort((a, b) => b.atc - a.atc || b.views - a.views).slice(0, 7), max = Math.max(1, ...top.map((x) => x.atc));
    const shop = A.shop(), nopic = S.looks.filter((L) => !hasImg(L)), drafts = S.looks.filter((L) => L.status === 'draft' && hasImg(L)), sold = S.looks.filter((L) => L.oos);
    const todo = [
      nopic.length ? ['image', L10().designs(nf(nopic.length)) + ' من غير صورة', 'مابتتنشرش غير بصورتها', '#admin-library-nopic', 'شوفهم'] : null,
      drafts.length ? ['edit', L10().designs(nf(drafts.length)) + ' مسودة وجاهزة للنشر', 'العميل لسه مش شايفها', '#admin-library-draft', 'شوفهم'] : null,
      ...sold.slice(0, 4).map((L) => ['bag', '«' + esc(lv(L.title)) + '» فيه قطعة خلصت', esc(pname(P(L.oos))) + (S.settings.oos === 'alt' ? ' — العميل شايف بديل من نفس القسم' : ''), '#admin-edit-' + L.id, 'بدّلها']),
    ].filter(Boolean);
    adminShell('admin-overview', head('نظرة عامة', 'أرقام آخر ' + nf(30) + ' يوم من صفحة العميل — من غير أي بيانات عن الشخص', customer('btn btn-line ov-cu') + `<a class="btn btn-gold" href="#admin-new-room">${ic('plus')}تصميم جديد</a>`)
      + A.seedCard() + readyCard()
      + `<div class="kpis">${kpi(S.looks.filter(isPub).length, 'تصميمات منشورة')}${kpi(n.open, 'فتحوا الصفحة')}${kpi(n.look, 'فتحوا تصميم')}${kpi(n.cart + n.cart_room + n.cart_piece, 'ضافوا للعربة')}</div>
      <div class="cols even">${popCard('room', 'room', 'ابني أوضتك', true, '', [[n.studio, 'فتحوا البوب أب'], [n.cart_room, 'ضافوا للعربة']], '<p class="xs muted">بتفتح من الصفحة، ومن لينكها، ومن زرارها على صفحات المنتجات.</p>')}
        ${popCard('piece', 'pin', 'جرّب منتجك', shop.on, shop.why || 'مقفولة', [[n.try, 'فتحوا البوب أب'], [n.made, 'صورة اتعملت'], [n.cart_piece, 'ضافوا للعربة']], weekLine() || '<p class="xs muted">بتشتغل لما تختار أداة صور العملاء وعددها في الأسبوع من <a href="#admin-ai">الصور والتكلفة</a>.</p>')}</div>
      <div class="cols even"><section class="box"><h2>أكتر التصميمات إضافة للعربة</h2>${top.length ? `<div class="bars">${top.map((x) => `<div class="bar"><a href="#admin-edit-${x.L.id}">${esc(lv(x.L.title))}</a><span class="tr"><i style="width:${x.atc / max * 100}%"></i></span><span class="v num">${nf(x.atc)}</span></div>`).join('')}</div>` : '<p class="small muted">لسه مفيش — أول ما العملاء يفتحوا التصميمات هتبان هنا.</p>'}</section>
        <section class="box"><h2>محتاج شغل منك</h2>${todo.length ? `<ul class="todo">${todo.map(([icon, name, text, href, go]) => `<li>${ic(icon)}<span><b>${name}</b><span class="xs muted">${text}</span></span><a class="btn btn-line btn-s" href="${href}">${go}</a></li>`).join('')}</ul>` : `<p class="small muted">${ic('check', 's')} مفيش حاجة ناقصة في التصميمات.</p>`}</section></div>`);
    A.seedWire(); // the ready designs (decision 18 — panel.js)
    if (!A.toolsNow()) A.tools().then((x) => { if (x && A.shop().why && route() === 'admin-overview') adminOverview(); }); // a tool that stopped is said here
  }

  // ---------------------------------------------------------------- «الإعدادات»: a card for every tab with what it is now
  function adminSettings() {
    const q = S.Q.room, opts = (id) => ((q.find((x) => x.id === id) || {}).opts || []).length, noSize = unsized().length, c = A.cfg(), h = S.home || {}, rows = tiers0(), shop = A.shop();
    const now = [
      [Object.keys(h).length ? 'متعدّلة' : 'على الأصلي', Object.keys(h).length ? 'b-green' : ''],
      [nf(q.filter((x) => x.on !== false).length) + ' أسئلة · ' + nf(opts('styles')) + ' ستايلات', ''],
      [noSize ? nf(noSize) + ' منتج من غير مقاس' : 'كل المقاسات موجودة', noSize ? 'b-warn' : 'b-ok'],
      [!rows.length ? 'مفيش خصم' : S.settings.coupon ? 'من ' + nf(rows[0].pct) + '٪ لحد ' + nf(rows[rows.length - 1].pct) + '٪' : 'الكوبونات لسه ماتعملتش', !rows.length ? '' : S.settings.coupon ? 'b-ok' : 'b-warn'],
      [!(c.ai && c.ai.tool) ? 'اختار أداة الصور' : shop.on ? 'صور العملاء شغّالة' : shop.why || 'صور العملاء مقفولة', !(c.ai && c.ai.tool) || shop.why ? 'b-warn' : shop.on ? 'b-ok' : ''],
      [S.site && S.site.on ? 'على الموقع' : 'لسه مش على الموقع', S.site && S.site.on ? 'b-ok' : 'b-warn'],
    ];
    adminShell('admin-settings', head('الإعدادات', 'كل حاجة بتظبطها مرة وتنساها. التصميمات نفسها في «التصميمات»، وزراير صفحات المنتجات في «الزراير».')
      + `<div class="hub">${TABS.map((t, i) => `<a class="box hubc" href="#${t.pages[0][0]}"><span class="hs-ic">${ic(t.icon)}</span><span class="hubc-t"><b>${t.name}</b><span class="small muted">${t.text}</span><span class="tag ${now[i][1]}">${now[i][0]}</span></span>${ic('chev', 'flip s')}</a>`).join('')}</div>
      <p class="small muted">تشغيل الصفحة للعملاء، ومين في الفريق يعدّل «تخيّل»: من <a href="index.html#imagine-settings" target="_top">«التشغيل والصلاحيات»</a> في السيستم.</p>`);
  }

  // ---------------------------------------------------------------- «الأسئلة والاختيارات»
  const Q_ABOUT = { room: 'الغرف اللي في الصفحة وفي «ابني أوضتك»', colors: 'التلات ألوان اللي جوه كل اختيار بتبان للعميل', styles: 'بيتبني عليها اختيار القطع', light: '', budget: 'العميل بيحدد من كام لكام' };
  const usedBy = (id, v) => S.looks.filter((L) => (id === 'room' ? L.room === v : id === 'light' ? L.light === v : (L[id] || []).includes(v)));
  const swatch = (o) => (o.sw ? `<span class="sw">${o.sw.map((c) => `<i style="background:${hex(c)}"></i>`).join('')}</span>` : '');
  function adminQuestions() {
    const arr = S.Q.room;
    adminShell('admin-questions', head('الأسئلة والاختيارات', 'الأسئلة اللي العميل بيختار منها، بترتيبها. دوس على أي اختيار عشان تغيّر كلامه. ' + LIVE)
      + arr.map((q, i) => `<section class="q${q.on ? '' : ' off'}" aria-label="${esc(lv(q.label))}"><div class="row between"><span class="row q-t"><span class="tag num">${nf(i + 1)}</span>${ic(q.icon)}<span><b>${esc(lv(q.label))}</b>${Q_ABOUT[q.id] ? `<span class="xs muted">${Q_ABOUT[q.id]}</span>` : ''}</span></span>
          <span class="row q-a"><button class="icon-btn sq" type="button" data-qmove="${i}" data-d="-1" aria-label="قدّم السؤال" ${i ? '' : 'disabled'}>${ic('up', 's')}</button><button class="icon-btn sq" type="button" data-qmove="${i}" data-d="1" aria-label="أخّر السؤال" ${i < arr.length - 1 ? '' : 'disabled'}>${ic('down', 's')}</button>
          <label class="switch"><input type="checkbox" data-qon="${i}" ${q.on ? 'checked' : ''} ${q.id === 'room' ? 'disabled' : ''}>${q.on ? 'ظاهر' : 'مخفي'}</label></span></div>
        ${q.type === 'range' ? `<p class="small muted">من ${money(q.min)} لحد ${money(q.max)}</p>`
    : `<div class="chips">${q.opts.map((o, oi) => `<button class="chip" type="button" data-opt="${q.id}" data-i="${oi}">${swatch(o)}${esc(lv(o))}${ic('edit', 's')}</button>`).join('')}<button class="chip add" type="button" data-opt="${q.id}" data-i="-1">${ic('plus', 's')}اختيار جديد</button></div>`}</section>`).join(''));
  }
  let opt = null; // the option open in the sheet: { q, i (-1 = a new one), v }
  function optSheet(id, i) {
    const q = S.Q.room.find((x) => x.id === id); const o = i >= 0 ? q.opts[i] : { ar: '', en: '', sw: q.type === 'swatch' ? ['#E6DAC3', '#C39E57', '#005642'] : undefined }; const used = i >= 0 ? usedBy(id, o.v).length : 0;
    opt = { q, i, v: o.v };
    sheet({ id: 'optT', title: i >= 0 ? 'تعديل «' + esc(o.ar) + '»' : 'اختيار جديد', sub: esc(lv(q.label)),
      body: `<div class="two"><div class="field"><label for="optAr">بالعربي</label><input class="inp" id="optAr" maxlength="40" value="${esc(o.ar)}"></div><div class="field"><label for="optEn">بالإنجليزي</label><input class="inp ltr" dir="ltr" id="optEn" maxlength="40" value="${esc(o.en || '')}"></div></div>
        ${o.sw ? `<div class="field"><span class="lab">الألوان التلاتة</span><div class="row">${o.sw.slice(0, 3).map((c, k) => `<input type="color" id="optC${k}" value="${hex(c)}" aria-label="اللون ${nf(k + 1)}">`).join('')}</div></div>` : ''}
        ${id === 'room' && (i < 0 || !roles()[o.v]) ? `<div class="callout">${ic('info')}<span>الغرفة ${i < 0 ? 'الجديدة ' : ''}بتظهر في التصميمات الجاهزة بس — «ابني أوضتك» بتشتغل على الست غرف الأساسية.</span></div>` : ''}
        ${i >= 0 ? `<div class="row between opt-r"><span class="small muted">${used ? 'مستخدم في ' + L10().designs(nf(used)) : 'مش مستخدم في أي تصميم'}</span><span class="row"><button class="btn btn-ghost btn-s" type="button" data-optmove="-1" ${i ? '' : 'disabled'}>${ic('up', 's')}قدّمه</button><button class="btn btn-ghost btn-s" type="button" data-optmove="1" ${i < q.opts.length - 1 ? '' : 'disabled'}>${ic('down', 's')}أخّره</button></span></div>` : ''}`,
      foot: `${i >= 0 ? `<button class="btn btn-danger" type="button" id="optDel">${ic('trash', 's')}احذف</button>` : '<button class="btn btn-ghost" type="button" data-close>إلغاء</button>'}<button class="btn btn-gold" type="button" id="optSave">${ic('check')}${i >= 0 ? 'احفظ' : 'ضيفه'}</button>` });
  }
  function optSave() {
    const val = (id) => document.getElementById(id).value.replace(/[<>]/g, '').trim(); const ar = val('optAr'), en = val('optEn'); if (!ar) { const f = document.getElementById('optAr'); f.classList.add('bad'); f.focus(); toast('اكتب الاختيار بالعربي.'); return; }
    const o = opt.i >= 0 ? opt.q.opts[opt.i] : { v: 'c' + Date.now().toString(36) }; o.ar = ar; o.en = en || ar; if (document.getElementById('optC0')) o.sw = [0, 1, 2].map((k) => document.getElementById('optC' + k).value.toUpperCase());
    if (opt.q.type === 'img' && opt.i < 0) o.img = opt.q.opts[0].img; if (opt.i < 0) opt.q.opts.push(o);
    closeLayer(); persist(); adminQuestions(); toast(opt.i >= 0 ? 'اتحفظ' : 'اتضاف «' + ar + '»');
  }
  async function optDel() {
    const { q, i, v } = opt, o = q.opts[i], used = usedBy(q.id, v).length;
    if (used) { toast('«' + o.ar + '» مستخدم في ' + L10().designs(nf(used)) + ' — غيّرهم الأول.', 6000); return; }
    if (q.opts.length < 2) { toast('لازم يفضل اختيار واحد على الأقل.'); return; }
    if (!(await ask({ title: 'تحذف «' + esc(o.ar) + '»؟', text: 'العميل مش هيشوفه في السؤال ده.', yes: 'احذف', danger: true }))) return;
    q.opts.splice(q.opts.indexOf(o), 1); persist(); adminQuestions(); toast('اتحذف «' + o.ar + '»');
  }

  // ---------------------------------------------------------------- «ألوان كل ستايل»
  function adminPalettes() {
    const styles = (S.Q.room.find((q) => q.id === 'styles') || { opts: STYLES }).opts.filter((s) => pals()[s.v] || PAL0[s.v]); const cur = pals()[S.palTab] ? S.palTab : 'boho';
    const all = new Map(); for (const c of new Set(Object.values(S.data.products).flatMap((p) => p.colors || []))) { const n = colorName(c); all.set(n, [...(all.get(n) || []), c]); } // a colour by its name: «gray» and «grey» are one
    adminShell('admin-palettes', head('ألوان كل ستايل', 'العميل بيختار مجموعة ألوان جوه الستايل، و«ابني أوضتك» بتختار المنتجات اللي ألوانها (خانة Color على الموقع) من نفس المجموعة. ' + LIVE)
      + `<div class="row">${styles.map((s) => `<button class="chip" type="button" data-paltab="${s.v}" aria-pressed="${cur === s.v}">${esc(lv(s))}</button>`).join('')}</div>
      <section class="box">${(pals()[cur] || []).map((p, i) => `<div class="pal-edit"><span class="bars">${bars(p.sw)}</span><div><b>${esc(lv(p))}</b><div class="chips">${[...new Set(p.tags.map(colorName))].map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div></div><button class="icon-btn sq" type="button" data-paldel="${i}" aria-label="شيل «${esc(lv(p))}»" ${(pals()[cur] || []).length > 1 ? '' : 'disabled'}>${ic('trash', 's')}</button></div>`).join('')}</section>
      <section class="box form"><div class="h2">${ic('plus', 's')}مجموعة ألوان جديدة</div><div class="two"><div class="field"><label for="pn">اسمها بالعربي</label><input class="inp" id="pn" maxlength="40"></div><div class="field"><label for="pnEn">بالإنجليزي</label><input class="inp ltr" dir="ltr" id="pnEn" maxlength="40"></div></div>
        <div class="field"><span class="lab">الألوان التلاتة</span><div class="row"><input type="color" id="pc1" value="#F3EBDD" aria-label="اللون الأول"><input type="color" id="pc2" value="#C39E57" aria-label="اللون التاني"><input type="color" id="pc3" value="#005642" aria-label="اللون التالت"></div></div>
        <div class="field"><span class="lab">بتاخد المنتجات اللي ألوانها</span><div class="chips">${[...all].map(([n, l]) => `<label class="chip"><input type="checkbox" data-ptag="${esc(l.join('|'))}">${esc(n)}</label>`).join('')}</div></div>
        <div><button class="btn btn-gold" type="button" id="palAdd">${ic('plus')}ضيفها</button></div></section>`);
  }

  // ---------------------------------------------------------------- «المقاسات والعدد» and «الأقسام لكل غرفة»: how «ابني أوضتك» picks
  const unsized = () => Object.values(S.data.products).filter((p) => p.cat && !p.dims && (p.sec === 'furniture' || p.sec === 'rugs'));
  const RULES = [['smallMax', 'الأوضة الصغيرة لحد', 'م²'], ['medMax', 'الأوضة المتوسطة لحد', 'م²'], ['clear', 'مسافة فاضية حوالين القطعة الأساسية', 'سم'], ['maxPct', 'أقصى مساحة للعفش من الأرض', '٪'], ['chF', 'قطر النجفة لكل متر (الطول + العرض)', 'سم']];
  function adminRules() {
    const r = rules(), secs = L10().secs, none = unsized();
    adminShell('admin-rules', head('المقاسات والعدد', 'القواعد اللي «ابني أوضتك» بتختار بيها القطع على مقاس أوضة العميل. ' + LIVE)
      + `<section class="box form"><div class="h2">مقاس الأوضة</div><div class="rules">${RULES.map(([k, l, u]) => `<div class="field"><label for="ru-${k}">${l}</label><span class="unit"><input class="inp ltr num" id="ru-${k}" data-rule="${k}" type="number" step="0.1" value="${r[k]}"><span>${u}</span></span></div>`).join('')}</div></section>
      <section class="box"><div class="h2">عدد القطع في كل قسم</div><div class="tbl-w"><table class="ruletbl"><thead><tr><th>المقاس</th>${Object.keys(secs).map((s) => `<th>${secs[s]}</th>`).join('')}<th>الإجمالي</th></tr></thead><tbody>
        ${['S', 'M', 'L'].map((c) => `<tr><td><b>${L10().sizeCls[c]}</b></td>${Object.keys(secs).map((s) => `<td><input class="inp ltr num" type="number" min="0" max="4" id="cnt-${c}-${s}" data-cnt="${c}.${s}" value="${r.counts[c][s]}" aria-label="${secs[s]} — ${L10().sizeCls[c]}"></td>`).join('')}<td class="num"><b>${nf(Math.min(10, Object.values(r.counts[c]).reduce((a, b) => a + b, 0)))}</b></td></tr>`).join('')}</tbody></table></div></section>
      ${none.length ? `<section class="box"><div class="h2">منتجات من غير مقاس <span class="tag b-warn num">${nf(none.length)}</span></div><p class="small muted">مش عليهم خانة Size في الموقع، فـ «ابني أوضتك» مابتختارهمش للعفش والسجاد. كمّل مقاساتهم من ووكومرس.</p>
        <div class="pgrid">${none.slice(0, 12).map((p) => `<a class="ptile" href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${pimg(p.id)}" alt="" loading="lazy"><div><b>${esc(pname(p))}</b><span class="xs muted">${esc(lv(node(p.cat)))}</span></div></a>`).join('')}</div>${none.length > 12 ? `<p class="small muted">و${nf(none.length - 12)} كمان.</p>` : ''}</section>` : ''}`);
  }
  // the piece a line of the room is for, in words (its key alone says nothing to the team)
  const ROLE = { sofa: 'الكنبة', coffee: 'ترابيزة الوسط', arm: 'كرسي أو فوتيه', side: 'ترابيزة جانبية', rug: 'السجادة', cush: 'الكوشنز', chand: 'النجفة', lamp: 'أباجورة أو أبليك', wall: 'ديكور الحيطة', obj: 'تحف وديكور', bed: 'السرير', night: 'الكومودينو', ward: 'الدولاب', dress: 'التسريحة',
    store: 'وحدة تخزين', chairs: 'الكراسي', swing: 'المرجيحة', otable: 'ترابيزة خارجية', crib: 'سرير الأطفال', kchair: 'كرسي أطفال', pouf: 'البوف', console: 'الكونسول', set: { dining: 'ترابيزة السفرة', outdoor: 'طقم القعدة' } };
  const roleName = (r, room) => { const n = ROLE[r.k]; return (n && typeof n === 'object' ? n[room] : n) || L10().secs[r.sec]; };
  const roleRows = (R0) => [...R0.furn, R0.rug, R0.cush, ...R0.light, ...R0.decor];
  const mapRoom = () => (roles()[S.mapTabR] ? S.mapTabR : 'living');
  function adminMapping() {
    const cur = mapRoom(), rows = roleRows(roles()[cur]), leafs = Object.values(S.data.tree).filter((n) => !n.kids.length && n.n);
    adminShell('admin-mapping', head('الأقسام لكل غرفة', 'كل قطعة في الأوضة بتتاخد من أنهي أقسام على الموقع. الأقسام المكررة (Summer · Bestseller · Special Offers) مش محسوبة. ' + LIVE)
      + `<div class="row">${Object.keys(ROLES0).map((k) => `<button class="chip" type="button" data-maptabr="${k}" aria-pressed="${cur === k}">${esc(roomName(k))}</button>`).join('')}</div>
      <section class="box"><div class="tbl-w"><table class="maptbl"><thead><tr><th>القطعة</th><th>من أقسام الموقع</th><th>منتجات متاحة</th></tr></thead><tbody>
      ${rows.map((r, ri) => { const n = Object.values(S.data.products).filter((p) => !p.oos && r.cats.some((c) => inNode(p, c))).length; return `<tr><td><b>${roleName(r, cur)}</b><div class="xs muted">${L10().secs[r.sec]}${r.main ? ' · القطعة الأساسية' : ''}</div></td><td><div class="chips">${r.cats.map((c, ci) => (node(c) ? `<span class="chip">${esc(lv(node(c)))}<button class="x" type="button" data-rcdel="${ri}.${ci}" aria-label="شيل «${esc(lv(node(c)))}»" ${r.cats.length > 1 ? '' : 'disabled'}>×</button></span>` : '')).join('')}
        <select class="inp-s" data-rcadd="${ri}" aria-label="ضيف قسم لـ «${roleName(r, cur)}»"><option value="">+ ضيف قسم</option>${leafs.filter((x) => !r.cats.includes(x.id)).map((x) => `<option value="${x.id}">${esc(lv(node(x.parent) || {}))} › ${esc(lv(x))}</option>`).join('')}</select></div></td>
        <td><span class="tag ${n ? 'b-ok' : 'b-warn'} num">${nf(n)}</span></td></tr>`; }).join('')}</tbody></table></div></section>`);
  }

  // ---------------------------------------------------------------- «بيانات البيع»: one «احفظ» for the page
  const radios = (name, list, cur) => list.map(([v, l]) => `<label class="rad"><input type="radio" name="${name}" value="${v}" ${cur === v ? 'checked' : ''}><span>${l}</span></label>`).join('');
  function adminCommerce() {
    const s = S.settings;
    adminShell('admin-commerce', head('بيانات البيع', 'اسم الميزة، ورقم الواتساب، والتنويه، وإيه اللي يحصل لما قطعة تخلص.', `<button class="btn btn-gold" type="button" id="saveCom">${ic('check')}احفظ</button>`)
      + `<section class="box form"><div class="h2">الاسم والتواصل</div><div class="two"><div class="field"><label for="fnAr">اسم الميزة بالعربي</label><input class="inp" id="fnAr" value="${esc(s.name.ar)}"></div><div class="field"><label for="fnEn">بالإنجليزي</label><input class="inp ltr" dir="ltr" id="fnEn" value="${esc(s.name.en)}"></div></div>
        <div class="two"><div class="field"><label for="waN">رقم واتساب الطلبات</label><input class="inp ltr" dir="ltr" id="waN" inputmode="tel" value="+${esc(s.whatsapp)}"></div></div></section>
      <section class="box form"><div class="h2">التنويه تحت الصور المتولّدة</div><div class="two"><div class="field"><label for="dAr">بالعربي</label><textarea class="inp" id="dAr">${esc(s.disclaimer.ar)}</textarea></div><div class="field"><label for="dEn">بالإنجليزي</label><textarea class="inp ltr" dir="ltr" id="dEn">${esc(s.disclaimer.en)}</textarea></div></div></section>
      <div class="cols even"><section class="box form"><fieldset class="field"><legend class="h2">لو قطعة في تصميم خلصت</legend>${radios('oos', [['alt', 'يظهر بديل من نفس القسم'], ['hide', 'التصميم كله يستخبى'], ['show', 'يظهر عادي والقطعة ما تتضافش للعربة']], s.oos)}</fieldset></section>
      <section class="box form"><fieldset class="field"><legend class="h2">تاب «الفاشون» في الصفحة</legend>${radios('fsst', [['soon', 'يظهر «قريبًا»'], ['hidden', 'مخفي خالص']], s.fashion || 'soon')}</fieldset></section></div>`);
  }
  const commerceOf = () => { const s = S.settings, t = (v) => String(v || '').replace(/\r\n?/g, '\n').trim(); return { name: { ar: t(s.name.ar), en: t(s.name.en) }, whatsapp: String(s.whatsapp || ''), disclaimer: { ar: t(s.disclaimer.ar), en: t(s.disclaimer.en) }, oos: s.oos || 'alt', fashion: s.fashion || 'soon' }; };
  function readCommerce() {
    const s = S.settings, val = (id) => document.getElementById(id).value.trim(), one = (name) => (document.querySelector(`input[name=${name}]:checked`) || {}).value;
    return { name: { ar: val('fnAr') || s.name.ar, en: val('fnEn') || s.name.en }, whatsapp: val('waN').replace(/\D/g, '') || String(s.whatsapp || ''), disclaimer: { ar: val('dAr'), en: val('dEn') }, oos: one('oos') || 'alt', fashion: one('fsst') || 'soon' };
  }
  function saveCommerce() { Object.assign(S.settings, readCommerce()); persist(); toast('اتحفظ'); }

  // ---------------------------------------------------------------- «الخصم» (decision 16 — صفوت «رقم ٣»): fixed values on the cart, each a
  // coupon of the site imagine-<min>; the admin edits, the team sees; the cart takes the highest it reaches
  const DISC_ERR = { min: 'كل قيمة من ١٠٠ لـ ١٠٬٠٠٠٬٠٠٠ ج.م، وكل صف أكبر من اللي قبله.', pct: 'كل خصم أكبر من صفر ولحد ٥٠٪، ويكبر مع القيمة.' };
  const tiers0 = () => IBImagineDiscount.tiersOf(S.settings.tiers) || IBImagineDiscount.TIERS0;
  let rows = null; // the page's draft of the values
  const draftRows = () => rows || (rows = clone(tiers0()));
  function discErr(list) {
    let pm = 0, pp = 0;
    for (const r of list) { if (!Number.isInteger(r.min) || r.min < 100 || r.min > 10000000 || r.min <= pm) return 'min'; if (!(r.pct > 0 && r.pct <= 50) || r.pct <= pp) return 'pct'; pm = r.min; pp = r.pct; }
    return null;
  }
  function saveDiscount(l) { S.settings.tiers = l.length ? clone(l) : null; persist(); toast('الخصم اتحفظ — كوبونات الموقع بتتحدّث', 5000); }
  function adminDiscounts() {
    const adm = A.isAdmin(), list = draftRows(), err = discErr(list), cs = A.couponState(), pre = String(S.settings.coupon || 'imagine'), dis = adm ? '' : 'disabled', top = list[list.length - 1], same = JSON.stringify(list) === JSON.stringify(tiers0());
    const site = cs.busy ? 'بنحدّث…' : cs.at == null ? (S.settings.coupon ? 'الكوبونات على الموقع — بتتحدّث لوحدها بعد كل حفظ.' : 'لسه ماتعملتش على الموقع — دوس «حدّث الكوبونات على الموقع».')
      : cs.ok ? 'اتحدّثت ' + cs.at.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }) + (cs.counts ? ' · ' + nf(cs.counts.made) + ' جديد · ' + nf(cs.counts.updated) + ' اتحدّث · ' + nf(cs.counts.drafted) + ' اتشال' : '') : 'مااتحدّثتش' + (cs.message ? ' — ' + esc(cs.message) : '');
    adminShell('admin-discounts', head('الخصم', 'خصم على سلة العميل كلها من «تخيّل»: كل ما قيمة السلة تكبر، الخصم يكبر. كل قيمة كوبون واحد على الموقع، وبينزل لوحده.', adm ? `<button class="btn btn-gold" type="button" id="discSave" ${err || same ? 'disabled' : ''}>${ic('check')}احفظ الخصم</button>` : '')
      + (adm ? '' : `<div class="box disc-ro" role="note">${ic('info', 's')} تعديل الخصم للأدمن بس — إنت بتشوفه هنا.</div>`)
      + `<div class="disc-grid"><section class="box"><div class="row between disc-h"><div class="h2">القيم وخصمها</div><span class="xs muted">لحد ٥ قيم</span></div>
        ${list.length ? `<div class="disc-rows" role="list">${list.map((r, i) => `<div class="disc-row" role="listitem"><span class="disc-n num" aria-hidden="true">${nf(i + 1)}</span>
          <div class="field"><label for="dmin-${i}">لما السلة توصل لـ (ج.م)</label><input class="inp ltr num" id="dmin-${i}" data-dmin="${i}" type="number" inputmode="numeric" min="100" step="100" value="${r.min}" ${dis}></div>
          <div class="field"><label for="dpct-${i}">نسبة الخصم (٪)</label><input class="inp ltr num" id="dpct-${i}" data-dpct="${i}" type="number" inputmode="decimal" min="1" max="50" step="0.5" value="${r.pct}" ${dis}></div>
          <div class="field disc-code"><span class="lab">الكوبون على الموقع</span><code class="ltr">${esc(pre)}-${r.min}</code></div>
          ${adm ? `<button class="icon-btn disc-del" type="button" data-ddel="${i}" aria-label="شيل القيمة ${nf(i + 1)}">${ic('trash')}</button>` : ''}</div>`).join('')}</div>` : `<div class="empty">${ic('tag')}<b>مفيش خصم — ضيف قيمة.</b></div>`}
        ${err ? `<p class="disc-err" role="alert">${ic('info', 's')} ${DISC_ERR[err]}</p>` : ''}
        ${adm ? `<div class="row disc-f"><button class="btn btn-line" type="button" id="discAdd" ${list.length >= 5 ? 'disabled' : ''}>${ic('plus', 's')}ضيف قيمة</button><button class="btn btn-ghost" type="button" id="discReset">${ic('refresh', 's')}رجّع الافتراضي</button></div>` : ''}</section>
      <div class="stack disc-s"><section class="box"><div class="h2">${ic('eye', 's')}شكله عند العميل</div><p class="xs muted">في أول «تخيّل» وفي السلة وتحت كل إجمالي.</p>
        ${list.length && !err ? `<div class="tiers-chips">${list.map((t) => `<span class="tier-chip"><span class="num">من ${money(t.min)}</span><b class="num">${nf(t.pct)}٪</b></span>`).join('')}</div><p class="small">سلة بـ ${money(top.min)} تاخد ${nf(top.pct)}٪ = خصم ${money(top.min * top.pct / 100)}</p>` : '<p class="small muted">—</p>'}</section>
      <section class="box"><div class="h2">${ic('store', 's')}الكوبونات على الموقع</div><p class="small ${cs.ok === false ? 'disc-bad' : ''}" aria-live="polite">${site}</p><p class="xs muted">${ic('info', 's')} الكود الثابت ممكن ينتشر ويتستخدم على الموقع من غير «تخيّل».</p>
        <button class="btn btn-line" type="button" id="discSync" ${cs.busy ? 'disabled' : ''}>${ic('refresh', 's')}${cs.busy ? 'بنحدّث…' : 'حدّث الكوبونات على الموقع'}</button></section></div></div>`);
  }

  // ---------------------------------------------------------------- the pages' events
  document.addEventListener('click', async (e) => {
    const t = e.target.closest && e.target.closest('button'); if (!t || t.disabled) return; const d = t.dataset;
    if (d.opt) { optSheet(d.opt, Number(d.i)); return; }
    if (t.id === 'optSave') { optSave(); return; }
    if (t.id === 'optDel') { optDel(); return; }
    if (d.optmove) { const l = opt.q.opts, j = opt.i + Number(d.optmove); if (j < 0 || j >= l.length) return; [l[opt.i], l[j]] = [l[j], l[opt.i]]; persist(); adminQuestions(); optSheet(opt.q.id, j); return; }
    if (d.qmove !== undefined) { const l = S.Q.room, i = Number(d.qmove), j = i + Number(d.d); if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; persist(); adminQuestions(); const b = document.querySelector(`[data-qmove="${j}"][data-d="${d.d}"]:not(:disabled)`) || document.querySelector(`[data-qmove="${j}"]:not(:disabled)`); if (b) b.focus({ preventScroll: true }); return; }
    if (d.paltab) { S.palTab = d.paltab; adminPalettes(); return; }
    if (d.paldel !== undefined) { const cur = pals()[S.palTab] ? S.palTab : 'boho', p = pals()[cur][Number(d.paldel)]; if (!(await ask({ title: 'تشيل «' + esc(lv(p)) + '»؟', text: 'العميل مش هيلاقيها في ألوان الستايل ده.', yes: 'شيلها', danger: true }))) return; pals()[cur].splice(pals()[cur].indexOf(p), 1); persist(); adminPalettes(); toast('اتشالت'); return; }
    if (t.id === 'palAdd') {
      const n = document.getElementById('pn'), en = document.getElementById('pnEn').value.replace(/[<>]/g, '').trim(), ar = n.value.replace(/[<>]/g, '').trim(); if (!ar) { n.classList.add('bad'); n.focus(); toast('اكتب اسم المجموعة.'); return; }
      const tags = [...document.querySelectorAll('[data-ptag]:checked')].flatMap((x) => x.dataset.ptag.split('|')); if (!tags.length) { toast('اختار ألوان المنتجات اللي المجموعة بتاخدها.', 5000); return; }
      pals()[pals()[S.palTab] ? S.palTab : 'boho'].push({ id: 'p' + Date.now().toString(36), ar, en: en || ar, sw: ['pc1', 'pc2', 'pc3'].map((i) => document.getElementById(i).value.toUpperCase()), tags }); persist(); adminPalettes(); toast('اتضافت «' + ar + '»'); return;
    }
    if (d.maptabr) { S.mapTabR = d.maptabr; adminMapping(); return; }
    if (d.rcdel) { const [ri, ci] = d.rcdel.split('.').map(Number), r = roleRows(roles()[mapRoom()])[ri]; if (r.cats.length > 1) { r.cats.splice(ci, 1); persist(); adminMapping(); toast('اتحفظ'); } return; }
    if (t.id === 'saveCom') { saveCommerce(); adminCommerce(); return; }
    if (t.id === 'discAdd') { const l = draftRows(), last = l[l.length - 1]; if (l.length < 5) l.push(last ? { min: last.min * 2, pct: Math.min(50, last.pct + 3) } : { min: 10000, pct: 5 }); adminDiscounts(); return; }
    if (t.id === 'discReset') { rows = clone(IBImagineDiscount.TIERS0); adminDiscounts(); return; }
    if (d.ddel !== undefined) { draftRows().splice(Number(d.ddel), 1); adminDiscounts(); return; }
    if (t.id === 'discSync') { A.syncCoupons(); return; }
    if (t.id === 'discSave') { const l = draftRows(); if (discErr(l)) return; saveDiscount(l); adminDiscounts(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target, d = t.dataset || {}; if (d.dmin === undefined && d.dpct === undefined) return; const l = draftRows();
    if (d.dmin !== undefined) l[Number(d.dmin)].min = Math.round(Number(t.value) || 0); else l[Number(d.dpct)].pct = Math.round((Number(t.value) || 0) * 2) / 2;
    keep(adminDiscounts);
  });
  document.addEventListener('change', (e) => {
    const t = e.target, d = t.dataset || {};
    if (d.qon !== undefined) { S.Q.room[Number(d.qon)].on = t.checked; persist(); keep(adminQuestions); return; }
    if (d.rule) { const v = Number(t.value); if (!(v > 0)) { t.value = rules()[d.rule]; toast('اكتب رقم أكبر من صفر.'); return; } rules()[d.rule] = v; persist(); toast('اتحفظ'); return; }
    if (d.cnt) { const [c, s] = d.cnt.split('.'); rules().counts[c][s] = Math.max(0, Math.min(4, Math.round(Number(t.value)) || 0)); persist(); keep(adminRules); toast('اتحفظ'); return; }
    if (d.rcadd !== undefined && t.value) { roleRows(roles()[mapRoom()])[Number(d.rcadd)].cats.push(Number(t.value)); persist(); adminMapping(); toast('اتحفظ'); }
  });

  guard({ on: () => route() === 'admin-discounts' && !!rows && JSON.stringify(rows) !== JSON.stringify(tiers0()), text: 'الخصم الجديد لسه مش على الموقع.', save: async () => { const l = draftRows(); if (discErr(l)) { toast(DISC_ERR[discErr(l)], 6000); return false; } saveDiscount(l); return true; }, drop: () => { rows = null; } });
  guard({ on: () => route() === 'admin-commerce' && !!document.getElementById('saveCom') && JSON.stringify(readCommerce()) !== JSON.stringify(commerceOf()), text: 'بيانات البيع القديمة لسه هي اللي شغّالة.', save: async () => { saveCommerce(); return true; }, drop: () => {} });

  // ---------------------------------------------------------------- the routes: every address the panel ever had still opens its page
  const PAGES = {
    'admin-overview': adminOverview, 'admin-settings': adminSettings, 'admin-questions': adminQuestions, 'admin-palettes': adminPalettes, 'admin-rules': adminRules, 'admin-mapping': adminMapping,
    'admin-discounts': adminDiscounts, 'admin-commerce': adminCommerce, 'admin-home': () => adminHome(), 'admin-links': () => adminLinks(), 'admin-ai': () => adminPictures(), 'admin-buttons': () => adminButtons(),
  };
  const persistLocal = persist;
  persist = function () { persistLocal(); return A.persist(); };
  const renderShop = render;
  render = function () {
    if (!S.data) return; applyLang(); const r = route();
    // a design as the customer sees it, inside the panel (its «شوف التصميم»): a way back over it
    if (!r.startsWith('admin')) { renderShop(); app.insertAdjacentHTML('afterbegin', `<div class="adm-back"><a class="btn btn-line" href="#admin-library">${ic('back', 'flip')}التصميمات</a><span class="small muted">شكل التصميم عند العميل</span></div>`); return; }
    document.title = lv(S.settings.name) + ' — لوحة التحكم';
    if (/^admin-(library|queue|new|edit)/.test(r)) return IBImagineLibrary.page(r); // library.js
    return (PAGES[r] || (() => go('admin-overview')))();
  };
  window.addEventListener('hashchange', () => { if (route() !== 'admin-discounts') rows = null; });

  // what the other pages of the panel take from here
  window.adminShell = adminShell; window.panelHead = head; window.panelSheet = sheet; window.panelAsk = ask; window.panelGuard = guard;
  window.panelPut = put; window.panelKeep = keep; window.panelFrame = frameSize;
  window.panelWords = words; window.panelText = textOf; window.panelFold = fold;
})();
