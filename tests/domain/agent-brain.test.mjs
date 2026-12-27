// An assistant's own chat answers from the system first (app/js/pages/agent-brain.js): a number of its speciality as the server
// counted it, the general manager's line on every assistant, a question for another assistant handed over — and nothing else.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
import { ruleFacts, agentFacts } from '../e2e/rules-mock.mjs';
const B = loadUmd(new URL('../../app/js/pages/system-brain.js', import.meta.url))(loadUmd(new URL('../../app/js/blocks/27-commands-domain.js', import.meta.url)));
const A = loadUmd(new URL('../../app/js/pages/agent-brain.js', import.meta.url))();
const at = new Date('2026-11-22T12:00:00Z');
const mock = { settings: [], vendors: [{ id: 'v1', status: 'active', lead_days: 7 }], vendorBank: [],
  orders: [{ id: 2, status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', confirm_at: '2026-11-05', placed_at: '2026-11-04T10:00:00Z' }, { id: 3, status: 'قيد الانتظار', confirm: 'غير مؤكد', confirm_at: null, placed_at: '2026-11-22T10:00:00Z' }],
  orderItems: [{ id: 1, order_id: 2, vendor_id: 'v1', removed: false, status: '' }], tickets: [],
  cs: { conversations: [{ seg: 'customers', status: 'مستنية ردنا', waiting_since: '2026-11-22T11:40:00Z' }] }, inv: { inv_lots: [] }, acc: { dokan_withdrawals: [{ status: 'pending' }], acc_expenses: [] }, hr: { requests: [], overtime: [] },
  mkt: { rulesOn: true, aiAgents: [{ id: 'manager', name: 'المدير العام' }, { id: 'stock', name: 'التشغيل الذكي' }, { id: 'cs', name: 'خدمة العملاء الذكية' }, { id: 'accountant', name: 'المحاسب الذكي' }, { id: 'designer', name: 'الديزاينر الذكي', role: 'التصميم' }, { id: 'hr', name: 'الموارد البشرية الذكية' }],
    agentNotes: [], agentNoteReads: [], suggestions: [], adStats: [], posts: [], siteChecks: [] } };
const facts = (ids) => agentFacts(mock, (id) => !ids || ids.includes(id), () => true, at); // a member who reads every page in full
const ctx = (ids) => ({ facts: facts(ids), norm: B.norm, thinks: B.thinks, when: '2:00 م' });
const ask = (agent, text, ids) => A.answer(agent, text, ctx(ids));

test('the facts a chat reads: only the assistants the member sees, each number with its words and the rule that holds', () => {
  const f = facts(['stock', 'cs']); assert.deepEqual(Object.keys(f.agents), ['stock', 'cs']);
  const late = f.agents.stock.metrics.find((m) => m.key === 'orders_late'); assert.equal(late.now, ruleFacts(mock, at).orders_late); assert.equal(late.nowText, '1'); assert.equal(late.rule, 'أوردرات متأخرة — 1 أو أكتر'); assert.ok(late.kw.includes('متاخر'));
  assert.equal(f.agents.cs.metrics.find((m) => m.key === 'cs_waiting').rule, '', 'one waiting is under the limit of three');
});

test('a question about a number of its speciality: the number, the rule that holds and what to do — and when it was read', () => {
  const r = ask('stock', 'كام أوردر متأخر؟'); assert.equal(r.type, 'metric'); assert.equal(r.key, 'orders_late');
  assert.equal(r.text, 'أوردرات متأخرة: 1.\nالقاعدة متحققة: أوردرات متأخرة — 1 أو أكتر.\nراجع سبب التأخير وحدّث العملاء بالميعاد الجديد.\nآخر تحديث: 2:00 م');
  assert.equal(ask('cs', 'فيه محادثات مستنية رد؟').text, 'محادثات مستنية ردنا: 1.\nآخر تحديث: 2:00 م', 'under its limit: the number alone');
  assert.equal(ask('accountant', 'في طلبات سحب؟').key, 'withdraw_pending');
  // task 8: the shipments by their words — the stuck one over the open ones, the courier's two apart, and «متأخرة» of a shipment over an order's
  assert.equal(ask('stock', 'كام شحنة مفتوحة؟').key, 'ship_open'); assert.equal(ask('stock', 'فيه شحنات واقفة؟').key, 'ship_stuck');
  assert.equal(ask('stock', 'فيه شحنات متأخرة؟').key, 'ship_stuck'); assert.equal(ask('stock', 'كام شحنة مستنية المندوب؟').key, 'ship_waiting');
  assert.equal(ask('stock', 'كام شحنة خرجت للتوصيل؟').key, 'ship_out'); assert.equal(ask('stock', 'كام أوردر قيد الشحن؟').key, 'ship_open', '«قيد الشحن» is an order status over every stage on the road — the open shipments, until the owner says otherwise'); assert.equal(ask('stock', 'كام أوردر متأخر؟').key, 'orders_late');
});

test('«إيه الأخبار؟»: the numbers the assistant watches; the general manager says where every assistant stands', () => {
  const s = ask('stock', 'إيه الأخبار النهارده؟'); assert.equal(s.type, 'status'); assert.match(s.text, /^الأرقام اللي براقبها دلوقتي:\n⚠ أوردرات متأخرة: 1\n• أوردرات قابلة للتأخير: 0\n• شحنات مفتوحة للعملاء: 0\n• شحنات مستنية المندوب: 0\n• شحنات خرجت للتوصيل: 0\n• شحنات واقفة أو فيها مشكلة: 0\n• مرتجعات مستنية الفحص: 0\n• أوردرات مفتوحة مستنية تأكيد: 1\nآخر تحديث: 2:00 م$/);
  const m = ask('manager', 'ملخص الوضع'); assert.equal(m.type, 'status');
  assert.ok(m.text.includes('⚠ التشغيل الذكي: أوردرات متأخرة (1)')); assert.ok(m.text.includes('• خدمة العملاء الذكية: تمام')); assert.ok(m.text.includes('⚠ المحاسب الذكي: طلبات سحب مستنية الموافقة (1)'));
});

test('another assistant’s number is handed over: the general manager routes, and a specialist keeps to its lane; one the member does not see is not offered', () => {
  // the owner 26 Dec (the live test, cause 2): the general manager sees every desk, so it says the number itself and keeps the way to its
  // owner under it — «كمّل مع…» — instead of routing the member away from a number it can see
  const r = ask('manager', 'كام أوردر متأخر؟'); assert.deepEqual([r.type, r.key, r.next], ['metric', 'orders_late', 'stock']); assert.match(r.text, /^أوردرات متأخرة: 1\./);
  const r0 = ask('cs', 'كام أوردر متأخر؟'); assert.deepEqual([r0.type, r0.agent, r0.question], ['handoff', 'stock', 'كام أوردر متأخر؟']); assert.ok(r0.text.includes('ده تخصص «التشغيل الذكي»'), 'a specialist still hands over what is not its own');
  assert.equal(ask('manager', 'فيه أوردرات مستنية تأكيد؟').type, 'metric', 'its own number is its own to say');
  assert.deepEqual([ask('cs', 'في طلبات سحب مستنية؟').type, ask('cs', 'في طلبات سحب مستنية؟').agent], ['handoff', 'accountant']);
  assert.equal(ask('cs', 'في طلبات سحب مستنية؟', ['cs', 'stock']), null, 'the accountant is not in this member’s team');
});

test('what is a model’s work or not a question is left alone: a why, writing, an order to make something, an empty text, no facts', () => {
  for (const q of ['ليه الأوردرات بتتأخر؟', 'اكتبلي رد لعميل زعلان من التأخير', 'حلل المحادثات واقترح رد', 'اعمل بوست عن منتج فشل', 'سجّل مصروف 750 كهربا', 'شكرا', ''])
    assert.equal(ask('stock', q), null, q);
  assert.equal(A.answer('stock', 'كام أوردر متأخر؟', { norm: B.norm, thinks: B.thinks }), null); assert.equal(A.answer('nope', 'كام أوردر متأخر؟', ctx()), null);
});

test('a member is told only the numbers of the pages they read in full — seeing the assistant is not enough (0150, the security review)', () => {
  const f = agentFacts(mock, () => true, (perm) => perm === 'orders.view', at);
  assert.deepEqual(f.agents.stock.metrics.map((m) => m.key), ['orders_late', 'orders_risk', 'ship_open', 'ship_waiting', 'ship_out', 'ship_stuck', 'orders_unconfirmed'], 'the warehouse numbers need the warehouse page; the unconfirmed orders and the shipments are the orders page\'s');
  assert.deepEqual(f.agents.manager.metrics.map((m) => m.key), ['orders_unconfirmed'], 'the requests\' counts need the requests page in full');
  assert.deepEqual(f.agents.accountant.metrics, []); assert.ok(f.agents.stock.metrics.every((m) => !('perm' in m)), 'the permission key stays on the server');
  assert.equal(A.answer('accountant', 'كام طلب سحب مستني؟', { facts: f, norm: B.norm, thinks: B.thinks, when: '2:00 م' }), null, 'no number to answer from: the system leaves it');
});

test('a number two desks both watch is said by whichever is asked (the live test, cause 2): the warehouse answers the withdrawals with no «كمّل مع»', () => {
  const f = facts(); const w = f.agents.accountant.metrics.find((m) => m.key === 'withdraw_pending');
  f.agents.stock.metrics = f.agents.stock.metrics.concat([{ ...w }]); // the same number on the warehouse's desk too
  const r = A.answer('stock', 'في طلبات سحب مستنية؟', { facts: f, norm: B.norm, thinks: B.thinks, when: '2:00 م' });
  assert.deepEqual([r.type, r.key, r.next], ['metric', 'withdraw_pending', undefined]);
  assert.match(r.text, /^طلبات سحب مستنية الموافقة: 1\.\n/, 'its own list answers it first: nothing to hand over');
});

test('a number two desks share is handed to the desk that owns it (e2e agent-system — the developer asks about the withdrawals)', () => {
  const f = facts(); const w = f.agents.accountant.metrics.find((m) => m.key === 'withdraw_pending'); assert.equal(w.shared, undefined, 'the owner\'s copy is not marked');
  // the makers' desk is before the accountant in the facts, and says the same number as a shared one
  const agents = {}; for (const [id, v] of Object.entries(f.agents)) { if (id === 'accountant') agents.makers = { name: 'خدمة المبتكرين الذكية', metrics: [{ ...w, shared: true }] }; agents[id] = v; }
  const r = A.answer('dev', 'في طلبات سحب مستنية؟', { facts: { ...f, agents: { ...agents, dev: agents.dev || { name: 'المبرمج الذكي', metrics: [] } } }, norm: B.norm, thinks: B.thinks });
  assert.deepEqual([r.type, r.agent], ['handoff', 'accountant']);
});

test('«كام» is a question about a number, never an action (the live test, cause 5): «كام عميل جديد» must not open «إضافة عميل»', () => {
  for (const q of ['كام عميل جديد الشهر ده؟', 'كام قطعة في المخزن', 'عدد المبتكرين', 'قد إيه أوردر متأخر', 'how many late orders'])
    assert.equal(A.isCount(q, B.norm), true, q);
  for (const q of ['ضيف عميل جديد', 'اعمل تقرير الشهر', 'غيّر حالة أوردر 184458', 'امسح مبتكر', 'سجّل مصروف 750 كهربا', 'إيه الأخبار؟', ''])
    assert.equal(A.isCount(q, B.norm), false, q);
});

test('a question about what a word means is not turned into a count (the live test, question 10): «إيه الفرق بين قابل للتأخير ومتأخر؟»', () => {
  for (const q of ['إيه الفرق بين قابل للتأخير ومتأخر؟', 'يعني إيه قابل للتأخير؟', 'اشرحلي الأوردرات المتأخرة', 'what is a late order?'])
    assert.equal(ask('manager', q), null, q);
  assert.equal(ask('stock', 'إيه الفرق بين قابل للتأخير ومتأخر؟'), null, 'the specialist does not count it either');
});

// the live test 26 Dec, causes 3 and 4: the period a question names and the money it asks for — the page reads that number on demand
test('periodOf / moneyAsk: the period the question names, and the money it asks for (nothing is read here)', () => {
  const T = '2026-12-26';
  assert.deepEqual(A.periodOf('مبيعات الشهر ده كام؟', B.norm, T), { from: '2026-12-01', to: T, label: 'الشهر ده' });
  assert.deepEqual(A.periodOf('صرف الإعلانات امبارح كام؟', B.norm, T), { from: '2026-12-25', to: '2026-12-25', label: 'امبارح' });
  assert.deepEqual(A.periodOf('مصروفات الشهر اللي فات', B.norm, T), { from: '2026-11-01', to: '2026-11-30', label: 'الشهر اللي فات' });
  assert.deepEqual(A.periodOf('كام أوردر جه آخر ٧ أيام؟', B.norm, T), { from: '2026-12-20', to: T, label: 'آخر 7 يوم' });
  assert.equal(A.periodOf('كام أوردر متأخر؟', B.norm, T), null, 'no period said: the tick\'s own number answers');
  assert.equal(A.periodOf('مبيعات الشهر ده', B.norm, ''), null, 'no today to count from');
  assert.equal(A.moneyAsk('مبيعات الشهر ده كام؟', B.norm), 'sales');
  assert.equal(A.moneyAsk('مصروفات الشهر ده كام؟', B.norm), 'expenses');
  assert.equal(A.moneyAsk('صافي الشهر ده كام؟', B.norm), 'net');
  assert.equal(A.moneyAsk('صرف الإعلانات امبارح كام؟', B.norm), 'ads_spend');
  assert.equal(A.moneyAsk('حصة إبتكر من المبيعات كام؟', B.norm), 'share', 'the share wins over the sales it is taken from');
  assert.equal(A.moneyAsk('مصروفات الإعلانات الشهر ده كام؟', B.norm), 'ads_spend', 'the ads\' own spend, not every expense');
  assert.equal(A.moneyAsk('كام أوردر اتلغى الشهر ده؟', B.norm), 'orders_cancelled', 'a count a period changes, not money');
  assert.equal(A.moneyAsk('رصيد حساب البنك كام؟', B.norm), 'bank_balance');
  assert.equal(A.moneyAsk('رصيد Art Craft كام؟', B.norm), '', 'a maker\'s own balance is not an account of ours — the account has to be said');
  assert.equal(A.balanceAccount('رصيد حساب البنك كام؟', B.norm), 'حساب البنك');
  assert.equal(A.balanceAccount('رصيد حساب بوسطة كام؟', B.norm), 'حساب بوسطة');
  assert.equal(A.balanceAccount('رصيد Art Craft كام؟', B.norm), null, 'no account said, no account to read');
  // the six HR questions (the live test 26 Dec, الموارد 1 · 3 · 4 · 6 · 7 · 9): each names its own read of 0312
  assert.deepEqual(A.hrAsk('مين في الدوام النهارده؟', B.norm), { metric: 'on_duty' });
  assert.deepEqual(A.hrAsk('مين انصرافه ناقص؟', B.norm), { metric: 'missing_out' });
  assert.deepEqual(A.hrAsk('كشف المرتبات الشهر ده', B.norm), { metric: 'payroll' });
  assert.deepEqual(A.hrAsk('ساعات الإضافي كام؟', B.norm), { metric: 'ot_hours' });
  assert.deepEqual(A.hrAsk('مين أعلى تقييم؟', B.norm), { metric: 'top_score' });
  assert.deepEqual(A.hrAsk('رصيد إجازاتي كام؟', B.norm), { metric: 'leave_left' });
  assert.equal(A.hrAsk('مبيعات الشهر ده كام؟', B.norm), null, 'not an HR question');
  // the makers' ledger (the live test 26 Dec, المبتكرين 2 · 9 · المحاسب 7): a named maker, or all of them
  const MAKERS = ['Art Craft', 'النور', 'نو'];
  assert.deepEqual(A.makerBalanceAsk('رصيد Art Craft كام؟', B.norm, MAKERS), { name: 'Art Craft' });
  assert.deepEqual(A.makerBalanceAsk('المستحق للمبتكرين كلهم كام؟', B.norm, MAKERS), { all: true });
  assert.deepEqual(A.makerBalanceAsk('كام مستحقات المبتكرين؟', B.norm, MAKERS), { all: true });
  assert.equal(A.makerBalanceAsk('رصيد حساب البنك كام؟', B.norm, MAKERS), null, 'an account of ours is not a maker');
  // one order by its number (the live test 26 Dec, المدير 5 · التشغيل 5)
  assert.deepEqual(A.orderAsk('أوردر 184458 حالته إيه؟', B.norm), { id: '184458', what: 'state' });
  assert.deepEqual(A.orderAsk('أوردر 184458 اتشحن ولا لأ؟', B.norm), { id: '184458', what: 'ship' });
  assert.deepEqual(A.orderAsk('IB-184458 حالته ايه؟', B.norm), { id: '184458', what: 'state' }, 'the number as the page writes it');
  assert.equal(A.orderAsk('كام أوردر الشهر ده؟', B.norm), null, 'a count is not one order');
  assert.equal(A.orderAsk('أوردر 184458', B.norm), null, 'a number with no question about the order is not answered from the rows');
  assert.equal(A.makerBalanceAsk('رصيد إجازاتي كام؟', B.norm, MAKERS), null, 'leave is not a maker\'s balance');
  assert.equal(A.makerBalanceAsk('رصيد نوفمبر كام؟', B.norm, MAKERS), null, 'a two-letter name never matches inside a word');
  assert.equal(A.hrAsk('عايز اعدل التقييم', B.norm), null, 'an action on the same words is not a number');
  assert.equal(A.balanceAccount('رصيد أوبريشن كام؟', B.norm), 'أوبريشن', 'the fifth account');
  assert.equal(A.moneyAsk('كام أوردر متأخر؟', B.norm), '', 'not money');
  assert.equal(A.moneyAsk('صرف المبتكرين الشهر ده', B.norm), '', 'a payout is not the ads\' spend');
});

// the live test 26 Dec, questions المدير 6 · التشغيل 7 · المبتكرين 4: a named maker or «who» — answered from the orders page's late list
test('lateMakerAsk: the maker said in the question, or «who» — and nothing when the question is not about being late', () => {
  const names = ['Art Craft', 'Alaa Anas', 'نور'];
  assert.deepEqual(A.lateMakerAsk('الأوردرات المتأخرة عند Art Craft كام؟', B.norm, names), { name: 'Art Craft' });
  assert.deepEqual(A.lateMakerAsk('المتأخرة عند art craft', B.norm, names), { name: 'Art Craft' }, 'the name is read whatever its case');
  assert.deepEqual(A.lateMakerAsk('مين المبتكرين اللي عندهم تأخير؟', B.norm, names), { list: true });
  assert.deepEqual(A.lateMakerAsk('مين أكتر مبتكر عنده أوردرات متأخرة؟', B.norm, names), { list: true });
  assert.equal(A.lateMakerAsk('كام أوردر متأخر؟', B.norm, names), null, 'no maker and no «who»: the company-wide number');
  assert.equal(A.lateMakerAsk('رصيد Art Craft كام؟', B.norm, names), null, 'a balance is not a delay');
  assert.equal(A.lateMakerAsk('الأوردرات المتأخرة عند سامي', B.norm, names), null, 'a maker the late list does not hold is not guessed at — the question goes on');
});
