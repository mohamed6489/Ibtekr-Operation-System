import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';

// «المعلم الذكي» (docs/superpowers/plans/2026-11-28-teacher.md): «إزاي» / «how» is the key; every «إزاي…» guide has its live tour, and the
// teacher adds three (a withdrawal request's approval and refusal, a report).
const HT = loadUmd(new URL('../../app/js/pages/how-to.js', import.meta.url));
globalThis.IBHowTo = HT;
const TS = loadUmd(new URL('../../app/js/pages/tour-steps.js', import.meta.url));

test('every «إزاي…» guide has a live tour, and the three of the teacher', () => {
  const ids = TS.ids();
  // (1 Dec phase 5: the three general settings guides are their sections' tours now — «أضيف عطلة» · «أعدّل إعدادات المخزن» · «أمسح قاعدة عربون» …)
  const GENERAL = ['add.setting', 'edit.setting', 'delete.setting'];
  for (const id of Object.keys(HT.GUIDES)) assert.equal(ids.includes(id), !GENERAL.includes(id), 'a tour for ' + id);
  for (const id of ['approve.withdraw', 'reject.withdraw', 'report']) assert.ok(ids.includes(id), id);
  for (const id of ids) { assert.ok(TS.titleOf(id).startsWith('إزاي'), id + ' has a title'); assert.ok(TS.textsOf(id).length >= 2, id + ' has steps'); }
});

test('S2 — «البائع الذكي»: an occasion, an offer and his words each have their own walk; his switch and his voice do not reach them', () => {
  const cases = { 'إزاي أعدّل كلام البائع': 'seller.words', 'ازاي اغير رسالة الترحيب بتاعة البائع الذكي': 'seller.words', 'إزاي أضيف عرض للبائع': 'seller.offer', 'ازاي اضيف مناسبة للبايع': 'seller.occasion' };
  for (const [q, id] of Object.entries(cases)) assert.equal(TS.detect(q), id, q);
  // one that is already there — edited, switched off or deleted — is in his words' tab, never in the walk that adds a new one
  for (const q of ['إزاي أمسح عرض من البائع الذكي', 'إزاي أعدّل مناسبة في البائع', 'إزاي أوقف عرض البائع', 'إزاي أمسح رسالة البائع']) assert.equal(TS.detect(q), 'seller.words', q);
  assert.equal(TS.detect('إزاي أعدّل رسالة الترحيب في الرد الآلي'), 'ar.edit'); assert.equal(TS.detect('إزاي أضيف قسم مناسب للبائع'), 'add.category');
  for (const q of ['إزاي أشغّل البائع الذكي', 'إزاي أغيّر صوت البائع', 'إزاي أضيف عرض مجمّع', 'إزاي أضيف مناسبة']) assert.doesNotMatch(TS.detect(q), /^seller\./, q);
});

test('«إزاي» or «how» starts it; كيف / علمني alone do not; what the tours don\'t know = the list', () => {
  assert.equal(TS.detect('إزاي أضيف مبتكر'), 'add.maker');
  assert.equal(TS.detect('ازاى امسح منتج'), 'delete.product');
  assert.equal(TS.detect('how do I add a product'), 'add.product');
  assert.equal(TS.detect('إزاي أوافق على طلب سحب'), 'approve.withdraw');
  assert.equal(TS.detect('ازاي ارفض طلب السحب'), 'reject.withdraw');
  assert.equal(TS.detect('إزاي أطلع تقرير'), 'report');
  assert.equal(TS.detect('إزاي أحاسب مبتكر'), 'settle.maker');
  assert.equal(TS.detect('إزاي الجو النهارده'), 'menu');
  assert.equal(TS.detect('كيف أضيف مبتكر'), '');
  assert.equal(TS.detect('علمني أضيف منتج'), '');
  assert.equal(TS.detect('ضيف مبتكر'), '');
});

test('each tour ends on a screen the member fills (no tour presses or saves for him)', () => {
  // the steps' words only here (finding things needs a page): the last one says the member finishes it
  for (const id of TS.ids()) { const t = TS.textsOf(id); assert.ok(t[t.length - 1].length > 10, id); }
});

