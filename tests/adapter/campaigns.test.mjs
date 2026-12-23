import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient, opsOf } from './stub-supabase.mjs';
// campaigns.js (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-campaign-safety.md) against a stub client and a small IBCS: what the
// server says about the campaigns (cs_campaign_info), the safety settings, the sending switch, the numbers' jobs, the receivers a page at a
// time and a trial message from a number by QR.
const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const src = read('app/js/pages/campaign-safety.js') + '\n' + read('app/js/adapter/campaigns.js');
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))); const eq = (a, b, msg) => assert.deepEqual(plain(a), plain(b), msg);
const ok = (data, x) => ({ data, error: null, ...(x || {}) }); const C1 = 'c0000000-0000-4000-8000-000000000001'; const K1 = 'd7000000-0000-4000-8000-000000000001';
const INFO = { live: true, safety: { gapMin: 30, gapMax: 45, junk: 1 }, pace: { wa6: { day: 12, hour: 3 } }, open: [C1], recent: { [C1]: '2026-12-20T10:00:00Z' }, wrote: [C1, 'c2'], orders: { [K1]: [2, 1500] } };
function load({ responses = {}, can = {}, campaigns = [], calls = {} } = {}) {
  const stub = stubClient({ responses: { 'rpc:cs_campaign_info': ok(INFO), ...responses } }); const events = []; const logs = []; let me = 'u1'; let clock = 1e12;
  const did = []; const channels = { wa1: { id: 'wa1', name: 'خدمة العملاء', aud: 'customers', kind: 'qr', uses: 'both', campaigns: false }, wa2: { id: 'wa2', aud: 'vendors', kind: 'qr', campaigns: false }, wa6: { id: 'wa6', name: 'رقم الحملات', aud: 'customers', kind: 'qr', uses: 'none', campaigns: true }, wa12: { id: 'wa12', aud: 'customers', kind: 'meta', uses: 'both', campaigns: false }, wa4: { id: 'wa4', aud: 'team', kind: 'qr' }, wa9: { id: 'wa9', aud: 'customers', kind: 'none' }, messenger: { id: 'messenger', aud: 'customers', kind: 'meta' } };
  const window = { IBSupabase: { client: stub.client }, IBDirectory: { me: () => ({ id: me }) }, IBActivity: { log: (action, detail, meta) => { logs.push([action, detail, meta]); } },
    IBCS: { can: () => ({ view: 'F', manage: true, admin: true, ...can }), data: { channels, campaigns }, refreshCampaigns: async () => { did.push('refresh'); return { ok: true }; }, setLive: async (v) => { did.push(['setLive', v]); return calls.setLive || { ok: true }; },
      openNumber: async (ch, phone) => { did.push(['open', ch, phone]); return calls.open || { ok: true, conv: { id: 'k1' } }; }, send: async (id, text) => { did.push(['send', id, text]); return calls.send || { ok: true, delivery: 'queued' }; } } };
  class Now extends Date { static now() { return clock; } }
  runInNewContext(src, { window, document: { dispatchEvent(e) { events.push(plain(e.detail)); } }, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }, Promise, Date: Now, Intl, Number, String, Array, Object, JSON, Map, Set, Math });
  return { I: window.IBCampaigns, stub, events, logs, did, channels, be: (id) => { me = id; }, after: (ms) => { clock += ms; } };
}
const infos = (stub) => stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'cs_campaign_info').length;

