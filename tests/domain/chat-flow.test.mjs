// «خطوات الاختيارات» (app/js/pages/chat-flow.js — chat-flows phase 4, Safwat 25 Nov): an add / edit / delete the system knows, asked
// without what its popup needs, becomes that popup's questions in the chat; an ask that already carries it is left to the system's
// engine (it opens the popup as before); the last step names the system's own popup, filled — nothing is written from the chat.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const F = loadUmd(new URL('../../app/js/pages/chat-flow.js', import.meta.url));
const KINDS = ['المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات'];
const d = (t) => F.detect(t, { kinds: KINDS });

test('detect: an add / edit / delete without what its popup needs is a flow, with what was said already answered', () => {
  assert.deepEqual(d('ضيف مصروف'), { id: 'expense', pre: { direction: 'withdraw' } });
  assert.deepEqual(d('عايز أضيف مصروف'), { id: 'expense', pre: { direction: 'withdraw' } });
  assert.deepEqual(d('ضيف مصروف اعلانات'), { id: 'expense', pre: { direction: 'withdraw', category: 'الإعلانات' } }); // a kind said, with or without «ال»
  assert.deepEqual(d('ضيف إيداع مصروف'), { id: 'expense', pre: { direction: 'deposit' } });
  assert.deepEqual(d('اعمل بوست جديد'), { id: 'post', pre: { kind: 'post' } });
  assert.deepEqual(d('اعمل كاروسيل عن الخصم'), { id: 'post', pre: { kind: 'carousel', idea: 'الخصم' } });
  assert.deepEqual(d('عايز ريل'), { id: 'post', pre: { kind: 'video' } });
  assert.deepEqual(d('افتح طلب'), { id: 'request', pre: {} });
  assert.deepEqual(d('عايز أفتح طلب لعميل'), { id: 'request', pre: { type: 'customer' } });
  assert.deepEqual(d('ضيف مبتكر'), { id: 'maker', pre: {} });
  assert.deepEqual(d('عايز أضيف مبتكر جديد'), { id: 'maker', pre: {} });
  assert.deepEqual(d('عدل الاوردر 1234'), { id: 'order', pre: { order: '1234' } });
  assert.deepEqual(d('اكد الاوردر 1234'), { id: 'order', pre: { order: '1234', what: 'confirm' } });
  assert.deepEqual(d('امسح منتج'), { id: 'trash', pre: {} });
  assert.deepEqual(d('احذف منتج كرسي خشب'), { id: 'trash', pre: { q: 'كرسي خشب' } });
  assert.deepEqual(d('امسح منتج Macrame Curtain'), { id: 'trash', pre: { q: 'Macrame Curtain' } }); // the name as it was written
  assert.deepEqual(d('ضيف مصروف صيانة التكييف'), { id: 'expense', pre: { direction: 'withdraw', details: 'صيانة التكييف' } }); // a few words = what it was for
  assert.deepEqual(d('ضيف مصروف للمبتكر'), { id: 'expense', pre: { direction: 'withdraw' } });
  assert.deepEqual(d('افتح طلب عاجل لعميل'), { id: 'request', pre: { type: 'customer', priority: 'urgent' } });
  assert.deepEqual(d('اعمل بوست عن الخصم الجديد على الكراسي'), { id: 'post', pre: { kind: 'post', idea: 'الخصم الجديد على الكراسي' } });
  // part 2 (26 Nov): a maker's money — «عربون / مواصلات» off his net, «إيداع / تصحيح» on it; a number said is answered too
  assert.deepEqual(d('عربون للمبتكر'), { id: 'makerMove', pre: { direction: 'withdraw', type: 'عربون' } });
  assert.deepEqual(d('ضيف مواصلات لمبتكر'), { id: 'makerMove', pre: { direction: 'withdraw', type: 'مواصلات' } });
  assert.deepEqual(d('سجل عربون ٣٠٠'), { id: 'makerMove', pre: { direction: 'withdraw', type: 'عربون', amount: '300' } });
  assert.deepEqual(d('اخصم من المبتكر'), { id: 'makerMove', pre: { direction: 'withdraw' } });
  assert.deepEqual(d('تصحيح رصيد المبتكر'), { id: 'makerMove', pre: { direction: 'deposit' } }); // «رصيد» here is the edit, not a read
  assert.deepEqual(d('ايداع خارجي للمبتكر'), { id: 'makerMove', pre: { direction: 'deposit' } });
  // one product's edit: the name to search, and what was said picked when that product allows it (state.want)
  assert.deepEqual(d('عدل منتج'), { id: 'productEdit', pre: {} });
  assert.deepEqual(d('غير سعر منتج Macrame Curtain'), { id: 'productEdit', pre: { q: 'Macrame Curtain', want: { what: 'price' } } });
  assert.deepEqual(d('انقل المنتج Cushion لبراند تاني'), { id: 'productEdit', pre: { q: 'Cushion', want: { what: 'brand' } } });
  assert.deepEqual(d('انشر المنتج Cushion'), { id: 'productEdit', pre: { q: 'Cushion', want: { what: 'publish' } } });
});

