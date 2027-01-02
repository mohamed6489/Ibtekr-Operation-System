/* «الصور» في «الإعدادات › الذكاء الاصطناعي › تعليمات الذكاء الاصطناعي» — the tab's first sub-tab «الأدوات والافتراضي» (was «أدوات الكامبين» — 2026-12-23 decision 11; phase ي2,
   docs/superpowers/plans/2026-12-06-campaign-media-pass.md decision 18; Safwat 6 Dec: «تاب الصور في الإعدادات: أيوه زي تاب الفيديو»).
   Not a block: block 17 draws it in one line. The cards, on real data:
     «الافتراضي للكامبينات الجديدة»  for the posts and for the carousels: the type → the tool (every catalog tool with its account's state;
                                    the ones that cannot make the type locked with why) → its model → its quality — saved in settings
                                    «ai».image_campaign (the admin; IBSettings.save keeps the row's other keys); the server says it to the
                                    campaigns (ai-images image_tools `def` — IBImageTools.defaultOf), so a new campaign starts with it
     «أدوات الصور»                   each catalog tool: its account's state, how it bills, its models by type, its month, «اختبار الربط» (a free
                                    read — settings-admin secret_test for Higgsfield / OpenAI / Gemini; the Magnific bridge's plan and credits —
                                    ai-images bridge_balance) with the last result, «اربطها» for one not linked
     IBImageSettings.view({ redraw, links })   the cards (links() = the settings' links with their last tests — block 17's)
     IBImageSettings.load(force)               the tools list again (a minute apart, at once after «ib:settings-links»)
     «سقف صور الكامبينات الشهري»       Magnific's credits and Higgsfield's dollars a month for the campaign images — their own (settings «ai»
                                    image_caps; the server reserves each image on it under its own key — ai-images IMG_CAP_KEY), so an
                                    image month never stops a video and the other way round; OpenAI and Gemini count on the AI budget
     «الافتراضي لصور المنتجات»       2026-12-23-ai-models-live.md decision 8: the platform and model the products pages start with (the
                                    category's image, the images tool, the studio) — the one picker (IBModelPick, never the Space) saved in
                                    settings «ai».image_products; the server reads it against the catalog for every member (image_tools pdef)
     2026-12-23-ai-models-live.md decisions 1–3: every model with its price from the platform itself and «جديد» (the menus and «الموديلات
     وأسعارها»), Magnific API's «رصيده خلص», and «حدّث القوايم» (the admin — the lists read again now: image_tools `fresh`)
   The cards save on their own (data-set-instant). */
