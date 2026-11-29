// «املا البيانات دي من اللينك ده» (app/js/pages/request-ask.js — docs/superpowers/plans/2026-11-28-ask-popups.md, phase B, Safwat 28 Nov):
// an add / edit / delete in a few words is a popup of the request's kind and its element; every pick has its way in the system — the
// chat's steps, the system's own popup, or its page behind a link.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const RQ = loadUmd(new URL('../../app/js/pages/request-ask.js', import.meta.url));

test('detect / preOf: the kind and the element said; a read, a report or a long ask is not one', () => {
  for (const t of ['عايز أضيف حاجة', 'عايز أعدّل', 'امسح', 'امسح مبتكر', 'عدّل قسم', 'ضيف موظف']) assert.equal(RQ.detect(t), true, t);
  for (const t of ['كام أوردر متأخر', 'عايز تقرير', 'إيه الأخبار', '', 'عايز أضيف منتج جديد للمبتكر اللي كلمني امبارح وقالي هيبعت الصور بكرة الصبح']) assert.equal(RQ.detect(t), false, t);
  assert.deepEqual(RQ.preOf('امسح مبتكر'), { verb: 'delete', element: 'maker' });
  assert.deepEqual(RQ.preOf('عدّل أوردر فرعي'), { verb: 'edit', element: 'sub' });
  assert.deepEqual(RQ.preOf('عايز أضيف حاجة'), { verb: 'add', element: '' });
  // both said = runs with no popup; a money add asks its kind first
  assert.equal(RQ.complete(RQ.preOf('ضيف منتجات')), true); assert.equal(RQ.complete(RQ.preOf('عايز أعدّل')), false);
  assert.equal(RQ.complete({ verb: 'add', element: 'money' }), false); assert.equal(RQ.complete({ verb: 'add', element: 'money', sub: 'expense' }), true);
});

test('route: every kind × element has its way — the steps where they exist, else the system popup or the page', () => {
  for (const [v] of RQ.VERBS) for (const [e] of RQ.ELEMENTS) assert.ok(RQ.route({ verb: v, element: e }), v + '.' + e);
  assert.deepEqual(RQ.route({ verb: 'edit', element: 'product' }), { flow: 'productEdit' });
  assert.deepEqual(RQ.route({ verb: 'delete', element: 'product' }), { flow: 'trash' });
  assert.deepEqual(RQ.route({ verb: 'add', element: 'money', sub: 'makerMove' }), { flow: 'makerMove' });
  assert.deepEqual(RQ.route({ verb: 'add', element: 'money', sub: 'expense' }), { flow: 'expense' });
  assert.deepEqual(RQ.route({ verb: 'add', element: 'member' }), { form: 'member_add', values: {} });
  assert.equal(RQ.route({ verb: 'delete', element: 'category' }).page.hash, 'products-cats');
  assert.equal(RQ.summary({ verb: 'add', element: 'money', sub: 'makerMove' }), 'طلب: إضافة رقم مالي — حركة على حساب مبتكر');
});

test('detect: an ask with details of its own («زي الشهر اللي فات», a name) goes its old way — the bare ask only', () => {
  for (const t of ['عايز أسجل مصروف الكهربا زي الشهر اللي فات', 'ضيف منتج للمبتكر أنتيكيانو بسعر 500']) assert.equal(RQ.detect(t), false, t);
  for (const t of ['عايز أضيف منتجات', 'محتاج أمسح أوردر فرعي', 'ممكن أعدّل موظف']) assert.equal(RQ.detect(t), true, t);
});

// «إجراءات ذكية» (docs/superpowers/plans/2026-11-28-smart-actions.md — «ونضيف كل العناصر»): the customer, the HR request, the hub's
// piece and the brand have their ways too; an HR add asks which request first; the short name for the menu
test('the new elements: the customer\'s popup, the HR request by its kind, the hub\'s and the brand\'s pages', () => {
  assert.deepEqual(RQ.route({ verb: 'add', element: 'customer' }), { form: 'customer_add', values: {} });
  assert.deepEqual(RQ.route({ verb: 'add', element: 'hr', sub: 'advance' }), { form: 'hr_advance', values: {} });
  assert.deepEqual(RQ.route({ verb: 'add', element: 'hr', sub: 'remote' }), { form: 'hr_remote', values: {} });
  assert.deepEqual(RQ.route({ verb: 'add', element: 'hr', sub: 'leave' }), { form: 'hr_leave', values: {} });
  assert.equal(RQ.route({ verb: 'delete', element: 'hr' }).page.hash, 'profile-requests-mine');
  assert.equal(RQ.route({ verb: 'add', element: 'lot' }).page.hash, 'inventory');
  assert.equal(RQ.route({ verb: 'edit', element: 'brand' }).page.hash, 'makers');
  assert.equal(RQ.complete({ verb: 'add', element: 'hr' }), false); assert.equal(RQ.complete({ verb: 'add', element: 'hr', sub: 'leave' }), true);
  assert.equal(RQ.complete({ verb: 'delete', element: 'hr' }), true);
  assert.equal(RQ.check({ verb: 'add', element: 'hr', sub: '' }), 'اختار نوع الطلب'); assert.equal(RQ.check({ verb: 'add', element: 'money', sub: '' }), 'اختار نوع الحركة');
  assert.equal(RQ.check({ verb: '', element: '', sub: '' }), 'اختار نوع الطلب'); assert.equal(RQ.check({ verb: 'edit', element: '', sub: '' }), 'اختار العنصر');
  assert.equal(RQ.label({ verb: 'add', element: 'money', sub: 'expense' }), 'إضافة مصروف');
  assert.equal(RQ.label({ verb: 'add', element: 'hr', sub: 'leave' }), 'إضافة طلب إجازة');
  assert.equal(RQ.label({ verb: 'edit', element: 'customer' }), 'تعديل عميل');
  assert.deepEqual(RQ.preOf('ضيف عميل'), { verb: 'add', element: 'customer' });
  assert.deepEqual(RQ.preOf('عدّل البراند'), { verb: 'edit', element: 'brand' });
  assert.deepEqual(RQ.preOf('امسح قطعة في المخزن'), { verb: 'delete', element: 'lot' });
  assert.equal(RQ.detect('امسح قطعة في المخزن'), true);
});

