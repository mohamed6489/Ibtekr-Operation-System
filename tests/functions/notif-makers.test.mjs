// «المبتكرين» في المستلم (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-maker-recipients.md): an alert about one maker can reach that
// maker himself — «المقصود بيها المبتكر صاحب الحدث مش كل المبتكرين» — with his own message (his variables only), on the channels open
// to him (WhatsApp 2 · e-mail) and never the bell («عمرها ما تتبعتلو علي الجرس»). The catalogue's rules and the engine's plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue as C, makerPlan, MAKER_CHANNELS } from '../../supabase/functions/_shared/notif-engine.js';

const V = '00000000-0000-4000-8000-000000000007';
const ent = (id, x = {}) => ({ id, name: 'آرت كرافت', state: 'متأخر', line: 'منى أحمد · IB-1001 · 01012345678', group: { g: 'vendor', id: V, name: 'آرت كرافت' }, n: 2, pcs: 3, st: 'late', nums: ['4512', '4520'], ...x });
const RULE = { id: 'r1', name: 'أوردرات متأخرة', element: 'makers', type: 'making', state: 'late', at: '09:00', repeat: '24h', days: [], show: 'until_state', hours: 0, roles: ['cs'], channels: ['bell', 'whatsapp'], template: '', makers: true, maker_tpl: null, active: true };
const NOW = '2026-12-03T08:00:00.000Z';

test('which alerts are about one maker: «المبتكرين» (not the team\'s own updates or labels), a maker\'s money move, a lost piece — not an order, not an account', () => {
  assert.equal(C.makerOwned('makers', 'making', 'late'), true);
  assert.equal(C.makerOwned('makers', 'accounts', 'withdraw_wait'), true);
  assert.equal(C.makerOwned('makers', 'subs', 'confirmed'), true);
  // the team's own work on his record and the follow-up labels (the portal never shows them) are never his
  assert.equal(C.makerOwned('makers', 'update', 'edit'), false);
  assert.equal(C.makerOwned('makers', 'label', 'late'), false);
  assert.equal(C.makerOwned('makers', 'label', 'any'), false);
  assert.equal(C.makerOwned('accounts', 'makers', 'deposit'), true);
  assert.equal(C.makerOwned('accounts', 'makers', 'withdraw'), true);
  assert.equal(C.makerOwned('accounts', 'makers', 'close_due'), false, 'the month\'s closing is everyone\'s, not one maker\'s');
  assert.equal(C.makerOwned('inventory', 'lost', 'new'), true);
  assert.equal(C.makerOwned('orders', 'confirm', 'غير مؤكد'), false);
  assert.equal(C.makerOwned('accounts', 'real', 'negative'), false);
  assert.equal(C.makerOwned('nope', 'x', 'y'), false);
  // «فردي» only, and a rule with several parts fits when one of them is a maker's
  assert.equal(C.makersFit(RULE), true);
  assert.equal(C.makersFit({ ...RULE, mode: 'report' }), false);
  assert.equal(C.makersFit({ ...RULE, element: 'orders', type: 'confirm', state: 'غير مؤكد' }), false);
  assert.equal(C.makersFit({ ...RULE, element: 'orders', type: 'confirm', state: 'غير مؤكد', conds: [{ element: 'accounts', type: 'makers', state: 'deposit' }] }), true);
  assert.equal(C.makersFit(null), false);
});

