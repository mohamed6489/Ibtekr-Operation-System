/* «الصور» في «الإعدادات › الذكاء الاصطناعي › تعليمات الذكاء الاصطناعي» — the tab's first sub-tab «أدوات الكامبين» (phase ي2,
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
   The cards save on their own (data-set-instant). */
(function () {
  'use strict';
  const ST = { r: null, at: 0, busy: false, err: null, d: null, dFor: null, test: {}, testing: {}, redraw: null };
  const I = () => window.IBImageTools;
  const SECRET_OF = { higgsfield: 'higgsfield', openai: 'openai', gemini: 'gemini' };
  const BRIDGE = { space: true, magnific: true };
  const ERR = { unauthorized: 'المفتاح مرفوض', not_found: 'مش لاقي الحاجة دي على الحساب', rate: 'طلبات كتير — جرّب كمان شوية', provider: 'الخدمة مابتردّش دلوقتي',
    refused: 'الطلب اترفض', network: 'مفيش اتصال بالخدمة', timeout: 'الخدمة اتأخرت في الرد', not_linked: 'الحساب مش مربوط', busy: 'Magnific مشغول — جرّب كمان شوية',
    mcp_error: 'Magnific رجّع خطأ', ai_error: 'Magnific رجّع خطأ', not_configured: 'الربط مش متظبط على السيرفر', forbidden: 'للأدمن بس', untested: 'مالوش اختبار' };
  const KINDS = [['post', 'البوستات'], ['carousel', 'الكاروسيل']];
  let waitT = null;
  const redraw = () => {
    if (waitT) { clearTimeout(waitT); waitT = null; }
    if (!window.IBPages || window.IBPages.current !== 'settings' || !document.querySelector('[data-is-default]')) return;
    const a = document.activeElement; if (a && a.closest && a.closest('#pg-settings') && /^(INPUT|TEXTAREA)$/.test(a.tagName)) { waitT = setTimeout(redraw, 400); return; }
    if (typeof ST.redraw === 'function') ST.redraw(); else window.IBPages.render('settings');
  };
  let retryT = null;
  async function load(force) {
    const M = window.IBMarketing; if (!M || !M.imageTools || ST.busy) return;
    if (!force && ST.at && Date.now() - ST.at < (ST.r ? 60000 : 30000)) return;
    ST.busy = true; let r = null;
    try { r = await M.imageTools(); } catch (e) { r = { ok: false, message: 'مقدرتش أقرا الأدوات المربوطة' }; }
    ST.busy = false; ST.at = Date.now();
    if (r && r.ok) { ST.r = r; ST.err = null; } else ST.err = (r && r.message) || 'مقدرتش أقرا الأدوات المربوطة';
    if (!ST.r && !retryT && document.querySelector('[data-is-default]')) retryT = setTimeout(() => { retryT = null; load(true); }, 3000);
    redraw();
  }
  document.addEventListener('ib:settings-links', () => { if (document.querySelector('[data-is-default]')) load(true); else ST.at = 0; });

  const linkState = (link) => { const r = ST.r; if (!r) return 'loading'; if ((r.linked || []).includes(link)) return 'on'; if (r.paused && r.paused[link]) return 'paused'; return 'off'; };
  const STATE_W = { on: 'مربوط', paused: 'موقوف مؤقتًا', off: 'مش مربوط', loading: 'بنقرا الربط…' };
  const billOf = (t) => (t.unit === 'free' ? 'من غير كريدت — بباقتك' : t.unit === 'usd' ? 'بالدولار' : 'بكريدت الحساب');
  const n0 = (n) => { const K = window.IBKit; return K && K.n0 ? K.n0(n) : String(n); };
  const usd = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return '\u2066$' + (Number.isInteger(v) ? String(v) : v.toFixed(2)) + '\u2069'; }; // isolated LTR («$2.40», not «2.40$» in the Arabic line)
  const fmtWhen = (iso) => { const d = new Date(iso); if (!iso || !Number.isFinite(d.getTime())) return '';
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    const K = window.IBKit; const W = window.IbtekrCampWiz; return (W && W.dayLabel ? W.dayLabel(day) : day) + ' ' + (K && K.t12 ? K.t12(hm) : hm); };
  function whyNot(t, type) {
    const s = linkState(t.link);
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
    const hintOf = (x) => { const L = IT.SHOWN.filter((id) => linkState(IT.tool(id).link) === 'on' && IT.modelsFor(id, x.id).length).map((id) => IT.tool(id).short); return L.length ? 'بـ ' + L.join(' · ') : 'مفيش أداة مربوطة بتعمله لسه'; };
    const tools = IT.SHOWN.map((id) => IT.tool(id)).map((t) => { const no = whyNot(t, d.type); return { value: t.id, label: t.name, icon: 'image', locked: !!no, hint: no || 'مربوط' }; }).sort((a, b) => Number(a.locked) - Number(b.locked));
    const md = ok ? IT.modelFor(d.tool, d.type, d.model) : null; const res = md ? md.res || [] : [];
    const kids = [U.Select({ id: 'is-' + kind + '-type', label: kind === 'carousel' ? 'نوع الكاروسيل' : 'نوع البوست', value: d.type, search: false, options: IT.TYPES[kind].map((x) => ({ value: x.id, label: x.name, hint: ST.r ? hintOf(x) : null })),
        onChange: (v) => { d.type = v; if (!usable(d.tool, v)) d.tool = firstFor(v) || d.tool; fix(d); redraw(); } }),
      U.Select({ id: 'is-' + kind + '-tool', label: 'الأداة', value: ok ? d.tool : '', placeholder: 'مفيش أداة مربوطة بتعمل النوع ده', search: false, options: tools, onChange: (v) => { d.tool = v; d.model = null; fix(d); redraw(); } }),
      md ? U.Select({ id: 'is-' + kind + '-model', label: 'الموديل', value: md.id, options: IT.modelsFor(d.tool, d.type).map((x) => ({ value: x.id, label: x.name + (x.note ? ' — ' + x.note : '') })), onChange: (v) => { d.model = v; fix(d); redraw(); } }) : null,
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
    const chip = (link) => { const s = linkState(link); return h('span', { class: 'cw-lnk st-' + s, 'data-is-state': s }, h('i', { 'aria-hidden': 'true' }), STATE_W[s]); };
    const rows = IT.SHOWN.map((id) => IT.tool(id)).map((t) => { const s = linkState(t.link);
      const types = KINDS.flatMap(([k]) => IT.TYPES[k].map((x) => [x.name, IT.modelsFor(t.id, x.id).length])).filter(([, n]) => n > 0).map(([l, n]) => l + ' ' + n0(n));
      const x = s === 'on' ? lastTest(t, links) : null;
      return h('div', { class: 'vs-tool', 'data-is-tool': t.id },
        h('div', { class: 'vs-tool-h' }, h('b', null, t.name), chip(t.link)),
        h('div', { class: 'vs-tool-m t-small' }, billOf(t) + ' · ' + n0(IT.modelsOf(t.id).length) + ' موديل' + (t.live ? (IT.live(t.id) ? ' (من Magnific نفسه)' : ' (الأساسية لحد ما تتقري من Magnific)') : '')),
        h('div', { class: 'vs-tool-l t-small help' }, types.join(' · ')),
        h('div', { class: 'vs-tool-c t-small help' }, monthLine(t)),
        h('div', { class: 'vs-tool-a' }, s === 'on' ? Button({ size: 'sm', label: ST.testing[t.id] ? 'بنختبر…' : 'اختبار الربط', disabled: !!ST.testing[t.id] || !admin, attrs: { 'data-is-test': t.id }, onClick: () => runTest(t) })
          : admin && s !== 'loading' ? Button({ size: 'sm', type: 'text', label: s === 'paused' ? 'افتح الربط' : 'اربطها', attrs: { 'data-is-link': t.id }, onClick: openLinks }) : null),
        x ? h('p', { class: 'vs-test t-small ' + (x.ok ? 'ok' : 'bad'), 'data-is-result': t.id + ':' + (x.ok ? 'ok' : x.error || 'failed') }, h('b', null, x.ok ? '✓ الربط شغّال' : '✗ ' + (ERR[x.error] || 'الاختبار فشل')), x.ok && x.account ? ' — ' + x.account : '', fmtWhen(x.at) ? h('span', { class: 'help' }, ' · ' + fmtWhen(x.at)) : null) : null); });
    const c = K.Section('أدوات الصور', [ST.err && !ST.r ? U.InlineNote({ kind: 'warning', children: ST.err }) : null, h('div', { class: 'vs-tools' }, rows),
      U.InlineNote({ children: '«اختبار الربط» قراية ببلاش بس — مفيش صورة تجربة ولا صرف. مفتاح Magnific API فاضل للاستوديو وأداة الصور؛ الكامبينات على حساب Magnific المربوط.' })].filter(Boolean),
    admin ? [Button({ type: 'text', size: 'sm', label: 'الربط بالمنصات', attrs: { 'data-is-links': '' }, onClick: openLinks })] : null,
    { sub: 'كل أداة بحالة حسابها وموديلاتها وشهرها — والمربوطة ليها «اختبار الربط».', th: false, cols: false });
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
  function view(o) { ST.redraw = o && o.redraw; if (!I()) return []; load(); return [defaultCard(), toolsCard(o), capsCard()]; }
  window.IBImageSettings = { view, load, SECRET_OF };
})();
