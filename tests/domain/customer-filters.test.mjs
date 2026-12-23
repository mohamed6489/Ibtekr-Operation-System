// The customers' filters, one list for three places (app/js/pages/customer-filters.js — Safwat 1 Dec [#2, #5, #6, #7], dec1-requests 4.2):
// the customers' element of a report, the customers' table and a segment's conditions take the same filters under the same names.
// Safwat 2 Dec (his drawing of the customers' element — docs/superpowers/plans/2026-12-02-customers-element.md): eleven of them.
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
const TODAY = '2026-12-02';
const pass = (f, list = CU) => Object.keys(list).filter((k) => F.match(list[k], f, TODAY));
const C = loadUmd(new URL('../../app/js/pages/notif-catalog.js', import.meta.url));

test('the eleven filters, their names and their choices are the drawing\'s own', () => {
  eq(F.KEYS, ['chans', 'moods', 'stages', 'total', 'orders', 'stars', 'team', 'last_order', 'last_active', 'pay', 'confirm']);
  eq(F.LABEL, { chans: 'القنوات', moods: 'تقييم العميل', stages: 'الحالة', total: 'إجمالي الشراء', orders: 'عدد الأوردرات', stars: 'التقييم', team: 'تقييم الفريق',
    last_order: 'آخر أوردر', last_active: 'آخر نشاط', pay: 'طريقة الدفع', confirm: 'حالة التأكيد' });
  eq([F.TYPE_LABEL.stages, F.TYPE_LABEL.stars, F.TYPE_LABEL.chans], ['حالة العميل', 'التقييم التلقائي', 'القنوات'], 'a report names two of them in the drawing\'s words');
  eq(F.MOODS.map(F.moodLabel), ['جيد', 'متوسط', 'غير جيد']); // the shown names — the saved values stay (1.3)
  eq(F.STAGES, ['استفسار', 'مهتم', 'عميل', 'عميل متكرر', 'VIP']);
  eq(F.CHANS.map((c) => c[1]), ['إكس', 'سناب شات', 'فيسبوك', 'إنستجرام', 'تيك توك', 'جوجل', 'أورجانيك', 'واتساب', 'الموقع']);
  eq(F.RANGES, [['1-3', 'من 1 إلى 3'], ['3-4', 'من 3 إلى 4'], ['4-5', 'من 4 إلى 5']]);
  eq(F.PAYS, [['cod', 'نقدًا عند الاستلام'], ['card', 'فيزا'], ['souhoola', 'سهولة (تسهيل نقدي)'], ['installments', 'تقسيط بنكي'], ['wallet', 'محفظة إلكترونية']]);
  eq(F.CONFIRMS, [['deposit', 'بعربون'], ['nodeposit', 'بدون عربون']]);
  eq([F.NUM_OPS, F.DAY_OPS], [[['gt', 'أكبر من'], ['lt', 'أصغر من']], [['before', 'عدد الأيام قبل'], ['within', 'خلال مدة محددة']]]);
  // the kit's «فلتر» groups: the same keys and names in the table's order; a number's two typed, the days beside a period
  const g = F.groups(); eq(g.map((x) => x.key).slice().sort(), F.KEYS.slice().sort()); g.forEach((x) => assert.equal(x.label, F.LABEL[x.key]));
  eq(g.map((x) => x.key), ['chans', 'moods', 'stages', 'orders', 'total', 'last_order', 'stars', 'team', 'last_active', 'pay', 'confirm']);
  eq([g.find((x) => x.key === 'orders').span, g.find((x) => x.key === 'total').labels], [true, ['أكبر من', 'أصغر من']]);
  eq([g.find((x) => x.key === 'last_order').range, g.find((x) => x.key === 'last_active').days], [true, 'عدد الأيام قبل']);
});

