import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
// tracking.js (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md task 3): the «التتبع» tab's rows — open shipments and
// the finished ones to the end of their week (decision 2), the cards a shipment counts in (decision 8), «واقفة» after 3 days in one stage.
const src = readFileSync(new URL('../../app/js/adapter/tracking.js', import.meta.url), 'utf8');
const block29 = readFileSync(new URL('../../app/js/blocks/29-orders-app.js', import.meta.url), 'utf8');
const ship = readFileSync(new URL('../../app/js/adapter/shipping.js', import.meta.url), 'utf8');

function load({ rows = [], week = 6, orders = {}, names = [], pageOrders = null } = {}) {
  const queries = []; const events = []; const ons = [];
  const client = { from: (t) => { const q = { t, args: [] }; queries.push(q); const self = { select: (c) => { q.cols = c; return self; }, or: (x) => { q.or = x; return self; }, order: () => self, limit: () => self, in: (k, v) => { q.in = v; return self; },
    then: (res, rej) => Promise.resolve({ data: t === 'order_tracking' ? rows : names, error: null }).then(res, rej) }; return self; } };
  const window = { IBSupabase: { client }, IBSettings: { weekStart: () => week }, OrdersApp: { get: (id) => orders[id] || null }, IBLive: { on: (g, fn) => ons.push(g) },
    ...(pageOrders ? { IBOrders: { data: () => ({ orders: pageOrders }) } } : {}) };
  const document = { dispatchEvent: (e) => events.push(e.type) };
  class CustomEvent { constructor(type) { this.type = type; } }
  runInNewContext(src, { window, document, CustomEvent, Promise, JSON, Object, Array, String, Number, Set, Map, Date, Math, Intl });
  return { T: window.IBTracking, queries, events, ons };
}
const at = (s) => Date.parse(s);

test('the week starts on the settings day in Cairo (Saturday by default)', () => {
  const { T } = load();
  assert.equal(T.weekStartDay(at('2026-12-07T10:00:00Z'), 6), '2026-12-05'); // Monday 7 Dec → Saturday 5 Dec
  assert.equal(T.weekStartDay(at('2026-12-05T23:30:00Z'), 6), '2026-12-05'); // 01:30 Sunday in Cairo — the week began the day before
  assert.equal(T.weekStartDay(at('2026-12-07T10:00:00Z'), 0), '2026-12-06'); // a Sunday week
  assert.equal(T.weekStartDay(at('2026-12-07T10:00:00Z'), 1), '2026-12-07'); // a Monday week starts today
});

test('a finished shipment stays to the end of its week, then goes (decision 2)', () => {
  const { T } = load();
  assert.equal(T.keep({ finished_at: null }, '2026-12-05'), true);
  assert.equal(T.keep({ finished_at: '2026-12-05T08:00:00Z' }, '2026-12-05'), true);
  assert.equal(T.keep({ finished_at: '2026-12-04T22:30:00Z' }, '2026-12-05'), true); // 22:30 Friday UTC = 00:30 Saturday in Cairo
  assert.equal(T.keep({ finished_at: '2026-12-04T20:00:00Z' }, '2026-12-05'), false);
});

test('the cards a shipment counts in, «واقفة» after 3 days in one stage', () => {
  const { T } = load(); const now = at('2026-12-07T10:00:00Z');
  const r = (stage, stage_at = '2026-12-06T10:00:00Z') => ({ stage, stage_at });
  assert.deepEqual([...T.cardsOf(r('label'), now)], ['all', 'nopickup']); // decision 36: nobody asked Bosta for a courier yet
  assert.deepEqual([...T.cardsOf(r('transit'), now)], ['all', 'road']);
  assert.deepEqual([...T.cardsOf(r('out'), now)], ['all', 'out']);
  assert.deepEqual([...T.cardsOf(r('failed'), now)], ['all', 'problem']);
  assert.deepEqual([...T.cardsOf(r('delivered', '2026-11-01T00:00:00Z'), now)], ['all', 'delivered']); // a finished one is never «واقفة»
  assert.deepEqual([...T.cardsOf(r('returning'), now)], ['all', 'back']);
  assert.deepEqual([...T.cardsOf(r('cancelled'), now)], ['all', 'lost']);
  assert.deepEqual([...T.cardsOf(r('waiting', '2026-12-03T09:00:00Z'), now)], ['all', 'waiting', 'problem']); // 4 days in one stage
  assert.deepEqual([...T.cardsOf(r('waiting', '2026-12-04T11:00:00Z'), now)], ['all', 'waiting']); // 2 days 23 h
  assert.deepEqual([...T.cardsOf({ stage: null, stage_at: '2026-12-06T10:00:00Z' }, now)], ['all']); // a word we do not know yet
  const n = T.counts([r('label'), r('failed'), r('waiting', '2026-12-01T00:00:00Z')], now);
  assert.equal(n.all, 3); assert.equal(n.waiting, 1); assert.equal(n.nopickup, 1); assert.equal(n.problem, 2); assert.equal(n.road, 0);
  assert.deepEqual([...T.CARDS.map((c) => c.id)], ['all', 'nopickup', 'waiting', 'road', 'out', 'problem', 'delivered', 'back', 'review', 'lost', 'damaged']);
  // decision 36: 8 number cards show — «كل الشحنات», «ضاعت / اتلغت» and «تالفة» start hidden
  assert.deepEqual([...T.CARDS.filter((c) => !c.off).map((c) => c.id)], ['nopickup', 'waiting', 'road', 'out', 'problem', 'delivered', 'back', 'review']);
});

