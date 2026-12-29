/* «تخيّل مع ابتكر» — the panel's «الزراير» (decision 34 and 36 in docs/superpowers/plans/2026-12-23-imagine.md). Runs after library.js on
   app/imagine-admin.html, on the page's own globals and IBImagineAdmin (panel.js).
   The two buttons on the store's product pages: what they say, how they look and where they stand, and which products carry them — said for
   every piece of the home, for a category, or for one product — with a product's page beside it drawn by the store's own code
   (IBImagineButtons), and how many pieces carry them as it is being chosen. The draft lives here until «احفظ» or «ارجع للمحفوظ». */
(function () {
  'use strict';
  const A = window.IBImagineAdmin, B = window.IBImagineButtons, D = () => window.IBImagineData; const $ = (id) => document.getElementById(id);
  const put = panelPut, keep = panelKeep;
  const NAME = { piece: 'جرّب منتجك', room: 'ابني أوضتك' };
  const ABOUT = { piece: 'العميل بيرفع صورة أوضته ويختار مكان القطعة، ويشوفها جواها.', room: 'العميل بيختار أوضته ومقاسها وميزانيته، ويطلعله تصميم كامل فيه القطعة.' };
  const KIND = { both: 'الاتنين', piece: '«جرّب منتجك» بس', room: '«ابني أوضتك» بس', none: 'من غير زراير' };
  const LOOK = { gold: 'دهبي', green: 'أخضر', dark: 'غامق', line: 'إطار', soft: 'بيج' };
  const SHAPE = { soft: 'أطراف ناعمة', round: 'مدوّر', square: 'مستقيم' }, SIZE = { m: 'عادي', l: 'كبير' }, LAYOUT = { row: 'جنب بعض', stack: 'تحت بعض' };
  const PLACE = { after: 'تحت «أضف للسلة»', before: 'فوق «أضف للسلة»', price: 'تحت السعر', gallery: 'على صورة المنتج' };
  const MAX = { text: 40, note: 100, cats: 400, products: 1000 };
  const LINE = '<script src="https://operation-system.ibtekr.club/imagine-buttons.js" data-cfasync="false" data-no-minify="1" nowprocket defer></' + 'script>';
  const STORE = { ar: 'https://ibtekr.club/ar/', en: 'https://ibtekr.club/' };
  let d = null; // { v: the settings as they are being written, saved: what the server has, as text }
  const st = { open: new Set(), q: '', hits: null, lang: 'ar', big: false, pane: 'edit', at: 0, busy: false };

  const text = (v) => JSON.stringify(v);
  function draft() { const v = clone(B.of(A.cfg().buttons)); d = { v, saved: text(v) }; }
  const dirty = () => !!d && text(d.v) !== d.saved;
  const pieces = () => Object.values(S.data.products).filter((p) => !p.oos && p.price > 0 && (p.cat || (p.cats || []).length)).sort((a, b) => b.id - a.id); // the shelf: what the store sells for the home now
  const up = (id) => (node(id) || {}).parent;
  const on = (p) => B.kindFor(d.v, p.id, p.cats && p.cats.length ? p.cats : [p.cat], up);
  // the word a category has from above it: the nearest one that says something, else the word for every piece
  function above(id) { for (let x = up(id), i = 0; x && i < 9; x = up(x), i++) if (d.v.cats[x]) return d.v.cats[x]; return d.v.all; }
  function count() { const n = { both: 0, room: 0, piece: 0, none: 0 }; for (const p of pieces()) n[on(p)]++; for (const id of Object.keys(d.v.products)) if (!S.data.products[id] && d.v.products[id] !== 'none') n[d.v.products[id]]++; return { ...n, all: n.both + n.room + n.piece, room: n.both + n.room, piece: n.both + n.piece }; }

  // ---------------------------------------------------------------- the parts of the page
  // a button drawn by the store's own code, inside whatever holds it (its words are escaped there); not a button here: it is a picture of one
  const made = new WeakMap();
  function drawIn(host, look, which, lang) { if (!host.shadowRoot) { host.attachShadow({ mode: 'open' }); host.inert = true; } const h = B.html(look, which, lang || 'ar'); if (made.get(host) !== h) { made.set(host, h); host.shadowRoot.innerHTML = h; } }
  const pick = (name, list, cls) => `<div class="bp-opts ${cls}" role="radiogroup" aria-label="${name}">${list}</div>`;
  const opt = (path, v, cur, inner, label) => `<label class="bp-o"><input type="radio" name="bp-${path.replace(/\./g, '-')}" id="bp-${path.replace(/\./g, '-')}-${v}" data-bp="${path}" value="${v}" ${cur === v ? 'checked' : ''}>${inner}<span class="xs">${label}</span></label>`;
  function onHtml(n) {
    const shop = A.shop(), v = d.v;
    const say = !v.on ? ['', 'مقفولة — العميل مش شايفها.'] : !n.all ? ['b-warn', 'مفيش منتجات مختارة لسه — اختارهم من «يظهروا على إيه».'] : ['b-ok', `ظاهرة على <b class="num">${nf(n.all)}</b> منتج`];
    return `<div class="row between"><label class="switch"><input type="checkbox" id="bp-on" data-bp-on ${v.on ? 'checked' : ''}><b>الزراير ظاهرة على الموقع</b></label><span class="tag ${say[0]}">${say[1]}</span></div>
      ${v.on && n.piece && !shop.on ? `<div class="callout">${ic('info')}<span>${shop.why ? `«${NAME.piece}» مش هيعمل صور للعميل — ${esc(shop.why)}. بصّ في` : `«${NAME.piece}» مش هيظهر للعميل لحد ما تختار أداة صور العملاء وعددها في الأسبوع من`} <a href="#admin-ai">«الصور والتكلفة»</a>. زرار «${NAME.room}» بيشتغل من غيرها.</span></div>` : ''}`;
  }
  const word = (path, l, max) => { const id = 'bp-' + path.replace(/\./g, '-') + '-' + l; return `<div class="field"><label for="${id}">${l === 'ar' ? 'الكلام بالعربي' : 'بالإنجليزي'}<span class="ct num" id="${id}-c"></span></label><input class="inp${l === 'en' ? ' ltr' : ''}" dir="${l === 'en' ? 'ltr' : 'rtl'}" id="${id}" data-bp-w="${path}.${l}" maxlength="${max}"></div>`; };
  function cardHtml(k) {
    const n = A.sums(), b = d.v[k], nums = k === 'piece' ? [[n.try, 'فتحوها'], [n.made, 'صورة'], [n.cart_piece, 'ضافوا للعربة']] : [[n.studio, 'فتحوها'], [n.cart_room, 'ضافوا للعربة']];
    return `<div class="h2">${ic(k === 'piece' ? 'pin' : 'room', 's')}${NAME[k]}</div><p class="small muted">${ABOUT[k]}</p><div class="two">${word(k + '.text', 'ar', MAX.text)}${word(k + '.text', 'en', MAX.text)}</div>
      <div class="field"><span class="lab">اللون</span>${pick('لون زرار ' + NAME[k], B.OK.look.map((c) => opt(k + '.look', c, b.look, `<span class="bp-sw" data-sw="${k}.${c}"></span>`, LOOK[c])).join(''), 'five')}</div>
      <label class="switch"><input type="checkbox" id="bp-${k}-icon" data-bp-icon="${k}" ${b.icon ? 'checked' : ''}>بأيقونة</label>
      <p class="xs muted">${nums.some((x) => x[0]) ? 'آخر ' + nf(30) + ' يوم: ' + nums.map(([x, l]) => `<b class="num">${nf(x)}</b> ${l}`).join(' · ') : 'لسه محدش داس عليه.'}</p>`;
  }
  // who carries them: every piece, then what is said for a category, then for one product — the nearest word wins
  const select = (attr, cur, first, label) => `<select class="inp-s" ${attr} aria-label="${label}">${first ? `<option value="">${first}</option>` : ''}${B.OK.kind.map((k) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${KIND[k]}</option>`).join('')}</select>`;
  function catHtml(id, level) {
    const n = node(id), own = d.v.cats[id], kids = (n.kids || []).filter((k) => node(k) && (node(k).n || d.v.cats[k])), open = st.open.has(id); if (!n.n && !own) return '';
    const inside = !open && kids.some(function deep(k) { return d.v.cats[k] || (node(k).kids || []).some(deep); });
    return `<li class="bp-c${own ? ' own' : ''}" style="--l:${level}"><span class="bp-cn">${kids.length ? `<button class="icon-btn sq" type="button" id="bp-t-${id}" data-bp-open="${id}" aria-expanded="${open}" aria-label="${open ? 'اقفل' : 'افتح'} أقسام «${esc(lv(n))}»">${ic(open ? 'minus' : 'plus', 's')}</button>` : '<span class="bp-gap"></span>'}<span class="bp-ct"><b>${esc(lv(n))}</b><span class="xs muted"><span class="num">${nf(n.n || 0)}</span> منتج${inside ? ' · جواه أقسام ليها اختيارها' : ''}</span></span></span>${select(`id="bp-c-${id}" data-bp-cat="${id}"`, own, 'زي اللي فوقه — ' + KIND[above(id)], 'زراير «' + esc(lv(n)) + '»')}</li>${open ? kids.map((k) => catHtml(k, level + 1)).join('') : ''}`;
  }
  const pieceRow = (id) => { const p = S.data.products[id], x = p || D().productOf(id), name = p ? pname(p) : x ? x.name : 'منتج #' + id, img = p ? pimg(p.id) : x && x.image; return `<li class="bp-p"><img src="${esc(img || '')}" alt="" loading="lazy"><span class="bp-ct"><b class="small">${esc(name)}</b><span class="xs muted">${p ? esc(p.maker) : 'مش متاح دلوقتي'}</span></span>${select(`id="bp-p-${id}" data-bp-prod="${id}"`, d.v.products[id], '', 'زراير «' + esc(name) + '»')}<button class="icon-btn sq" type="button" data-bp-unprod="${id}" aria-label="شيل «${esc(name)}» من القايمة">${ic('close', 's')}</button></li>`; };
  function hitsHtml() {
    if (!st.q.trim()) return ''; const h = st.hits || []; if (!h.length) return `<p class="small muted">${st.wait ? 'بندوّر…' : 'مفيش قطعة بالاسم ده في منتجات البيت.'}</p>`;
    return `<div class="bp-hits">${h.map((p) => { const own = d.v.products[p.id]; return `<button class="bp-h" type="button" data-bp-add="${p.id}" aria-pressed="${!!own}"><img src="${pimg(p.id)}" alt="" loading="lazy"><span class="bp-ct"><b class="small">${esc(pname(p))}</b><span class="xs muted"><bdi>${esc(p.maker)}</bdi> · ${money(p.price)}</span></span><span class="tag">${own ? 'في القايمة' : KIND[on(p)]}</span></button>`; }).join('')}</div>`;
  }
  // where they stand: a small product's page, the gold bar is the buttons
  const mini = (at) => { const bar = { after: [6, 55], before: [6, 33], price: [6, 24], gallery: [55, 56] }[at], cart = { after: 43, before: 45, price: 45, gallery: 43 }[at]; return `<svg viewBox="0 0 96 72" aria-hidden="true"><rect class="p" x="50" y="6" width="40" height="60" rx="3"/><rect class="t" x="14" y="7" width="30" height="5" rx="2"/><rect class="t" x="26" y="15" width="18" height="4" rx="2"/>${at === 'after' || at === 'gallery' ? '<rect class="l" x="8" y="25" width="36" height="3" rx="1.5"/><rect class="l" x="16" y="32" width="28" height="3" rx="1.5"/>' : ''}<rect class="c" x="6" y="${cart}" width="38" height="8" rx="2"/><rect class="b" x="${bar[0]}" y="${bar[1]}" width="${at === 'gallery' ? 30 : 38}" height="7" rx="2"/></svg>`; };
  function lookHtml() {
    const v = d.v;
    return `<div class="h2">${ic('sliders', 's')}الشكل والمكان</div><div class="field"><span class="lab">مكانهم في صفحة المنتج</span>${pick('المكان', B.OK.place.map((p) => opt('place', p, v.place, `<span class="bp-m">${mini(p)}</span>`, PLACE[p])).join(''), 'four')}</div>
      <div class="field"><span class="lab">الشكل</span>${pick('الشكل', B.OK.shape.map((s) => opt('shape', s, v.shape, `<span class="bp-sw" data-shape="${s}"></span>`, SHAPE[s])).join(''), 'three')}</div>
      <div class="two"><div class="field"><span class="lab">الحجم</span>${seg('size', SIZE, v.size)}</div><div class="field"><span class="lab">لو الاتنين مع بعض</span>${seg('layout', LAYOUT, v.layout)}</div></div>
      <div class="field"><span class="lab">سطر صغير تحتهم <span class="muted">(لو عايز)</span></span><div class="two">${word('note', 'ar', MAX.note)}${word('note', 'en', MAX.note)}</div></div>`;
  }
  const seg = (path, words, cur) => `<div class="seg full" role="group">${Object.entries(words).map(([k, l]) => `<button type="button" id="bp-${path}-${k}" data-bp-set="${path}" data-v="${k}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>`;
  const copy = (value, label) => `<button class="btn btn-line btn-s" type="button" data-hs-copy="${esc(value)}">${ic('copy', 's')}${label}</button>`;
  const lineHtml = () => `<div class="h2">${ic('store', 's')}التركيب على الموقع <span class="small muted">مرة واحدة بس</span></div><p class="small">سطر واحد بيتحط في الموقع، وبعده كل تغيير هنا بيوصل لوحده خلال عشر دقايق.</p>
      <div class="bp-line"><code class="ltr" dir="ltr">${esc(LINE)}</code>${copy(LINE, 'انسخ السطر')}</div>
      <ol class="small bp-steps"><li>في لوحة ووردبريس: <b class="ltr" dir="ltr">Code Snippets › Header &amp; Footer</b>.</li><li>الزق السطر في خانة <b class="ltr" dir="ltr">Footer</b> واحفظ.</li><li>فضّي كاش <span class="ltr" dir="ltr">WP Rocket</span> مرة واحدة.</li></ol>
      <div class="field"><span class="lab">لينك يفتح البوب أب على طول — لبانر أو منيو أو إعلان</span><div class="bp-links">${['piece', 'room'].map((k) => `<div class="row between"><b class="small">${NAME[k]}</b><span class="row">${copy('#imagine-' + k, 'جوه الموقع')}${copy(STORE.ar + '#imagine-' + k, 'العربي')}${copy(STORE.en + '#imagine-' + k, 'الإنجليزي')}</span></div>`).join('')}</div><p class="xs muted">«جوه الموقع» بيفتحه فوق الصفحة اللي العميل عليها من غير ما ينقله. بيشتغلوا بعد التركيب.</p></div>`;
  function topHtml() {
    const l = A.tries().filter(([id]) => S.data.products[id]).slice(0, 6), max = Math.max(1, ...l.map((x) => x[1]));
    return `<div class="h2">${ic('chart', 's')}أكتر المنتجات اللي اتجرّبت</div>${l.length ? `<div class="bars">${l.map(([id, n]) => `<div class="bar"><span class="bp-tn">${esc(pname(S.data.products[id]))}</span><span class="tr"><i style="width:${n / max * 100}%"></i></span><span class="v num">${nf(n)}</span></div>`).join('')}</div>` : '<p class="small muted">لسه مفيش — أول ما العملاء يجرّبوا قطع في أوضهم هتبان هنا.</p>'}`;
  }

  // ---------------------------------------------------------------- the product's page beside them
  const samples = () => { const l = pieces(), has = l.filter((p) => on(p) !== 'none'), first = []; for (const k of ['both', 'piece', 'room']) { const p = has.find((x) => on(x) === k); if (p) first.push(p); } if (first.length) return [...first, ...has.filter((p) => !first.includes(p)).slice(0, 20)]; const big = l.filter((p) => p.sec === 'furniture'); return (big.length ? big : l).slice(0, 20); };
  function preview() {
    const box = $('bpShot'); if (!box) return; const list = samples(), p = list[st.at % Math.max(1, list.length)] || null, kind = p ? on(p) : 'none', en = st.lang === 'en', look = B.of(d.v);
    const shown = kind === 'none' ? 'both' : kind; // nothing chosen yet: what they will look like
    const bar = (w) => `<i style="width:${w}%"></i>`, slot = '<div class="bp-slot"></div>';
    const name = p ? (en ? p.en : p.ar) || pname(p) : en ? 'A piece of the store' : 'قطعة من المتجر', price = p ? p.price : 4200;
    put(box, `<div class="bps ${st.big ? 'wide' : ''}" dir="${en ? 'ltr' : 'rtl'}" lang="${st.lang}"><div class="bps-top"><span class="bps-logo ltr" dir="ltr">IBTEKR</span>${st.big ? `<span class="bps-nav">${bar(16)}${bar(12)}${bar(18)}</span>` : ''}<span class="bps-ic"></span></div>
      <div class="bps-in"><div class="bps-pic">${p ? `<img src="${pimg(p.id)}" alt="">` : ''}${look.place === 'gallery' ? slot : ''}</div>
        <div class="bps-t"><b class="bps-n">${esc(name)}</b><span class="bps-p">${esc(Number(price).toLocaleString('en'))} ${en ? 'EGP' : 'ج.م'}</span>${look.place === 'price' ? slot : ''}<span class="bps-l">${bar(96)}${bar(88)}${bar(60)}</span>${look.place === 'before' ? slot : ''}
          <span class="bps-c"><span class="bps-q num">1</span><span class="bps-a">${en ? 'Add to cart' : 'إضافة إلى السلة'}</span></span>${look.place === 'after' ? slot : ''}<span class="bps-l">${bar(40)}${bar(52)}</span></div></div></div>`);
    const s = box.querySelector('.bp-slot'); if (s) drawIn(s, look, shown, st.lang);
    put($('bpWhat'), kind === 'none' ? 'مفيش منتجات مختارة — ده شكلهم لما تختار.' : `<b>${esc(name)}</b> — ${KIND[kind]}`); $('bpNext').hidden = list.length < 2;
    const pv = $('bpPv'); pv.classList.toggle('big', st.big); document.body.classList.toggle('hs-lock', st.big); pv.querySelectorAll('[data-bp-pv]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.bpPv === 'desktop') === st.big))); pv.querySelectorAll('[data-bp-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bpLang === st.lang)));
  }
  const size = () => { if ($('bpDev') && route() === 'admin-buttons') panelFrame($('bpDev'), $('bpShot'), st.big); };
  window.addEventListener('resize', size);

  // ---------------------------------------------------------------- drawing: every part only when it is different
  function adminButtons() {
    if (!d) draft();
    if (!$('bp')) {
      adminShell('admin-buttons', panelHead('الزراير', 'زرارين على صفحات المنتجات في الموقع. اختار يظهروا على إيه، وشكلهم ومكانهم — والمعاينة بتتغيّر معاك.')
        + `<div class="hs" id="bp" data-pane="edit"><div class="seg hs-panes" role="group" aria-label="التعديل أو المعاينة"><button type="button" data-bp-pane="edit">${ic('edit', 's')}التعديل</button><button type="button" data-bp-pane="see">${ic('eye', 's')}المعاينة</button></div>
        <div class="hs-g"><div class="hs-ed bp-ed"><section class="box form" id="bpOn"></section><div class="bp-two"><section class="box form" id="bpPiece"></section><section class="box form" id="bpRoom"></section></div>
          <section class="box form"><div class="h2">${ic('grid', 's')}يظهروا على إيه</div><div class="field"><label for="bp-all">كل منتجات البيت <span class="muted num" id="bpAllN"></span></label><div id="bpAll"></div></div>
            <div class="field"><span class="lab">قسم بعينه</span><ul class="bp-cats" id="bpCats"></ul></div>
            <div class="field"><label for="bpQ">منتج بعينه</label><label class="search"><span class="sr">دوّر على منتج</span>${ic('search')}<input id="bpQ" type="search" placeholder="اسم المنتج أو كوده (SKU)…"></label><div id="bpHits" role="status"></div><ul class="bp-ps" id="bpProds"></ul></div></section>
          <section class="box form" id="bpLook"></section><section class="box form" id="bpLine"></section><section class="box" id="bpTop"></section></div>
        <aside class="hs-pv" id="bpPv" aria-label="المعاينة"><div class="row between hs-pvh"><div class="seg" role="group" aria-label="المقاس"><button type="button" data-bp-pv="phone">${ic('phone', 's')}موبايل</button><button type="button" data-bp-pv="desktop">${ic('desktop', 's')}كمبيوتر</button></div><div class="seg" role="group" aria-label="اللغة"><button type="button" data-bp-lang="ar">عربي</button><button type="button" data-bp-lang="en">EN</button></div><button class="btn btn-gold hs-back" type="button" data-bp-pv="phone">${ic('back', 'flip')}رجوع للتعديل</button></div>
          <div class="hs-dev" id="bpDev"><div class="bp-shot" id="bpShot"></div></div><div class="row between bp-w"><p class="xs muted" id="bpWhat"></p><button class="btn btn-ghost btn-s" type="button" id="bpNext" data-bp-next>${ic('refresh', 's')}منتج تاني</button></div></aside></div>
        <div class="hs-bar" id="bpBar" role="status" hidden></div></div>`);
      st.big = false;
    }
    paint(); size();
  }
  function paint() {
    if (!$('bp')) return; const v = d.v, n = count();
    keep(() => {
      put($('bpOn'), onHtml(n)); put($('bpPiece'), cardHtml('piece')); put($('bpRoom'), cardHtml('room')); put($('bpAll'), select('id="bp-all" data-bp-all', v.all, '', 'كل منتجات البيت')); $('bpAllN').textContent = '(' + nf(pieces().length) + ')';
      put($('bpCats'), S.data.roots.map((id) => (node(id) ? catHtml(id, 0) : '')).join('')); put($('bpHits'), hitsHtml()); put($('bpProds'), Object.keys(v.products).map(pieceRow).join('')); put($('bpLook'), lookHtml()); put($('bpLine'), lineHtml()); put($('bpTop'), topHtml());
    });
    for (const k of ['piece', 'room']) for (const l of ['ar', 'en']) fill(k + '.text', l, MAX.text, B.DEF[k].text[l]); for (const l of ['ar', 'en']) fill('note', l, MAX.note, l === 'ar' ? 'مثلًا: شوفها قبل ما تشتري' : 'e.g. See it before you buy');
    const base = B.of(v); document.querySelectorAll('#bp [data-sw]').forEach((el) => { const [k, c] = el.dataset.sw.split('.'); drawIn(el, { ...base, layout: 'stack', size: 'm', place: 'after', note: null, [k]: { text: { ar: '', en: '' }, look: c, icon: true } }, k); }); // (the name of the colour is the label under it)
    document.querySelectorAll('#bp [data-shape]').forEach((el) => drawIn(el, { ...base, shape: el.dataset.shape, layout: 'stack', size: 'm', place: 'after', note: null, piece: { ...base.piece, icon: false, text: { ar: 'الزرار', en: 'Button' } } }, 'piece'));
    $('bp').dataset.pane = st.pane; document.querySelectorAll('#bp [data-bp-pane]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bpPane === st.pane))); bar(); preview();
  }
  // a field shows what is written, and the word it falls back to behind it
  function fill(path, l, max, ph) { const id = 'bp-' + path.replace(/\./g, '-') + '-' + l, f = $(id); if (!f) return; const x = get(path)[l] || ''; if (f.value !== x) f.value = x; f.placeholder = ph; $(id + '-c').textContent = x.length > max * 0.8 ? nf(x.length) + ' / ' + nf(max) : ''; }
  const get = (path) => path.split('.').reduce((o, k) => o[k], d.v), set = (path, x) => { const p = path.split('.'), k = p.pop(); p.reduce((o, y) => o[y], d.v)[k] = x; };
  function bar() { const b = $('bpBar'), un = dirty(); b.hidden = !un && !st.busy; put(b, `<span>${st.busy ? 'بنحفظ…' : 'تغييرات لسه ماتحفظتش — الموقع لسه على القديم.'}</span><span class="row"><button class="btn hs-un" type="button" data-bp-undo ${st.busy ? 'disabled' : ''}>ارجع للمحفوظ</button><button class="btn btn-gold" type="button" id="bp-save" data-bp-save ${st.busy ? 'disabled' : ''}>${ic('check')}احفظ</button></span>`); }

  async function save() {
    st.busy = true; bar(); const x = await A.cfgSave({ buttons: d.v }); st.busy = false;
    if (!x.ok) { if ($('bpBar')) bar(); toast(x.message || 'ماتحفظش — جرّب تاني.', 6000); return false; }
    const lang = d.v; d.saved = text(lang); if ($('bp')) paint(); toast(lang.on ? 'اتحفظ — بيوصل للموقع خلال عشر دقايق' : 'اتحفظ — الزراير مقفولة على الموقع', 5000); return true;
  }
  panelGuard({ on: () => route() === 'admin-buttons' && dirty(), text: 'الزراير على الموقع لسه بالشكل القديم.', save, drop: () => { d = null; } });

  // a piece by its name (what is here already) or by its code (asked of the products' list) — the pieces of the home only
  let due = 0;
  function search() {
    const q = st.q.trim(), w = panelWords(q); clearTimeout(due); st.wait = false; if (!q) { st.hits = null; return; } st.hits = pieces().filter((p) => w.every((x) => panelText(p).includes(x))).slice(0, 8);
    if (q.length < 3 || st.hits.length >= 8) return; st.wait = !st.hits.length;
    due = setTimeout(async () => { const l = await D().findProducts(q); if (st.q.trim() !== q) return; st.wait = false; for (const x of l) { const p = S.data.products[x.id]; if (p && !p.oos && !st.hits.includes(p) && st.hits.length < 8) st.hits.push(p); } if ($('bp')) paint(); }, 350);
  }

  // ---------------------------------------------------------------- the events
  const here = () => route() === 'admin-buttons' && !!d;
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('button'); if (!t || t.disabled || !here()) return; const x = t.dataset;
    if (x.bpPane) { st.pane = x.bpPane; paint(); size(); return; } if (x.bpPv) { st.big = x.bpPv === 'desktop'; preview(); size(); return; } if (x.bpLang) { st.lang = x.bpLang; preview(); return; } if ('bpNext' in x) { st.at++; preview(); return; }
    if ('bpSave' in x) { save(); return; } if ('bpUndo' in x) { draft(); paint(); toast('رجعت لآخر حاجة محفوظة'); return; }
    if (x.bpSet) { set(x.bpSet, x.v); paint(); return; } if (x.bpOpen) { const id = Number(x.bpOpen); if (st.open.has(id)) st.open.delete(id); else st.open.add(id); paint(); return; }
    if (x.bpAdd) { const id = x.bpAdd; if (d.v.products[id]) delete d.v.products[id]; else if (Object.keys(d.v.products).length >= MAX.products) { toast('لحد ' + nf(MAX.products) + ' منتج بعينه — استخدم الأقسام للباقي.', 5000); return; } else { d.v.products[id] = 'both'; st.at = 0; } paint(); return; }
    if (x.bpUnprod) { delete d.v.products[x.bpUnprod]; paint(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target, x = t.dataset || {}; if (!here()) return; if (t.id === 'bpQ') { st.q = t.value; search(); paint(); return; }
    if (x.bpW) { const v = t.value.replace(/[<>]/g, ''); if (v !== t.value) t.value = v; set(x.bpW, v); paint(); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target, x = t.dataset || {}; if (!here()) return;
    if ('bpOn' in x) d.v.on = t.checked; else if (x.bpIcon) d.v[x.bpIcon].icon = t.checked; else if (x.bp) set(x.bp, t.value); else if ('bpAll' in x) d.v.all = t.value; else if (x.bpProd) d.v.products[x.bpProd] = t.value;
    else if (x.bpCat) { if (t.value) d.v.cats[x.bpCat] = t.value; else delete d.v.cats[x.bpCat]; } else return;
    st.at = 0; paint();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && here() && st.big && !layer.innerHTML) { st.big = false; preview(); size(); } });
  window.addEventListener('hashchange', () => { if (route() === 'admin-buttons') return; if (st.big) { st.big = false; document.body.classList.remove('hs-lock'); } if (d && !dirty()) { d = null; Object.assign(st, { q: '', hits: null, at: 0, pane: 'edit' }); } });
  window.addEventListener('beforeunload', (e) => { if (route() !== 'admin-buttons' && dirty()) { e.preventDefault(); e.returnValue = ''; } });

  window.adminButtons = adminButtons;
})();
