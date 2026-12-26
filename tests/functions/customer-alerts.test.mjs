// «العملاء» في التنبيهات (Safwat 3 Dec — docs/superpowers/plans/2026-12-05-customer-alerts.md — «المستخدم يقدر يحدد تنبيهات تتبعت للعميل
// مباشرة … على حسب القنوات الارسال اللي المستخدم مختارها»): a rule on the element's two alert types reaches the order's own customer with
// his own message (his variables only — never a phone, an address or a maker), on WhatsApp / e-mail, never the bell. The catalogue's rules,
// his message, and the engine's plan (once per order × state × channel).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue as C, customerPlan, lateOrder, NEW_FRESH_H, NEW_LATE_H } from '../../supabase/functions/_shared/notif-engine.js';
import { alertWriteRequest, cleanAlertWrite, parseAlertWrite } from '../../supabase/functions/_shared/alert-write.js';

const RULE = { id: 'r1', name: 'أوردرك اتشحن', element: 'customers', type: 'order_status', state: 'قيد الشحن', at: '09:00', instant: true, repeat: '24h', days: [], show: 'until_state', hours: 0,
  roles: [], channels: ['whatsapp'], template: '', mode: 'single', conds: [], customer_tpl: null, active: true };
const ent = (id, order, x = {}) => ({ id, name: 'منى أحمد', ref: String(order), state: 'قيد الشحن', line: 'منى أحمد · ' + order + ' · 01012345678', group: { g: 'customer', id: String(order), name: 'منى أحمد علي' },
  x: { 'المنتجات': 'سلة راتان × 2', 'إجمالي_الأوردر': '1,250 ج.م', 'المتبقي': '1,050 ج.م', 'رقم_التتبع': '7845120369', 'التاريخ': '05/12/2026' }, ...x });
const NOW = '2026-12-05T08:00:00.000Z';

test('the element «العملاء»: two alert types (main / sub order status — events, the customer\'s) beside the reports\' data types', () => {
  assert.deepEqual(C.alertTypes('customers').map((t) => [t.id, t.kind, t.customer === true]), [['order_status', 'event', true], ['sub_status', 'event', true]]);
  assert.ok(C.alertElements().some((e) => e.id === 'customers'));
  assert.ok(!C.reportTypes('customers').some((t) => t.alert), 'the alert types are not a report\'s data types');
  assert.equal(C.customerRule(RULE), true);
  assert.equal(C.customerRule({ ...RULE, type: 'sub_status', state: 'مؤكد' }), true);
  assert.equal(C.customerRule({ ...RULE, type: 'list', state: 'all' }), false, 'a report\'s data type is no customer\'s alert');
  assert.equal(C.customerRule({ ...RULE, element: 'orders', type: 'status' }), false);
  assert.equal(C.customerRule(null), false);
  // the states are the orders' statuses (the settings' names) and the products' statuses
  assert.ok(C.statesOf('customers', 'order_status', {}).some((s) => s.id === 'قيد الشحن'));
  assert.ok(C.statesOf('customers', 'sub_status', {}).some((s) => s.id === 'مؤكد'));
});

// Safwat 15 Dec (0263 — «نوع التنبيه … اوردر رئيسي و الوضع يبقي اوردر جديد … لو قيمة الاوردر اعلي او تساوي 2000 رسالة و اقل من 2000 رسالة تانية»)
test('«أوردر جديد» is the first state of «حالة الأوردر الرئيسي» — also over the system\'s own statuses; a rule on the old type reads as it', () => {
  assert.deepEqual(C.statesOf('customers', 'order_status', {})[0], { kind: 'event', id: 'new', label: 'أوردر جديد', anyHour: true });
  const dyn = C.statesOf('customers', 'order_status', { order: ['جاري التنفيذ', 'مكتمل'] });
  assert.deepEqual(dyn.map((s) => s.id), ['new', 'جاري التنفيذ', 'مكتمل'], 'first, then the settings\' statuses');
  assert.equal(C.stateOf('customers', 'order_status', 'new', { order: ['مكتمل'] }).label, 'أوردر جديد');
  assert.deepEqual(C.moved('customers', 'order_new', 'new'), ['customers', 'order_status', 'new']);
  assert.equal(C.typeOf('customers', 'order_new'), null);
  assert.equal(C.customerSplit({ ...RULE, state: 'new' }), true); assert.equal(C.customerSplit(RULE), false); assert.equal(C.customerSplit({ ...RULE, type: 'sub_status', state: 'new' }), false);
});

