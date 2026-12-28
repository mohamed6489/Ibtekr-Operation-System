// «تصميمات العملاء» — the page (P6 installs it, P7 fills it): the four lists of the review, and the design's popup on top of them.
//
// The lists' rules are design-review.js (pure, tested): the four are the design's own status, oldest first, «متأخر» from 24 hours said in
// words as well as in colour, the search over all four at once, and «ابدأ المراجعة» a session of one decision after another. This file is
// the page around them: the read, the markup, the popup, and the way the order's popup hands a design over to it (ib:design-open).
//
// Registered with IBPages: the shell gives it <main id="pg-design-review">, and the hash #design-review opens it.
(function () {
  'use strict';
  const U = window.IBUI;
  if (!U || !window.IBPages) return;
  const { h } = U;
  const R = () => window.IBDesignReview;
  const A = () => window.IBDesigns;
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const st = { rows: [], ready: false, error: '', q: '', open: null, session: null, areas: new Map(), fonts: [] };
  const CSS = '#pg-design-review .dr-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-block-end:12px}'
    + '#pg-design-review .dr-search{min-width:240px;max-width:320px}'
    + '#pg-design-review .dr-search input{width:100%;height:36px;border:1px solid var(--bd-sub);border-radius:8px;padding-inline:12px;font:inherit;background:#fff;color:inherit;text-align:right}'
    + '#pg-design-review .dlist{border:1px solid var(--bd-sub);border-radius:10px;background:#fff;margin-block-end:14px;overflow:hidden}'
    + '#pg-design-review .dlist-head{display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--bg-layout);border-block-end:1px solid var(--bd-sub)}'
    + '#pg-design-review .dlist-head h3{margin:0;font-size:15px}'
    + '#pg-design-review .count{background:#eee;border-radius:9px;padding:1px 8px;font-size:12px}'
    + '#pg-design-review .dlist .scroll-x{overflow-x:auto}'
    + '#pg-design-review .dlist table{font-size:13px}'
    + '#pg-design-review td.dno{font-weight:700;white-space:nowrap;direction:ltr;text-align:right}'
    + '@media (min-width:1024px){#pg-design-review .dlist th,#pg-design-review .dlist td{text-align:right;padding-inline:14px}'
    + '#pg-design-review .dlist td.wait,#pg-design-review .dlist td.act{white-space:nowrap}}'
    + '@media (max-width:1023px){#pg-design-review colgroup{display:none}'
    + '#pg-design-review .dlist table{display:block;min-width:0}'
    + '#pg-design-review .dlist thead{display:none}'
    + '#pg-design-review .dlist tbody{display:block}'
    + '#pg-design-review .dlist tr{display:grid;grid-template-columns:1fr auto;gap:6px 10px;align-items:center;border:1px solid var(--color-border-subtle);border-radius:10px;padding:10px 12px;margin:0 0 10px;background:#fff}'
    + '#pg-design-review .dlist td{display:block;border:0;padding:0;height:auto;white-space:normal;text-align:start;font-size:13px}'
    + '#pg-design-review td.dno{grid-column:1;grid-row:1;display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:6px;direction:rtl;font-weight:700;font-size:15px}'
    + '#pg-design-review td.act{grid-column:2;grid-row:1;justify-self:end;white-space:nowrap}'
    + '#pg-design-review td[data-l]::before{content:attr(data-l);font-size:11px;color:var(--color-text-secondary);margin-inline-end:6px;unicode-bidi:isolate}'
    + '#pg-design-review td[data-l="الأوردر"]{grid-column:1;grid-row:2;justify-self:start}'
    + '#pg-design-review td[data-l="الانتظار"]{grid-column:2;grid-row:2;justify-self:end}'
    + '#pg-design-review td[data-l="العميل"]{grid-column:1/-1;grid-row:3;justify-self:start}}'
    + '#pg-design-review .late{background:var(--err-bg,#ffeae6);color:var(--err-text,#8e0a07);border-radius:6px;padding:1px 6px;font-size:11px;margin-inline-start:6px;font-weight:600}'
    + '#pg-design-review .empty{margin:0;padding:14px;color:var(--tx2,#6b6558)}'
    + '#pg-design-review .btn.s{height:30px;padding-inline:12px}'
    + '#pg-design-review .dr-pop{position:fixed;inset:0;background:rgba(20,18,14,.45);display:flex;align-items:center;justify-content:center;z-index:60}'
    + '#pg-design-review .dr-card{background:#fff;border-radius:12px;width:min(560px,92vw);max-height:86vh;overflow:auto;padding:16px}'
    + '#pg-design-review .dr-card h2{margin:0 0 4px;font-size:18px}'
    + '#pg-design-review .dr-card .meta{color:var(--tx2,#6b6558);font-size:13px;margin-block-end:12px}'
    + '#pg-design-review .dr-acts{display:flex;gap:8px;flex-wrap:wrap;margin-block-start:14px}'
    + '#pg-design-review .dr-acts .why{display:block;font-size:11px;color:var(--err-text,#8e0a07);margin-block-start:2px}'
    + '#pg-design-review .dr-acts .ask{display:block;font-size:11px;color:var(--tx2,#6b6558);margin-block-start:2px}'
    + '#pg-design-review .dr-close{margin-inline-start:auto}'
    + '#pg-design-review .dr-view-wrap{margin:0 0 12px}'
    + '#pg-design-review .dr-view{width:100%;max-height:46vh;overflow:auto;background:#fff;border:1px solid var(--color-border-subtle);border-radius:8px;padding:8px;display:flex;align-items:center;justify-content:center}'
    + '#pg-design-review .dr-view svg{width:100%;height:auto;max-height:42vh;aspect-ratio:var(--dr-ar,auto);display:block}'
    + '#pg-design-review .dr-view-cap{font-size:11px;color:var(--color-text-secondary);margin-block-start:4px}'
    + '#pg-design-review .dr-faces{display:flex;gap:8px;overflow-x:auto;padding:2px 0 8px;margin:0 0 10px}'
    + '#pg-design-review .dr-face{flex:0 0 auto;width:108px;border:1px solid var(--color-border-subtle);border-radius:8px;padding:6px;background:#fff}'
    + '#pg-design-review .dr-face[data-own="1"]{border-color:#8e6b2f;box-shadow:0 0 0 1px #8e6b2f inset}'
    + '#pg-design-review .dr-face-box{width:100%;border:1px dashed var(--color-border-subtle);border-radius:4px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:var(--bg-layout,#faf8f4);min-height:40px}'
    + '#pg-design-review .dr-face-box svg{width:100%;height:100%;display:block}'
    + '#pg-design-review .dr-face-name{font-size:10px;color:var(--color-text-secondary);padding:4px}'
    + '#pg-design-review .dr-face-cap{font-size:11px;line-height:1.45;margin-block-start:4px;color:var(--tx2,#6b6558)}'
    + '#pg-design-review .dr-face-cap b{font-weight:600;color:inherit}'
    + '#pg-design-review .dr-face-tag{display:inline-block;font-size:10px;background:#f3e7cf;color:#6b4e12;border-radius:5px;padding:0 5px;margin-inline-start:4px}'
    + '#pg-design-review .dr-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px 12px;margin:0 0 12px;font-size:13px}'
    + '#pg-design-review .dr-facts div{min-width:0}'
    + '#pg-design-review .dr-facts span{display:block;font-size:11px;color:var(--color-text-secondary)}'
    + '#pg-design-review .dr-facts b{font-weight:600;overflow-wrap:anywhere}'
    + '#pg-design-review .dr-notes{margin:0 0 4px}'
    + '#pg-design-review .dr-notes h3{font-size:13px;margin:0 0 6px}'
    + '#pg-design-review .dr-note{display:flex;gap:6px;align-items:flex-start;font-size:12px;line-height:1.55;margin-block-end:4px}'
    + '#pg-design-review .dr-note .lv{flex:0 0 auto;border-radius:5px;padding:0 6px;font-size:10px;margin-block-start:2px}'
    + '#pg-design-review .dr-note[data-lv="error"] .lv{background:var(--err-bg,#ffeae6);color:var(--err-text,#8e0a07)}'
    + '#pg-design-review .dr-note[data-lv="warning"] .lv{background:#fff3d6;color:#7a5200}'
    + "@font-face{font-family:Cairo;font-style:normal;font-display:swap;font-weight:200 1000;src:url('../fonts/cairo-arabic.woff2') format('woff2');unicode-range:U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC}"
    + "@font-face{font-family:Cairo;font-style:normal;font-display:swap;font-weight:200 1000;src:url('../fonts/cairo-latin.woff2') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}"
    + "@font-face{font-family:Lalezar;font-style:normal;font-display:swap;font-weight:400;src:url('../fonts/lalezar-arabic.woff2') format('woff2')}"
    + "@font-face{font-family:Amiri;font-style:normal;font-display:swap;font-weight:700;src:url('../fonts/amiri-arabic.woff2') format('woff2')}";

  function styleOnce() {
    if (document.getElementById('design-review-css')) return;
    const s = document.createElement('style');
    s.id = 'design-review-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  async function load() {
    st.error = '';
    const rows = A() ? await A().forReview() : [];
    st.rows = rows;
    // P9: the places the designs print in and the fonts they name — read once, so the popup can draw the design it approves
    if (A() && A().areasFor) {
      const areas = await A().areasFor(rows.map((r) => r.design_product_id));
      st.areas = new Map(areas.map((a) => [String(a.id), a]));
      const byProduct = new Map();
      for (const a of areas) { const k = String(a.design_product_id); if (!byProduct.has(k)) byProduct.set(k, []); byProduct.get(k).push(a); }
      st.byProduct = byProduct;
      st.fonts = A().fonts ? await A().fonts() : [];
    }
    st.ready = true;
    if (window.IBPages.current === 'design-review') window.IBPages.render('design-review');
  }

  function listsHtml(groups) {
    const R_ = R();
    if (!R_) return '';
    return R_.LISTS.map((list) => {
      const rows = groups[list.key] || [];
      const head = '<div class="dlist-head"><h3>' + esc(list.ar) + '</h3><span class="count">' + rows.length + '</span></div>';
      if (!rows.length) return '<section class="dlist" data-list="' + list.key + '">' + head + '<p class="empty">مفيش حاجة هنا</p></section>';
      const body = rows.map((r) => '<tr data-design="' + esc(r.id) + '" data-late="' + (r.late ? '1' : '0') + '">'
        + '<td class="dno">D-' + esc(r.no) + (r.late ? '<span class="late">متأخر</span>' : '') + '</td>'
        + '<td data-l="الأوردر">' + esc(r.order_no ? '#' + r.order_no : '') + '</td>'
        + '<td data-l="العميل">' + esc(r.customer) + '</td>'
        + '<td class="wait" data-l="الانتظار">' + esc(r.waited == null ? '' : r.waited < 60 ? r.waited + ' د' : r.waited < 2880 ? Math.floor(r.waited / 60) + ' س' : Math.floor(r.waited / 1440) + ' يوم') + '</td>'
        + '<td class="act" data-l=""><button type="button" class="btn s" data-act="' + esc(list.act) + '" data-design="' + esc(r.id) + '">' + esc(list.action) + '</button></td></tr>').join('');
      const cols = '<colgroup><col style="width:140px"><col style="width:120px"><col><col style="width:110px"><col style="width:130px"></colgroup>';
      const thead = '<thead><tr><th>التصميم</th><th>الأوردر</th><th>العميل</th><th>الانتظار</th><th></th></tr></thead>';
      return '<section class="dlist" data-list="' + list.key + '">' + head + '<div class="scroll-x"><table>' + cols + thead + '<tbody>' + body + '</tbody></table></div></section>';
    }).join('');
  }

  // P9 (the owner, 28 Dec): the design itself, in the popup, at the print's own aspect — a reviewer approves what he can see. The drawing
  // is design/js/render.js, the same file the customer's page and the print file use, loaded here when the popup first opens.
  let RENDER = null;
  async function renderer() { if (!RENDER) RENDER = await import('../design/render.js'); return RENDER; }
  // the notes' own sentences are design/js/notes.js — the same file the customer's page used — copied byte for byte into app/js/design
  let NOTES = null;
  async function notesModule() { if (!NOTES) NOTES = await import('../design/notes.js'); return NOTES; }
  const areaOf = (d, id) => ((st.byProduct && st.byProduct.get(String(d.design_product_id))) || []).find((a) => String(a.id) === String(id)) || null;

  /** Draw the document into `box` at one place's own millimetres. `prefix` keeps two drawings' clip ids apart in one document. */
  function svgInto(box, d, area, prefix) {
    if (!d.doc) { box.appendChild(h('p', { class: 'help' }, 'التصميم لسه مااتحفظش — مفيش رسمة تتعرض.')); return; }
    const aw = Number(area && area.w_mm) || 0, ah = Number(area && area.h_mm) || 0;
    renderer().then(({ renderSvg }) => {
      try {
        box.innerHTML = renderSvg(d.doc, aw > 0 && ah > 0 ? { w: aw, h: ah, shape: (area && area.clip) || 'rect' } : {}, { fonts: st.fonts, dir: d.lang === 'en' ? 'ltr' : 'rtl', prefix });
      } catch (e) { box.innerHTML = '<p class="help">الرسمة ماقدرتش تتعرض — التصميم محفوظ زي ما هو.</p>'; }
    });
  }

  /** «اللي هيتطبع»: the design itself, at the print's own aspect. */
  function drawing(d) {
    const box = document.createElement('div');
    box.className = 'dr-view';
    box.setAttribute('data-pt-draw', '1');
    const area = d.area_id ? areaOf(d, d.area_id) : null;
    const aw = Number(area && area.w_mm) || 0, ah = Number(area && area.h_mm) || 0; // the print's own millimetres (not `h`: that is the element helper)
    if (aw > 0 && ah > 0) box.style.setProperty('--dr-ar', aw + ' / ' + ah);
    svgInto(box, d, area, 'dr' + (d.no || ''));
    const note = h('div', { class: 'dr-view-cap' }, aw > 0 ? 'زي ما هيتطبع · ' + aw + '×' + ah + ' سم' : 'زي ما هيتطبع');
    return h('div', { class: 'dr-view-wrap' }, box, note);
  }

  /**
   * §5's «كل أوجه المنتج» (the owner, 28 Dec): every place the product prints on, at its own shape and size, and the one this design sits
   * on carries the design itself and a tag — so a reviewer knows which side he is looking at before he approves it.
   */
  function faces(d) {
    const list = (st.byProduct && st.byProduct.get(String(d.design_product_id))) || [];
    if (!list.length) return null;
    const own = String(d.area_id || '');
    const cards = list.slice().sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0)).map((a) => {
      const aw = Number(a.w_mm) || 0, ah = Number(a.h_mm) || 0;
      const isOwn = !!own && String(a.id) === own;
      const box = h('div', { class: 'dr-face-box', 'data-face-box': String(a.id) });
      if (aw > 0 && ah > 0) box.style.setProperty('aspect-ratio', aw + ' / ' + ah);
      if (isOwn) svgInto(box, d, a, 'df' + (d.no || ''));
      else box.appendChild(h('span', { class: 'dr-face-name' }, a.name_ar || a.name_en || a.side || ''));
      const name = a.name_ar || a.name_en || a.side || 'الوش';
      const cap = h('div', { class: 'dr-face-cap' }, h('b', {}, name), aw > 0 && ah > 0 ? ' · ' + aw + '×' + ah + ' سم' : '', isOwn ? h('span', { class: 'dr-face-tag' }, 'التصميم هنا') : null);
      return h('div', { class: 'dr-face', 'data-face': String(a.id), 'data-own': isOwn ? '1' : '0' }, box, cap);
    });
    return h('div', { class: 'dr-faces', 'data-faces': String(cards.length) }, ...cards);
  }

  /** §5's «الملاحظات اللي العميل شافها وكمّل»: the sentences the customer read and went past, in the design's own language. */
  function notesBox(d) {
    const list = Array.isArray(d.notes) ? d.notes : [];
    const lang = d.lang === 'en' ? 'en' : 'ar';
    const wrap = h('div', { class: 'dr-notes', 'data-notes': String(list.length) }, h('h3', {}, 'الملاحظات اللي العميل شافها وكمّل'));
    if (!list.length) { wrap.appendChild(h('p', { class: 'help' }, 'مفيش ملاحظات — العميل كمّل من غير تحذيرات.')); return wrap; }
    const rows = list.map((n) => {
      const k = n && n.k ? String(n.k) : 'note';
      const lv = n && n.level === 'error' ? 'error' : 'warning';
      return h('div', { class: 'dr-note', 'data-note': k, 'data-lv': lv },
        h('span', { class: 'lv' }, lv === 'error' ? 'لازم يتصلح' : 'تحذير'),
        h('span', { class: 'txt' }, ''));
    });
    rows.forEach((r) => wrap.appendChild(r));
    notesModule().then(({ NOTE_TEXT }) => {
      const table = NOTE_TEXT[lang] || NOTE_TEXT.ar || {};
      rows.forEach((r) => { const t = table[r.getAttribute('data-note')] || ''; const span = r.querySelector('.txt'); if (span) span.textContent = t; });
    });
    return wrap;
  }

  /** §5's «الأوردر والعميل والمبتكر», labelled — the rules are design-review.js's factsOf. */
  function facts(d) {
    const f = R() && R().factsOf ? R().factsOf(d) : [];
    if (!f.length) return null;
    return h('div', { class: 'dr-facts' }, ...f.map((x) => h('div', { 'data-fact': x.key }, h('span', {}, x.label), h('b', {}, x.value))));
  }

  function popup() {
    if (!st.open) return null;
    const d = st.open;
    const acts = R() ? R().actionsFor(d, { email: d.email || '', whatsapp: true, emailChannel: true }) : [];
    const list = R() ? R().LISTS.filter((l) => l.status === d.status)[0] : null;
    const card = h('div', { class: 'dr-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'تصميم D-' + (d.no || '') },
      h('h2', {}, 'D-' + (d.no || '') + (d.product ? ' · ' + d.product : '')),
      facts(d),
      h('div', { class: 'meta' }, [list ? list.ar : d.status].filter(Boolean).join(' · ')),
      faces(d),
      drawing(d),
      notesBox(d),
      h('div', { class: 'dr-acts' },
        ...acts.map((a) => h('button', { type: 'button', class: 'btn s', 'data-do': a.key, onClick: () => act(a.key, d) }, a.ar)),
        h('button', { type: 'button', class: 'btn dr-close', onClick: () => { st.open = null; window.IBPages.render('design-review'); } }, 'إغلاق')));
    return h('div', { class: 'dr-pop', onClick: (e) => { if (e.target && e.target.classList && e.target.classList.contains('dr-pop')) { st.open = null; window.IBPages.render('design-review'); } } }, card);
  }

  // The six actions are P7's own flow (a message, a channel, a print file): from here each one is handed out as an event with the design
  // it belongs to, so the flow's own screens can answer it without this page growing a second copy of them.
  function act(key, design) {
    window.dispatchEvent(new CustomEvent('ib:design-act', { detail: { act: key, design } }));
    st.open = null;
    window.IBPages.render('design-review');
  }

  function openDesign(id) {
    const row = st.rows.find((r) => String(r.id) === String(id));
    if (!row) return;
    st.open = row;
    window.IBPages.render('design-review');
  }

  function view() {
    styleOnce();
    if (!st.ready) { load(); return [h('p', { class: 'empty' }, 'بنحمّل التصميمات…')]; }
    const groups = R() ? R().groups(st.rows, new Date().toISOString()) : { review: [], customer: [], ready: [], printed: [] };
    const shown = st.q ? R().search(groups, st.q) : groups;
    const total = R() ? R().queue(st.rows, new Date().toISOString()).length : 0;
    const head = h('div', { class: 'dr-head' },
      h('h1', { style: 'margin:0;font-size:20px' }, 'تصميمات العملاء'),
      h('button', { type: 'button', class: 'btn', 'data-start-review': '1', onClick: () => { const s = R().startReview(st.rows, new Date().toISOString()); st.session = s; if (s.ids.length) openDesign(s.ids[0]); } }, 'ابدأ المراجعة (' + total + ')'),
      h('div', { class: 'dr-search' }, h('input', { type: 'search', placeholder: 'رقم أوردر أو تصميم أو عميل أو منتج', value: st.q, onInput: (e) => { st.q = e.target.value; window.IBPages.render('design-review'); } })));
    const lists = h('div', {});
    lists.innerHTML = listsHtml(shown);
    lists.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      openDesign(b.getAttribute('data-design'));
    });
    return [head, lists, popup()].filter(Boolean);
  }

  const route = (hs) => /^design-review(?:$|[-/])/.test(String(hs || ''));
  window.IBPages.register('design-review', { title: 'تصميمات العملاء', hash: route, defaultHash: () => 'design-review', view, api: { st, load, open: openDesign } });
  // the order's popup hands a design over: the row's button in block 29, and anything else that knows a design's id
  // It comes from the order's popup (block 29) while the orders page is the one on the screen, so the hand-off is two steps: the page
  // becomes this one, then the design's popup opens on top of its lists. Backing out of the popup leaves the lists, and the order's own
  // popup is still where it was — nothing about the order is changed by looking at its design.
  function openFromOrder(id, tries) {
    if (window.IBPages.current !== 'design-review') {
      if (!tries) location.hash = 'design-review';
      if ((tries || 0) < 60) { setTimeout(() => openFromOrder(id, (tries || 0) + 1), 25); return; }
    }
    if (!st.ready) load().then(() => openDesign(id));
    else openDesign(id);
  }
  window.addEventListener('ib:design-open', (e) => {
    const id = e && e.detail && e.detail.id;
    if (!id) return;
    openFromOrder(id, 0);
  });
})();