test('his message: his variables only — a customer\'s name, a phone or an order line never reach him; the default and the admin\'s own', () => {
  const m = C.makerText(RULE, ent('mk:1'));
  assert.equal(m.title, 'أوردرات متأخرة');
  assert.equal(m.body, 'أهلًا آرت كرافت\nمتأخر · 2 أوردر فرعي · 3 قطع\nأرقام الأوردرات: 4512، 4520');
  assert.doesNotMatch(m.body, /منى|IB-1001|0101/);
  // the admin's message: a customer's variable stays empty and its part goes
  const own = C.makerText({ ...RULE, maker_tpl: 'يا {المبتكر} · {العميل} · {التليفون}\n{الملخص}' }, ent('mk:1', { sm: '900 ج.م · مستني من 3 يوم' }));
  assert.equal(own.body, 'يا آرت كرافت\n900 ج.م · مستني من 3 يوم');
  // no maker on the entity: nothing to say
  assert.deepEqual(C.makerText(RULE, { id: 'x', name: 'منى' }), { title: '', body: '' });
  assert.deepEqual(C.makerText(RULE, ent('x', { group: { g: 'customer', id: 'c1', name: 'منى' } })), { title: '', body: '' });
  // the form's sample and the foreign variables
  assert.match(C.makerSample(RULE, 'أوردرات متأخرة'), /^أهلًا Art Craft\nأوردرات متأخرة · 3 أوردر فرعي · 5 قطع/);
  assert.equal(C.makerForeign('أهلًا {المبتكر} · {العميل}'), 'العميل');
  assert.equal(C.makerForeign('أهلًا {المبتكر} · {الملخص}'), null);
  assert.equal(C.makerForeign(null), null);
  assert.deepEqual(C.MAKER_MSG_VARS, ['المبتكر', 'الوضع', 'الأوردرات_الفرعية', 'القطع', 'الملخص', 'أرقام_الأوردرات']);
  assert.ok(!C.MAKER_MSG_VARS.includes('التليفون'), 'his own phone is no news to him, and never a text');
});

test('the form\'s checks: a recipient (a role or the makers), the makers on a maker\'s alert in «فردي», WhatsApp or e-mail, his message\'s limits', () => {
  const ok = { ...RULE };
  assert.equal(C.ruleError(ok), null);
  assert.equal(C.ruleError({ ...ok, roles: [] }), null, 'the makers alone are a recipient');
  assert.equal(C.ruleError({ ...ok, roles: [], makers: false }), 'اختار المستلم (دور واحد على الأقل أو المبتكرين)');
  assert.equal(C.ruleError({ ...ok, element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: [], makers: false }), 'اختار المستلم (دور واحد على الأقل)');
  assert.equal(C.ruleError({ ...ok, element: 'orders', type: 'confirm', state: 'غير مؤكد' }), '«المبتكرين» للتنبيهات اللي عن مبتكر بس (فردي)');
  assert.equal(C.ruleError({ ...ok, mode: 'report' }), '«المبتكرين» للتنبيهات اللي عن مبتكر بس (فردي)');
  assert.equal(C.ruleError({ ...ok, channels: ['bell'] }), 'المبتكر بيوصله على الواتساب أو الإيميل بس — اختار واحد منهم');
  assert.equal(C.ruleError({ ...ok, channels: ['bell', 'email'] }), null);
  assert.equal(C.ruleError({ ...ok, maker_tpl: 'أهلًا {المبتكر} · {العميل}' }), 'رسالة المبتكر بمتغيرات المبتكر بس — {العميل} مش منهم');
  assert.equal(C.ruleError({ ...ok, maker_tpl: 'أهلًا <b>' }), 'رسالة المبتكر لحد 600 حرف من غير < >');
  assert.equal(C.ruleError({ ...ok, maker_tpl: 'ا'.repeat(601) }), 'رسالة المبتكر لحد 600 حرف من غير < >');
  // the makers off: his message is not checked, the channels are the team's own business
  assert.equal(C.ruleError({ ...ok, makers: false, channels: ['bell'], maker_tpl: '{العميل}' }), null);
});