test('«أوردر جديد»: the products\' value (no shipping) picks the message — the limit or more = «رسالة العميل», under = its second one (empty = the first)', () => {
  const R = { ...RULE, state: 'new', customer_min: 2000, customer_tpl: 'أهلًا {العميل} — أوردرك {رقم_الأوردر} وصل', customer_tpl_low: 'أهلًا {العميل} — أوردرك الصغير {رقم_الأوردر} وصل' };
  const e = (val) => ent('cus:o:4512:new', 4512, { state: 'أوردر جديد', val });
  assert.equal(C.customerText(R, e(2000)).body, 'أهلًا منى — أوردرك 4512 وصل', 'the limit itself = the first message');
  assert.equal(C.customerText(R, e(5300)).body, 'أهلًا منى — أوردرك 4512 وصل');
  assert.equal(C.customerText(R, e(1999.5)).body, 'أهلًا منى — أوردرك الصغير 4512 وصل');
  assert.equal(C.customerText({ ...R, customer_tpl_low: '' }, e(100)).body, 'أهلًا منى — أوردرك 4512 وصل', 'no second message = the first one');
  assert.equal(C.customerText({ ...R, customer_min: null }, e(100)).body, 'أهلًا منى — أوردرك 4512 وصل', 'no limit = one message');
  assert.equal(C.customerText(R, e(undefined)).body, 'أهلًا منى — أوردرك 4512 وصل', 'a value not read = the first message');
  assert.equal(C.customerText({ ...R, state: 'مكتمل' }, e(100)).body, 'أهلًا منى — أوردرك 4512 وصل', 'another state never splits');
  // the default message of the state is «أوردر جديد»'s
  assert.match(C.customerText({ ...R, customer_tpl: '', customer_tpl_low: '' }, e(5000)).body, /وصلنا/);
  // the form's samples: over and under the limit
  assert.match(C.customerSample(R, 'أوردر جديد', 2000), /وصل$/); assert.match(C.customerSample(R, 'أوردر جديد', 1999), /الصغير/);
});

test('ruleError on «أوردر جديد»: a saved limit stays a number; no limit and no tiers is one message (0277)', () => {
  const R = { ...RULE, state: 'new', customer_min: 2000, customer_tpl_low: 'أهلًا {العميل}' };
  assert.equal(C.ruleError(R, {}), null);
  assert.equal(C.ruleError({ ...R, customer_min: '' }, {}), null, 'no limit = one message for every order');
  assert.equal(C.ruleError({ ...R, customer_min: null }, {}), null);
  assert.match(String(C.ruleError({ ...R, customer_min: 0 }, {})), /حد القيمة رقم/);
  assert.match(String(C.ruleError({ ...R, customer_min: 20000000 }, {})), /حد القيمة رقم/);
  assert.equal(C.ruleError({ ...RULE, customer_min: null }, {}), null, 'another state needs no limit');
});

test('ruleError: the customer alone — no role, «فردي» with one element, WhatsApp / e-mail only, his message with his variables only and no length of ours', () => {
  assert.equal(C.ruleError(RULE, {}), null);
  assert.equal(C.ruleError({ ...RULE, channels: ['whatsapp', 'email'], instant: false, customer_tpl: 'أهلًا {العميل} · {رقم_الأوردر}' }, {}), null);
  assert.match(String(C.ruleError({ ...RULE, roles: ['cs'] }, {})), /من غير أدوار/);
  assert.match(String(C.ruleError({ ...RULE, instant: false, mode: 'report' }, {})), /عنصر واحد و«فردي»/); // (a report has a fixed time — not «لحظي»)
  assert.match(String(C.ruleError({ ...RULE, conds: [{ element: 'orders', type: 'status', state: 'قيد الشحن' }] }, {})), /عنصر واحد و«فردي»/);
  assert.match(String(C.ruleError({ ...RULE, channels: ['bell'] }, {})), /الواتساب أو الإيميل بس/);
  assert.match(String(C.ruleError({ ...RULE, channels: ['bell', 'whatsapp'] }, {})), /الواتساب أو الإيميل بس/, 'the customer never gets the bell');
  assert.match(String(C.ruleError({ ...RULE, channels: [] }, {})), /الواتساب أو الإيميل بس/);
  assert.match(String(C.ruleError({ ...RULE, customer_tpl: 'أهلًا <b>' }, {})), /< >/);
  // الحد بقى حد واتساب نفسه (صفوت 21 ديسمبر — «شيل الـ limited character»)
  assert.ok(!C.ruleError({ ...RULE, customer_tpl: 'ا'.repeat(1200) }, {}), '1200 حرف بتعدّي');
  assert.match(String(C.ruleError({ ...RULE, customer_tpl: 'ا'.repeat(4001) }, {})), /4000 حرف/);
  assert.match(String(C.ruleError({ ...RULE, customer_tpl: 'أهلًا {المبتكر}' }, {})), /\{المبتكر\} مش منهم/);
  assert.match(String(C.ruleError({ ...RULE, customer_tpl: 'رقمك {التليفون}' }, {})), /\{التليفون\} مش منهم/);
  // a report's data type of the element stays the reports' only
  assert.match(String(C.ruleError({ ...RULE, type: 'list', state: 'all', roles: ['cs'], channels: ['bell'] }, {})), /للتقارير بس/);
  // any other rule still needs a role (or the makers)
  assert.match(String(C.ruleError({ ...RULE, element: 'orders', type: 'delay', state: 'late', channels: ['bell'] }, {})), /اختار المستلم/);
});

