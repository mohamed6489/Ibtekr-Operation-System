// The orders' quick filters (Safwat 2 Dec — «اقدر اضيف فلتر سريع و اعدل اللي موجودين او امسحهم … هنبني كل الفلاتر السريعة بنفس
// الشروط الموجودة في الفلتر … لو من الادارة اقدر اضيفه ليا لوحدي او لدور معين او كل الاعضاء» —
// docs/superpowers/plans/2026-12-02-order-quick-filters.md).
// A quick filter = a name + a tree of the orders filter's own conditions: { op: 'and' | 'or', items: [condition | group] }, a
// condition = { f: the field's key, op, v }. Two places hold them — no table of their own:
//   * the shared ones — «كل الأعضاء» / «دور معين» — in the public settings row «quick», key `orderFilters` (the admin alone writes a
//     settings row — RLS; every member reads this one whole with settings_public());
//   * a member's own — «ليا لوحدي» — in user_prefs «orders.filters» (owner-only RLS; the key «فلاتري المحفوظة» had, so a filter a
//     member saved there shows as his quick filter).
// Until the admin writes the shared list it reads as DEFAULTS — the four Safwat named; his first change writes the whole list, so
// a default he edited or deleted stays so. A role's filter shows to the members who carry that role (primary or extra) and to the
// admin; the page hides nothing the server would not give — a filter is a view of orders the member already reads.
// Every write answers { ok, reason, message } and never throws.
(function () {
  'use strict';
  const KEY = 'orderFilters'; const PREF = 'orders.filters'; const SECTION = 'quick';
  const NAME_MAX = 30; const SHARED_MAX = 40; const MINE_MAX = 20; const DEPTH = 3; const ITEMS = 20; const CONDS = 40; const VAL_MAX = 120;
  const ID_RE = /^[a-z0-9-]{1,40}$/; const ROLE_RE = /^[a-z0-9_]{1,40}$/; const F_RE = /^[a-z]{1,12}$/; const OP_RE = /^[a-z]{1,8}$/;
  // the builder's own values (block 29 — MKV / DLAB / the confirmation's statuses); a test reads them from the page's source
  const MK_ONE = 'فردي (مبتكر واحد)'; const MK_MANY = 'جماعي (أكتر من مبتكر)';
  const C = (f, v) => ({ f, op: 'eq', v }); const any = (...items) => ({ op: 'or', items }); const all = (...items) => ({ op: 'and', items });
  const LATE = () => any(C('deliv', 'متأخر'), C('deliv', 'قابل للتأخير'));
  // Safwat's four, for every member, built from the conditions the filter itself offers
  const DEFAULTS = Object.freeze([
    { id: 'd-single-late', name: 'أوردرات فردية متأخرة', scope: 'all', fb: all(C('mk', MK_ONE), LATE()) },
    { id: 'd-multi-late', name: 'أوردرات جماعية متأخرة', scope: 'all', fb: all(C('mk', MK_MANY), LATE()) },
    { id: 'd-single', name: 'أوردرات فردية', scope: 'all', fb: all(C('mk', MK_ONE), any(C('cf', 'مؤكد بعربون'), C('cf', 'مؤكد بدون عربون'))) },
    { id: 'd-unconfirmed', name: 'أوردرات غير مؤكدة', scope: 'all', fb: all(C('cf', 'غير مؤكد'), any(C('mk', MK_ONE), C('mk', MK_MANY))) },
  ]);
  const SCOPES = Object.freeze([['me', 'ليا لوحدي'], ['role', 'دور معين'], ['all', 'كل الأعضاء']]);
  const MESSAGES = { name: 'اكتب اسم للفلتر السريع الأول.', empty: 'ضيف شرط واحد على الأقل وكمّله.', exists: 'فيه فلتر سريع بالاسم ده — اختار اسم تاني.',
    full: 'وصلت لأقصى عدد من الفلاتر السريعة — امسح واحد الأول.', role: 'اختار الدور اللي هيظهرله الفلتر.', forbidden: 'الفلتر ده بتاع الإدارة — مش من عندك تعديله.',
    missing: 'الفلتر ده مابقاش موجود — اتحدّثت القايمة قدامك.', stale: 'الفلاتر السريعة اتغيّرت من شوية (عضو تاني أو شاشة تانية) — اتحدّثت قدامك، جرّب تاني.',
    network: 'تعذّر الحفظ — جرّب تاني.' };
  const no = (reason, message) => ({ ok: false, reason, message: message || MESSAGES[reason] || MESSAGES.network });
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const emit = () => quiet(() => document.dispatchEvent(new CustomEvent('ib:order-filters')));
  const S = () => window.IBSettings || null; const P = () => window.IBPrefs || null;
  const me = () => (window.IBDirectory && window.IBDirectory.me ? window.IBDirectory.me() : null);
  const isAdmin = () => { const m = me(); return !!m && m.role_id === 'admin' && m.status === 'active'; };
  const myRoles = () => { const m = me(); return m ? [m.role_id].concat(Array.isArray(m.extra_roles) ? m.extra_roles : []).filter(Boolean).map(String) : []; };
  const text = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max);
  const cleanName = (n) => text(n, 200).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };

  // ---------- the tree: its shape and its size, nothing else (the page tests a condition; a field or a condition it does not know
  // matches every order). The marks a filter in use carries (q) never go into a saved one.
  function tree(g, depth, count) {
    if (!g || typeof g !== 'object' || !Array.isArray(g.items)) return null;
    const out = { op: g.op === 'or' ? 'or' : 'and', items: [] };
    for (const it of g.items.slice(0, ITEMS)) {
      if (it && typeof it === 'object' && Array.isArray(it.items)) { const sub = depth < DEPTH ? tree(it, depth + 1, count) : null; if (sub && sub.items.length) out.items.push(sub); continue; }
      if (!it || typeof it !== 'object' || !F_RE.test(String(it.f || '')) || !OP_RE.test(String(it.op || '')) || count.n >= CONDS) continue;
      count.n += 1; out.items.push({ f: String(it.f), op: String(it.op), v: text(it.v, VAL_MAX) });
    }
    return out;
  }
  const clean = (fb) => { const t = tree(fb, 1, { n: 0 }); return t && t.items.length ? t : null; };
  const fields = (fb) => { const out = []; (function walk(g) { (g && g.items || []).forEach((it) => { if (it.items) walk(it); else if (out.indexOf(it.f) < 0) out.push(it.f); }); })(fb); return out; };

  // ---------- reading
  const row = (x, scope) => {
    if (!x || typeof x !== 'object') return null; const name = cleanName(x.name); const fb = clean(x.fb); if (!name || !fb) return null;
    if (scope === 'me') return { id: ID_RE.test(String(x.id || '')) ? String(x.id) : 'm-' + hash(name), name, fb, scope: 'me', role: null };
    if (!ID_RE.test(String(x.id || ''))) return null; const sc = x.scope === 'role' ? 'role' : 'all'; const role = sc === 'role' ? String(x.role || '') : null;
    return sc === 'role' && !ROLE_RE.test(role) ? null : { id: String(x.id), name, fb, scope: sc, role };
  };
  // the admin reads his own copy of the row (fresh the moment he saves); every other member the public one
  function sharedSrc() {
    const s = S(); if (!s) return null;
    const own = isAdmin() && s.data && s.data.loaded && s.section ? s.section(SECTION) : null; if (own && Array.isArray(own[KEY])) return own[KEY];
    const pub = s.public ? s.public() : null; const q = pub && pub.quick; return q && Array.isArray(q[KEY]) ? q[KEY] : null;
  }
  const written = () => !!sharedSrc();
  const shared = () => { const seen = {}; return (sharedSrc() || DEFAULTS).map((x) => row(x, 'shared')).filter((x) => x && !seen[x.id] && (seen[x.id] = 1)).slice(0, SHARED_MAX); };
  const mine = () => { const p = P(); const v = p && p.get ? p.get(PREF) : null; const seen = {};
    return (Array.isArray(v) ? v : []).map((x) => row(x, 'me')).filter((x) => x && !seen[x.id] && (seen[x.id] = 1)).slice(0, MINE_MAX); };
  /** The quick filters this member sees, in their order: the shared ones (everyone's, his roles' — the admin every one), then his
   *  own. `edit` = he may change or delete it. */
  function list() {
    const adm = isAdmin(); const roles = myRoles();
    return shared().filter((f) => adm || f.scope === 'all' || roles.indexOf(f.role) > -1).map((f) => Object.assign({}, f, { edit: adm }))
      .concat(mine().map((f) => Object.assign({}, f, { edit: true })));
  }
  const get = (id) => list().find((f) => f.id === id) || null;
  const scopes = () => (isAdmin() ? SCOPES.slice() : SCOPES.slice(0, 1));
  // the roles the admin picks from (the rows the directory read — not the hidden ones)
  const roles = () => { const D = window.IBDirectory; const L = D && D.roles ? D.roles() : [];
    return L.filter((r) => r && ROLE_RE.test(String(r.id || '')) && !r.hidden).map((r) => ({ id: String(r.id), name: String(r.name || r.id) })); };
  const roleName = (id) => { const r = roles().find((x) => x.id === id); return r ? r.name : String(id || ''); };
  const scopeText = (f) => (!f ? '' : f.scope === 'me' ? 'ليك انت بس' : f.scope === 'role' ? 'لدور «' + roleName(f.role) + '»' : 'لكل الأعضاء');

  // ---------- writing: the whole list of its place each time
  const stored = (f) => (f.scope === 'me' ? { id: f.id, name: f.name, fb: f.fb } : Object.assign({ id: f.id, name: f.name, fb: f.fb, scope: f.scope }, f.scope === 'role' ? { role: f.role } : {}));
  async function putShared(next) {
    const s = S(); if (!s || !s.save) return no('network'); if (!isAdmin()) return no('forbidden');
    try {
      if (s.ensure) await s.ensure();
      const r = await s.save(SECTION, { [KEY]: next.map(stored) });
      if (!r || !r.ok) return no(r && (r.reason === 'stale' || r.reason === 'forbidden') ? r.reason : 'network');
      if (s.loadPublic) await Promise.resolve(s.loadPublic()).catch(() => {}); // the copy every member reads
      return { ok: true };
    } catch (e) { return no('network'); }
  }
  async function putMine(next) {
    const p = P(); if (!p || !p.set) return no('network');
    try { const r = await p.set(PREF, next.map(stored)); return r && r.ok === false ? no('network') : { ok: true }; } catch (e) { return no('network'); }
  }
  const newId = (scope) => (scope === 'me' ? 'm-' : 's-') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  /** Add a quick filter (no id) or change one. input = { id?, name, fb, scope: 'me' | 'role' | 'all', role? } — a member who is not
   *  the admin saves for himself whatever he asks. → { ok, id } | { ok: false, reason, message } */
  async function save(input) {
    const x = input || {}; const adm = isAdmin();
    const name = cleanName(x.name); if (!name) return no('name');
    const fb = clean(x.fb); if (!fb) return no('empty');
    const scope = adm && (x.scope === 'role' || x.scope === 'all') ? x.scope : 'me';
    const role = scope === 'role' ? String(x.role || '') : null; if (scope === 'role' && !ROLE_RE.test(role)) return no('role');
    const id0 = ID_RE.test(String(x.id || '')) ? String(x.id) : null; const sh = shared(); const mi = mine();
    const wasShared = id0 ? sh.find((f) => f.id === id0) : null; const wasMine = id0 && !wasShared ? mi.find((f) => f.id === id0) : null;
    if (id0 && !wasShared && !wasMine) return no('missing');
    if (wasShared && !adm) return no('forbidden');
    const id = id0 || newId(scope);
    if (list().some((f) => f.id !== id && same(f.name, name))) return no('exists');
    const next = { id, name, fb, scope, role };
    if (scope === 'me') {
      const L = wasMine ? mi.map((f) => (f.id === id ? next : f)) : mi.concat([next]); if (L.length > MINE_MAX) return no('full');
      if (wasShared) { const r0 = await putShared(sh.filter((f) => f.id !== id)); if (!r0.ok) return r0; } // his own now: out of the shared list first
      const r = await putMine(L); if (!r.ok) return r;
    } else {
      const L = wasShared ? sh.map((f) => (f.id === id ? next : f)) : sh.concat([next]); if (L.length > SHARED_MAX) return no('full');
      const r = await putShared(L); if (!r.ok) return r;
      if (wasMine) await putMine(mi.filter((f) => f.id !== id)); // shared now: no second copy in his own
    }
    emit(); return { ok: true, id };
  }
  /** Delete a quick filter the member may change. → { ok } | { ok: false, reason, message } */
  async function remove(id) {
    const key = String(id || ''); const sh = shared(); const mi = mine();
    if (mi.some((f) => f.id === key)) { const r = await putMine(mi.filter((f) => f.id !== key)); if (!r.ok) return r; emit(); return { ok: true }; }
    if (!sh.some((f) => f.id === key)) return no('missing');
    if (!isAdmin()) return no('forbidden');
    const r = await putShared(sh.filter((f) => f.id !== key)); if (!r.ok) return r; emit(); return { ok: true };
  }

  window.IBOrderFilters = { DEFAULTS, SCOPES, MK_ONE, MK_MANY, NAME_MAX, SHARED_MAX, MINE_MAX, MESSAGES, clean, cleanName, fields, list, get, shared, mine, written, scopes, roles, roleName, scopeText, isAdmin, save, remove };
})();
