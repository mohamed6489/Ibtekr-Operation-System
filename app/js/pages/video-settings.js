/* «الفيديو» في «الإعدادات › الذكاء الاصطناعي › تعليمات الذكاء الاصطناعي» — the tab's first sub-tab «الأدوات والافتراضي» (video tools ز2,
   docs/superpowers/plans/2026-11-30-video-tools.md decisions 45–48; Safwat 5 Dec: «كل حاجة ليها مكان ف الاعدادات متحطتش حاجات و خلاص»).
   Not a block: block 17 draws it in one line. The cards, all on real data:
     «الافتراضي للكامبينات الجديدة»  the way → the tool (every catalog tool with its account's state; the ones that cannot make the way
                                    locked with why) → its model, the size and the sound — saved in settings «ai».video (the admin;
                                    IBSettings.save keeps the row's other keys); the server says it to the campaigns (ai-images video_tools
                                    `def` — IBVideoTools.defaultOf), so a new campaign starts with it
     «أدوات الفيديو»                 each catalog tool: its account's state, how it bills, its models by way, its month, «اختبار الربط» (a free
                                    read — settings-admin secret_test: Gemini's Veo models, fal.ai's balance, Runway's credits, Kling's Units,
                                    Higgsfield's estimate; the Magnific bridge's plan and credits — ai-images bridge_balance) with the last
                                    result, «اربطها» for one not linked; then the voice-over, the music and the cut with their accounts' states
     «سقف كريدت الفيديو الشهري»     IBVideoCaps.card (moved here from «مصادر الذكاء»)
     IBVideoSettings.view({ redraw, links })   the cards (links() = the settings' links with their last tests — block 17's)
     IBVideoSettings.summary()                 { def, linked } for «مصادر الذكاء»'s video line — null before the list is read
     IBVideoSettings.load(force)               the tools list again (a minute apart, at once after «ib:settings-links»)
   The cards save on their own (data-set-instant — the page's «تغييرات مش محفوظة» is the instructions'). */
