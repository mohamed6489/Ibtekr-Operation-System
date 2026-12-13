// The alerts' element variables (the auto-reply's phase 6 — Safwat 13 Dec «كل العناصر»): _shared/alert-extras.js fills each element's
// variables in the auto-reply's own words, said about the maker / the member to the team — never a phone, a bank account or a salary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const A = await import(new URL('../../supabase/functions/_shared/alert-extras.js', import.meta.url).href);

test('a maker: his net balance (ليه / عليه), his last withdrawal, the payout day, his pickup, lost pieces, label and work in progress', () => {
  const x = A.makerExtras({ balance: 3000, moves: [{ direction: 'withdraw', kind: 'عربون', amount: 500 }], carry: 0, withdrawal: { amount: 3000, status: 'paid', requested_at: '2026-12-10' },
    payDays: [1, 16], pickup: { scheduled_date: '2026-12-14', slot: '10:00 to 13:00' }, lost: 2, label: 'عربون', exec: { orders: 3, pieces: 5 } }, '2026-12-13');
  assert.equal(x['الرصيد'], '2,500 ج.م ليه');
  assert.match(x['طلب_السحب'], /^3,000 ج\.م — تم الدفع/);
  assert.match(x['ميعاد_التحويل'], /^يوم /); assert.match(x['ميعاد_البيك_أب'], /من 10 الصبح لـ 1 الضهر$/);
  assert.equal(x['المفقودات'], 'قطعتين'); assert.equal(x['حالة_المتابعة'], 'عربون'); assert.equal(x['قيد_التنفيذ'], '3 أوردر · 5 قطع');
  assert.equal(A.makerExtras({ balance: 100, moves: [{ direction: 'withdraw', kind: 'مواصلات', amount: 400 }] }, '2026-12-13')['الرصيد'], '300 ج.م عليه');
  assert.equal(A.makerExtras({ balance: 0 }, '2026-12-13')['الرصيد'], 'صفر — حسابه متصفّي');
  assert.equal(A.makerExtras({ balance: null, lost: 0, exec: { orders: 0 } }, '2026-12-13')['الرصيد'], undefined, 'not read yet = left out');
  assert.deepEqual(A.makerExtras({ balance: null, lost: 0, exec: { orders: 0, pieces: 0 } }, '2026-12-13'), {}, 'nothing = nothing');
  assert.equal(A.makerExtras({ payDays: [1, 13] }, '2026-12-13')['ميعاد_التحويل'], 'النهارده');
});

test('a product, a request, a member and a conversation', () => {
  const p = A.productExtras({ name: 'سلة', price: 1250, stock_status: 'instock', manage_stock: true, stock_quantity: 2, sku: 'IBTARC-0999' }, 'Art Craft');
  assert.deepEqual(p, { 'السعر': '1,250 ج.م', 'المخزون': 'متاح، وفاضل منه 2', 'SKU': 'IBTARC-0999', 'مبتكر_المنتج': 'Art Craft' });
  assert.equal(A.productExtras({ stock_status: 'outofstock' })['المخزون'], 'خلص حاليًا');
  const t = A.ticketExtras({ status: 'in_progress', assignee_role: 'خدمة العملاء', created_at: '2026-12-10T10:00:00Z' }, 'طلب إجازة', '2026-12-13');
  assert.deepEqual(t, { 'نوع_الطلب': 'طلب إجازة', 'حالة_الطلب': 'جاري العمل', 'الفريق_المسؤول': 'خدمة العملاء', 'عمر_الطلب': 'من 3 أيام' });
  assert.equal(A.ticketExtras({ status: 'open', created_at: '2026-12-13T08:00:00Z' }, '', '2026-12-13')['عمر_الطلب'], 'من النهارده');
  const now = Date.parse('2026-12-13T12:00:00Z');
  const m = A.memberExtras({ role: 'خدمة العملاء', manager: 'أحمد', sessions: [{ in_at: '2026-12-13T07:00:00Z', out_at: '2026-12-13T09:00:00Z' }, { in_at: '2026-12-13T10:00:00Z' }] }, now);
  assert.deepEqual(m, { 'الدور': 'خدمة العملاء', 'المدير': 'أحمد', 'ساعات_النهارده': '4 س' }, 'an open session counts to now');
  assert.deepEqual(A.conversationExtras('whatsapp', 45), { 'المنصة': 'واتساب', 'مستني_من': '45 دقيقة' });
  assert.deepEqual(A.conversationExtras('instagram', null), { 'المنصة': 'إنستجرام' });
  assert.equal(A.minutesWord(1), 'دقيقة'); assert.equal(A.minutesWord(2), 'دقيقتين'); assert.equal(A.minutesWord(125), '2 س 5 د');
  assert.equal(A.daysWord(1), 'يوم'); assert.equal(A.daysWord(6), '6 أيام');
});

test('never a phone: a label or a name that carries one loses the digits', () => {
  assert.equal(A.makerExtras({ label: 'كلّمه 01012345678' }, '2026-12-13')['حالة_المتابعة'], 'كلّمه');
  assert.equal(A.productExtras({ sku: 'A1' }, 'Art 01012345678')['مبتكر_المنتج'], 'Art');
  assert.equal(A.memberExtras({ manager: '01012345678' }, 0)['المدير'], undefined);
});