test('detect: an ask that says more than the steps understand is read whole by the engine or the assistant itself', () => {
  for (const t of ['عايز أسجل مصروف الكهربا زي الشهر اللي فات', 'اعملي فيديو ريل 15 ثانية لفازة المكرمية الجديدة', 'اعملي فيديو للفازة', 'عدل الاوردر 1234 وخلي العميل يستلم بكرة الصبح'])
    assert.equal(d(t), null, t);
});

test('detect: an ask that carries what its popup needs stays with the engine; a read, a report or a maker\'s money is not a flow', () => {
  for (const t of ['مصروف 500 كهربا', 'سجل مصروف 1500', 'ضيف مبتكر احمد', 'افتح طلب التوصيل اتأخر', 'غير حالة الاوردر 1234 مكتمل', 'اكد الاوردر 1234 بعربون',
    'عايز اجازة', 'افتح طلب اجازة', 'اعمل طلب سحب', 'عربون 300 لاحمد', 'رصيد المبتكر كام', 'مصروف مواصلات', 'ضيف منتج', 'اعرض المصروفات', 'كام مصروف النهارده', 'اعمل تقرير عن المصروفات', 'البوست ده', 'الطلب ده اتأخر', 'المصروفات', 'حساب المبتكر احمد', ''])
    assert.equal(d(t), null, t);
});

test('the steps: one at a time, the said ones skipped, a choice / a number / a word checked, the optional skipped, then the popup filled', () => {
  const s = F.create('expense', { direction: 'withdraw' });
  assert.equal(F.current(s).key, 'category');
  assert.equal(F.answer(s, 'category', 'المصروفات'), '');
  assert.equal(F.current(s).key, 'amount');
  assert.equal(F.openSpec(s), null); // not before every step
  assert.match(F.answer(s, 'amount', 'كتير'), /رقم/); assert.match(F.answer(s, 'amount', '0'), /رقم/);
  assert.equal(F.answer(s, 'amount', '٢٬٥٠٠'), ''); assert.equal(s.values.amount, '2500'); // Arabic digits and the thousands mark
  assert.equal(F.current(s).key, 'details');
  assert.equal(F.skip(s, 'details'), true); assert.equal(F.current(s), null);
  assert.deepEqual(F.openSpec(s), { form: 'expense_add', values: { direction: 'withdraw', category: 'المصروفات', amount: '2500', details: '' } });
  F.back(s, 'amount'); assert.equal(F.current(s).key, 'amount'); // «غيّر»
  assert.equal(F.skip(s, 'amount'), false); // a required step cannot be skipped
});

test('a request: its type decides the next steps; changing the type drops the steps that no longer apply', () => {
  const s = F.create('request', {});
  assert.equal(F.current(s).key, 'type');
  F.answer(s, 'type', 'vendor'); assert.equal(F.current(s).key, 'vendor');
  F.answer(s, 'vendor', 'Art Craft'); assert.equal(F.current(s).key, 'title');
  assert.match(F.answer(s, 'title', '  <>  '), /اكتب/); // nothing left after the marks
  F.answer(s, 'title', 'التوصيل اتأخر'); F.answer(s, 'priority', 'urgent');
  assert.deepEqual(F.openSpec(s), { form: 'ticket_new', values: { type: 'vendor', title: 'التوصيل اتأخر', priority: 'urgent', orderId: '', vendor: 'Art Craft' } });
  F.back(s, 'type'); F.answer(s, 'type', 'hr_advance'); // the ticket's steps go
  assert.deepEqual(Object.keys(s.values), ['type']); assert.equal(F.current(s).key, 'amount');
  F.skip(s, 'amount'); assert.deepEqual(F.openSpec(s), { form: 'hr_advance', values: {} });
  const c = F.create('request', { type: 'customer' }); assert.equal(F.current(c).key, 'orderId');
  assert.match(F.answer(c, 'orderId', 'مش رقم'), /أرقام/); assert.equal(F.answer(c, 'orderId', '#١٨٠٦٥٦'), ''); assert.equal(c.values.orderId, '180656');
});

