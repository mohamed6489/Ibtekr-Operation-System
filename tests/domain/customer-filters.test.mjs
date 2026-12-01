// The customers' filters, one list for three places (app/js/pages/customer-filters.js — Safwat 1 Dec [#2, #5, #6, #7], dec1-requests 4.2):
// the customers' element of a report, the customers' table and a segment's conditions take the same six filters under the same names.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
globalThis.IbtekrCS = loadUmd(new URL('../../app/js/blocks/19-cs-domain.js', import.meta.url));
const F = loadUmd(new URL('../../app/js/pages/customer-filters.js', import.meta.url));
const eq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);

// made-up customers (never a real one's data)
const CU = {
  vip: { name: 'عميل أ', mood: 'سعيد', orders: 12, total: 15400, channels: ['whatsapp'], createdFrom: 'orders', conversations: 3 },
  twice: { name: 'عميل ب', mood: 'متضايق', orders: 2, total: 1800, refused: 1, channels: ['messenger', 'instagram'], createdFrom: 'orders', conversations: 1 },
  once: { name: 'عميل ج', orders: 1, total: 1000, channels: [], createdFrom: 'orders', conversations: 1 },
  lead: { name: 'عميل د', mood: 'متوسط', orders: 0, total: 0, channels: ['tiktok'], createdFrom: 'manual', conversations: 2 },
  ask: { name: 'عميل هـ', orders: 0, total: 0, channels: ['whatsapp'], createdFrom: 'channel', conversations: 1, manualRating: 4 },
};
const pass = (f) => Object.keys(CU).filter((k) => F.match(CU[k], f));

test('the six filters, their names and their choices are the prompt\'s own', () => {
  eq(F.KEYS, ['moods', 'stars', 'stages', 'orders', 'chans', 'total']);
  eq(F.LABEL, { moods: 'تقييم العميل', stars: 'التقييم', stages: 'الحالة', orders: 'عدد الأوردرات', chans: 'القنوات', total: 'إجمالي الشراء' });
  eq(F.MOODS.map(F.moodLabel), ['جيد', 'متوسط', 'غير جيد']); // the shown names — the saved values stay (1.3)
  eq(F.STAGES, ['استفسار', 'مهتم', 'عميل', 'عميل متكرر', 'VIP']);
  eq(F.STARS.slice().sort(), ['1', '2', '3', '4', '5']);
  eq(F.CHANS.map((c) => c[1]), ['واتساب', 'ماسنجر', 'إنستجرام', 'تيك توك', 'الموقع']);
  eq(F.TOTALS, [['0', 'أكتر من 0'], ['1000', 'أكتر من 1,000'], ['5000', 'أكتر من 5,000']]);
  // the kit's «فلتر» groups carry the same keys and names; the two typed ones say how they are drawn
  const g = F.groups(); eq(g.map((x) => [x.key, x.label]), F.KEYS.map((k) => [k, F.LABEL[k]]));
  assert.equal(g.find((x) => x.key === 'orders').span, true); assert.equal(g.find((x) => x.key === 'total').min, true);
});

test('a filter left empty keeps every customer; between the filters it is AND, inside one it is OR', () => {
  eq(pass({}), ['vip', 'twice', 'once', 'lead', 'ask']); eq(pass(F.blank()), ['vip', 'twice', 'once', 'lead', 'ask']);
  eq(pass({ moods: ['سعيد'] }), ['vip']);
  eq(pass({ moods: ['متوسط'] }), ['once', 'lead', 'ask'], 'a customer nobody rated is «متوسط»');
  eq(pass({ moods: ['سعيد', 'متضايق'] }), ['vip', 'twice']);
  eq(pass({ stages: ['VIP', 'عميل متكرر'] }), ['vip', 'twice']); eq(pass({ stages: ['عميل'] }), ['once']);
  eq(pass({ stages: ['مهتم'] }), ['lead']); eq(pass({ stages: ['استفسار'] }), ['ask']);
  eq(pass({ stages: ['VIP', 'عميل متكرر'], moods: ['متضايق'] }), ['twice'], 'AND between two filters');
});

test('«التقييم» = the stars counted from the orders (the member\'s own when he set one); a customer with no orders has none', () => {
  eq(F.starsOf(CU.vip), '5'); eq(F.starsOf(CU.twice), '4'); // 5 − 1 (one refused) = 4
  eq(F.starsOf(CU.lead), null); eq(F.starsOf(CU.ask), '4', 'the manual rating');
  eq(pass({ stars: ['5'] }), ['vip', 'once']); eq(pass({ stars: ['4'] }), ['twice', 'ask']);
  eq(pass({ stars: ['1', '2', '3'] }), []);
});