test('the catalogue\'s «العملاء» carries the same data types and states (a report\'s «نوع البيانات» › «الوضع»)', () => {
  // a report's data types — the element's alert types («حالة الأوردر الرئيسي» / «الفرعي», 0217) are the alerts' only
  const el = { types: C.reportTypes('customers') };
  eq(el.types.map((t) => [t.id, t.label, t.states.map((s) => [s.id, s.label])]), F.TYPES.map((t) => [t.id, t.label, t.states]));
  eq(el.types.map((t) => t.label), ['كل العملاء', 'القنوات', 'تقييم العميل', 'حالة العميل', 'إجمالي الشراء', 'عدد الأوردرات', 'التقييم التلقائي', 'تقييم الفريق', 'آخر أوردر', 'آخر نشاط', 'طريقة الدفع', 'حالة التأكيد']);
  // «تقييم العميل» follows the names the admin gave (the settings' list), the saved values stay
  eq(C.statesOf('customers', 'moods', { mood: [['سعيد', 'ممتاز'], ['متوسط', 'متوسط'], ['متضايق', 'زعلان']] }).map((s) => [s.id, s.label]), [['سعيد', 'ممتاز'], ['متوسط', 'متوسط'], ['متضايق', 'زعلان']]);
  // every type's id passes the saved report's check (lower case, no «-»)
  el.types.forEach((t) => assert.match(t.id, /^[a-z][a-z0-9_]{0,23}$/));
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

test('«التقييم» = the rating counted from the orders (the member\'s own when he set one), in the drawing\'s three ranges; «تقييم الفريق» = the team\'s average', () => {
  eq([F.rateOf(CU.vip), F.rateOf(CU.twice), F.rateOf(CU.lead), F.rateOf(CU.ask)], [5, 4, null, 4]); // 5 − 1 (one refused) = 4; the manual rating
  eq([F.starsOf(CU.vip), F.starsOf(CU.lead)], ['5', null]);
  eq(pass({ stars: ['4-5'] }), ['vip', 'twice', 'once', 'ask']); eq(pass({ stars: ['3-4'] }), ['twice', 'ask'], 'both ends are in the range: 4 is in 3–4 and in 4–5');
  eq(pass({ stars: ['1-3'] }), []); eq(pass({ stars: ['1-3', '4-5'] }), ['vip', 'twice', 'once', 'ask']);
  eq(pass({ stars: ['5'] }), ['vip', 'once'], 'the stars one by one — kept before the drawing — still read'); eq(pass({ stars: ['4'] }), ['twice', 'ask']);
  const T = { high: { ratingCount: 2, ratingSat: 5, ratingManners: 4 }, mid: { ratingCount: 1, ratingSat: 3, ratingManners: 3.4 }, low: { ratingCount: 3, ratingSat: 1, ratingManners: 2 }, none: { ratingCount: 0 } };
  eq(Object.keys(T).map((k) => F.teamOf(T[k])), [4.5, 3.2, 1.5, null]);
  eq(pass({ team: ['4-5'] }, T), ['high']); eq(pass({ team: ['3-4'] }, T), ['mid']); eq(pass({ team: ['1-3'] }, T), ['low'], 'a customer nobody rated passes no range');
});

test('«إجمالي الشراء» and «عدد الأوردرات»: «أكبر من» / «أصغر من» a number typed — never equal; both = between them', () => {
  eq(pass({ total: ['gt:0'] }), ['vip', 'twice', 'once']); eq(pass({ total: ['gt:1000'] }), ['vip', 'twice'], '1,000 exactly is not more than 1,000');
  eq(pass({ total: ['lt:1000'] }), ['lead', 'ask']); eq(pass({ total: ['gt:999.99', 'lt:5000'] }), ['twice', 'once']);
  eq(pass({ orders: ['gt:1'] }), ['vip', 'twice']); eq(pass({ orders: ['lt:2'] }), ['once', 'lead', 'ask']); eq(pass({ orders: ['gt:0', 'lt:3'] }), ['twice', 'once']);
  // what was kept before the drawing keeps its meaning: orders from 2 to 10, total more than 1,000
  eq(pass({ orders: ['2', '10'] }), ['twice']); eq(pass({ orders: ['', '1'] }), ['once', 'lead', 'ask']); eq(pass({ orders: ['1', '1'] }), ['once']); eq(pass({ total: ['1000'] }), ['vip', 'twice']);
});

test('«القنوات»: where he talked to us (ماسنجر = فيسبوك) and where his orders came from; before the sources are read an order is «الموقع»', () => {
  eq(F.chansOf(CU.twice), ['facebook', 'instagram', 'site']); eq(F.chansOf(CU.lead), ['tiktok']);
  eq(pass({ chans: ['whatsapp'] }), ['vip', 'ask']); eq(pass({ chans: ['site'] }), ['vip', 'twice', 'once']);
  eq(pass({ chans: ['tiktok', 'instagram'] }), ['twice', 'lead']); eq(pass({ chans: ['messenger'] }), ['twice'], '«ماسنجر» kept before reads as «فيسبوك»');
  // 0199: the sources of his orders — «الموقع» is then a direct order only
  const S = { ad: { orders: 1, channels: ['whatsapp'], sources: ['facebook', 'organic'] }, direct: { orders: 2, channels: [], sources: ['site', 'google'] }, none: { orders: 0, channels: ['messenger'], sources: [] } };
  eq(Object.keys(S).map((k) => F.chansOf(S[k])), [['facebook', 'organic', 'whatsapp'], ['google', 'site'], ['facebook']]);
  eq(pass({ chans: ['site'] }, S), ['direct']); eq(pass({ chans: ['facebook'] }, S), ['ad', 'none']); eq(pass({ chans: ['organic', 'google'] }, S), ['ad', 'direct']); eq(pass({ chans: ['x', 'snapchat'] }, S), []);
});

test('«آخر أوردر» / «آخر نشاط»: «عدد الأيام قبل» = that many days ago or more; «خلال مدة محددة» = a period of the system or from–to; both hold together', () => {
  const D = { fresh: { lastOrderAt: '2026-11-30T10:00:00Z', lastActive: '2026-12-01T08:00:00Z' }, month: { lastOrderDays: 32, lastActive: '2026-11-20T08:00:00Z' }, old: { lastOrderAt: '2026-08-01T10:00:00Z', lastActive: '2026-08-02T08:00:00Z' }, never: { lastActive: '2026-12-02T01:00:00Z' } };
  eq(pass({ last_order: ['before:30'] }, D), ['month', 'old'], 'a customer with no order passes nothing on «آخر أوردر»');
  eq(pass({ last_order: ['before:2'] }, D), ['fresh', 'month', 'old']); eq(pass({ last_order: ['before:3'] }, D), ['month', 'old']);
  eq(pass({ last_order: ['within:last7'] }, D), ['fresh']); eq(pass({ last_order: ['within:last60'] }, D), ['fresh', 'month']);
  eq(pass({ last_order: ['within:2026-08-01..2026-08-31'] }, D), ['old']); eq(pass({ last_order: ['within:2026-11-01..'] }, D), ['fresh']); eq(pass({ last_order: ['within:..2026-10-31'] }, D), ['month', 'old']);
  eq(pass({ last_order: ['before:30', 'within:last60'] }, D), ['month'], 'between 30 and 60 days ago');
  eq(pass({ last_active: ['within:today'] }, D), ['never']); eq(pass({ last_active: ['within:yesterday'] }, D), ['fresh']); eq(pass({ last_active: ['before:10'] }, D), ['month', 'old']);
  eq(F.presetRange('last7', TODAY), { from: '2026-11-26', to: '2026-12-02' }); eq(F.presetRange('lastMonth', TODAY), { from: '2026-11-01', to: '2026-11-30' });
  eq(F.presetRange('thisMonth', TODAY), { from: '2026-12-01', to: '2026-12-02' }); eq(F.presetRange('yesterday', TODAY), { from: '2026-12-01', to: '2026-12-01' });
});

test('«طريقة الدفع» and «حالة التأكيد»: what his orders say of him (0199) — before they are read nobody passes them', () => {
  const P = { cash: { payments: ['cod'], confirms: [] }, both: { payments: ['card', 'cod'], confirms: ['deposit'] }, inst: { payments: ['installments'], confirms: ['nodeposit', 'deposit'] }, unread: {} };
  eq(pass({ pay: ['cod'] }, P), ['cash', 'both']); eq(pass({ pay: ['card', 'installments'] }, P), ['both', 'inst']); eq(pass({ pay: ['wallet'] }, P), []);
  eq(pass({ confirm: ['deposit'] }, P), ['both', 'inst']); eq(pass({ confirm: ['nodeposit'] }, P), ['inst']); eq(pass({ pay: ['cod'], confirm: ['deposit'] }, P), ['both']);
  eq([F.paysOf(P.unread), F.confirmsOf(P.unread)], [[], []]);
  eq([F.payLabel('card'), F.payLabel('other'), F.confirmLabel('nodeposit'), F.chanLabel('x')], ['فيزا', 'أخرى', 'بدون عربون', 'إكس']);
});

test('facets: how many customers each choice gives (Safwat 23 Dec — the number beside it in «فلتر») — the other filters narrow it, the picks of its own list do not', () => {
  const list = Object.values(CU); const on = (o) => Object.fromEntries(Object.entries(o).filter(([, n]) => n)); // the ones with anybody
  const g = F.facets(list, {}, TODAY);
  eq(Object.keys(g), ['chans', 'moods', 'stages', 'stars', 'team', 'pay', 'confirm'], 'the lists of choices only — a number typed has none');
  for (const x of F.groups().filter((q) => g[q.key])) eq(Object.keys(g[x.key]).slice().sort(), x.options.map((o) => o[0]).slice().sort(), x.key + ': every choice has its number, 0 among them');
  eq([on(g.chans), on(g.moods), on(g.stars), on(g.pay)], [{ facebook: 1, instagram: 1, tiktok: 1, whatsapp: 2, site: 3 }, { 'سعيد': 1, 'متوسط': 3, 'متضايق': 1 }, { '3-4': 2, '4-5': 4 }, {}]); // 4 is in 3–4 and in 4–5
  eq(g.stages, { 'استفسار': 1, 'مهتم': 1, 'عميل': 1, 'عميل متكرر': 1, VIP: 1 });
  const w = F.facets(list, { chans: ['whatsapp'] }, TODAY); eq(w.chans, g.chans, 'inside a list it is OR: another channel still tells its own'); eq([on(w.moods), on(w.stages)], [{ 'سعيد': 1, 'متوسط': 1 }, { 'استفسار': 1, VIP: 1 }]);
  const two = F.facets(list, { chans: ['whatsapp'], moods: ['سعيد'] }, TODAY); eq([on(two.chans), on(two.moods), on(two.stages)], [{ whatsapp: 1, site: 1 }, { 'سعيد': 1, 'متوسط': 1 }, { VIP: 1 }]);
  eq(on(F.facets(list, { total: ['gt:1000'] }, TODAY).chans), { facebook: 1, instagram: 1, whatsapp: 1, site: 2 }, 'a number typed narrows every list');
  // a payment kept twice counts him once, and one the list does not name is in no choice
  eq(on(F.facets([{ payments: ['cod', 'cod', 'other', 'constructor'] }], {}, TODAY).pay), { cod: 1 }); eq(on(F.facets(null, {}, TODAY).chans), {});
  // whatever is on: a choice's number = how many pass when it is the only one picked in its list
  const P = Object.assign({}, CU, { cash: { orders: 1, total: 700, payments: ['cod'], confirms: ['nodeposit'], sources: ['facebook'], lastOrderAt: '2026-11-30T10:00:00Z', lastActive: '2026-12-01T08:00:00Z', ratingCount: 1, ratingSat: 3, ratingManners: 4 }, both: { mood: 'سعيد', orders: 3, total: 4000, payments: ['card', 'cod'], confirms: ['deposit'], sources: ['site'], lastOrderAt: '2026-08-01T10:00:00Z' } });
  for (const f of [{}, { pay: ['cod'] }, { chans: ['site', 'facebook'], confirm: ['deposit'] }, { last_order: ['before:30'] }, { stars: ['5'], orders: ['gt:0'] }, { team: ['3-4'], last_active: ['within:last7'] }, { stages: ['VIP'], moods: ['متضايق'] }]) {
    const n = F.facets(Object.values(P), f, TODAY); for (const k of Object.keys(n)) for (const v of Object.keys(n[k])) assert.equal(n[k][v], pass(Object.assign({}, f, { [k]: [v] }), P).length, JSON.stringify(f) + ' › ' + k + ': ' + v); }
});

test('clean keeps the known values and the numbers as digits (Arabic digits and the thousands\' comma read); error names a wrong number', () => {
  eq(F.compact({ moods: ['سعيد', 'x', 'سعيد'], stars: [5, '9', '1-3'], stages: ['VIP', 'ذهبي'], chans: ['site', 'telegram', 'messenger'], orders: ['gt:٢', 'lt:١٠'], total: ['gt:٥٬٠٠٠'], team: ['4-5', '5'], pay: ['card', 'btc'], confirm: ['deposit', 'x'],
    last_order: ['before:٣٠', 'within:last30', 'after:2'], last_active: ['within:2026-11-01..2026-11-30'] }),
  { chans: ['site', 'facebook'], moods: ['سعيد'], stages: ['VIP'], total: ['gt:5000'], orders: ['gt:2', 'lt:10'], stars: ['5', '1-3'], team: ['4-5'], last_order: ['before:30', 'within:last30'], last_active: ['within:2026-11-01..2026-11-30'], pay: ['card'], confirm: ['deposit'] });
  eq(F.clean({ orders: ['', '3'] }).orders, ['lt:4']); eq(F.clean({ orders: ['2', '5'] }).orders, ['gt:1', 'lt:6'], 'from 2 to 5 = more than 1 and less than 6'); eq(F.clean({ orders: ['0', ''] }).orders, []);
  eq(F.clean({ orders: ['', ''] }).orders, []); eq(F.clean({ total: ['1,250.5'] }).total, ['gt:1250.5']); eq(F.clean({ total: ['gt:abc'] }).total, []); eq(F.clean({ total: ['lt:1,250.5', 'gt:10'] }).total, ['gt:10', 'lt:1250.5']);
  eq(F.clean({ last_order: ['within:..', 'within:someday', 'within:2026-12-01..2026-11-01', 'before:x'] }).last_order, []); eq(F.clean(null), F.blank());
  assert.equal(F.count({ moods: ['سعيد'], total: ['gt:0'] }), 2); assert.equal(F.isEmpty({ orders: ['', ''] }), true); assert.equal(F.isEmpty({ total: ['gt:0'] }), false);
  assert.equal(F.error({ orders: ['gt:2', 'lt:5'], total: ['gt:100'], last_order: ['before:30', 'within:last7'] }), null);
  assert.match(F.error({ orders: ['gt:2.5'] }), /عدد الأوردرات.*رقم صحيح/); assert.match(F.error({ orders: ['gt:9', 'lt:3'] }), /«أكبر من» لازم يكون أقل من «أصغر من»/);
  assert.match(F.error({ total: ['gt:12x'] }), /إجمالي الشراء.*أرقام بس/); assert.match(F.error({ last_active: ['before:1.5'] }), /آخر نشاط.*عدد الأيام/);
  assert.match(F.error({ last_order: ['within:..'] }), /آخر أوردر.*«من» أو «لحد»/); assert.match(F.error({ last_order: ['within:2026-12-05..2026-12-01'] }), /«من» لازم يكون قبل «لحد»/);
});

test('describe: one line per filter in force, in the shown names and the drawing\'s words', () => {
  eq(F.describe({}), []);
  eq(F.describe({ moods: ['متضايق', 'سعيد'], stars: ['4-5', '1-3'], stages: ['VIP'], orders: ['gt:2', 'lt:5'], chans: ['site', 'whatsapp'], total: ['gt:5000'], team: ['3-4'], pay: ['card', 'cod'], confirm: ['nodeposit'],
    last_order: ['before:30'], last_active: ['within:last7'] }),
  ['القنوات: الموقع أو واتساب', 'تقييم العميل: غير جيد أو جيد', 'الحالة: VIP', 'إجمالي الشراء: أكبر من 5,000 ج.م', 'عدد الأوردرات: أكبر من 2 وأصغر من 5', 'التقييم: من 1 إلى 3 أو من 4 إلى 5', 'تقييم الفريق: من 3 إلى 4',
    'آخر أوردر: من 30 يوم أو أكتر', 'آخر نشاط: خلال آخر 7 أيام', 'طريقة الدفع: فيزا أو نقدًا عند الاستلام', 'حالة التأكيد: بدون عربون']);
  eq(F.describe({ orders: ['lt:3'] }), ['عدد الأوردرات: أصغر من 3']); eq(F.describe({ last_order: ['within:2026-11-01..2026-11-30'] }), ['آخر أوردر: خلال 01/11/2026 – 30/11/2026']);
  eq(F.describe({ last_order: ['before:30', 'within:2026-11-01..'] }), ['آخر أوردر: من 30 يوم أو أكتر وخلال من 01/11/2026']);
  eq([F.stateLabel('total', 'gt:1000'), F.stateLabel('orders', 'lt:3'), F.stateLabel('total', 'gt'), F.stateLabel('last_order', 'before'), F.stateLabel('last_active', 'within:thisMonth'), F.stateLabel('pay', 'wallet'), F.stateLabel('moods', 'متضايق'), F.stateLabel('list', 'all')],
    ['أكبر من 1,000 ج.م', 'أصغر من 3', 'أكبر من', 'عدد الأيام قبل', 'خلال هذا الشهر', 'محفظة إلكترونية', 'غير جيد', 'كل العملاء']);
});

test('a report\'s parts: each filter its own part — the parts of one report make the filters together, and back', () => {
  const parts = [{ element: 'customers', type: 'chans', states: ['facebook', 'instagram'], items: [] }, { element: 'customers', type: 'total', states: ['gt:1000', 'lt:5000'], items: [] },
    { element: 'orders', type: 'delay', states: ['late'], items: [] }, { element: 'customers', type: 'last_order', states: ['before:30'], items: [] }, { element: 'customers', type: 'pay', states: ['card'], items: [] }];
  eq(F.compact(F.fromParts(parts)), { chans: ['facebook', 'instagram'], total: ['gt:1000', 'lt:5000'], last_order: ['before:30'], pay: ['card'] });
  eq(F.toParts(F.fromParts(parts)), parts.filter((p) => p.element === 'customers'), 'in the drawing\'s order');
  eq(F.toParts({}), [{ element: 'customers', type: 'list', states: ['all'], items: [] }], 'no filter = «كل العملاء»');
  // a part kept before the drawing («كل العملاء» with its filters together) reads the same; two parts of one type add up, a number's op once
  eq(F.compact(F.fromParts([{ element: 'customers', type: 'list', states: ['all'], filters: { moods: ['سعيد'], orders: ['2', '5'], total: ['1000'] } }])), { moods: ['سعيد'], total: ['gt:1000'], orders: ['gt:1', 'lt:6'] });
  eq(F.compact(F.fromParts([{ element: 'customers', type: 'chans', states: ['x'] }, { element: 'customers', type: 'chans', states: ['site', 'x'] }, { element: 'customers', type: 'total', states: ['gt:100'] }, { element: 'customers', type: 'total', states: ['gt:900'] }])),
    { chans: ['x', 'site'], total: ['gt:900'] });
  // the form's part: the ops picked in «الوضع», what was typed beside them — and back as it is kept
  eq(F.partOpen({ element: 'customers', type: 'total', states: ['gt:1000', 'lt:5000'] }), { element: 'customers', type: 'total', states: ['gt', 'lt'], vals: { gt: '1000', lt: '5000' }, items: [] });
  eq(F.partOpen({ element: 'customers', type: 'last_active', states: ['within:last30'] }), { element: 'customers', type: 'last_active', states: ['within'], vals: { within: 'last30' }, items: [] });
  eq(F.partOpen({ element: 'customers', type: 'chans', states: ['messenger', 'site', 'nope'] }), { element: 'customers', type: 'chans', states: ['facebook', 'site'], items: [] });
  eq(F.partSpec({ element: 'customers', type: 'total', states: ['lt', 'gt'], vals: { gt: '١٬٠٠٠', lt: '5000' } }), { element: 'customers', type: 'total', states: ['gt:1000', 'lt:5000'], items: [] });
  eq(F.partSpec({ element: 'customers', type: 'last_order', states: ['before', 'within'], vals: { before: '30', within: '2026-11-01..2026-11-30' } }).states, ['before:30', 'within:2026-11-01..2026-11-30']);
  eq(F.partSpec({ element: 'customers', type: 'pay', states: ['card', 'cod'] }), { element: 'customers', type: 'pay', states: ['card', 'cod'], items: [] });
  assert.equal(F.partError({ type: 'pay', states: ['card'] }), ''); assert.equal(F.partError({ type: 'total', states: ['gt'], vals: { gt: '100' } }), '');
  assert.match(F.partError({ type: 'total', states: ['gt', 'lt'], vals: { gt: '100' } }), /إجمالي الشراء.*اكتب الرقم.*«أصغر من»/); assert.match(F.partError({ type: 'orders', states: ['gt'], vals: { gt: '1.5' } }), /رقم صحيح/);
  assert.match(F.partError({ type: 'last_order', states: ['within'], vals: {} }), /اختار المدة/); assert.match(F.partError({ type: 'last_order', states: ['before'], vals: { before: 'x' } }), /عدد الأيام/);
});

test('the kit\'s «فلتر»: a number\'s two as [أكبر من, أصغر من], the days as [من, لحد, عدد الأيام] — and back to the filters', () => {
  const f = { chans: ['x'], total: ['gt:1000'], orders: ['gt:1', 'lt:6'], last_order: ['before:30', 'within:2026-11-01..2026-11-30'], last_active: ['before:7'] };
  const m = F.toMenu(f);
  eq([m.chans, m.total, m.orders, m.last_order, m.last_active, m.pay], [['x'], ['1000', ''], ['1', '6'], ['2026-11-01', '2026-11-30', '30'], ['', '', '7'], []]);
  eq(F.compact(F.clean(F.fromMenu(m))), f);
  eq(F.clean(F.fromMenu({ total: ['', '500'], last_order: ['2026-11-01', '', ''], orders: ['x', ''] })), Object.assign(F.blank(), { total: ['lt:500'], last_order: ['within:2026-11-01..'] }));
  assert.match(F.error(F.fromMenu({ orders: ['x', ''] })), /عدد الأوردرات/);
});

test('fromText: the conditions said in a sentence become the same filters (the assistant builds the report — no model)', () => {
  const said = (t) => F.compact(F.fromText(t));
  eq(said('تقرير عن العملاء VIP اللي اشتروا أكتر من 5000 جنيه من واتساب'), { chans: ['whatsapp'], stages: ['VIP'], total: ['gt:5000'] });
  eq(said('العملاء اللي تقييمهم غير جيد وعندهم أكتر من 3 أوردرات'), { moods: ['متضايق'], orders: ['gt:3'] });
  eq(said('عملاء من 2 لـ 5 أوردرات على الموقع'), { chans: ['site'], orders: ['gt:1', 'lt:6'] });
  eq(said('العملاء المتكررين بـ 5 نجوم'), { stages: ['عميل متكرر'], stars: ['5'] });
  eq(said('عملاء شراء فوق ١٬٠٠٠ ج.م من انستجرام وتيك توك'), { chans: ['instagram', 'tiktok'], total: ['gt:1000'] });
  eq(said('عملاء اشتروا أقل من 500 جنيه من فيسبوك وجوجل'), { chans: ['facebook', 'google'], total: ['lt:500'] });
  eq(said('العملاء اللي دفعوا فيزا أو تقسيط بعربون'), { pay: ['card', 'installments'], confirm: ['deposit'] });
  eq(said('عملاء كاش من غير عربون مااشتروش من 30 يوم'), { last_order: ['before:30'], pay: ['cod'], confirm: ['nodeposit'] });
  eq(said('العملاء اللي اشتروا في آخر 30 يوم'), { total: ['gt:0'], last_order: ['within:last30'] });
  eq(said('العملاء اللي اشتروا'), { total: ['gt:0'] }, '«اللي اشتروا» = more than nothing');
  eq(F.fromText('كل العملاء'), F.blank()); eq(F.fromText(''), F.blank());
});
