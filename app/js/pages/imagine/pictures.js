/* «تخيّل مع ابتكر» — the panel's «الصور والتكلفة» (decisions 33, 36 and 37 in docs/superpowers/plans/2026-12-23-imagine.md). Runs after
   buttons-page.js on app/imagine-admin.html, on the page's own globals and IBImagineAdmin (panel.js).
   Two tools and what they cost: the one that makes the designs' pictures (settings «imagine».ai — any editor), and the one that makes a
   shopper's own picture (shop_ai · room_week · shop_each — the admin's): only a tool that answers in the call itself, so his photo is kept
   nowhere. Which tools are linked and what a picture costs = the system's own answers (IBImages.tools / prices — ai-images image_tools and
   model_prices); nothing is linked here and no key is seen. The draft lives here until «احفظ». */
(function () {
  'use strict';
  const A = window.IBImagineAdmin, IT = window.IBImageTools; const $ = (id) => document.getElementById(id); const put = panelPut;
  const SHOP = ['cloudflare', 'gemini', 'openai']; // the server's own three (imagine_settings_set — shop_ai), the free one first
  const WEEK = 100, EACH = 4; // what a week starts with when the shoppers' pictures are opened (صفوت 24 ديسمبر), and the server's own for one visitor
  const DAY = 3; // … three hours' worth in a day at most (SHOP_DAY in _shared/imagine-room.js — tests/functions/imagine-shop.test.mjs compares the two)
  // the free tool's share of a day in pictures, by its own rates (10,000 neurons: 104 a picture and 21 for each megapixel sent with it): his
  // room and three pieces … his room and one piece
  const FREE = [40, 60];
  let d = null; let busy = false; let bad = false; // d = the draft { ai, shop, week, each } · bad = the server did not say which tools are linked

  const pick = (x) => (x && x.tool ? { tool: x.tool, model: x.model || null } : null);
  const nowOf = () => { const c = A.cfg(); return { ai: pick(c.ai), shop: pick(c.shop_ai), week: Number(c.room_week) || 0, each: Number(c.shop_each) || EACH }; };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const dirty = () => !!d && !same(d, nowOf());
  const usd = (n) => { const v = Math.round(n * 1000) / 1000; return `<span class="num" dir="ltr">$${Number.isInteger(v) ? v : v < 0.1 ? v.toFixed(3).replace(/0+$/, '') : v.toFixed(2)}</span>`; };

  const stateOf = A.toolWhy; // linked, out of credits, paused or not linked — in a word
  const usable = (id) => !A.toolsNow() || A.toolsNow().linked.includes(id);
  const free = (id) => (IT.tool(id) || {}).unit === 'free'; // no price: a share of the account's own every day (decision 37)
  const modelsOf = (id) => IT.modelsOf(id).filter((m) => m.refs > 0); // a picture is made from the pieces' own photos: a model that takes them
  // one picture's price: { n, unit } as the tool says it, or null while it is not known
  function priceOf(tool, m) { if (!m) return null; if (free(tool)) return { n: 0, unit: 'free' }; if (m.usd != null) return { n: m.usd, unit: 'usd' }; if (tool === 'magnific_api') return m.credits ? { n: m.credits, unit: 'credits' } : null; const p = window.IBImages && IBImages.priceOf(tool, 'image', m.id); return p && !p.none ? { n: p.amount, unit: p.unit, upto: p.upto } : null; }
  const priceText = (p) => (!p ? '' : p.unit === 'free' ? 'مجاني' : (p.upto ? 'لحد ' : '') + (p.unit === 'usd' ? '$' + (Math.round(p.n * 1000) / 1000) : nf(Math.ceil(p.n)) + ' كريدت'));
  const news = (tool, id) => (((A.toolsNow() || {}).news || {})[tool] || []).includes(id);

  const toolSelect = (id, list, cur, first) => { const l = [...list].sort((a, b) => Number(usable(b)) - Number(usable(a))); return `<select class="inp" id="${id}">${first}${l.map((t) => { const s = stateOf(t); return `<option value="${t}" ${cur === t ? 'selected' : ''} ${usable(t) || cur === t ? '' : 'disabled'}>${esc(IT.tool(t).name)}${s ? ' — ' + s : ''}</option>`; }).join('')}</select>`; };
  function modelSelect(id, x) {
    // Safwat 27 Dec: every model of the tool — the ones that take no photo of the pieces shown disabled with why, never hidden
    const all = IT.modelsOf(x.tool), l = modelsOf(x.tool), gone = x.model && !all.some((m) => m.id === x.model);
    return `<select class="inp" id="${id}">${gone ? `<option value="${esc(x.model)}" selected>${esc(x.model)} — مابقاش موجود</option>` : ''}${all.map((m) => { const ok = l.includes(m); const p = priceText(priceOf(x.tool, m)); return `<option value="${esc(m.id)}" ${x.model === m.id ? 'selected' : ''} ${ok ? '' : 'disabled'}>${esc(m.name)}${ok ? (p ? ' — ' + p : '') + (news(x.tool, m.id) ? ' — جديد' : '') : ' — مابياخدش صور مرجعية'}</option>`; }).join('')}</select>`;
  }
  // a tool that is not linked: where its key goes (the system's own page — never here)
  function trouble(tool) {
    const s = tool && stateOf(tool); if (!s) return ''; const name = esc(IT.tool(tool).short);
    return `<div class="callout">${ic('info')}<span>${s === 'مش مربوطة' ? `<b>${name}</b> لسه مش مربوطة — ${A.isAdmin() ? 'حط مفتاحها في' : 'الأدمن بيربطها من'} <a href="index.html#settings-integrations" target="_top">«الربط بالمنصات»</a> وارجع هنا.${tool === 'gemini' && A.isAdmin() ? ' المفتاح بيتعمل من <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>، ولازم يبقى عليه فوترة: صور Gemini مالهاش باقة مجانية.' : ''}` : s === 'موقوفة مؤقتًا' ? `<b>${name}</b> موقوفة مؤقتًا من «الربط بالمنصات».` : free(tool) ? `نصيب <b>${name}</b> المجاني النهارده خلص — الصور بترجع لوحدها الساعة ${IBImages.dayBack()}.` : `رصيد <b>${name}</b> خلص — اشحنه والصور ترجع.`}</span></div>`;
  }
  // none of the shoppers' tools works: one that is only paused is said; else where a key goes — the free one, and where Gemini's is made
  function noTool() {
    const paused = SHOP.find((t) => stateOf(t) === 'موقوفة مؤقتًا'); if (paused) return trouble(paused);
    return `<div class="callout">${ic('info')}<span>ولا أداة من دول مربوطة لسه — حط مفتاح واحدة منهم في <a href="index.html#settings-integrations" target="_top">«الربط بالمنصات»</a> وارجع هنا. <b>Cloudflare</b> مجانية بنصيب كل يوم. و<b>Gemini</b> مفتاحها بيتعمل من <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>، ولازم يبقى عليه فوترة: صورها مالهاش باقة مجانية.</span></div>`;
  }
  function teamCard() {
    const x = d.ai, m = x && modelsOf(x.tool).find((y) => y.id === x.model), p = m && priceOf(x.tool, m);
    return `<div class="h2">${ic('image', 's')}صور التصميمات</div><p class="small muted">الأداة اللي بتعمل صورة الأوضة من صور القطع نفسها لما تدوس «ولّد الصورة» في أي تصميم.</p>
      <div class="field"><label for="px-tool">الأداة</label>${toolSelect('px-tool', IT.TOOLS.filter((t) => t.id !== 'space').map((t) => t.id), x && x.tool, x ? '' : '<option value="" selected>اختار الأداة…</option>')}</div>
      ${x ? `<div class="field"><label for="px-model">الموديل</label>${modelSelect('px-model', x)}</div>${trouble(x.tool)}<p class="small">${p && p.unit === 'free' ? `الصورة <b>مجانية</b> من نصيب ${esc(IT.tool(x.tool).short)} كل يوم.` : p ? `الصورة بـ <b>${p.unit === 'usd' ? usd(p.n) : nf(Math.ceil(p.n)) + ' كريدت'}</b> تقريبًا.` : ''} السعر بالظبط بيظهر على الزرار قبل كل صورة.</p>` : ''}`;
  }
  function shopCard() {
    const adm = A.isAdmin(), x = d.shop, off = adm ? '' : 'disabled', m = x && modelsOf(x.tool).find((y) => y.id === x.model), p = m && priceOf(x.tool, m), used = Number(A.cfg().room_used) || 0, now = A.shop();
    return `<div class="row between"><div class="h2">${ic('pin', 's')}صور أوض العملاء</div><span class="tag ${now.on ? 'b-ok' : now.why ? 'b-warn' : ''}">${now.on ? 'شغّالة' : now.why ? esc(now.why) : 'مقفولة'}</span></div><p class="small muted">بتتعمل لما العميل يجرّب قطعة في صورة أوضته، أو يفرّشها بتصميم «ابني أوضتك».</p>
      <fieldset class="form px-f" ${off}><div class="field"><label for="px-shop">الأداة</label>${toolSelect('px-shop', SHOP, x && x.tool, `<option value="" ${x ? '' : 'selected'}>مقفولة — من غير صور للعملاء</option>`)}</div>
      ${!x && adm && A.toolsNow() && !SHOP.some(usable) ? noTool() : ''}
      ${x ? `<div class="field"><label for="px-smodel">الموديل</label>${modelSelect('px-smodel', x)}</div>${m && m.refs < 6 ? `<p class="xs muted" id="px-refs">الموديل ده بياخد ${nf(m.refs)} صور في المرة: صورة الأوضة و${nf(m.refs - 1)} قطع بالكتير — التصميم الأكبر بتظهر فيه القطع الأساسية بس.</p>` : ''}${trouble(x.tool)}
        <div class="two"><div class="field"><label for="px-week">صور في الأسبوع لكل العملاء</label><input class="inp ltr num" id="px-week" type="number" inputmode="numeric" min="0" max="10000" step="10" value="${d.week}"></div><div class="field"><label for="px-each">لكل عميل في الساعة</label><input class="inp ltr num" id="px-each" type="number" inputmode="numeric" min="1" max="20" value="${d.each}"></div></div>` : ''}</fieldset>
      ${x ? `<div class="px-sum"><div class="row between"><span class="small">أقصى تكلفة في الأسبوع</span><b id="px-cost">${p && p.unit === 'usd' ? usd(p.n * d.week) : p && p.unit === 'free' ? 'مجاني' : '—'}</b></div><div class="row between"><span class="small">اتعمل الأسبوع ده</span><b class="num">${nf(used)} من ${nf(d.week)}</b></div><span class="progress" aria-hidden="true"><i class="${used >= d.week ? 'full' : ''}" style="width:${Math.min(100, Math.round(used / Math.max(1, d.week) * 100))}%"></i></span><p class="xs muted">الأسبوع بيبدأ يوم الاتنين. لما العدد يخلص الزرار بيختفي لحد الأسبوع اللي بعده. والعميل الواحد ليه ${nf(d.each * DAY)} في اليوم بالكتير، عشان مايخلّصش صور الأسبوع على غيره.</p>${free(x.tool) ? `<p class="xs muted" id="px-free">ونصيب ${esc(IT.tool(x.tool).short)} المجاني بيتجدد كل يوم الساعة ${IBImages.dayBack()}: من ${nf(FREE[0])} لـ ${nf(FREE[1])} صورة تقريبًا، ومنه صور التصميمات لو بتتعمل بيها. لو خلص الزرار بيختفي ويرجع لوحده. ولو الحساب على باقة Workers Paid مابيقفش، والزيادة بتتحسب عليه.</p>` : ''}</div>` : ''}
      <p class="xs muted px-pr">${ic('info', 's')}<span>صورة العميل بتروح للأداة وترجع في نفس اللحظة وبتتمسح — مابتتحفظش عندنا. عشان كده الاختيار من الأدوات دي بس.</span></p>${adm ? '' : '<p class="small muted">دي للأدمن بس — إنت بتشوفها هنا.</p>'}`;
  }

  function adminPictures() {
    if (!d) d = nowOf();
    if (!$('px')) {
      adminShell('admin-ai', panelHead('الصور والتكلفة', 'أداة لصور التصميمات، وأداة لصور أوض العملاء بعدد في الأسبوع إنت بتحدده.') + '<div id="pxErr" role="status"></div><div class="cols even" id="px"><section class="box form" id="pxTeam"></section><section class="box form" id="pxShop"></section></div><div class="hs-bar" id="pxBar" role="status" hidden></div>');
      read();
    }
    paint();
  }
  function paint() {
    if (!$('px')) return; panelKeep(() => { put($('pxErr'), bad ? `<div class="callout">${ic('info')}<span>مقدرناش نقرا الأدوات المربوطة دلوقتي.</span><button class="btn btn-line btn-s" type="button" id="pxAgain">جرّب تاني</button></div>` : ''); put($('pxTeam'), teamCard()); put($('pxShop'), shopCard()); });
    const b = $('pxBar'); b.hidden = !dirty() && !busy; put(b, `<span>${busy ? 'بنحفظ…' : 'تغييرات لسه ماتحفظتش'}</span><span class="row"><button class="btn hs-un" type="button" id="pxUndo" ${busy ? 'disabled' : ''}>ارجع للمحفوظ</button><button class="btn btn-gold" type="button" id="pxSave" ${busy ? 'disabled' : ''}>${ic('check')}احفظ</button></span>`);
  }
  // what is linked, and the prices of the tool in hand (asked of the tool itself — a read, nothing is spent)
  async function read() { bad = !(await A.tools()); paint(); prices(); }
  async function prices() { const t = d && d.ai && d.ai.tool; if (!window.IBImages || !(t === 'magnific' || t === 'higgsfield') || !usable(t)) return; await IBImages.prices(t, 'image', () => paint()); paint(); }

  async function save() {
    const was = nowOf(), p = {}; if (!same(d.ai, was.ai)) p.ai = d.ai;
    if (A.isAdmin()) { if (!same(d.shop, was.shop)) p.shop_ai = d.shop; if (d.week !== was.week) p.room_week = d.week; if (d.each !== was.each) p.shop_each = d.each; }
    if (!Object.keys(p).length) return true; busy = true; paint(); const x = await A.cfgSave(p); busy = false;
    if (x.ok) d = nowOf(); paint(); toast(x.ok ? 'اتحفظ' : x.message || 'ماتحفظش — جرّب تاني.', x.ok ? 0 : 6000); return !!x.ok;
  }
  panelGuard({ on: () => route() === 'admin-ai' && dirty(), text: 'الأدوات والأعداد القديمة لسه هي اللي شغّالة.', save, drop: () => { d = null; } });

  document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('button'); if (!t || !d || route() !== 'admin-ai') return; if (t.id === 'pxSave') save(); else if (t.id === 'pxUndo') { d = nowOf(); paint(); prices(); toast('رجعت لآخر حاجة محفوظة'); } else if (t.id === 'pxAgain') { t.disabled = true; read(); } });
  document.addEventListener('change', (e) => {
    const t = e.target; if (!d || route() !== 'admin-ai') return; const first = (tool) => { const l = modelsOf(tool); return (tool === 'gemini' ? [...l].sort((a, b) => a.usd - b.usd) : l)[0]; };
    if (t.id === 'px-tool' && t.value) { const m = IT.modelFor(t.value, 'ref') || first(t.value); d.ai = { tool: t.value, model: m ? m.id : null }; prices(); } else if (t.id === 'px-model') d.ai = { ...d.ai, model: t.value };
    else if (t.id === 'px-shop') { const m = t.value && first(t.value); d.shop = t.value ? { tool: t.value, model: m ? m.id : null } : null; if (d.shop && !d.week) d.week = WEEK; if (!d.shop) d.week = 0; } else if (t.id === 'px-smodel') d.shop = { ...d.shop, model: t.value };
    else if (t.id === 'px-week') d.week = Math.max(0, Math.min(10000, Math.round(Number(t.value)) || 0)); else if (t.id === 'px-each') d.each = Math.max(1, Math.min(20, Math.round(Number(t.value)) || EACH)); else return;
    paint();
  });
  window.addEventListener('hashchange', () => { if (route() !== 'admin-ai' && d && !dirty()) d = null; });
  window.addEventListener('beforeunload', (e) => { if (route() !== 'admin-ai' && dirty()) { e.preventDefault(); e.returnValue = ''; } });

  window.adminPictures = adminPictures;
})();
