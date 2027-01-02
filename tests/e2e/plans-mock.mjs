// 0400 «الخطط والأفكار»: mkt_plans and its three functions as the migration holds them (not a test file itself). mkt-mock.mjs answers a
// read of the table (H.plans) and hands the functions here. A rule that changes in 0400 changes here too — the real one is asked in
// supabase/tests/rls_mkt_plans.sql.
export const PLAN_COLS = ['id', 'code', 'kind', 'status', 'name', 'idea', 'why', 'goal', 'sources', 'products', 'budget', 'audience', 'regions', 'from_day', 'to_day', 'pieces', 'expect', 'steps', 'campaign_id', 'agent_id', 'agent_at', 'created_by', 'created_at', 'updated_by', 'updated_at'];
export const PLAN_ID = (n) => 'f2000000-0000-4000-8000-' + String(n).padStart(12, '0'); // the n-th plan (seeded 1–9, written from 101)
const GOALS = ['منتج جديد', 'مجموعة جديدة', 'وعي بخدمة', 'عرض / خصم'];
const NEXT = { idea: ['draft', 'dropped'], draft: ['approved', 'dropped'], approved: ['done', 'draft', 'dropped'], done: ['draft', 'dropped'], dropped: ['draft'] };
const same = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
const text = (v) => String(v == null ? '' : v).trim() || null;
let last = 0; const stamp = () => { last = Math.max(last + 1, Date.now()); return new Date(last).toISOString(); }; // never the same moment twice
export const planRow = (x) => ({ code: 'خطة', kind: 'campaign', status: 'idea', idea: null, why: null, goal: null, sources: [], products: [], budget: null, audience: null, regions: [], from_day: null, to_day: null, pieces: null, expect: null, steps: [],
  campaign_id: null, agent_id: null, agent_at: null, created_by: null, created_at: stamp(), updated_by: null, updated_at: stamp(), ...x });

/** A plan's function answered: { ok, … } as the server's; u = the member, can = { create, publish }, states = the governorates' codes. */
export function planRpc(H, name, b, { u, can, today, states }) {
  const no = (error, o) => ({ ok: false, error, ...o }); const set = (r, o) => Object.assign(r, o, { updated_by: u.id, updated_at: stamp() });
  if (!can.create) return no('forbidden');
  const row = H.plans.find((x) => x.id === (name === 'mkt_plan_put' ? (b.p || {}).id : b.p_id)) || null;
  if (name === 'mkt_plan_status') {
    if (b.p_status === 'approved' && !can.publish) return no('forbidden');
    if (!row) return no('notfound'); if (b.p_seen && b.p_seen !== row.updated_at) return no('stale', { updated_at: row.updated_at });
    if (b.p_status !== row.status) { if (!(NEXT[row.status] || []).includes(b.p_status)) return no('invalid:status'); set(row, { status: b.p_status }); }
    return { ok: true, id: row.id, status: row.status, updated_at: row.updated_at };
  }
  const open = (id) => H.campaigns.find((x) => x.id === id && !x.archived_at) || null;
  if (name === 'mkt_plan_attach') {
    if (!open(b.p_campaign)) return no('invalid:campaign'); if (!row) return no('notfound');
    if (row.campaign_id !== b.p_campaign && open(row.campaign_id)) return { ok: true, campaign_id: row.campaign_id, kept: true };
    set(row, { campaign_id: b.p_campaign }); return { ok: true, campaign_id: row.campaign_id, kept: false };
  }
  // mkt_plan_put
  const p = b.p || {}; const has = (k) => Object.prototype.hasOwnProperty.call(p, k); const status = p.status || 'idea';
  if (!p.id || has('name')) { const n = text(p.name); if (!n || n.length > 120 || /[<>]/.test(n)) return no('invalid:name'); }
  if (!['idea', 'draft'].includes(status)) return no('invalid:status');
  if (has('kind') && !['campaign', 'blog', 'vlog', 'event', 'print'].includes(p.kind)) return no('invalid:kind');
  if (text(p.goal) && !GOALS.includes(p.goal)) return no('invalid:goal');
  if (p.budget != null && (typeof p.budget !== 'number' || p.budget < 0 || p.budget > 1000000)) return no('invalid:budget');
  if (has('regions') && (p.regions || []).some((r) => !states.includes(r))) return no('invalid:regions');
  if (has('sources') && ((p.sources || []).length > 6 || p.sources.some((s) => !text(s.title) || !/^https:\/\/[^\s<>"]+$/.test(s.url || '')))) return no('invalid:sources');
  const from = has('from_day') ? p.from_day : row && row.from_day; const to = has('to_day') ? p.to_day : row && row.to_day;
  const v = {}; for (const k of ['kind', 'sources', 'products', 'budget', 'regions', 'from_day', 'to_day', 'pieces', 'expect', 'steps']) if (has(k)) v[k] = p[k]; for (const k of ['name', 'idea', 'why', 'goal', 'audience']) if (has(k)) v[k] = text(p[k]);
  const signed = () => { if (p.agent) return { agent_id: p.agent }; return {}; };
  if (!p.id) {
    if (from && to && to < from) return no('invalid:days');
    const n = H.plans.filter((x) => String(x.code).includes('-' + today.slice(8, 10) + today.slice(5, 7) + today.slice(2, 4) + '-')).length + 1;
    const x = planRow({ id: PLAN_ID(++H.nplan), code: 'خطة-' + today.slice(8, 10) + today.slice(5, 7) + today.slice(2, 4) + '-' + n + '-t' + String(H.nplan), status, created_by: u.id, updated_by: u.id, ...v, ...signed() });
    if (p.agent) x.agent_at = x.updated_at; H.plans.push(x); return { ok: true, id: x.id, code: x.code, status: x.status, updated_at: x.updated_at };
  }
  if (!row) return no('notfound');
  if (p.agent && row.agent_at !== row.updated_at) return no('edited', { updated_at: row.updated_at });
  if (p.seen && p.seen !== row.updated_at) return no('stale', { updated_at: row.updated_at });
  if (from && to && to < from) return no('invalid:days');
  const back = row.status === 'approved' && Object.keys(v).some((k) => !same(v[k], row[k]) && (!can.publish || ['budget', 'products', 'from_day', 'to_day'].includes(k)));
  set(row, { ...v, ...signed(), status: back || (row.status === 'idea' && status === 'draft') ? 'draft' : row.status }); if (p.agent) row.agent_at = row.updated_at;
  return { ok: true, id: row.id, code: row.code, status: row.status, updated_at: row.updated_at, back_to_draft: back };
}
