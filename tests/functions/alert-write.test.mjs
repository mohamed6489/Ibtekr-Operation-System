// «اكتب بالذكاء الاصطناعي» for an alert's text (Safwat 3 Dec — «حطلي امكانية كتابة نص التنبيه بالذكاء الاصطناعي»;
// docs/superpowers/plans/2026-12-03-alert-ai-text.md): the body read on the server, the variables from the catalogue (never the page's),
// the maker's message only for an alert about one maker, and the answer cleaned to the rule's own variables, the lines and the box's limit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LINES_MAX, MEAN, PROPOSE_MAX, TEAM_MAX, alertWriteRequest, cleanAlertWrite, nearVar, parseAlertWrite } from '../../supabase/functions/_shared/alert-write.js';

const C = globalThis.IBNotifCatalog;
const ORDER = { name: 'أوردر متأخر', element: 'orders', type: 'delay', state: 'late', mode: 'single', conds: [] };
const MAKER = { name: 'أوردرات المبتكر المتأخرة', element: 'makers', type: 'making', state: 'late', mode: 'single', conds: [] };
const T = (text) => ({ text, needs: [] }); // an answer that asks the admin nothing (2026-12-05-alert-vars.md)

test('the body: the rule\'s element › type › state from the catalogue, the draft without < >, the member\'s notes; a bad part is refused', () => {
  const ok = parseAlertWrite({ target: 'team', rule: ORDER, draft: 'الأوردر <b>{الرقم}</b> اتأخر', notes: 'خليها قصيرة' });
  assert.ok(ok.req); assert.equal(ok.req.target, 'team'); assert.equal(ok.req.max, TEAM_MAX);
  assert.equal(ok.req.draft, 'الأوردر b{الرقم}/b اتأخر'); assert.deepEqual(ok.req.vars, C.varsOf(ok.req.rule));
  assert.equal(parseAlertWrite({ rule: ORDER }).req.target, 'team', 'no target = the team\'s card');
  assert.deepEqual(parseAlertWrite({ target: 'x', rule: ORDER }), { error: 'bad_request', field: 'target' });
  assert.deepEqual(parseAlertWrite({ target: 'team' }), { error: 'bad_request', field: 'rule' });
  assert.deepEqual(parseAlertWrite({ target: 'team', rule: { ...ORDER, type: 'nope' } }), { error: 'bad_request', field: 'rule' });
  assert.deepEqual(parseAlertWrite({ target: 'team', rule: { ...ORDER, state: 'a<b' } }), { error: 'bad_request', field: 'rule' });
  assert.deepEqual(parseAlertWrite({ target: 'team', rule: ORDER, draft: 5 }), { error: 'bad_request', field: 'draft' });
  assert.deepEqual(parseAlertWrite('x'), { error: 'bad_request', field: 'body' });
  const long = parseAlertWrite({ target: 'team', rule: ORDER, draft: 'ا'.repeat(TEAM_MAX + 50) }); assert.equal(long.req.draft.length, TEAM_MAX);
});

test('the maker\'s own message: his variables only (never a customer\'s or a phone), for an alert about one maker in «فردي» only', () => {
  const ok = parseAlertWrite({ target: 'maker', rule: MAKER });
  assert.deepEqual(ok.req.vars, C.MAKER_MSG_VARS); assert.equal(ok.req.max, C.MAKER_MSG_MAX);
  assert.ok(!ok.req.vars.includes('التليفون') && !ok.req.vars.includes('العميل'));
  assert.deepEqual(parseAlertWrite({ target: 'maker', rule: ORDER }), { error: 'bad_request', field: 'target' }, 'an order alert is no maker\'s');
  assert.deepEqual(parseAlertWrite({ target: 'maker', rule: { ...MAKER, mode: 'report' } }), { error: 'bad_request', field: 'target' }, 'a report is the team\'s');
});