test('loads the open + this week\'s rows, names from the page or orders_v (decision 40: no address line), follows the orders signal', async () => {
  const now = new Date(); const old = new Date(now.getTime() - 40 * 86400000).toISOString();
  const { T, queries, events, ons } = load({ rows: [
    { order_id: 5, company: 'bosta', tracking: '7023601', stage: 'out', stage_at: now.toISOString(), finished_at: null },
    { order_id: 6, company: 'bosta', tracking: '7023602', stage: 'delivered', stage_at: old, finished_at: old }, // an old week: gone
    { order_id: 7, company: 'c1', tracking: null, stage: 'waiting', stage_at: now.toISOString(), finished_at: null, link: 'javascript:alert(1)' },
  ], orders: { 5: { name: 'منى', st: 'جاري التنفيذ' } }, names: [{ id: 7, customer_name: 'هالة', status: 'قيد الشحن' }] });
  assert.equal(T.state(), 'idle'); await T.load();
  assert.equal(T.state(), 'ready'); assert.deepEqual([...T.list().map((r) => r.order_id)], ['5', '7']); assert.equal(T.count(), 2);
  const q = queries.find((x) => x.t === 'order_tracking'); assert.match(q.or, /^finished_at\.is\.null,finished_at\.gte\.\d{4}-\d{2}-\d{2}T00:00:00Z$/);
  assert.doesNotMatch(q.cols, /phone|address/);
  // decision 40: the name, status, phone (masked by orders_v), governorate, area, payment and cash — never the address line
  const n = queries.find((x) => x.t === 'orders_v'); assert.equal(n.cols, 'id, customer_name, status, customer_phone, customer_state, customer_city, payment_method, total, deposit, bosta_cod'); assert.deepEqual([...n.in], [7]); // the page holds 5
  assert.deepEqual({ ...T.nameOf('5') }, { name: 'منى', status: 'جاري التنفيذ', base: 'جاري التنفيذ' }); assert.deepEqual({ ...T.nameOf('7') }, { name: 'هالة', status: 'قيد الشحن', base: 'قيد الشحن' });
  assert.equal(T.list()[1].link, ''); // only an https link
  assert.ok(events.includes('ib:tracking')); assert.deepEqual([...ons], ['orders']);
});