test('his message: his first name, his order, the state, his order\'s products and money — never a phone, an address or a maker; an empty part goes', () => {
  const m = C.customerText(RULE, ent('cus:o:183870:قيد الشحن', 183870));
  assert.equal(m.title, 'تحديث على أوردرك رقم 183870');
  assert.equal(m.body, 'أهلًا منى\nأوردرك رقم 183870 بقى «قيد الشحن»\nرقم التتبع: 7845120369');
  assert.doesNotMatch(m.body, /0101|أحمد علي/);
  // no tracking number: its line goes with its words
  const noTrack = C.customerText(RULE, ent('cus:o:1:قيد الشحن', 1, { x: {} }));
  assert.equal(noTrack.body, 'أهلًا منى\nأوردرك رقم 1 بقى «قيد الشحن»');
  // the admin's own message, his variables only — another's stays empty (nothing else is ever filled)
  const own = C.customerText({ ...RULE, customer_tpl: 'يا {العميل} · أوردرك {رقم_الأوردر} فيه {المنتجات}\nالباقي {المتبقي} · {المبتكر}' }, ent('x', 7));
  assert.equal(own.body, 'يا منى · أوردرك 7 فيه سلة راتان × 2\nالباقي 1,050 ج.م');
  // the sub-order's default
  assert.equal(C.customerText({ ...RULE, type: 'sub_status', state: 'مؤكد' }, ent('x', 9, { state: 'مؤكد' })).body, 'أهلًا منى\nتحديث على أوردرك رقم 9: سلة راتان × 2 — «مؤكد»');
  // not a customer's order: nothing
  assert.deepEqual(C.customerText(RULE, { id: 'x', group: { g: 'vendor', id: 'v' } }), { title: '', body: '' });
  assert.deepEqual(C.customerText(RULE, null), { title: '', body: '' });
  // < > never pass
  assert.doesNotMatch(C.customerText(RULE, ent('x', 3, { state: '<b>x</b>', group: { g: 'customer', id: '3', name: '<i>منى' } })).body, /[<>]/);
  // his name is a name only (the security review — the name is typed at checkout and the message leaves from our own number to that
  // phone): a link, a number, a word with dots / colons / slashes is none and its line goes; any script's letters, with marks, ' and - stay
  const named = (name) => C.customerText(RULE, ent('x', 5, { group: { g: 'customer', id: '5', name } })).body.split('\n')[0];
  for (const bad of ['http://evil.test/pay منى', 'evil.test', 'wa.me/201000000000', '01012345678', 'منى:', 'م٣نى', 'x'.repeat(41), '', null])
    assert.equal(named(bad), 'أوردرك رقم 5 بقى «قيد الشحن»', String(bad));
  for (const [name, first] of [['مُنى أحمد', 'مُنى'], ['Mona Ahmed', 'Mona'], ["O'Neil", "O'Neil"], ['Abdel-Rahman Ali', 'Abdel-Rahman'], ['  هدى  ', 'هدى']])
    assert.equal(named(name), 'أهلًا ' + first, name);
  // the form's sample and the foreign check
  assert.match(C.customerSample(RULE, 'قيد الشحن'), /^أهلًا منى\n/);
  assert.equal(C.customerForeign('أهلًا {العميل} · {الحالة}'), null);
  assert.equal(C.customerForeign('أهلًا {العميل} · {التليفون}'), 'التليفون');
  assert.ok(!C.CUSTOMER_MSG_VARS.includes('التليفون') && !C.CUSTOMER_MSG_VARS.includes('المبتكر') && !C.CUSTOMER_MSG_VARS.includes('العنوان'));
});