// to the very end (Safwat 29 Nov — «تكمل معايا في التوتريال للاخر خالص … ف تعديل المنتج محتاج زود خطوة ابحث عن المنتج المطلوب بال sku و
// نفس الكلام ف حساب المبتكرين ازود خطوة اختر المبتكر … تعديل مجموعة منتجات او حذف مجموعة منتجات او نقل مجموعة منتجات للمسودة»;
// docs/superpowers/plans/2026-11-30-teacher-to-the-end.md)
const kinds = (id) => TS.get(id).steps.map((s) => (s.form ? 'form' : s.type ? 'type' : s.pick ? 'pick' : s.look ? 'look' : s.end ? 'end' : 'press'));
test('to the very end: a popup is walked to its button (a form step), not left at «كمّل من هنا» — only two screens with nothing to walk stay so', () => {
  // a member's ⋮ menu is his to pick from; the AI's sources are walked card by card now; the auto-reply's chat to try and what it
  // learned (each suggestion his decision) are his to use; «ضيف منتجات بالكلام» ends at the sheet he sends in the chat (0323 review)
  assert.deepEqual(TS.ids().filter((id) => kinds(id).includes('end')).sort(), ['ai.products.add', 'ar.learn', 'ar.try', 'edit.teammate', 'report']);
  for (const id of ['add.product', 'add.maker', 'add.money', 'add.member', 'delete.product', 'add.category', 'add.hr']) assert.ok(kinds(id).includes('form'), id + ' walks its popup');
  // the products: the studio to «ارفع على الموقع» (the photos, then the sheet — drafts on the site)
  const up = TS.textsOf('add.product').join(' | ');
  for (const w of ['ارفع الشيت', 'ارفع صور المنتجات', 'التالي: المبتكر', 'التالي: الأسعار', 'ولّد صور المنتجات', '«رفع مباشر» في كارت «الصور»', '«رفع مباشر» في كارت «الشيت»']) assert.ok(up.includes(w), w);
  // the campaign through its four steps to «تأكيد النشر»
  const cp = TS.textsOf('add.design').join(' | ');
  for (const w of ['هدف الكامبين', 'الفكرة العامة', 'متابعة للبناء', 'متابعة للمراجعة', 'متابعة للنشر', 'تأكيد النشر']) assert.ok(cp.includes(w), w);
});

test('«ابحث عن المنتج بالـ SKU» before the product\'s ⋮, «اختار المبتكر» before the maker\'s — and the same before every row the member picks', () => {
  const searchFirst = (id, word) => { const t = TS.get(id).steps; const k = t.findIndex((s) => s.type); assert.ok(k > 0, id + ' has a search step'); assert.match(t[k].text, word, id); };
  for (const id of ['edit.product', 'delete.product']) searchFirst(id, /SKU/);
  for (const id of ['settle.maker', 'approve.withdraw', 'reject.withdraw', 'edit.maker', 'delete.maker', 'add.brand', 'edit.brand', 'delete.brand']) searchFirst(id, /اختار المبتكر/);
  for (const id of ['edit.member', 'delete.member']) searchFirst(id, /اختار الموظف/);
  for (const id of ['edit.customer', 'delete.customer']) searchFirst(id, /اختار العميل/);
  searchFirst('edit.lot', /اختار القطعة/);
  for (const id of ['edit.order', 'delete.order', 'add.sub', 'edit.sub', 'delete.sub']) searchFirst(id, /الأوردر/);
  for (const id of ['edit.category', 'delete.category']) searchFirst(id, /القسم/);
});