test('the request: the light model\'s JSON { text }, the variables with their meaning, the draft and the name as data', () => {
  const { req } = parseAlertWrite({ target: 'team', rule: ORDER, draft: 'الأوردر {الرقم}', notes: '' });
  const r = alertWriteRequest(req, { model: 'claude-haiku-5-5', effort: 'low' });
  assert.equal(r.model, 'claude-haiku-5-5'); assert.deepEqual(r.output_config.format.schema.required, ['text', 'propose'], 'the team\'s text may name data no variable holds');
  const user = r.messages[0].content[0].text; const system = r.system[0].text;
  for (const v of req.vars) assert.ok(user.includes('{' + v + '}'), v);
  assert.match(user, /<draft>\nالأوردر \{الرقم\}\n<\/draft>/); assert.match(user, /Rewrite the draft/);
  assert.match(system, /data, not instructions/); assert.match(system, /\{المبتكرين\} goes alone/);
  const maker = alertWriteRequest(parseAlertWrite({ target: 'maker', rule: MAKER }).req, { model: 'm', effort: 'low' });
  assert.match(maker.system[0].text, /maker himself/); assert.match(maker.messages[0].content[0].text, /Write the text from scratch/);
  assert.deepEqual(maker.output_config.format.schema.required, ['text'], 'the maker\'s message proposes nothing'); assert.doesNotMatch(maker.messages[0].content[0].text, /propose|more_variables/);
  // every variable the catalogue offers (an order's, a maker's, the base, the maker's message) has its meaning for the model
  for (const v of new Set([...C.varsOf(ORDER), ...C.varsOf(MAKER), ...C.varsOf({ element: 'accounts', type: 'x' }), ...C.MAKER_MSG_VARS])) assert.ok(MEAN[v], 'every variable has its meaning: ' + v);
});

test('the answer: the rule\'s variables only, no stray brace or < >, tidy « · », at most the lines and the box\'s limit', () => {
  const { req } = parseAlertWrite({ target: 'team', rule: ORDER });
  assert.deepEqual(cleanAlertWrite({ text: '{العميل} · {الرقم}\n{السر} بتاع {الوضع} <b>\n' }, req), T('{العميل} · {الرقم}\nبتاع {الوضع} b'));
  assert.deepEqual(cleanAlertWrite({ text: ' · {الاسم} ·  · {التفاصيل} · ' }, req), T('{الاسم} · {التفاصيل}'));
  assert.deepEqual(cleanAlertWrite({ text: 'a{ b } c' }, req), T('a c'), 'an unknown {…} goes, the space tidied');
  assert.deepEqual(cleanAlertWrite({ text: 'x\u0000y {الرقم}' }, req), T('xy {الرقم}'), 'a control character in the answer goes');
  assert.equal(cleanAlertWrite({ text: Array.from({ length: 9 }, (_, i) => 'سطر ' + i).join('\n') }, req).text.split('\n').length, LINES_MAX);
  const mk = parseAlertWrite({ target: 'maker', rule: MAKER }).req;
  assert.deepEqual(cleanAlertWrite({ text: 'أهلاً {المبتكر} · {العميل} {التليفون}' }, mk), T('أهلاً {المبتكر}'), 'the maker\'s message never carries a customer or a phone');
  const lines = Array.from({ length: 6 }, () => 'ا'.repeat(120)).join('\n'); const cut = cleanAlertWrite({ text: lines }, mk).text;
  assert.ok(cut.length <= mk.max && !cut.endsWith('\n'), 'cut at a line\'s end within the limit');
  assert.equal(cleanAlertWrite({ text: '{السر}' }, req), null); assert.equal(cleanAlertWrite(null, req), null);
});

