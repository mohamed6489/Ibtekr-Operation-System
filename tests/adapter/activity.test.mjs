import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient, opsOf } from './stub-supabase.mjs';
import { fakeBusy } from './fake-busy.mjs';
// activity.js against a stub IBSupabase: only auth.* / dashboard.* / profile.2fa.* actions and the six named actions of IBOrders
// reach rpc('log_activity') until a page is wired to real data; recent() reads activity_log with the actor's name embedded;
// refresh() caches it and announces ib:activity.
const src = readFileSync(new URL('../../app/js/adapter/activity.js', import.meta.url), 'utf8');
function load({ signedIn = true, rows = [], busy = null, onRead = null } = {}) {
  const calls = []; const events = [];
  const stub = stubClient({ responses: { activity_log: onRead ? () => { onRead(); return { data: rows, error: null }; } : { data: rows, error: null } } });
  const client = { rpc: (fn, args) => { calls.push(JSON.parse(JSON.stringify({ fn, args }))); /* plain objects of this realm */ return Promise.resolve({ data: null, error: null }); }, from: stub.client.from };
  const window = { IBSupabase: { client }, IBAuth: { session: () => (signedIn ? { access_token: 't', user: { id: 'u2' } } : null) }, ...(busy ? { IBBusy: busy } : {}) };
  runInNewContext(src, { window, document: { dispatchEvent(e) { events.push(e.type); } }, Event });
  return { log: window.IBActivity.log, A: window.IBActivity, calls, queries: stub.calls, events };
}

test('auth.signin is sent to log_activity', async () => {
  const { log, calls } = load();
  await log('auth.signin', 'صفوت كمال');
  assert.deepEqual(calls, [{ fn: 'log_activity', args: { action: 'auth.signin', entity: null, entity_id: null, old_value: null, new_value: 'صفوت كمال' } }]);
});

test('a demo-page action (marketing.campaign.create) is not sent', async () => {
  const { log, calls } = load();
  await log('marketing.campaign.create', { month: 10 });
  await log('shift.start', 'x');
  assert.deepEqual(calls, []);
});

test('nothing is sent while signed out', async () => {
  const { log, calls } = load({ signedIn: false });
  await log('auth.signout', 'يدوي');
  assert.deepEqual(calls, []);
});

test('dashboard.customize is sent', async () => {
  const { log, calls, A } = load();
  await log('dashboard.customize', '7 كارت');
  assert.deepEqual(calls, [{ fn: 'log_activity', args: { action: 'dashboard.customize', entity: null, entity_id: null, old_value: null, new_value: '7 كارت' } }]);
  assert.deepEqual(JSON.parse(JSON.stringify(A.LOGGED_PREFIXES)), ['auth.', 'dashboard.', 'profile.2fa.', 'vendor.', 'accounts.', 'product.', 'cs.', 'inventory.', 'ticket.', 'hr.', 'mkt.', 'settings.', 'assistant.']); // inventory.: phase 7; ticket.: phase 8; hr.: phase 10; assistant.: phase 12
});

test('the orders writes IBOrders logs are sent by name; block 22\'s demo order.* / suborder.* events are not', async () => {
  const { log, calls, A } = load();
  const OWN = ['order.status', 'order.confirm', 'order.patch', 'suborder.status', 'suborder.waybill', 'suborder.pulled', 'order.rating', 'order.delete', 'suborder.delete', 'order.line_delete', 'order.line_qty', 'order.line_add', 'suborder.site_status', 'order.bosta', 'order.bosta_pickup', 'order.address', 'order.shipment', 'order.archive', 'order.unarchive', 'profile.password', 'profile.edit', 'app.crash']; // order.archive / order.unarchive: 0182 (the count and the numbers only); app.crash: the blank-page guard (ش37) — kind and file:line only
  assert.deepEqual(JSON.parse(JSON.stringify(A.LOGGED_ACTIONS)), OWN);
  for (const a of OWN) await log(a, 'IB-181668 · #5001');
  // logged by block 22 / 29 before any server write (a free-text reason, sample stock): never reach activity_log
  for (const a of ['order.complete', 'order.consolidate', 'order.cancel', 'order.refund', 'order.edit', 'suborder.returnToStock', 'suborder.returnToVendor', 'suborder.autoconfirm', 'suborder.arrived'])
    await log(a, 'سبب مكتوب بإيد العميل');
  await log('orders.export', 'x'); // a look-alike
  await log('order.status.extra', 'x'); // a name is matched whole, not as a prefix
  assert.deepEqual(calls.map((c) => c.args.action), OWN);
});