(function () {
  'use strict';
  const ST = { r: null, at: 0, busy: false, err: null, d: null, dFor: null, test: {}, testing: {}, redraw: null };
  const V = () => window.IBVideoTools;
  // the ways in Safwat's order (phase ح decision 53 — the catalog's IBVideoTools.WAY_TOP: «صور + برومت» · «برومت بس» · «صورة بداية + صورة
  // نهاية» · «فيديو مرجعي» (three under it) · «صورة بداية بس»)
  const WAY_TOP = () => V().WAY_TOP;
  // what each tool's «اختبار الربط» reads: the settings' key test by its link's name, or the Magnific bridge's plan and credits
  const SECRET_OF = { higgsfield: 'higgsfield', veo: 'gemini', fal: 'fal', runway: 'runway', kling: 'kling' };
  const BRIDGE = { space: true, magnific: true };
  const ERR = { unauthorized: 'المفتاح مرفوض', not_found: 'مش لاقي الحاجة دي على الحساب', rate: 'طلبات كتير — جرّب كمان شوية', provider: 'الخدمة مابتردّش دلوقتي',
    refused: 'الطلب اترفض', network: 'مفيش اتصال بالخدمة', timeout: 'الخدمة اتأخرت في الرد', not_linked: 'الحساب مش مربوط', busy: 'Magnific مشغول — جرّب كمان شوية',
    mcp_error: 'Magnific رجّع خطأ', ai_error: 'Magnific رجّع خطأ', not_configured: 'الربط مش متظبط على السيرفر', forbidden: 'للأدمن بس', untested: 'مالوش اختبار' };
  // drawn again only while the tab (or «مصادر الذكاء»'s video line) is on the screen, and never under a box being typed in (the caps).
  // «مصادر الذكاء» alone never handed its redraw (the tab does — view): the settings page's own then (block 17's R is the same render),
  // else its line kept «بنقرا أدوات الفيديو…» after the list came (CI 5 Dec — the list came after the page was drawn)
  let waitT = null;
  const redraw = () => {
    if (waitT) { clearTimeout(waitT); waitT = null; }
    if (!window.IBPages || window.IBPages.current !== 'settings' || !document.querySelector('[data-vs-default], [data-prov="video"]')) return;
    const a = document.activeElement; if (a && a.closest && a.closest('#pg-settings') && /^(INPUT|TEXTAREA)$/.test(a.tagName)) { waitT = setTimeout(redraw, 400); return; }
    if (typeof ST.redraw === 'function') ST.redraw(); else window.IBPages.render('settings');
  };

  // `fresh` (the admin's «حدّث القايمة» — phase ح decision 56): Magnific's models read from Magnific now, not the day's kept list
  async function load(force, fresh) {
    const M = window.IBMarketing; if (!M || !M.videoTools || ST.busy) return;
    if (!force && ST.at && Date.now() - ST.at < (ST.r ? 60000 : 30000)) return;
    ST.busy = true; if (fresh) { ST.fresh = true; redraw(); }
    let r = null; try { r = await M.videoTools(fresh ? { fresh: true } : undefined); } catch (e) { r = { ok: false, message: 'مقدرتش أقرا الأدوات المربوطة' }; }
    ST.fresh = false;
    ST.busy = false; ST.at = Date.now();
    if (r && r.ok) { ST.r = r; ST.err = null; } else ST.err = (r && r.message) || 'مقدرتش أقرا الأدوات المربوطة';
    // a first read that failed (a session not ready yet, the network) is asked again in a few seconds while the tab or the line is
    // shown — not after the 30-second wait (CI 5 Dec: «مصادر الذكاء»'s line kept «بنقرا…»)
    if (!ST.r && !retryT && document.querySelector('[data-vs-default], [data-prov="video"]')) retryT = setTimeout(() => { retryT = null; load(true); }, 3000);
    redraw();
  }
  let retryT = null;
  // a platform linked / unlinked / paused: read again at once while the tab or «مصادر الذكاء»'s line is on the screen, else on the next drawing
  document.addEventListener('ib:settings-links', () => { if (document.querySelector('[data-vs-default], [data-prov="video"]')) load(true); else ST.at = 0; });

  const linkState = (link) => { const r = ST.r; if (!r) return 'loading'; if ((r.linked || []).includes(link)) return 'on'; if (r.paused && r.paused[link]) return 'paused'; return 'off'; };
  // 2026-12-23-ai-models-live.md decisions 1 and 2: each model's price a second from the platform itself (IBImages.prices — asked a minute
  // apart at most) and «جديد» on a model its list first showed this week
  const PRICED = {};
  function askPrices(tool) {
    const IM = window.IBImages; if (!IM || !IM.prices || !(tool === 'magnific' || tool === 'higgsfield')) return;
    if (Date.now() - (PRICED[tool] || 0) < 60000) return; PRICED[tool] = Date.now();
    IM.prices(tool, 'video', () => redraw()).then(() => redraw(), () => {});
  }
  const mopt = (tool, x, name) => { const MP = window.IBModelPick; const IM = window.IBImages; askPrices(tool);
    const w = MP && MP.videoWords ? MP.videoWords(tool, IM && IM.priceOf ? IM.priceOf(tool, 'video', x.id) : null) : '';
    return { value: x.id, label: name + (V().audio(tool, x.id) ? '' : ' (من غير صوت)') + (MP && MP.newWord && ST.r ? MP.newWord(ST.r.news, tool, x.id) : ''), hint: w || null }; };
  const STATE_W = { on: 'مربوط', paused: 'موقوف مؤقتًا', off: 'مش مربوط', loading: 'بنقرا الربط…' };
  const billOf = (t) => (t.unit === 'free' ? 'من غير كريدت — بباقتك' : t.unit === 'usd' ? 'بالدولار' : t.word ? 'بوحدات ' + t.word : 'بالكريدت');
  const fmtWhen = (iso) => { const d = new Date(iso); if (!iso || !Number.isFinite(d.getTime())) return '';
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    const K = window.IBKit; const W = window.IbtekrCampWiz; // the day as the campaign's pause line says it (W.dayLabel — «النهارده» / «بكرة» / the date)
    return (W && W.dayLabel ? W.dayLabel(day) : day) + ' ' + (K && K.t12 ? K.t12(hm) : hm); };
  const usd = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return '$' + (Number.isInteger(v) ? String(v) : v.toFixed(2)); };
  const n0 = (n) => { const K = window.IBKit; return K && K.n0 ? K.n0(n) : String(n); };
  // why a tool cannot be the default for the way: its account (not linked / paused) or no model of it makes the way
  function whyNot(t, way) {
    const s = linkState(t.link);
    if (s === 'loading') return 'بنقرا الربط…';
    if (s === 'paused') return 'موقوف مؤقتًا';
    if (s === 'off') return 'مش مربوط';
    if (!V().toolWays(t.id).includes(way)) return 'مابتعملش النوع ده';
    return null;
  }
  const usable = (id, way) => { const t = V().tool(id); return !!t && !whyNot(t, way); };
  // phase ط1 (decision 65): the three tools shown (Magnific بكريدت · من غير كريدت · Higgsfield), in Safwat's order
  const shownTools = () => V().SHOWN.map((id) => V().tool(id)).filter(Boolean);
  const firstFor = (way) => { const r = ST.r; return r ? (shownTools().find((t) => usable(t.id, way)) || {}).id || null : null; };

  // the saved default (read against the catalog), else what campaigns get today: the server's tool for a campaign with none (`legacy`)
  // a default saved on a tool no longer shown (phase ط1 — decision 65: Veo, fal.ai, Runway, Kling) = none (a new campaign does not take it)
  const savedDef = () => { const S = window.IBSettings; const ai = (S && S.section && S.section('ai')) || {}; const d = V().defaultOf(ai.video); return d && V().shown(d.tool) ? d : null; };
  // the tool a new campaign gets today when nothing is saved: the server's (`legacy`) while it is linked, else the first linked «من صورة»
  const nowTool = () => { const r = ST.r; if (!r) return null; return usable(r.legacy, 'image') ? r.legacy : firstFor('image'); };
  function draft() {
    const saved = savedDef(); const key = JSON.stringify(saved) + '|' + (ST.r ? 1 : 0);
    if (!ST.d || ST.dFor !== key) { ST.d = saved ? Object.assign({}, saved) : V().defaultOf({ tool: nowTool() || (ST.r && ST.r.legacy) || 'magnific' }); ST.dFor = key; }
    return ST.d;
  }
  // a way picked: the tool stays when it makes it (else the first linked one that does), the model = that tool's for the way
  function setWay(way) {
    const d = ST.d; const tool = usable(d.tool, way) ? d.tool : firstFor(way) || d.tool;
    d.way = way; d.tool = tool; d.model = V().modelFor(tool, way, d.model) || d.model; redraw();
  }
  function setTool(tool) { const d = ST.d; d.tool = tool; d.model = V().modelFor(tool, d.way, d.model) || V().model(tool, '').id; redraw(); }
  function setModel(id) { const d = ST.d; d.model = id; redraw(); }

  const typeLabel = (way) => { const T = V().TYPES.find((x) => x.id === V().typeOf({ way })); return T ? T.label : ''; };
  function defaultCard() {
    const U = window.IBUI, K = window.IBKit; const { h, Button } = U; const VT = V(); const S = window.IBSettings; const admin = !!(S && S.can && S.can().admin);
    const d = draft(); const saved = savedDef();
    const body = [];
    if (!ST.r) body.push(h('p', { class: 't-small help', 'data-vs-def': 'loading', style: 'margin:0' }, ST.err || 'بنقرا الأدوات المربوطة…'));
    else {
      // phase ط1 (decision 64): «نوع الفيديو» — its way the catalog's (a default saved on another way reads as «مشاهد منفصلة»)
      const type = VT.typeOf({ way: d.way }); if (VT.typeWay(type) !== d.way) d.way = VT.typeWay(type);
      const wayRow = [U.Select({ id: 'vs-way', label: 'نوع الفيديو', value: type, search: false, options: VT.TYPES.map((t) => ({ value: t.id, label: t.label, locked: !!t.soon, hint: t.soon ? 'قريبًا' : null })),
        onChange: (v) => { const t = VT.TYPES.find((x) => x.id === v); if (t && !t.soon) setWay(t.way); } })];
      const ok = usable(d.tool, d.way);
      const tools = shownTools().map((t) => { const no = whyNot(t, d.way); return { value: t.id, label: t.name, icon: 'play', locked: !!no, hint: no || 'مربوط' }; })
        .sort((a, b) => Number(a.locked) - Number(b.locked));
      const toolRow = [U.Select({ id: 'vs-tool', label: 'الأداة', value: ok ? d.tool : '', placeholder: 'مفيش أداة مربوطة بتعمل النوع ده', search: false, options: tools, onChange: (v) => setTool(v) })];
      const md = ok ? VT.model(d.tool, d.model) : null;
      if (md) {
        // Safwat 27 Dec: every model and company of the tool — the ones that do not make the type locked with why (VT.menuFor)
        const menu = VT.menuFor(d.tool, d.way); const cos = VT.companies(d.tool);
        const lock = (e, o) => Object.assign(o, e.why ? { locked: true, hint: e.why } : {});
        const pickM = (v) => { const e = menu.find((x) => x.m.id === v); if (e && e.why) { K.toast(e.m.name + ' ' + e.why, 'info'); return; } setModel(v); };
        if (cos.length) { const co = cos.some((c) => c.id === md.co) ? md.co : cos[0].id; const list = menu.filter((e) => e.m.co === co); const ms = list.map((e) => e.m);
          toolRow.push(U.Select({ id: 'vs-co', label: 'الشركة', value: co, search: false, options: cos.map((c) => ({ value: c.id, label: c.name, hint: menu.some((e) => e.m.co === c.id && !e.why) ? null : 'مالهاش موديل بيعمل النوع ده' })), onChange: (v) => { const ok2 = menu.filter((e) => e.m.co === v && !e.why).map((e) => e.m); const nx = ok2.find((x) => x.name === md.name) || ok2[0]; if (nx) setModel(nx.id); else K.toast('الشركة دي مالهاش موديل بيعمل النوع ده', 'info'); } }),
            U.Select({ id: 'vs-model', label: 'الموديل', value: md.id, options: list.map((e) => lock(e, mopt(d.tool, e.m, VT.shortLabel(e.m, ms)))), onChange: pickM }));
        } else toolRow.push(U.Select({ id: 'vs-model', label: 'الموديل', value: md.id, search: false, options: menu.map((e) => lock(e, mopt(d.tool, e.m, e.m.name))), onChange: pickM }));
      }
      const SIZE_L = Object.fromEntries(((window.IbtekrCampWiz && window.IbtekrCampWiz.VSIZES) || []).map(([v, l]) => [v, l]));
      const extra = [U.Select({ id: 'vs-size', label: 'المقاس', value: d.size, search: false, options: VT.SIZES.map((v) => ({ value: v, label: SIZE_L[v] || v })), onChange: (v) => { d.size = v; redraw(); } })];
      const grid = (attrs, ...kids) => h('div', Object.assign({ class: 'cw-fgrid vs-grid' }, attrs), ...kids.filter(Boolean));
      body.push(h('div', { class: 'vs-rows', 'data-vs-way': d.way }, grid({ 'data-vs-way-row': '' }, ...wayRow), grid({ 'data-vs-tool-row': '' }, ...toolRow), grid({ 'data-vs-extra-row': '' }, ...extra)));
      if (md) body.push(h('p', { class: 't-small help', 'data-vs-note': md.id, style: 'margin:0' }, h('b', null, VT.label(md) + ': '), md.note + ' · على ' + (VT.tool(d.tool).short || VT.tool(d.tool).name) + '.'));
      else body.push(U.InlineNote({ kind: 'warning', children: 'مفيش أداة مربوطة بتعمل «' + typeLabel(d.way) + '» — اختار نوع تاني أو اربط أداة بتعمله من «الربط بالمنصات».' }));
      const same = !!saved && JSON.stringify(saved) === JSON.stringify(Object.assign({}, d, { model: md ? md.id : d.model }));
      body.push(h('p', { class: 't-small help', 'data-vs-saved': saved ? (same ? 'same' : 'changed') : 'none', style: 'margin:0' },
        !saved ? (nowTool() ? 'لسه مااتحفظش افتراضي — الكامبين الجديدة بتبدأ دلوقتي بـ ' + VT.tool(nowTool()).name + ' «' + typeLabel('image') + '».' : 'لسه مااتحفظش افتراضي — ومفيش أداة فيديو مربوطة دلوقتي.')
          : same ? 'ده الافتراضي المحفوظ — الكامبين الجديدة بتبدأ بيه، والعضو يغيّره في الكامبين.' : 'فيه تغيير لسه مااتحفظش.'));
    }
    const save = async () => {
      const md = ST.r && usable(d.tool, d.way) ? V().model(d.tool, d.model) : null; if (!md) { K.toast('اختار أداة مربوطة بتعمل النوع ده الأول', 'error'); return; }
      const val = V().defaultOf({ way: d.way, tool: d.tool, model: md.id, size: d.size, voice: d.voice }); if (!val) { K.toast('الافتراضي ده مش صالح — اختار تاني', 'error'); return; }
      const r = await S.save('ai', { video: val });
      if (!r.ok) { K.toast(r.reason === 'stale' ? 'حد تاني غيّر الإعدادات دي من شوية — اتحدّثت قدامك، جرّب تاني' : 'ماتحفظش الافتراضي — جرّب تاني', 'error'); return; }
      ST.d = null; K.toast('اتحفظ — الكامبين الجديدة هتبدأ بـ ' + (V().tool(val.tool).short || V().tool(val.tool).name) + ' «' + typeLabel(val.way) + '»', 'success'); redraw();
    };
    const c = K.Section('الافتراضي للكامبينات الجديدة', body, admin && ST.r ? [Button({ type: 'primary', label: 'حفظ', attrs: { 'data-vs-save': '' }, onClick: save })] : null,
      { sub: 'نوع الفيديو الأول، وبعدها الأداة والموديل — بتتحط أول ما حد يعمل كامبين فيها فيديو، وهو يغيّرها لو عايز.', th: false, cols: false });
    c.setAttribute('data-vs-default', ''); c.setAttribute('data-set-instant', '');
    return c;
  }

  // a tool's «اختبار الربط»: the last result (this visit's, else the one kept with the link) said with its time
  function lastTest(t, links) {
    if (ST.test[t.id]) return ST.test[t.id];
    if (BRIDGE[t.id]) return ST.test.bridge || null;
    const L = links && links[SECRET_OF[t.id]]; return L && L.test ? L.test : null;
  }
  async function runTest(t) {
    const S = window.IBSettings; const I = window.IBImages; const K = window.IBKit;
    ST.testing[t.id] = true; redraw(); let res;
    try {
      if (BRIDGE[t.id]) {
        const r = I && I.bridgeBalance ? await I.bridgeBalance() : { ok: false, reason: 'not_configured' };
        if (r.ok) { const p = r.plan || {}; const c = r.credits || {};
          const parts = [p.name ? 'الباقة: ' + p.name : null, p.unlimited ? 'Unlimited شغّال (الـ Space من غير كريدت)' : 'Unlimited مش شغّال', c.available != null ? 'الكريدت المتاحة ' + n0(c.available) + (c.total != null ? ' من ' + n0(c.total) : '') : null];
          res = { ok: true, at: r.at || new Date().toISOString(), account: parts.filter(Boolean).join(' · ') }; }
        else res = { ok: false, at: new Date().toISOString(), error: r.reason || 'mcp_error' };
        ST.test.bridge = res;
      } else {
        const r = await S.testSecret(SECRET_OF[t.id]);
        res = r.ok && r.test ? r.test : { ok: false, at: new Date().toISOString(), error: r.reason === 'missing' || r.status === 404 ? 'not_linked' : r.reason || 'network' };
      }
    } catch (e) { res = { ok: false, at: new Date().toISOString(), error: 'network' }; }
    ST.test[t.id] = res; ST.testing[t.id] = false;
    // the key tests log themselves on the server (settings-admin secret_test); the bridge's balance read is said here, by its result only
    if (BRIDGE[t.id] && K && K.logEvent) K.logEvent('settings.integration.test', 'magnific · ' + (res.ok ? 'ok' : res.error || 'failed'));
    redraw();
  }
  function testLine(t, links) {
    const { h } = window.IBUI; const x = lastTest(t, links); if (!x) return null;
    const when = fmtWhen(x.at);
    // Veo: the server's line names the Veo models on the key; here, against the catalog — which of the system's the key lacks (the test
    // keeps their ids)
    const veo = t.id === 'veo' && x.ok && Array.isArray(x.models) ? (() => { const have = new Set(x.models); const M = V().tool('veo').models;
      const on = M.filter((m) => have.has(m.id)); const off = M.filter((m) => !have.has(m.id)).map((m) => m.name);
      return h('span', { class: 'vs-veo', 'data-vs-veo': on.length + '/' + M.length }, ' · ' + (!on.length ? 'ولا موديل Veo من بتوع السيستم على المفتاح ده' : off.length ? 'مش على المفتاح: ' + off.join(' · ') : 'كل موديلات Veo بتاعة السيستم على المفتاح')); })() : null;
    return h('p', { class: 'vs-test t-small ' + (x.ok ? 'ok' : 'bad'), 'data-vs-result': t.id + ':' + (x.ok ? 'ok' : x.error || 'failed') },
      h('b', null, x.ok ? '✓ الربط شغّال' : '✗ ' + (ERR[x.error] || 'الاختبار فشل')), x.ok && x.account ? ' — ' + x.account : '', veo, when ? h('span', { class: 'help' }, ' · ' + when) : null);
  }
  function monthLine(t) {
    const r = ST.r; const c = r && r.caps ? r.caps[t.id] : null;
    if (t.unit === 'free') return 'من غير كريدت — بيتعمل على الـ Space بباقتك';
    if (t.id === 'higgsfield') return c ? 'الشهر ده: ' + usd(c.used) + (c.cap != null ? ' من سقف ' + usd(c.cap) : ' — من غير سقف') : 'سقف لوحده بالدولار';
    if (t.unit === 'usd') return 'بالدولار على سقف الـ AI الشهري';
    return c ? 'الشهر ده: ' + n0(c.used) + ' ' + (t.word || 'كريدت') + (c.cap != null ? ' من سقف ' + n0(c.cap) : ' — من غير سقف') : '';
  }
  function toolsCard(o) {
    const U = window.IBUI, K = window.IBKit; const { h, Button } = U; const VT = V(); const S = window.IBSettings; const admin = !!(S && S.can && S.can().admin);
    const links = o && typeof o.links === 'function' ? o.links() || {} : {};
    const openLinks = () => { const sp = window.IBPages.all().settings; if (sp && sp.api && sp.api.openIntegrations) sp.api.openIntegrations('ai'); };
    // decision 12 of 2026-12-23-ai-models-live.md: a linked account whose credits are all spent says «رصيده خلص» (still linked — its test stays)
    const chip = (link, id) => { const s0 = linkState(link); const s = s0 === 'on' && (ST.r.low || []).includes(id || link) ? 'low' : s0;
      return h('span', { class: 'cw-lnk st-' + s, 'data-vs-state': s }, h('i', { 'aria-hidden': 'true' }), (s === 'low' ? 'رصيده خلص' : STATE_W[s]) + (s === 'paused' && ST.r.paused[link] ? ' لحد ' + fmtWhen(ST.r.paused[link]) : '')); };
    const rows = shownTools().map((t) => { const s = linkState(t.link);
      const ways = VT.TYPES.filter((x) => !x.soon).map((x) => [x.label, VT.modelsFor(t.id, x.way).length]).filter(([, n]) => n > 0).map(([l, n]) => l + ' ' + n0(n));
      const act = s === 'on' ? Button({ size: 'sm', label: ST.testing[t.id] ? 'بنختبر…' : 'اختبار الربط', disabled: !!ST.testing[t.id] || !admin, attrs: { 'data-vs-test': t.id }, onClick: () => runTest(t) })
        : admin && s !== 'loading' ? Button({ size: 'sm', type: 'text', label: s === 'paused' ? 'افتح الربط' : 'اربطها', attrs: { 'data-vs-link': t.id }, onClick: openLinks }) : null;
      // phase ح (decision 56): Magnific's models from Magnific itself (its list kept a day) — how many and when, and «حدّث القايمة» for the admin
      const co = String(t.short || t.name).split(' ')[0]; // the company («Magnific»)
      const lv = t.live && s === 'on' ? (ST.r.live && ST.r.live[t.live] ? 'قايمة الموديلات من ' + co + ' نفسه: ' + n0(VT.tool(t.id).models.length) + ' موديل · اتقرت ' + fmtWhen(ST.r.live[t.live].at) : 'قايمة الموديلات: الأربعة الأساسية لحد ما تتقري من ' + co) : null;
      return h('div', { class: 'vs-tool', 'data-vs-tool': t.id },
        h('div', { class: 'vs-tool-h' }, h('b', null, t.name), chip(t.link, t.id)),
        h('div', { class: 'vs-tool-m t-small' }, billOf(t) + ' · ' + (ways.join(' · ') || 'مفيش موديلات')),
        lv ? h('div', { class: 'vs-tool-l t-small help', 'data-vs-live': t.id + ':' + (ST.r.live && ST.r.live[t.live] ? 'live' : 'base') }, lv, admin && t.id === 'magnific' ? Button({ type: 'text', size: 'sm', label: ST.fresh ? 'بنقرا…' : 'حدّث القايمة', disabled: !!ST.fresh, attrs: { 'data-vs-fresh': '' }, onClick: () => load(true, true) }) : null) : null,
        h('div', { class: 'vs-tool-c t-small help' }, monthLine(t)),
        h('div', { class: 'vs-tool-a' }, act),
        s === 'on' ? testLine(t, links) : null); });
    // the helpers whatever the tool (decision 34): the music and the cut — each with its account's state (the voice-over by AI went out
    // with ElevenLabs — Safwat 7 Dec; a voice-over is uploaded in the campaign's review)
    const helpers = ['music', 'cut'].map((what) => h('p', { class: 'vs-help t-small', 'data-vs-helper': what }, h('b', null, VT.WHAT[what] + ': '),
      ...(VT.HELPERS[what] || []).map((x, i) => h('span', null, i ? ' · ' : '', h('bdi', null, x.name), ' ', chip(x.link)))));
    const c = K.Section('أدوات الفيديو', [
      ST.err && !ST.r ? U.InlineNote({ kind: 'warning', children: ST.err }) : null,
      h('div', { class: 'vs-tools' }, rows),
      h('div', { class: 'vs-helpers' }, helpers),
      U.InlineNote({ children: '«اختبار الربط» قراية ببلاش بس — مفيش مقطع تجربة ولا صرف. Higgsfield مالوش نداء للرصيد في الـ API بتاعه، فرصيده على console.higgsfield.ai.' })].filter(Boolean),
    admin ? [Button({ type: 'text', size: 'sm', label: 'الربط بالمنصات', attrs: { 'data-vs-links': '' }, onClick: openLinks })] : null,
    { sub: 'كل أداة بحالة حسابها وموديلاتها وشهرها — والمربوطة ليها «اختبار الربط» بيقول المفتاح شغّال والرصيد.', th: false, cols: false });
    c.setAttribute('data-vs-tools', ''); c.setAttribute('data-set-instant', '');
    return c;
  }

  function view(o) {
    ST.redraw = o && o.redraw; if (!V()) return [];
    load();
    const out = [defaultCard(), toolsCard(o)];
    if (window.IBVideoCaps) { const cap = window.IBVideoCaps.card({ redraw: o && o.redraw }); cap.setAttribute('data-set-instant', ''); out.push(cap); }
    return out;
  }
  function summary() {
    if (!V()) return null; load(); if (!ST.r) return null;
    const def = (ST.r.def && V().shown(ST.r.def.tool) ? ST.r.def : null) || V().defaultOf({ tool: V().shown(ST.r.legacy) ? ST.r.legacy : 'magnific' });
    return { def, type: def ? typeLabel(def.way) : '', linked: shownTools().filter((t) => (ST.r.linked || []).includes(t.link)).map((t) => t.id) };
  }
  window.IBVideoSettings = { view, summary, load, WAY_TOP, SECRET_OF };
})();