test('load: what the server says, in the page\'s shapes; the figures of a campaign on its way are read with it; ensure reads once and again after a minute; another member starts from nothing', async () => {
  const t = load({ campaigns: [{ status: 'شغالة' }] }); eq([t.I.state().ready, t.I.state().live], [false, false]);
  await t.I.load(); const s = t.I.state();
  eq([s.ready, s.missing, s.live, s.pace.wa6.day, [...s.open], s.recent[C1], [...s.wrote], s.orders[K1]], [true, false, true, 12, [C1], '2026-12-20T10:00:00Z', [C1, 'c2'], [2, 1500]]); eq(t.did, ['refresh']); eq(t.events, [{ info: true }]);
  t.I.ensure(); t.I.ensure(); assert.equal(infos(t.stub), 1, 'just read'); t.after(61e3); t.I.ensure(); t.I.ensure(); assert.equal(infos(t.stub), 2, 'over a minute old: once');
  await t.I.load(); t.be('u2'); assert.equal(t.I.state().ready, false, 'another member: nothing of the last one\'s'); assert.equal(t.I.state().open.size, 0);
  const calm = load({ campaigns: [{ status: 'مسودة' }] }); await calm.I.load(); eq(calm.did, [], 'nothing on its way: the campaigns are not read again');
  const none = load({ can: { view: 'N' } }); await none.I.load(); assert.equal(infos(none.stub), 0);
});

test('load: before 0285 the page knows it is missing; a read that failed keeps what was known; no orders\' permission → null', async () => {
  const t = load({ responses: { 'rpc:cs_campaign_info': { data: null, error: { code: 'PGRST202' } } } }); await t.I.load(); eq([t.I.state().ready, t.I.state().missing, t.I.state().live], [true, true, false]);
  let answer = ok({ ...INFO, orders: undefined }); const k = load({ responses: { 'rpc:cs_campaign_info': () => answer } }); await k.I.load(); assert.equal(k.I.state().orders, null);
  answer = { data: null, error: { code: '57014', message: 'timeout' } }; await k.I.load(true); eq([k.I.state().ready, k.I.state().missing, k.I.state().live, k.I.state().open.size], [true, false, true, 1]);
});

test('the safety settings: always inside their limits, saved whole by the admin alone — an error per field and nothing written', async () => {
  const t = load(); await t.I.load(); const s = t.I.safety(); eq([s.gapMin, s.gapMax, s.batch, s.perDay, 'junk' in s], [30, 45, 20, 200, false]);
  const bad = await t.I.saveSafety({ ...plain(s), gapMin: 5, perHour: '' }); eq([bad.ok, bad.reason, Object.keys(bad.errors).sort()], [false, 'invalid', ['gapMin', 'perHour']]); assert.equal(opsOf(t.stub.calls, 'settings').length, 0);
  const r = await t.I.saveSafety({ ...plain(s), gapMin: 40, gapMax: 90 }); assert.equal(r.ok, true); const w = opsOf(t.stub.calls, 'settings').find((c) => c.op === 'upsert'); eq([w.args[0].section, w.args[0].data.gapMin, w.args[0].data.gapMax, w.args[1]], ['campaign_safety', 40, 90, { onConflict: 'section' }]);
  assert.equal(t.I.safety().gapMin, 40); eq(t.logs.at(-1).slice(0, 2), ['cs.campaign.safety', '40-90 · 40/h · 200/d']); eq(t.events.at(-1), { safety: true });
  const m = load({ can: { admin: false } }); await m.I.load(); eq(await m.I.saveSafety(plain(s)), { ok: false, reason: 'forbidden' }); assert.equal(opsOf(m.stub.calls, 'settings').length, 0);
  const rls = load({ responses: { settings: { data: null, error: { code: '42501' } } } }); await rls.I.load(); eq(await rls.I.saveSafety(plain(s)), { ok: false, reason: 'forbidden' });
});