test('a maker, an order, a post and a product: their popups', () => {
  const m = F.create('maker', {}); F.answer(m, 'name', 'Glody');
  assert.match(F.answer(m, 'phone', '12'), /الرقم/); assert.equal(F.answer(m, 'phone', '٠١٠٠٠٠٠٠٠٠٣'), ''); assert.equal(m.values.phone, '01000000003');
  assert.match(F.answer(m, 'email', 'x@'), /الإيميل/); F.skip(m, 'email');
  assert.deepEqual(F.openSpec(m), { form: 'vendor_add', values: { name: 'Glody', phone: '01000000003', email: '' } });
  const o = F.create('order', { order: '1234' }); assert.equal(F.current(o).key, 'what');
  F.answer(o, 'what', 'status'); assert.ok(F.current(o).note); // cancelling has its own popup with a reason
  assert.ok(!F.FLOWS.order.steps.find((x) => x.key === 'status').options({}, {}).some(([v]) => ['ملغي', 'استرجاع', 'فشل'].includes(v)));
  F.answer(o, 'status', 'جاهز للشحن'); assert.deepEqual(F.openSpec(o), { form: 'order_update', values: { order: '1234', status: 'جاهز للشحن' } });
  const p = F.create('post', { kind: 'carousel', idea: 'الخصم' }); F.answer(p, 'goal', 'عرض / خصم');
  assert.deepEqual(F.openSpec(p), { draft: { goal: 'عرض / خصم', idea: 'الخصم', post: 0, carousel: 1, video: 0 } });
  const t = F.create('trash', { q: 'كرسي' }); assert.equal(t.q, 'كرسي'); assert.equal(F.current(t).key, 'product');
  F.answer(t, 'product', { id: 5, name: 'Chair', sku: 'IBTABC0999' }); assert.deepEqual(F.openSpec(t), { trash: { id: 5, name: 'Chair', sku: 'IBTABC0999' } });
  assert.equal(F.shown(t, F.FLOWS.trash.steps[0]), 'Chair · IBTABC0999');
});

test('a maker\'s money: «سحب» asks its kind (and «أخرى» its name), «إيداع» a title; the accounts\' maker popup filled', () => {
  const s = F.create('makerMove', { direction: 'withdraw', type: 'عربون' });
  assert.equal(F.current(s).key, 'vendor'); F.answer(s, 'vendor', 'Art Craft');
  assert.equal(F.current(s).key, 'amount'); F.answer(s, 'amount', '300'); F.skip(s, 'note');
  assert.deepEqual(F.openSpec(s), { form: 'vendor_move', values: { direction: 'withdraw', vendor: 'Art Craft', type: 'عربون', otherName: '', amount: '300', note: '' } });
  F.back(s, 'type'); F.answer(s, 'type', 'أخرى'); assert.equal(F.current(s).key, 'otherName'); // «أخرى»: its name, like the popup's «اكتب النوع»
  F.answer(s, 'otherName', 'شحن عينة'); assert.equal(F.openSpec(s).values.otherName, 'شحن عينة');
  const dp = F.create('makerMove', { direction: 'deposit' }); F.answer(dp, 'vendor', 'Glody'); assert.equal(F.current(dp).key, 'title'); // no kind on a deposit
  F.answer(dp, 'title', 'فرق سعر'); F.answer(dp, 'amount', '50'); F.answer(dp, 'note', 'مقاس مخصص');
  assert.deepEqual(F.openSpec(dp), { form: 'vendor_move', values: { direction: 'deposit', vendor: 'Glody', type: '', otherName: 'فرق سعر', amount: '50', note: 'مقاس مخصص' } });
  F.back(dp, 'direction'); F.answer(dp, 'direction', 'withdraw'); assert.ok(!('title' in dp.values)); assert.equal(F.current(dp).key, 'type'); // the deposit's title goes with it
});

