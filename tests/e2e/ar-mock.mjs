// «الرد الآلي» on live (0222 / 0223 — docs/superpowers/plans/2026-12-06-autoreply-live.md phase 2), emulated for the stand-in (not a
// test file itself): the items ar_items, the custom sub-sections ar_subs and the deleted system boxes ar_hidden (read with
// cs.view ≠ N; written with cs.manage = F, the team's rows by the admin — the RLS of 0222 / 0223, with the column grants), what the
// engine leaves ar_learned / ar_runs (read only: the team's for the admin; ar_learned's others with cs.view = F), ar_approvals /
// ar_states (no grant to a member), the readers ar_settings / ar_approvals_list (notif_rule_reaches), ar_learned_decide and
// ar_items_specs (0223 — security invoker: the rows the member may write). The items and the settings row «ar» start from the same
// module 0223's seed was written from (tools/autoreply-proto/seed.mjs). On by default — the state after the deploy;
// opts.arMissing = a project before 0222 (the tables are not there: 404 PGRST205 / PGRST202).
//   opts.autoreply = { items, subs, hidden, approvals, learned, runs, settings, phrases, spent } replaces the seeded parts it names.
// 0301 (Claude and the customers): the learned phrases are the stand-in's own ai_phrases (mock.aiPhrases, started from opts.autoreply.phrases),
// ar_phrase_decide · ar_brain_spent here, and cs-auto's `try` beside the engine's other actions (supabase-mock.mjs).
import SEED from '../../tools/autoreply-proto/seed.mjs'; // a module, not a file read: the demo copy runs this mock in the browser
const copy = (x) => JSON.parse(JSON.stringify(x));
export const AR_SEED = SEED; // the specs compare the page with the 197 starters

const COLS = {
  ar_items: ['id', 'aud', 'kind', 'name', 'sub_id', 'spec', 'active', 'sort', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  ar_subs: ['id', 'aud', 'kind', 'name', 'sort', 'created_by', 'created_at'],
  ar_hidden: ['aud', 'kind', 'box', 'created_by', 'created_at'],
  ar_learned: ['id', 'aud', 'message', 'how', 'reply', 'suggestion', 'conversation_id', 'status', 'decided_by', 'decided_at', 'created_at'],
  ar_runs: ['id', 'at', 'aud', 'channel', 'conversation_id', 'item_id', 'what', 'result', 'code', 'meta'],
};
const INSERT = { ar_items: ['aud', 'kind', 'name', 'sub_id', 'spec', 'active', 'sort'], ar_subs: ['aud', 'kind', 'name', 'sort'], ar_hidden: ['aud', 'kind', 'box'] };
const UPDATE = { ar_items: ['name', 'sub_id', 'spec', 'active', 'sort'], ar_subs: ['name', 'sort'], ar_hidden: [] };
const AUDS = ['customers', 'makers', 'team']; const KINDS = ['reply', 'ask', 'req'];
const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

export function arState(opts) {
  if (opts.arMissing) return null;
  const a = opts.autoreply || {}; const at = new Date(Date.now() - 864e5).toISOString();
  return {
    items: copy(a.items || SEED.items).map((r) => ({ sub_id: null, active: true, sort: 0, created_by: null, created_at: at, updated_by: null, updated_at: at, ...r })),
    subs: copy(a.subs || []).map((s, i) => ({ sort: i, created_by: null, created_at: at, ...s })),
    hidden: copy(a.hidden || []).map((h) => ({ created_by: null, created_at: at, ...h })),
    approvals: copy(a.approvals || []), learned: copy(a.learned || []).map((x) => ({ status: 'pending', reply: null, suggestion: {}, conversation_id: null, decided_by: null, decided_at: null, created_at: at, ...x })),
    runs: copy(a.runs || []).map((x, i) => ({ id: i + 1, channel: null, conversation_id: null, item_id: null, code: null, meta: {}, ...x })),
    settings: copy(a.settings || SEED.settings), spent: Number(a.spent) || 0, seq: 0, writes: [], calls: [],
  };
}

// ar_words_ok / ar_spec_ok (0222): the spec's shape and sizes — the meaning is the page's and the engine's
const wordsOk = (p) => p == null || (Array.isArray(p) && p.length <= 60 && p.every((w) => typeof w === 'string' && w.length >= 1 && w.length <= 60));
function specOk(kind, p) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || new TextEncoder().encode(JSON.stringify(p)).length > 24000) return false;
  if (!wordsOk(p.keys) || !wordsOk(p.keysEn)) return false;
  for (const k of ['text', 'textEn']) if (p[k] != null && (typeof p[k] !== 'string' || p[k].length > 1500)) return false;
  if (p.choices != null && (!Array.isArray(p.choices) || p.choices.length > 8 || p.choices.some((c) => !c || typeof c !== 'object' || Array.isArray(c)
    || !String(c.label || '').length || String(c.label || '').length > 60 || !String(c.to || '').length || String(c.to || '').length > 80))) return false;
  for (const k of ['modes', 'channels']) if (p[k] != null && !Array.isArray(p[k])) return false;
  for (const k of ['approval', 'timing']) if (p[k] != null && (typeof p[k] !== 'object' || Array.isArray(p[k]))) return false;
  return kind !== 'req' || p.how == null || ['steps', 'link', 'both'].includes(p.how);
}