test('the engine\'s plan: his own message on each open channel the rule names — never the bell; an event once; a state each run', () => {
  assert.deepEqual(MAKER_CHANNELS, ['whatsapp', 'email']);
  const ents = [ent('mk:1'), ent('mk:2', { group: { g: 'vendor', id: 'v2', name: 'جلودي' }, nums: ['9301'], n: 1, pcs: 1 }), { id: 'x', name: 'بلا مبتكر' }];
  const p = makerPlan({ rule: { ...RULE, channels: ['bell', 'whatsapp', 'email'] }, ents, sent: [], now: NOW, channels: ['whatsapp', 'email'] });
  assert.deepEqual(p.map((x) => [x.entity_id, x.vendor_id, x.ch]), [['mk:1', V, 'whatsapp'], ['mk:1', V, 'email'], ['mk:2', 'v2', 'whatsapp'], ['mk:2', 'v2', 'email']]);
  assert.ok(p.every((x) => x.rule_id === 'r1' && x.at === NOW && x.title === 'أوردرات متأخرة'));
  assert.equal(p[2].body, 'أهلًا جلودي\nمتأخر · 1 أوردر فرعي · قطعة\nأرقام الأوردرات: 9301');
  assert.ok(!p.some((x) => x.ch === 'bell'));
  assert.ok(!JSON.stringify(p).includes('0101'), 'no phone');
  // a channel closed now (WhatsApp 2 not linked / its switch off), or not on the rule: nothing on it
  assert.deepEqual(makerPlan({ rule: RULE, ents, sent: [], now: NOW, channels: ['email'] }), [], 'the rule names WhatsApp only and it is closed');
  assert.deepEqual(makerPlan({ rule: RULE, ents, sent: [], now: NOW, channels: [] }), []);
  // not for the makers: the switch off, «تقرير», an alert that is no maker's
  assert.deepEqual(makerPlan({ rule: { ...RULE, makers: false }, ents, sent: [], now: NOW, channels: ['whatsapp'] }), []);
  assert.deepEqual(makerPlan({ rule: { ...RULE, mode: 'report' }, ents, sent: [], now: NOW, channels: ['whatsapp'] }), []);
  assert.deepEqual(makerPlan({ rule: { ...RULE, element: 'orders', type: 'confirm', state: 'غير مؤكد' }, ents, sent: [], now: NOW, channels: ['whatsapp'] }), []);
  // an event (a money move): once per thing and channel, ever
  const ev = { ...RULE, element: 'accounts', type: 'makers', state: 'deposit' };
  const one = [ent('vmove:7', { state: 'إيداع', sm: '300 ج.م', n: undefined, pcs: undefined, st: undefined, nums: undefined })];
  const first = makerPlan({ rule: ev, ents: one, sent: [], now: NOW, channels: ['whatsapp'] });
  assert.deepEqual(first.map((x) => x.body), ['أهلًا آرت كرافت\nإيداع · 300 ج.م']);
  assert.deepEqual(makerPlan({ rule: ev, ents: one, sent: [{ entity_id: 'vmove:7', vendor_id: V, ch: 'whatsapp', at: '2026-12-01T08:00:00Z' }], now: NOW, channels: ['whatsapp'] }), [], 'told once');
  // a state: each time the rule runs (its repeat) — and «لحظي» once its gap passed since his last message about it
  const st = makerPlan({ rule: RULE, ents: [ent('mk:1')], sent: [{ entity_id: 'mk:1', vendor_id: V, ch: 'whatsapp', at: '2026-12-02T08:00:00Z' }], now: NOW, channels: ['whatsapp'] });
  assert.equal(st.length, 1, 'a state again on the rule\'s next run');
  const inst = { ...RULE, instant: true, repeat: '24h' };
  const clock = { day: '2026-12-03', min: 600, ms: Date.parse(NOW) };
  assert.equal(makerPlan({ rule: inst, ents: [ent('mk:1')], sent: [{ entity_id: 'mk:1', vendor_id: V, ch: 'whatsapp', at: '2026-12-03T07:00:00Z' }], now: NOW, clock, channels: ['whatsapp'] }).length, 0, '«لحظي»: an hour ago — not yet');
  assert.equal(makerPlan({ rule: inst, ents: [ent('mk:1')], sent: [{ entity_id: 'mk:1', vendor_id: V, ch: 'whatsapp', at: '2026-12-02T07:00:00Z' }], now: NOW, clock, channels: ['whatsapp'] }).length, 1, '«لحظي»: a day and more — again');
  // another maker's message about the same thing does not count for him
  assert.equal(makerPlan({ rule: ev, ents: one, sent: [{ entity_id: 'vmove:7', vendor_id: 'v2', ch: 'whatsapp', at: '2026-12-01T08:00:00Z' }], now: NOW, channels: ['whatsapp'] }).length, 1);
});