test('the orders page has the third tab, its slot and the arrows going round three', () => {
  assert.match(block29, /data-otab="trk"[^>]*>التتبع <i data-otab-n="trk"><\/i><\/button><\/div><slot name="trk"><\/slot>/);
  assert.match(block29, /function setTab\(v\)\{v=v==='arch'\|\|v==='trk'\?v:'cur';/);
  assert.match(block29, /var TB=\['cur','arch','trk'\]/);
  assert.match(block29, /function trkSync\(\)\{[^\n]*V\.mount\(host\);V\.show\(on\)/);
  // the stages are one list: the tracking's cards read the same keys as IBShipping.STAGES
  const stages = /const STAGES = Object\.freeze\((\[[^\]]+\])\)/.exec(ship)[1];
  ['label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'cancelled'].forEach((s) => { assert.ok(stages.includes("'" + s + "'"), s); assert.ok(src.includes("'" + s + "'"), s); });
});

test('task 4: the money form\'s rules and the writes\' own checks (0238)', async () => {
  const { T } = load();
  assert.deepEqual({ ...T.moneyCheck({ bearer: 'ibtekr', cost: '', collected: '650', account: 'حساب البنك' }) }, { cost: 'اكتب تكلفة الشحن' }); // ابتكر paid: a cost
  assert.deepEqual({ ...T.moneyCheck({ bearer: 'customer', cost: '', collected: '0', account: 'حساب البنك' }) }, {}); // the customer paid: no cost needed
  assert.deepEqual(Object.keys(T.moneyCheck({ bearer: '', cost: '5', collected: '-1', account: '' })).sort(), ['account', 'bearer', 'collected']);
  assert.deepEqual({ ...T.moneyCheck({ bearer: 'ibtekr', cost: '٥٠', collected: '1,200', account: 'أوبريشن' }) }, {}); // Arabic digits and a comma
  assert.deepEqual({ ...(await T.manualOpen([], 'c1', '')) }, { ok: false, reason: 'invalid', field: 'orders' });
  assert.deepEqual({ ...(await T.manualOpen([5], 'c1', '<b>')) }, { ok: false, reason: 'invalid', field: 'note' });
  assert.deepEqual({ ...(await T.stageSet(5, 'nope', '')) }, { ok: false, reason: 'invalid', field: 'stage' });
  assert.equal(T.STAGE_KEYS.length, 12);
  // decision 22 (0253): «تطبيق آخر» — the typed name: 2–40 letters, no < >; with a name no company is needed
  assert.equal(T.appOk('Bolt'), true); assert.equal(T.appOk(' x '), false); assert.equal(T.appOk('a<b'), false); assert.equal(T.appOk('x'.repeat(41)), false);
  assert.deepEqual({ ...(await T.manualOpen([5], null, '', 'b')) }, { ok: false, reason: 'invalid', field: 'app' });
  assert.deepEqual({ ...(await T.manualOpen([5], null, '', '')) }, { ok: false, reason: 'invalid', field: 'company' });
});

test('decision 18: what needs a hand comes first — failed or standing, then an unknown word, out, waiting, road; finished last', () => {
  const { T } = load(); const now = at('2026-12-12T10:00:00Z'); const d = (n) => new Date(now - n * 86400000).toISOString();
  const rows = [
    { order_id: '1', stage: 'delivered', stage_at: d(0), finished_at: d(0) },
    { order_id: '2', stage: 'waiting', stage_at: d(1) },
    { order_id: '3', stage: 'out', stage_at: d(0) },
    { order_id: '4', stage: 'failed', stage_at: d(1) },
    { order_id: '5', stage: 'transit', stage_at: d(5) }, // standing more than 3 days
    { order_id: '6', stage: null, stage_at: d(0) },
    { order_id: '7', stage: 'waiting', stage_at: d(2) },
  ];
  assert.deepEqual(T.sorted(rows, now).map((r) => r.order_id), ['5', '4', '6', '3', '7', '2', '1']);
  assert.equal(rows[0].order_id, '1'); // the list itself is left as it was
});

test('decision 18: «في المرحلة دي» in Egyptian', () => {
  const { T } = load();
  assert.deepEqual([0, 1, 2, 3, 10, 11, 25].map(T.sinceText), ['النهارده', 'من يوم', 'من يومين', 'من 3 أيام', 'من 10 أيام', 'من 11 يوم', 'من 25 يوم']);
});

// decision 20: «سجل الشحنة» — the current shipment's steps, oldest first; the same stage and word twice is one step; an older
// shipment's events (before started_at) are not this one's; an unknown source reads as the pull
test('steps: this shipment only, oldest first, repeats folded', () => {
  const { T } = load();
  const ev = [
    { stage: 'waiting', carrier_state: 'Pickup requested', source: 'pull', at: '2026-12-10T10:00:00Z' },
    { stage: 'label', carrier_state: 'Created', source: 'open', at: '2026-12-09T10:00:00Z' },
    { stage: 'waiting', carrier_state: 'Pickup requested', source: 'hook', at: '2026-12-11T10:00:00Z' },
    { stage: 'cancelled', carrier_state: 'Canceled', source: 'pull', at: '2026-11-01T10:00:00Z' },
    { stage: 'picked', carrier_state: null, source: 'weird', by_member: 'u1', at: '2026-12-12T10:00:00Z' },
  ];
  const s = T.steps(ev, '2026-12-09T10:00:00.400Z');
  assert.deepEqual([...s.map((x) => x.stage)], ['label', 'waiting', 'picked']);
  assert.equal(s[1].source, 'pull'); assert.equal(s[2].source, 'pull'); assert.equal(s[2].word, '');
  assert.deepEqual([...T.steps(ev, null).map((x) => x.stage)], ['cancelled', 'label', 'waiting', 'picked']);
  assert.equal(T.SOURCES.member, 'عضو من الفريق');
});


// decision 24 (Safwat 14 Dec): the row's ⋮ status item follows the stage, and an order in a final status leaves the tab at once
test('decision 24: ⋮ «حوّله لمكتمل» for a delivered shipment, «ملغي» for one back / lost / cancelled, locked before delivery', () => {
  const { T } = load();
  assert.deepEqual({ ...T.nextStatus('delivered') }, { to: 'مكتمل', label: 'حوّله لمكتمل' });
  for (const s of ['returning', 'returned', 'lost', 'cancelled']) assert.equal(T.nextStatus(s).to, 'ملغي', s);
  for (const s of ['label', 'waiting', 'picked', 'transit', 'out', 'failed', null]) {
    const n = T.nextStatus(s); assert.equal(n.locked, true, String(s)); assert.equal(n.to, 'مكتمل'); assert.match(n.hint, /ماتسلّمتش/);
  }
});

test('decision 24: a shipment whose order is مكتمل / ملغي / استرجاع / فشل (its base status) leaves the list and the count', async () => {
  const rows = ['1', '2', '3', '4', '5', '6'].map((id) => ({ order_id: Number(id), company: 'bosta', stage: 'delivered', started_at: '2026-12-06T10:00:00Z' }));
  const orders = { 1: { name: 'أ', st: 'مكتمل' }, 2: { name: 'ب', st: 'جاري التنفيذ' }, 3: { name: 'ج', st: 'ملغي', stc: 'ملغي من العميل' },
    4: { name: 'د', st: 'قيد الشحن' } };
  const { T } = load({ rows, orders, names: [{ id: 5, customer_name: 'هـ', status: 'استرجاع' }, { id: 6, customer_name: 'و', status: 'فشل' }] });
  await T.load();
  assert.deepEqual(T.list().map((r) => r.order_id), ['2', '4']);
  assert.equal(T.count(), 2);
  assert.equal(T.closed('3'), true); // a custom status counts as its base
  assert.ok(T.of('1')); // the order's own popup still finds its shipment
});

test('decision 36 (was 26): a cancelled order stays only when its shipment went out with the courier («مرتجع»), else it leaves at once', async () => {
  const rows = [
    { order_id: 1, company: 'bosta', stage: 'returning', started_at: '2026-12-06T10:00:00Z' }, // cancelled, coming back: stays («مرتجع»)
    { order_id: 2, company: 'bosta', stage: 'returned', started_at: '2026-12-06T10:00:00Z', finished_at: new Date().toISOString() }, // cancelled, back (this week): leaves
    { order_id: 3, company: 'bosta', stage: 'out', started_at: '2026-12-06T10:00:00Z' }, // cancelled, with the courier: stays
    { order_id: 4, company: 'bosta', stage: 'returning', started_at: '2026-12-06T10:00:00Z' }, // استرجاع, shipment open: stays — «محتاج مراجعة»
    { order_id: 5, company: 'bosta', stage: 'waiting', started_at: '2026-12-06T10:00:00Z' }, // cancelled, the courier never took it: leaves
    { order_id: 6, company: 'bosta', stage: 'label', started_at: '2026-12-06T10:00:00Z' }, // cancelled, no pickup yet: leaves
    { order_id: 7, company: 'bosta', stage: 'delivered', started_at: '2026-12-06T10:00:00Z', finished_at: new Date().toISOString() }, // مكتمل, delivered: leaves
  ];
  const orders = { 1: { name: 'أ', st: 'ملغي' }, 2: { name: 'ب', st: 'ملغي' }, 3: { name: 'ج', st: 'ملغي' }, 4: { name: 'د', st: 'استرجاع' }, 5: { name: 'ه', st: 'ملغي' }, 6: { name: 'و', st: 'ملغي' }, 7: { name: 'ز', st: 'مكتمل' } };
  const { T } = load({ rows, orders, week: 6 });
  await T.load();
  assert.deepEqual(T.list().map((r) => r.order_id), ['1', '3', '4']);
  assert.equal(T.waitsBack(T.of('1')), true);
  assert.equal(T.waitsBack(T.of('2')), false);
  assert.equal(T.waitsBack(T.of('5')), false);
  assert.equal(T.reviewOf(T.of('4')).code, 'final_open');
});

test('decision 36: «محتاج مراجعة» when the order\'s status and its shipment disagree — and its card and rank', async () => {
  const rows = [
    { order_id: 11, company: 'bosta', stage: 'waiting', started_at: '2026-12-06T10:00:00Z' }, // مكتمل, shipment waiting
    { order_id: 12, company: 'bosta', stage: 'returned', started_at: '2026-12-06T10:00:00Z', finished_at: new Date().toISOString() }, // قيد الشحن, came back
    { order_id: 13, company: 'bosta', stage: 'waiting', started_at: '2026-12-06T10:00:00Z' }, // قيد الشحن, courier not there yet
    { order_id: 14, company: 'bosta', stage: 'label', started_at: '2026-12-06T10:00:00Z' }, // معلّق, shipment open
    { order_id: 15, company: 'bosta', stage: 'transit', started_at: '2026-12-06T10:00:00Z' }, // قيد الشحن, on the road: fine
    { order_id: 16, company: 'bosta', stage: 'delivered', started_at: '2026-12-06T10:00:00Z', finished_at: new Date().toISOString() }, // قيد الشحن, delivered: «حوّله لمكتمل», no review
  ];
  const orders = { 11: { st: 'مكتمل' }, 12: { st: 'قيد الشحن' }, 13: { st: 'قيد الشحن' }, 14: { st: 'معلّق' }, 15: { st: 'قيد الشحن' }, 16: { st: 'قيد الشحن' } };
  const { T } = load({ rows, orders, week: 6 });
  await T.load(); const now = Date.now();
  const code = (id) => (T.reviewOf(T.of(String(id))) || {}).code || null;
  assert.deepEqual([11, 12, 13, 14, 15, 16].map(code), ['final_open', 'ship_ended', 'ship_early', 'held_open', null, null]);
  assert.ok(T.cardsOf(T.of('11'), now).includes('review'));
  assert.ok(!T.cardsOf(T.of('15'), now).includes('review'));
  assert.equal(T.rank(T.of('14'), now), 0);
  assert.equal(T.counts(T.list(), now).review, 4);
});

test('decision 27: «تالفة» a stage of its own — its own card, finished like lost, and ⋮ «غيّر حالة الأوردر» (any status)', () => {
  const { T } = load(); const now = at('2026-12-07T10:00:00Z');
  assert.deepEqual([...T.cardsOf({ stage: 'damaged', stage_at: '2026-12-06T10:00:00Z' }, now)], ['all', 'damaged']);
  assert.ok(T.CARDS.some((c) => c.id === 'damaged' && c.label === 'تالفة'));
  assert.equal(T.done({ stage: 'damaged' }), true);
  assert.ok(T.STAGE_KEYS.includes('damaged'));
  assert.deepEqual({ ...T.nextStatus('damaged') }, { to: null, label: 'غيّر حالة الأوردر', general: true });
  assert.equal(T.nextStatus('lost').to, 'ملغي');
});

// Safwat 15 Dec — decisions 29–31: the stage's day next to the days; a Bosta shipment stoppable before the courier takes it; «قيد الشحن» due
test('decision 31: «في المرحلة دي» says the day the shipment reached its stage (Cairo)', () => {
  const { T } = load();
  assert.equal(T.stageDay({ stage_at: '2026-12-07T23:30:00Z' }), '8 ديسمبر'); // 01:30 on the 8th in Cairo
  assert.equal(T.stageDay({ stage_at: null, started_at: '2026-12-03T10:00:00Z' }), '3 ديسمبر');
  assert.equal(T.stageDay({}), '');
});
test('decision 29: a Bosta shipment the courier has not taken can be stopped; decision 30: «قيد الشحن» due by the order\'s base status', () => {
  const { T } = load({ orders: { 1: { st: 'جاهز للشحن' }, 2: { st: 'قيد الشحن' }, 3: { st: 'جاري التنفيذ' } } });
  const r = (o) => Object.assign({ order_id: '1', company: 'bosta', stage: 'waiting', tracking: '7001', finished_at: null }, o);
  assert.equal(T.canTerminate(r()), true);
  assert.equal(T.canTerminate(r({ stage: 'label' })), true);
  assert.equal(T.canTerminate(r({ stage: 'picked' })), false);
  assert.equal(T.canTerminate(r({ tracking: '' })), false);
  assert.equal(T.canTerminate(r({ company: 'uber' })), false);
  assert.equal(T.shipDue(r()), false, 'waiting for the courier — not shipping yet (decision 33)');
  assert.equal(T.shipDue(r({ stage: 'picked' })), true, 'the courier has it');
  assert.equal(T.shipDue(r({ stage: 'label' })), false, 'a waybill only — not with the courier yet');
  assert.equal(T.shipDue(r({ order_id: '2' })), false, 'already «قيد الشحن»');
  assert.equal(T.shipDue(r({ order_id: '3', stage: 'out' })), true);
  assert.equal(T.shipDue(r({ stage: 'delivered', finished_at: 'x' })), false);
});

// 0268 (ship-money-pickup ب1 / ب2): a maker's part of a group order is its own row («order~maker»); the order's own shipment is the whole one
test('0268: a part row has its own key; of() is the whole shipment, allOf() every one; makerCheck', async () => {
  const V1 = 'a0000000-0000-4000-8000-000000000001'; const V2 = 'a0000000-0000-4000-8000-000000000002';
  const now = new Date().toISOString();
  const { T } = load({ rows: [
    { order_id: 5, vendor_id: V2, company: 'maker', stage: 'waiting', stage_at: now, started_at: now, pay: 'maker', pay_amount: 1200 },
    { order_id: 5, vendor_id: null, company: 'bosta', stage: 'label', stage_at: now, started_at: now },
    { order_id: 6, vendor_id: V1, company: 'maker', stage: 'waiting', stage_at: now, started_at: now, pay: 'paid', pay_amount: 0 },
  ] });
  await T.load();
  assert.equal(T.keyOf(5, V2), '5~' + V2); assert.equal(T.keyOf(5, null), '5');
  assert.equal(T.of('5').company, 'bosta', 'the whole shipment first');
  assert.equal(T.of('6').vendor_id, V1, 'a part when there is no whole one');
  assert.deepEqual([...T.allOf('5').map((r) => r.key)], ['5', '5~' + V2]);
  assert.equal(T.byKey('5~' + V2).pay_amount, 1200);
  assert.deepEqual(Object.keys(T.makerCheck({ vendor: V1, pay: 'maker', amount: '0' }, 1000)), ['amount']);
  assert.deepEqual(Object.keys(T.makerCheck({ vendor: V1, pay: 'maker', amount: '1001' }, 1000)), ['amount']);
  assert.deepEqual(Object.keys(T.makerCheck({ vendor: V1, pay: 'maker', amount: '1000' }, 1000)), []);
  assert.deepEqual(Object.keys(T.makerCheck({ vendor: V1, pay: 'paid', amount: '' }, 1000)), []);
  assert.deepEqual(Object.keys(T.makerCheck({ vendor: '', pay: 'x' }, 1000)).sort(), ['pay', 'vendor']);
  assert.deepEqual([...T.PAYS.map((p) => p.id)], ['instapay', 'wallet', 'maker', 'paid']);
});

// decision 40 (Safwat 22 Dec — the tracking table like Bosta's): the cells' values
test('decision 40: the area — Bosta\'s own names once read, else the order\'s governorate in Arabic and its area', () => {
  const { T } = load({ pageOrders: [{ id: '10', name: 'منى', phone: '010••••1234', state: 'EG-26', city: '', payMethod: 'cod', tot: 2000, dep: 500, bcod: 1500 },
    { id: '11', name: 'هدى', phone: '', state: 'EG-01', city: 'المقطم', payMethod: 'paymob', tot: 900, dep: 0, bcod: null }] });
  assert.deepEqual({ ...T.areaOf({ order_id: '10', area_city: 'جنوب سيناء', area_zone: 'شرم الشيخ' }) }, { city: 'جنوب سيناء', zone: 'شرم الشيخ' });
  // Bosta spells a governorate its own way (live, 22 Dec): shown by our name — one spelling in the cell and the «المنطقة» filter; a zone stays Bosta's
  for (const [bosta, ours] of [['القاهره', 'القاهرة'], ['الجيزه', 'الجيزة'], ['الاسكندريه', 'الإسكندرية'], ['الغربيه', 'الغربية'], ['البحر الاحمر', 'البحر الأحمر'],
    ['بور سعيد', 'بورسعيد'], ['بنى سويف', 'بني سويف'], ['اسوان', 'أسوان'], ['الوادى الجديد', 'الوادي الجديد']]) assert.equal(T.areaOf({ order_id: '10', area_city: bosta }).city, ours, bosta);
  assert.deepEqual({ ...T.areaOf({ order_id: '11', area_city: 'القاهره', area_zone: 'القاهره الجديده - ماونتن فيو ٣' }) }, { city: 'القاهرة', zone: 'القاهره الجديده - ماونتن فيو ٣' });
  assert.equal(T.areaOf({ order_id: '10', area_city: 'مكان جديد' }).city, 'مكان جديد', 'a name we do not know shows as Bosta wrote it');
  assert.equal(T.govOf(' القاهره '), 'القاهرة');
  assert.deepEqual({ ...T.areaOf({ order_id: '10' }) }, { city: 'جنوب سيناء', zone: '' });
  assert.deepEqual({ ...T.areaOf({ order_id: '11' }) }, { city: 'القاهرة', zone: 'المقطم' });
  assert.deepEqual({ ...T.areaOf({ order_id: '99' }) }, { city: '', zone: '' }, 'an order not read yet: nothing');
  assert.equal(T.govName('eg-25'), 'الجيزة'); assert.equal(T.govName('XX'), 'XX');
  assert.equal(Object.keys(T.GOV_AR).length, 28);
  assert.equal(T.orderOf('10').phone, '010••••1234', 'the phone as the orders page holds it (masked without the permission)');
});

test('decision 40: the cash to collect — a maker\'s courier by how the customer pays, Bosta\'s own amount, else the order\'s cash on delivery', () => {
  const { T } = load({ pageOrders: [{ id: '10', payMethod: 'cod', tot: 2000, dep: 500, bcod: 1400 }, { id: '11', payMethod: 'paymob', tot: 900, dep: 0, bcod: null },
    { id: '12', payMethod: 'cod', tot: 300, dep: 500, bcod: null }] });
  const c = (r) => { const x = T.collectOf(r); return x ? [x.amount, x.cod] : null; };
  assert.deepEqual(c({ order_id: '10', company: 'bosta', carrier_cod: 1350, info_at: '2026-12-22T10:00:00Z' }), [1350, true], 'Bosta\'s own amount once read');
  assert.deepEqual(c({ order_id: '10', company: 'bosta', carrier_cod: null, info_at: '2026-12-22T10:00:00Z' }), [0, false], 'read, and Bosta has none (a return to origin): «بدون تحصيل»');
  assert.deepEqual(c({ order_id: '10', company: 'bosta', carrier_cod: null }), [1400, true], 'not read yet: what was sent to Bosta');
  assert.deepEqual(c({ order_id: '10', company: 'uber' }), [1500, true], 'a manual courier: the total less the deposit');
  assert.deepEqual(c({ order_id: '11', company: 'own_courier' }), [0, false], 'paid online: nothing to collect');
  assert.deepEqual(c({ order_id: '12', company: 'uber' }), [0, false], 'a deposit over the total: nothing, never less than 0');
  assert.deepEqual(c({ order_id: '10', company: 'maker', pay: 'maker', pay_amount: 800 }), [800, true]);
  assert.deepEqual(c({ order_id: '10', company: 'maker', pay: 'instapay', pay_amount: 800 }), [0, false], 'paid to the bank: the maker\'s courier collects nothing');
  assert.equal(T.collectOf({ order_id: '77', company: 'uber' }), null, 'the order not read yet');
  assert.equal(T.codOf({ pay: 'cod', tot: 1000.555, dep: 0.25 }), 1000.31);
});

test('decision 40: the days in a stage are worded by Cairo\'s calendar (beside the stage\'s date) — the logic keeps whole elapsed days', () => {
  const { T } = load();
  const r = { stage: 'delivered', stage_at: '2026-12-22T17:29:00Z' }; // 7:29 م Cairo
  const late = Date.parse('2026-12-22T21:00:00Z'); const afterMidnight = Date.parse('2026-12-22T22:03:00Z'); // 11:00 م · 12:03 ص Cairo
  assert.equal(T.sinceOf(r, late), 'النهارده');
  assert.equal(T.sinceOf(r, afterMidnight), 'من امبارح', 'a stage last night is yesterday after midnight (it read «النهارده (22 ديسمبر)» on live)');
  assert.equal(T.daysIn(r, afterMidnight), 0, 'the logic\'s count is unchanged');
  assert.equal(T.sinceOf(r, Date.parse('2026-12-24T09:00:00Z')), 'من يومين');
  assert.equal(T.sinceOf(r, Date.parse('2026-12-27T09:00:00Z')), 'من 5 أيام');
  assert.equal(T.sinceOf({ started_at: '2026-12-21T08:00:00Z' }, Date.parse('2026-12-22T08:00:00Z')), 'من امبارح', 'no stage time: the start');
  assert.equal(T.sinceOf({}, Date.now()), 'النهارده', 'no time at all');
});

test('decision 40: size, attempts — Bosta\'s delivery size («شحنة خفيفة» for any package but a bulky one, as on its own table), the count of 3 and its tone', () => {
  const { T } = load();
  const z = (r) => { const x = T.sizeOf(r); return x ? [x.key, x.word, x.note] : null; };
  // live (22 Dec): every delivery of ours is packageType «Small», weight 1, handling option «OPEN» — Bosta's table says «حجم الشحنة: شحنة خفيفة»
  // (and «صغيرة» under the type); the handling option is not a size
  assert.deepEqual(z({ pkg_type: 'Small', pkg_handling: 'OPEN', pkg_weight: 1 }), ['Small', 'شحنة خفيفة', 'صغيرة · 1 كجم']);
  assert.deepEqual(z({ pkg_type: 'Small', pkg_weight: '1.00' }), ['Small', 'شحنة خفيفة', 'صغيرة · 1 كجم'], 'the weight as the database gives it');
  assert.deepEqual(z({ pkg_type: 'Small' }), ['Small', 'شحنة خفيفة', 'صغيرة'], 'no weight: the package word only');
  assert.deepEqual(z({ pkg_type: 'Light Bulky', pkg_size: 'SMALL', pkg_weight: 12.5 }), ['Light Bulky', 'شحنة خفيفة كبيرة', '12.5 كجم'], 'a bulky package says so');
  assert.deepEqual(z({ pkg_type: 'Heavy Bulky' }), ['Heavy Bulky', 'شحنة تقيلة كبيرة', '']);
  assert.deepEqual(z({ pkg_size: 'SMALL', pkg_type: 'Parcel' }), ['SMALL', 'شحنة خفيفة', 'صغيرة']);
  assert.deepEqual(z({ pkg_size: '', pkg_type: 'Parcel' }), ['Parcel', 'شحنة خفيفة', 'طرد']);
  assert.deepEqual(z({ pkg_type: 'Normal' }), ['Normal', 'شحنة خفيفة', ''], 'Bosta\'s «Normal» size is the word itself');
  assert.equal(T.sizeOf({}), null); assert.equal(T.sizeOf({ pkg_handling: 'OPEN' }), null, 'a handling option alone is no size');
  assert.deepEqual([T.sizeOf({ pkg_type: 'Small' }).bulky, T.sizeOf({ pkg_type: 'Light Bulky' }).bulky], [false, true], 'a bulky package stands out on the page');
  assert.equal(T.sizeWord('Something New'), 'Something New', 'a word we do not know shows as it is');
  const a = (n) => { const x = T.attemptsOf({ attempts: n }); return x ? [x.n, x.max, x.tone] : null; };
  assert.equal(a(null), null);
  assert.deepEqual([a(0), a(1), a(2), a(3), a(4)], [[0, 3, 'none'], [1, 3, 'ok'], [2, 3, 'warn'], [3, 3, 'bad'], [4, 4, 'bad']]);
});

test('decision 40: the days in Egyptian (Cairo) — النهارده · بكرة · امبارح · «الخميس، 24 ديسمبر»; the promise late / past its latest while open', () => {
  const { T } = load(); const now = at('2026-12-22T19:00:00Z'); // Tuesday 22 Dec, 21:00 in Cairo
  assert.equal(T.dayWord('2026-12-22T08:00:00Z', now), 'النهارده');
  assert.equal(T.dayWord('2026-12-22T22:30:00Z', now), 'بكرة', '00:30 Wednesday in Cairo');
  assert.equal(T.dayWord('2026-12-21T10:00:00Z', now), 'امبارح');
  assert.equal(T.dayWord('2026-12-24T21:59:59.999Z', now), 'الخميس، 24 ديسمبر');
  assert.equal(T.dayWord('2027-01-05T10:00:00Z', now), 'الثلاثاء، 5 يناير 2027', 'another year says it');
  assert.equal(T.dayWord(null, now), '');
  assert.equal(T.timeText('2026-12-20T09:55:12Z'), '11:55 ص'); assert.equal(T.timeText(''), '');
  const p = (r) => { const x = T.promiseOf(r, now); return x ? [x.day, x.max, x.late, x.over] : null; };
  assert.equal(p({}), null);
  assert.deepEqual(p({ promise_at: '2026-12-24T21:59:59.999Z', promise_max_at: '2026-12-26T21:59:59.999Z' }), ['الخميس، 24 ديسمبر', 'السبت، 26 ديسمبر', false, false]);
  assert.deepEqual(p({ promise_at: '2026-12-22T21:59:59.999Z', promise_max_at: '2026-12-22T21:59:59.999Z' }), ['النهارده', '', false, false], 'the same day once');
  assert.deepEqual(p({ promise_at: '2026-12-21T21:59:59.999Z', promise_max_at: '2026-12-23T21:59:59.999Z' }), ['امبارح', 'بكرة', true, false], 'past the day, not the latest');
  assert.deepEqual(p({ promise_at: '2026-12-19T21:59:59.999Z', promise_max_at: '2026-12-20T21:59:59.999Z' }), ['السبت، 19 ديسمبر', 'الأحد، 20 ديسمبر', true, true]);
  assert.deepEqual(p({ promise_at: '2026-12-24T21:59:59.999Z', promise_late: true }), ['الخميس، 24 ديسمبر', '', true, false], 'Bosta says it is late');
  assert.deepEqual(p({ stage: 'failed', promise_at: '2026-12-21T21:59:59.999Z' }), ['امبارح', '', true, false], 'a failed attempt still heads to the customer');
});

// decision 43 (Safwat 23 Dec — «أيوه خليه شرطة»): Bosta's day only while the shipment heads to the customer — none once it is done or
// coming back to us (returning, or its order cancelled after it went out), so no «اتأخر» on a return either
test('decision 43: no promised day once the shipment is done or coming back; still there on the way to the customer', () => {
  const { T } = load({ orders: { 9: { name: 'أ', st: 'ملغي' }, 8: { name: 'ب', st: 'قيد الشحن' } } }); const now = at('2026-12-23T18:30:00Z'); // 20:30 in Cairo
  const day = { promise_at: '2026-12-24T21:59:59.999Z', promise_max_at: '2026-12-26T21:59:59.999Z' }; // Thursday, latest Saturday
  const past = { promise_at: '2026-12-22T21:59:59.999Z', promise_max_at: '2026-12-26T21:59:59.999Z' };
  const p = (r) => { const x = T.promiseOf(r, now); return x ? [x.day, x.max, x.late, x.over] : null; };
  for (const stage of ['delivered', 'returned', 'lost', 'damaged', 'cancelled']) assert.equal(p({ stage, ...day }), null, stage);
  assert.equal(p({ stage: 'delivered', finished_at: '2026-12-23T18:07:07Z', ...day }), null, 'delivered a day early: no «بكرة»');
  assert.equal(p({ stage: 'transit', finished_at: '2026-12-23T10:00:00Z', ...day }), null, 'finished at all');
  assert.equal(p({ stage: 'returning', ...past }), null, 'coming back: no «اتأخر» on a return');
  assert.equal(p({ order_id: 9, stage: 'out', ...past }), null, 'its order cancelled after it went out — «مرتجع»');
  assert.deepEqual(p({ order_id: 8, stage: 'out', ...day }), ['بكرة', 'السبت، 26 ديسمبر', false, false], 'out to the customer');
  assert.deepEqual(p({ order_id: 8, stage: 'out', ...past }), ['امبارح', 'السبت، 26 ديسمبر', true, false]);
});

test('decision 40: made / last change — Bosta\'s own times once read; newest first by the day it was made', () => {
  const { T } = load();
  assert.equal(T.createdOf({ carrier_created_at: '2026-12-20T09:55:12Z', started_at: '2026-12-20T10:00:00Z' }), '2026-12-20T09:55:12Z');
  assert.equal(T.createdOf({ started_at: '2026-12-20T10:00:00Z' }), '2026-12-20T10:00:00Z');
  assert.equal(T.updatedOf({ carrier_updated_at: '2026-12-22T18:59:00Z', stage_at: '2026-12-21T17:21:00Z' }), '2026-12-22T18:59:00Z');
  assert.equal(T.updatedOf({ carrier_updated_at: '2026-12-21T10:00:00Z', stage_at: '2026-12-22T17:21:00Z' }), '2026-12-22T17:21:00Z', 'our stage moved after');
  assert.equal(T.updatedOf({ stage_at: '2026-12-21T17:21:00Z' }), '2026-12-21T17:21:00Z');
  const list = [{ order_id: '1', started_at: '2026-12-18T10:00:00Z' }, { order_id: '2', carrier_created_at: '2026-12-21T10:00:00Z', started_at: '2026-12-21T10:05:00Z' }, { order_id: '3', started_at: '2026-12-20T10:00:00Z' }];
  assert.deepEqual(T.newest(list).map((r) => r.order_id), ['2', '3', '1']);
});

test('decision 40: the rows read the carrier\'s info (0286) — before it the read falls back without a word', async () => {
  const fail = { message: 'column order_tracking.pkg_size does not exist', code: '42703' };
  let n = 0; const queries = [];
  const client = { from: (t) => { const q = { t }; queries.push(q); const self = { select: (c) => { q.cols = c; return self; }, or: () => self, order: () => self, limit: () => self, in: () => self,
    then: (res, rej) => Promise.resolve(t === 'order_tracking' && n++ === 0 ? { data: null, error: fail } : { data: t === 'order_tracking' ? [{ order_id: 5, company: 'bosta', stage: 'transit', started_at: '2026-12-20T10:00:00Z' }] : [], error: null }).then(res, rej) }; return self; } };
  const window = { IBSupabase: { client }, IBSettings: { weekStart: () => 6 }, OrdersApp: { get: () => null }, IBLive: { on: () => {} } };
  runInNewContext(src, { window, document: { dispatchEvent: () => {} }, CustomEvent: class { constructor(t) { this.type = t; } }, Promise, JSON, Object, Array, String, Number, Set, Map, Date, Math, Intl });
  const rows = await window.IBTracking.load();
  assert.equal(rows.length, 1); assert.equal(rows[0].attempts, null); assert.equal(window.IBTracking.state(), 'ready');
  const reads = queries.filter((q) => q.t === 'order_tracking').map((q) => q.cols);
  assert.ok(reads[0].includes('pkg_size') && reads[0].includes('area_zone')); assert.ok(!reads[1].includes('pkg_size') && reads[1].includes('vendor_id'));
  const orderRead = queries.find((q) => q.t === 'orders_v');
  assert.ok(orderRead && /customer_phone/.test(orderRead.cols) && !/customer_address/.test(orderRead.cols), 'the phone and the area, never the address line');
});