test('one product\'s edit: the edits its product allows and the member may, then that product\'s own popup; another product asks again', () => {
  const opts = (product, L) => F.FLOWS.productEdit.steps[1].options({ product }, L || {}).map(([v]) => v);
  assert.deepEqual(opts({ priced: true, live: true }), ['price', 'draft', 'brand', 'maker', 'page']);
  assert.deepEqual(opts({ priced: false, live: false }), ['publish', 'brand', 'maker', 'page']); // a Variable or no price: its page (the variations' prices)
  assert.deepEqual(opts({ priced: true, live: true }, { productMay: (w) => w !== 'maker' }), ['price', 'draft', 'brand', 'page']); // another store needs products.bulk
  const s = F.create('productEdit', { q: 'Cushion', want: { what: 'price' } }); assert.equal(s.q, 'Cushion'); assert.deepEqual(s.want, { what: 'price' });
  const cushion = { id: 9001, name: 'Cushion', sku: 'X', priced: true, live: true };
  F.answer(s, 'product', cushion); assert.equal(F.current(s).key, 'what');
  F.answer(s, 'what', 'brand'); assert.deepEqual(F.openSpec(s), { productEdit: { product: cushion, what: 'brand' } });
  assert.equal(F.shown(s, F.FLOWS.productEdit.steps[1], {}), 'البراند');
  F.back(s, 'product'); F.answer(s, 'product', { id: 9002, name: 'Curtain', sku: 'Y' }); assert.equal(F.current(s).key, 'what'); // its edits asked again
});

// part 2b (agent-chat-flows decision 5, Safwat 28 Nov — «كمل الباقي»): a maker's data, part by part — his file's own «تعديل» popup
test('a maker\'s data: the part said is picked, the rest of the words his name; not a read, not his money, not an order or a product', () => {
  assert.deepEqual(d('عدل بيانات المبتكر'), { id: 'makerEdit', pre: { want: {} } });
  assert.deepEqual(d('غير تليفون المبتكر Art Craft'), { id: 'makerEdit', pre: { want: { what: 'contact', vendor: 'Art Craft' } } });
  assert.deepEqual(d('عدل الحساب البنكي للمبتكر'), { id: 'makerEdit', pre: { want: { what: 'bank' } } }); // «حساب» here is his bank, not an account read
  assert.deepEqual(d('غير نسبة المبتكر Glody'), { id: 'makerEdit', pre: { want: { what: 'terms', vendor: 'Glody' } } });
  assert.deepEqual(d('عدل اسم المبتكر'), { id: 'makerEdit', pre: { want: { what: 'identity' } } });
  for (const t of ['رصيد المبتكر كام', 'عدل رصيد المبتكر', 'غير تليفون المبتكر 01001234567', 'انقل المنتج Cushion لمبتكر تاني', 'عدل الاوردر 1234 للمبتكر', 'بيانات المبتكر احمد ايه'])
    assert.notEqual((d(t) || {}).id, 'makerEdit', t);
});

test('a maker\'s data: the parts the member may, the maker said picked once the makers are there, then the file\'s popup', () => {
  const parts = (L) => F.FLOWS.makerEdit.steps[1].options({}, L || {}).map(([v]) => v);
  assert.deepEqual(parts(), ['identity', 'contact', 'terms', 'bank']);
  assert.deepEqual(parts({ makerMay: (w) => w !== 'bank' }), ['identity', 'contact', 'terms']); // no sensitive.vendor_bank: no bank
  const s = F.create('makerEdit', { want: { what: 'contact', vendor: 'art craft' } }); assert.equal(F.current(s).key, 'vendor');
  assert.equal(s.want.vendor, 'art craft'); // kept for the maker step: picked when the makers land (card)
  F.answer(s, 'vendor', 'Art Craft'); F.answer(s, 'what', 'contact');
  assert.deepEqual(F.openSpec(s), { form: 'vendor_edit', values: { vendor: 'Art Craft', what: 'contact' } });
});