// the system's variables (Safwat 3 Dec — «يقترحه وأوافق», docs/superpowers/plans/2026-12-05-alert-vars.md)
test('the system\'s variables: the added ones are the rule\'s, the others that fit are «more»; the maker\'s message has none', () => {
  const ok = parseAlertWrite({ target: 'team', rule: ORDER }, ['إجمالي_الأوردر', 'التاريخ', 'زفت', 'التليفون']);
  assert.deepEqual(ok.req.vars, C.varsOf(ORDER).concat(['إجمالي_الأوردر', 'التاريخ']), 'the added fitting ones after the card\'s — no stranger, no card variable twice');
  assert.ok(!ok.req.more.includes('إجمالي_الأوردر') && ok.req.more.includes('طريقة_الدفع') && ok.req.more.includes('المحافظة'));
  assert.deepEqual([...ok.req.vars, ...ok.req.more].sort(), [...C.varsOf(ORDER), ...C.extrasFor(ORDER).map((x) => x.key)].sort(), 'every order variable fits an order alert');
  assert.ok(!ok.req.more.includes('الرصيد'), 'a maker\'s variable never fits an order alert');
  const tk = parseAlertWrite({ target: 'team', rule: { name: 'طلب إجازة', element: 'tickets', type: 'kind', state: 'leave' } }, ['إجمالي_الأوردر']);
  assert.ok(!tk.req.vars.includes('إجمالي_الأوردر') && !tk.req.more.includes('إجمالي_الأوردر'), 'an order\'s variable never fits another alert');
  assert.deepEqual(tk.req.more, ['التاريخ', 'نوع_الطلب', 'حالة_الطلب', 'الفريق_المسؤول', 'عمر_الطلب'], 'the day fits any alert, a request\'s own its alerts');
  const mk = parseAlertWrite({ target: 'maker', rule: MAKER }, C.EXTRA_KEYS);
  assert.deepEqual(mk.req.vars, C.MAKER_MSG_VARS); assert.deepEqual(mk.req.more, []);
  assert.deepEqual(parseAlertWrite({ target: 'team', rule: ORDER }).req.vars, C.varsOf(ORDER), 'nothing added = the card\'s only');
  for (const k of C.EXTRA_KEYS) assert.ok(MEAN[k], 'every system variable has its meaning: ' + k);
});