test('«عدد الأوردرات» typed from–to (either end may stay empty); «إجمالي الشراء» = more than the number, never equal', () => {
  eq(pass({ orders: ['2', '10'] }), ['twice']); eq(pass({ orders: ['2', ''] }), ['vip', 'twice']); eq(pass({ orders: ['', '1'] }), ['once', 'lead', 'ask']);
  eq(pass({ orders: ['1', '1'] }), ['once']);
  eq(pass({ total: ['0'] }), ['vip', 'twice', 'once']); eq(pass({ total: ['1000'] }), ['vip', 'twice'], '1,000 exactly is not more than 1,000');
  eq(pass({ total: ['5000'] }), ['vip']); eq(pass({ total: ['1799.99'] }), ['vip', 'twice']);
});

test('«القنوات»: the channels he talked to us on, and «الموقع» for whoever came from an order', () => {
  eq(F.chansOf(CU.twice), ['messenger', 'instagram', 'site']); eq(F.chansOf(CU.lead), ['tiktok']);
  eq(pass({ chans: ['whatsapp'] }), ['vip', 'ask']); eq(pass({ chans: ['site'] }), ['vip', 'twice', 'once']);
  eq(pass({ chans: ['tiktok', 'instagram'] }), ['twice', 'lead']);
});

test('clean keeps the known values and the numbers as digits (Arabic digits and the thousands\' comma read); error names a wrong number', () => {
  eq(F.clean({ moods: ['سعيد', 'x', 'سعيد'], stars: [5, '9'], stages: ['VIP', 'ذهبي'], chans: ['site', 'telegram'], orders: ['٢', '١٠'], total: ['٥٬٠٠٠'] }),
    { moods: ['سعيد'], stars: ['5'], stages: ['VIP'], orders: ['2', '10'], chans: ['site'], total: ['5000'] });
  eq(F.clean({ orders: ['', '3'] }).orders, ['', '3']); eq(F.clean({ orders: ['', ''] }).orders, []); eq(F.clean({ total: ['1,250.5'] }).total, ['1250.5']);
  eq(F.clean({ total: ['abc'] }).total, []); eq(F.clean(null), F.blank());
  assert.equal(F.count({ moods: ['سعيد'], total: ['0'] }), 2); assert.equal(F.isEmpty({ orders: ['', ''] }), true); assert.equal(F.isEmpty({ total: ['0'] }), false);
  assert.equal(F.error({ orders: ['2', '5'], total: ['100'] }), null);
  assert.match(F.error({ orders: ['2.5', ''] }), /عدد الأوردرات.*رقم صحيح/); assert.match(F.error({ orders: ['9', '3'] }), /«من» لازم يكون أقل/);
  assert.match(F.error({ total: ['12x'] }), /إجمالي الشراء.*أرقام بس/);
});

test('describe: one line per filter in force, in the shown names', () => {
  eq(F.describe({}), []);
  eq(F.describe({ moods: ['متضايق', 'سعيد'], stars: ['5', '4'], stages: ['VIP'], orders: ['2', '5'], chans: ['site', 'whatsapp'], total: ['5000'] }),
    ['تقييم العميل: غير جيد أو جيد', 'التقييم: 4 نجوم أو 5 نجوم', 'الحالة: VIP', 'عدد الأوردرات: من 2 لـ 5', 'القنوات: الموقع أو واتساب', 'إجمالي الشراء: أكتر من 5,000 ج.م']);
  eq(F.describe({ orders: ['3', ''] }), ['عدد الأوردرات: من 3 وأكتر']); eq(F.describe({ orders: ['', '1'] }), ['عدد الأوردرات: لحد 1']); eq(F.describe({ orders: ['2', '2'] }), ['عدد الأوردرات: 2']);
});

test('fromText: the conditions said in a sentence become the same filters (the assistant builds the report — no model)', () => {
  eq(F.fromText('تقرير عن العملاء VIP اللي اشتروا أكتر من 5000 جنيه من واتساب'), { moods: [], stars: [], stages: ['VIP'], orders: [], chans: ['whatsapp'], total: ['5000'] });
  eq(F.fromText('العملاء اللي تقييمهم غير جيد وعندهم أكتر من 3 أوردرات'), { moods: ['متضايق'], stars: [], stages: [], orders: ['4', ''], chans: [], total: [] });
  eq(F.fromText('عملاء من 2 لـ 5 أوردرات على الموقع').orders, ['2', '5']); eq(F.fromText('عملاء من 2 لـ 5 أوردرات على الموقع').chans, ['site']);
  eq(F.fromText('العملاء المتكررين بـ 5 نجوم').stages, ['عميل متكرر']); eq(F.fromText('العملاء المتكررين بـ 5 نجوم').stars, ['5']);
  eq(F.fromText('عملاء شراء فوق ١٬٠٠٠ ج.م من انستجرام وتيك توك'), { moods: [], stars: [], stages: [], orders: [], chans: ['instagram', 'tiktok'], total: ['1000'] });
  eq(F.fromText('العملاء اللي اشتروا').total, ['0'], '«اللي اشتروا» = more than nothing');
  eq(F.fromText('كل العملاء'), F.blank()); eq(F.fromText(''), F.blank());
});