test('the bulk bar\'s tours: rows ticked (or the filtered list), the bar\'s action, its popup to its button — and «إزاي…» about several products finds them', () => {
  const B = ['bulk.edit', 'bulk.price', 'bulk.stock', 'bulk.brand', 'bulk.maker', 'bulk.category', 'bulk.draft', 'bulk.pending', 'bulk.publish', 'bulk.delete'];
  for (const id of B) { assert.ok(TS.ids().includes(id), id); assert.ok(TS.titleOf(id).startsWith('إزاي'), id); const k = kinds(id); assert.ok(k.includes('pick') && k[k.length - 1] === 'form', id + ': ' + k.join(',')); }
  assert.match(TS.textsOf('bulk.draft').join(' | '), /«تحويل لمسودة» في الشريط/);
  assert.match(TS.textsOf('bulk.delete').join(' | '), /«مسح» في الشريط/);
  assert.equal(TS.detect('إزاي أمسح مجموعة منتجات'), 'bulk.delete');
  assert.equal(TS.detect('ازاي احذف كذا منتج مرة واحدة'), 'bulk.delete');
  assert.equal(TS.detect('إزاي أنقل مجموعة منتجات للمسودة'), 'bulk.draft');
  assert.equal(TS.detect('ازاي اعدل سعر كذا منتج'), 'bulk.price');
  assert.equal(TS.detect('إزاي أعدّل مخزون مجموعة منتجات'), 'bulk.stock');
  assert.equal(TS.detect('ازاي انقل منتجات كتير لمبتكر تاني'), 'bulk.maker');
  assert.equal(TS.detect('إزاي أغيّر قسم مجموعة منتجات'), 'bulk.category');
  assert.equal(TS.detect('ازاي انشر مجموعة منتجات'), 'bulk.publish');
  assert.equal(TS.detect('إزاي أعدّل مجموعة منتجات مرة واحدة'), 'bulk.edit');
  assert.equal(TS.detect('ازاى امسح منتج'), 'delete.product'); // one product stays the one-product tour
});

