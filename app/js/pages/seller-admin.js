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
  const RUN_KEYS = ['freeShip', 'imagine', 'voice', 'rate', 'pitch', 'azure', 'azureVoice'];
  const WORD_KEYS = ['greetings', 'offers', 'occasions', 'states']; // one place for every word (review §2-1)
  const SCRIPT = '<script src="https://operation-system.ibtekr.club/smart-seller.js" data-no-minify="1" defer></script>';
  const st = { tab: 'run', raw: null, at: null, draft: null, may: false, loading: false, err: '', busy: '', lines: null, linesErr: '', lf: 'review', q: '', shown: 50,
    voiceStats: null, voiceAsked: false, voice: null, voiceLines: null, voiceKey: '', wordsBusy: '', link: null };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const R = () => { if (window.IBPages.current === 'seller') window.IBPages.render('seller'); };

  async function load() {
    if (st.loading || !L()) return; st.loading = true; st.err = ''; R();
    const x = await L().settings(); st.loading = false;
    if (!x.ok) { st.err = x.message; st.raw = null; R(); return; }
    st.raw = x.data || {}; st.at = x.at || null; st.may = x.canEdit; st.draft = clone(editOf(st.raw)); R();
    // the files' counts are asked for only when they matter (an editor, the paid voice on) — never a function call with every visit
    if (!st.voiceAsked && st.may && SAY().clean(st.raw).azure === true) { st.voiceAsked = true; voiceStats(); }
  }
  // the page edits the row, not what the store gets: clean() leaves out a greeting, an offer or an occasion switched off (the store says
  // nothing of them), so a draft made from it dropped them from the screen after a save — and the next save deleted them. The editor
  // keeps every item with its switch; the states and the rest are clean()'s (every state is there, on or off).
  function editOf(raw) {
    const c = SAY().clean(raw || {}); const s = raw && typeof raw === 'object' ? raw : {};
    const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x); const str = (v) => (typeof v === 'string' ? v : '');
    const day = (v) => (/^(\d{4}-)?\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
    if (Array.isArray(s.greetings)) c.greetings = s.greetings.filter(obj).map((g) => ({ ar: str(g.ar), en: str(g.en), on: g.on !== false })).slice(0, SAY().GREETINGS_MAX);
    const offers = Array.isArray(s.offers) ? s.offers : obj(s.offer) ? [s.offer] : null;
    if (offers) c.offers = offers.filter(obj).map((x) => ({ ar: str(x.ar), en: str(x.en), from: day(x.from), to: day(x.to || x.until), on: x.on !== false })).slice(0, SAY().OFFERS_MAX);
    if (Array.isArray(s.occasions)) c.occasions = s.occasions.filter(obj).map((x) => ({ name: str(x.name), from: day(x.from || x.day), to: day(x.to || x.from || x.day), ar: str(x.ar), en: str(x.en), on: x.on !== false })).slice(0, 20);
    return c;
  }
  const saved = () => editOf(st.raw || {});
  const pick = (o, keys) => keys.reduce((a, k) => { a[k] = o[k]; return a; }, {});
  const dirtyOf = (keys) => !!st.draft && JSON.stringify(pick(st.draft, keys)) !== JSON.stringify(pick(saved(), keys));
  const dirty = () => dirtyOf(RUN_KEYS) || dirtyOf(['states']) || dirtyOf(['greetings', 'offers', 'occasions']);

  // what is written: only what differs from the defaults (a default improved in the code reaches every page that kept it)
  function slimStates(states) {
    const D = SAY().STATES, out = {};
    for (const k of SAY().ORDER) {
      const s = states[k] || {}, d = D[k] || {}, one = {};
      if (s.on === false) one.on = false;
      for (const f of ['gap', 'days', 'views']) if (s[f] != null && s[f] !== d[f]) one[f] = s[f];
      if (s.ar && s.ar !== d.ar) Object.assign(one, { ar: s.ar, en: s.en || '' }); else if (s.en && s.en !== d.en) one.en = s.en;
      if (Object.keys(one).length) out[k] = one;
    }
    return out;
  }
  function rowWith(keys) {
    const row = clone(st.raw || {}); const d = st.draft;
    for (const k of keys) {
      if (k === 'states') row.states = slimStates(d.states);
      else if (k === 'greetings') row.greetings = (d.greetings || []).filter((g) => g && g.ar).map((g) => (g.on === false ? { ar: g.ar, en: g.en || '', on: false } : { ar: g.ar, en: g.en || '' }));
      else if (k === 'offers') row.offers = (d.offers || []).filter((o) => o && o.ar).map((o) => ({ ar: o.ar, en: o.en || '', from: o.from || '', to: o.to || '', ...(o.on === false ? { on: false } : {}) }));
      else if (k === 'occasions') row.occasions = (d.occasions || []).filter((o) => o && o.ar && o.from).map((o) => ({ name: o.name || '', from: o.from, to: o.to || '', ar: o.ar, en: o.en || '', ...(o.on === false ? { on: false } : {}) }));
      else row[k] = d[k];
    }
    return row;
  }
  // `keys`: what this save changed — the row goes whole (the function writes the row whole), but only these keys take the server's answer
  async function write(row, said, keys) {
    const sent = Object.fromEntries(keys.map((k) => [k, JSON.stringify((st.draft || {})[k])]));
    st.busy = 'save'; R();
    const x = await L().settingsSet(row, st.at); st.busy = '';
    if (!x.ok) {
      K.toast(x.message, 'error'); R();
      if (x.reason === 'stale') { st.raw = null; st.draft = null; setTimeout(load, 0); } // somebody else saved first: read the row again
      return false;
    }
    const draft = st.draft; st.raw = x.data || {}; st.at = x.at || st.at; const fresh = clone(editOf(st.raw));
    // keep what is still being typed: only the keys this save changed take the server's answer (the row carries every key, so
    // Object.keys(row) would put the saved words back over a greeting still being typed — the switch on «التشغيل» did that)
    // — and one changed again while the answer was on its way stays as it is now: a change of its own, still to be saved
    st.draft = draft ? Object.assign(draft, pick(fresh, keys.filter((k) => JSON.stringify(draft[k]) === sent[k]))) : fresh;
    if (keys.includes('azureVoice')) voiceForget(); // another voice makes every Arabic file «قديم»
    K.toast(said, 'success'); R();
    if (!st.voiceAsked && st.may && fresh.azure === true) { st.voiceAsked = true; voiceStats(); } // the paid voice just turned on: its counts once
    return true;
  }
  // the words tab's save (Safwat 28 Dec — §5b): the lines whose Arabic changed (or that have no English yet) go to the model once, and
  // the whole row is written once with both languages. A line whose translation did not come back keeps its Arabic and loses its English —
  // an old English never sits on a new Arabic — and the message says so.
  async function saveWords() {
    const sv = saved(); const ar_ = (w) => String((w && w.ar) || '').trim();
    // an English belongs to the Arabic it was made from, wherever that line sits now: a message moved up, or one above it deleted, is not
    // translated again — and keeps its English on a day the translation is down (S2: the lines have an order the member changes). The
    // fixed occasions and the states' own words come with theirs written in the code
    const known = new Map([...FIXED, ...SAY().ORDER.map((k) => SAY().STATES[k]), ...(sv.greetings || []), ...(sv.offers || []), ...(sv.occasions || []), ...SAY().ORDER.map((k) => sv.states[k])].filter((w) => ar_(w) && String(w.en || '').trim()).map((w) => [ar_(w), w.en]));
    // the draft's lines as they are now: the member may edit, move or delete one while the model answers, so they are read again after it
    const lines = () => { const d = st.draft || {}; const of = (list, p) => (list || []).map((w, i) => ({ id: p + i, w }));
      return [...of(d.greetings, 'g'), ...of(d.offers, 'o'), ...of(d.occasions, 'c'), ...SAY().ORDER.map((k) => ({ id: 's' + k, w: (d.states || {})[k] }))].filter((x) => ar_(x.w)); };
    const asked = new Set(); let failed = false;
    const fresh = () => lines().map((x) => ({ id: x.id, ar: ar_(x.w) })).filter((x) => !known.has(x.ar) && !asked.has(x.ar));
    for (let items = fresh(); items.length && !failed; items = fresh()) {
      items.forEach((x) => asked.add(x.ar)); st.busy = 'save'; R();
      const x = await L().words(items); st.busy = '';
      if (!x.ok) { failed = true; K.toast(x.message || 'الترجمة ماتمتش — العربي هيتحفظ لوحده', 'error'); }
      else { const en = new Map((x.items || []).map((it) => [String(it.id), it.en])); items.forEach((y) => { if (en.get(y.id)) known.set(y.ar, en.get(y.id)); }); }
    }
    if (!st.draft) return false; // left without saving meanwhile
    let bare = 0; for (const { w } of lines()) { w.en = known.get(ar_(w)) || ''; if (!w.en) bare += 1; }
    return write(rowWith(WORD_KEYS), failed || bare ? 'اتحفظ بالعربي — والإنجليزي هيتترجم مع الحفظ الجاي' : 'الكلام اتحفظ — والعربي والإنجليزي زي ما هيتقالوا على الموقع.', WORD_KEYS);
  }
  const saveRun = () => write(rowWith(RUN_KEYS), 'اتحفظ — البائع هيقول الكلام الجديد على الموقع.', RUN_KEYS);
  const saveStates = () => write(rowWith(['states']), 'حالات الزائر اتحفظت.', ['states']);
  const turn = (v) => {
    const go = () => { const row = clone(st.raw || {}); row.on = v; write(row, v ? 'البائع الذكي اشتغل على صفحات المنتجات.' : 'البائع الذكي اتقفل — مش هيبان على الموقع.', ['on']); };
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
  // why a run stopped, and what to do about it. The server says its reason in a refusal, and the page said «failed» for every one of them
  // (Safwat 29 Dec: the switch was on the screen and not saved, and nothing told him)
  const AGAIN = 'دوس تاني، هيكمّل من مكانه';
  const VOICE_ERR = { voice_off: 'الصوت المدفوع مقفول — شغّله من «التشغيل» ودوس «حفظ»', not_linked: 'مفتاح Azure مش مربوط أو الكارت موقوف — راجعه من «الربط بالمنصات»',
    cap: 'سقف الحروف للشهر ده خلص — اللي اتعمل محفوظ، وتقدر تكمّل أول الشهر الجاي', busy: 'اتطلب أصوات كتير في وقت قليل — استنى ربع ساعة و' + AGAIN, forbidden: 'توليد الأصوات لنفس ناس «تخيّل» بس',
    network: 'تعذّر الاتصال — جرّب تاني', storage: 'الملف اتعمل بس ماعرفناش نحفظه', row: 'الملف اتعمل بس السطر ماحفظش', failed: 'السيرفر ماكمّلش — اللي اتعمل محفوظ، استنى شوية و' + AGAIN };
  const AZURE_ERR = { unauthorized: 'Azure رفض المفتاح — راجع المفتاح والمنطقة من «الربط بالمنصات»', not_found: 'Azure مالقاش الخدمة في المنطقة دي — راجع المنطقة من «الربط بالمنصات»', rate: 'طلبات Azure في الدقيقة خلصت — استنى دقيقة و' + AGAIN, refused: 'Azure رفض السطر ده — جرّب صوت تاني من «صوت Azure»' };
  const voiceWhy = (r) => (r.error === 'azure' ? AZURE_ERR[r.code] || 'Azure ماردّش — استنى شوية و' + AGAIN : VOICE_ERR[r.error] || VOICE_ERR.failed + ' (' + r.error + ')');
  // the Azure voices as people say them (the ids are Microsoft's; the list and the default are IBSellerSay's)
  const AZURE_VOICE_W = { 'ar-EG-SalmaNeural': 'سلمى (مصرية)', 'ar-EG-ShakirNeural': 'شاكر (مصري)', 'ar-SA-ZariyahNeural': 'زارية (سعودية)',
    'ar-SA-HamedNeural': 'حامد (سعودي)', 'ar-AE-FatimaNeural': 'فاطمة (إماراتية)', 'ar-AE-HamdanNeural': 'حمدان (إماراتي)',
    'ar-SY-AmanyNeural': 'أماني (شامية)', 'ar-MA-MounaNeural': 'منى (مغربية)' };
  // the link's state. The settings page holds it once it has read its cards; opened on its own address, this page reads the one link itself,
  // once — a linked key read «مش مربوط», its switch locked, until somebody opened the settings (Safwat 29 Dec). The links are the admin's to
  // read: another editor is told so, not a state nobody read.
  const SET = () => window.IBSettings;
  const isAdmin = () => !!(SET() && SET().can && SET().can().admin);
  const linkCard = () => { const sp = window.IBPages.all().settings; const list = sp && sp.api && sp.api.integrations ? sp.api.integrations() || [] : []; return list.find((x) => x && x.id === 'azure') || null; };
  async function loadLink() {
    if (st.link || linkCard()) return; st.link = { wait: true };
    const [r, own] = await Promise.all([SET().links(), SET().ensure()]); // `ensure`: a pause is in the settings' own row, not in the link
    const until = Date.parse((SET().section('integrations').paused || {}).azure || '');
    st.link = r.ok && own.ok ? { read: { link: r.links.azure || null, paused: until > Date.now() } } : { lost: true }; R();
  }
  function azureState() {
    const a = linkCard() || (st.link && st.link.read) || null;
    const ready = !!(a && a.link && a.link.ready), paused = !!(a && a.paused);
    const [state, help] = paused ? ['موقوف مؤقتًا', 'مقفول — كارت Azure موقوف من «الربط بالمنصات».']
      : ready ? ['مربوط', 'الصوت بيتولّد على السيرفر ويتحفظ مرة لكل سطر — الزائر بيسمعه بعد ما يدوس بس، ومفيش نداء لـ Azure مع كل زيارة.']
        : a ? ['مش مربوط', 'مقفول لحد ما المفتاح يتربط ويعدّي الاختبار من «الربط بالمنصات».']
          : !isAdmin() ? ['عند الأدمن', 'الربط والتشغيل عند الأدمن.']
            : st.link && st.link.lost ? ['الحالة مش ظاهرة', 'ماعرفناش نقرا حالة الربط — افتح الصفحة تاني.'] : ['بنقرا الحالة…', 'بنقرا حالة الربط…'];
    return { ready, paused, known: !!a, state, help, test: a && a.link ? a.link.test : null,
      open: () => { const s2 = window.IBPages.all().settings; if (s2 && s2.api && s2.api.openIntegrations) s2.api.openIntegrations('ai'); else location.hash = '#settings-integrations'; } };
  }
  // the lines' audio (Safwat 27 Dec — brief-azure-voice.md §3): the files are made on the server, one a line, and the page only asks
  // for the next batch and shows how far it got. A line already made is skipped there (same words, same voice), so pressing again
  // costs nothing for what exists.
  const fnClient = () => (window.IBSupabase && window.IBSupabase.client) || null;
  // a function's answer, or { error } with the reason it gave: supabase-js hands back a bare error for a refusal and keeps the answer in its
  // context (no answer there = it never reached the server)
  async function ask(fn, body) {
    const cl = fnClient(); if (!cl) return { error: 'network' };
    try {
      const { data, error } = await cl.functions.invoke(fn, { body }); if (!error) return data || {};
      if (!error.context || typeof error.context.json !== 'function') return { error: 'network' };
      const said = await error.context.json().catch(() => null);
      return said && typeof said.error === 'string' ? said : { error: 'failed' };
    } catch (e) { return { error: 'network' }; }
  }
  const voiceForget = () => { st.voiceLines = null; st.voiceKey = ''; }; // the lines' chips are asked for again when they are next drawn
  async function voiceStats() {
    const cl = fnClient(); if (!cl) return;
    try { const { data, error } = await cl.functions.invoke('seller-voice', { body: { action: 'stats' } }); if (!error && data && typeof data === 'object') { st.voiceStats = data; st.voiceAsked = true; R(); } } catch (e) { /* the line says it is not known */ }
  }
  // One press makes the whole catalogue (Safwat 29 Dec), ten lines a request, while the system stays open. A limit that passes by itself — Azure's
  // own in a minute (20 files on its free plan), ours in ten — is waited out, a minute at a time, and the run goes on from its place; so is a
  // hiccup on the way once something was made. What waiting never mends (the switch, the key, the month's characters) ends it at once.
  const HOLD_MS = 60000, LASTING = ['voice_off', 'not_linked', 'cap', 'forbidden', 'unauthorized', 'not_found', 'refused'];
  const HOLD_W = { busy: 'وصلنا لحد الأصوات في 10 دقايق', rate: 'Azure بيسمح بعدد محدود في الدقيقة' };
  const whyOf = (r) => (r.error === 'azure' ? r.code : r.error) || '';
  const holdsFor = (r, made) => { const why = whyOf(r); return !why || LASTING.includes(why) ? 0 : HOLD_W[why] ? 15 : made ? 3 : 0; }; // in a row, with nothing made between them
  const minute = (v) => new Promise((done) => { const end = Date.now() + HOLD_MS; const t = setInterval(() => { if (v.stop || Date.now() >= end) { clearInterval(t); done(); } }, 500); });
  async function voiceRun() {
    if (st.voice && st.voice.busy) { st.voice.stop = true; R(); return; } // the same button ends the run that is on: what was made stays
    const v = { busy: true, stop: false, hold: '', gen: 0, skipped: 0, failed: 0, after: 0, state: 'run', said: '' }; st.voice = v; R();
    let r = {}, holds = 0, again = 0;
    for (;;) {
      r = await ask('seller-voice', { action: 'gen', limit: 10, after: v.after });
      const made = Number(r.generated) || 0; v.gen += made; if (made) holds = 0; // a run stopped midway says what it made too
      if (!v.stop && holds < holdsFor(r, v.gen)) {
        holds += 1; again += made; v.state = 'hold'; v.hold = HOLD_W[whyOf(r)] || 'وقف لحظة'; R();
        await minute(v); v.state = 'run'; v.hold = ''; R(); if (!v.stop) continue; // the same `after`: the lines made since are only counted once
      }
      v.skipped += Math.max(0, (Number(r.skipped) || 0) - again); again = 0; v.failed += Number(r.failed) || 0;
      if (v.stop || r.error || !r.more || (!made && !(Number(r.after) > v.after))) break; // «more» with nothing made and no place moved is no reason to ask again
      if (Number(r.after)) v.after = Number(r.after);
      R();
    }
    v.busy = false;
    if (v.stop) { r = {}; v.state = 'stopped'; v.said = 'وقفت' + (v.gen ? ' — اتعمل ' + v.gen + ' صوت ومحفوظين' : '') + '، و' + AGAIN; }
    else if (r.error) { v.state = String(r.error); v.said = (v.gen ? 'اتعمل ' + v.gen + ' صوت وبعدها وقف: ' : '') + voiceWhy(r); }
    else if (v.gen) { v.state = 'done'; v.said = 'اتعمل ' + v.gen + ' صوت جديد' + (v.skipped ? ' · ' + v.skipped + ' كان موجود' : ''); }
    else if (v.skipped) { v.state = 'same'; v.said = 'مفيش صوت جديد — السطور المحفوظة كلها ليها صوت'; }
    else { v.state = 'empty'; v.said = 'مفيش كلام محفوظ للمنتجات لسه — الأصوات بتتعمل للكلام المحفوظ في «كلام المنتجات»'; }
    if (v.gen) voiceForget();
    R(); K.toast(v.said, r.error ? 'error' : v.gen ? 'success' : 'info');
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
    const k = vKey(x.rec.id, lang);
    if (!st.voiceLines) st.voiceLines = new Map();
    const had = st.voiceLines.get(k) || null;
    st.voiceLines.set(k, { state: 'busy', url: had ? had.url : null });
    R();
    const r = await ask('seller-voice', { action: 'gen', only: [{ id: x.rec.id, lang }], limit: 1 });
    if (r.error) K.toast(voiceWhy(r), 'error');
    else if (r.generated) K.toast('الصوت اتعمل', 'success');
    else K.toast(r.skipped ? 'السطر زي ما هو — الصوت موجود' : 'مفيش جديد', 'success');
    const now = await ask('seller-voice', { action: 'state', rows: [{ id: x.rec.id, lang, text: String(x.row[lang] || '') }] });
    const one = Array.isArray(now.rows) ? now.rows[0] : null; // no answer = the chip goes back to what it had, never left on «بنولّد…»
    if (st.voiceLines) st.voiceLines.set(k, one ? { state: String(one.state || 'none'), url: one.url ? String(one.url) : null } : had || { state: 'none', url: null });
    R(); voiceStats();
  }
  const VOICE_ST = { ok: ['success', 'صوت ✓'], stale: ['orange', 'الصوت قديم'], none: ['neutral', 'مفيش صوت'], off: ['neutral', 'الصوت مقفول'], busy: ['neutral', 'بنولّد…'] };
  // the two actions of a line, for each language: «جدّد الكلام» (a model draft, the AI cap) and the voice (its file, the characters cap).
  // The words draft opens the form with it filled — he reads it, edits it, saves it: nothing is written behind his back.
  const WORDS_ERR = { busy: 'الموديل مشغول — جرّب بعد شوية', ai_cap: 'سقف الـ AI الشهري خلص — الأدمن يزوّده من إعدادات الـ AI', not_configured: 'الذكاء الاصطناعي لسه مش مربوط — الأدمن بيربطه من «الربط بالمنصات»' };
  async function regenWords(x, lang) {
    st.wordsBusy = vKey(x.rec.id, lang); R();
    const r = await ask('ai-content', { action: 'seller_line', lang, name: x.rec.nameAr || x.rec.nameEn || '', facts: x.facts });
    st.wordsBusy = ''; R();
    if (r.error) { K.toast(WORDS_ERR[r.error] || 'ماعرفناش نكتب السطر — جرّب تاني', 'error'); return; }
    const said = String(r.line || '');
    if (!said) { K.toast('الموديل مارجّعش سطر — جرّب تاني', 'error'); return; }
    lineForm(x, { [lang]: said });
  }
  // paid: the paid voice as it is saved — off, every line reads «الصوت مقفول» and has nothing to press (the server would refuse it)
  function lineActions(x, paid) {
    return h('div', { class: 'sel-voice' }, ...[['ar', 'عربي'], ['en', 'إنجليزي']].map(([lang, label]) => {
      const text = x.row ? String(x.row[lang] || '') : '';
      const v = text && st.voiceLines ? st.voiceLines.get(vKey(x.rec.id, lang)) : null;
      const state = !text ? 'none' : !paid ? 'off' : v ? v.state : 'none';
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
    const more = K.Section('الشحن المجاني وتخيّل', [two(
      text('sel-ship', 'حد الشحن المجاني (ج.م)', d.freeShip || '', (v) => { d.freeShip = Math.max(0, Math.min(1e6, Math.round(Number(String(v).replace(/[^\d.]/g, '')) || 0))); }, { inputmode: 'numeric', dir: 'ltr', help: 'لما الزائر عنده سلة أقل منه بيسمع «فاضلك … وشحنك ببلاش». صفر = الحالة دي مابتتقالش.' }),
      text('sel-imagine', 'لينك «تخيّل»', d.imagine, (v) => { d.imagine = String(v).trim(); }, { dir: 'ltr', maxlength: 300, help: 'زرار «جرّب تخيّل» للزائر اللي لفّ على منتجات كتير — لينك يبدأ بـ https://. فاضي = من غير زرار.' }))], null, { th: false, cols: false });
    // the paid voice (Safwat 27 Dec — brief-azure-voice.md): its key is written in «الإعدادات › الربط بالمنصات» like every other platform
    // key, so this page never holds one. What it shows is the link's state, and what it edits is the voice itself.
    const AZ = azureState(); if (!AZ.known && !st.link && isAdmin()) setTimeout(loadLink, 0);
    // the server voices with what is SAVED: a switch or a voice still on the screen only locks the run until «حفظ»
    const unsaved = !!d.azure && dirtyOf(['azure', 'azureVoice']); const V = st.voice, running = !!(V && V.busy);
    const voiceLine = st.voiceStats ? 'في صوت لـ ' + Number(st.voiceStats.done || 0) + ' سطر · الشهر ده ' + Number(st.voiceStats.chars_used || 0) + ' حرف' + (st.voiceStats.cap != null ? ' من ' + Number(st.voiceStats.cap) : '')
      : !d.azure ? 'شغّل الصوت المدفوع الأول — الأصوات بتتعمل مرة لكل سطر' : unsaved ? '' : st.voiceAsked ? 'الحالة مش ظاهرة دلوقتي' : 'بنقرا الحالة…';
    const rates = [['0.8', 'أبطأ'], ['0.9', 'هادي'], ['1', 'عادي'], ['1.1', 'أسرع شوية'], ['1.25', 'سريع']];
    const pitches = [['0.8', 'أتقل'], ['0.9', 'تقيل شوية'], ['1', 'عادي'], ['1.1', 'أخف شوية'], ['1.25', 'أخف']];
    const near = (list, v) => list.reduce((a, b) => (Math.abs(Number(b[0]) - v) < Math.abs(Number(a[0]) - v) ? b : a))[0];
    const voice = K.Section('الصوت', [
      K.Switch({ id: 'sel-voice', label: 'الزائر يقدر يسمع الكلام', checked: d.voice, disabled: !st.may, help: 'بعد ما يدوس بس، وجنبه «اسكت» بيفتكرها جهازه. السطر اللي ليه ملف بالصوت المدفوع بيتقال بيه، والباقي بصوت متصفح الزائر (ببلاش). مقفول = من غير أي صوت.', onChange: (v) => { d.voice = v; R(); } }),
      two(U.Select({ id: 'sel-rate', label: 'السرعة', value: near(rates, d.rate), search: false, disabled: !st.may, options: rates.map(([value, label]) => ({ value, label })), onChange: (v) => { d.rate = Number(v); R(); } }),
        U.Select({ id: 'sel-pitch', label: 'طبقة الصوت', value: near(pitches, d.pitch), search: false, disabled: !st.may, options: pitches.map(([value, label]) => ({ value, label })), onChange: (v) => { d.pitch = Number(v); R(); } })),
      // ---- the paid voice: Azure Speech (Safwat 27 Dec). The link is opened, never typed here; the switch is locked until it is ready.
      h('div', { class: 'sel-ro', 'data-sel-azure': AZ.state },
        h('div', { class: 't-small sub' }, 'صوت Azure (الصوت المدفوع)'),
        h('div', { class: 'acts-inline start' }, K.Tag(AZ.paused ? 'orange' : AZ.ready ? 'success' : 'neutral', AZ.state),
          h('span', { class: 't-small help' }, AZ.test && AZ.test.ok ? 'آخر اختبار: ' + (AZ.test.account || 'تمام') : 'المفتاح بيتحط في «الإعدادات › الربط بالمنصات» — مش هنا.'),
          isAdmin() ? Button({ size: 'sm', type: 'text', label: 'افتح الربط', attrs: { 'data-sel-azure-link': '' }, onClick: AZ.open }) : null)),
      K.Switch({ id: 'sel-azure', label: 'الصوت المدفوع شغّال', checked: !!d.azure, disabled: !st.may || !AZ.ready || AZ.paused,
        help: AZ.help, onChange: (v) => { d.azure = v; R(); } }),
      U.Select({ id: 'sel-azure-voice', label: 'صوت Azure', value: d.azureVoice, search: false, disabled: !st.may || !d.azure,
        options: (SAY().AZURE_VOICES || []).map((v) => ({ value: v, label: AZURE_VOICE_W[v] || v })), onChange: (v) => { d.azureVoice = v; R(); } }),
      // the files themselves: how many lines have one, the month's characters, and one button that makes the rest in batches
      h('div', { class: 'sel-ro', 'data-sel-voice': st.voiceStats ? 'stats' : 'none' },
        h('div', { class: 't-small sub' }, 'أصوات السطور'),
        voiceLine ? h('div', { class: 't-small' }, voiceLine) : null,
        unsaved ? h('div', { class: 't-small help', 'data-sel-voice-save': '' }, 'دوس «حفظ» تحت الأول — الأصوات بتتعمل باللي اتحفظ') : null,
        V ? h('div', { class: 't-small help', 'data-sel-voice-run': V.state }, running ? 'اتعمل ' + V.gen + ' صوت' + (V.skipped ? ' · ' + V.skipped + ' كان موجود' : '') + (V.stop ? ' — بيقف…' : V.hold ? ' — ' + V.hold + '، بنستنى دقيقة ونكمّل لوحدنا' : ' — سيب السيستم مفتوح لحد ما يخلص') : V.said) : null),
      st.may && d.azure && AZ.ready && !AZ.paused ? Button({ size: 'sm', type: 'text', label: running ? 'وقّف التوليد' : 'ولّد أصوات السطور', disabled: running ? V.stop : unsaved, attrs: { 'data-sel-voice-gen': '' }, onClick: voiceRun }) : null],
      null, { th: false, cols: false });
    return [onCard, more, voice, st.may ? saveBar(RUN_KEYS, saveRun) : null];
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
    const intro = U.InlineNote({ children: 'هنا التوقيت بس: كل حالة إمتى تتقال وتاني بعد قد إيه — والكلام نفسه في تاب «الكلام».', action: st.may ? Button({ size: 'sm', label: 'روح للكلام', attrs: { 'data-sel-to-words': '' }, onClick: () => go('words') }) : null });
    const cards = SAY().ORDER.map((k, i) => {
      const s = d[k], def = D[k];
      const body = [K.Switch({ id: 'sel-st-' + k, label: 'بتتقال', checked: s.on !== false, disabled: !st.may, help: HOW[k], onChange: (v) => { s.on = v; R(); } }),
        // the two states whose words live elsewhere: the greeting itself and the occasions (review §1 tail — no empty card)
        h('div', { class: 't-small sub', 'data-sel-st-words': k }, def.ar ? (s.ar || def.ar).slice(0, 90) : 'كلامه في «الكلام» — ' + (k === 'first' ? 'الترحيب' : 'المناسبات'))];
      const nums = [];
      if (def.gap != null) nums.push(U.Select({ id: 'sel-st-' + k + '-gap', label: 'تتقال تاني', search: false, disabled: !st.may, value: String(GAPS.reduce((a, b) => (Math.abs(b[0] - s.gap) < Math.abs(a[0] - s.gap) ? b : a))[0]),
        options: GAPS.map(([v, l]) => ({ value: String(v), label: l })), onChange: (v) => { s.gap = Number(v); R(); } }));
      if (def.days != null) nums.push(text('sel-st-' + k + '-days', k === 'birthday' ? 'كام يوم قبله وبعده' : 'لحد كام يوم', s.days, (v) => { s.days = Math.max(1, Math.min(60, Math.round(Number(v)) || def.days)); }, { inputmode: 'numeric', dir: 'ltr' }));
      if (def.views != null) nums.push(text('sel-st-' + k + '-views', 'من كام قطعة', s.views, (v) => { s.views = Math.max(2, Math.min(50, Math.round(Number(v)) || def.views)); }, { inputmode: 'numeric', dir: 'ltr' }));
      body.push(...nums);
      const sec = K.Section(def.name, body, null, { th: false, cols: false, sub: (i + 1) + ' من ' + SAY().ORDER.length });
      sec.setAttribute('data-sel-state', k); return sec;
    });
    return [intro].concat(cards, st.may ? saveBar(['states'], saveStates) : null);
  }

  // ------------------------------------------------------------------ «الكلام» — the five types, a card each (Safwat 30 Dec: back to the 27 Dec shape)
  // A strip of the five types with their numbers and how many messages each has; a card per type; every message its switch and its ⋮;
  // «أضف رسالة» on the type's card opens a popup with the order and the words (and the days of an offer). The English is never typed
  // here — it is translated at save time (Safwat 28 Dec §5b) — and a line whose Arabic changed loses its English until then.
  const sayEn = (w) => (w && w.en ? h('div', { class: 't-small sub sel-en', dir: 'ltr', 'data-sel-en': '' }, w.en) : null);
  const TYPES = [['greetings', 'ترحيب'], ['occasions', 'مناسبات'], ['offers', 'عروض'], ['products', 'كل منتج'], ['states', 'حالات العميل']];
  const TYPE_LABEL = Object.fromEntries(TYPES);
  // the blanks the store fills (IBSellerSay.fill): the visitor's name in any line, the amount left in the free shipping's
  const BLANKS = { name: ['[الاسم]', 'بيتحط مكانه اسم الزائر لو معروف — ولو مش معروف بيتشال لوحده.'], amount: ['{المبلغ}', 'بيتحط مكانه الفاضل على الشحن المجاني من سلة الزائر — مش رقم تكتبه.'] };
  const msgs = (k) => (k === 0 ? 'مفيش رسايل' : k === 1 ? 'رسالة واحدة' : k === 2 ? 'رسالتين' : K.n0(k) + (k % 100 >= 3 && k % 100 <= 10 ? ' رسايل' : ' رسالة'));
  const stateWordKeys = () => SAY().ORDER.filter((k) => SAY().STATES[k].ar);
  // the products' lines are written in a tab of their own, so they are not counted here: the number would change with the tab that was opened
  const typeCounts = () => ({ greetings: (st.draft.greetings || []).length, occasions: (st.draft.occasions || []).length, offers: (st.draft.offers || []).length, states: stateWordKeys().length });
  const jumpTo = (k) => { const el = document.querySelector('#pg-seller [data-sel-words-card="' + k + '"]'); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
  function typesStrip() {
    const c = typeCounts(); const all = Object.values(c).reduce((a, x) => a + x, 0);
    const chip = (t, i) => h('button', { class: 'sel-type', type: 'button', 'data-sel-type': t[0], onClick: () => jumpTo(t[0]) },
      h('span', { class: 'sel-type-n', 'aria-hidden': 'true' }, String(i + 1)),
      h('span', { class: 'sel-type-w' }, h('b', null, t[1]), h('span', { class: 'sel-type-c', 'data-sel-type-count': t[0] }, t[0] === 'products' ? 'في تاب لوحده' : msgs(c[t[0]]))));
    return h('div', { class: 'card sel-types', 'data-sel-types': '', 'data-teach-skip': '' },
      h('div', { class: 'sel-types-head' }, h('b', null, 'الأنواع الخمسة'), h('span', { class: 'sel-types-total', 'data-sel-types-total': '' }, TYPES.length + ' أنواع · ' + msgs(all))),
      h('div', { class: 'sel-types-row', role: 'group', 'aria-label': 'أنواع الكلام' }, TYPES.map(chip)),
      // what the visitor really hears (IBSellerSay.choose): the numbers are the cards' order, not the store's
      h('p', { class: 't-small help', 'data-sel-heard': '' }, 'الزائر بيسمع رسالة واحدة في الزيارة: كلام حالته لو ليه حالة، أو المناسبة لو النهارده مناسبة، وإلا الترحيب ومعاه العرض — وبعدها كلام المنتج نفسه.'));
  }
  const MAX = { greetings: () => SAY().GREETINGS_MAX, offers: () => SAY().OFFERS_MAX };
  const ORDER_HELP = { greetings: 'واحد في كل زيارة، بالترتيب ده.', offers: 'لو عرضين في نفس اليوم، الأول في الترتيب هو اللي بيتقال.' };
  // the popup of one message: its place among its type, its words with their blanks, and the two days of an offer
  function wordForm(kind, i) {
    const state = kind === 'states'; const list = state ? null : clone(st.draft[kind] || []); const isNew = i == null;
    if (isNew && list.length >= MAX[kind]()) { K.toast(msgs(MAX[kind]()) + ' بالكتير — امسح واحدة الأول', 'error'); return; }
    const cur = state ? st.draft.states[i] : isNew ? { ar: '', on: true } : list[i];
    const places = state ? 0 : list.length + (isNew ? 1 : 0); const blanks = state && i === 'ship' ? [BLANKS.amount, BLANKS.name] : [BLANKS.name];
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
    K.form({ title: state ? 'كلام «' + SAY().STATES[i].name + '»' : (isNew ? 'أضف رسالة في «' : 'تعديل رسالة في «') + TYPE_LABEL[kind] + '»',
      values: { order: String(isNew ? places : i + 1), ar: cur.ar || '', from: cur.from || '', to: cur.to || '' },
      fields: (f, errs, set) => [
        places > 1 ? K.field.select('order', 'الترتيب', Array.from({ length: places }, (_, k) => String(k + 1)), f, errs, set, { help: ORDER_HELP[kind] }) : null,
        K.field.area('ar', 'الكلام', f, errs, set, { required: true, maxlength: SAY().LINE_MAX, rows: 3, help: 'الإنجليزي بيتترجم لوحده وقت الحفظ.' }),
        ...blanks.map(([token, help]) => h('div', { class: 'acts-inline start sel-var' }, Button({ size: 'sm', label: token, attrs: { 'data-sel-var': token, title: 'حط ' + token + ' مكان المؤشر' }, onClick: () => putToken('ar', token) }), h('span', { class: 't-small help' }, help))),
        kind === 'offers' ? two(K.field.date('from', 'من يوم (اختياري)', f, errs, set, { today }),
          K.field.date('to', 'لحد يوم (اختياري)', f, errs, set, { today, help: 'آخر يوم الزائر بيسمع «آخر يوم:» — وبعده العرض مابيتقالش.' })) : null],
      validate: (f) => { const e = K.req(f, ['ar'], { ar: 'اكتب الكلام' }); if (/[<>]/.test(f.ar)) e.ar = 'من غير < >';
        if (kind === 'offers' && f.from && f.to && f.to < f.from) e.to = 'آخر يوم قبل أول يوم — العرض مش هيتقال'; return e; },
      // into the tab's draft only. The switch stays as it is, and the English stays with the Arabic it was made from
      submit: (f) => {
        const now = state ? null : clone(st.draft[kind] || []); const was = state ? st.draft.states[i] : isNew ? cur : now[i] || cur; // as they are now: a save may have ended under the popup
        const ar = String(f.ar || '').trim(); const en = ar === String(was.ar || '').trim() ? was.en || '' : '';
        if (state) Object.assign(was, { ar, en });
        else {
          if (!isNew) now.splice(i, 1);
          now.splice(Number(f.order) - 1, 0, { ar, en, on: was.on !== false, ...(kind === 'offers' ? { from: f.from || '', to: f.to || '' } : {}) }); st.draft[kind] = now;
        }
        R(); K.toast((isNew ? 'الرسالة اتضافت' : 'الرسالة اتعدّلت') + ' — لسه ماتحفظتش', 'success');
      } });
  }
  // a blank goes where the caret is, like the kit's other variable buttons
  function putToken(id, token) {
    const t = document.querySelector('.modal #' + id); if (!t) return;
    t.setRangeText(token, t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); t.focus();
  }
  // one message on its card: its switch and its ⋮ on a line, then its words and the English made from them
  function msgRow(kind, i, item, title, attrs, o = {}) {
    const on = item.on !== false; const flip = () => { item.on = !on; R(); };
    const del = () => K.confirm({ title: 'تحذف الرسالة دي؟', text: item.ar, okLabel: 'احذف', okType: 'danger', onOk: () => { st.draft[kind].splice(i, 1); R(); } });
    return h('div', { class: 'sel-msg' + (on ? '' : ' off'), ...attrs },
      h('div', { class: 'sel-msg-head' }, h('b', null, title),
        st.may ? h('div', { class: 'sel-msg-acts' }, K.Switch({ id: 'sel-on-' + kind + '-' + i, label: on ? 'شغّالة' : 'واقفة', checked: on, onChange: flip }),
          K.RowMenu([{ label: 'تعديل', icon: 'edit', run: () => wordForm(kind, i) }, { label: on ? 'اقفلها' : 'شغّلها', run: flip },
            kind === 'states' ? null : { label: 'حذف', icon: 'trash', danger: true, locked: !!o.keep, hint: o.keep || null, run: del }], 'إجراءات ' + title))
          : K.Tag(on ? 'success' : 'neutral', on ? 'شغّالة' : 'واقفة')),
      h('p', { class: 'sel-msg-ar' }, item.ar || '—'), sayEn(item), o.extra || null);
  }
  function typeCard(key, title, note, body, add) {
    const c = K.Section(title, [note ? U.InlineNote({ children: note }) : null].concat(body).filter(Boolean),
      add && st.may ? Button({ size: 'sm', icon: 'plus', label: 'أضف رسالة', disabled: !!st.busy, attrs: { ['data-sel-' + add + '-add']: '' }, onClick: () => wordForm(key, null) }) : null, { th: false, cols: false });
    c.setAttribute('data-sel-words-card', key); return c;
  }
  function wordsTab() {
    const d = st.draft; const gl = d.greetings || [], ol = d.offers || []; const D = SAY().STATES;
    const greet = typeCard('greetings', 'ترحيب', 'رسالة واحدة في الزيارة، بالترتيب: الأولى، وبعدها التانية في الزيارة اللي بعدها — ولما يخلصوا بيقول «زائر راجع».',
      gl.map((g, i) => msgRow('greetings', i, g, 'الترحيب ' + (i + 1), { 'data-sel-greet': String(i) }, { keep: gl.length > 1 ? null : 'لازم ترحيب واحد على الأقل — اقفله لو مش عايزه يتقال' })), 'greet');
    const offers = typeCard('offers', 'عروض', 'كل عرض بتاريخه — البائع بيقول العرض اللي النهارده في يومه، مع الترحيب أو «زائر راجع»، مرة في اليوم. ومن غير وعد خصم مش موجود.',
      ol.length ? ol.map((o, i) => msgRow('offers', i, o, 'العرض ' + (i + 1), { 'data-sel-offer': String(i) }, {
        extra: o.from || o.to ? h('div', { class: 'acts-inline start' }, o.from ? K.Tag('info', 'من ' + dayText(o.from)) : null, o.to ? K.Tag('info', 'لحد ' + dayText(o.to)) : null) : null }))
        : [K.Empty('لسه مفيش عروض', st.may ? 'دوس «أضف رسالة» واكتب العرض ومن يوم ولحد يوم.' : '')], 'offer');
    // a product's line is written with the product, in its own tab: this card only says where
    const prods = typeCard('products', 'كل منتج', null, [h('p', { class: 't-body sel-msg-ar' }, 'كلام كل منتج بيتكتب مع المنتج نفسه: جملة قصيرة عن القطعة. ولو بياناته اتغيّرت بعدها بيبان «محتاج مراجعة».'),
      h('div', { class: 'acts-inline start' }, Button({ size: 'sm', label: 'روح لكلام المنتجات', attrs: { 'data-sel-to-lines': '' }, onClick: () => leave(() => go('lines')) }))]);
    // the words only: when a state is said and after how long again stay in «حالات الزائر»
    const states = typeCard('states', 'حالات العميل', 'الكلام بس — إمتى الحالة تتقال وتاني بعد قد إيه في تاب «حالات الزائر».',
      stateWordKeys().map((k) => msgRow('states', k, d.states[k], D[k].name, { 'data-sel-state-word': k })));
    return [typesStrip(), greet, occSection(), offers, prods, states].concat(st.may ? [saveBar(WORD_KEYS, saveWords)] : []);
  }

  // ------------------------------------------------------------------ «المناسبات»
  const MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const dayText = (x) => { const m = /^(\d{4}-)?(\d{2})-(\d{2})$/.exec(x || ''); if (!m) return '—'; return Number(m[3]) + ' ' + MON[Number(m[2]) - 1] + (m[1] ? ' ' + m[1].slice(0, 4) : ''); };
  const FIXED = [{ name: 'رأس السنة', from: '01-01', to: '01-01', ar: 'كل سنة وانت طيب — سنة حلوة عليك وعلى بيتك.', en: 'Happy New Year — a lovely year to you and your home.' },
    { name: 'عيد الحب', from: '02-14', to: '02-14', ar: 'هدية بإيد مصرية تفرّح اللي بتحبه.', en: 'A handmade gift for someone you love.' },
    { name: 'عيد الأم', from: '03-14', to: '03-21', ar: 'عيد الأم قرّب — هدية بإيدين مصرية تفرّحها.', en: "Mother's Day is near — a handmade gift to make her smile." }];
  const plusDays = (iso, n) => { const d2 = new Date(iso + 'T00:00:00Z'); d2.setUTCDate(d2.getUTCDate() + n); return d2.toISOString().slice(0, 10); };
  // one occasion: its name, its switch, its day(s) and its words. Two rows never share a day (§1-6): the picker's entry is locked with
  // its reason and the form refuses a day another row already has — «عدّلها من ⋮» rather than a second row saying the same thing twice.
  // The form works on the tab's draft like the rest of «الكلام» (the fixed ones, ⋮ اقفلها / حذف): it is written with the words' «حفظ»,
  // with its English from the translation then — a form that wrote on its own dropped the draft's other occasions and its unsaved words.
  function occForm(i) {
    const list = clone(st.draft.occasions || []); const o = i == null ? { name: '', from: '', to: '', ar: '', en: '', on: true } : list[i];
    const yearly = !/^\d{4}-/.test(o.from || ''); const iso = (x, y) => (!x ? '' : /^\d{4}-/.test(x) ? x : y + '-' + x);
    const y = new Date().getFullYear(); const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
    const others = list.filter((_, k) => k !== i).map((x) => x.from);
    K.form({ title: i == null ? 'مناسبة جديدة' : 'تعديل المناسبة', values: { name: o.name, on: o.on !== false, kind: yearly ? 'yearly' : 'once', onDate: '', from: iso(o.from, y), to: iso(o.to || o.from, y), ar: o.ar, en: o.en || '', touched: false },
      fields: (f, errs, set) => [
        // the three the form refuses without carry the kit's «*» (S1-v3 review: unmarked, the member — and the teacher — met them only as errors)
        K.field.text('name', 'اسم المناسبة', f, errs, set, { required: true, maxlength: 60, help: 'للفريق بس — مابيتقالش للزائر.' }),
        K.Switch({ id: 'sel-occ-on', label: 'المناسبة شغّالة', checked: f.on !== false, onChange: (v) => set('on', v) }),
        K.field.select('kind', 'بتتكرر', [{ value: 'yearly', label: 'كل سنة في نفس اليوم' }, { value: 'once', label: 'السنة دي بس (زي رمضان والعيد)' }], f, errs, set),
        // a general occasion with one day: the day fills the two ends by itself (±3 days) until the member touches them (review §1-8)
        K.field.date('onDate', 'يوم المناسبة (يملّي البداية والنهاية)', f, errs, set, { help: 'اختياري — لو اخترته بيتملّوا لوحدهم ±3 أيام، وتقدر تعدّلهم بعدها.', onChange: (v) => occDayFill(f, set, v) }),
        K.two(K.field.date('from', 'من يوم', f, errs, set, { required: true, onChange: (v) => { set('touched', true, true); set('from', v, true); } }),
          K.field.date('to', 'لحد يوم', f, errs, set, { onChange: (v) => { set('touched', true, true); set('to', v, true); } })),
        K.field.area('ar', 'الكلام بالعربي', f, errs, set, { required: true, maxlength: 300, rows: 2, help: 'الإنجليزي بيتترجم لوحده وقت الحفظ.' })],
      validate: (f) => {
        const e = K.req(f, ['name', 'from', 'ar'], { from: 'اختار أول يوم' });
        const day = f.kind === 'yearly' && f.from ? f.from.slice(5) : f.from;
        if (day && others.includes(day)) e.from = 'المناسبة دي موجودة تحت — عدّلها من ⋮';
        if (/[<>]/.test((f.name || '') + (f.ar || ''))) e.ar = 'من غير < >';
        return e; // no error for «آخر يوم قبل أول يوم»: a range the member set is theirs, and the day fills it by itself
      },
      submit: (f) => {
        const md = (x) => (x ? x.slice(5) : ''); const one = { name: f.name.trim(), on: f.on !== false, from: f.kind === 'yearly' ? md(f.from) : f.from, to: f.to ? (f.kind === 'yearly' ? md(f.to) : f.to) : '', ar: f.ar.trim(), en: (f.en || '').trim() };
        if (i == null) { if (list.length >= 20) { K.toast('20 مناسبة بالكتير', 'error'); return false; } list.push(one); } else list[i] = one;
        st.draft.occasions = list; R(); K.toast((i == null ? 'المناسبة اتضافت' : 'المناسبة اتعدّلت') + ' — لسه ماتحفظتش', 'success');
      } });
  }
  // the day field fills the two ends: ±3 days around it, as long as the member has not typed them himself
  function occDayFill(f, set, v) {
    if (!v) return;
    if (!f.touched) { set('from', plusDays(v, -3)); set('to', plusDays(v, 3)); }
    set('onDate', v, true); // one draw for the three: without it the two ends were filled in the form's state but stayed empty on the screen
  }
  function occSection() {
    const list = st.draft.occasions || [];
    const rows = list.map((o, i) => [h('b', null, o.name || '—'), dayText(o.from), o.to && o.to !== o.from ? dayText(o.to) : '—', /^\d{4}-/.test(o.from) ? 'السنة دي بس' : 'كل سنة',
      h('span', { class: 't-small' }, o.ar),
      st.may ? h('div', { class: 'sel-msg-acts' }, K.Switch({ id: 'sel-on-occasions-' + i, label: o.on === false ? 'واقفة' : 'شغّالة', checked: o.on !== false, onChange: (v) => { o.on = v; R(); } }))
        : K.Tag(o.on === false ? 'neutral' : 'success', o.on === false ? 'واقفة' : 'شغّالة'),
      st.may ? K.RowMenu([{ label: o.on === false ? 'شغّلها' : 'اقفلها', run: () => { o.on = o.on === false; R(); } },
        { label: 'تعديل', icon: 'edit', run: () => occForm(i) },
        { label: 'حذف', icon: 'trash', danger: true, run: () => K.confirm({ title: 'تحذف «' + o.name + '»؟', okLabel: 'احذف', okType: 'danger', onOk: () => { st.draft.occasions.splice(i, 1); R(); } }) }]) : '']);
    const have = new Set(list.map((o) => o.from));
    const addFixed = () => { const add = FIXED.filter((o) => !have.has(o.from)); st.draft.occasions = list.concat(add).slice(0, 20); R(); K.toast(add.length ? 'اتضاف ' + add.length + ' مناسبة — لسه ماتحفظوش' : 'المناسبات دي موجودة تحت — عدّلها من ⋮', add.length ? 'success' : 'info'); };
    const acts = st.may ? [Button({ size: 'sm', label: 'ضيف المناسبات الثابتة', attrs: { 'data-sel-occ-fixed': '' }, disabled: !!st.busy, onClick: addFixed }),
      Button({ size: 'sm', type: 'primary', icon: 'plus', label: 'مناسبة جديدة', attrs: { 'data-sel-occ-add': '' }, disabled: !!st.busy || list.length >= 20, onClick: () => occForm(null) })] : null;
    const body = list.length ? U.Table({ cls: 'dt', caption: 'المناسبات', headers: ['المناسبة', 'من', 'لحد', 'بتتكرر', 'الكلام', 'شغّالة؟', ''], rows })
      : K.Empty('لسه مفيش مناسبات', 'رمضان والعيد بيتغيّروا كل سنة — ضيفهم بتاريخ السنة دي. والثابتة (رأس السنة · عيد الحب · عيد الأم) بضغطة.');
    const sec = K.TableSection({ title: 'المناسبات', sub: 'أيام بكلام مخصوص — في أيامها البائع بيقول كلامها (مرة في اليوم بالكتير)', actions: acts, body, th: false });
    sec.setAttribute('data-sel-words-card', 'occasions'); sec.setAttribute('data-no-tq', ''); return sec; // 20 at most: no search of its own (on a phone it came out cut beside the two buttons)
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
    const paid = SAY().clean(st.raw).azure === true;
    const wantVoice = !paid ? '' : voiceRowsOf(shown.slice(0, st.shown)).map((r) => r.id + r.lang).join(',');
    if (st.voiceKey !== wantVoice) setTimeout(() => loadVoice(shown.slice(0, st.shown)), 0);
    const cards = h('div', { class: 'cards' }, K.Stat('المنتجات المنشورة', K.n0(all.length)), K.Stat('عليها كلام محفوظ', K.n0(c.kept)), K.Stat('محتاج مراجعة', K.n0(c.review)), K.Stat('بيتقال التلقائي', K.n0(c.auto)));
    const tag = (x) => (x.kind === 'review' ? K.Tag('orange', 'محتاج مراجعة') : x.kind === 'kept' ? K.Tag('success', FROM[x.row.source] || 'محفوظ') : K.Tag('neutral', 'تلقائي'));
    const rows = shown.slice(0, st.shown).map((x) => [h('div', { class: 'sel-prod' }, h('b', null, x.rec.nameAr || x.rec.nameEn || '—'), h('span', { class: 't-small sub', dir: 'ltr' }, x.rec.sku || ('#' + x.rec.id))),
      h('div', { class: 'sel-say' }, h('span', { class: 't-small sel-said' }, x.said),
        x.row && x.row.en ? h('span', { class: 't-small sel-said-en', dir: 'ltr' }, x.row.en) : null, lineActions(x, paid)), tag(x), st.may ? Button({ size: 'sm', label: x.kind === 'review' ? 'راجع' : 'تعديل', attrs: { 'data-sel-line': String(x.rec.id) }, onClick: () => lineForm(x) }) : '']);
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
  const TABS = [['run', 'التشغيل'], ['words', 'الكلام'], ['states', 'حالات الزائر'], ['lines', 'كلام المنتجات'], ['issues', 'مشاكل الكتالوج']];
  const leave = (go) => { if (!dirty()) { go(); return; } K.confirm({ title: 'فيه تغييرات لسه ماتحفظتش', text: 'لو خرجت دلوقتي التغييرات دي هتروح.', cancelLabel: 'ارجع', okLabel: 'اخرج من غير حفظ', okType: 'danger', onOk: () => { st.draft = clone(saved()); go(); } }); };
  function go(id) { st.tab = id; try { history.replaceState(null, '', '#seller-' + id); } catch (e) { /* sandboxed */ } R(); }
  function view() {
    const head = K.PageHead('البائع الذكي', 'الأيقونة اللي بتشرح كل منتج للزائر على الموقع: الكلام اللي بيقوله، وإمتى يقوله، وكلام كل منتج');
    if (!st.raw && !st.loading && !st.err) setTimeout(load);
    if (st.err) return [head, U.InlineNote({ kind: 'error', children: st.err, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: load }) })];
    if (!st.draft) return [head, K.Empty('بنحمّل…', '')];
    const tabs = K.MainTabs({ items: TABS.map(([id, label]) => ({ id, label })), active: st.tab, label: 'أقسام البائع الذكي', onChange: (id) => { if (id !== st.tab) leave(() => go(id)); } });
    const off = !saved().on && st.tab !== 'run' ? U.InlineNote({ kind: 'warning', children: 'البائع مقفول على الموقع دلوقتي — بيتشغّل من تاب «التشغيل».' }) : null;
    const ro = !st.may ? U.InlineNote({ kind: 'info', children: 'بتشوف الصفحة بس — التعديل لنفس ناس «تخيّل» (الأدمن بيحددهم).' }) : null;
    const body = st.tab === 'words' ? wordsTab() : st.tab === 'states' ? statesTab() : st.tab === 'lines' ? linesTab() : st.tab === 'issues' ? issuesTab() : runTab();
    return [head, tabs, off, ro, h('div', { class: 'panel sel-panel', role: 'tabpanel', 'aria-labelledby': 'tab-' + st.tab }, ...body.filter(Boolean))].filter(Boolean);
  }
  function route(hs) {
    const m = /^seller(?:-(run|words|states|occasions|lines|issues))?$/.exec(hs); if (!m) return false;
    if (st.link && st.link.lost) st.link = null; // opened again: the link's state is asked for again
    st.tab = m[1] === 'occasions' ? 'words' : m[1] || 'run'; return true; // the old address of the occasions opens the words (§2-1)
  }
  let who = null;
  document.addEventListener('ib:directory', () => {
    const me = window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me(); const id = me ? me.id : null;
    if (id !== who) { who = id; Object.assign(st, { raw: null, draft: null, err: '', lines: null }); if (window.IBPages.current === 'seller') R(); }
  });
  document.addEventListener('ib:products', () => { if ((st.tab === 'lines' || st.tab === 'issues') && window.IBPages.current === 'seller' && !document.querySelector('.scrim')) R(); });
  document.addEventListener('ib:settings-links', () => { if (st.tab === 'run' && window.IBPages.current === 'seller' && !document.querySelector('.scrim')) R(); });
  window.IBSellerTeam = { st, load, rowsOfFile, slimStates };
  window.IBPages.register('seller', { title: 'البائع الذكي', hash: route, defaultHash: () => 'seller-' + st.tab, canLeave: leave, view });
})();
