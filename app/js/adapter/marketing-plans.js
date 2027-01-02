// «الخطط والأفكار» — the adapter (AM-001, 0400 — brief-AM-v3.md / answer-AM-v1.md، خطة 2026-12-29-marketing-assistants.md).
// The plans and the ideas in one table (mkt_plans): a row is an idea until it is written out as a plan. Reading needs
// marketing.view ≠ N; every write goes through the server's own functions (mkt_plan_put · mkt_plan_status · mkt_plan_attach) —
// there is no insert / update from the page at all, so the stamp, «اعتمد» and the campaign link are the server's rules.
// Every write returns { ok, reason, field, message } and never throws; activity_log mkt.plan.* carries ids, kinds and statuses only
// — never an idea, a name, a budget or a source. Live: the «marketing» line's signal names its table (0256); one that names mkt_plans
// (`ib:mkt-plans`, adapter/marketing.js onLive) reads the list again, and nothing else does — a campaign's autosave is not a plan's change.
(function () {
  'use strict';
  const COLS = 'id, code, kind, status, name, idea, why, goal, sources, products, budget, audience, regions, from_day, to_day, pieces, expect, steps, campaign_id, agent_id, agent_at, created_by, created_at, updated_by, updated_at';
  const LIMIT = 500;
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const perm = (key) => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm(key) : 'N');
  const can = () => ({ view: perm('marketing.view') !== 'N', create: perm('marketing.create') === 'F', publish: perm('marketing.publish') === 'F' });
  const MESSAGES = { forbidden: 'مفيش صلاحية للإجراء ده', notfound: 'الخطة مش موجودة أو اتشالت', network: 'تعذّر الاتصال — جرّب تاني',
    stale: 'حد تاني عدّل الخطة دي من شوية — حدّث وشوف اللي اتغيّر', edited: 'حد عدّل الخطة بإيده بعد آخر مرة المساعد كتب فيها',
    busy: 'جرّب تحفظ تاني بعد لحظة', invalid: 'البيانات مش مظبوطة — راجعها' };
  const FIELD_MESSAGES = { name: 'اكتب اسم للخطة (لحد 120 حرف)', kind: 'اختار نوع الخطة', idea: 'الفكرة طويلة أوي (لحد 2000 حرف)', why: 'السبب أطول من 600 حرف',
    goal: 'الهدف مش من الأربعة', budget: 'الميزانية من 0 لمليون', audience: 'الجمهور أطول من 600 حرف', days: 'التاريخ الآخر لازم يكون بعد الأول',
    regions: 'المنطقة لازم تكون محافظة من محافظات الموقع', sources: 'المصادر لحد 6، وكل واحد عنوان ولينك https', products: 'المنتجات لحد 20',
    pieces: 'شكل القطع مش مظبوط', expect: 'شكل المتوقع مش مظبوط', steps: 'شكل الخطوات مش مظبوط', agent: 'اسم المساعد مش مظبوط',
    status: 'التغيير ده مش مسموح من الحالة دي', campaign: 'الكامبين مش موجودة', id: 'رقم الخطة مش مظبوط', input: 'مفيش بيانات' };
  const reasonOf = (r) => { const code = String((r && (r.error || r.code)) || ''); return /^invalid:/.test(code) ? 'invalid' : (MESSAGES[code] ? code : 'network'); };
  const fieldOf = (r) => { const m = /^invalid:(\w+)$/.exec(String((r && (r.error || r.code)) || '')); return m ? m[1] : null; };
  // AM-002: a refusal carries the row's own stamp back (mkt_plan_put sends updated_at with «edited» and «stale») — the card's «عدّل على
  // الموجود» sends it as `seen`, so a member's answer to «حد عدّل الخطة» lands on the row it was written for
  const fail = (r) => { const reason = reasonOf(r); const field = reason === 'invalid' ? fieldOf(r) : null;
    return { ok: false, reason, field, updatedAt: r && typeof r === 'object' && r.updated_at ? String(r.updated_at) : null, message: (field && FIELD_MESSAGES[field]) || MESSAGES[reason] || MESSAGES.network }; };
  const log = (action, detail, id) => { const L = window.IBActivity; if (L && L.log) quiet(() => L.log('mkt.plan.' + action, detail || '', { entity: 'marketing', entity_id: id == null ? null : String(id) })); };

  const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const arr = (v) => (Array.isArray(v) ? v : []);
  const toPlan = (r) => ({ id: r.id, code: r.code || '', kind: r.kind || 'campaign', status: r.status || 'idea', name: r.name || '', idea: r.idea || '', why: r.why || '',
    goal: r.goal || '', sources: arr(r.sources).filter((s) => s && typeof s === 'object'), products: arr(r.products).map(Number).filter((x) => Number.isFinite(x)),
    budget: num(r.budget), audience: r.audience || '', regions: arr(r.regions).filter((x) => typeof x === 'string'),
    fromDay: r.from_day || null, toDay: r.to_day || null, pieces: r.pieces && typeof r.pieces === 'object' ? r.pieces : null,
    expect: r.expect && typeof r.expect === 'object' ? r.expect : null, steps: arr(r.steps),
    campaignId: r.campaign_id || null, agentId: r.agent_id || null, agentAt: r.agent_at || null,
    createdAt: r.created_at, updatedAt: r.updated_at, createdBy: r.created_by || null, updatedBy: r.updated_by || null });

  const data = { plans: [], loaded: false, at: 0 }; // at: when the last good read STARTED (a signal older than it is already in the list)
  let gen = 0; let timer = null;

  // two reads at once: the one that started last is the list (a read from before a save never lands over the one after it)
  let seq = 0;
  async function load() {
    const cl = c(); if (!cl) return { ok: false, reason: 'network', message: MESSAGES.network };
    if (!can().view) return { ok: false, reason: 'forbidden', message: MESSAGES.forbidden };
    const g = gen; const my = ++seq; const at = Date.now();
    try {
      const { data: rows, error } = await cl.from('mkt_plans').select(COLS).order('updated_at', { ascending: false }).limit(LIMIT);
      if (error) return fail(error);
      if (g !== gen || my !== seq) return { ok: true, plans: data.plans }; // signed out meanwhile, or a newer read is on its way
      data.plans = (rows || []).map(toPlan); data.loaded = true; data.at = at;
      quiet(() => document.dispatchEvent(new CustomEvent('ib:plans')));
      return { ok: true, plans: data.plans };
    } catch (e) { return fail(e); }
  }

  async function save(input) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network', message: MESSAGES.network };
    if (!can().create) return { ok: false, reason: 'forbidden', message: MESSAGES.forbidden };
    try {
      const { data: r, error } = await cl.rpc('mkt_plan_put', { p: input || {} });
      if (error) return fail(error);
      if (!r || r.ok !== true) return fail(r);
      log(input && input.id ? 'save' : 'add', [r.status || '', input && input.kind].filter(Boolean).join(' '), r.id);
      await load();
      return { ok: true, id: r.id, code: r.code, status: r.status, updatedAt: r.updated_at, backToDraft: r.back_to_draft === true };
    } catch (e) { return fail(e); }
  }

  async function setStatus(id, status, seen) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network', message: MESSAGES.network };
    try {
      const { data: r, error } = await cl.rpc('mkt_plan_status', { p_id: id, p_status: status, p_seen: seen || null });
      if (error) return fail(error);
      if (!r || r.ok !== true) return fail(r);
      log('status', status, id); await load();
      return { ok: true, status: r.status, updatedAt: r.updated_at };
    } catch (e) { return fail(e); }
  }

  async function attach(id, campaignId) {
    const cl = c(); if (!cl || !campaignId) return { ok: false, reason: 'network', message: MESSAGES.network };
    try {
      const { data: r, error } = await cl.rpc('mkt_plan_attach', { p_id: id, p_campaign: campaignId });
      if (error) return fail(error);
      if (!r || r.ok !== true) return fail(r);
      await load();
      return { ok: true, campaignId: r.campaign_id, kept: r.kept === true };
    } catch (e) { return fail(e); }
  }

  // the governorates of the site (woo_states, 0010): the codes a plan's regions are kept in
  let statesCache = null;
  async function states() {
    if (statesCache) return statesCache;
    const cl = c(); if (!cl) return [];
    try {
      const { data: rows, error } = await cl.from('woo_states').select('code, name').order('name');
      if (error) return []; // asked again with the next opening
      statesCache = (rows || []).filter((r) => r && r.code && r.name).map((r) => ({ code: String(r.code), name: String(r.name) }));
    } catch (e) { return []; }
    return statesCache;
  }
  const statesNow = () => statesCache || [];
  const stateName = (code) => { const s = statesNow().find((x) => x.code === code); return s ? s.name : code; };

  // a teammate's change: one read a moment later, behind the member's back (no «بنحمّل…»). My own save has read the list already.
  quiet(() => document.addEventListener('ib:mkt-plans', () => {
    const heard = Date.now(); if (!data.loaded) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; if (!data.loaded || data.at >= heard) return;
      const B = window.IBBusy; const p = load(); if (B && typeof B.hush === 'function') B.hush(p); }, 1500);
  }));

  // the sign-out wipe (adapter/directory.js)
  function clear() { gen += 1; if (timer) { clearTimeout(timer); timer = null; } data.plans = []; data.loaded = false; data.at = 0; quiet(() => document.dispatchEvent(new CustomEvent('ib:plans', { detail: { cleared: true } }))); }

  window.IBPlans = { load, save, setStatus, attach, states, statesNow, stateName, can, clear, rows: () => data.plans, loaded: () => data.loaded, at: () => data.at,
    MESSAGES, FIELD_MESSAGES };
})();