// Safwat 1 Dec — phase 5 (docs/superpowers/plans/2026-12-01-dec1-requests.md): the teacher explains every section of the settings page,
// his settings suggestions split as the page is; the settings are the admin's, the quick actions everyone's
const PAGE = [['الشركة والفريق', ['general', 'team', 'hr', 'docs', 'brand']], ['الربط والأدوات', ['integrations', 'ai', 'quick']], ['التشغيل', ['makers', 'inventory', 'notifications', 'lists', 'payments', 'autoreply']], ['الأمان والبيانات', ['security', 'activity', 'data']]]; // block 17's GROUPS (the e2e reads the page itself)
test('the settings map = the settings page\'s tabs and cards in order; every section has a tour, every tour its title, steps and place', () => {
  const map = TS.settingsMap();
  assert.deepEqual(map.map((g) => [g.group, g.sections.map((s) => s.id)]), PAGE);
  const all = map.flatMap((g) => g.sections.flatMap((s) => s.tours));
  assert.equal(all.length, 51); assert.equal(new Set(all).size, 51); // 51: «التقرير الأسبوعي» الأربعة (0320 — 28 Dec: بناء · مين يوصله · أوقفه · واتساب) · 47: «إزاي أربط Search Console» (0324 — مساعد المحتوى والـSEO، 27 Dec) · 46: «إزاي أجهّز صور المنتجات عشان نعرف المنتج من صورته» (23 Dec) · 45: «إزاي أحدد رقم التنبيه الافتراضي» (Safwat 22 Dec) · 44: «إزاي أظبط أدوات صور الكامبين» (phase ي2) · 39: «إزاي أرتّب أقسام الجرس» (Safwat 3 Dec — «واجهة التنبيهات») · 40: «إزاي أظبط الفيديو» (video tools ز2) · 41: «إزاي أظبط الرد الآلي» (2026-12-06-autoreply-live.md phase 2) · 42: «إزاي أضيف رد سريع» (its quick replies — 2026-12-06-teacher-everything.md phase 2) · 43: «إزاي أضيف رقم واتساب» (phase 2b)
  for (const g of map) for (const s of g.sections) { assert.ok(s.tours.length >= 1, s.name);
    for (const id of s.tours) { assert.ok(TS.ids().includes(id), id); assert.ok(TS.titleOf(id).startsWith('إزاي'), id); assert.ok(TS.textsOf(id).length >= (s.id === 'quick' ? 3 : 5), id + ' walks from the side menu');
      assert.match(TS.textsOf(id)[0], /افتح «الإعدادات» من القايمة|اضغط «إجراءات سريعة» فوق/, id); } }
  // each section's own page is what its tours open
  for (const g of map) for (const s of g.sections.filter((x) => x.id !== 'quick')) for (const id of s.tours) assert.ok(TS.textsOf(id).some((t) => t === 'اضغط «تفاصيل» على «' + s.name + '».'), id + ' opens «' + s.name + '»');
  assert.equal(TS.ids().includes('add.ai'), true); assert.equal(all.includes('add.ai'), false); // a new assistant is the AI page's, not a setting
});
test('who may: the settings are the admin\'s, the quick actions and the rest of the system everyone\'s', () => {
  const set = (me) => { globalThis.IBDirectory = { me: () => me }; };
  const all = TS.settingsMap().flatMap((g) => g.sections.flatMap((s) => s.tours)); const quick = ['add.quick', 'edit.quick', 'delete.quick'];
  for (const id of all) assert.equal(TS.needOf(id), quick.includes(id) ? '' : 'admin', id);
  assert.equal(TS.needOf('add.product'), ''); assert.equal(TS.needOf('add.ai'), '');
  set({ role_id: 'ops', status: 'active' });
  assert.deepEqual(all.filter((id) => TS.may(id)), quick); assert.equal(TS.may('add.product'), true);
  assert.equal(TS.placeOf('add.quick').sec, ''); assert.equal(TS.placeOf('add.quick').label, 'إجراءات سريعة'); // his place: the header's button
  set({ role_id: 'admin', status: 'active' });
  assert.deepEqual(all.filter((id) => !TS.may(id)), []);
  assert.deepEqual([TS.placeOf('edit.role').sec, TS.placeOf('edit.role').sub, TS.placeOf('edit.role').label], ['team', 'roles', 'الإعدادات › الفريق والصلاحيات']);
  assert.deepEqual([TS.placeOf('wipe.data').sec, TS.placeOf('wipe.data').sub], ['data', 'danger']);
  assert.deepEqual([TS.placeOf('set.video').sec, TS.placeOf('set.video').sub], ['ai', 'vid']); // ز2 decision 49: the video tab
  assert.deepEqual([TS.placeOf('set.autoreply').sec, TS.placeOf('set.autoreply').label], ['autoreply', 'الإعدادات › الرد الآلي']); // its card in «التشغيل»
  assert.deepEqual([TS.placeOf('add.quick').sec, TS.placeOf('set.hr').sub], ['quick', '']);
  assert.equal(TS.placeOf('add.product'), null);
  set(null); assert.equal(TS.may('set.hr'), false);
  delete globalThis.IBDirectory;
});
test('a settings word in «إزاي…» finds its section\'s tour (the general guides\' words too)', () => {
  const cases = { 'إزاي أضيف عطلة': 'add.holiday', 'ازاي اغير يوم الصرف': 'set.hr', 'إزاي أمسح قاعدة العربون': 'delete.deposit', 'ازاي اضيف قاعدة عربون': 'add.deposit', 'إزاي أشغّل السحب التلقائي': 'set.inventory',
    'ازاي اغير بداية الاسبوع': 'set.general', 'إزاي أغيّر اللوجو': 'set.brand', 'ازاي اشوف سجل النشاط': 'set.activity', 'إزاي أظبط قفل الدخول': 'set.security', 'ازاي اصدر البيانات': 'set.data',
    'إزاي أمسح كل حاجة': 'wipe.data', 'ازاي اضيف نوع اجازة': 'add.leave', 'إزاي أرفع ورقة رسمية': 'add.doc', 'ازاي اضيف قاعدة للمساعد': 'add.kb', 'إزاي أغيّر مصادر الذكاء': 'edit.ai',
    'ازاي اعدل صلاحيات الموظف': 'edit.teammate', 'إزاي أظبط ساعات الهدوء': 'set.quiet', 'ازاي اغير وقت الهدوء': 'set.quiet', 'إزاي أحدد رقم التنبيه الافتراضي': 'set.waDefault', 'ازاي اختار الرقم الافتراضي للعملاء': 'set.waDefault', 'ازاي اغير الرقم اللي التنبيهات بتطلع منه': 'set.waDefault', 'إزاي أضيف رقم واتساب': 'add.wa', 'إزاي أرتّب أقسام الجرس': 'set.bell', 'إزاي أظبط الفيديو': 'set.video', 'إزاي أظبط الرد الآلي': 'set.autoreply', 'ازاي اقفل الرد الالي': 'set.autoreply', 'ازاي اختار اداة الفيديو الافتراضية': 'set.video', 'إزاي أغيّر سقف كريدت الفيديو': 'set.video', 'ازاي اعدل تعليمات الفيديو': 'set.aiRules', 'ازاي اغير ترتيب التنبيهات': 'set.bell', 'فين واجهة التنبيهات ازاي': 'set.bell', 'ازاي اعدل كشف الحساب': 'set.payments', 'إزاي أعدّل قواعد التأخير': 'set.makers',
    // the others stay theirs
    'إزاي أضيف تنبيه': 'add.alert', 'إزاي أعدّل دور': 'edit.role', 'ازاي اربط منصة': 'add.integration', 'إزاي أضيف مساعد': 'add.ai', 'إزاي أسجّل عربون': 'add.money', 'ازاي اطلب اجازة': 'add.hr', 'إزاي أطلع تقرير': 'report' };
  for (const [q, id] of Object.entries(cases)) assert.equal(TS.detect(q), id, q);
});
test('a card step is a «look»: explained by the name the screen gives it, never pressed for the member', () => {
  for (const id of ['set.general', 'set.hr', 'set.brand', 'set.makers', 'set.inventory', 'set.payments', 'set.security', 'set.activity', 'set.data', 'wipe.data', 'edit.ai', 'set.video', 'set.autoreply']) {
    const looks = TS.get(id).steps.filter((s) => s.look); assert.ok(looks.length >= 2, id); for (const s of looks) assert.match(s.text, /^كارت «[^»]+»: /, id); }
  assert.match(TS.textsOf('wipe.data').join(' | '), /كارت «امسح كل حاجة»/);
});