test('the switch goes through IBCS; the customers\' numbers only, the ones with the campaigns first; the jobs by the admin with the server\'s refusals in words', async () => {
  const t = load(); await t.I.load(); assert.equal((await t.I.setLive(false)).ok, true); eq([t.did.at(-1), t.I.state().live], [['setLive', { campaigns: false }], false]);
  const no = load({ calls: { setLive: { ok: false, reason: 'forbidden' } } }); await no.I.load(); await no.I.setLive(false); assert.equal(no.I.state().live, true, 'refused: it stays as it was');
  eq(t.I.numbers().map((c) => c.id), ['wa6', 'wa1', 'wa12']);
  eq(await t.I.setJobs('wa1', 'both', true), { ok: true }); eq(t.stub.calls.filter((c) => c.op === 'rpc').at(-1).args, ['cs_wa_number_jobs_set', { p_channel: 'wa1', p_uses: 'both', p_campaigns: true }]); eq([t.channels.wa1.campaigns, t.events.at(-1)], [true, { numbers: true }]);
  for (const a of [['wa1', 'none', false], ['messenger', 'both', true], ['wa1', 'x', true]]) assert.equal((await t.I.setJobs(...a)).reason, 'invalid', a.join());
  const errs = [[{ code: 'PGRST202' }, 'invalid', /0285/], [{ code: '22023', message: 'invalid: campaigns' }, 'invalid', /رقم عملاء/], [{ code: '42501' }, 'forbidden', null], [{ code: '08006' }, 'network', null]];
  for (const [error, reason, words] of errs) { const x = load({ responses: { 'rpc:cs_wa_number_jobs_set': { data: null, error } } }); const r = await x.I.setJobs('wa6', 'none', true); assert.equal(r.reason, reason); if (words) assert.match(r.message, words); }
  assert.equal((await load({ can: { admin: false } }).I.setJobs('wa1', 'both', true)).reason, 'forbidden');
});

test('the receivers: a page of rows by status, the count of all, the customer\'s id and why — never a phone', async () => {
  const rows = [{ id: 7, customer_id: C1, status: 'skipped', at: '2026-12-22T09:00:00Z', reply: null, error: 'open_order' }, { id: 8, customer_id: null, status: 'read', at: null, reply: 'تمام', error: null }];
  const t = load({ responses: { cs_campaign_recipients: ok(rows, { count: 240 }) } }); const r = await t.I.recipients(K1, { status: 'went', from: 100 });
  eq(r, { ok: true, total: 240, from: 100, rows: [{ id: 7, who: C1, status: 'skipped', at: '2026-12-22T09:00:00Z', reply: '', why: 'open_order' }, { id: 8, who: null, status: 'read', at: null, reply: 'تمام', why: '' }] });
  const ops = opsOf(t.stub.calls, 'cs_campaign_recipients'); const cols = ops.find((c) => c.op === 'select').args; assert.ok(!/phone/.test(cols[0])); eq(cols[1], { count: 'exact' });
  eq(ops.filter((c) => ['eq', 'in', 'range'].includes(c.op)).map((c) => [c.op, ...c.args]), [['eq', 'campaign_id', K1], ['in', 'status', ['sent', 'delivered', 'read', 'replied', 'ordered']], ['range', 100, 199]]);
  await t.I.recipients(K1, { status: 'failed' }); eq(opsOf(t.stub.calls, 'cs_campaign_recipients').filter((c) => c.op === 'eq').at(-1).args, ['status', 'failed']);
  assert.equal((await load({ responses: { cs_campaign_recipients: { data: null, error: { code: '42501' } } } }).I.recipients(K1)).reason, 'forbidden');
});

test('a trial message: the thread of the number typed, then the words in it; an empty one or no permission sends nothing', async () => {
  const t = load(); eq(await t.I.testText('wa6', '01012345678', '  أهلاً نهى  '), { ok: true, conv: 'k1' }); eq(t.did, [['open', 'wa6', '01012345678'], ['send', 'k1', 'أهلاً نهى']]);
  assert.equal((await t.I.testText('wa6', '01012345678', '  ')).reason, 'invalid'); assert.equal(t.did.length, 2);
  const bad = load({ calls: { open: { ok: false, reason: 'invalid', message: 'الرقم مش صالح' } } }); eq(await bad.I.testText('wa6', '1', 'x'), { ok: false, reason: 'invalid', message: 'الرقم مش صالح' }); assert.equal(bad.did.length, 1);
  assert.equal((await load({ can: { manage: false } }).I.testText('wa6', '01012345678', 'x')).reason, 'forbidden');
});