test('the engine\'s plan: his message on each of the rule\'s channels open now, once per order × state × channel — never the bell, never a report', () => {
  const ents = [ent('cus:o:11:قيد الشحن', 11), ent('cus:o:12:قيد الشحن', 12)];
  const out = customerPlan({ rule: { ...RULE, channels: ['whatsapp', 'email'] }, ents, sent: [], now: NOW, channels: ['whatsapp', 'email'] });
  assert.deepEqual(out.map((x) => [x.entity_id, x.order_id, x.ch]), [['cus:o:11:قيد الشحن', 11, 'whatsapp'], ['cus:o:11:قيد الشحن', 11, 'email'], ['cus:o:12:قيد الشحن', 12, 'whatsapp'], ['cus:o:12:قيد الشحن', 12, 'email']]);
  assert.ok(out.every((x) => x.rule_id === 'r1' && x.at === NOW && x.title && x.body && !/0101/.test(x.body)));
  assert.ok(out.every((x) => !('vendor_id' in x) && !('phone' in x) && !('email' in x)), 'no phone, no address, no e-mail in the row');
  // a channel closed now (no customers' number linked, the e-mail switch off) is skipped; a channel the rule did not pick too
  assert.deepEqual(customerPlan({ rule: { ...RULE, channels: ['whatsapp', 'email'] }, ents, sent: [], now: NOW, channels: ['email'] }).map((x) => x.ch), ['email', 'email']);
  assert.deepEqual(customerPlan({ rule: RULE, ents, sent: [], now: NOW, channels: ['email'] }), []);
  // sent before: not again
  assert.deepEqual(customerPlan({ rule: RULE, ents, sent: [{ entity_id: 'cus:o:11:قيد الشحن', order_id: 11, ch: 'whatsapp' }], now: NOW, channels: ['whatsapp'] }).map((x) => x.order_id), [12]);
  // the bell is no customer's channel; a report or another element plans nothing; an entity that is no customer's order is skipped
  assert.deepEqual(customerPlan({ rule: { ...RULE, channels: ['bell'] }, ents, sent: [], now: NOW, channels: ['bell', 'whatsapp'] }), []);
  assert.deepEqual(customerPlan({ rule: { ...RULE, mode: 'report' }, ents, sent: [], now: NOW, channels: ['whatsapp'] }), []);
  assert.deepEqual(customerPlan({ rule: { ...RULE, element: 'orders', type: 'status', roles: ['cs'] }, ents, sent: [], now: NOW, channels: ['whatsapp'] }), []);
  assert.deepEqual(customerPlan({ rule: RULE, ents: [{ ...ents[0], group: { g: 'vendor', id: 'v' } }, { ...ents[1], group: { g: 'customer', id: 'abc', name: 'x' } }], sent: [], now: NOW, channels: ['whatsapp'] }), []);
  assert.deepEqual(customerPlan({ rule: null, ents, sent: [], now: NOW, channels: ['whatsapp'] }), []);
});

// Safwat 26 Dec («على طول دايمًا» — the plan's decision 9): the customer who has just ordered hears at once, the quiet hours included
test('«أوردر جديد» at any hour: the state of «لحظي» alone — a time of its own, another status, a product\'s status, another element wait for the end of the quiet hours', () => {
  const NEW = { ...RULE, state: 'new' };
  assert.equal(C.anyHour(NEW), true);
  assert.equal(C.anyHour(C.movedRule({ ...RULE, type: 'order_new', state: 'new' })), true, 'a rule saved on the old type reads as it');
  for (const [why, r] of [['«ميعاد محدد»', { ...NEW, instant: false }], ['another status', RULE], ['a product\'s status', { ...RULE, type: 'sub_status', state: 'مؤكد' }],
    ['the team\'s own «أوردر جديد»', { ...RULE, element: 'orders', type: 'update', state: 'new', roles: ['cs'] }], ['a report\'s data type', { ...RULE, type: 'list', state: 'all' }], ['none', null]]) assert.equal(C.anyHour(r), false, why);
  // no other state of the catalogue is flagged
  const flagged = C.ELEMENTS.flatMap((e) => e.types.flatMap((t) => t.states.concat(t.first || []).filter((s) => s.anyHour).map((s) => e.id + '.' + t.id + '.' + s.id)));
  assert.deepEqual([...new Set(flagged)], ['customers.order_status.new']);
});