// «الرد الآلي» — its page's own actions (2026-12-06-teacher-everything.md decision 6, phase 2)
test('the auto-reply\'s «إزاي…»: its own words first («طلب ذكي» alone and «قسم فرعي» alone stay where they were); its tours open its page', () => {
  const cases = { 'إزاي أضيف رد ذكي': 'ar.add.reply', 'ازاي اضيف استفسار ذكي': 'ar.add.ask', 'ازاي اضيف طلب ذكي في الرد الآلي': 'ar.add.req',
    'ازاي اعدل رد في الرد الالي': 'ar.edit', 'إزاي أمسح رد من الرد الآلي': 'ar.delete', 'ازاي انقل رد ذكي لقسم تاني': 'ar.move',
    'ازاي اعمل قسم فرعي في الرد الآلي': 'ar.sub', 'ازاي اشغل رد ذكي': 'ar.toggle', 'ازاي اوقف كذا رد ذكي مرة واحدة': 'ar.bulk',
    'إزاي أجرّب المحادثة': 'ar.try', 'ازاي اراجع اللي السيستم اتعلمه': 'ar.learn', 'ازاي اضيف رد سريع': 'ar.quick',
    'how to add an auto reply': 'ar.add.reply', 'ازاي اضيف رد تلقائي على الواتساب': 'ar.add.reply',
    // its master switch is its settings' own; the others stay theirs
    'ازاي اوقف الرد الالي': 'set.autoreply', 'ازاي اشغل الرد الآلي': 'set.autoreply', 'ازاي اعمل قسم فرعي': 'add.category', 'ازاي اضيف طلب ذكي': 'menu', 'ازاي اضيف منتج': 'add.product' };
  for (const [q, id] of Object.entries(cases)) assert.equal(TS.detect(q), id, q);
  const ar = TS.ids().filter((id) => id.startsWith('ar.'));
  assert.equal(ar.length, 12);
  for (const id of ar.filter((x) => x !== 'ar.quick')) assert.equal(TS.textsOf(id)[0], 'افتح «الرد الآلي» من القايمة.', id);
  assert.match(TS.textsOf('ar.add.reply').join(' | '), /اكتب الكلمة ودوس Enter/); // a word is added with Enter
  // the approvals' «موافقة» / «رفض» wait for the approvals' engine (autoreply-live phase 5): no tour on a button that only says so yet
  assert.equal(ar.some((id) => /approve|reject|decide/.test(id)), false);
  // its quick replies are in its settings (the admin's), the page's own actions everyone who edits it
  assert.equal(TS.needOf('ar.quick'), 'admin'); assert.equal(TS.needOf('ar.edit'), '');
  assert.deepEqual(TS.settingsMap().flatMap((g) => g.sections).find((s) => s.id === 'autoreply').tours, ['set.autoreply', 'ar.quick']);
});