// decision 7 (Safwat 28 Nov): closing a maker's account and approving his request start the maker's account flow on that choice
test('detect: «قفّل حساب ‹مبتكر›» / «حاسب المبتكر» = the closing, «وافق على طلب سحب» = the approval — not a period\'s account', () => {
  assert.deepEqual(d('تقفيل حساب مبتكر'), { id: 'makerMove', pre: { want: { direction: 'settle' } } });
  assert.deepEqual(d('قفل حساب Art Craft'), { id: 'makerMove', pre: { want: { direction: 'settle', vendor: 'Art Craft' } } });
  assert.deepEqual(d('وافق على طلب سحب Art Craft'), { id: 'makerMove', pre: { want: { direction: 'approve', vendor: 'Art Craft' } } });
  assert.deepEqual(d('موافقة على طلب السحب'), { id: 'makerMove', pre: { want: { direction: 'approve' } } });
  assert.equal(d('عايز اقفل حساب الشهر'), null); assert.equal(d('رصيد المبتكر كام'), null);
  assert.deepEqual(d('عربون للمبتكر'), { id: 'makerMove', pre: { direction: 'withdraw', type: 'عربون' } }); // the moves as before
  const st = F.create('makerMove', {}); const opts = (L) => F.FLOWS.makerMove.steps[0].options(st.values, L).map((x) => x[0]);
  assert.deepEqual(opts({}), ['withdraw', 'deposit', 'approve', 'settle']);
  assert.deepEqual(opts({ accMay: (k) => k === 'approve' || k === 'settle' }), ['approve', 'settle']); // each by its own right
  F.answer(st, 'direction', 'settle'); F.answer(st, 'vendor', 'Art Craft');
  assert.equal(F.current(st), null); assert.deepEqual(F.openSpec(st), { form: 'vendor_settle', values: { vendor: 'Art Craft', mode: 'settle' } });
});

// the settings from the developer's chat (docs/superpowers/plans/2026-11-29-settings-chat.md — Safwat 28 Nov: «اقوله تعديل ربط المنصات
// يبتدي يديني الاختيارات عشان ناخد خطوات سوا او قولتله اضافة دور مخصص او تعديل صلاحيات»): a platform's link, a role or a member's
// access, an alert — what was said picked when its step comes, the settings page's own popup at the end
const SCTX = { kinds: KINDS, roles: ['الإدارة', 'العمليات والشحن', 'خدمة العملاء', 'الحسابات', 'مشاهد', 'ديزاينر'], members: ['أحمد علي', 'سارة محمود', 'منى حسن'] };
const sd = (t) => F.detect(t, SCTX);
test('detect: the settings — a platform\'s link, a role, a member\'s access, an alert; what was said is kept for its step', () => {
  assert.deepEqual(sd('عايز أعدّل ربط المنصات'), { id: 'integration', pre: { want: {} } });
  assert.deepEqual(sd('اربط يوتيوب'), { id: 'integrationAdd', pre: { want: { tab: 'site', platform: 'youtube' } } });
  assert.deepEqual(sd('افصل يوتيوب'), { id: 'integrationOff', pre: { want: { tab: 'site', platform: 'youtube' } } });
  assert.deepEqual(sd('غيّر مفتاح كلود'), { id: 'integration', pre: { want: { tab: 'ai', platform: 'claude', act: 'key' } } });
  assert.deepEqual(sd('وقّف واتساب مؤقتًا'), { id: 'integration', pre: { want: { tab: 'social', platform: 'wa', act: 'pause' } } });
  assert.deepEqual(sd('اختبر الاتصال بكلود'), { id: 'integration', pre: { want: { tab: 'ai', platform: 'claude', act: 'test' } } });
  assert.deepEqual(sd('اربط اعلانات ميتا'), { id: 'integrationAdd', pre: { want: { tab: 'ads', platform: 'metaads' } } }); // the ad account, not the page
  assert.deepEqual(sd('ربط منصة جديدة'), { id: 'integrationAdd', pre: { want: {} } });
  assert.deepEqual(sd('ضيف دور مخصص'), { id: 'roleAdd', pre: {} });
  assert.deepEqual(sd('اعمل دور جديد اسمه المخزن'), { id: 'roleAdd', pre: { name: 'المخزن' } });
  assert.deepEqual(sd('عدّل صلاحيات دور العمليات'), { id: 'access', pre: { want: { of: 'role', role: 'العمليات والشحن', what: 'perms' } } });
  assert.deepEqual(sd('غيّر دور أحمد لمشاهد'), { id: 'access', pre: { want: { of: 'member', member: 'أحمد علي', what: 'role', newRole: 'مشاهد' } } });
  assert.deepEqual(sd('عدّل صلاحيات أحمد'), { id: 'access', pre: { want: { of: 'member', member: 'أحمد علي', what: 'perms' } } });
  assert.deepEqual(sd('غيّر مستوى سارة'), { id: 'access', pre: { want: { of: 'member', member: 'سارة محمود', what: 'level' } } });
  assert.deepEqual(sd('امسح دور ديزاينر'), { id: 'roleDelete', pre: { want: { role: 'ديزاينر' } } });
  assert.deepEqual(sd('عدّل الصلاحيات'), { id: 'access', pre: { want: {} } });
  assert.deepEqual(sd('ضيف تنبيه'), { id: 'alertAdd', pre: {} });
  assert.deepEqual(sd('اعمل تنبيه للأوردرات المتأخرة'), { id: 'alertAdd', pre: { name: 'الأوردرات المتأخرة' } });
  assert.deepEqual(sd('وقّف تنبيه المرتجعات'), { id: 'alertEdit', pre: { want: { rule: 'المرتجعات', what: 'toggle' } } });
  assert.deepEqual(sd('امسح تنبيه الاشتراكات'), { id: 'alertDelete', pre: { want: { rule: 'الاشتراكات' } } });
  // a platform named in passing, a read, a member's own data (the HR's), another element's ask: not the settings
  for (const t of ['ابعت لبوسطة', 'اعمل بيك أب بوسطة', 'ربط بعميل موجود', 'التنبيهات فين', 'كام دور عندنا', 'ضيف موظف', 'عدّل بيانات موظف', 'اعمل طلب سحب', 'امسح الأوردر'])
    assert.equal(sd(t) && /^(integration|role|access|alert)/.test(sd(t).id) ? sd(t).id : null, null, t);
  assert.equal(sd('اعمل بوست عن ربط المنصات').id, 'post'); // the designer's, with its idea
});

