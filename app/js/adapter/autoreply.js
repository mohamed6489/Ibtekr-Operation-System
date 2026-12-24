// «الرد الآلي» on live — the page's only way to the server (0222 / 0223, docs/superpowers/plans/2026-12-06-autoreply-live.md phase 2).
// The items of the three audiences (الفريق · العملاء · المبتكرين) — ردود · استفسارات · طلبات, each a row of ar_items with its `spec`
// (the prototype v35's item: element · data type · modes · keywords · texts · choices · steps · approval · send time) —, the custom
// sub-sections (ar_subs), the system boxes deleted while empty (ar_hidden), the settings row «ar», and what the engine leaves for the
// team (مستني موافقة · اللي مالوش رد · سجل المحرك). The page keeps the prototype's shapes; this file maps a row to them and back.
//
//   IBAutoReply.load({ quiet })   reads everything the member may (cs.view ≠ N); state(): idle | loading | ready | error
//   .rows() / .subs() / .hidden() / .settings() / .approvals() / .learned() / .runs()
//   .saveItem(row)       → { ok, row } | { ok: false, reason, message } — row { id?, aud, kind, name, sub_id, spec, active, sort, at? }; an
//                          edit goes only while the row still carries the stamp the screen read (`at` = its updated_at when the form
//                          opened — «حد تاني غيّره»: stale)
//   .saveSpecs([{ id, spec }])  the items that followed a default — one request (0223 ar_items_specs, under the same RLS)
//   .ensureRuns(from, to)  the engine's log for a period of Cairo days (read 1000 by 1000, the last 90 days at most — ar_runs' life)
//   .missing()           the tables are not on the server yet (0222 / 0223 not applied)
//   .removeItems(ids) · .setActive(ids, on) · .moveItems(ids, subId | null)
//   .addSub(aud, kind, name) · .renameSub(id, name) · .removeSub(id) · .orderSubs(ids)
//   .hide(aud, kind, box) · .unhide(aud, kind, box)
//   .saveSettings(patch)  the admin's (IBSettings.save('ar', …) — the same stamp rule)
//   .decideLearned(id, 'added' | 'dismissed')
//   .phrases()           what the customers' messages taught it, live: [{ id, phrase, item, ai, seen, at }] (0302 — ai: Claude learned it, seen: somebody
//                        looked at it) · .decidePhrase(id, ok) «تمام» / «شيل» — taken off = never learned again
//   .brainTry(text)      «شوف رد Claude» of «جرّب المحادثة» — a real call on the day's money (cs-auto `try`): nothing is sent, nothing is learned
//   .brainSpent()        what today cost, in dollars (the admin sees every row — ar_brain_spent)
// The writes follow 0222's rules (cs.manage = F for the customers and the makers, the admin for the team). Every change dispatches
// ib:autoreply. activity_log: cs.ar.* with ids, kinds and counts — never a text, a keyword, a choice or a name.
(function () {
  'use strict';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const me = () => (window.IBDirectory && window.IBDirectory.me ? window.IBDirectory.me() : null);
  const perm = (k) => { const D = window.IBDirectory; return D && D.perm ? D.perm(k) : 'N'; };
  const isAdmin = () => { const m = me(); return !!m && m.role_id === 'admin' && m.status === 'active'; };
  const emit = (detail) => quiet(() => document.dispatchEvent(new CustomEvent('ib:autoreply', { detail: detail || {} })));
  const log = (action, detail, id) => { const L = window.IBActivity; if (L && L.log) quiet(() => L.log(action, detail, { entity: 'ar', entity_id: id || null })); };
  const AUDS = ['customers', 'makers', 'team']; const KINDS = ['reply', 'ask', 'req'];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const MESSAGES = { forbidden: 'مفيش صلاحية للإجراء ده', stale: 'حد تاني غيّر ده من شوية — اتحدّث قدامك، راجعه واحفظ تاني', notfound: 'مش موجود — يمكن اتمسح',
    network: 'تعذّر الاتصال — جرّب تاني', invalid: 'البيانات مش مقبولة', server: 'حصلت مشكلة — جرّب تاني', missing: 'الرد الآلي لسه ماتجهّزش على السيستم', name: 'الاسم من حرف لـ 80', dup: 'فيه واحد بالاسم ده',
    decided: 'الطلب ده اتقرر قبل كده — حد تاني سبقك', own: 'مينفعش توافق على طلبك إنت' };
  const reasonOf = (err) => { const code = String((err && err.code) || ''); const msg = String((err && err.message) || '');
    if (code === '22023' && /decided/.test(msg)) return 'decided'; if (code === '22023' && /own/.test(msg)) return 'own';
    return code === '42501' ? 'forbidden' : code === 'P0002' ? 'notfound' : code === '23505' ? 'dup' : code === '42883' || code === 'PGRST202' || code === '42P01' || code === 'PGRST205' ? 'missing' : /^2[23]/.test(code) ? 'invalid' : 'server'; };
  const no = (reason) => ({ ok: false, reason, message: MESSAGES[reason] || MESSAGES.server });
  const fail = (err) => no(reasonOf(err));
  const can = () => ({ view: perm('cs.view') !== 'N', manage: perm('cs.manage') === 'F', admin: isAdmin() });
  const mayWrite = (aud) => (aud === 'team' ? can().admin : can().manage || can().admin);

  let st = 'idle'; let gen = 0; let pending = null;
  const D = { rows: [], subs: [], hidden: [], settings: null, approvals: [], learned: [], phrases: [], runs: [], missing: false, win: null };
  const ITEM_COLS = 'id, aud, kind, name, sub_id, spec, active, sort, updated_at';
  // the engine's log — numbers and codes only (no message, no phone); `lang` = meta.lang ('en' = answered in English), `brain` = meta.brain
  // (what Claude did with it — match · answer · choose · upset · team · none —, or why he didn't read it)
  const RUN_COLS = 'id, at, aud, channel, conversation_id, item_id, what, result, code, lang:meta->>lang, brain:meta->>brain';
  const phraseOf = (r) => ({ id: r.id, phrase: String(r.phrase || ''), item: String(r.meaning || ''), ai: r.by_ai === true, seen: !!r.decided_at, at: r.created_at });
  // the API gives a thousand rows at a time
  async function readPhrases(cl) {
    const data = [];
    for (let i = 0; i < 4000; i += 1000) {
      const r = await read(cl, cl.from('ai_phrases').select('id, phrase, meaning, by_ai, decided_at, created_at').eq('aud', 'customers').eq('status', 'learned').order('id', { ascending: false }).range(i, i + 999));
      if (r.error) return r; data.push(...(r.data || [])); if ((r.data || []).length < 1000) break;
    }
    return { data };
  }
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const cairoToday = () => { const A = window.IBActivity; const now = new Date().toISOString(); return A && A.cairoDay ? A.cairoDay(now) : now.slice(0, 10); };
  const addDays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // a period's runs, 1000 by 1000 (the API's page) — 20 pages at most
  async function readRuns(cl, from, to) {
    const A = window.IBActivity; const b = A && A.dayBounds ? A.dayBounds(from, to) : { gte: from + 'T00:00:00Z', lte: to + 'T23:59:59Z' }; const out = [];
    for (let i = 0; i < 20; i += 1) {
      let q = cl.from('ar_runs').select(RUN_COLS).order('at', { ascending: false }).range(i * 1000, i * 1000 + 999);
      if (b.gte) q = q.gte('at', b.gte); if (b.lte) q = q.lte('at', b.lte);
      const r = await read(cl, q); if (r.error) return out.length ? { data: out } : r;
      out.push(...r.data); if (r.data.length < 1000) break;
    }
    return { data: out };
  }
  const okRow = (r) => r && AUDS.includes(r.aud) && KINDS.includes(r.kind) && r.spec && typeof r.spec === 'object';
  async function read(cl, q) { try { const { data, error } = await q; if (error) return { error }; return { data: data || [] }; } catch (e) { return { error: { code: 'network' } }; } }
  function load(o) {
    const opt = o || {}; const cl = c(); if (!cl) { st = 'ready'; return Promise.resolve(); }
    // nobody signed in yet (a refresh while standing on the page: it is drawn once before the session is back) — nothing is asked and the
    // state stays as it was, so the draw that follows the sign-in reads. It used to say «ready» with nothing read, and the page stayed on
    // «بنحمّل الردود…» for good (Safwat 7 Dec — «الرد الالي مش بتحمل»)
    if (!me()) return Promise.resolve();
    if (pending && !opt.force) return pending;
    if (!can().view) { D.rows = []; D.subs = []; D.hidden = []; D.settings = null; D.approvals = []; D.learned = []; D.phrases = []; D.runs = []; D.win = null; st = 'ready'; emit({ loaded: true }); return Promise.resolve(); }
    const g = ++gen; if (!opt.quiet || st === 'idle') st = st === 'ready' ? 'ready' : 'loading';
    const win = D.win || { from: addDays(cairoToday(), -30), to: cairoToday() };
    pending = Promise.all([
      read(cl, cl.from('ar_items').select(ITEM_COLS).order('aud').order('kind').order('sort').limit(2000)),
      read(cl, cl.from('ar_subs').select('id, aud, kind, name, sort').order('sort').limit(500)),
      read(cl, cl.from('ar_hidden').select('aud, kind, box').limit(500)),
      read(cl, cl.rpc('ar_settings')),
      read(cl, cl.rpc('ar_approvals_list', { p_status: null })),
      read(cl, cl.from('ar_learned').select('id, aud, message, how, reply, suggestion, conversation_id, status, created_at').eq('status', 'pending').order('created_at', { ascending: false }).limit(300)),
      readRuns(cl, win.from, win.to),
      readPhrases(cl), // (none before 0302)
    ]).then(([items, subs, hid, set, appr, learned, runs, phrases]) => {
      if (g !== gen) return;
      D.missing = !!(items.error && reasonOf(items.error) === 'missing');
      if (items.error && !D.missing) { if (!opt.quiet || st !== 'ready') st = 'error'; return; }
      D.rows = (items.data || []).filter(okRow); D.subs = subs.data || []; D.hidden = hid.data || [];
      D.settings = set.data && typeof set.data === 'object' && !Array.isArray(set.data) ? set.data : null;
      D.approvals = appr.data || []; D.learned = learned.data || []; D.phrases = (phrases.data || []).filter((r) => r && r.phrase && r.meaning).map(phraseOf); if (!runs.error) { D.runs = runs.data || []; D.win = win; } st = 'ready';
    }).then(() => { if (g === gen) { pending = null; emit({ loaded: true }); } });
    return pending;
  }
  const clear = () => { gen += 1; pending = null; runsP = null; Object.assign(D, { rows: [], subs: [], hidden: [], settings: null, approvals: [], learned: [], phrases: [], runs: [], missing: false, win: null }); st = 'idle'; };
  // the reports' period: its runs read when the window read so far does not cover it (ar_runs lives 90 days — 0222's data_cleanup)
  let runsP = null;
  function ensureRuns(from, to) {
    const cl = c(); if (!cl || st !== 'ready' || !can().view || !DAY.test(String(from || '')) || !DAY.test(String(to || ''))) return Promise.resolve();
    const f = from < addDays(cairoToday(), -90) ? addDays(cairoToday(), -90) : from; const w = D.win;
    if (w && w.from <= f && w.to >= to) return Promise.resolve(); if (runsP) return runsP;
    const want = { from: w && w.from < f ? w.from : f, to: w && w.to > to ? w.to : to }; const g = gen;
    runsP = readRuns(cl, want.from, want.to).then((r) => { runsP = null; if (g !== gen || r.error) return; D.runs = r.data || []; D.win = want; emit({ runs: true }); });
    return runsP;
  }

  // ---------- the items ----------
  const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  async function saveItem(row) {
    const cl = c(); if (!cl) return no('network');
    if (!row || !AUDS.includes(row.aud) || !KINDS.includes(row.kind) || !row.spec || typeof row.spec !== 'object') return no('invalid');
    if (!mayWrite(row.aud)) return no('forbidden');
    const name = clean(row.name, 80); if (!name) return no('name');
    const rec = { name, sub_id: row.sub_id && UUID.test(row.sub_id) ? row.sub_id : null, spec: row.spec, active: row.active !== false, sort: Number.isFinite(row.sort) ? row.sort : 0 };
    try {
      if (row.id && UUID.test(row.id)) {
        const was = D.rows.find((x) => x.id === row.id); const L = window.IBLive; const stamp = row.at || (was && was.updated_at) || null;
        if (L && L.guarded && stamp) {
          const r = await L.guarded(cl, 'ar_items', { id: row.id }, rec, { updated_at: stamp });
          if (!r.ok) { if (r.reason === 'stale' || r.reason === 'missing') load({ quiet: true, force: true }); return no(r.reason === 'missing' ? 'notfound' : r.reason); }
        } else { const { error } = await cl.from('ar_items').update(rec).eq('id', row.id); if (error) return fail(error); }
        const { data, error } = await cl.from('ar_items').select(ITEM_COLS).eq('id', row.id).maybeSingle();
        if (error || !data) return error ? fail(error) : no('notfound');
        put(data); log('cs.ar.item.edit', row.aud + ' ' + row.kind, row.id); emit({ item: row.id }); return { ok: true, row: data };
      }
      const { data, error } = await cl.from('ar_items').insert(Object.assign({ aud: row.aud, kind: row.kind }, rec)).select(ITEM_COLS).single();
      if (error) return fail(error);
      put(data); log('cs.ar.item.add', row.aud + ' ' + row.kind, data.id); emit({ item: data.id }); return { ok: true, row: data };
    } catch (e) { return no('network'); }
  }
  const put = (r) => { const i = D.rows.findIndex((x) => x.id === r.id); if (i >= 0) D.rows[i] = r; else D.rows.push(r); };
  // a change on many rows (the switches, the moves, the deletes) — one request; what the server took is read back
  async function many(ids, fn, action) {
    const cl = c(); if (!cl) return no('network'); const list = (ids || []).filter((x) => UUID.test(x)); if (!list.length) return { ok: true, count: 0 };
    const auds = [...new Set(D.rows.filter((r) => list.includes(r.id)).map((r) => r.aud))]; if (auds.some((a) => !mayWrite(a))) return no('forbidden');
    try { const { error } = await fn(cl, list); if (error) return fail(error); } catch (e) { return no('network'); }
    await load({ quiet: true, force: true }); log(action, String(list.length), list.length === 1 ? list[0] : null); return { ok: true, count: list.length };
  }
  const removeItems = (ids) => many(ids, (cl, l) => cl.from('ar_items').delete().in('id', l), 'cs.ar.item.delete');
  const setActive = (ids, on) => many(ids, (cl, l) => cl.from('ar_items').update({ active: !!on }).in('id', l), on ? 'cs.ar.item.on' : 'cs.ar.item.off');
  const moveItems = (ids, subId) => many(ids, (cl, l) => cl.from('ar_items').update({ sub_id: subId && UUID.test(subId) ? subId : null }).in('id', l), 'cs.ar.item.move');
  async function saveSpecs(rows) {
    const cl = c(); if (!cl) return no('network');
    const list = (rows || []).filter((r) => r && UUID.test(String(r.id || '')) && r.spec && typeof r.spec === 'object' && !Array.isArray(r.spec)); if (!list.length) return { ok: true, count: 0 };
    const auds = [...new Set(D.rows.filter((r) => list.some((x) => x.id === r.id)).map((r) => r.aud))]; if (auds.some((a) => !mayWrite(a))) return no('forbidden');
    let n = 0; try { const { data, error } = await cl.rpc('ar_items_specs', { p: list.map((r) => ({ id: r.id, spec: r.spec })) }); if (error) return fail(error); n = Number(data) || 0; } catch (e) { return no('network'); }
    await load({ quiet: true, force: true }); log('cs.ar.item.follow', String(n)); return { ok: true, count: n };
  }

  // ---------- the sub-sections and the deleted system boxes ----------
  async function addSub(aud, kind, name) {
    const cl = c(); if (!cl) return no('network'); if (!AUDS.includes(aud) || !KINDS.includes(kind)) return no('invalid'); if (!mayWrite(aud)) return no('forbidden');
    const n = clean(name, 60); if (!n) return no('name');
    const sort = D.subs.filter((x) => x.aud === aud && x.kind === kind).length;
    try { const { data, error } = await cl.from('ar_subs').insert({ aud, kind, name: n, sort }).select('id, aud, kind, name, sort').single(); if (error) return fail(error);
      D.subs.push(data); log('cs.ar.sub.add', aud + ' ' + kind, data.id); emit({ sub: data.id }); return { ok: true, row: data }; } catch (e) { return no('network'); }
  }
  async function subWrite(id, fn, action) {
    const cl = c(); if (!cl) return no('network'); const s = D.subs.find((x) => x.id === id); if (!s) return no('notfound'); if (!mayWrite(s.aud)) return no('forbidden');
    try { const { error } = await fn(cl, s); if (error) return fail(error); } catch (e) { return no('network'); }
    await load({ quiet: true, force: true }); log(action, s.aud + ' ' + s.kind, id); return { ok: true };
  }
  const renameSub = (id, name) => { const n = clean(name, 60); return n ? subWrite(id, (cl) => cl.from('ar_subs').update({ name: n }).eq('id', id), 'cs.ar.sub.rename') : Promise.resolve(no('name')); };
  const removeSub = (id) => subWrite(id, (cl) => cl.from('ar_subs').delete().eq('id', id), 'cs.ar.sub.delete');
  async function orderSubs(ids) {
    const cl = c(); if (!cl) return no('network'); const list = (ids || []).map((id) => D.subs.find((x) => x.id === id)).filter(Boolean); if (!list.length) return { ok: true };
    if (list.some((s) => !mayWrite(s.aud))) return no('forbidden');
    try { for (let i = 0; i < list.length; i += 1) { if (list[i].sort === i) continue; const { error } = await cl.from('ar_subs').update({ sort: i }).eq('id', list[i].id); if (error) return fail(error); list[i].sort = i; } } catch (e) { return no('network'); }
    log('cs.ar.sub.order', String(list.length)); emit({ subs: true }); return { ok: true };
  }
  async function hide(aud, kind, box) {
    const cl = c(); if (!cl) return no('network'); if (!mayWrite(aud)) return no('forbidden'); const b = clean(box, 40); if (!b) return no('invalid');
    try { const { error } = await cl.from('ar_hidden').insert({ aud, kind, box: b }); if (error && reasonOf(error) !== 'dup') return fail(error); } catch (e) { return no('network'); }
    if (!D.hidden.some((x) => x.aud === aud && x.kind === kind && x.box === b)) D.hidden.push({ aud, kind, box: b }); log('cs.ar.box.hide', aud + ' ' + kind); emit({ hidden: true }); return { ok: true };
  }
  async function unhide(aud, kind, box) {
    const cl = c(); if (!cl) return no('network'); if (!mayWrite(aud)) return no('forbidden');
    try { const { error } = await cl.from('ar_hidden').delete().eq('aud', aud).eq('kind', kind).eq('box', box); if (error) return fail(error); } catch (e) { return no('network'); }
    D.hidden = D.hidden.filter((x) => !(x.aud === aud && x.kind === kind && x.box === box)); log('cs.ar.box.unhide', aud + ' ' + kind); emit({ hidden: true }); return { ok: true };
  }

  // ---------- the settings (the admin's) and what the engine learned ----------
  async function saveSettings(patch) {
    if (!isAdmin()) return no('forbidden'); const S = window.IBSettings; if (!S || !S.save) return no('network');
    if (S.ensure) { const e = await S.ensure(); if (e && e.ok === false) return no(e.reason || 'network'); }
    const r = await S.save('ar', patch); if (!r || !r.ok) return r || no('server');
    D.settings = Object.assign({}, D.settings || {}, patch); emit({ settings: true }); return { ok: true };
  }
  async function decideLearned(id, status) {
    const cl = c(); if (!cl) return no('network'); if (!['added', 'dismissed'].includes(status)) return no('invalid');
    try { const { error } = await cl.rpc('ar_learned_decide', { p_id: id, p_status: status }); if (error) return fail(error); } catch (e) { return no('network'); }
    D.learned = D.learned.filter((x) => x.id !== id); emit({ learned: id }); return { ok: true };
  }

  // a phrase the customers' messages taught it (0302 — ar_phrase_decide: cs.manage F): «تمام» leaves it, «شيل» takes it off for good
  async function decidePhrase(id, ok) {
    const cl = c(); if (!cl) return no('network'); if (!mayWrite('customers')) return no('forbidden');
    try { const { error } = await cl.rpc('ar_phrase_decide', { p_id: id, p_ok: !!ok }); if (error) return fail(error); } catch (e) { return no('network'); }
    D.phrases = ok ? D.phrases.map((x) => (x.id === id ? Object.assign({}, x, { seen: true }) : x)) : D.phrases.filter((x) => x.id !== id); emit({ phrase: id }); return { ok: true };
  }
  async function brainTry(text) {
    const cl = c(); if (!cl) return no('network'); if (!mayWrite('customers')) return no('forbidden'); const t = String(text || '').trim().slice(0, 500); if (!t) return no('invalid');
    try { const { data, error } = await cl.functions.invoke('cs-auto', { body: { action: 'try', text: t } }); if (error || !data) return no('server'); return Object.assign({ ok: data.result === 'ok' }, data); } catch (e) { return no('network'); }
  }
  async function brainSpent() { const cl = c(); if (!cl) return null; try { const { data, error } = await cl.rpc('ar_brain_spent'); return error || data == null ? null : Number(data) || 0; } catch (e) { return null; } }

  // «مستني موافقة» (phase 5 — 0248): whoever the request reaches decides it; approved = a request for the item's team, and the requester is
  // told on his own conversation by the next tick (cs-auto — _shared/ar-approvals.ts)
  async function decide(id, ok, note) {
    const cl = c(); if (!cl) return no('network');
    const n = String(note || '').trim(); if (n.length > 300 || /[<>]/.test(n)) return no('invalid');
    let data;
    try { const r = await cl.rpc('ar_approval_decide', { p_id: id, p_ok: !!ok, p_note: n || null }); if (r.error) { const f = fail(r.error); if (f.reason === 'decided') load({ quiet: true, force: true }); return f; } data = r.data; } catch (e) { return no('network'); }
    D.approvals = D.approvals.map((a) => (a.id === id ? Object.assign({}, a, { status: ok ? 'approved' : 'rejected', decided_at: new Date().toISOString(), decided_by: (window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me() && (window.IBDirectory.me().uid || window.IBDirectory.me().id)) || a.decided_by, note: n || null, ticket_id: (data && data.ticket) || a.ticket_id }) : a));
    emit({ approvals: id }); return { ok: true, ticket: (data && data.ticket) || null };
  }

  // another member's change (0223 — the group «autoreply» of the change signal) reads the rows again, quietly, while the page is open
  { const L = window.IBLive; if (L && L.on) L.on('autoreply', () => (st === 'ready' ? load({ quiet: true, force: true }) : null)); }

  window.IBAutoReply = { load, clear, state: () => st, can, mayWrite, missing: () => D.missing, ensureRuns, runsWindow: () => D.win,
    rows: () => D.rows.slice(), subs: () => D.subs.slice(), hidden: () => D.hidden.slice(), settings: () => D.settings, approvals: () => D.approvals.slice(), learned: () => D.learned.slice(), phrases: () => D.phrases.slice(), runs: () => D.runs.slice(),
    saveItem, saveSpecs, removeItems, setActive, moveItems, addSub, renameSub, removeSub, orderSubs, hide, unhide, saveSettings, decideLearned, decidePhrase, brainTry, brainSpent, decide, MESSAGES };
})();