(function () {
  'use strict';
  const ST = { r: null, at: 0, busy: false, err: null, d: null, dFor: null, test: {}, testing: {}, redraw: null };
  const I = () => window.IBImageTools;
  const SECRET_OF = { higgsfield: 'higgsfield', openai: 'openai', gemini: 'gemini', magnific_api: 'magnific_api' }; // decision 3: the API key's free probe too
  const BRIDGE = { space: true, magnific: true };
  const ERR = { unauthorized: 'المفتاح مرفوض', not_found: 'مش لاقي الحاجة دي على الحساب', rate: 'طلبات كتير — جرّب كمان شوية', provider: 'الخدمة مابتردّش دلوقتي',
    refused: 'الطلب اترفض', network: 'مفيش اتصال بالخدمة', timeout: 'الخدمة اتأخرت في الرد', not_linked: 'الحساب مش مربوط', busy: 'Magnific مشغول — جرّب كمان شوية',
    mcp_error: 'Magnific رجّع خطأ', ai_error: 'Magnific رجّع خطأ', not_configured: 'الربط مش متظبط على السيرفر', forbidden: 'للأدمن بس', untested: 'مالوش اختبار' };
  const KINDS = [['post', 'البوستات'], ['carousel', 'الكاروسيل']];
  let waitT = null;
  const redraw = () => {
    if (waitT) { clearTimeout(waitT); waitT = null; }
    if (!window.IBPages || window.IBPages.current !== 'settings' || !document.querySelector('[data-is-default], [data-prov="image"]')) return; // the providers' image block reads the summary too
    const a = document.activeElement; if (a && a.closest && a.closest('#pg-settings') && /^(INPUT|TEXTAREA)$/.test(a.tagName)) { waitT = setTimeout(redraw, 400); return; }
    if (typeof ST.redraw === 'function') ST.redraw(); else window.IBPages.render('settings');
  };
  let retryT = null;
  async function load(force, fresh) {
    const M = window.IBMarketing; if (!M || !M.imageTools || ST.busy) return null;
    if (!force && ST.at && Date.now() - ST.at < (ST.r ? 60000 : 30000)) return null;
    ST.busy = true; let r = null;
    try { r = await M.imageTools(fresh ? { fresh: true } : undefined); } catch (e) { r = { ok: false, message: 'مقدرتش أقرا الأدوات المربوطة' }; }
    ST.busy = false; ST.at = Date.now();
    if (r && r.ok) { ST.r = r; ST.err = null; } else ST.err = (r && r.message) || 'مقدرتش أقرا الأدوات المربوطة';
    if (!ST.r && !retryT && document.querySelector('[data-is-default]')) retryT = setTimeout(() => { retryT = null; load(true); }, 3000);
    redraw();
    return r;
  }
  document.addEventListener('ib:settings-links', () => { if (document.querySelector('[data-is-default]')) load(true); else ST.at = 0; });

  // «رصيده خلص» is a tool's own (decision 12 of 2026-12-23-ai-models-live.md: the account's credits — never the Space on the same link)
  const linkState = (link, id) => { const r = ST.r; if (!r) return 'loading'; if ((r.linked || []).includes(link)) return (r.low || []).includes(id || link) ? 'low' : 'on'; if (r.paused && r.paused[link]) return 'paused'; return 'off'; };
  const STATE_W = { on: 'مربوط', low: 'رصيده خلص', paused: 'موقوف مؤقتًا', off: 'مش مربوط', loading: 'بنقرا الربط…' };
  const stateWord = (s, id) => (s === 'low' && window.IBImages && window.IBImages.lowWord ? window.IBImages.lowWord(id) : STATE_W[s]); // the free one's share of the day is no credit
  const linkedNow = (s) => s === 'on' || s === 'low'; // decision 3: Magnific API whose last image said 402 is still picked
  // decisions 1 and 2: a model's price from the platform itself (IBImages.prices — asked a minute apart at most) and «جديد»
  const PRICED = {};
  function askPrices(tool) {
    const IM = window.IBImages; if (!IM || !IM.prices || !(tool === 'magnific' || tool === 'higgsfield')) return;
    if (Date.now() - (PRICED[tool] || 0) < 60000) return; PRICED[tool] = Date.now();
    IM.prices(tool, 'image', () => redraw()).then(() => redraw(), () => {});
  }
  const words = (tool, m) => { const MP = window.IBModelPick; const IM = window.IBImages; askPrices(tool); return MP && MP.priceWords ? MP.priceWords(tool, m, IM && IM.priceOf ? IM.priceOf(tool, 'image', m.id) : null) : ''; };
  const fresh = (tool, id) => (window.IBModelPick && window.IBModelPick.newWord && ST.r ? window.IBModelPick.newWord(ST.r.news, tool, id) : '');
  const billOf = (t) => (t.unit === 'free' ? 'من غير كريدت — بباقتك' : t.unit === 'usd' ? 'بالدولار' : 'بكريدت الحساب');
  const n0 = (n) => { const K = window.IBKit; return K && K.n0 ? K.n0(n) : String(n); };
  const usd = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return '\u2066$' + (Number.isInteger(v) ? String(v) : v.toFixed(2)) + '\u2069'; }; // isolated LTR («$2.40», not «2.40$» in the Arabic line)
  const fmtWhen = (iso) => { const d = new Date(iso); if (!iso || !Number.isFinite(d.getTime())) return '';
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    const K = window.IBKit; const W = window.IbtekrCampWiz; return (W && W.dayLabel ? W.dayLabel(day) : day) + ' ' + (K && K.t12 ? K.t12(hm) : hm); };
  function whyNot(t, type) {
    const s = linkState(t.link, t.id);
    if (s === 'loading') return 'بنقرا الربط…'; if (s === 'paused') return 'موقوف مؤقتًا'; if (s === 'off') return 'مش مربوط';
    if (!I().modelsFor(t.id, type).length) return 'مابتعملش النوع ده';
    return null;
  }
  const usable = (id, type) => { const t = I().tool(id); return !!t && !whyNot(t, type); };
  const firstFor = (type) => (ST.r ? I().SHOWN.find((id) => usable(id, type)) || null : null);
  const savedDef = (kind) => { const S = window.IBSettings; const ai = (S && S.section && S.section('ai')) || {}; return I().defaultOf(ai.image_campaign, kind); };
  function draft() {
    const key = JSON.stringify([savedDef('post'), savedDef('carousel')]) + '|' + (ST.r ? 1 : 0);
    if (!ST.d || ST.dFor !== key) {
      ST.d = {}; KINDS.forEach(([k]) => { const s = savedDef(k); const type = s ? s.type : I().typeIds(k)[0]; const tool = s ? s.tool : firstFor(type) || 'magnific';
        const md = I().modelFor(tool, type, s && s.model); ST.d[k] = { type, tool, model: md ? md.id : null, res: md ? I().resOf(tool, md.id, s ? s.res : '2k') : null }; });
      ST.dFor = key;
    }
    return ST.d;
  }
  const fix = (d) => { const md = I().modelFor(d.tool, d.type, d.model); d.model = md ? md.id : null; d.res = md ? I().resOf(d.tool, md.id, d.res || '2k') : null; };
  function kindRows(kind, d) {
    const U = window.IBUI; const { h } = U; const IT = I(); const ok = usable(d.tool, d.type);
    const tools = IT.SHOWN.map((id) => IT.tool(id)).map((t) => { const no = whyNot(t, d.type); return { value: t.id, label: t.name, icon: 'image', locked: !!no, hint: no || stateWord(linkState(t.link, t.id), t.id) }; }).sort((a, b) => Number(a.locked) - Number(b.locked));
    const md = ok ? IT.modelFor(d.tool, d.type, d.model) : null; const res = md ? md.res || [] : [];
    const kids = [U.Select({ id: 'is-' + kind + '-type', label: kind === 'carousel' ? 'نوع الكاروسيل' : 'نوع البوست', value: d.type, search: false, options: IT.TYPES[kind].map((x) => ({ value: x.id, label: x.name })),
        onChange: (v) => { d.type = v; if (!usable(d.tool, v)) d.tool = firstFor(v) || d.tool; fix(d); redraw(); } }),
      U.Select({ id: 'is-' + kind + '-tool', label: 'الأداة', value: ok ? d.tool : '', placeholder: 'مفيش أداة مربوطة بتعمل النوع ده', search: false, options: tools, onChange: (v) => { d.tool = v; d.model = null; fix(d); redraw(); } }),
      md ? U.Select({ id: 'is-' + kind + '-model', label: 'الموديل', value: md.id, options: IT.modelsOf(d.tool).map((x) => { const no = IT.whyNot(d.tool, x.id, d.type); return { value: x.id, label: x.name + fresh(d.tool, x.id), locked: !!no, hint: no || words(d.tool, x) || null }; }), onChange: (v) => { const no = IT.whyNot(d.tool, v, d.type); if (no) { window.IBKit.toast(no, 'info'); return; } d.model = v; fix(d); redraw(); } }) : null, // Safwat 27 Dec: every model, the unfit locked
      md && res.length > 1 ? U.Select({ id: 'is-' + kind + '-q', label: 'الجودة', value: d.res, search: false, options: res.map((x) => ({ value: x, label: x === '2k' ? '2k (الافتراضي)' : x })), onChange: (v) => { d.res = v; redraw(); } }) : null];
    return h('div', { class: 'is-kind', 'data-is-kind': kind, 'data-is-tool': ok ? d.tool : 'none' }, h('b', { class: 't-h6' }, KINDS.find((x) => x[0] === kind)[1]), h('div', { class: 'cw-fgrid vs-grid' }, ...kids.filter(Boolean)),
      md ? null : U.InlineNote({ kind: 'warning', children: 'مفيش أداة مربوطة بتعمل النوع ده — اختار نوع تاني أو اربط أداة من «الربط بالمنصات».' }));
  }
  function defaultCard() {
    const U = window.IBUI, K = window.IBKit; const { h, Button } = U; const S = window.IBSettings; const admin = !!(S && S.can && S.can().admin);
    const body = [];
    if (!ST.r) body.push(h('p', { class: 't-small help', 'data-is-def': 'loading', style: 'margin:0' }, ST.err || 'بنقرا الأدوات المربوطة…'));
    else { const d = draft(); KINDS.forEach(([k]) => body.push(kindRows(k, d[k])));
      const saved = { post: savedDef('post'), carousel: savedDef('carousel') };
      const same = KINDS.every(([k]) => saved[k] && JSON.stringify(saved[k]) === JSON.stringify(d[k]));
      body.push(h('p', { class: 't-small help', 'data-is-saved': !saved.post && !saved.carousel ? 'none' : same ? 'same' : 'changed', style: 'margin:0' },
        !saved.post && !saved.carousel ? 'لسه مااتحفظش افتراضي — الكامبين الجديدة بتبدأ بأول أداة مربوطة بتعمل النوع.' : same ? 'ده الافتراضي المحفوظ — الكامبين الجديدة بتبدأ بيه، والعضو يغيّره في الكامبين أو في أي قطعة.' : 'فيه تغيير لسه مااتحفظش.')); }
    const save = async () => {
      const d = ST.d || {}; const val = {};
      for (const [k, name] of KINDS) { const x = d[k]; if (!x || !usable(x.tool, x.type) || !x.model) { K.toast('«' + name + '»: اختار أداة مربوطة بتعمل النوع الأول', 'error'); return; }
        const v = I().defaultOf({ [k]: x }, k); if (!v) { K.toast('«' + name + '»: الافتراضي ده مش صالح — اختار تاني', 'error'); return; } val[k] = v; }
      const r = await S.save('ai', { image_campaign: val });
      if (!r.ok) { K.toast(r.reason === 'stale' ? 'حد تاني غيّر الإعدادات دي من شوية — اتحدّثت قدامك، جرّب تاني' : 'ماتحفظش الافتراضي — جرّب تاني', 'error'); return; }
      ST.d = null; K.toast('اتحفظ — الكامبين الجديدة هتبدأ بالأدوات دي', 'success'); redraw();
    };
    const c = K.Section('الافتراضي للكامبينات الجديدة', body, admin && ST.r ? [Button({ type: 'primary', label: 'حفظ', attrs: { 'data-is-save': '' }, onClick: save })] : null,
      { sub: 'نوع البوست والكاروسيل الأول، وبعدها الأداة والموديل والجودة — بتتحط أول ما حد يعمل كامبين، وهو يغيّرها لو عايز.', th: false, cols: false });
    c.setAttribute('data-is-default', ''); c.setAttribute('data-set-instant', '');
    return c;
  }
  function lastTest(t, links) { if (ST.test[t.id]) return ST.test[t.id]; if (BRIDGE[t.id]) return ST.test.bridge || null; const L = links && links[SECRET_OF[t.id]]; return L && L.test ? L.test : null; }
  async function runTest(t) {
    const S = window.IBSettings; const IM = window.IBImages; const K = window.IBKit;
    ST.testing[t.id] = true; redraw(); let res;
    try {
      if (BRIDGE[t.id]) {
        const r = IM && IM.bridgeBalance ? await IM.bridgeBalance() : { ok: false, reason: 'not_configured' };
        if (r.ok) { const p = r.plan || {}; const c = r.credits || {}; res = { ok: true, at: r.at || new Date().toISOString(), account: [p.name ? 'الباقة: ' + p.name : null, p.unlimited ? 'Unlimited شغّال (الـ Space من غير كريدت)' : 'Unlimited مش شغّال', c.available != null ? 'الكريدت المتاحة ' + n0(c.available) + (c.total != null ? ' من ' + n0(c.total) : '') : null].filter(Boolean).join(' · ') }; }
        else res = { ok: false, at: new Date().toISOString(), error: r.reason || 'mcp_error' };
        ST.test.bridge = res;
      } else {
        const r = await S.testSecret(SECRET_OF[t.id]);
        res = r.ok && r.test ? r.test : { ok: false, at: new Date().toISOString(), error: r.reason === 'missing' || r.status === 404 ? 'not_linked' : r.reason || 'network' };
      }
    } catch (e) { res = { ok: false, at: new Date().toISOString(), error: 'network' }; }
    ST.test[t.id] = res; ST.testing[t.id] = false;
    if (BRIDGE[t.id] && K && K.logEvent) K.logEvent('settings.integration.test', 'magnific · ' + (res.ok ? 'ok' : res.error || 'failed'));
    redraw();
  }
  function monthLine(t) {
    const c = ST.r && ST.r.caps ? ST.r.caps[t.id] : null;
    if (t.unit === 'free') return 'من غير كريدت — بيتعمل على الـ Space بباقتك';
    if (t.id === 'higgsfield') return (c ? 'صور الشهر ده: ' + usd(c.used) + (c.cap != null ? ' من سقف ' + usd(c.cap) : ' — من غير سقف') : 'سقفه بالدولار') + ' (سقف الصور لوحده)';
    if (t.id === 'magnific') return (c ? 'صور الشهر ده: ' + n0(c.used) + ' كريدت' + (c.cap != null ? ' من سقف ' + n0(c.cap) : ' — من غير سقف') : 'بكريدت الحساب') + ' (سقف الصور لوحده)';
    return 'بالدولار على سقف الـ AI الشهري';
  }
  function toolsCard(o) {
    const U = window.IBUI, K = window.IBKit; const { h, Button } = U; const IT = I(); const S = window.IBSettings; const admin = !!(S && S.can && S.can().admin);
    const links = o && typeof o.links === 'function' ? o.links() || {} : {};
    const openLinks = () => { const sp = window.IBPages.all().settings; if (sp && sp.api && sp.api.openIntegrations) sp.api.openIntegrations('ai'); };
    const chip = (link, id) => { const s = linkState(link, id); return h('span', { class: 'cw-lnk st-' + s, 'data-is-state': s }, h('i', { 'aria-hidden': 'true' }), stateWord(s, id || link)); };
    const rows = IT.SHOWN.map((id) => IT.tool(id)).map((t) => { const s = linkState(t.link, t.id);
      const types = KINDS.flatMap(([k]) => IT.TYPES[k].map((x) => [x.name, IT.modelsFor(t.id, x.id).length])).filter(([, n]) => n > 0).map(([l, n]) => l + ' ' + n0(n));
      const x = linkedNow(s) ? lastTest(t, links) : null;
      const nNew = ST.r && ST.r.news && Array.isArray(ST.r.news[t.id]) ? IT.modelsOf(t.id).filter((m) => ST.r.news[t.id].includes(m.id)).length : 0;
      const src = t.id === 'higgsfield' ? (IT.live(t.id) ? ' (من كتالوج Higgsfield النهارده)' : ' (المكتوبة عندنا لحد ما كتالوج Higgsfield يتقري)') : t.live ? (IT.live(t.id) ? ' (من Magnific نفسه)' : ' (الأساسية لحد ما تتقري من Magnific)') : t.id === 'magnific_api' ? ' (ثابتة — سعرها تقدير)' : '';
      return h('div', { class: 'vs-tool', 'data-is-tool': t.id },
        h('div', { class: 'vs-tool-h' }, h('b', null, t.name), chip(t.link, t.id)),
        h('div', { class: 'vs-tool-m t-small' }, billOf(t) + ' · ' + n0(IT.modelsOf(t.id).length) + ' موديل' + src + (nNew ? ' · ' : ''), nNew ? h('b', { class: 'ok', 'data-is-new': t.id }, n0(nNew) + ' جديد') : null),
        h('div', { class: 'vs-tool-l t-small help' }, types.join(' · ')),
        h('div', { class: 'vs-tool-c t-small help' }, monthLine(t)),
        h('div', { class: 'vs-tool-a' }, linkedNow(s) ? Button({ size: 'sm', label: ST.testing[t.id] ? 'بنختبر…' : 'اختبار الربط', disabled: !!ST.testing[t.id] || !admin, attrs: { 'data-is-test': t.id }, onClick: () => runTest(t) })
          : admin && s !== 'loading' ? Button({ size: 'sm', type: 'text', label: s === 'paused' ? 'افتح الربط' : 'اربطها', attrs: { 'data-is-link': t.id }, onClick: openLinks }) : null,
          t.unit === 'free' ? null : Button({ size: 'sm', type: 'text', label: 'الموديلات وأسعارها', attrs: { 'data-is-models': t.id }, onClick: () => modelsPopup(t) })),
        x ? h('p', { class: 'vs-test t-small ' + (x.ok ? 'ok' : 'bad'), 'data-is-result': t.id + ':' + (x.ok ? 'ok' : x.error || 'failed') }, h('b', null, x.ok ? '✓ الربط شغّال' : '✗ ' + (ERR[x.error] || 'الاختبار فشل')), x.ok && x.account ? ' — ' + x.account : '', fmtWhen(x.at) ? h('span', { class: 'help' }, ' · ' + fmtWhen(x.at)) : null) : null); });
    // decision 1: the lists read again now (the admin) — Magnific's account list and Higgsfield's catalog, not the day's kept ones
    const again = async () => { ST.fresh = true; redraw(); const r = await load(true, true); ST.fresh = false;
      if (!r || !r.ok) { K.toast((r && r.message) || 'مقدرتش أقرا القوايم دلوقتي — جرّب كمان شوية', 'error'); redraw(); return; }
      const say = [['magnific', 'Magnific'], ['higgsfield', 'Higgsfield']].filter(([id]) => IT.live(id)).map(([id, n]) => n + ' ' + n0(IT.modelsOf(id).length) + ' موديل');
      K.toast(say.length ? 'اتقرت القوايم من المنصات: ' + say.join(' · ') : 'اتقرت القوايم — المنصات مارجّعتش قايمة جديدة، فالموديلات زي ما هي', say.length ? 'success' : 'info'); redraw(); };
    const c = K.Section('أدوات الصور', [ST.err && !ST.r ? U.InlineNote({ kind: 'warning', children: ST.err }) : null, h('div', { class: 'vs-tools' }, rows),
      U.InlineNote({ children: '«اختبار الربط» قراية ببلاش بس — مفيش صورة تجربة ولا صرف. كل منصة بتبان بحالتها في صور المنتجات والكامبينات، وقوايم Magnific وHiggsfield بتتقري من المنصة نفسها كل يوم — والموديل الجديد بيبان لوحده وعليه «جديد» أسبوع.' })].filter(Boolean),
    admin ? [Button({ size: 'sm', icon: 'refresh', label: ST.fresh ? 'بنقرا القوايم…' : 'حدّث القوايم', disabled: !!ST.fresh || ST.busy, attrs: { 'data-is-fresh': '' }, onClick: again }),
      Button({ type: 'text', size: 'sm', label: 'الربط بالمنصات', attrs: { 'data-is-links': '' }, onClick: openLinks })] : null,
    { sub: 'كل أداة بحالة حسابها وموديلاتها وأسعارها وشهرها — والمربوطة ليها «اختبار الربط».', th: false, cols: false });
    c.setAttribute('data-is-tools', ''); c.setAttribute('data-set-instant', '');
    return c;
  }
  // the campaign images' own month caps (Safwat 7 Dec): typed values and errors kept between redraws, cleared by a save
  const CAP = { f: null, err: {} };
  const capsOf = () => { const S = window.IBSettings; const ai = (S && S.section && S.section('ai')) || {}; return ai && typeof ai.image_caps === 'object' && ai.image_caps ? ai.image_caps : {}; };
  function capsCard() {
    const U = window.IBUI, K = window.IBKit; const { h, Button } = U; const S = window.IBSettings; const VC = window.IBVideoCaps; const admin = !!(S && S.can && S.can().admin);
    if (!CAP.f) { const c = capsOf(); const mg = Number.isInteger(c.magnific) && c.magnific >= 0 ? String(c.magnific) : ''; const hf = Number.isFinite(Number(c.higgsfield)) && c.higgsfield != null && Number(c.higgsfield) >= 0 ? String(Math.round(Number(c.higgsfield) * 100) / 100) : ''; CAP.f = { magnific: mg, higgsfield: hf }; CAP.err = {}; }
    const f = CAP.f; const err = CAP.err;
    const save = async () => {
      const mg = VC.parse(f.magnific); const hf = VC.parseUsd(f.higgsfield); const val = {};
      if (mg === false) err.magnific = 'اكتب رقم صحيح من 0 لـ 10,000,000 — أو سيبها فاضية من غير سقف'; else { delete err.magnific; if (mg != null) val.magnific = mg; }
      if (hf === false) err.higgsfield = 'اكتب مبلغ بالدولار من 0 لـ 100,000 (لحد رقمين بعد العلامة) — أو سيبها فاضية من غير سقف'; else { delete err.higgsfield; if (hf != null) val.higgsfield = hf; }
      if (mg === false || hf === false) { redraw(); return; }
      const r = await S.save('ai', { image_caps: val });
      if (!r.ok) { K.toast(r.reason === 'stale' ? 'حد تاني غيّر الإعدادات دي من شوية — اتحدّثت قدامك، جرّب تاني' : 'ماتحفظش سقف الصور — جرّب تاني', 'error'); return; }
      CAP.f = null; CAP.err = {}; K.toast('اتحفظ سقف صور الكامبينات', 'success'); load(true);
    };
    const line = (id) => { const c = ST.r && ST.r.caps ? ST.r.caps[id] : null; if (!c) return null; return id === 'higgsfield' ? 'اتصرف الشهر ده ' + usd(c.used) : 'اتصرف الشهر ده ' + n0(c.used) + ' كريدت'; };
    const c = K.Section('سقف صور الكامبينات الشهري', [
      h('div', { class: 'cw-fgrid vs-grid' },
        U.TextInput({ id: 'is-cap-magnific', label: 'سقف Magnific (كريدت في الشهر)', value: f.magnific, inputmode: 'numeric', dir: 'ltr', disabled: !admin, placeholder: 'من غير سقف', error: err.magnific || null, help: line('magnific'), onInput: (v) => { f.magnific = v; } }),
        U.TextInput({ id: 'is-cap-higgsfield', label: 'سقف Higgsfield (دولار في الشهر)', value: f.higgsfield, inputmode: 'decimal', dir: 'ltr', disabled: !admin, placeholder: 'من غير سقف', error: err.higgsfield || null, help: line('higgsfield'), onInput: (v) => { f.higgsfield = v; } })),
      U.InlineNote({ children: 'سقف لوحده لصور البوستات والكاروسيل — لما يخلص الصور بس بتقف، والفيديو له سقفه في تاب «الفيديو». صور OpenAI و Gemini على سقف الـ AI الشهري، والـ Space من غير كريدت.' })],
    admin ? [Button({ type: 'primary', label: 'حفظ', attrs: { 'data-is-cap-save': '' }, onClick: save })] : null,
    { sub: 'قبل «ولّد» الكامبين بتقول التكلفة واللي اتصرف، والصورة اللي هتعدّي السقف مابتتعملش — فاضي = من غير سقف.', th: false, cols: false });
    c.setAttribute('data-is-caps', ''); c.setAttribute('data-set-instant', '');
    return c;
  }
  // decisions 1 and 2: a platform's models with their price from the platform itself (an image) and «جديد» — the whole list in one popup
  function modelsPopup(t) {
    const U = window.IBUI; const { h } = U; const IT = I(); askPrices(t.id);
    const body = h('div', { class: 'is-models', 'data-is-models-list': t.id });
    const draw = () => {
      const L = IT.modelsOf(t.id);
      body.replaceChildren(h('p', { class: 't-small help', style: 'margin:0 0 8px' }, t.id === 'magnific_api' ? 'سعر Magnific API تقدير مننا — المنصة مابتقولش سعرها قبل الصورة.' : t.unit === 'usd' && !(t.id === 'higgsfield') ? 'السعر الثابت للصورة بالدولار — على سقف الـ AI الشهري.' : 'السعر من ' + t.short + ' نفسها لصورة واحدة 1080×1080 — والسعر بالظبط بيتقال قبل «ولّد» بمقاس الصورة وصورها المرجعية.'),
        h('ul', { class: 'is-mlist' }, L.map((m) => { const w = words(t.id, m); const nw = fresh(t.id, m.id);
          return h('li', { 'data-is-model': m.id }, h('b', null, m.name), nw ? h('span', { class: 'cw-lnk st-on', 'data-is-model-new': '' }, h('i', { 'aria-hidden': 'true' }), 'جديد') : null,
            h('span', { class: 't-small' + (w ? '' : ' help'), 'data-is-model-price': '' }, w || 'بنسأل عن السعر…'), m.note ? h('small', { class: 'help' }, m.note) : null); })));
    };
    draw();
    const m = U.Modal({ title: 'موديلات ' + t.name + ' وأسعارها', body: [body], footer: [U.Button({ label: 'إغلاق', onClick: () => m.close() })] });
    const IM = window.IBImages; if (IM && IM.prices && (t.id === 'magnific' || t.id === 'higgsfield')) IM.prices(t.id, 'image', () => { if (body.isConnected) draw(); }).then(() => { if (body.isConnected) draw(); }, () => {});
  }
  // decision 8 (Safwat 23 Dec — «خليني اختار الموقع و الاداة»): the products pages' default platform and model — the one picker, kept
  // across the page's redraws (one instance: its price asked once), saved in settings «ai».image_products for every member
  const PD = { mp: null, v: null, key: null, touched: false };
  const prodSaved = () => { const S = window.IBSettings; const ai = (S && S.section && S.section('ai')) || {}; const d = ai.image_products; return d && typeof d === 'object' && typeof d.tool === 'string' ? { tool: d.tool, model: typeof d.model === 'string' ? d.model : null } : null; };
  function productsCard() {
    const U = window.IBUI, K = window.IBKit; const { h, Button } = U; const S = window.IBSettings; const MP = window.IBModelPick; const admin = !!(S && S.can && S.can().admin);
    if (!MP || !window.IBImages) return null;
    const saved = prodSaved(); const key = saved ? saved.tool + '|' + (saved.model || '') : '';
    // a saved default that arrived (or changed on another device) after the picker was made: it starts there again — unless the admin is picking
    if (!PD.mp || (!PD.touched && PD.key !== key)) { PD.key = key; PD.mp = MP.image({ id: 'is-prod', size: '1080x1080', refs: 0, value: saved, onChange: (v, byMember) => { PD.v = v; if (byMember) { PD.touched = true; redraw(); } } }); }
    const v = PD.mp.value() || PD.v; const same = !!(saved && v && saved.tool === v.tool && saved.model === v.model);
    const save = async () => {
      const x = PD.mp.value(); const no = PD.mp.why(); if (no || !x) { K.toast(no || 'اختار المنصة والموديل الأول', 'error'); return; }
      const r = await S.save('ai', { image_products: { tool: x.tool, model: x.model } });
      if (!r.ok) { K.toast(r.reason === 'stale' ? 'حد تاني غيّر الإعدادات دي من شوية — اتحدّثت قدامك، جرّب تاني' : 'ماتحفظش الافتراضي — جرّب تاني', 'error'); return; }
      PD.touched = false; PD.key = x.tool + '|' + (x.model || '');
      K.toast('اتحفظ — صور المنتجات هتبدأ بـ ' + MP.pickLine(x).replace(/^على /, ''), 'success'); redraw();
    };
    const c = K.Section('الافتراضي لصور المنتجات', [PD.mp.el,
      h('p', { class: 't-small help', 'data-is-prod-saved': !saved ? 'none' : same ? 'same' : 'changed', style: 'margin:0' },
        !saved ? 'لسه مااتحفظش افتراضي — صور المنتجات بتبدأ بأول منصة مربوطة.' : same ? 'ده الافتراضي المحفوظ — صورة القسم وأداة الصور والاستوديو بيبدأوا بيه، والعضو يغيّره في أي واحد فيهم.' : 'فيه تغيير لسه مااتحفظش.')],
    admin ? [Button({ type: 'primary', label: 'حفظ', attrs: { 'data-is-prod-save': '' }, onClick: save })] : null,
    { sub: 'المنصة والموديل اللي صورة القسم وأداة الصور واستوديو المنتجات بيبدأوا بيهم — بسعر كل موديل من المنصة نفسها.', th: false, cols: false });
    c.setAttribute('data-is-prod', ''); c.setAttribute('data-set-instant', '');
    return c;
  }
  // the providers' image block in «مصادر الذكاء» (block 17): where the products and the new campaigns start, and how many platforms are linked
  function summary() {
    if (!I()) return null; load(); if (!ST.r) return null;
    return { linked: (ST.r.linked || []).slice(), low: (ST.r.low || []).slice(), products: prodSaved() || (ST.r.pdef && ST.r.pdef.tool ? ST.r.pdef : null), post: savedDef('post'), carousel: savedDef('carousel') };
  }
  function view(o) { ST.redraw = o && o.redraw; if (!I()) return []; load(); return [defaultCard(), productsCard(), toolsCard(o), capsCard()].filter(Boolean); }
  window.IBImageSettings = { view, load, summary, SECRET_OF };
})();