// phase 2b (2026-12-06-teacher-everything.md — Safwat 6 Dec: «المعلم الذكي يتعلم كل التغييرات اللي حصلت في السيستم»): what came after the
// first tours — a word of its own first, then the action; «اعمل تقرير مخصص» is not «اطلع تقرير», and «رقم واتساب» is not the auto-reply
test('phase 2b\'s «إزاي…»: the quick filters, the archive, a follow-up status, the subscriptions, a member\'s day by day, a salary\'s numbers, the bell, a custom report, a WhatsApp number', () => {
  const cases = { 'ازاي اعمل فلتر سريع': 'ord.quick', 'إزاي أعدّل الفلتر السريع': 'ord.quick.edit', 'ازاي امسح فلتر سريع': 'ord.quick.edit',
    'ازاي انقل اوردر للارشيف': 'ord.archive', 'ازاي اطلع اوردر من الارشيف': 'ord.unarchive', 'إزاي أحط حالة متابعة على مبتكر': 'maker.label',
    'ازاي اضيف اشتراك': 'sub.add', 'ازاي اجدد اشتراك': 'sub.renew', 'ازاي اعدل اشتراك': 'sub.edit', 'ازاي اعلق اشتراك': 'sub.hold', 'ازاي اوقف اشتراك': 'sub.pause',
    'ازاي ارجع اشتراك متوقف': 'sub.resume', 'ازاي اعدل دورة التجديد': 'sub.cycle', 'ازاي امسح اشتراك': 'sub.delete',
    'ازاي اشوف سجل العضو': 'hr.log', 'ازاي اشوف حضور وانصراف موظف': 'hr.log', 'ازاي اعدل ارقام المرتب': 'hr.payedit',
    'ازاي اعلم الكل كمقروء': 'bell.read', 'ازاي اعمل تقرير مخصص': 'report.custom', 'ازاي اضيف رقم واتساب': 'add.wa',
    // the others stay theirs
    'إزاي أطلع تقرير': 'report', 'ازاي اخلي الواتساب يرد لوحده': 'ar.add.reply', 'ازاي اسجل حضور': 'menu', 'ازاي اضيف نوع اشتراك': 'menu', 'ازاي اشوف سجل النشاط': 'set.activity' };
  for (const [q, id] of Object.entries(cases)) assert.equal(TS.detect(q), id, q);
  const ids = ['ord.quick', 'ord.quick.edit', 'ord.archive', 'ord.unarchive', 'maker.label', 'sub.add', 'sub.renew', 'sub.edit', 'sub.hold', 'sub.pause', 'sub.resume', 'sub.cycle', 'sub.delete', 'hr.log', 'hr.payedit', 'bell.read', 'report.custom', 'add.wa'];
  for (const id of ids) { assert.ok(TS.ids().includes(id), id); assert.ok(TS.titleOf(id).startsWith('إزاي'), id); assert.ok(TS.textsOf(id).length >= 3, id); }
  // the page's own actions are everyone's who may do them there; the WhatsApp number is the settings' (the admin's), on its own tab
  for (const id of ids.filter((x) => x !== 'add.wa')) assert.equal(TS.needOf(id), '', id);
  assert.equal(TS.needOf('add.wa'), 'admin');
  globalThis.IBDirectory = { me: () => ({ role_id: 'admin', status: 'active' }) };
  assert.deepEqual([TS.placeOf('add.wa').sec, TS.placeOf('add.wa').sub], ['integrations', 'wa']);
  delete globalThis.IBDirectory;
  // the archive's ticks are the orders page's own (its shadow root): a pick of them, then the bar's button and its confirm
  const arch = TS.get('ord.archive').steps; assert.ok(arch.some((s) => s.pick && s.boxes === 'button.ocb[data-osel]')); assert.ok(arch[arch.length - 1].form);
});
// Safwat 19 Dec — «ضيف مسح الرسايل من الشات» (docs/superpowers/plans/2026-12-19-chat-delete.md): the message's own ⋮ in the chat
test('a chat message deleted: «إزاي أمسح رسالة» finds its tour — a template, an alert, a campaign and the automatic replies stay theirs', () => {
  const cases = { 'ازاي امسح رسالة من الشات': 'cs.msg.delete', 'إزاي أمسح رسالة': 'cs.msg.delete', 'ازاي احذف رسايل من المحادثة': 'cs.msg.delete', 'ازاي امسح رسالة من عند الجميع': 'cs.msg.delete',
    'how امسح رسائل العميل': 'cs.msg.delete' };
  for (const [q, id] of Object.entries(cases)) assert.equal(TS.detect(q), id, q);
  // a message's template, an alert's text, a campaign's message and the automatic replies are other things
  for (const q of ['ازاي امسح قالب رسالة', 'ازاي امسح تنبيه الرسايل', 'ازاي امسح حملة رسايل', 'ازاي امسح رد سريع من الرسايل', 'ازاي امسح رد آلي على رسالة']) assert.notEqual(TS.detect(q), 'cs.msg.delete', q);
  assert.ok(TS.ids().includes('cs.msg.delete')); assert.ok(TS.titleOf('cs.msg.delete').startsWith('إزاي')); assert.equal(TS.needOf('cs.msg.delete'), '');
  // the customer service page, its «الرسايل» tab, the message's ⋮, the menu's item, then the confirm — the member's own press
  const steps = TS.get('cs.msg.delete').steps; assert.equal(steps.length, 6); assert.ok(steps[steps.length - 1].form);
  assert.ok(TS.textsOf('cs.msg.delete').some((x) => x.includes('مسح من السيستم')));
});