test('the settings (2026-11-29-settings-chat.md): «ربط منصة» · «دور وصلاحيات» · «تنبيه» — each its steps in the chat', () => {
  const r = (verb, element) => RQ.route({ verb, element });
  assert.deepEqual(r('add', 'integration'), { flow: 'integrationAdd' }); assert.deepEqual(r('edit', 'integration'), { flow: 'integration' }); assert.deepEqual(r('delete', 'integration'), { flow: 'integrationOff' });
  assert.deepEqual(r('add', 'role'), { flow: 'roleAdd' }); assert.deepEqual(r('edit', 'role'), { flow: 'access' }); assert.deepEqual(r('delete', 'role'), { flow: 'roleDelete' });
  assert.deepEqual(r('add', 'alert'), { flow: 'alertAdd' }); assert.deepEqual(r('edit', 'alert'), { flow: 'alertEdit' }); assert.deepEqual(r('delete', 'alert'), { flow: 'alertDelete' });
  assert.equal(RQ.label({ verb: 'edit', element: 'integration' }), 'تعديل ربط منصة');
  assert.deepEqual(RQ.preOf('عايز أعدل تنبيه'), { verb: 'edit', element: 'alert' }); // not «قسم» (an alert's section)
  assert.deepEqual(RQ.preOf('امسح دور'), { verb: 'delete', element: 'role' });
  assert.deepEqual(RQ.preOf('عدّل صلاحيات عضو'), { verb: 'edit', element: 'role' }); // a member's access is the settings', not his data
  assert.deepEqual(RQ.preOf('ضيف موظف'), { verb: 'add', element: 'member' }); // a member himself stays the HR's
});

test('phase 2 (2026-11-29-settings-chat.md): «قايمة وحالة» · «إعدادات الذكاء الاصطناعي» · «إجراء سريع» — each its steps in the chat', () => {
  const r = (verb, element) => RQ.route({ verb, element });
  assert.deepEqual(r('add', 'list'), { flow: 'listAdd' }); assert.deepEqual(r('edit', 'list'), { flow: 'list' }); assert.deepEqual(r('delete', 'list'), { flow: 'listDelete' });
  assert.deepEqual(r('add', 'ai'), { flow: 'aiAdd' }); assert.deepEqual(r('edit', 'ai'), { flow: 'ai' }); assert.deepEqual(r('delete', 'ai'), { flow: 'aiDelete' });
  assert.deepEqual(r('add', 'quick'), { flow: 'quickAdd' }); assert.deepEqual(r('edit', 'quick'), { flow: 'quick' }); assert.deepEqual(r('delete', 'quick'), { flow: 'quickDelete' });
  assert.equal(RQ.label({ verb: 'add', element: 'quick' }), 'إضافة إجراء سريع');
  assert.deepEqual(RQ.preOf('ضيف حالات الأوردر'), { verb: 'add', element: 'list' }); // a list, not an order
  assert.deepEqual(RQ.preOf('امسح قاعدة للمساعد'), { verb: 'delete', element: 'ai' });
  assert.deepEqual(RQ.preOf('عدل الاجراء السريع'), { verb: 'edit', element: 'quick' });
  assert.deepEqual(RQ.preOf('عدل الاوردر'), { verb: 'edit', element: 'order' }); // an order stays one
});

test('phase 3 (2026-11-29-settings-chat.md decision 13): «إعداد» — the rest of the settings, its section the first step', () => {
  const r = (verb, element) => RQ.route({ verb, element });
  assert.deepEqual(r('add', 'setting'), { flow: 'settingAdd' }); assert.deepEqual(r('edit', 'setting'), { flow: 'setting' }); assert.deepEqual(r('delete', 'setting'), { flow: 'settingDelete' });
  assert.equal(RQ.label({ verb: 'edit', element: 'setting' }), 'تعديل إعداد');
  assert.deepEqual(RQ.preOf('ضيف قاعدة عربون'), { verb: 'add', element: 'setting' }); // a deposit rule, not the AI's «قاعدة»
  assert.deepEqual(RQ.preOf('امسح عطلة'), { verb: 'delete', element: 'setting' });
  assert.deepEqual(RQ.preOf('غير يوم الصرف'), { verb: 'edit', element: 'setting' });
  assert.deepEqual(RQ.preOf('امسح قاعدة للمساعد'), { verb: 'delete', element: 'ai' }); // the AI's stays its own
});