test('the 2FA enrolment events (profile.2fa.*) are sent, and the real password / contact changes (phase 10); the other «ملفي» events are not', async () => {
  const { log, calls } = load();
  await log('profile.2fa.enable', 'Authenticator');
  await log('profile.2fa.disable', 'Authenticator');
  await log('profile.edit', 'سارة أحمد'); // phase 10: the phone / email change is real (the name only)
  await log('profile.salary', 'x');
  await log('profile.password', 'سارة أحمد'); // phase 10 T7: the change is real (the name only)
  assert.deepEqual(calls.map((c) => c.args.action), ['profile.2fa.enable', 'profile.2fa.disable', 'profile.edit', 'profile.password']);
});

test('recent maps the embed and refresh (newest 25) dispatches ib:activity', async () => {
  const rows = [{ id: 9, at: '2026-10-25T09:00:00Z', action: 'auth.signin', new_value: 'محمد', actor: { name: 'محمد' } }, { id: 8, at: '2026-10-25T08:00:00Z', action: 'dashboard.customize', new_value: { cards: 7 }, actor: null }];
  const { A, queries, events } = load({ rows });
  assert.equal(A.cached(), null);
  await A.refresh();
  assert.deepEqual(opsOf(queries, 'activity_log'), [{ op: 'select', args: ['id, at, action, new_value, actor:profiles(name)'] }, { op: 'order', args: ['at', { ascending: false }] }, { op: 'limit', args: [25] }]);
  assert.equal(A.cached()[0].actor, 'محمد');
  assert.equal(A.cached()[1].actor, '—');
  assert.deepEqual(JSON.parse(JSON.stringify(A.cached())), [{ id: 9, at: '2026-10-25T09:00:00Z', actor: 'محمد', action: 'auth.signin', detail: 'محمد' }, { id: 8, at: '2026-10-25T08:00:00Z', actor: '—', action: 'dashboard.customize', detail: '{"cards":7}' }]);
  assert.ok(events.includes('ib:activity'));
  A.clear();
  assert.equal(A.cached(), null);
});

test('a forwarded log refreshes the cache; recent(limit) asks for that many', async () => {
  const { log, A, queries, events } = load({ rows: [{ id: 1, at: '2026-10-25T09:00:00Z', action: 'auth.signin', new_value: null, actor: { name: 'سارة أحمد' } }] });
  await log('auth.signin', 'سارة أحمد');
  assert.deepEqual(JSON.parse(JSON.stringify(A.cached())), [{ id: 1, at: '2026-10-25T09:00:00Z', actor: 'سارة أحمد', action: 'auth.signin', detail: '' }]);
  assert.ok(events.includes('ib:activity'));
  queries.length = 0;
  assert.equal((await A.recent(20)).length, 1);
  assert.ok(opsOf(queries, 'activity_log').some((q) => q.op === 'limit' && q.args[0] === 20));
});

test('signed out: recent is empty and refresh asks nothing', async () => {
  const { A, queries } = load({ signedIn: false });
  assert.deepEqual(JSON.parse(JSON.stringify(await A.recent())), []);
  await A.refresh();
  assert.equal(A.cached(), null);
  assert.deepEqual(queries, []);
});

test('auth.signout is sent, but no activity_log read follows (the page reloads next)', async () => {
  const { log, A, calls, queries, events } = load();
  await log('auth.signout', 'يدوي');
  assert.deepEqual(calls, [{ fn: 'log_activity', args: { action: 'auth.signout', entity: null, entity_id: null, old_value: null, new_value: 'يدوي' } }]);
  assert.deepEqual(queries, []);
  assert.equal(A.cached(), null);
  assert.equal(events.includes('ib:activity'), false);
});

test('vendor.* is forwarded with the entity columns of its third argument (IBVendors: entity vendor + the uuid); other actions keep them null', async () => {
  const { log, calls } = load();
  await log('vendor.update', 'phone, email', { entity: 'vendor', entity_id: 'a0000000-0000-4000-8000-000000000001' });
  await log('auth.signin', 'x');
  assert.deepEqual(calls, [
    { fn: 'log_activity', args: { action: 'vendor.update', entity: 'vendor', entity_id: 'a0000000-0000-4000-8000-000000000001', old_value: null, new_value: 'phone, email' } },
    { fn: 'log_activity', args: { action: 'auth.signin', entity: null, entity_id: null, old_value: null, new_value: 'x' } }]);
});

