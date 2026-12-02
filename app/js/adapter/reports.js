// The saved reports (0195 — Safwat 1 Dec [#15, #16, #17], docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4): one
// definition for the smart report (sent at its time) and the custom one (shown in a page) — its elements › data type › states (and the
// customers' filters), its shape, who sees it and, when it is sent too, its time. A definition holds no data: the rows are computed in
// the browser by the pages' own functions under the member's own rights (app/js/pages/reports-engine.js).
//
//   IBReportDefs.load({ quiet })  reads reports_list() (what the member sees — the server decides); state(): idle | loading | ready | error
//   IBReportDefs.all()            every report he reads (the admin: everyone's, to manage them)
//   IBReportDefs.mine()           the ones that show in his pages by default (his own, the company's, his roles')
//   IBReportDefs.get(id)
//   IBReportDefs.save(def)        → { ok, id } | { ok: false, reason, message } — report_save (the server checks who may give which «مين يشوفه»)
//   IBReportDefs.remove(id)       → { ok } | { ok: false, … } — report_delete
//                                 An edit and a delete (0203 — docs/superpowers/plans/2026-12-02-report-edit-scope.md): the admin, and its maker
//                                 while he may give the «مين يشوفه» it has — the server's `can_edit` on each row (`canEdit`). A report shared
//                                 beyond that is the admin's to manage; a refused write reads the list again.
//   IBReportDefs.own(def)         the signed-in member made it
//   IBReportDefs.beyond(def)      … and it is not his to change (shared beyond what he may give)
//   IBReportDefs.scopes()         the «مين يشوفه» choices the signed-in member may give: [{ value: 'company' | 'role:<id>' | 'me', label }]
//   IBReportDefs.placed(key) / place(key, ref) / unplace(key, ref)
//                                 «إضافة تقرير موجود»: what the member put in a page himself — per member in user_prefs «reports.placed»
//                                 { <page key>: [ 'rep:<id>' | 'tab:<reports tab>:<block id>' ] } (never on the server's rows)
// Every change dispatches ib:reports. activity_log: the RPCs write their own rows (the id, the scope and the shape — never a name).
(function () {
  'use strict';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const me = () => (window.IBDirectory && window.IBDirectory.me ? window.IBDirectory.me() : null);
  const isAdmin = () => { const m = me(); return !!m && m.role_id === 'admin' && m.status === 'active'; };
  const emit = (detail) => quiet(() => document.dispatchEvent(new CustomEvent('ib:reports', { detail: detail || {} })));
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const MESSAGES = { forbidden: 'مفيش صلاحية للإجراء ده', scope: 'مش من صلاحيتك تشارك التقرير بالشكل ده — اختار «ليا بس» أو فريقك', notfound: 'التقرير مش موجود، أو تعديله ومسحه مش من حقك',
    network: 'تعذّر الاتصال — جرّب تاني', invalid: 'بيانات التقرير مش مقبولة', server: 'حصلت مشكلة — جرّب تاني', missing: 'التقارير المحفوظة محتاجة تحديث قاعدة البيانات (0195) — كلّم المبرمج',
    name: 'اسم التقرير: من حرف لـ 80 من غير < >', spec: 'اختار العنصر ونوع البيانات ووضع واحد على الأقل', send: 'ميعاد الإرسال مش مظبوط', role: 'اختار الفريق', 'too': 'وصلت لأقصى عدد تقارير (100) — امسح تقرير قديم الأول' };
  const reasonOf = (err) => { const code = String((err && err.code) || ''); const msg = String((err && err.message) || '');
    return /scope/.test(msg) && code === '42501' ? 'scope' : code === '42501' ? 'forbidden' : code === 'P0002' ? 'notfound' : code === '42883' || code === 'PGRST202' || code === '42P01' ? 'missing' : /^2[23]/.test(code) ? 'invalid' : 'server'; };
  const fieldOf = (err) => { const m = /invalid: (\w+)/.exec(String((err && err.message) || '')); return m ? m[1] : null; };
  const fail = (err) => { const reason = reasonOf(err); const field = reason === 'invalid' ? fieldOf(err) : null; return { ok: false, reason, field, message: (field && MESSAGES[field]) || MESSAGES[reason] || MESSAGES.server }; };

  let st = 'idle'; let rows = []; let gen = 0; let pending = null;
  const toDef = (r) => ({ id: r.id, name: r.name || '', spec: r.spec && typeof r.spec === 'object' ? r.spec : { parts: [] }, shape: r.shape || 'table', scope: r.scope || 'me', roleId: r.role_id || null,
    home: r.home || '', send: r.send && typeof r.send === 'object' ? r.send : null, lastSent: r.last_sent || null, createdBy: r.created_by || null, ownerName: r.owner_name || '',
    createdAt: r.created_at || '', canEdit: r.can_edit === true, mine: r.mine !== false });
  function load(o) {
    const opt = o || {}; const cl = c(); if (!cl) { st = 'ready'; rows = []; return Promise.resolve(); }
    if (!me()) return Promise.resolve(); // nobody signed in (a page drawn once more after a sign-out): nothing is asked
    if (pending && !opt.force) return pending;
    const g = ++gen; if (!opt.quiet || st === 'idle') st = st === 'ready' ? 'ready' : 'loading';
    pending = Promise.resolve(cl.rpc('reports_list')).then(({ data, error }) => {
      if (g !== gen) return;
      if (error) { if (reasonOf(error) === 'missing') { rows = []; st = 'ready'; } else if (!opt.quiet || st !== 'ready') st = 'error'; }
      else { rows = (data || []).map(toDef); st = 'ready'; }
    }, () => { if (g === gen && (!opt.quiet || st !== 'ready')) st = 'error'; }).then(() => { if (g === gen) { pending = null; emit({ loaded: true }); } });
    return pending;
  }
  const ensure = () => { if (st === 'idle' && me()) load(); return st === 'ready'; };
  const all = () => rows.slice();
  const mine = () => rows.filter((r) => r.mine);
  const get = (id) => rows.find((r) => r.id === id) || null;
  const clear = () => { gen += 1; pending = null; rows = []; st = 'idle'; };

  // «مين يشوفه» [#17]: the admin — the company, any team, himself; a role's manager — his team(s), himself; an employee — himself
  function scopes() {
    const m = me(); if (!m) return [{ value: 'me', label: 'ليا بس' }];
    const S = window.IBSettings; const T = window.IBTickets; const out = [];
    const roleName = (id) => { const l = quiet(() => (S && S.roleLabel ? S.roleLabel(id) : null)) || quiet(() => { const x = (T && T.rolesOf ? T.rolesOf() : []).find((r) => r.role_id === id || r.id === id); return x ? x.label || x.name : null; }); return l || id; };
    const roles = quiet(() => (window.IBDirectory && window.IBDirectory.roles ? window.IBDirectory.roles() : [])) || [];
    if (isAdmin()) {
      out.push({ value: 'company', label: 'الشركة كلها' });
      roles.filter((r) => r && !r.hidden).forEach((r) => out.push({ value: 'role:' + r.id, label: 'فريق: ' + (r.name || roleName(r.id)) }));
    } else {
      roles.filter((r) => r && !r.hidden && (r.manager_id === m.id || (m.role_id === r.id && m.level === 'manager'))).forEach((r) => out.push({ value: 'role:' + r.id, label: 'فريقي: ' + (r.name || roleName(r.id)) }));
    }
    out.push({ value: 'me', label: 'ليا بس' });
    return out;
  }
  const scopeLabel = (d) => (!d ? '' : d.scope === 'company' ? 'الشركة كلها' : d.scope === 'me' ? (d.createdBy && me() && d.createdBy === me().id ? 'ليا بس' : 'لـ ' + (d.ownerName || 'صاحبه') + ' بس')
    : 'فريق ' + ((quiet(() => (window.IBDirectory && window.IBDirectory.roles ? window.IBDirectory.roles() : [])) || []).find((r) => r.id === d.roleId) || { name: d.roleId || '' }).name);

  // a write the server refused as «not his to change»: the report went, or it is shared wider than it was — the list is read again
  // so the screen stops offering what the server refuses (0203)
  async function refused(err) { const f = fail(err); if (f.reason === 'notfound') { try { await load({ quiet: true, force: true }); } catch (e) { /* the refusal is what he is told */ } } return f; }
  const own = (d) => { const m = me(); return !!d && !!m && d.createdBy === m.id; };
  const beyond = (d) => own(d) && !d.canEdit;
  async function save(def) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network', message: MESSAGES.network };
    const d = def || {}; const name = String(d.name || '').trim();
    if (!name || name.length > 80 || /[<>]/.test(name)) return { ok: false, reason: 'invalid', field: 'name', message: MESSAGES.name };
    const p = { name, spec: d.spec, shape: d.shape || 'table', scope: d.scope || 'me', role: d.scope === 'role' ? d.roleId || '' : '', home: d.home || 'reports:orders', send: d.send || null };
    if (d.id) { if (!UUID.test(String(d.id))) return { ok: false, reason: 'invalid', message: MESSAGES.invalid }; p.id = d.id; }
    try {
      const { data, error } = await cl.rpc('report_save', { p });
      if (error) return refused(error);
      await load({ quiet: true, force: true });
      return { ok: true, id: String(data || d.id || '') };
    } catch (e) { return { ok: false, reason: 'network', message: MESSAGES.network }; }
  }
  async function remove(id) {
    const cl = c(); if (!cl || !UUID.test(String(id))) return { ok: false, reason: 'network', message: MESSAGES.network };
    try {
      const { error } = await cl.rpc('report_delete', { p_id: id });
      if (error) return refused(error);
      rows = rows.filter((r) => r.id !== id); emit({ removed: id });
      // what the member placed of it goes with it (his own prefs)
      const all0 = placedAll(); let changed = false; Object.keys(all0).forEach((k) => { const l = all0[k].filter((x) => x !== 'rep:' + id); if (l.length !== all0[k].length) { changed = true; if (l.length) all0[k] = l; else delete all0[k]; } });
      if (changed && window.IBPrefs) window.IBPrefs.set(PLACED, all0);
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'network', message: MESSAGES.network }; }
  }

  // ---- «إضافة تقرير موجود»: the member's own placements (user_prefs)
  const PLACED = 'reports.placed'; const REF = /^(rep:[0-9a-f-]{36}|tab:[a-z]{2,16}:.{1,160})$/;
  function placedAll() { const p = window.IBPrefs && window.IBPrefs.get(PLACED); const out = {};
    if (p && typeof p === 'object' && !Array.isArray(p)) Object.keys(p).forEach((k) => { if (Array.isArray(p[k])) { const l = p[k].filter((x) => typeof x === 'string' && REF.test(x)); if (l.length) out[k] = l; } });
    return out; }
  const placed = (key) => (placedAll()[key] || []).slice();
  function place(key, ref) { if (!key || !REF.test(String(ref))) return; const a = placedAll(); const l = a[key] || []; if (l.includes(ref) || l.length >= 40) return; a[key] = l.concat([ref]); if (window.IBPrefs) window.IBPrefs.set(PLACED, a); emit({ placed: key }); }
  function unplace(key, ref) { const a = placedAll(); const l = (a[key] || []).filter((x) => x !== ref); if (l.length) a[key] = l; else delete a[key]; if (window.IBPrefs) window.IBPrefs.set(PLACED, a); emit({ placed: key }); }

  // the open screens read the reports again when one changes (0195: the «settings» group's signal)
  quiet(() => { const hook = () => { const L = window.IBLive; if (L && L.on && !hook.done) { hook.done = true; L.on('settings', () => (st === 'ready' ? load({ quiet: true, force: true }) : null)); } }; hook(); document.addEventListener('ib:directory', hook); });

  window.IBReportDefs = { load, ensure, state: () => st, all, mine, get, save, remove, clear, scopes, scopeLabel, own, beyond, placed, place, unplace, MESSAGES, isAdmin };
})();
