// AI content (phase 5.3, docs/superpowers/plans/2026-10-29-phase-5-3-ai-content.md): the ai-content Edge Function (Claude — the
// server checks products.add / products.edit, the key, the monthly cap and the member's throttle) and the member's ai_runs (RLS:
// their own rows, the admin's all) for «سجل المحتوى». Suggestions only: nothing here writes the site (the content tool saves
// through IBProducts.save, the studio its batch through IBStudio.save). Every call returns a Promise of { ok, … } and never
// throws; reason 'forbidden' / 'invalid' (+ field) / 'missing' / 'not_configured' / 'ai_cap' / 'busy' / 'ai_error' / 'network'.
// Each answer is logged through IBActivity.log as product.ai.write / product.ai.studio (the source, the fields asked and the ids —
// never a text). Decision 8: the AI settings (the model, the effort, the monthly cap) live in public.settings section «ai» — read
// with settings.view (every member of the tool), written by the admin only (the 0002 policies) — and the server reads that row
// before every call, over the secrets; monthSpend() is this Cairo month's cost (ai_month_cost: the member's own runs, the admin's all).
(function () {
  'use strict';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const perm = (key) => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm(key) : 'N');
  const isAdmin = () => { const D = window.IBDirectory; const me = D && D.me && D.me(); return !!me && me.role_id === 'admin' && me.status === 'active'; };
  // the server's rule (decision 7): the tool needs products.add or products.edit = F, the studio products.add = F, saving products.edit = F;
  // the settings (decision 8): the admin
  const can = () => ({ write: perm('products.add') === 'F' || perm('products.edit') === 'F', studio: perm('products.add') === 'F', save: perm('products.edit') === 'F', settings: isAdmin() });
  const MAX_PHOTO = 1568; // Claude reads a photo at this size; the server takes 2 MB of base64 at most
  // the listed models / efforts (the server's MODELS / EFFORTS in _shared/ai-content.js) with their labels, and about one product's
  // cost on each (decision 2) for the confirmations
  const MODELS = [{ id: 'claude-opus-5-5', label: 'Claude Opus 5.5 — أدق', cost: 0.05 }, { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 — أرخص بالنص', cost: 0.025 },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 — الأرخص (للبسيط)', cost: 0.002 }]; // the light one since the owner's 22 Nov (a model of his own under the company)
  const EFFORTS = [{ id: 'low', label: 'سريع — تفكير أقل' }, { id: 'medium', label: 'متوازن' }, { id: 'high', label: 'متأني — تفكير أكتر' }];
  const DEFAULTS = { model: 'claude-opus-5-5', effort: 'medium', cap: null };
  const EST_COST = MODELS[0].cost;
  let last = null; // the last settings read (estCost before any read = the default model)
  const estCost = (model) => (MODELS.find((m) => m.id === (model || (last && last.model))) || MODELS[0]).cost;

  async function invoke(body, signal) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const { data, error } = await cl.functions.invoke('ai-content', signal ? { body, signal } : { body });
      if (error || !data) {
        const s = error && error.context && error.context.status;
        let b = null; try { b = error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) { b = null; }
        const reason = s === 401 || s === 403 ? 'forbidden' : s === 400 ? 'invalid' : s === 404 ? 'missing' : s === 409 ? 'exists' : s === 402 ? 'ai_cap' : s === 429 ? 'busy' : s === 503 ? 'not_configured' : s === 502 ? 'ai_error' : 'network';
        return { ok: false, reason, field: b && b.field ? String(b.field) : null };
      }
      return { ok: true, body: data };
    } catch (e) { return { ok: false, reason: e && e.name === 'AbortError' ? 'cancelled' : 'network' }; }
  }
  const log = (action, detail, entity, id) => quiet(() => window.IBActivity && window.IBActivity.log && window.IBActivity.log(action, detail, { entity, entity_id: id == null ? null : String(id) }));
  // the member's instructions (IBAIAsk): no <>, one space, ≤ 500 — '' = none
  const cleanNotes = (v) => String(v == null ? '' : v).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  const answer = (b) => ({ ok: true, result: b.result === 'refused' ? 'refused' : 'ok', missing: Array.isArray(b.missing) ? b.missing : [], model: typeof b.model === 'string' ? b.model : '', cost: Number(b.cost_usd) || 0, runId: b.run_id || null });

  // the content tool: { source: data | image | product, outputs, langs, tone, data?, current?, image?, productId? }
  // → { ok, result: 'ok' | 'refused', out: { ar?, en? }, missing, model, cost, runId }
  async function write(req) {
    const body = { action: 'write', source: req.source, outputs: req.outputs, langs: req.langs, tone: req.tone || 'warm' };
    if (req.data) body.data = req.data;
    if (req.current) body.current = req.current;
    if (req.image) body.image = { media_type: req.image.media_type, data: req.image.data };
    if (req.productId) body.product_id = Number(req.productId);
    const notes = cleanNotes(req.notes); if (notes) body.notes = notes; // the member's instructions (IBAIAsk) — never logged
    const r = await invoke(body);
    if (!r.ok) return r;
    const out = Object.assign(answer(r.body), { out: r.body.out && typeof r.body.out === 'object' ? r.body.out : {} });
    log('product.ai.write', [req.source, req.outputs.join(', '), req.langs.join(', ')].concat(req.productId ? ['#' + req.productId] : [], out.result === 'refused' ? ['refused'] : []).join(' · '), 'products', req.productId || null);
    return out;
  }
  // the studio: one batch item (read by the server from the saved batch) → { ok, result, fields, missing, model, cost }
  // notes = the member's instructions from the popup (IBAIAsk, the owner 15 Nov) — sent only when written; the server cleans them again
  // styles: the shop's own styles ([{ en, ar }] from IBStudio.siteStyles — comments decision 51); the AI's style is one of them
  async function studio(batchId, index, want, notes, styles) {
    const n = cleanNotes(notes);
    const sty = Array.isArray(styles) && styles.length && want.includes('attrs') ? styles.slice(0, 200).map((x) => ({ en: String(x.en || '').slice(0, 40), ar: String(x.ar || '').slice(0, 40) })).filter((x) => x.en) : null;
    const r = await invoke(Object.assign({ action: 'studio', batch_id: batchId, index, want }, n ? { notes: n } : {}, sty && sty.length ? { styles: sty } : {}));
    if (!r.ok) return r;
    const out = Object.assign(answer(r.body), { fields: r.body.fields && typeof r.body.fields === 'object' ? r.body.fields : {} });
    log('product.ai.studio', ['#' + (index + 1), want.join(', ')].concat(out.result === 'refused' ? ['refused'] : []).join(' · '), 'studio_batches', batchId);
    return out;
  }

  // «الطقم» (B2, 28 Dec): the copy of a bundle — its name and description in both languages from the pieces it holds. The pieces go by
  // their IDS (the server reads their names itself with the member's own client — a name typed on the page is not the site's product);
  // the price is IBundleRules' work, never the model's. notes = the member's instructions from IBAIAsk.
  async function bundle(ids, opts) {
    const o = opts || {};
    const list = (Array.isArray(ids) ? ids : []).map((x) => ({ id: Number(x && x.id != null ? x.id : x), qty: Math.max(1, Math.min(99, Math.floor(Number(x && x.qty) || 1))) }))
      .filter((x) => Number.isInteger(x.id) && x.id > 0);
    if (list.length < 2) return { ok: false, reason: 'invalid' };
    const n = cleanNotes(o.notes);
    const cat = String(o.category || '').trim().slice(0, 300);
    const pct = Number(o.discountPct) || 0;
    const r = await invoke(Object.assign({ action: 'bundle', ids: list }, n ? { notes: n } : {}, cat ? { category: cat } : {}, pct > 0 ? { discountPct: pct } : {}));
    if (!r.ok) return r;
    // the server answers the four boxes on the body itself ({ result, nameAr, nameEn, descAr, descEn, … } — runAi spreads cleanBundle's
    // answer), never under a `fields` key: read there, a string or nothing
    const fields = {}; for (const k of ['nameAr', 'nameEn', 'descAr', 'descEn']) if (typeof r.body[k] === 'string' && r.body[k].trim()) fields[k] = r.body[k].trim();
    const out = Object.assign(answer(r.body), { fields });
    log('product.ai.bundle', [list.length + ' قطع'].concat(out.result === 'refused' ? ['refused'] : []).join(' · '), 'studio_batches', null);
    return out;
  }

  // decision 13 (the owner, 1 Nov): a product category typed in the studio with no prompts in the template → the server has Claude
  // write its three shot prompts (Nano Banana Pro) into shot_prompts → { ok, result, category, rows, prompts, missing, model, cost }
  async function shotPrompts(category) {
    const r = await invoke({ action: 'prompts', category: String(category || '').trim() });
    if (!r.ok) return r;
    const out = Object.assign(answer(r.body), { category: typeof r.body.category === 'string' ? r.body.category : String(category || '').trim(), rows: Number(r.body.rows) || 0, prompts: Array.isArray(r.body.prompts) ? r.body.prompts : [] });
    log('product.ai.prompts', [out.category, out.rows + ' prompts'].concat(out.result === 'refused' ? ['refused'] : []).join(' · '), 'shot_prompts', null);
    return out;
  }

  // Safwat 22 Dec (2026-12-22-category-ai.md decision 3 — «لما اكتب الاسم بالانجليزي او بالعربي اللغة التانية تترجم»): a new category's name
  // in the other language while it is typed in «قسم جديد» → { ok, name } ('' = nothing usable: the box stays as it is). The light model
  // (the `translate` command), on the monthly cap; who makes a category (the admin or products.add = F). Logged as product.ai.category
  // — the direction only, never the name. `signal` drops an ask the member has typed past.
  async function categoryName(name, from, parent, signal) {
    const plainText = (v, max) => String(v == null ? '' : v).replace(/<[^>]*>/g, ' ').replace(/[<>%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
    const n = plainText(name, 80);
    if (!n || (from !== 'en' && from !== 'ar')) return { ok: false, reason: 'invalid' };
    const p = plainText(parent, 300);
    const r = await invoke(Object.assign({ action: 'category_name', name: n, from }, p ? { parent: p } : {}), signal);
    if (!r.ok) return r;
    const out = Object.assign(answer(r.body), { name: typeof r.body.name === 'string' ? r.body.name.replace(/[<>%]/g, '').trim().slice(0, 80) : '' });
    log('product.ai.category', from + ' → ' + (from === 'en' ? 'ar' : 'en') + (out.result === 'refused' ? ' · refused' : ''), 'woo_categories', null);
    return out;
  }

  // «اعمل تصميمك» (2026-12-23-design-editor.md decision 50): one short suggestion for a field the customer reads → { ok, text } or
  // { ok: false, message }. x: { field, lang, context, avoid } — words of the screen only, never a customer's
  async function designWrite(x) {
    const r = await invoke({ action: 'design_words', field: x.field, lang: x.lang === 'en' ? 'en' : 'ar', context: x.context || {}, avoid: (x.avoid || []).slice(-12) });
    if (!r.ok) return { ok: false, reason: r.reason, message: { not_configured: 'الذكاء الاصطناعي لسه مش مربوط. الأدمن بيربطه من «الإعدادات › الربط بالمنصات».', ai_cap: 'سقف الذكاء الاصطناعي للشهر ده خلص.', busy: 'فيه طلبات كتير دلوقتي. جرّب بعد شوية.', forbidden: 'ده مش من صلاحياتك.' }[r.reason] || 'مقدرناش نكتب اقتراح دلوقتي. جرّب تاني.' };
    const text = typeof r.body.text === 'string' ? r.body.text.replace(/[<>]/g, '').trim() : '';
    log('product.ai.design', String(x.field) + (text ? '' : ' · empty'), 'design_products', null);
    return text ? { ok: true, text } : { ok: false, reason: 'empty', message: 'مفيش اقتراح مناسب. جرّب تاني.' };
  }

  // phase 12 T1 (decision 8): the header's assistant — one turn: { mode: 'chat' | 'filter', turns: [{ role, text }] (the last one the
  // member's), context: { page, tab, period, vendors, statuses }, signal? } → { ok, result: 'ok' | 'refused', text, actions: [{ name,
  // input }] (the page executes them with its own functions — a money entry is a confirm card there), tools (the data kinds read),
  // model, cost, runId }. The server reads our tables with the member's own JWT (RLS), so any signed-in member may ask.
  // Logged as assistant.chat / assistant.filter — the action names and the data kinds only, never the question or the answer.
  async function assistant(req) {
    const r0 = req || {};
    const turns = (Array.isArray(r0.turns) ? r0.turns : []).filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string' && t.text.trim()).slice(-12).map((t) => ({ role: t.role, text: t.text.slice(0, 1000) }));
    if (!turns.length || turns[turns.length - 1].role !== 'user') return { ok: false, reason: 'invalid', field: 'turns' };
    const mode = r0.mode === 'filter' ? 'filter' : 'chat';
    const c0 = r0.context && typeof r0.context === 'object' ? r0.context : {};
    const context = {};
    if (typeof c0.page === 'string') context.page = c0.page;
    if (typeof c0.tab === 'string') context.tab = c0.tab;
    if (c0.period && typeof c0.period.from === 'string' && typeof c0.period.to === 'string') context.period = { from: c0.period.from, to: c0.period.to };
    if (Array.isArray(c0.vendors)) context.vendors = c0.vendors.filter((x) => typeof x === 'string').slice(0, 300);
    if (Array.isArray(c0.statuses)) context.statuses = c0.statuses.filter((x) => typeof x === 'string').slice(0, 30);
    // the outside model's company the member picked for this message (the owner 22 Nov); the server keeps to the linked ones
    const provider = ['claude', 'openai', 'gemini'].includes(r0.provider) ? r0.provider : undefined;
    // the owner 22 Nov («من غير ما يكون عندوا كل معلومات الشركة الا لو انا وافقت»): the data kinds the member approved for THIS request —
    // none = the model gets the message only; the server gives a kind's rows only when it is listed here, and answers `need`
    // (the kinds it wants) for the assistant to ask about
    const KINDS = ['summary', 'orders', 'sales', 'vendors', 'vendor', 'customers', 'buyers', 'messages', 'tickets', 'tasks', 'expenses', 'inventory', 'hr', 'files', 'balances', 'pnl', 'order_pnl', 'review', 'plan', 'returns']; // the server's DATA_KINDS, all of them: a kind missing here is a question never asked (tests/functions/share-kinds.test.mjs)
    const kinds = (l) => (Array.isArray(l) ? l : []).filter((k, i, a) => KINDS.includes(k) && a.indexOf(k) === i);
    const share = kinds(r0.share);
    const r = await invoke(Object.assign({ action: 'assistant', mode, turns, context }, provider ? { provider } : {}, mode === 'chat' ? { share } : {}), r0.signal);
    if (!r.ok) return r;
    const out = Object.assign(answer(r.body), { text: typeof r.body.text === 'string' ? r.body.text : '', actions: (Array.isArray(r.body.actions) ? r.body.actions : []).filter((a) => a && typeof a.name === 'string' && a.input && typeof a.input === 'object'), tools: Array.isArray(r.body.tools) ? r.body.tools.filter((t) => typeof t === 'string') : [] , report: Array.isArray(r.body.report) ? r.body.report.filter((x) => x && typeof x.kind === 'string' && x.data && typeof x.data === 'object') : [] /* decision 23: the «تفاصيل» report */ });
    out.need = kinds(r.body.need).filter((k) => !share.includes(k)); out.shared = kinds(r.body.shared).filter((k) => share.includes(k));
    // what left for an outside model: the company and the kinds only — never a row, a number or the question
    if (provider && out.shared.length) log('assistant.share', provider + ' · ' + out.shared.join(', '), 'ai_runs', out.runId);
    log('assistant.' + mode, [out.actions.map((a) => a.name).join(', ') || 'no action', out.need.length ? 'asks for: ' + out.need.join(', ') : out.tools.length ? 'data: ' + out.tools.join(', ') : 'no data'].concat(out.result === 'refused' ? ['refused'] : []).join(' · '), 'ai_runs', out.runId);
    return out;
  }

  // «سجل المحتوى»: the last texts of the content tool, newest first
  async function history(limit) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const { data, error } = await cl.from('ai_runs').select('id, created_at, source, label, product_id, model, cost_usd, output')
        .eq('action', 'write').eq('status', 'ok').order('created_at', { ascending: false }).limit(limit || 20);
      if (error) return { ok: false, reason: 'network' };
      return { ok: true, rows: (data || []).map((x) => ({ id: x.id, at: x.created_at, source: x.source || '', label: x.label || '', productId: x.product_id || null, model: x.model || '', cost: Number(x.cost_usd) || 0,
        out: x.output && x.output.out && typeof x.output.out === 'object' ? x.output.out : {} })) };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // the settings row «ai» → { ok, model, effort, cap, fromRow } (the defaults for a missing row — the server then falls back to its
  // secrets, which the page cannot see; fromRow says which values the row holds)
  async function settings() {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const { data, error } = await cl.from('settings').select('data').eq('section', 'ai').maybeSingle();
      if (error) return { ok: false, reason: error.code === '42501' ? 'forbidden' : 'network' };
      const d = data && data.data && typeof data.data === 'object' ? data.data : {};
      const cap = Number(d.monthly_limit_usd);
      last = { model: MODELS.some((m) => m.id === d.model) ? d.model : DEFAULTS.model, effort: EFFORTS.some((e) => e.id === d.effort) ? d.effort : DEFAULTS.effort,
        cap: Number.isFinite(cap) && cap > 0 ? cap : null, fromRow: Object.keys(d).filter((k) => d[k] != null && d[k] !== '') };
      return Object.assign({ ok: true }, last);
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the admin saves { model, effort, cap } (cap: a positive number of dollars, or null = the secret's cap if any, else none) → upsert
  // of the row; logged as product.ai.settings (the three values — no secret is involved)
  async function saveSettings({ model, effort, cap }) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().settings) return { ok: false, reason: 'forbidden' };
    if (!MODELS.some((m) => m.id === model)) return { ok: false, reason: 'invalid', field: 'model' };
    if (!EFFORTS.some((e) => e.id === effort)) return { ok: false, reason: 'invalid', field: 'effort' };
    const n = cap == null || cap === '' ? null : Number(cap);
    if (n !== null && !(Number.isFinite(n) && n > 0 && n <= 100000)) return { ok: false, reason: 'invalid', field: 'cap' };
    try {
      // the row's other keys (the image settings of 5.4: image_model / image_monthly_credits) stay
      const cur = await cl.from('settings').select('data').eq('section', 'ai').maybeSingle();
      if (cur.error) return { ok: false, reason: cur.error.code === '42501' ? 'forbidden' : 'network' };
      const keep = cur.data && cur.data.data && typeof cur.data.data === 'object' ? cur.data.data : {};
      const { error } = await cl.from('settings').upsert({ section: 'ai', data: Object.assign({}, keep, { model, effort, monthly_limit_usd: n }) }, { onConflict: 'section' });
      if (error) return { ok: false, reason: error.code === '42501' ? 'forbidden' : 'network' };
      last = { model, effort, cap: n, fromRow: ['model', 'effort'].concat(n !== null ? ['monthly_limit_usd'] : []) };
      log('product.ai.settings', [model, effort, n !== null ? '$' + n : 'no cap'].join(' · '), 'settings', 'ai');
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // this Cairo month: the cost (ai_month_cost — the member's own runs, the admin's every member's) and the runs by action
  const cairoMonth = (iso) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit' }).format(new Date(iso)); } catch (e) { return String(iso).slice(0, 7); } };
  async function monthSpend() {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const { data: total, error } = await cl.rpc('ai_month_cost');
      if (error) return { ok: false, reason: 'network' };
      const now = new Date(); const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 3 * 3600 * 1000).toISOString(); // a little before the month in Cairo
      const { data: rows, error: e2 } = await cl.from('ai_runs').select('action, status, cost_usd, created_at').gte('created_at', since).neq('action', 'voice').limit(2000); // the seller's voice files (thousands a month, no dollars) would push these out of the page
      if (e2) return { ok: false, reason: 'network' };
      const month = cairoMonth(now.toISOString());
      const mine = (rows || []).filter((r) => cairoMonth(r.created_at) === month && r.status !== 'cap');
      const by = (a) => mine.filter((r) => r.action === a);
      const sum = (L) => Math.round(L.reduce((t, r) => t + (Number(r.cost_usd) || 0), 0) * 1000) / 1000;
      return { ok: true, total: Math.round((Number(total) || 0) * 1000) / 1000, runs: mine.length, write: { runs: by('write').length, cost: sum(by('write')) }, studio: { runs: by('studio').length, cost: sum(by('studio')) } };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // a photo File → { media_type: 'image/jpeg', data (base64), preview (data URL) } at most MAX_PHOTO px on the longest side, or
  // null when the browser cannot read it
  function photoOf(file) {
    return new Promise((resolve) => {
      const url = quiet(() => URL.createObjectURL(file)); if (!url) return resolve(null);
      const im = new Image();
      im.onload = () => {
        try {
          const k = Math.min(1, MAX_PHOTO / Math.max(im.naturalWidth, im.naturalHeight));
          const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
          const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(im, 0, 0, cv.width, cv.height);
          const d = cv.toDataURL('image/jpeg', 0.85); URL.revokeObjectURL(url);
          const b64 = d.slice(d.indexOf(',') + 1);
          resolve(b64 && b64.length <= 2000000 ? { media_type: 'image/jpeg', data: b64, preview: d } : null);
        } catch (e) { URL.revokeObjectURL(url); resolve(null); }
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      im.src = url;
    });
  }

  // the studio's WhatsApp flow (docs/superpowers/plans/2026-11-14-studio-flows.md, decision 11): the maker's chat screenshots (8 at
  // most, read here at Claude's size) → the template's rows in the chat's order → { ok, result, rows, missing, model, cost }
  // kinds: the sheet's shape the member chose ({ colors, sizes }, 0–5 — comments decision 42), a hint for the reading
  async function extract(files, type, photos, kinds) {
    const images = [];
    for (const f of (files || []).slice(0, 8)) { const p = await photoOf(f); if (p) images.push({ media_type: p.media_type, data: p.data }); }
    if (!images.length) return { ok: false, reason: 'invalid', field: 'images' };
    const count = (v) => Math.max(0, Math.min(5, Math.trunc(Number(v) || 0)));
    const r = await invoke({ action: 'extract', images, type: type === 'Variable' ? 'Variable' : 'Simple', photos: Math.max(0, Math.min(300, Number(photos) || 0)), kinds: { colors: count(kinds && kinds.colors), sizes: count(kinds && kinds.sizes) } });
    if (!r.ok) return r;
    const out = Object.assign(answer(r.body), { rows: Array.isArray(r.body.rows) ? r.body.rows : [] });
    log('product.ai.extract', images.length + ' · ' + out.rows.length + (out.result === 'refused' ? ' · refused' : ''), 'studio_batches', null);
    return out;
  }

  // The owner 22 Nov (model routing — «استخدم الكريديت صح»): this Cairo month's text runs for the settings card — every run's kind of work
  // (action + source), model and cost, and the totals by model. The admin's read is every member's (RLS); images (credits) and the
  // seller's voice files (characters, counted on «البائع الذكي») are not here: neither is a text run, and one catalogue is thousands of files.
  async function spendBreakdown() {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const now = new Date(); const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 3 * 3600 * 1000).toISOString(); const month = cairoMonth(now.toISOString());
      const all = [];
      for (let from = 0; from < 10000; from += 1000) {
        const { data, error } = await cl.from('ai_runs').select('action, source, model, status, cost_usd, created_at').gte('created_at', since).neq('action', 'image').neq('action', 'voice').order('created_at', { ascending: true }).range(from, from + 999);
        if (error) return { ok: false, reason: 'network' };
        all.push(...(data || [])); if (!data || data.length < 1000) break;
      }
      const rows = all.filter((r) => cairoMonth(r.created_at) === month && r.status !== 'cap' && r.status !== 'pending')
        .map((r) => ({ action: String(r.action || ''), source: String(r.source || ''), model: String(r.model || ''), cost: Number(r.cost_usd) || 0 }));
      const models = new Map();
      for (const r of rows) { const m = models.get(r.model) || { model: r.model, runs: 0, cost: 0 }; m.runs++; m.cost += r.cost; models.set(r.model, m); }
      const total = rows.reduce((t, r) => t + r.cost, 0);
      return { ok: true, total, runs: rows.length, rows, byModel: [...models.values()].sort((a, b) => b.cost - a.cost) };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // Safwat 3 Dec («حطلي امكانية كتابة نص التنبيه بالذكاء الاصطناعي» — docs/superpowers/plans/2026-12-03-alert-ai-text.md): an alert's text —
  // the team's card, the maker's own message (0213) or the customer's own message (0217 — a rule of «العملاء») — written by the AI from the
  // rule (its name, element › type › state, its other parts)
  // and the box's draft; ai-content «alert» takes the variables from the catalogue and returns { text } for the box. Nothing is saved here:
  // the admin reviews it and presses «حفظ». The admin only (the form is the admin's); the draft and the answer never go to a log.
  async function alertText(req) {
    if (!isAdmin()) return { ok: false, reason: 'forbidden' };
    const q = req || {}; const r0 = q.rule && typeof q.rule === 'object' ? q.rule : {};
    const part = (x) => ({ element: String((x && x.element) || '').slice(0, 24), type: String((x && x.type) || '').slice(0, 24), state: String((x && x.state) || '').slice(0, 60) });
    const target = q.target === 'maker' || q.target === 'customer' ? q.target : 'team';
    const MAXD = target === 'customer' ? 4000 : 600; // the customer's message has no length of ours (Safwat 21 Dec)
    const body = { action: 'alert', target, draft: String(q.draft || '').replace(/[<>]/g, '').slice(0, MAXD),
      rule: Object.assign({ name: String(r0.name || '').replace(/[<>]/g, '').slice(0, 80), mode: r0.mode === 'report' ? 'report' : 'single', conds: (Array.isArray(r0.conds) ? r0.conds : []).slice(0, 6).map(part) }, part(r0)) };
    if (target === 'customer' && q.tier) body.tier = String(q.tier).replace(/[<>{}]/g, '').slice(0, 60); // the tier's range in words
    const notes = cleanNotes(q.notes); if (notes) body.notes = notes; // the member's instructions (IBAIAsk) — never logged
    const r = await invoke(body); if (!r.ok) return r;
    const text = typeof r.body.text === 'string' ? r.body.text.replace(/[<>]/g, '').trim() : '';
    // what the admin is asked (2026-12-05-alert-vars.md): a system variable to add ({ key, known: true, mean, inText }), data no variable
    // holds ({ key, known: false, why }) — names and short lines only
    const line = (v, n) => String(v == null ? '' : v).replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
    const needs = (Array.isArray(r.body.needs) ? r.body.needs : []).filter((x) => x && typeof x.key === 'string' && line(x.key, 30)).slice(0, 8)
      .map((x) => (x.known === true ? { key: line(x.key, 30), known: true, mean: line(x.mean, 120), inText: x.inText === true } : { key: line(x.key, 30), known: false, why: line(x.why, 140) }));
    log('assistant.alert', target, 'notif_rules', null);
    return text ? Object.assign(answer(r.body), { text, needs }) : { ok: false, reason: 'empty' };
  }

  window.IBAI = { designWrite, extract, can, write, studio, bundle, shotPrompts, categoryName, assistant, history, photoOf, settings, saveSettings, monthSpend, spendBreakdown, estCost, alertText, MODELS, EFFORTS, EST_COST };
})();
