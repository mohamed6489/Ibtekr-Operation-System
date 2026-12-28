/* «البائع الذكي» — the team's page for the seller on the store's product pages (docs/superpowers/plans/2026-12-26-smart-seller.md task 3;
   decision 1: a page in the side menu under «تخيّل»). Not a block: IBPages.register('seller').
   On IBSellerLines (0310 lines · 0311 settings) and the pure rules IBSellerSay (what the store's script reads — clean, the states and their
   defaults) / IBSellerLine (a product's facts and its fingerprint). Four tabs:
   - «التشغيل والترحيب»: on / off on the store, the welcome, the offer, the free shipping and «تخيّل», the voice.
   - «حالات الزائر»: every state in the order it is tried — on / off, its words (Arabic / English) and when it may be said again.
   - «المناسبات»: the occasions by date (every year, or one year — Ramadan moves) and their words.
   - «كلام المنتجات»: each published product's line — the ones whose data changed («محتاج مراجعة») first, edited one by one; Instinct's
     file imported with a report before anything is written.
   Who edits = imagine_can_edit (the editors of «تخيّل»); anyone who sees the products reads. Nothing about a visitor is ever here. */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const L = () => window.IBSellerLines;
  const SAY = () => window.IBSellerSay;
  const SL = () => window.IBSellerLine;
  const RUN_KEYS = ['welcome', 'offer', 'freeShip', 'imagine', 'voice', 'rate', 'pitch', 'azure', 'azureVoice'];
  const SCRIPT = '<script src="https://operation-system.ibtekr.club/smart-seller.js" defer></script>';
  const st = { tab: 'run', raw: null, draft: null, may: false, loading: false, err: '', busy: '', lines: null, linesErr: '', lf: 'review', q: '', shown: 50,
    voiceStats: null, voiceAsked: false, voice: null, voiceLines: null, voiceKey: '', wordsBusy: '' };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const R = () => { if (window.IBPages.current === 'seller') window.IBPages.render('seller'); };

  async function load() {
    if (st.loading || !L()) return; st.loading = true; st.err = ''; R();
    const x = await L().settings(); st.loading = false;
    if (!x.ok) { st.err = x.message; st.raw = null; R(); return; }
    st.raw = x.data || {}; st.may = x.canEdit; st.draft = clone(SAY().clean(st.raw)); R();
    // the files' counts are asked for only when they matter (an editor, the paid voice on) — never a function call with every visit
    if (!st.voiceAsked && st.may && SAY().clean(st.raw).azure === true) { st.voiceAsked = true; voiceStats(); }
  }
  const saved = () => SAY().clean(st.raw || {});
  const pick = (o, keys) => keys.reduce((a, k) => { a[k] = o[k]; return a; }, {});
  const dirtyOf = (keys) => !!st.draft && JSON.stringify(pick(st.draft, keys)) !== JSON.stringify(pick(saved(), keys));
  const dirty = () => dirtyOf(RUN_KEYS) || dirtyOf(['states']);

  // what is written: only what differs from the defaults (a default improved in the code reaches every page that kept it)
  function slimStates(states) {
    const D = SAY().STATES, out = {};
    for (const k of SAY().ORDER) {
      const s = states[k] || {}, d = D[k] || {}, one = {};
      if (s.on === false) one.on = false;
      for (const f of ['gap', 'days', 'views']) if (s[f] != null && s[f] !== d[f]) one[f] = s[f];
      for (const f of ['ar', 'en']) if (s[f] && s[f] !== d[f]) one[f] = s[f];
      if (Object.keys(one).length) out[k] = one;
    }
    return out;
  }
  function rowWith(keys) {
    const row = clone(st.raw || {}); const d = st.draft;
    for (const k of keys) {
      if (k === 'states') row.states = slimStates(d.states);
      else if (k === 'welcome') { const W = SAY().WELCOME; const w = {}; if (d.welcome.ar && d.welcome.ar !== W.ar) w.ar = d.welcome.ar; if (d.welcome.en && d.welcome.en !== W.en) w.en = d.welcome.en; if (Object.keys(w).length) row.welcome = w; else delete row.welcome; }
      else row[k] = d[k];
    }
    return row;
  }
  async function write(row, said) {
    st.busy = 'save'; R();
    const x = await L().settingsSet(row); st.busy = '';
    if (!x.ok) { K.toast(x.message, 'error'); R(); return false; }
    const draft = st.draft; st.raw = x.data || {}; const fresh = clone(SAY().clean(st.raw));
    // keep what is still being typed on the other tab: only the keys written take the server's answer
    st.draft = draft ? Object.assign(draft, pick(fresh, Object.keys(row).concat('on'))) : fresh;
    K.toast(said, 'success'); R();
    if (!st.voiceAsked && st.may && fresh.azure === true) { st.voiceAsked = true; voiceStats(); } // the paid voice just turned on: its counts once
    return true;
  }
  const saveRun = () => write(rowWith(RUN_KEYS), 'اتحفظ — البائع هيقول الكلام الجديد على الموقع.');
  const saveStates = () => write(rowWith(['states']), 'حالات الزائر اتحفظت.');
  const turn = (v) => {
    const go = () => { const row = clone(st.raw || {}); row.on = v; write(row, v ? 'البائع الذكي اشتغل على صفحات المنتجات.' : 'البائع الذكي اتقفل — مش هيبان على الموقع.'); };
    if (!v) { go(); return; }
    K.confirm({ title: 'تشغّل البائع الذكي على الموقع؟', text: 'الأيقونة هتبان على صفحات المنتجات للزوار (في الصفحات اللي فيها سطر السكريبت) — ومفيش حاجة بتفتح أو بتتكلم لوحدها.', okLabel: 'شغّله', onOk: go });
  };

  // ------------------------------------------------------------------ fields (read-only words for a member who sees but does not edit)
  const words = (v) => h('p', { class: 't-small', style: 'margin:0;white-space:pre-wrap' }, v || '—');
  function area(id, label, val, set, o = {}) {
    if (!st.may) return h('div', { class: 'sel-ro' }, h('div', { class: 't-small sub' }, label), o.dir === 'ltr' ? h('div', { dir: 'ltr' }, words(val)) : words(val));
    const box = U.Textarea({ id, label, value: val || '', rows: o.rows || 2, maxlength: 300, help: o.help, onInput: (v) => { set(v); syncBar(); } });
    if (o.dir === 'ltr') box.querySelectorAll('textarea').forEach((t) => t.setAttribute('dir', 'ltr'));
    return box;
  }
  function text(id, label, val, set, o = {}) {
    return U.TextInput({ id, label, value: val == null ? '' : String(val), disabled: !st.may, inputmode: o.inputmode, dir: o.dir, help: o.help, suffix: o.suffix, maxlength: o.maxlength,
      onInput: (v) => { set(v); syncBar(); } });
  }
  const two = (a, b) => h('div', { class: 'row cols2' }, a, b);
  // the save line under a tab: shows the change waiting and its «حفظ» (drawn again without the whole page while typing)
  function saveBar(keys, onSave) {
    const d = dirtyOf(keys);
    return h('div', { class: 'sel-save', 'data-sel-save': keys.join(',') }, Button({ type: 'primary', label: st.busy === 'save' ? 'بنحفظ…' : 'حفظ', disabled: !d || !!st.busy, attrs: { 'data-sel-save-btn': '' }, onClick: onSave }),
      h('span', { class: 't-small sub', 'data-sel-dirty': '' }, d ? 'فيه تغييرات لسه ماتحفظتش' : 'كل حاجة محفوظة'));
  }
  function syncBar() {
    const bar = document.querySelector('#pg-seller [data-sel-save]'); if (!bar) return;
    const d = dirtyOf(bar.getAttribute('data-sel-save').split(','));
    const t = bar.querySelector('[data-sel-dirty]'); if (t) t.textContent = d ? 'فيه تغييرات لسه ماتحفظتش' : 'كل حاجة محفوظة';
    const b = bar.querySelector('[data-sel-save-btn]'); if (b) b.disabled = !d || !!st.busy;
  }

  // ------------------------------------------------------------------ «التشغيل والترحيب»
  // the Azure voices as people say them (the ids are Microsoft's; the list and the default are IBSellerSay's)
  const VOICE_ERR = { voice_off: 'الصوت المدفوع مقفول — شغّله الأول', not_linked: 'مفتاح Azure مش مربوط أو الاختبار فشل', cap: 'السقف الشهري خلص — ارفعه من «مصادر الذكاء»', busy: 'في حد تاني بيولّد دلوقتي — استنى شوية', azure: 'Azure رفض الطلب — راجع المفتاح والمنطقة', network: 'تعذّر الاتصال — جرّب تاني', storage: 'الملف اتعمل بس ماعرفناش نحفظه', row: 'الملف اتعمل بس السطر ماحفظش' };
  const AZURE_VOICE_W = { 'ar-EG-SalmaNeural': 'سلمى (مصرية)', 'ar-EG-ShakirNeural': 'شاكر (مصري)', 'ar-SA-ZariyahNeural': 'زارية (سعودية)',
    'ar-SA-HamedNeural': 'حامد (سعودي)', 'ar-AE-FatimaNeural': 'فاطمة (إماراتية)', 'ar-AE-HamdanNeural': 'حمدان (إماراتي)',
    'ar-SY-AmanyNeural': 'أماني (شامية)', 'ar-MA-MounaNeural': 'منى (مغربية)' };
  // the link's state as the settings page holds it (its api reads the cards; nothing is fetched here)
  function azureState() {
    const sp = window.IBPages.all().settings;
    const list = sp && sp.api && sp.api.integrations ? sp.api.integrations() || [] : [];
    const a = list.find((x) => x && x.id === 'azure') || null;
    const ready = !!(a && a.link && a.link.ready);
    const paused = !!(a && a.paused);
    return { ready, paused, state: paused ? 'موقوف مؤقتًا' : ready ? 'مربوط' : 'مش مربوط', test: a && a.link ? a.link.test : null,
      open: () => { const s2 = window.IBPages.all().settings; if (s2 && s2.api && s2.api.openIntegrations) s2.api.openIntegrations('ai'); else location.hash = '#settings-integrations'; } };
  }
  // the lines' audio (Safwat 27 Dec — brief-azure-voice.md §3): the files are made on the server, one a line, and the page only asks
  // for the next batch and shows how far it got. A line already made is skipped there (same words, same voice), so pressing again
  // costs nothing for what exists.
  const fnClient = () => (window.IBSupabase && window.IBSupabase.client) || null;
  async function voiceStats() {
    const cl = fnClient(); if (!cl) return;
    try { const { data, error } = await cl.functions.invoke('seller-voice', { body: { action: 'stats' } }); if (!error && data && typeof data === 'object') { st.voiceStats = data; st.voiceAsked = true; R(); } } catch (e) { /* the line says it is not known */ }
  }
  async function voiceRun() {
    const cl = fnClient(); if (!cl || (st.voice && st.voice.busy)) return;
    const stats = st.voiceStats || {};
    st.voice = { busy: true, gen: 0, skipped: 0, failed: 0, used: Number(stats.chars_used) || 0, cap: Number(stats.cap) || 0, after: 0, err: '' };
    R();
    for (let i = 0; i < 40; i++) { // 40 × 10 lines a press: 400 at most, then press again (a long run is not one stuck request)
      let r = null;
      try { const { data, error } = await cl.functions.invoke('seller-voice', { body: { action: 'gen', limit: 10, after: st.voice.after } }); r = error ? { error: 'failed' } : (data || {}); }
      catch (e) { r = { error: 'network' }; }
      if (r.error) { st.voice.err = String(r.error); break; }
      st.voice.gen += Number(r.generated) || 0; st.voice.skipped += Number(r.skipped) || 0; st.voice.failed += Number(r.failed) || 0;
      if (Number(r.used)) st.voice.used = Number(r.used); if (Number(r.cap)) st.voice.cap = Number(r.cap); if (Number(r.after)) st.voice.after = Number(r.after);
      R();
      if (!r.more) break;
    }
    st.voice.busy = false; R();
    K.toast(st.voice.err ? VOICE_ERR[st.voice.err] || ('وقفت: ' + st.voice.err) : 'اتعمل ' + st.voice.gen + ' صوت للسطور', st.voice.err ? 'error' : 'success');
    voiceStats();
  }
  // ---- a line's own audio, beside it in «كلام المنتجات» (Safwat 27 Dec): the file's state for the exact words on screen, «اسمع» for
  // the one that has it, «ولّد الصوت» for the one that has none (or whose words changed), and the same for the English line.
  const vKey = (id, lang) => id + ':' + lang;
  const voiceRowsOf = (list) => {
    const out = [];
    for (const x of list) {
      if (x.kind !== 'kept' || !x.row) continue; // only the team's own words are voiced (the auto line changes with the data)
      if (x.row.ar) out.push({ id: x.rec.id, lang: 'ar', text: String(x.row.ar) });
      if (x.row.en) out.push({ id: x.rec.id, lang: 'en', text: String(x.row.en) });
    }
    return out.slice(0, 100);
  };
  async function loadVoice(list) {
    const cl = fnClient(); if (!cl) return;
    // the paid voice off (the saved setting): no call — every line would only read «off»
    const rows = SAY().clean(st.raw).azure === true ? voiceRowsOf(list) : [];
    st.voiceKey = rows.map((r) => r.id + r.lang).join(',');
    if (!rows.length) { st.voiceLines = new Map(); R(); return; }
    try {
      const { data, error } = await cl.functions.invoke('seller-voice', { body: { action: 'state', rows } });
      if (error || !data || !Array.isArray(data.rows)) { st.voiceLines = st.voiceLines || new Map(); R(); return; }
      const m = new Map();
      for (const r of data.rows) m.set(vKey(Number(r.id), String(r.lang)), { state: String(r.state || 'none'), url: r.url ? String(r.url) : null });
      st.voiceLines = m; R();
    } catch (e) { st.voiceLines = st.voiceLines || new Map(); R(); }
  }
  let audioNow = null;
  const playVoice = (url) => {
    try {
      if (audioNow) { audioNow.pause(); audioNow = null; }
      const a = new Audio(url); audioNow = a;
      a.onended = () => { if (audioNow === a) audioNow = null; };
      a.play().catch(() => { if (audioNow === a) audioNow = null; });
    } catch (e) { K.toast('المتصفح ماعرفش يشغّل الصوت ده', 'error'); }
  };
  async function voiceOne(x, lang) {
    const cl = fnClient(); if (!cl) return;
    const k = vKey(x.rec.id, lang);
    if (!st.voiceLines) st.voiceLines = new Map();
    const had = st.voiceLines.get(k) || null;
    st.voiceLines.set(k, { state: 'busy', url: had ? had.url : null });
    R();
    let r = null;
    try { const { data, error } = await cl.functions.invoke('seller-voice', { body: { action: 'gen', only: [{ id: x.rec.id, lang }], limit: 1 } }); r = error ? { error: 'failed' } : (data || {}); }
    catch (e) { r = { error: 'network' }; }
    if (r.error) K.toast(VOICE_ERR[r.error] || ('وقفت: ' + r.error), 'error');
    else if (r.generated) K.toast('الصوت اتعمل', 'success');
    else K.toast(r.skipped ? 'السطر زي ما هو — الصوت موجود' : 'مفيش جديد', 'success');
    try {
      const { data } = await cl.functions.invoke('seller-voice', { body: { action: 'state', rows: [{ id: x.rec.id, lang, text: String(x.row[lang] || '') }] } });
      const one = data && Array.isArray(data.rows) ? data.rows[0] : null;
      if (one) st.voiceLines.set(k, { state: String(one.state || 'none'), url: one.url ? String(one.url) : null });
    } catch (e) { /* the chip keeps what it had */ }
    R(); voiceStats();
  }
  const VOICE_ST = { ok: ['success', 'صوت ✓'], stale: ['orange', 'الصوت قديم'], none: ['neutral', 'مفيش صوت'], off: ['neutral', 'الصوت مقفول'], busy: ['neutral', 'بنولّد…'] };
  // the two actions of a line, for each language: «جدّد الكلام» (a model draft, the AI cap) and the voice (its file, the characters cap).
  // The words draft opens the form with it filled — he reads it, edits it, saves it: nothing is written behind his back.
  async function regenWords(x, lang) {
    const cl = fnClient(); if (!cl) return;
    st.wordsBusy = vKey(x.rec.id, lang); R();
    let r = null;
    try {
      const { data, error } = await cl.functions.invoke('ai-content', { body: { action: 'seller_line', lang, name: x.rec.nameAr || x.rec.nameEn || '', facts: x.facts } });
      r = error ? { error: 'failed' } : (data || {});
    } catch (e) { r = { error: 'network' }; }
    st.wordsBusy = ''; R();
    if (r.error) { K.toast(r.error === 'busy' ? 'الموديل مشغول — جرّب بعد شوية' : 'ماعرفناش نكتب السطر — جرّب تاني', 'error'); return; }
    const said = String(r.line || '');
    if (!said) { K.toast('الموديل مارجّعش سطر — جرّب تاني', 'error'); return; }
    lineForm(x, { [lang]: said });
  }
  function lineActions(x) {
    return h('div', { class: 'sel-voice' }, ...[['ar', 'عربي'], ['en', 'إنجليزي']].map(([lang, label]) => {
      const text = x.row ? String(x.row[lang] || '') : '';
      const v = text && st.voiceLines ? st.voiceLines.get(vKey(x.rec.id, lang)) : null;
      const state = !text ? 'none' : v ? v.state : 'none';
      const t = !text ? ['neutral', 'مفيش صوت'] : (VOICE_ST[state] || VOICE_ST.none);
      const busy = st.wordsBusy === vKey(x.rec.id, lang);
      return h('span', { class: 'sel-voice-b', 'data-sel-voice-b': vKey(x.rec.id, lang) + ':' + state },
        K.Tag(t[0], label + ': ' + t[1]),
        state === 'ok' && v && v.url ? Button({ size: 'sm', type: 'text', icon: 'play', label: 'اسمع', attrs: { 'data-sel-voice-play': vKey(x.rec.id, lang) }, onClick: () => playVoice(v.url) }) : null,
        st.may && text && (state === 'none' || state === 'stale') ? Button({ size: 'sm', type: 'text', label: 'ولّد الصوت', attrs: { 'data-sel-voice-one': vKey(x.rec.id, lang) }, onClick: () => voiceOne(x, lang) }) : null,
        st.may ? Button({ size: 'sm', type: 'text', label: busy ? 'بيكتب…' : 'جدّد الكلام', disabled: busy, attrs: { 'data-sel-words': vKey(x.rec.id, lang) }, onClick: () => regenWords(x, lang) }) : null);
    }));
  }

  function speak(line, lang) {
    const S = window.speechSynthesis; if (!S || !window.SpeechSynthesisUtterance) { K.toast('المتصفح ده مالوش صوت — جرّب من متصفح تاني.', 'error'); return; }
    S.cancel(); const u = new window.SpeechSynthesisUtterance(line); u.lang = lang === 'en' ? 'en-US' : 'ar-EG'; u.rate = st.draft.rate; u.pitch = st.draft.pitch;
    const v = (S.getVoices() || []).find((x) => String(x.lang || '').toLowerCase().startsWith(lang === 'en' ? 'en' : 'ar')); if (v) u.voice = v; S.speak(u);
  }
  function runTab() {
    const d = st.draft, on = !!saved().on;
    const copy = () => { try { navigator.clipboard.writeText(SCRIPT).then(() => K.toast('السطر اتنسخ', 'success'), () => K.toast('النسخ ماتمش — حدد السطر وانسخه بإيدك', 'error')); } catch (e) { K.toast('النسخ ماتمش — حدد السطر وانسخه بإيدك', 'error'); } };
    const onCard = K.Section('البائع على الموقع', [
      K.Switch({ id: 'sel-on', label: 'البائع شغّال على صفحات المنتجات', checked: on, disabled: !st.may || !!st.busy,
        help: on ? 'الأيقونة بتبان للزوار على صفحة كل منتج — الضغطة عليها بتفتح الكلام' : 'مقفول: مفيش حاجة بتبان على الموقع حتى لو السطر موجود', onChange: turn }),
      h('div', { class: 'sel-ro' }, h('div', { class: 't-small sub' }, 'السطر اللي بيتحط في الموقع مرة واحدة (في كل الصفحات):'),
        h('code', { class: 'sel-code', dir: 'ltr', 'data-sel-script': '' }, SCRIPT)),
      U.InlineNote({ children: 'من غير ذكاء اصطناعي ولا فلوس مع أي زيارة: الكلام مكتوب هنا، والصوت من متصفح الزائر بعد ما يدوس بس. وكل اللي بيتعرف عن الزائر (السلة · بعد الطلب · عيد الميلاد) على جهازه هو بس.' })],
      [Button({ size: 'sm', icon: 'link', label: 'انسخ السطر', attrs: { 'data-sel-copy': '' }, onClick: copy })], { th: false, cols: false });
    onCard.setAttribute('data-set-instant', '');
    const welcome = K.Section('الترحيب', [
      area('sel-w-ar', 'بالعربي', d.welcome.ar, (v) => { d.welcome.ar = v; }, { help: 'أول كلام بيسمعه الزائر في أول زيارة — والضمان هنا بس، مش في كلام كل منتج.' }),
      area('sel-w-en', 'بالإنجليزي', d.welcome.en, (v) => { d.welcome.en = v; }, { dir: 'ltr' })],
      [Button({ size: 'sm', icon: 'play', label: 'اسمع الترحيب', attrs: { 'data-sel-hear': '' }, onClick: () => speak(d.welcome.ar, 'ar') })], { th: false, cols: false });
    const offer = K.Section('العرض', [
      area('sel-o-ar', 'بالعربي', d.offer.ar, (v) => { d.offer.ar = v; }, { help: 'اختياري — بيتقال مع الترحيب وللزائر الراجع مرة في اليوم، ومن غير وعد خصم مش موجود.' }),
      area('sel-o-en', 'بالإنجليزي', d.offer.en, (v) => { d.offer.en = v; }, { dir: 'ltr' }),
      st.may ? U.DateField({ id: 'sel-o-until', label: 'لحد يوم (اختياري)', value: d.offer.until || '', today: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()),
        help: 'آخر يوم الزائر بيسمع «آخر يوم:» قبل العرض — وبعده العرض مابيتقالش.', onChange: (v) => { d.offer.until = v || ''; R(); } })
        : h('div', { class: 'sel-ro' }, h('div', { class: 't-small sub' }, 'لحد يوم'), words(d.offer.until))], null, { th: false, cols: false });
    const more = K.Section('الشحن المجاني وتخيّل', [two(
      text('sel-ship', 'حد الشحن المجاني (ج.م)', d.freeShip || '', (v) => { d.freeShip = Math.max(0, Math.min(1e6, Math.round(Number(String(v).replace(/[^\d.]/g, '')) || 0))); }, { inputmode: 'numeric', dir: 'ltr', help: 'لما الزائر عنده سلة أقل منه بيسمع «فاضلك … وشحنك ببلاش». صفر = الحالة دي مابتتقالش.' }),
      text('sel-imagine', 'لينك «تخيّل»', d.imagine, (v) => { d.imagine = String(v).trim(); }, { dir: 'ltr', maxlength: 300, help: 'زرار «جرّب تخيّل» للزائر اللي لفّ على منتجات كتير — لينك يبدأ بـ https://. فاضي = من غير زرار.' }))], null, { th: false, cols: false });
    // the paid voice (Safwat 27 Dec — brief-azure-voice.md): its key is written in «الإعدادات › الربط بالمنصات» like every other platform
    // key, so this page never holds one. What it shows is the link's state, and what it edits is the voice itself.
    const AZ = azureState();
    const rates = [['0.8', 'أبطأ'], ['0.9', 'هادي'], ['1', 'عادي'], ['1.1', 'أسرع شوية'], ['1.25', 'سريع']];
    const pitches = [['0.8', 'أتقل'], ['0.9', 'تقيل شوية'], ['1', 'عادي'], ['1.1', 'أخف شوية'], ['1.25', 'أخف']];
    const near = (list, v) => list.reduce((a, b) => (Math.abs(Number(b[0]) - v) < Math.abs(Number(a[0]) - v) ? b : a))[0];
    const voice = K.Section('الصوت', [
      K.Switch({ id: 'sel-voice', label: 'الزائر يقدر يسمع الكلام', checked: d.voice, disabled: !st.may, help: 'صوت متصفح الزائر نفسه (ببلاش) — بعد ما يدوس بس، وجنبه «اسكت» بيفتكرها جهازه.', onChange: (v) => { d.voice = v; R(); } }),
      two(U.Select({ id: 'sel-rate', label: 'السرعة', value: near(rates, d.rate), search: false, disabled: !st.may, options: rates.map(([value, label]) => ({ value, label })), onChange: (v) => { d.rate = Number(v); R(); } }),
        U.Select({ id: 'sel-pitch', label: 'طبقة الصوت', value: near(pitches, d.pitch), search: false, disabled: !st.may, options: pitches.map(([value, label]) => ({ value, label })), onChange: (v) => { d.pitch = Number(v); R(); } })),
      // ---- the paid voice: Azure Speech (Safwat 27 Dec). The link is opened, never typed here; the switch is locked until it is ready.
      h('div', { class: 'sel-ro', 'data-sel-azure': AZ.state },
        h('div', { class: 't-small sub' }, 'صوت Azure (الصوت المدفوع)'),
        h('div', { class: 'acts-inline start' }, K.Tag(AZ.paused ? 'orange' : AZ.ready ? 'success' : 'neutral', AZ.state),
          h('span', { class: 't-small help' }, AZ.test && AZ.test.ok ? 'آخر اختبار: ' + (AZ.test.account || 'تمام') : 'المفتاح بيتحط في «الإعدادات › الربط بالمنصات» — مش هنا.'),
          st.may ? Button({ size: 'sm', type: 'text', label: 'افتح الربط', attrs: { 'data-sel-azure-link': '' }, onClick: AZ.open }) : null)),
      K.Switch({ id: 'sel-azure', label: 'الصوت المدفوع شغّال', checked: !!d.azure, disabled: !st.may || !AZ.ready || AZ.paused,
        help: AZ.ready && !AZ.paused ? 'الصوت بيتولّد على السيرفر ويتحفظ مرة لكل سطر — الزائر بيسمعه بعد ما يدوس بس، ومفيش نداء لـ Azure مع كل زيارة.'
          : 'مقفول لحد ما المفتاح يتربط ويعدّي الاختبار من «الربط بالمنصات».', onChange: (v) => { d.azure = v; R(); } }),
      U.Select({ id: 'sel-azure-voice', label: 'صوت Azure', value: d.azureVoice, search: false, disabled: !st.may || !d.azure,
        options: (SAY().AZURE_VOICES || []).map((v) => ({ value: v, label: AZURE_VOICE_W[v] || v })), onChange: (v) => { d.azureVoice = v; R(); } }),
      // the files themselves: how many lines have one, the month's characters, and one button that makes the rest in batches
      h('div', { class: 'sel-ro', 'data-sel-voice': st.voiceStats ? 'stats' : 'none' },
        h('div', { class: 't-small sub' }, 'أصوات السطور'),
        h('div', { class: 't-small' }, st.voiceStats
          ? 'في صوت لـ ' + Number(st.voiceStats.done || 0) + ' سطر · الشهر ده ' + Number(st.voiceStats.chars_used || 0) + ' حرف' + (st.voiceStats.cap != null ? ' من ' + Number(st.voiceStats.cap) : '')
          : (!d.azure ? 'شغّل الصوت المدفوع الأول — الأصوات بتتعمل مرة لكل سطر' : st.voiceAsked ? 'الحالة مش ظاهرة دلوقتي' : 'بنقرا الحالة…')),
        st.voice && st.voice.busy ? h('div', { class: 't-small help', 'data-sel-voice-run': 'busy' }, 'بنجهّز… اتعمل ' + st.voice.gen + ' · اتخطّى ' + st.voice.skipped + ' · فشل ' + st.voice.failed) : null,
        st.voice && !st.voice.busy && (st.voice.gen || st.voice.err) ? h('div', { class: 't-small help', 'data-sel-voice-run': st.voice.err || 'done' }, st.voice.err ? (VOICE_ERR[st.voice.err] || st.voice.err) : ('خلص: ' + st.voice.gen + ' صوت جديد · ' + st.voice.skipped + ' كان موجود')) : null),
      st.may && d.azure && AZ.ready && !AZ.paused ? Button({ size: 'sm', type: 'text', label: st.voice && st.voice.busy ? 'بنولّد…' : 'ولّد أصوات السطور', disabled: !!(st.voice && st.voice.busy), attrs: { 'data-sel-voice-gen': '' }, onClick: voiceRun }) : null],
      null, { th: false, cols: false });
    return [onCard, welcome, offer, more, voice, st.may ? saveBar(RUN_KEYS, saveRun) : null];
  }

  // ------------------------------------------------------------------ «حالات الزائر»
  const GAPS = [[1, 'كل ساعة'], [6, 'بعد 6 ساعات'], [12, 'بعد 12 ساعة'], [24, 'بعد يوم'], [48, 'بعد يومين'], [72, 'بعد 3 أيام'], [96, 'بعد 4 أيام'], [168, 'بعد أسبوع'], [336, 'بعد أسبوعين'], [720, 'بعد شهر']];
  const HOW = {
    order: 'الزائر وصل لصفحة «شكرًا لطلبك» من جهازه — بيتقال في الأيام اللي بعدها.',
    checkout: 'فتح صفحة الدفع وماوصلش لـ «شكرًا لطلبك».',
    birthday: 'الزائر قال عيد ميلاده للبائع (بيتسأل مرة من تاني زيارة، ومحفوظ على جهازه بس) — بيتقال في الأيام حواليه.',
    cart: 'سلة الموقع فيها حاجة (من هيدر الموقع نفسه).',
    ship: 'السلة أقل من «حد الشحن المجاني» — {المبلغ} = الفرق.',
    drop: 'سعر القطعة أقل من آخر مرة الزائر شافها.',
    back: 'القطعة كانت خلصانة لما شافها ورجعت متاحة.',
    occasion: 'النهارده في مناسبة من تاب «المناسبات» — الكلام من هناك.',
    again: 'رجع لنفس القطعة في زيارة تانية.',
    many: 'شاف قطع كتير في نفس الزيارة — وفيه زرار «جرّب تخيّل» لو اللينك موجود.',
    returning: 'زائر جه قبل كده.',
    first: 'أول زيارة: الترحيب نفسه (من التاب الأول) والعرض لو فيه.',
  };
  function statesTab() {
    const D = SAY().STATES, d = st.draft.states;
    const intro = U.InlineNote({ children: 'البائع بيقول حاجة واحدة بس في الزيارة — أول حالة شغّالة بالترتيب ده — ومش بيكرر نفس الحالة قبل مدتها. [الاسم] بيتشال لو مش معروف (عمره ما بيتخمّن)، و{المبلغ} بيتحط لوحده.' });
    const cards = SAY().ORDER.map((k, i) => {
      const s = d[k], def = D[k];
      const body = [K.Switch({ id: 'sel-st-' + k, label: 'بتتقال', checked: s.on !== false, disabled: !st.may, help: HOW[k], onChange: (v) => { s.on = v; R(); } })];
      if (def.ar) body.push(two(area('sel-st-' + k + '-ar', 'بالعربي', s.ar, (v) => { s.ar = v; }), area('sel-st-' + k + '-en', 'بالإنجليزي', s.en, (v) => { s.en = v; }, { dir: 'ltr' })));
      const nums = [];
      if (def.gap != null) nums.push(U.Select({ id: 'sel-st-' + k + '-gap', label: 'تتقال تاني', search: false, disabled: !st.may, value: String(GAPS.reduce((a, b) => (Math.abs(b[0] - s.gap) < Math.abs(a[0] - s.gap) ? b : a))[0]),
        options: GAPS.map(([v, l]) => ({ value: String(v), label: l })), onChange: (v) => { s.gap = Number(v); R(); } }));
      if (def.days != null) nums.push(text('sel-st-' + k + '-days', k === 'birthday' ? 'كام يوم قبله وبعده' : 'لحد كام يوم', s.days, (v) => { s.days = Math.max(1, Math.min(60, Math.round(Number(v)) || def.days)); }, { inputmode: 'numeric', dir: 'ltr' }));
      if (def.views != null) nums.push(text('sel-st-' + k + '-views', 'من كام قطعة', s.views, (v) => { s.views = Math.max(2, Math.min(50, Math.round(Number(v)) || def.views)); }, { inputmode: 'numeric', dir: 'ltr' }));
      body.push(...nums); // one under the other: a list and a number field side by side differ in height on a tablet's touch sizes
      const sec = K.Section(def.name, body, null, { th: false, cols: false, sub: (i + 1) + ' من ' + SAY().ORDER.length });
      sec.setAttribute('data-sel-state', k); return sec;
    });
    return [intro].concat(cards, st.may ? saveBar(['states'], saveStates) : null);
  }

  // ------------------------------------------------------------------ «المناسبات»
  const MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const dayText = (x) => { const m = /^(\d{4}-)?(\d{2})-(\d{2})$/.exec(x || ''); if (!m) return '—'; return Number(m[3]) + ' ' + MON[Number(m[2]) - 1] + (m[1] ? ' ' + m[1].slice(0, 4) : ''); };
  const FIXED = [{ name: 'رأس السنة', from: '01-01', to: '01-01', ar: 'كل سنة وانت طيب — سنة حلوة عليك وعلى بيتك.', en: 'Happy New Year — a lovely year to you and your home.' },
    { name: 'عيد الحب', from: '02-14', to: '02-14', ar: 'هدية بإيد مصرية تفرّح اللي بتحبه.', en: 'A handmade gift for someone you love.' },
    { name: 'عيد الأم', from: '03-14', to: '03-21', ar: 'عيد الأم قرّب — هدية بإيدين مصرية تفرّحها.', en: "Mother's Day is near — a handmade gift to make her smile." }];
  const writeOcc = (list, said) => { const row = clone(st.raw || {}); row.occasions = list; st.draft.occasions = clone(list); return write(row, said); };
  function occForm(i) {
    const list = clone(saved().occasions); const o = i == null ? { name: '', from: '', to: '', ar: '', en: '' } : list[i];
    const yearly = !/^\d{4}-/.test(o.from || ''); const iso = (x, y) => (!x ? '' : /^\d{4}-/.test(x) ? x : y + '-' + x);
    const y = new Date().getFullYear();
    K.form({ title: i == null ? 'مناسبة جديدة' : 'تعديل المناسبة', values: { name: o.name, kind: yearly ? 'yearly' : 'once', from: iso(o.from, y), to: iso(o.to || o.from, y), ar: o.ar, en: o.en || '' },
      fields: (f, errs, set) => [
        K.field.text('name', 'اسم المناسبة', f, errs, set, { maxlength: 60, help: 'للفريق بس — مابيتقالش للزائر.' }),
        K.field.select('kind', 'بتتكرر', [{ value: 'yearly', label: 'كل سنة في نفس اليوم' }, { value: 'once', label: 'السنة دي بس (زي رمضان والعيد)' }], f, errs, set),
        K.two(K.field.date('from', 'من يوم', f, errs, set), K.field.date('to', 'لحد يوم', f, errs, set)),
        K.field.area('ar', 'الكلام بالعربي', f, errs, set, { maxlength: 300, rows: 2 }),
        K.field.area('en', 'الكلام بالإنجليزي (اختياري)', f, errs, set, { maxlength: 300, rows: 2 })],
      validate: (f) => {
        const e = K.req(f, ['name', 'from', 'ar'], { from: 'اختار أول يوم' });
        if (f.to && f.from && f.to < f.from && f.kind === 'once') e.to = 'آخر يوم قبل أول يوم';
        if (/[<>]/.test((f.name || '') + (f.ar || '') + (f.en || ''))) e.ar = 'من غير < >';
        return e;
      },
      submit: (f) => {
        const md = (x) => (x ? x.slice(5) : ''); const one = { name: f.name.trim(), from: f.kind === 'yearly' ? md(f.from) : f.from, to: f.to ? (f.kind === 'yearly' ? md(f.to) : f.to) : '', ar: f.ar.trim(), en: (f.en || '').trim() };
        if (i == null) { if (list.length >= 20) { K.toast('20 مناسبة بالكتير', 'error'); return false; } list.push(one); } else list[i] = one;
        writeOcc(list, i == null ? 'المناسبة اتضافت' : 'المناسبة اتعدّلت');
      } });
  }
  function occasionsTab() {
    const list = saved().occasions;
    const rows = list.map((o, i) => [h('b', null, o.name || '—'), dayText(o.from), o.to && o.to !== o.from ? dayText(o.to) : '—', /^\d{4}-/.test(o.from) ? 'السنة دي بس' : 'كل سنة',
      h('span', { class: 't-small' }, o.ar),
      st.may ? K.RowMenu([{ label: 'تعديل', icon: 'edit', run: () => occForm(i) },
        { label: 'حذف', icon: 'trash', danger: true, run: () => K.confirm({ title: 'تحذف «' + o.name + '»؟', okLabel: 'احذف', okType: 'danger', onOk: () => writeOcc(list.filter((_, j) => j !== i), 'المناسبة اتحذفت') }) }]) : '']);
    const addFixed = () => { const have = new Set(list.map((o) => o.from)); const add = FIXED.filter((o) => !have.has(o.from)); writeOcc(list.concat(add).slice(0, 20), add.length ? 'اتضاف ' + add.length + ' مناسبة' : 'موجودين قبل كده'); };
    const acts = st.may ? [Button({ size: 'sm', label: 'ضيف المناسبات الثابتة', attrs: { 'data-sel-occ-fixed': '' }, disabled: !!st.busy, onClick: addFixed }),
      Button({ size: 'sm', type: 'primary', icon: 'plus', label: 'مناسبة جديدة', attrs: { 'data-sel-occ-add': '' }, disabled: !!st.busy || list.length >= 20, onClick: () => occForm(null) })] : null;
    const body = list.length ? U.Table({ cls: 'dt', caption: 'المناسبات', headers: ['المناسبة', 'من', 'لحد', 'بتتكرر', 'الكلام', ''], rows })
      : K.Empty('لسه مفيش مناسبات', 'رمضان والعيد بيتغيّروا كل سنة — ضيفهم بتاريخ السنة دي. والثابتة (رأس السنة · عيد الحب · عيد الأم) بضغطة.');
    return [K.TableSection({ title: 'المناسبات', sub: 'أيام بكلام مخصوص — في أيامها البائع بيقول كلامها (مرة في اليوم بالكتير)', actions: acts, body, th: false })];
  }

  // ------------------------------------------------------------------ «كلام المنتجات»
  const P = () => window.IBProducts;
  async function loadLines() {
    if (st.busy === 'lines' || !L()) return; st.busy = 'lines'; st.linesErr = '';
    if (P() && P().ensure) P().ensure();
    const x = await L().all(); st.busy = '';
    st.lines = x.ok ? new Map(x.rows.map((r) => [Number(r.product_id), r])) : new Map(); st.linesErr = x.ok ? '' : x.message; R();
  }
  const factsOf = (rec) => SL().factsOf({ name: rec.nameAr || rec.nameEn, attrs: rec.attrs, brand: rec.brands, best: SL().bestOf(rec.cats) });
  function catalog() {
    const recs = (P() && P().list ? P().list() : []).filter((r) => r.siteStatus === 'publish' && r.lang !== 'ar');
    return recs.map((rec) => { const row = st.lines.get(rec.id) || null; const f = factsOf(rec); const now = SL().pick(row, f, 'ar');
      return { rec, row, facts: f, said: now.text, kind: now.stale ? 'review' : row ? 'kept' : 'auto' }; });
  }
  const FROM = { instinct: 'إنستينكت', manual: 'الفريق', auto: 'تلقائي' };
  function lineForm(it, pre) {
    const auto = { ar: SL().autoLine(it.facts, 'ar'), en: SL().autoLine(it.facts, 'en') };
    const m = K.form({ title: it.rec.nameAr || it.rec.nameEn || ('منتج #' + it.rec.id), values: { ar: (pre && pre.ar) || (it.row && it.row.ar) || '', en: (pre && pre.en) || (it.row && it.row.en) || '' }, wide: true,
      note: () => h('div', { class: 'stack' }, pre ? U.InlineNote({ children: 'مسودة من الموديل — اقراها وعدّلها زي ما تحب، وهي ماتحفظش غير لما تدوس «حفظ».' }) : null,
        it.kind === 'review' ? U.InlineNote({ kind: 'warning', children: 'بيانات المنتج (مقاس · لون · خامة · براند · ستايل · الأكثر مبيعًا) اتغيّرت من ساعة ما الكلام ده اتكتب — فالبائع بيقول التلقائي لحد ما تراجعه وتحفظ.' }) : null,
        h('div', { class: 'sel-ro' }, h('div', { class: 't-small sub' }, 'التلقائي من بيانات المنتج:'), words(auto.ar))),
      fields: (f, errs, set) => [K.field.area('ar', 'الكلام بالعربي', f, errs, set, { maxlength: 600, rows: 3, help: 'جملتين بالمصري عن القطعة من بياناتها — من غير «أفضل» ولا أسعار ولا وعود. الضمان في الترحيب مش هنا.' }),
        K.field.area('en', 'بالإنجليزي (اختياري)', f, errs, set, { maxlength: 600, rows: 3 })],
      validate: (f) => { const e = K.req(f, ['ar'], { ar: 'اكتب الكلام بالعربي — أو «رجّع التلقائي»' }); if (/[<>]/.test(f.ar + f.en)) e.ar = 'من غير < >'; return e; },
      extraFooter: () => (it.row ? Button({ label: 'رجّع التلقائي', attrs: { 'data-sel-line-auto': '' }, onClick: async () => { const x = await L().remove(it.rec.id); if (!x.ok) { K.toast(x.message, 'error'); return; } st.lines.delete(it.rec.id); st.voiceLines = null; st.voiceKey = ''; m.close(); K.toast('البائع هيقول التلقائي على المنتج ده', 'success'); R(); } }) : null),
      submit: (f) => { L().save(it.rec.id, { ar: f.ar, en: f.en }, it.facts).then(async (x) => { if (!x.ok) { K.toast(x.message, 'error'); return; } const r = await L().get(it.rec.id, true); if (r.ok && r.row) st.lines.set(it.rec.id, r.row); st.voiceLines = null; st.voiceKey = ''; K.toast('اتحفظ — هيتقال على صفحة المنتج', 'success'); R(); }); } });
  }
  // Instinct's file (the array of { id, ar, en, … } or the map { id: { ar, en } }) → a report, then the write
  function rowsOfFile(json) {
    const list = Array.isArray(json) ? json : json && typeof json === 'object' ? Object.entries(json).map(([id, v]) => Object.assign({ id }, v)) : [];
    return list.map((x) => ({ id: Number(x && (x.id != null ? x.id : x.product_id)), ar: String((x && x.ar) || '').trim(), en: String((x && x.en) || '').trim() }));
  }
  function importFile(file) {
    const rd = new FileReader();
    rd.onload = () => {
      let json = null; try { json = JSON.parse(String(rd.result || '').replace(/^\uFEFF/, '')); } catch (e) { K.toast('الملف ده مش JSON سليم', 'error'); return; }
      const rows = rowsOfFile(json); const all = P() && P().list ? P().list() : []; const byId = new Map(all.map((r) => [r.id, r])); const byAr = new Map(all.filter((r) => r.arId).map((r) => [r.arId, r]));
      const ok = [], missing = [], bad = []; let kept = 0;
      for (const x of rows) {
        if (!Number.isInteger(x.id) || x.id <= 0 || !x.ar || x.ar.length > 600 || x.en.length > 600 || /[<>]/.test(x.ar + x.en)) { bad.push(x.id); continue; }
        const rec = byId.get(x.id) || byAr.get(x.id); if (!rec) { missing.push(x.id); continue; }
        const had = st.lines.get(rec.id); if (had && had.source === 'manual') kept += 1;
        ok.push({ id: rec.id, ar: x.ar, en: x.en || null, source: 'instinct', basis: SL().basisOf(factsOf(rec)) });
      }
      const n = (v) => K.n0(v);
      const m = U.Modal({ title: 'استيراد كلام إنستينكت', body: [h('div', { class: 'cards', 'data-sel-import': '' }, K.Stat('في الملف', n(rows.length)), K.Stat('هيتحفظ', n(ok.length - kept)), K.Stat('مش في المنتجات عندنا', n(missing.length)), K.Stat('مرفوض', n(bad.length))),
        kept ? U.InlineNote({ children: n(kept) + ' منتج عليه كلام مكتوب بإيد الفريق — بيفضل زي ما هو.' }) : null,
        missing.length ? U.InlineNote({ kind: 'warning', children: 'أرقام مش لاقيينها في المنتجات (اتمسحت أو لسه ماتسحبتش): ' + missing.slice(0, 12).join('، ') + (missing.length > 12 ? ' …' : '') }) : null,
        bad.length ? U.InlineNote({ kind: 'warning', children: 'سطور فاضية أو أطول من 600 حرف أو فيها < > — مش هتدخل.' }) : null,
        U.InlineNote({ children: 'الكلام بيتحفظ ببصمة بيانات كل منتج دلوقتي — لو المنتج اتغيّر بعدين بيبان «محتاج مراجعة» ومايتقالش.' })].filter(Boolean),
        footer: [Button({ label: 'إلغاء', onClick: () => m.close() }), Button({ type: 'primary', label: 'استورد', disabled: !(ok.length - kept), attrs: { 'data-sel-import-go': '' }, onClick: async () => {
          m.close(); const x = await L().put(ok, false); if (!x.ok) { K.toast(x.message, 'error'); return; }
          K.toast('اتحفظ ' + n(x.saved) + ' سطر' + (x.kept ? ' — وفضل ' + n(x.kept) + ' مكتوب بإيد الفريق' : ''), 'success'); st.lines = null; R(); } })] });
    };
    rd.readAsText(file);
  }
  // its own search over every product (the kit's «بحث» would only see the 50 drawn)
  const noTq = (el) => { el.setAttribute('data-no-tq', ''); el.setAttribute('data-no-cols', ''); return el; }; // and its own order (to review first): no kit sort / columns
  function linesTab() {
    if (st.lines === null) { if (st.busy !== 'lines') setTimeout(loadLines); return [K.Empty('بنحمّل كلام المنتجات…', '')]; }
    if (st.linesErr) return [U.InlineNote({ kind: 'error', children: st.linesErr, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: () => { st.lines = null; R(); } }) })];
    const ps = P() && P().state ? P().state() : 'ready';
    if (ps === 'idle' || ps === 'loading') { if (ps === 'idle' && P().ensure) P().ensure(); return [K.Empty('بنحمّل المنتجات…', '')]; }
    const all = catalog(); const c = { review: 0, kept: 0, auto: 0 }; all.forEach((x) => { c[x.kind] += 1; });
    if (st.lf === 'review' && !c.review) st.lf = 'all';
    const q = K.foldAr ? K.foldAr(st.q.trim()) : st.q.trim();
    const shown = all.filter((x) => (st.lf === 'all' || x.kind === st.lf) && (!q || (K.foldAr ? K.foldAr : (s) => s)([x.rec.nameAr, x.rec.nameEn, x.rec.sku, String(x.rec.id)].join(' ')).includes(q)))
      .sort((a, b) => (a.kind === 'review' ? 0 : 1) - (b.kind === 'review' ? 0 : 1) || b.rec.id - a.rec.id);
    const wantVoice = SAY().clean(st.raw).azure !== true ? '' : voiceRowsOf(shown.slice(0, st.shown)).map((r) => r.id + r.lang).join(',');
    if (st.voiceKey !== wantVoice) setTimeout(() => loadVoice(shown.slice(0, st.shown)), 0);
    const cards = h('div', { class: 'cards' }, K.Stat('المنتجات المنشورة', K.n0(all.length)), K.Stat('عليها كلام محفوظ', K.n0(c.kept)), K.Stat('محتاج مراجعة', K.n0(c.review)), K.Stat('بيتقال التلقائي', K.n0(c.auto)));
    const tag = (x) => (x.kind === 'review' ? K.Tag('orange', 'محتاج مراجعة') : x.kind === 'kept' ? K.Tag('success', FROM[x.row.source] || 'محفوظ') : K.Tag('neutral', 'تلقائي'));
    const rows = shown.slice(0, st.shown).map((x) => [h('div', { class: 'sel-prod' }, h('b', null, x.rec.nameAr || x.rec.nameEn || '—'), h('span', { class: 't-small sub', dir: 'ltr' }, x.rec.sku || ('#' + x.rec.id))),
      h('div', { class: 'sel-say' }, h('span', { class: 't-small sel-said' }, x.said),
        x.row && x.row.en ? h('span', { class: 't-small sel-said-en', dir: 'ltr' }, x.row.en) : null, lineActions(x)), tag(x), st.may ? Button({ size: 'sm', label: x.kind === 'review' ? 'راجع' : 'تعديل', attrs: { 'data-sel-line': String(x.rec.id) }, onClick: () => lineForm(x) }) : '']);
    const tabs = K.SubTabs({ label: 'كلام المنتجات', active: st.lf, onChange: (id) => { st.lf = id; st.shown = 50; R(); },
      items: [{ id: 'review', label: 'محتاج مراجعة', count: c.review }, { id: 'all', label: 'كله', count: all.length }, { id: 'auto', label: 'من غير كلام', count: c.auto }] });
    const pickFile = () => { const inp = h('input', { type: 'file', accept: '.json,application/json', class: 'sr-file', onChange: () => { if (inp.files[0]) importFile(inp.files[0]); inp.remove(); } }); document.body.append(inp); inp.click(); };
    const acts = st.may ? [Button({ size: 'sm', icon: 'download', label: 'استيراد ملف إنستينكت', attrs: { 'data-sel-import-btn': '' }, onClick: pickFile })] : null;
    const search = U.TextInput({ id: 'sel-q', label: 'دوّر على منتج', value: st.q, placeholder: 'الاسم أو الـ SKU', onInput: (v) => { st.q = v; st.shown = 50; R(); } });
    const body = [tabs, h('div', { class: 'sel-tools' }, search),
      shown.length ? U.Table({ cls: 'dt', caption: 'كلام كل منتج', headers: ['المنتج', 'اللي بيتقال دلوقتي', 'الحالة', ''], rows }) : K.Empty('مفيش منتجات هنا', st.q ? 'جرّب كلمة تانية.' : 'كل المنتجات كلامها مظبوط.'),
      shown.length > st.shown ? Button({ label: 'وريني كمان (' + K.n0(shown.length - st.shown) + ')', attrs: { 'data-sel-more': '' }, onClick: () => { st.shown += 50; R(); } }) : null];
    return [cards, U.InlineNote({ children: 'كل منتج منشور البائع بيقول عنه جملة: المكتوب لو بيانات المنتج زي ما هي، وإلا التلقائي من البيانات. السعر و«الأكثر مبيعًا» والمخزون بيتقروا وقت العرض — مش جوه الكلام.' }),
      U.InlineNote({ children: '«جدّد الكلام» نداء موديل — بيتحسب على سقف الـ AI الشهري زي أي كتابة، وبيفتح مسودة تراجعها قبل الحفظ. «ولّد الصوت» بيعمل ملف الصوت للسطر (سقفه بالحروف في تاب «التشغيل والترحيب»). السطر اللي الكلام فيه اتغيّر بيبان «الصوت قديم» لحد ما يتولّد تاني.' }),
      noTq(K.TableSection({ title: 'كلام كل منتج', actions: acts, body, noun: ['منتج', 'المنتجات'], count: [Math.min(shown.length, st.shown), all.length] }))];
  }

  // ------------------------------------------------------------------ «مشاكل الكتالوج» (task 4): Instinct's report, for review by hand
  const IS = () => window.IBSellerIssues;
  const issueRec = (r) => ({ id: r.id, name: r.nameEn || r.nameAr, rawName: r.nameEn || r.nameAr || '', size: (r.attrs && r.attrs.size) || [], colors: (r.attrs && r.attrs.colors) || [],
    material: (r.attrs && r.attrs.material) || [], price: r.sale != null ? r.sale : r.price, sku: r.sku });
  const ST_TAG = { same: ['orange', 'لسه زي ما هي'], changed: ['success', 'اتغيّرت من ساعتها'], gone: ['neutral', 'مش موجود في المنتجات'] };
  // the product's page, with «رجوع» back here (as the chats do)
  const openProduct = (id) => { const PP = window.IBPages && window.IBPages.all ? window.IBPages.all().products : null; if (PP && PP.api && PP.api.backFrom) PP.api.backFrom(id, 'seller-' + st.tab, 'رجوع لمشاكل الكتالوج'); window.location.hash = 'products-edit-' + id; };
  function prodBtn(rec, id, state) {
    const t = ST_TAG[state];
    return h('div', { class: 'sel-iss-p', 'data-sel-iss-p': String(id) }, rec ? Button({ size: 'sm', label: (rec.name || ('#' + id)).slice(0, 48), attrs: { title: 'افتح المنتج — ' + (rec.sku || id) }, onClick: () => openProduct(id) })
      : h('span', { class: 't-small sub', dir: 'ltr' }, '#' + id), t ? K.Tag(t[0], t[1]) : null);
  }
  function issuesTab() {
    const ps = P() && P().state ? P().state() : 'ready';
    if (ps === 'idle' || ps === 'loading') { if (ps === 'idle' && P().ensure) P().ensure(); return [K.Empty('بنحمّل المنتجات…', '')]; }
    const all = (P() && P().list ? P().list() : []); const byId = new Map(all.map((r) => [r.id, issueRec(r)]));
    let named = 0, same = 0, changed = 0;
    const secs = IS().SECTIONS.map((sec) => {
      const items = sec.items.map((it) => {
        const prods = it.ids.map((id) => { const rec = byId.get(id) || null; const stt = IS().stateOf(it, rec); named += 1; if (stt === 'same') same += 1; if (stt === 'changed') changed += 1; return prodBtn(rec, id, stt); });
        return h('li', { class: 'sel-iss-i' }, h('p', { class: 't-small', style: 'margin:0' }, it.note), prods.length ? h('div', { class: 'sel-iss-ps', 'data-teach-skip': '' /* the products themselves (data) */ }, ...prods) : null);
      });
      const el = K.Section(sec.title, [h('p', { class: 't-small sub', style: 'margin:0' }, sec.note), items.length ? h('ul', { class: 'sel-iss' }, ...items) : null], null, { th: false, cols: false, sub: 'بند ' + sec.n + ' من ' + IS().SECTIONS.length });
      el.setAttribute('data-sel-iss', String(sec.n)); return el;
    });
    const live = IS().liveChecks(all.filter((r) => r.siteStatus === 'publish' && r.lang !== 'ar').map(issueRec));
    const liveCard = K.Section('من السيستم دلوقتي', live.length ? live.map((c) => h('div', { class: 'sel-iss-i', 'data-sel-live': c.key }, h('b', null, c.title + ' (' + K.n0(c.ids.length) + ')'),
      h('p', { class: 't-small sub', style: 'margin:0' }, c.note), h('div', { class: 'sel-iss-ps', 'data-teach-skip': '' /* the products themselves (data) */ }, ...c.ids.slice(0, 12).map((id) => prodBtn(byId.get(id), id, '')),
        c.ids.length > 12 ? h('span', { class: 't-small sub' }, 'و' + K.n0(c.ids.length - 12) + ' كمان') : null)))
      : [U.InlineNote({ kind: 'success', children: 'مفيش منتج منشور بسعر صفر ولا بكود في اسمه ولا من غير أي بيانات.' })], null, { th: false, cols: false, sub: 'السيستم بيفحص المنتجات المنشورة كل ما الصفحة تتفتح' });
    return [h('div', { class: 'cards' }, K.Stat('بنود إنستينكت', K.n0(IS().SECTIONS.length)), K.Stat('منتجات متسمّية', K.n0(named)), K.Stat('لسه زي ما هي', K.n0(same)), K.Stat('اتغيّرت من ساعتها', K.n0(changed))),
      U.InlineNote({ children: 'اللي لقاه إنستينكت وهو بيكتب كلام المنتجات (26 ديسمبر) — للمراجعة بس: التصليح بإيد الفريق من صفحة المنتج (الضغطة على المنتج بتفتحها). السيستم مابيعدّلش أي منتج من هنا. «اتغيّرت من ساعتها» = الاسم أو المقاس أو السعر اللي إنستينكت نقله مابقاش زي ما هو.' }),
      liveCard].concat(secs);
  }

  // ------------------------------------------------------------------ the page
  const TABS = [['run', 'التشغيل والترحيب'], ['states', 'حالات الزائر'], ['occasions', 'المناسبات'], ['lines', 'كلام المنتجات'], ['issues', 'مشاكل الكتالوج']];
  const leave = (go) => { if (!dirty()) { go(); return; } K.confirm({ title: 'فيه تغييرات لسه ماتحفظتش', text: 'لو خرجت دلوقتي التغييرات دي هتروح.', cancelLabel: 'ارجع', okLabel: 'اخرج من غير حفظ', okType: 'danger', onOk: () => { st.draft = clone(saved()); go(); } }); };
  function go(id) { st.tab = id; try { history.replaceState(null, '', '#seller-' + id); } catch (e) { /* sandboxed */ } R(); }
  function view() {
    const head = K.PageHead('البائع الذكي', 'الأيقونة اللي بتشرح كل منتج للزائر على الموقع: الترحيب، وحالات الزائر، والمناسبات، وكلام كل منتج');
    if (!st.raw && !st.loading && !st.err) setTimeout(load);
    if (st.err) return [head, U.InlineNote({ kind: 'error', children: st.err, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: load }) })];
    if (!st.draft) return [head, K.Empty('بنحمّل…', '')];
    const tabs = K.MainTabs({ items: TABS.map(([id, label]) => ({ id, label })), active: st.tab, label: 'أقسام البائع الذكي', onChange: (id) => { if (id !== st.tab) leave(() => go(id)); } });
    const off = !saved().on && st.tab !== 'run' ? U.InlineNote({ kind: 'warning', children: 'البائع مقفول على الموقع دلوقتي — بيتشغّل من «التشغيل والترحيب».' }) : null;
    const ro = !st.may ? U.InlineNote({ kind: 'info', children: 'بتشوف الصفحة بس — التعديل لنفس ناس «تخيّل» (الأدمن بيحددهم).' }) : null;
    const body = st.tab === 'states' ? statesTab() : st.tab === 'occasions' ? occasionsTab() : st.tab === 'lines' ? linesTab() : st.tab === 'issues' ? issuesTab() : runTab();
    return [head, tabs, off, ro, h('div', { class: 'panel sel-panel', role: 'tabpanel', 'aria-labelledby': 'tab-' + st.tab }, ...body.filter(Boolean))].filter(Boolean);
  }
  function route(hs) {
    if (hs === 'seller') { st.tab = 'run'; return true; }
    const m = /^seller-(run|states|occasions|lines|issues)$/.exec(hs); if (!m) return false; st.tab = m[1]; return true;
  }
  let who = null;
  document.addEventListener('ib:directory', () => {
    const me = window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me(); const id = me ? me.id : null;
    if (id !== who) { who = id; Object.assign(st, { raw: null, draft: null, err: '', lines: null }); if (window.IBPages.current === 'seller') R(); }
  });
  document.addEventListener('ib:products', () => { if ((st.tab === 'lines' || st.tab === 'issues') && window.IBPages.current === 'seller' && !document.querySelector('.scrim')) R(); });
  window.IBSellerTeam = { st, load, rowsOfFile, slimStates };
  window.IBPages.register('seller', { title: 'البائع الذكي', hash: route, defaultHash: () => 'seller-' + st.tab, canLeave: leave, view });
})();