test('the segments and the campaigns (22 Dec — 2026-12-22-campaign-safety.md): each «إزاي…» finds its tour; an advertising campaign, a delete, a customer blocked and the other «شرايح» stay where they were', () => {
  const cases = { 'ازاي اعمل حملة': 'camp.add', 'إزاي أبعت حملة واتساب للعملاء': 'camp.add', 'ازاي ابعت رسالة جماعية': 'camp.add', 'ازاي استبعد عملاء من الحملة': 'camp.add', 'ازاي اوقف الحملة': 'camp.pause', 'ازاي اكمل حملة وقفت': 'camp.pause',
    'ازاي اشغل ارسال الحملات': 'camp.live', 'إزاي أقفل الحملات': 'camp.live', 'ازاي اختار رقم الحملات': 'camp.number', 'ازاي اغير اعدادات منع الحظر': 'camp.safety', 'ازاي احمي الرقم من الحظر': 'camp.safety', 'ازاي اخلي الرقم مايتحظرش': 'camp.safety',
    'ازاي اعمل شريحة': 'seg.add', 'إزاي أضيف شريحة عملاء جديدة': 'seg.add', 'how اعمل شرايح العملاء': 'seg.add' };
  for (const [q, id] of Object.entries(cases)) assert.equal(TS.detect(q), id, q);
  for (const q of ['ازاي اعمل حملة اعلانية', 'ازاي اوقف حملة ميتا', 'ازاي امسح حملة', 'ازاي احظر عميل', 'ازاي اشيل عميل من الحظر', 'ازاي اعدل شرايح الخصم الوهمي', 'ازاي اضيف شريحة قيمة الأوردر']) assert.ok(!/^(camp|seg)\./.test(TS.detect(q)), q + ' → ' + TS.detect(q));
  for (const id of ['seg.add', 'camp.add', 'camp.pause', 'camp.live', 'camp.number', 'camp.safety']) { assert.ok(TS.ids().includes(id), id); assert.ok(TS.titleOf(id).startsWith('إزاي'), id); assert.equal(TS.needOf(id), '', id); assert.ok(TS.get(id).done, id); }
});

// Safwat 22 Dec (docs/superpowers/plans/2026-12-23-product-photo-search.md): a product by its photo — everyone's in the chat; the photos prepared once, the admin's
test('«إزاي أعرف منتج من صورته» and «إزاي أجهّز صور المنتجات» — their own tours; a product\'s photo to change, to add or to make stays the product\'s', () => {
  const cases = { 'إزاي أعرف المنتج من صورته': 'photo.find', 'ازاي ادور بالصورة': 'photo.find', 'إزاي ألاقي منتج من سكرين شوت بالصورة': 'photo.find', 'إزاي أجهّز صور المنتجات': 'set.photos', 'ازاي اجهز صور المنتجات للبحث': 'set.photos', 'إزاي أغير صورة المنتج': 'edit.product', 'إزاي أضيف صور للمنتج': 'add.product', 'إزاي أولد صورة لمنتج': 'add.product', 'إزاي أعمل صور للكامبين': 'add.design' };
  for (const [t, id] of Object.entries(cases)) assert.equal(TS.detect(t), id, t);
  assert.equal(TS.needOf('photo.find'), ''); assert.equal(TS.needOf('set.photos'), 'admin'); for (const id of ['photo.find', 'set.photos']) { assert.ok(TS.titleOf(id).startsWith('إزاي'), id); assert.ok(TS.get(id).done, id); }
});