// comments decisions 26, 27 and 80 (the owner 15 Nov): the movement logs' period — whole days in Cairo
test('dayBounds: the instants a period of Cairo days covers (winter +2, summer +3); cairoDay: the day a stamp falls on; inPeriod: inside the period, or no period at all', () => {
  const { A } = load();
  const plain = (v) => JSON.parse(JSON.stringify(v));
  assert.deepEqual(plain(A.dayBounds('2026-11-15', '2026-11-16')), { gte: '2026-11-14T22:00:00.000Z', lte: '2026-11-16T21:59:59.999Z' });
  assert.deepEqual(plain(A.dayBounds('2026-07-01', '2026-07-01')), { gte: '2026-06-30T21:00:00.000Z', lte: '2026-07-01T20:59:59.999Z' }, 'summer time');
  assert.deepEqual(plain(A.dayBounds('', 'x')), { gte: null, lte: null }, 'not a day → no bound');
  assert.equal(A.cairoDay('2026-11-15T22:30:00Z'), '2026-11-16', 'after midnight in Cairo');
  assert.equal(A.cairoDay('2026-11-15T21:30:00Z'), '2026-11-15');
  assert.equal(A.cairoDay('2026-11-15 09:00'), '2026-11-15', 'a stamp already in Cairo time');
  assert.equal(A.cairoDay(''), '');
  const P = { from: '2026-11-16', to: '2026-11-16' };
  assert.equal(A.inPeriod(P, '2026-11-15T22:30:00Z'), true);
  assert.equal(A.inPeriod(P, '2026-11-15T21:30:00Z'), false);
  assert.equal(A.inPeriod(P, '2026-11-17 00:05'), false);
  assert.equal(A.inPeriod(null, '2026-01-01T00:00:00Z'), true, 'no period = every day');
  assert.equal(A.inPeriod({ from: '2026-11-16' }, 'x'), true, 'half a period is no period');
});

// decision 15 of 2026-12-23-ai-models-live.md (Safwat 24 Dec — «صلّح الوقت»): «سجل الصور» wrote the instant's UTC slice. A log's time
// column is Cairo's clock, whatever the machine's own zone (CI runs in UTC: a time read from the machine's clock fails here)
test('cairoClock: a stamp\'s day and time on Cairo\'s clock — past midnight, summer time, a stamp already in Cairo time, not an instant', () => {
  const { A } = load();
  const plain = (v) => JSON.parse(JSON.stringify(v));
  assert.deepEqual(plain(A.cairoClock('2026-12-23T21:19:04.123456+00:00')), { day: '2026-12-23', hm: '23:19' }, 'the run on the screenshot: 21:19 UTC = 11:19 PM in Cairo');
  assert.deepEqual(plain(A.cairoClock('2026-12-13T22:30:00Z')), { day: '2026-12-14', hm: '00:30' }, 'past midnight in Cairo: the next day');
  assert.deepEqual(plain(A.cairoClock('2026-07-01T21:30:00Z')), { day: '2026-07-02', hm: '00:30' }, 'summer time (+3)');
  assert.deepEqual(plain(A.cairoClock('2026-07-01T20:30:00Z')), { day: '2026-07-01', hm: '23:30' });
  assert.deepEqual(plain(A.cairoClock('2026-11-15 09:00')), { day: '2026-11-15', hm: '09:00' }, 'a stamp already in Cairo time (= cairoDay)');
  assert.deepEqual(plain(A.cairoClock('2026-11-15')), { day: '2026-11-15', hm: '' });
  for (const v of ['', null, undefined, 'x', 'xT']) assert.equal(A.cairoClock(v), null, String(v));
});


// Safwat 23 Dec («اصلحه»): «آخر نشاط» is read again right after an action is logged (and every 5 minutes on the dashboard) — behind
// the member's back, so under IBBusy.hush: the pill showed after a click as if the click were still loading
test('refresh() reads «آخر نشاط» under IBBusy.hush — the one after a logged action too', async () => {
  const busy = fakeBusy(); const seen = [];
  const { A, log } = load({ busy, onRead: () => seen.push(busy.st.n) });
  await A.refresh(); assert.deepEqual(seen, [1]);
  await log('dashboard.customize', '7 كارت'); assert.deepEqual(seen, [1, 1], 'the read after the log: under the hush');
  assert.equal(busy.st.n, 0, 'nothing left hushed');
});
