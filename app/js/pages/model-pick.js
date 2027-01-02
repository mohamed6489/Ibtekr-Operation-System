/* IBModelPick — one picker «المنصة ← الموديل ← السعر» for every page that makes an image with the AI
   (docs/superpowers/plans/2026-12-23-ai-models-live.md decisions 1, 2, 3, 5, 8 — Safwat 23 Dec: «خليني اختار الموقع و الاداة مش الاداة
   بس … الموديل اللي بيبان هنا مش كلهم … و الكريديت اللي هياخدها الموديل فعلا مش مكتوب»). Not a block.
     IBModelPick.image({ id, size, refs, needRefs, every, value, onChange })  → { el, value(), refresh(), ready(), why(), again(), check() }
       «المنصة»   every platform of the image catalog (IBImageTools.TOOLS — never the Space: it is made on Magnific's own site) with its
                  state: «مربوط» · «رصيده خلص» (Magnific API's last 402 — still picked: a recharge comes back with its next image) ·
                  «موقوف مؤقتًا» · «مش مربوط» (locked, its reason beside it); the usable first
       «الموديل»  the platform's models as the server read them today (IBImages.tools — the live lists set on the catalog), each with its
                  price from the platform itself under its name (IBImages.prices — «≈ 50 كريدت» · «$0.04» · «لحد $0.30» · «مالوش سعر»)
                  and «جديد» on a model first seen this week; a page sending reference photos (needRefs()) lists the models that take them
       the price  under them, this image's own price before «ولّد» (IBImages.price — the page's size and reference count); the server
                  prices it again before it spends
     The value is { tool, model } — the page sends it to IBImages.create / generate. The default (decision 8): the settings' products
     default (settings «ai».image_products) when usable, else the first linked platform and its first model.
     ids: #<id>-tool, #<id>-model; the price line [data-mp-price]; the box [data-mp="<id>"]. `value` = a saved pick (a batch's) taken
     first while its platform is usable; onChange(value, byMember) — byMember false for the default settled after the list came.
     IBModelPick.defaultImage(needRefs) → Promise<{ tool, model } | null>  the same default without a picker (the studio's chat)
     IBModelPick.pickLine(v)          → «على ‹المنصة› — ‹الموديل› ≈ ‹السعر› للصورة» from what is read already ('' when nothing is)
     IBModelPick.follow(runId, { frame, alive }) → an image the platform had not finished within its request, asked again every
                                      10 s (window.IB_FOLLOW_MS in a test) for a minute and a half → the final answer, or a pending one
     IBModelPick.maker({ mark, frame, alive, draw, close, said, change }) → one image made in a popup: its states, their words and buttons
     IBModelPick.priceWords(tool, model, price) / videoWords(tool, price) / newWord(news, tool, id) → the words beside a model in any
                                      menu (the campaign's, the settings') — an image's price, a second's, «— جديد» */