// notif_rule_reaches (0212): «الكل» every member of the roles, «مدير» the main role's managers, «موظف» its employees and the role as an
// extra one; «الإدارة» always when it is among the roles
const reaches = (roles, level, m) => { const want = roles || []; const main = want.includes(m.role_id); const asExtra = (m.extra_roles || []).some((x) => want.includes(x));
  if (m.role_id === 'admin' && main) return true; const lv = m.level === 'manager' || m.level === 'viewer' ? m.level : 'employee';
  if (level === 'manager') return main && lv === 'manager'; if (level === 'employee') return (main && lv === 'employee') || asExtra; return main || asExtra; };

export function arRoute(c) {
  const { method, path, url, hd, u, hasPerm, isAdmin, json, mock, route } = c; const A = mock.ar;
  const tbl = /^\/rest\/v1\/(ar_items|ar_subs|ar_hidden|ar_learned|ar_runs|ar_approvals|ar_states)$/.exec(path);
  const rpc = /^\/rest\/v1\/rpc\/(ar_settings|ar_approvals_list|ar_learned_decide|ar_items_specs|ar_approval_decide|ar_phrase_decide|ar_brain_spent)$/.exec(path);
  if (!tbl && !rpc) return null;
  const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
  if (!A) return tbl ? refuse(404, 'PGRST205', 'Could not find the table \'public.' + tbl[1] + '\' in the schema cache') : refuse(404, 'PGRST202', 'Could not find the function public.' + rpc[1] + ' in the schema cache');
  if (!u || u.status !== 'active') return refuse(401, '42501', 'permission denied');
  const view = hasPerm(u, 'cs.view'); const manage = hasPerm(u, 'cs.manage') === 'F'; const admin = isAdmin(u);
  const may = (aud) => (aud === 'team' ? admin : manage); // ar_*_write (0222 / 0223)
  const b = (() => { try { return c.body(); } catch (e) { return {}; } })();
  const now = () => { A.seq += 1; return new Date(Date.now() + A.seq).toISOString(); }; // a strictly later stamp on each write
  const uid = (pre) => { A.seq += 1; return pre + '-0000-4000-8000-' + String(A.seq).padStart(12, '0'); };

  if (rpc) {
    const name = rpc[1]; A.calls.push({ fn: name, args: b });
    if (name === 'ar_settings') return json(200, view === 'N' ? null : copy(((mock.settings || []).find((x) => x.section === 'ar') || {}).data || {}));
    if (name === 'ar_approvals_list') {
      const st = b.p_status === undefined ? 'pending' : b.p_status;
      const party = (a) => { const cu = a.customer_id && ((mock.cs && mock.cs.customers) || []).find((x) => x.id === a.customer_id); const v = a.vendor_id && (mock.vendors || []).find((x) => x.id === a.vendor_id);
        const m = a.member_id && (mock.profiles || []).find((x) => x.id === a.member_id); return (cu && cu.name) || (v && v.name) || (m && m.name) || null; };
      return json(200, A.approvals.filter((a) => (st == null || a.status === st) && (admin || reaches(a.roles, a.level, u)))
        .sort((x, y) => (x.created_at < y.created_at ? 1 : -1)).slice(0, 500)
        .map((a) => ({ id: a.id, item_id: a.item_id || null, aud: a.aud, title: a.title, answers: a.answers || {}, roles: a.roles || [], level: a.level || 'manager', channels: a.channels || ['bell', 'wa'], after: a.after || [], timeout_at: a.timeout_at || null,
          status: a.status, decided_by: a.decided_by || null, decided_at: a.decided_at || null, note: a.note || null, ticket_id: a.ticket_id || null, conversation_id: a.conversation_id || null, party: party(a), created_at: a.created_at })));
    }
    if (name === 'ar_learned_decide') {
      if (!['added', 'dismissed'].includes(b.p_status)) return refuse(400, '22023', 'invalid: status');
      const x = A.learned.find((r) => r.id === b.p_id && r.status === 'pending'); if (!x) return refuse(404, 'P0002', 'not found');
      if (!may(x.aud)) return refuse(403, '42501', 'forbidden');
      Object.assign(x, { status: b.p_status, decided_by: u.id, decided_at: now() }); A.writes.push({ table: 'ar_learned', op: 'decide', id: x.id, status: b.p_status });
      return json(200, null);
    }
    if (name === 'ar_brain_spent') return json(200, admin ? A.spent : 0); // a member sums his own rows only (ai_runs' policy)
    if (name === 'ar_phrase_decide') {
      if (!manage) return refuse(403, '42501', 'forbidden'); if (typeof b.p_ok !== 'boolean') return refuse(400, '22023', 'invalid: ok');
      const x = (mock.aiPhrases || []).find((r) => r.id === Number(b.p_id) && ['customers', 'makers'].includes(r.aud)); if (!x) return refuse(404, 'P0002', 'not found');
      Object.assign(x, { status: b.p_ok ? 'learned' : 'dismissed', others: [], decided_by: u.id, decided_at: now() }); A.writes.push({ table: 'ai_phrases', op: 'decide', id: x.id, ok: b.p_ok }); return json(200, null);
    }
    if (name === 'ar_approval_decide') { // 0248: the first who decides closes it; approved = an internal request for the item's team
      const x = A.approvals.find((r) => r.id === b.p_id); if (!x) return refuse(404, 'P0002', 'not found');
      if (!admin && !reaches(x.roles, x.level, u)) return refuse(403, '42501', 'forbidden');
      if (x.member_id && x.member_id === u.id) return refuse(400, '22023', 'invalid: own');
      if (x.status !== 'pending') return refuse(400, '22023', 'invalid: decided');
      const n = b.p_note == null ? '' : String(b.p_note); if (n.length > 300 || /[<>]/.test(n)) return refuse(400, '22023', 'invalid: note');
      const ticket = b.p_ok ? uid('t2480000') : null;
      Object.assign(x, { status: b.p_ok ? 'approved' : 'rejected', decided_by: u.id, decided_at: now(), note: n || null, ticket_id: ticket });
      A.writes.push({ table: 'ar_approvals', op: 'decide', id: x.id, status: x.status }); return json(200, { status: x.status, ticket });
    }
    if (name === 'ar_items_specs') {
      const p = b.p; if (!Array.isArray(p) || p.length > 300) return refuse(400, '22023', 'invalid: rows');
      let n = 0;
      for (const x of p) {
        const r = A.items.find((i) => i.id === x.id); if (!r || !may(r.aud) || view === 'N' || !x.spec || typeof x.spec !== 'object' || Array.isArray(x.spec)) continue;
        if (!specOk(r.kind, x.spec)) return refuse(400, '23514', 'new row for relation "ar_items" violates check constraint "ar_items_spec"');
        r.spec = copy(x.spec); r.updated_at = now(); r.updated_by = u.id; firstOne(r); n += 1;
      }
      A.writes.push({ table: 'ar_items', op: 'specs', count: n }); return json(200, n);
    }
  }

  const t = tbl[1];
  if (t === 'ar_approvals' || t === 'ar_states') return refuse(401, '42501', 'permission denied for table ' + t);
  const rows = t === 'ar_items' ? A.items : t === 'ar_subs' ? A.subs : t === 'ar_hidden' ? A.hidden : t === 'ar_learned' ? A.learned : A.runs;
  // the RLS of each table's select
  const sees = (r) => (t === 'ar_learned' ? (r.aud === 'team' ? admin : view === 'F') : t === 'ar_runs' ? (r.aud === 'team' ? admin : view !== 'N') : view !== 'N');
  // select: columns, and alias:col->>key (ar_runs' lang:meta->>lang)
  const parts = (url.searchParams.get('select') || '*').split(',').map((s) => s.trim()).filter(Boolean);
  const picks = [];
  for (const s of parts) {
    if (s === '*') { picks.push((r) => Object.entries(r)); continue; }
    const m = /^(?:([a-z_]+):)?([a-z_]+)(?:->>([a-z_]+))?$/.exec(s); if (!m || !COLS[t].includes(m[2])) return refuse(400, '42703', 'column ' + t + '.' + s + ' does not exist');
    const key = m[1] || (m[3] || m[2]); picks.push((r) => [[key, m[3] ? (r[m[2]] && r[m[2]][m[3]] != null ? String(r[m[2]][m[3]]) : null) : r[m[2]] === undefined ? null : r[m[2]]]]);
  }
  const pick = (r) => Object.fromEntries(picks.flatMap((f) => f(r)));
  // the horizontal filters the adapter sends: eq. · in.(…) · is.null · gte. / lte. on a time
  const filters = [...url.searchParams].filter(([k]) => !NOT_FILTERS.has(k));
  const one = ([k, v]) => {
    if (v === 'is.null') return (r) => r[k] == null;
    if (v.startsWith('eq.')) return (r) => r[k] != null && String(r[k]) === v.slice(3);
    if (/^in\.\(.*\)$/.test(v)) { const set = v.slice(4, -1).split(',').map((x) => x.replace(/^"(.*)"$/, '$1')); return (r) => set.includes(String(r[k])); }
    if (v.startsWith('gte.')) { const T = Date.parse(v.slice(4)); return (r) => Date.parse(r[k]) >= T; }
    if (v.startsWith('lte.')) { const T = Date.parse(v.slice(4)); return (r) => Date.parse(r[k]) <= T; }
    return null;
  };
  const fns = filters.map(one); if (fns.some((f) => !f)) return refuse(400, 'PGRST100', 'mock: unsupported filter on ' + t + ': ' + filters.map((f) => f.join('=')).join('&'));
  const match = (r) => fns.every((f) => f(r));
  const single = /vnd\.pgrst\.object\+json/.test(hd.accept || '');
  const out = (list, status) => { const prefer = hd.prefer || '';
    if (/count=exact/.test(prefer) && !url.searchParams.has('select')) return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'content-range': '*/' + list.length, 'access-control-expose-headers': 'content-range' } });
    const o = list.map(pick); return /return=representation/.test(prefer) || url.searchParams.has('select') ? json(status, single ? o[0] || null : o) : route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }); };

  if (method === 'GET') {
    const keys = (url.searchParams.get('order') || '').split(',').filter(Boolean).map((k) => { const [col, dir] = k.split('.'); return [col, dir === 'desc' ? -1 : 1]; });
    const cmp = (x, y) => { for (const [col, d] of keys) { if (x[col] < y[col]) return -d; if (x[col] > y[col]) return d; } return 0; };
    const off = Number(url.searchParams.get('offset')) || 0; const lim = Math.min(Number(url.searchParams.get('limit')) || 1000, 1000);
    const list = rows.filter(sees).filter(match).sort(cmp).slice(off, off + lim).map(pick);
    return json(200, single ? list[0] || null : list);
  }
  if (t === 'ar_learned' || t === 'ar_runs') return refuse(401, '42501', 'permission denied for table ' + t);
  const deny = () => refuse(401, '42501', 'new row violates row-level security policy for table "' + t + '"');
  if (method === 'POST') {
    const list = [].concat(b); const added = [];
    for (const r of list) {
      if (Object.keys(r).some((k) => !INSERT[t].includes(k))) return refuse(401, '42501', 'permission denied for table ' + t);
      if (!AUDS.includes(r.aud) || !KINDS.includes(r.kind)) return refuse(400, '23514', 'new row for relation "' + t + '" violates check constraint');
      if (!may(r.aud)) return deny();
      if (t === 'ar_items') {
        const nm = String(r.name || '').trim(); if (!nm || nm.length > 80) return refuse(400, '23514', 'ar_items_name_check');
        if (r.sub_id != null && !A.subs.some((s) => s.id === r.sub_id)) return refuse(409, '23503', 'insert or update on table "ar_items" violates foreign key constraint "ar_items_sub_id_fkey"');
        const spec = r.spec == null ? {} : r.spec; if (!specOk(r.kind, spec)) return refuse(400, '23514', 'new row for relation "ar_items" violates check constraint "ar_items_spec"');
        const at = now(); const rec = { id: uid('a2239999'), aud: r.aud, kind: r.kind, name: r.name, sub_id: r.sub_id || null, spec: copy(spec), active: r.active !== false, sort: Number(r.sort) || 0, created_by: u.id, created_at: at, updated_by: null, updated_at: at };
        A.items.push(rec); firstOne(rec); added.push(rec); A.writes.push({ table: t, op: 'insert', id: rec.id, aud: rec.aud, kind: rec.kind });
      } else if (t === 'ar_subs') {
        const nm = String(r.name || '').trim(); if (!nm || nm.length > 60) return refuse(400, '23514', 'ar_subs_name_check');
        const rec = { id: uid('a2238888'), aud: r.aud, kind: r.kind, name: r.name, sort: Number(r.sort) || 0, created_by: u.id, created_at: now() };
        A.subs.push(rec); added.push(rec); A.writes.push({ table: t, op: 'insert', id: rec.id, aud: rec.aud, kind: rec.kind });
      } else {
        const box = String(r.box || ''); if (!box || box.length > 40 || /[<>]/.test(box)) return refuse(400, '23514', 'ar_hidden_box_check');
        if (A.hidden.some((h) => h.aud === r.aud && h.kind === r.kind && h.box === box)) return refuse(409, '23505', 'duplicate key value violates unique constraint "ar_hidden_pkey"');
        const rec = { aud: r.aud, kind: r.kind, box, created_by: u.id, created_at: now() }; A.hidden.push(rec); added.push(rec); A.writes.push({ table: t, op: 'insert', aud: rec.aud, kind: rec.kind, box });
      }
    }
    return out(added, 201);
  }
  if (method === 'PATCH') {
    if (!filters.length) return refuse(400, '21000', 'UPDATE requires a WHERE clause');
    if (Object.keys(b).some((k) => !UPDATE[t].includes(k))) return refuse(401, '42501', 'permission denied for table ' + t);
    const list = rows.filter(sees).filter(match).filter((r) => may(r.aud)); // the rows the policy lets him write (the others: no error, untouched)
    for (const r of list) {
      if ('name' in b) { const nm = String(b.name || '').trim(); if (!nm || nm.length > (t === 'ar_items' ? 80 : 60)) return refuse(400, '23514', t + '_name_check'); }
      if (t === 'ar_items' && 'spec' in b && !specOk(r.kind, b.spec)) return refuse(400, '23514', 'new row for relation "ar_items" violates check constraint "ar_items_spec"');
      if (t === 'ar_items' && b.sub_id != null && !A.subs.some((s) => s.id === b.sub_id)) return refuse(409, '23503', 'insert or update on table "ar_items" violates foreign key constraint "ar_items_sub_id_fkey"');
    }
    for (const r of list) {
      Object.assign(r, copy(b)); if (t === 'ar_items') { r.updated_at = now(); r.updated_by = u.id; if ('spec' in b) firstOne(r); }
      A.writes.push({ table: t, op: 'update', id: r.id || null, cols: Object.keys(b) });
    }
    return out(list, 200);
  }
  if (method === 'DELETE') {
    if (!filters.length) return refuse(400, '21000', 'DELETE requires a WHERE clause');
    const list = rows.filter(sees).filter(match).filter((r) => may(r.aud));
    for (const r of list) {
      rows.splice(rows.indexOf(r), 1);
      if (t === 'ar_items' && r.aud === 'customers' && r.spec && r.spec.by === 'claude') (mock.aiPhrases || []).forEach((p) => { if (p.aud === 'customers' && p.meaning === r.id) p.status = 'dismissed'; }); // ar_items_by_ai_gone (0301)
      if (t === 'ar_subs') A.items.forEach((i) => { if (i.sub_id === r.id) i.sub_id = null; }); // on delete set null
      A.writes.push({ table: t, op: 'delete', id: r.id || null, aud: r.aud, kind: r.kind, box: r.box || null });
    }
    return out(list, 200);
  }
  return null;

  // ar_items_first_one (0223): one «أول رسالة» reply per audience — the one saved as the first takes it off the others of its audience
  // (as the member: the rows he may write)
  function firstOne(r) {
    if (r.kind !== 'reply' || !r.spec || r.spec.first !== true) return;
    A.items.forEach((x) => { if (x.aud === r.aud && x.kind === 'reply' && x.id !== r.id && x.spec && x.spec.first === true && may(x.aud)) x.spec = { ...x.spec, first: false }; });
  }
}
