import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient } from './stub-supabase.mjs';
// marketing-plans.js (AM-001, 0400) beside marketing.js, on one stub: a teammate's change costs one read of the plans and nothing of the
// campaigns; my own save, a campaign's autosave and a signed-out page cost none; what the server refuses comes back in Arabic.
const read = (f) => readFileSync(new URL('../../app/js/' + f, import.meta.url), 'utf8');
const [PLANS, MKT, DOM] = ['adapter/marketing-plans.js', 'adapter/marketing.js', 'pages/marketing-domain.js'].map(read);
const ok = (data) => ({ data, error: null }); const eq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);
const P1 = 'f2000000-0000-4000-8000-000000000001';
const ROW = { id: P1, code: 'خطة-301226-1-k7q9', kind: 'campaign', status: 'draft', name: 'خطة الشتا', idea: 'كلام سري', regions: ['EG-01'], sources: [], products: [], steps: [], updated_at: '2026-12-30T08:00:00Z' };
function load(responses = {}) {
  const stub = stubClient({ responses: { mkt_plans: ok([ROW]), mkt_campaigns: ok([]), mkt_posts: ok([]), mkt_templates: ok([]), 'rpc:mkt_credits': ok({ cap: 5000, used: 0 }), ...responses } });
  const ears = {}; const logs = []; const timers = []; let now = Date.parse('2026-12-30T09:00:00Z');
  const document = { visibilityState: 'visible', addEventListener: (t, fn) => { (ears[t] = ears[t] || []).push(fn); }, dispatchEvent: (e) => { (ears[e.type] || []).forEach((fn) => fn(e)); } };
  const window = { IBSupabase: { client: stub.client }, IB_CONFIG: { realtime: true }, IBDirectory: { perm: () => 'F', me: () => ({ id: 'u1', name: 'منى', role_id: 'ops', status: 'active' }) },
    IBActivity: { log: (...a) => { logs.push(a); return Promise.resolve(); } }, crypto: { randomUUID: () => 'abcdef12-3456-4000-8000-000000000000' } };
  const ctx = { window, document, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }, Promise, Date: class extends Date { static now() { return now; } },
    Number, String, Array, Object, JSON, Map, Set, Math, Error, Intl, isNaN, URL, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: (n) => { if (timers[n - 1]) timers[n - 1].fn = null; }, setInterval: () => 1, clearInterval: () => {} };
  ctx.globalThis = ctx; runInNewContext(DOM, ctx); window.IbtekrCampWiz = ctx.IbtekrCampWiz || window.IbtekrCampWiz; runInNewContext(MKT, ctx); runInNewContext(PLANS, ctx);
  const reads = (t) => stub.calls.filter((c) => c.table === t && c.op === 'from').length;
  return { P: window.IBPlans, M: window.IBMarketing, stub, logs, reads, tick: (ms) => { now += ms; },
    fire: async () => { const L = timers.filter((t) => t.fn); for (const t of L) { const fn = t.fn; t.fn = null; await fn(); } await new Promise((r) => setImmediate(r)); } };
}

test('live: a teammate\'s plan = one read of the plans a moment later, nothing of the campaigns; a campaign\'s autosave reads no plan', async () => {
  const { P, M, stub, reads, tick, fire } = load();
  await M.ensure(); await P.load(); eq([P.rows().length, reads('mkt_plans'), reads('mkt_campaigns')], [1, 1, 1]);
  tick(10); for (let i = 0; i < 3; i++) await stub.emitBroadcast('changed', { at: 'x', t: 'mkt_plans' }); // three changes within the moment
  await fire(); eq([reads('mkt_plans'), reads('mkt_campaigns'), reads('mkt_posts')], [2, 1, 1]);
  tick(10); await stub.emitBroadcast('changed', { at: 'x', t: 'mkt_campaigns' }); await fire();
  eq([reads('mkt_plans'), reads('mkt_campaigns')], [2, 2]);
});

test('live: my own save has read the list already — its echo reads nothing; a list never opened is not read at all', async () => {
  const { P, M, stub, reads, tick, fire } = load({ 'rpc:mkt_plan_put': ok({ ok: true, id: P1, code: ROW.code, status: 'draft', updated_at: ROW.updated_at }) });
  await M.ensure(); tick(10); await stub.emitBroadcast('changed', { at: 'x', t: 'mkt_plans' }); await fire(); eq(reads('mkt_plans'), 0);
  await P.load(); tick(10); await stub.emitBroadcast('changed', { at: 'x', t: 'mkt_plans' }); tick(10); // the echo arrives while my save is on its way
  eq((await P.save({ name: 'خطة الشتا', idea: 'كلام سري' })).ok, true); const n = reads('mkt_plans'); await fire(); eq(reads('mkt_plans'), n);
});

test('what the server refuses comes back in Arabic, the log holds no word of the plan, and the sign-out forgets the list', async () => {
  const { P, logs } = load({ 'rpc:mkt_plan_put': ok({ ok: false, error: 'stale' }), 'rpc:mkt_plan_status': ok({ ok: true, status: 'approved', updated_at: ROW.updated_at }) });
  await P.load(); const r = await P.save({ id: P1, name: 'خطة الشتا', idea: 'كلام سري' }); eq([r.ok, r.reason], [false, 'stale']); assert.match(r.message, /حد تاني عدّل/);
  eq((await P.setStatus(P1, 'approved', ROW.updated_at)).ok, true); assert.ok(!/سري|خطة الشتا/.test(JSON.stringify(logs)), JSON.stringify(logs));
  P.clear(); eq([P.rows().length, P.loaded()], [0, false]);
});