(function () {
  'use strict';
  const IT = () => window.IBImageTools; const IM = () => window.IBImages;
  const U = () => window.IBUI; const K = () => window.IBKit;
  const h = (...a) => window.IBUI.h(...a);
  const STATE_W = { on: 'مربوط', low: 'رصيده خلص', paused: 'موقوف مؤقتًا', off: 'مش مربوط', loading: 'بنقرا المنصات…' };
  const stateWord = (s, id) => (s === 'low' && IM() && IM().lowWord ? IM().lowWord(id) : STATE_W[s]); // the free one's share of the day is no credit
  const usd = (n) => { const v = Math.round((Number(n) || 0) * 1000) / 1000; const s = Number.isInteger(v) ? String(v) : v < 0.1 ? v.toFixed(3).replace(/0+$/, '') : v.toFixed(2); return '\u2066$' + s + '\u2069'; };
  const n0 = (n) => { const k = K(); return k && k.n0 ? k.n0(n) : String(n); };
  // the price words of one model: the platform's own figure, Magnific API's our estimate, Higgsfield's reserve for a row it would not price
  function priceWords(tool, m, p) {
    const t = IT() && IT().tool(tool); if (!t) return '';
    if (t.unit === 'free') return 'من غير كريدت';
    if (tool === 'magnific_api') return m && m.credits ? '≈ ' + n0(m.credits) + ' كريدت (تقدير)' : '';
    if (tool === 'openai' || tool === 'gemini') return m && m.usd != null ? usd(m.usd) + ' للصورة' : '';
    if (!p) return '';
    if (p.none) return 'مالوش سعر';
    if (p.unit === 'usd') return (p.upto ? 'لحد ' : '') + usd(p.amount) + ' للصورة';
    return '≈ ' + n0(p.amount) + ' كريدت';
  }
  // a video model's price words: a second from the platform itself (model_prices — 720p, no sound: «من»); the Space has none
  function videoWords(tool, p) {
    const V = window.IBVideoTools; const t = V && V.tool(tool); if (t && t.unit === 'free') return 'من غير كريدت';
    if (!p) return ''; if (p.none) return 'مالوش سعر';
    return p.unit === 'usd' ? usd(p.amount) + ' للثانية' : '≈ ' + n0(p.amount) + ' كريدت للثانية';
  }
  // «— جديد» beside a model its platform's list first showed less than a week ago (decision 1 — the server's `news`)
  const newWord = (news, tool, id) => (news && Array.isArray(news[tool]) && news[tool].includes(id) ? ' — جديد' : '');
  function image(opts) {
    const o = opts || {}; const id = String(o.id || 'mp');
    const S = { r: null, err: null, tool: null, model: null, exact: null, asked: '', tick: 0, firstDone: false };
    if (o.value && typeof o.value === 'object' && typeof o.value.tool === 'string') { S.tool = o.value.tool; S.model = typeof o.value.model === 'string' ? o.value.model : null; S.firstDone = true; } // a saved pick first
    const box = h('div', { class: 'mpick', 'data-mp': id });
    const need = () => (typeof o.needRefs === 'function' ? !!o.needRefs() : !!o.needRefs);
    const refs = () => (typeof o.refs === 'function' ? Number(o.refs()) || 0 : Number(o.refs) || 0);
    const size = () => (typeof o.size === 'function' ? o.size() : o.size) || '1080x1080';
    const tools = () => ((IT() && IT().TOOLS) || []).filter((t) => t.id !== 'space');
    const stateOf = (t) => { const r = S.r; if (!r) return 'loading'; if ((r.linked || []).includes(t.id)) return (r.low || []).includes(t.id) ? 'low' : 'on'; if (r.paused && (r.paused[t.id] || r.paused[t.link])) return 'paused'; return 'off'; };
    const usable = (t) => { const s = stateOf(t); return s === 'on' || s === 'low'; };
    // o.every (B2b, 29 Dec): each of the page's photos is another thing that has to be in the image (a bundle's pieces) — a model that takes
    // fewer is locked with how many it takes, for the server hands a model its first photos only and a piece would be left out in silence
    const few = (m) => !!o.every && m.refs > 0 && m.refs < refs();
    const modelsOf = (tool) => { const L = (IT() && IT().modelsOf(tool)) || []; return need() ? L.filter((m) => m.refs > 0 && !few(m)) : L; };
    const news = (tool) => (S.r && S.r.news && Array.isArray(S.r.news[tool]) ? S.r.news[tool] : []);
    // the default (decision 8): the settings' products default when usable, else the first usable platform (one whose credits ran out
    // last — never the first pick while another works) and its first model
    // Magnific API's model the admin set in «إعدادات الصور» (IBImages.estModel — the old path's default) while the member has not chosen
    const apiDef = (L) => { const e = IM() && IM().estModel ? IM().estModel() : null; return e && L.some((m) => m.id === e) ? e : null; };
    function settle() {
      const L = tools(); const cur = L.find((t) => t.id === S.tool);
      if (cur && !S.firstDone && cur.id === 'magnific_api' && usable(cur)) { const e = apiDef(modelsOf(cur.id)); if (e) { S.model = e; return; } }
      if (cur && usable(cur) && modelsOf(cur.id).some((m) => m.id === S.model)) return;
      const d = S.r && S.r.pdef; // the server read it against the catalog (image_tools pdef)
      const dt = d && L.find((t) => t.id === d.tool);
      if (!S.firstDone && dt && stateOf(dt) === 'on' && modelsOf(dt.id).length) { S.tool = dt.id; S.model = modelsOf(dt.id).some((m) => m.id === d.model) ? d.model : modelsOf(dt.id)[0].id; return; }
      const first = L.find((t) => stateOf(t) === 'on' && modelsOf(t.id).length) || L.find((t) => usable(t) && modelsOf(t.id).length);
      if (first) { if (S.tool !== first.id || !modelsOf(first.id).some((m) => m.id === S.model)) { S.tool = first.id; S.model = (first.id === 'magnific_api' && apiDef(modelsOf(first.id))) || modelsOf(first.id)[0].id; } }
      else if (cur) { S.model = (modelsOf(cur.id)[0] || {}).id || null; }
    }
    const value = () => (S.tool && S.model ? { tool: S.tool, model: S.model } : null);
    const changed = () => { S.exact = null; S.asked = ''; draw(); exact(); if (typeof o.onChange === 'function') { try { o.onChange(value(), true); } catch (e) { /* the page's own */ } } };
    async function exact() {
      const v = value(); const I = IM(); if (!v || !I || !I.price) return;
      const t = IT().tool(v.tool); if (!t || !usable(t)) return;
      const key = v.tool + '|' + v.model + '|' + size() + '|' + refs();
      if (S.asked === key) return; S.asked = key; S.exact = { loading: true }; draw();
      const r = await I.price({ tool: v.tool, model: v.model, size: size(), refs: refs() });
      if (S.asked !== key) return;
      S.exact = r && r.ok ? r : { err: (I.why && I.why(r)) || (r && r.reason === 'model_gone' ? 'الموديل ده اتشال من المنصة — اختار موديل تاني' : 'مقدرتش أعرف السعر دلوقتي — بيتقال تاني لما تدوس «ولّد»') };
      draw();
    }
    function exactLine() {
      const v = value(); const e = S.exact; const t = v && IT().tool(v.tool);
      if (!v || !t) return 'اختار المنصة والموديل';
      if (t.unit === 'free') return 'من غير كريدت';
      if (!e || e.loading) return 'بنحسب السعر من ' + t.short + '…';
      if (e.err) return e.err;
      const amt = e.amount == null ? null : e.unit === 'usd' ? usd(e.amount) : n0(e.amount) + ' كريدت ' + t.short;
      if (amt == null) return 'السعر بيتقال لما تدوس «ولّد»';
      const cap = e.cap != null && e.used != null ? ' — الشهر ده ' + (e.unit === 'usd' ? usd(e.used) + ' من ' + usd(e.cap) : n0(e.used) + ' من ' + n0(e.cap)) : '';
      return 'السعر: ' + (e.upto ? 'لحد ' : '') + amt + (e.est ? ' (تقدير)' : '') + ' — صورة واحدة' + cap + (e.low ? ' · آخر طلب قال «رصيده خلص»' : '');
    }
    // the live test on the site (23 Dec): a menu of this picker open while the prices or this image's price land — the box drawn again
    // under the member's hand closed it. A redraw waits for the menu to close (the kit's trigger says aria-expanded) and comes the moment it does
    let held = null;
    const hold = () => {
      if (held || typeof MutationObserver !== 'function') return;
      held = new MutationObserver(() => { if (box.querySelector('[aria-expanded="true"]')) return; held.disconnect(); held = null; if (box.isConnected) draw(); });
      held.observe(box, { attributes: true, subtree: true, attributeFilter: ['aria-expanded'] });
    };
    function draw() {
      const u = U(); if (!u) return;
      if (box.querySelector('[aria-expanded="true"]')) { hold(); return; }
      if (!S.r) { box.replaceChildren(u.InlineNote({ children: S.err || STATE_W.loading })); return; }
      settle();
      const L = tools().map((t) => { const s = stateOf(t); return { value: t.id, label: t.name, icon: 'sparkle', locked: !(s === 'on' || s === 'low'), hint: stateWord(s, t.id) }; });
      L.sort((a, b) => Number(a.locked) - Number(b.locked));
      const nw = news(S.tool);
      // Safwat 27 Dec («فين باقي الموديلز»): every model of the platform — one that takes no reference photo while the page sends some
      // shows locked with why, never hidden
      const ms = S.tool ? ((IT() && IT().modelsOf(S.tool)) || []).map((m) => { const p = IM() && IM().priceOf ? IM().priceOf(S.tool, 'image', m.id) : null; const words = priceWords(S.tool, m, p);
        const noRef = need() && !(m.refs > 0); const noPrice = !!(p && p.none && S.tool === 'higgsfield' && !(p.upto));
        return { value: m.id, label: m.name + (nw.includes(m.id) ? ' — جديد' : ''), hint: noRef ? 'مابياخدش صور مرجعية' : few(m) ? 'بياخد ' + (m.refs === 1 ? 'صورة واحدة' : m.refs === 2 ? 'صورتين' : m.refs + ' صور') + ' بس' : [words, m.note].filter(Boolean).join(' · ') || null, locked: noRef || few(m) || noPrice }; }) : [];
      box.replaceChildren(
        u.Select({ id: id + '-tool', label: 'المنصة', value: S.tool || '', search: false, placeholder: 'مفيش منصة مربوطة', options: L, onChange: (v) => { if (v === S.tool) return; S.tool = v; S.model = (modelsOf(v)[0] || {}).id || null; S.firstDone = true; changed(); loadPrices(v); } }),
        ms.some((o) => !o.locked) ? u.Select({ id: id + '-model', label: 'الموديل', value: S.model || '', options: ms, onChange: (v) => { if (v === S.model) return; S.model = v; S.firstDone = true; changed(); } })
          : h('p', { class: 't-small help', style: 'margin:0' }, need() ? 'المنصة دي مالهاش موديل بياخد صورة مرجعية' : 'المنصة دي مالهاش موديلات دلوقتي'),
        h('p', { class: 't-small help mpick-price', 'data-mp-price': '', style: 'margin:0' }, exactLine()));
    }
    async function loadPrices(tool) {
      const I = IM(); if (!I || !I.prices || !(tool === 'magnific' || tool === 'higgsfield')) return;
      const t = IT().tool(tool); if (!t || !usable(t)) return;
      await I.prices(tool, 'image', () => { if (box.isConnected) draw(); });
      if (box.isConnected) draw();
    }
    async function refresh(fresh) {
      const I = IM(); if (!I || !I.tools) { S.err = 'الصور بالذكاء الاصطناعي مش متاحة هنا'; draw(); return; }
      const r = await I.tools(fresh ? { fresh: true } : undefined);
      if (r && r.ok) { S.r = r; S.err = null; } else if (!S.r) S.err = (r && r.reason === 'forbidden') ? 'الصلاحية دي مش عندك' : 'مقدرتش أقرا المنصات المربوطة — جرّب تاني';
      draw(); exact(); if (S.tool) loadPrices(S.tool);
      if (typeof o.onChange === 'function' && S.r) { try { o.onChange(value(), false); } catch (e) { /* the page's own */ } }
    }
    draw(); refresh();
    // decision 12 (the live test of 23 Dec): a generation refused for its platform's credits — «رصيده خلص» beside it now (IBImages
    // tells it: ib:images { low }); a picker off the page keeps the word for when it is shown again
    document.addEventListener('ib:images', (e) => {
      const t = e && e.detail && typeof e.detail.low === 'string' ? e.detail.low : null;
      if (!t || !S.r || (S.r.low || []).includes(t)) return;
      S.r = Object.assign({}, S.r, { low: (S.r.low || []).concat(t) }); if (box.isConnected) draw();
    });
    return {
      el: box, value, refresh,
      ready: () => !!S.r && !!value() && usable(IT().tool(S.tool) || {}),
      // why «ولّد» cannot go yet (null = it can)
      why: () => (!S.r ? 'بنقرا المنصات…' : !value() ? 'مفيش منصة مربوطة — الأدمن يربط واحدة من الإعدادات › الربط بالمنصات' : null),
      // the page's size or references changed: the exact price asked again (again — always; check — only when they did, the list
      // drawn again for a page whose reference photos come and go)
      again: () => { S.asked = ''; exact(); },
      check: () => { if (S.r) { draw(); exact(); } },
    };
  }
  // the default without a picker (decision 8): the products default when usable, else the first linked platform and its first model
  async function defaultImage(needRefs) {
    const I = IM(); const T = IT(); if (!I || !I.tools || !T) return null;
    const r = await I.tools(); if (!r || !r.ok) return null;
    const ok = (id) => (r.linked || []).includes(id) && !(r.low || []).includes(id);
    const models = (id) => { const L = T.modelsOf(id) || []; return needRefs ? L.filter((m) => m.refs > 0) : L; };
    const d = r.pdef; if (d && d.tool !== 'space' && T.tool(d.tool) && ok(d.tool) && models(d.tool).length) return { tool: d.tool, model: models(d.tool).some((m) => m.id === d.model) ? d.model : models(d.tool)[0].id };
    const t = T.TOOLS.find((x) => x.id !== 'space' && ok(x.id) && models(x.id).length); if (t) return { tool: t.id, model: models(t.id)[0].id };
    return null;
  }
  function pickLine(v) {
    const T = IT(); const I = IM(); if (!v || !T || !T.tool(v.tool)) return '';
    const t = T.tool(v.tool); const m = T.model(v.tool, v.model); const p = I && I.priceOf ? I.priceOf(v.tool, 'image', v.model) : null;
    const w = priceWords(v.tool, m, p);
    const per = w && !/للصورة|مالوش سعر|من غير كريدت/.test(w) ? ' للصورة' : '';
    return 'على ' + t.short + ' — ' + (m ? m.name : v.model) + (w ? ' · ' + w + per : '');
  }
  async function follow(runId, opts) {
    const o = opts || {}; const I = IM(); if (!I || !I.fetchRun) return { ok: false, reason: 'network' };
    const every = Number(window.IB_FOLLOW_MS) || 10000;
    for (let i = 0; i < 9; i++) {
      await new Promise((res) => setTimeout(res, every));
      if (typeof o.alive === 'function' && !o.alive()) return { ok: false, reason: 'gone' };
      const r = await I.fetchRun(runId, o.frame || null);
      if (!(r && r.ok && r.result === 'pending')) return r;
    }
    return { ok: true, result: 'pending', runId };
  }
  /* One image made in a popup — «صورة القسم», «صورة الطقم» (B2b, 29 Dec) and any after them: the run, a platform that had not finished
     within the request (asked again by itself, then «هات الصورة» by hand), a refusal, the cap, and a run that lands after the popup was
     closed. The popup keeps its own fields and its own draw(); the states, their words and their buttons are here once.
       maker({ mark, frame, alive, draw, close, said, change })
         mark     the popup's prefix: data-<mark>-wait · -prev · -fetch · -again · -use · -go
         frame    what a late image is cut to — the same as IBImages.create cuts this shape's own (null = the products' 7:8)
         said(r)  the popup's own words for a refusal, null = the words here · change: what to change after «رفض الطلب»
       → s { running, using, result: { blob, url }, err, wait } · run(req) · use(fn) (fn true = done, the popup closes) · fail(text) ·
         notes({ err }) and buttons({ go, use, can }) for the body and the footer · canClose() · stop() on the popup's close */
  const WHY = { forbidden: 'الصلاحية دي مش عندك', invalid: 'في قيمة مش مقبولة — راجع الوصف أو الصورة', ai_cap: 'سقف صور الذكاء الاصطناعي للشهر ده خلص — الأدمن يقدر يزوّده من «إعدادات الصور»',
    busy: 'الذكاء الاصطناعي مشغول دلوقتي — جرّب كمان شوية', not_configured: 'الذكاء الاصطناعي للصور مش متوصّل', ai_error: 'الذكاء الاصطناعي مارجّعش صورة سليمة — جرّب تاني', network: 'في مشكلة في الاتصال — جرّب تاني' };
  function maker(o) {
    const s = { running: false, using: false, result: null, err: '', wait: null }; const at = (x) => ({ ['data-' + o.mark + '-' + x]: '' });
    const free = (res) => { if (res) URL.revokeObjectURL(res.url); };
    const drop = () => { free(s.result); s.result = null; };
    // what happened is told under the popup's fields — below the fold on a phone: drawn, then brought into view
    let told = null;
    const show = () => { o.draw(); if (told && told.isConnected) told.scrollIntoView({ block: 'nearest' }); };
    const fail = (text) => { s.err = text; show(); };
    async function shown(r) {
      const I = IM();
      if (r && r.ok && r.result === 'ok' && r.paths.length) {
        const d = await I.download(r.bucket || I.TOOL_BUCKET, r.paths[0]);
        if (d.ok && d.blob) return { blob: d.blob, url: URL.createObjectURL(d.blob) };
        s.err = 'الصورة اتعملت بس ماقدرناش نجيبها — جرّب تاني'; return null;
      }
      s.err = !r || !r.ok ? ((o.said && r && o.said(r)) || I.why(r) || WHY[r && r.reason] || WHY.network) : r.result === 'refused' ? 'الذكاء الاصطناعي رفض الطلب ده — غيّر ' + o.change + ' وجرّب تاني' : WHY.ai_error;
      return null;
    }
    async function land(r) { const res = await shown(r); if (!o.alive()) { free(res); return; } s.result = res; show(); }
    // a request cut on its way is no answer: the image goes on at the platform and is paid for — the run is kept, «هات الصورة» asks again
    const cut = (r) => { if (!r || r.ok || r.reason !== 'network') return false; s.err = WHY.network; return true; };
    async function late(runId) {
      const w = { runId }; s.wait = w; show();
      const r = await follow(runId, { frame: o.frame, alive: () => s.wait === w && o.alive() });
      if (s.wait !== w || !o.alive()) return;
      if (cut(r) || (r.ok && r.result === 'pending')) { w.manual = true; show(); return; }
      s.wait = null; await land(r);
    }
    async function fetchNow() {
      const w = s.wait; if (!w || s.running) return; s.running = true; s.err = ''; show();
      const r = await IM().fetchRun(w.runId, o.frame || null); s.running = false;
      if (cut(r) || (r.ok && r.result === 'pending')) { show(); return; }
      s.wait = null; await land(r);
    }
    async function run(req) {
      if (s.running) return;
      s.running = true; s.err = ''; s.wait = null; drop(); show();
      const r = await IM().create(req); s.running = false;
      if (r.ok && r.result === 'pending' && r.runId) { if (o.alive()) late(r.runId); return; }
      await land(r);
    }
    async function use(fn) {
      if (s.using || !s.result) return; s.using = true; s.err = ''; show();
      let done = false; try { done = await fn(s.result); } finally { s.using = false; }
      if (done) o.close(); else if (o.alive()) show();
    }
    const notes = (n) => { const u = U(); const say = (text, kind, x) => { const el = u.InlineNote(Object.assign({ children: text }, kind ? { kind } : {})); if (x) el.setAttribute('data-' + o.mark + '-' + x, ''); return el; };
      const L = [s.running ? say(s.wait ? 'بنجيب الصورة…' : 'بنولّد الصورة… دي بتاخد دقيقة تقريبًا') : null,
        s.wait && !s.running ? say(s.wait.manual ? 'الصورة لسه بتتعمل على المنصة — دوس «هات الصورة» كمان شوية' : 'الصورة لسه بتتعمل على المنصة — بنجيبها أول ما تخلص…', null, 'wait') : null,
        s.err && !(n && n.err === false) ? say(s.err, 'error') : null,
        s.result ? h('div', { class: 'cat-ai-out' }, h('img', Object.assign({ src: s.result.url, alt: 'الصورة اللي اتولدت' }, at('prev')))) : null].filter(Boolean);
      told = L[L.length - 1] || null; return L; };
    const buttons = (b) => { const B = U().Button; const off = s.running || s.using;
      return [B({ label: 'إلغاء', onClick: () => { if (!off) o.close(); } }),
        s.wait && s.wait.manual ? B({ label: 'هات الصورة', disabled: off, attrs: at('fetch'), onClick: fetchNow }) : null,
        s.result ? B({ label: 'ولّد تاني', disabled: off || b.can === false, attrs: at('again'), onClick: b.go }) : null,
        s.result ? B({ type: 'primary', label: s.using ? 'بنحفظ الصورة…' : 'استخدم الصورة', disabled: off, attrs: at('use'), onClick: b.use })
          : B({ type: 'primary', icon: 'sparkle', label: s.running ? 'بنولّد…' : 'ولّد الصورة', disabled: off || !!s.wait || b.can === false, attrs: at('go'), onClick: b.go })].filter(Boolean); };
    return { s, run, use, fail, notes, buttons, stop: () => { drop(); s.wait = null; },
      canClose: () => { if (s.running || s.using) { window.IBKit.toast('استنى الصورة تخلص', ''); return false; } return true; } };
  }
  window.IBModelPick = { image, priceWords, videoWords, newWord, defaultImage, pickLine, follow, maker };
})();
