/* IBModelPick — one picker «المنصة ← الموديل ← السعر» for every page that makes an image with the AI
   (docs/superpowers/plans/2026-12-23-ai-models-live.md decisions 1, 2, 3, 5, 8 — Safwat 23 Dec: «خليني اختار الموقع و الاداة مش الاداة
   بس … الموديل اللي بيبان هنا مش كلهم … و الكريديت اللي هياخدها الموديل فعلا مش مكتوب»). Not a block.
     IBModelPick.image({ id, size, refs, needRefs, value, onChange })  → { el, value(), refresh(), ready(), why(), again(), check() }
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
     IBModelPick.priceWords(tool, model, price) / videoWords(tool, price) / newWord(news, tool, id) → the words beside a model in any
                                      menu (the campaign's, the settings') — an image's price, a second's, «— جديد» */
(function () {
  'use strict';
  const IT = () => window.IBImageTools; const IM = () => window.IBImages;
  const U = () => window.IBUI; const K = () => window.IBKit;
  const h = (...a) => window.IBUI.h(...a);
  const STATE_W = { on: 'مربوط', low: 'رصيده خلص', paused: 'موقوف مؤقتًا', off: 'مش مربوط', loading: 'بنقرا المنصات…' };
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
    const modelsOf = (tool) => { const L = (IT() && IT().modelsOf(tool)) || []; return need() ? L.filter((m) => m.refs > 0) : L; };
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
      const L = tools().map((t) => { const s = stateOf(t); return { value: t.id, label: t.name, icon: 'sparkle', locked: !(s === 'on' || s === 'low'), hint: STATE_W[s] }; });
      L.sort((a, b) => Number(a.locked) - Number(b.locked));
      const nw = news(S.tool);
      // Safwat 27 Dec («فين باقي الموديلز»): every model of the platform — one that takes no reference photo while the page sends some
      // shows locked with why, never hidden
      const ms = S.tool ? ((IT() && IT().modelsOf(S.tool)) || []).map((m) => { const p = IM() && IM().priceOf ? IM().priceOf(S.tool, 'image', m.id) : null; const words = priceWords(S.tool, m, p);
        const noRef = need() && !(m.refs > 0); const noPrice = !!(p && p.none && S.tool === 'higgsfield' && !(p.upto));
        return { value: m.id, label: m.name + (nw.includes(m.id) ? ' — جديد' : ''), hint: noRef ? 'مابياخدش صور مرجعية' : [words, m.note].filter(Boolean).join(' · ') || null, locked: noRef || noPrice }; }) : [];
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
  window.IBModelPick = { image, priceWords, videoWords, newWord, defaultImage, pickLine, follow };
})();