test('the platforms said map to the server\'s cards and their tabs (supabase/functions/_shared/settings-link.js CARDS)', async () => {
  const { CARDS } = await import('../../supabase/functions/_shared/settings-link.js');
  for (const [id, tab] of F.PLATFORMS) { const c = CARDS.find((x) => x.id === id); assert.ok(c, id + ' is a card'); assert.equal(c.kind, tab, id); }
  assert.deepEqual(F.INTEG_TABS.map(([k]) => k), ['site', 'social', 'ads', 'ai']);
});

// the settings page's lists as the chat reads them (block 17's chatIntegrations / chatRoles / chatMembers, the alerts' tree)
const act = (id, label, mode) => ({ id, label, hint: '', mode });
const INTEG = [{ id: 'woo', name: 'WooCommerce', kind: 'site', status: 'متصل', last: '', acts: [act('woo', 'الإعدادات والمفاتيح', 'edit'), act('unlink', 'فصل الموقع', 'delete')] },
  { id: 'youtube', name: 'YouTube (التريندات)', kind: 'site', status: 'غير متصل', last: '', acts: [act('key', 'ربط', 'add')] },
  { id: 'resend', name: 'Resend (إيميل)', kind: 'site', status: 'متصل', last: '', acts: [act('key', 'غيّر المفتاح', 'edit'), act('test', 'اختبار الاتصال', 'edit'), act('unlink', 'فصل', 'delete'), act('pause', 'إيقاف مؤقت', 'edit')] },
  { id: 'claude', name: 'Claude (Anthropic)', kind: 'ai', status: 'متصل', last: '', acts: [act('key', 'غيّر المفتاح', 'edit'), act('unlink', 'فصل', 'delete')] }];
const ROLES = [{ name: 'الإدارة', admin: true, members: 1, levels: {} }, { name: 'العمليات والشحن', admin: false, members: 2, levels: { manager: 1, employee: 1, viewer: 0 } }, { name: 'مشاهد', admin: false, members: 1, levels: {} }];
const MEMBERS = [{ code: 'M02', name: 'أحمد علي', role: 'العمليات والشحن', level: 'employee', extra: 0, status: 'active', self: false, admin: false },
  { code: 'M03', name: 'سارة محمود', role: 'مشاهد', level: 'employee', extra: 1, status: 'suspended', self: false, admin: false }];