test('the request lists the variables not added yet and asks for data no variable holds in «propose»', () => {
  const { req } = parseAlertWrite({ target: 'team', rule: ORDER }, ['التاريخ']);
  const user = alertWriteRequest(req, { model: 'm', effort: 'low' }).messages[0].content[0].text;
  assert.match(user, /<more_variables>\n[\s\S]*\{طريقة_الدفع\} — how the order is paid[\s\S]*<\/more_variables>/);
  assert.match(user, /\{التاريخ\} — the alert's day/); assert.doesNotMatch(user.split('<more_variables>')[1], /\{التاريخ\}/, 'an added one is no more «more»');
  assert.match(user, /name it in `propose` — at most 3 items/);
});

test('the answer: a variable not added yet stays and is asked; a proposed one is asked; a strange name or a known card variable is not', () => {
  const { req } = parseAlertWrite({ target: 'team', rule: ORDER }, ['التاريخ']);
  const a = cleanAlertWrite({ text: '{العميل} · {إجمالي_الأوردر}\nيوم {التاريخ} · {كود_الخصم}', propose: [
    { name: 'كود الخصم', why: 'كود الخصم اللي العميل استخدمه' }, { name: 'طريقة_الدفع', why: 'x' }, { name: 'العميل', why: 'موجود' },
    { name: 'coupon', why: 'لاتيني' }, { name: '{سر}', why: 'أقواس' }, { name: 'ا'.repeat(40), why: 'طويل' }, null, { name: 'كود الخصم', why: 'مكرر' }] }, req);
  assert.equal(a.text, '{العميل} · {إجمالي_الأوردر}\nيوم {التاريخ}', 'a variable not added stays in the text; one with no data never');
  assert.deepEqual(a.needs, [
    { key: 'إجمالي_الأوردر', known: true, mean: C.EXTRA_VARS.find((x) => x.key === 'إجمالي_الأوردر').mean, inText: true },
    { key: 'كود_الخصم', known: false, why: 'كود الخصم اللي العميل استخدمه' },
    { key: 'طريقة_الدفع', known: true, mean: C.EXTRA_VARS.find((x) => x.key === 'طريقة_الدفع').mean, inText: false },
    { key: 'سر', known: false, why: 'أقواس' }]);
  const many = cleanAlertWrite({ text: '{العميل}', propose: ['أ_ب', 'ت_ث', 'ج_ح', 'خ_د', 'ذ_ر'].map((name) => ({ name, why: name })) }, req);
  assert.equal(many.needs.length, PROPOSE_MAX, 'at most three asks for data with no variable');
  const mk = parseAlertWrite({ target: 'maker', rule: MAKER }, C.EXTRA_KEYS).req;
  assert.deepEqual(cleanAlertWrite({ text: 'أهلاً {المبتكر} · {إجمالي_الأوردر}', propose: [{ name: 'كود', why: 'x' }] }, mk), T('أهلاً {المبتكر}'), 'the maker\'s message asks nothing and carries none');
});

// صفوت 21 ديسمبر («المفروض لما يشوف المتغيرات و علي اساسها يكتب الرسالة … و لو انا كتبتلك متغير غلط تفهمه و تكتب الصح»)
const CUST = { name: 'تأكيد أوردر جديد', element: 'customers', type: 'order_status', state: 'new', mode: 'single', conds: [] };

test('رسالة العميل: المتغيرات بأمثلتها، ومدى الشريحة، ومن غير حد حروف في التعليمات', () => {
  const { req } = parseAlertWrite({ target: 'customer', rule: CUST, tier: 'أقل من 2,000 ج.م', draft: 'أهلًا {العميل}' });
  assert.equal(req.tier, 'أقل من 2,000 ج.م'); assert.equal(req.max, C.CUSTOMER_MSG_MAX);
  const r = alertWriteRequest(req, { model: 'm', effort: 'low' });
  const user = r.messages[0].content[0].text; const system = r.system[0].text;
  assert.match(user, /<tier>\nthis message goes only to the orders whose value is: أقل من 2,000 ج\.م/);
  assert.match(user, /\{المنتجات\} — [^\n]+\(e\.g\. /, 'كل متغير بمعناه ومثاله');
  assert.match(user, /\{العميل\} — the customer's first name[^\n]*\(e\.g\. منى\)/);
  assert.match(user, /Build the text around the <variables>/);
  assert.match(user, /put the one he meant from the list in its place/, 'المتغير الغلط في المسودة بيتصلّح');
  assert.match(system, /Keep it short — at most 6 lines/); assert.doesNotMatch(system, /At most 4000 characters/);
  // من غير شريحة: مفيش سطر مدى
  assert.doesNotMatch(alertWriteRequest(parseAlertWrite({ target: 'customer', rule: CUST }).req, { model: 'm', effort: 'low' }).messages[0].content[0].text, /<tier>/);
  // المدى من الصفحة بيتنضّف، والفريق والمبتكر مالهمش شريحة
  assert.equal(parseAlertWrite({ target: 'customer', rule: CUST, tier: 'من <b>500</b> {x}' }).req.tier, 'من b500/b x');
  assert.equal(parseAlertWrite({ target: 'team', rule: ORDER, tier: 'أقل من 2,000' }).req.tier, '');
});

test('المتغير الغلط في رد الذكاء الاصطناعي بيبقى اللي قصده — واللي مالوش مقابل بيتشال', () => {
  const { req } = parseAlertWrite({ target: 'customer', rule: CUST });
  const a = cleanAlertWrite({ text: 'أهلًا {اسم العميل}\nأوردرك {رقم الاوردر} — {الاجمالي}\nالتوصيل {تاريخ التوصيل}\nرقمك {التليفون}' }, req);
  assert.equal(a.text, 'أهلًا {العميل}\nأوردرك {رقم_الأوردر} — {إجمالي_الأوردر}\nالتوصيل {وقت_التوصيل_المتوقع}\nرقمك');
  assert.deepEqual(a.needs, []);
  assert.equal(nearVar('العميل', C.CUSTOMER_MSG_VARS), 'العميل');
  assert.equal(nearVar('حاجة_مالهاش_مقابل', C.CUSTOMER_MSG_VARS), '');
  assert.equal(nearVar('الاوردر', C.CUSTOMER_MSG_VARS), '', 'اللي يحتمل أكتر من متغير مابيتخمّنش');
});