// 0320's Part D and 0322's tour (28 Dec — both were written in the notes and never coded): the weekly report's five walks, and the legal
// assistant's one. The words are the notes' own; the anchors are the hooks those two packages added, so a screen that loses one fails here.
test('the weekly report (0320 Part D) and the legal assistant (0322): their tours exist, find their own words, and only the admin\'s are the settings\'', () => {
  const cases = { 'إزاي أعمل تقرير أسبوعي من التنبيهات': 'report.build', 'ازاي اعمل تقرير كل اسبوع': 'report.build',
    'إزاي أختار مين يوصله التقرير': 'report.who', 'ازاي احدد مين يوصله التقرير': 'report.who',
    'إزاي أوصّل التقرير على واتساب': 'report.whatsapp', 'ازاي اقرا التقرير اللي وصل': 'report.read', 'إزاي أوقف التقرير': 'report.off', 'ازاي اغير ميعاد التقرير': 'report.off',
    'إزاي أسأل المساعد القانوني': 'legal.ask', 'ازاي اسأل الشؤون القانونية عن مصدر': 'legal.ask',
    // and the ones that stay theirs
    'إزاي أطلع تقرير': 'report', 'ازاي اعمل تقرير مخصص': 'report.custom', 'إزاي أضيف مساعد': 'add.ai', 'إزاي أضيف تنبيه': 'add.alert' };
  for (const [q, id] of Object.entries(cases)) assert.equal(TS.detect(q), id, q);
  // the five: the report's own ids, each with a title and its steps
  for (const id of ['report.build', 'report.who', 'report.whatsapp', 'report.read', 'report.off', 'legal.ask']) { assert.ok(TS.ids().includes(id), id); assert.ok(TS.titleOf(id).startsWith('إزاي'), id); assert.ok(TS.textsOf(id).length >= 3, id); }
  // four of them are the settings' (the admin's) in their own sections, and reading it is the member's
  assert.equal(TS.needOf('report.read'), ''); assert.equal(TS.needOf('legal.ask'), '');
  for (const id of ['report.build', 'report.who', 'report.whatsapp', 'report.off']) assert.equal(TS.needOf(id), 'admin', id);
  const map = TS.settingsMap().flatMap((g) => g.sections);
  assert.deepEqual(map.find((s) => s.id === 'notifications').tours.filter((id) => id.startsWith('report.')), ['report.build', 'report.who', 'report.off']);
  assert.deepEqual(map.find((s) => s.id === 'integrations').tours.filter((id) => id.startsWith('report.')), ['report.whatsapp']);
  // the notes' own words, step by step — a changed hook shows up as a changed sentence here
  const said = (id) => TS.textsOf(id).join(' | ');
  assert.match(said('report.build'), /اختار «تقرير» — مش «فردي»/); assert.match(said('report.build'), /«مرات التكرار» اختار «أسبوعيًا»/);
  assert.match(said('report.who'), /أعضاء بعينهم/); assert.match(said('report.who'), /«كل واحد يشوف شغله»/);
  assert.match(said('report.whatsapp'), /«الرقم ده لمين؟» = «الفريق»/); assert.match(said('report.off'), /مفتاح «شغّال»/);
  assert.match(said('report.read'), /تقرير الأسبوع/); assert.match(said('legal.ask'), /مكتبة|مصدر|سؤالك/);
  // every one of them ends on the member's own press or look — the teacher never saves for him
  for (const id of ['report.build', 'report.who', 'report.whatsapp', 'report.off']) assert.ok(kinds(id).includes('form'), id + ': ' + kinds(id).join(','));
  assert.equal(kinds('report.read').every((k) => k === 'press' || k === 'look'), true);
});