const TREE = { mains: [{ id: 's1', name: 'الأوردرات', subs: [{ id: 's2', name: 'متأخرة', rules: [{ id: 'r1', name: 'أوردرات متأخرة', active: true }, { id: 'r2', name: 'المرتجعات', active: false }] }] }] };
const lists = (o) => Object.assign({ integrations: () => INTEG, roles: () => ROLES, members: () => MEMBERS, alertTree: () => TREE,
  alertEls: () => [['orders', 'الأوردرات', '']], alertTypes: () => [['delay', 'التأخير', '']], alertStates: () => [['late', 'متأخر', ''], ['risk', 'قابل للتأخير', '']] }, o || {});
// the card's picking runs in the browser (its draw); here the same answers by hand, the choices as the steps list them
const opts = (st, L) => { const s = F.current(st); return s ? (s.options(st.values, L) || null) : null; };

test('a platform: its tab, then the platforms that mode has (add: not linked · delete: linked), then the card\'s own actions; the popup said per action', () => {
  const L = lists();
  const add = F.create('integrationAdd', {}); assert.equal(F.current(add).key, 'tab');
  assert.deepEqual(opts(add, L).map(([k]) => k), ['site', 'ai']); // «ربط»: the tabs with something to link (+ «منصة تانية» in these two)
  F.answer(add, 'tab', 'site');
  assert.deepEqual(opts(add, L).map(([k]) => k), ['youtube', 'new']); // the linked ones have nothing to «ربط»
  F.answer(add, 'platform', 'youtube'); assert.deepEqual(opts(add, L), [['key', 'ربط', '']]);
  F.answer(add, 'act', 'key'); assert.deepEqual(F.openSpec(add), { settings: { kind: 'integration', id: 'youtube', act: 'key', tab: 'site' } });
  assert.equal(F.FLOWS.integrationAdd.popupOf(add.values), 'بوب أب الربط بتاعها');
  // «منصة تانية»: no action asked — the settings' «ربط منصة تانية» of that tab
  const nw = F.create('integrationAdd', {}); F.answer(nw, 'tab', 'ai'); F.answer(nw, 'platform', 'new'); assert.equal(F.current(nw), null);
  assert.deepEqual(F.openSpec(nw), { settings: { kind: 'integration', id: 'new', act: 'new', tab: 'ai' } });
  // «فصل»: the linked ones only, their delete action; «تعديل»: everything but a delete
  const off = F.create('integrationOff', {}); F.answer(off, 'tab', 'site'); assert.deepEqual(opts(off, L).map(([k]) => k), ['woo', 'resend']);
  F.answer(off, 'platform', 'resend'); assert.deepEqual(opts(off, L).map(([k]) => k), ['unlink']); assert.equal(F.FLOWS.integrationOff.popupOf({ act: 'unlink' }), 'تأكيد الفصل');
  const ed = F.create('integration', {}); F.answer(ed, 'tab', 'site'); F.answer(ed, 'platform', 'resend'); assert.deepEqual(opts(ed, L).map(([k]) => k), ['key', 'test', 'pause']);
  // changing the tab asks the platform and its action again
  F.answer(ed, 'act', 'pause'); F.answer(ed, 'tab', 'ai'); assert.equal(ed.values.platform, undefined); assert.equal(ed.values.act, undefined);
  // still reading the platforms' state: null (the card says «بنحمّل…» and is drawn again when it lands)
  const L0 = lists({ integrations: () => null }); const wt = F.create('integration', {}); F.answer(wt, 'tab', 'site'); assert.equal(opts(wt, L0), null);
});