test('the plan marks a message `atOnce` for an order placed in the last hour only — one a few hours old, or whose time is not read, waits like the rest', () => {
  const NEW = { ...RULE, state: 'new' }; const ago = (min) => new Date(Date.parse(NOW) - min * 60000).toISOString();
  const plan = (rule, placed) => customerPlan({ rule, ents: [ent('cus:o:21:new', 21, { state: 'أوردر جديد', placed })], sent: [], now: NOW, channels: ['whatsapp'] }).map((x) => !!x.atOnce);
  assert.deepEqual([NEW_FRESH_H, NEW_LATE_H], [1, 24]);
  for (const [min, want] of [[0, true], [2, true], [60, true], [61, false], [300, false]]) assert.deepEqual(plan(NEW, ago(min)), [want], min + ' minutes');
  assert.deepEqual(plan(NEW, undefined), [false], 'the order\'s own time not read');
  assert.deepEqual(plan({ ...NEW, instant: false }, ago(2)), [false], '«ميعاد محدد»');
  assert.deepEqual(plan(RULE, ago(2)), [false], 'another status');
});

test('an order that came into the system more than a day after it was placed is no news to its customer (lateOrder)', () => {
  const o = (placed, came) => ({ placed_at: placed, created_at: came });
  assert.equal(lateOrder(o('2026-12-13T23:34:30Z', '2026-12-26T05:16:31Z')), true, 'an order of 14 Dec brought in on 26 Dec');
  assert.equal(lateOrder(o('2026-12-26T01:15:16Z', '2026-12-26T01:15:49Z')), false);
  assert.equal(lateOrder(o('2026-12-25T10:00:00Z', '2026-12-26T09:59:00Z')), false, 'under a day: his message still goes');
  assert.equal(lateOrder(o('2026-12-25T10:00:00Z', '2026-12-26T10:01:00Z')), true);
  assert.equal(lateOrder(o('2026-12-26T01:20:00Z', '2026-12-26T01:15:00Z')), false, 'the site\'s clock a little ahead');
  assert.equal(lateOrder(o(null, '2026-12-26T01:15:00Z')), false); assert.equal(lateOrder(null), false);
});

test('«اكتب بالذكاء الاصطناعي» for «رسالة العميل»: a rule of «العملاء» only, his variables only, nothing to add to the system, no propose', () => {
  const ok = parseAlertWrite({ target: 'customer', rule: { name: RULE.name, element: 'customers', type: 'order_status', state: 'قيد الشحن', mode: 'report', conds: [{ element: 'orders', type: 'status', state: 'قيد الشحن' }] } });
  assert.ok(ok.req); assert.deepEqual(ok.req.vars, C.CUSTOMER_MSG_VARS); assert.deepEqual(ok.req.more, []); assert.equal(ok.req.max, C.CUSTOMER_MSG_MAX);
  assert.deepEqual([ok.req.rule.mode, ok.req.rule.conds], ['single', []], 'one element in «فردي»');
  // the customer's message for another rule, or the team's card / a maker's message for a customers' rule: refused
  assert.deepEqual(parseAlertWrite({ target: 'customer', rule: { name: 'x', element: 'orders', type: 'status', state: 'قيد الشحن' } }), { error: 'bad_request', field: 'target' });
  assert.deepEqual(parseAlertWrite({ target: 'team', rule: { name: 'x', element: 'customers', type: 'order_status', state: 'قيد الشحن' } }), { error: 'bad_request', field: 'target' });
  assert.deepEqual(parseAlertWrite({ target: 'maker', rule: { name: 'x', element: 'customers', type: 'order_status', state: 'قيد الشحن' } }), { error: 'bad_request', field: 'target' });
  // the request: his message, warm, no maker / phone / address; his variables with his meaning; no more_variables, no propose in the schema
  const q = alertWriteRequest(ok.req, { model: 'm', effort: 'low' });
  assert.match(q.system[0].text, /customer himself receives/); assert.match(q.system[0].text, /no maker/); assert.match(q.system[0].text, /no phone or address/);
  const user = q.messages[0].content[0].text;
  assert.match(user, /\{العميل\} — the customer's first name/); assert.match(user, /\{الحالة\} — the status his order/);
  assert.doesNotMatch(user, /<more_variables>|propose/);
  assert.deepEqual(q.output_config.format.schema.required, ['text']);
  // the answer: his variables only (a maker's or a phone dropped), nothing asked of the admin
  const a = cleanAlertWrite({ text: 'أهلًا {العميل} · {التليفون}\nأوردرك {رقم_الأوردر} بقى «{الحالة}» · {المبتكر}', propose: [{ name: 'العنوان', why: 'x' }] }, ok.req);
  assert.deepEqual(a, { text: 'أهلًا {العميل}\nأوردرك {رقم_الأوردر} بقى «{الحالة}»', needs: [] });
});