test('a role: a new one\'s name checked against the roles, its base; a role\'s edit by tab and level; a member\'s by what he has; a role\'s delete', () => {
  const L = lists();
  const nw = F.create('roleAdd', {}); assert.equal(F.answer(nw, 'name', 'مشاهد', L), 'فيه دور بالاسم ده — اختار اسم تاني'); assert.equal(F.current(nw).key, 'name');
  assert.equal(F.answer(nw, 'name', 'المخزن', L), ''); assert.deepEqual(opts(nw, L).map(([k]) => k), ['العمليات والشحن', 'مشاهد']); // not the admin
  F.answer(nw, 'base', 'مشاهد'); F.skip(nw, 'desc'); assert.deepEqual(F.openSpec(nw), { settings: { kind: 'roleAdd', name: 'المخزن', base: 'مشاهد', desc: '' } });
  const rl = F.create('access', {}); F.answer(rl, 'of', 'role'); F.answer(rl, 'role', 'الإدارة');
  assert.deepEqual(opts(rl, L).map(([k]) => k), ['info', 'alerts']); // the admin's permissions are all, fixed
  F.answer(rl, 'role', 'العمليات والشحن'); assert.deepEqual(opts(rl, L).map(([k]) => k), ['info', 'perms', 'alerts']);
  F.answer(rl, 'what', 'perms'); assert.deepEqual(opts(rl, L).map(([k, , n]) => k + ':' + n), ['manager:1 عضو', 'employee:1 عضو', 'viewer:0 عضو']);
  F.answer(rl, 'level', 'manager'); assert.deepEqual(F.openSpec(rl), { settings: { kind: 'role', role: 'العمليات والشحن', tab: 'perms', level: 'manager' } });
  // a member: what he has (a suspended one is re-activated, his level and his extra roles), the new role not his own
  const mb = F.create('access', {}); F.answer(mb, 'of', 'member'); assert.equal(F.current(mb).kind, 'select'); F.answer(mb, 'member', 'M03');
  const what = opts(mb, L).map(([k]) => k); assert.ok(what.includes('activate') && !what.includes('suspend') && what.includes('delete') && what.includes('extra'), what.join());
  F.answer(mb, 'what', 'role'); assert.deepEqual(opts(mb, L).map(([k]) => k), ['الإدارة', 'العمليات والشحن']); F.answer(mb, 'newRole', 'العمليات والشحن');
  assert.deepEqual(F.openSpec(mb), { settings: { kind: 'member', member: 'M03', act: 'role', role: 'العمليات والشحن', level: '' } });
  assert.equal(F.FLOWS.access.popupOf(mb.values), 'تأكيد الدور الجديد');
  // «دور ولا عضو» changed: the steps of the other asked again
  F.answer(mb, 'of', 'role'); assert.equal(mb.values.what, undefined); assert.equal(mb.values.newRole, undefined); assert.equal(F.current(mb).key, 'role');
  const del = F.create('roleDelete', {}); assert.deepEqual(opts(del, L).map(([k]) => k), ['العمليات والشحن', 'مشاهد']); F.answer(del, 'role', 'مشاهد');
  assert.deepEqual(F.openSpec(del), { settings: { kind: 'roleDelete', role: 'مشاهد' } });
});

test('an alert: its section, sub-section, element › type › state, the name (empty = the state\'s); an alert\'s edit (details · on / off) and delete', () => {
  const L = lists();
  const ad = F.create('alertAdd', { name: 'الأوردرات المتأخرة' }); assert.deepEqual(opts(ad, L).map(([k]) => k), ['s1']); F.answer(ad, 'main', 's1');
  assert.deepEqual(opts(ad, L).map(([k]) => k), ['s2']); F.answer(ad, 'sub', 's2'); F.answer(ad, 'element', 'orders'); F.answer(ad, 'type', 'delay'); F.answer(ad, 'state', 'late');
  assert.equal(F.current(ad), null); // the name was said
  assert.deepEqual(F.openSpec(ad), { settings: { kind: 'alertAdd', sub: 's2', pre: { name: 'الأوردرات المتأخرة', element: 'orders', type: 'delay', state: 'late' } } });
  const ed = F.create('alertEdit', {}); assert.deepEqual(opts(ed, L).map(([k, , w]) => k + '|' + w), ['r1|الأوردرات › متأخرة', 'r2|الأوردرات › متأخرة · متوقف']);
  F.answer(ed, 'rule', 'r2'); assert.deepEqual(opts(ed, L).map(([k, l]) => k + ':' + l), ['edit:التفاصيل', 'toggle:تشغيل التنبيه']); // a stopped one is switched on
  F.answer(ed, 'what', 'toggle'); assert.deepEqual(F.openSpec(ed), { settings: { kind: 'alert', rule: 'r2', act: 'toggle' } });
  const dl = F.create('alertDelete', {}); F.answer(dl, 'rule', 'r1'); assert.deepEqual(F.openSpec(dl), { settings: { kind: 'alertDelete', rule: 'r1' } });
  // no sections yet (a project before 0157 / an empty tree): the step says so — not «بنحمّل…»
  assert.deepEqual(opts(F.create('alertAdd', {}), lists({ alertTree: () => ({ mains: [] }) })), []);
});
