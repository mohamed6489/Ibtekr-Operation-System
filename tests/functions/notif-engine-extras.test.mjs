// The alerts' system variables (Safwat 3 Dec — «لو احتاج يضيف متغيرات جديدة يالني و يضيفها»: «يقترحه وأوافق» —
// docs/superpowers/plans/2026-12-05-alert-vars.md): the catalogue's registry (EXTRA_VARS), what fits which alert, what «حفظ» refuses, the
// values the engine fills from an order (orderExtras — never a phone or an address) and the day's, and alerts.meta.x holding only the
// variables the rule's template names — the bell reads them back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const E = await import(new URL('../../supabase/functions/_shared/notif-engine.js', import.meta.url).href);
const C = globalThis.IBNotifCatalog;
const J = (v) => JSON.parse(JSON.stringify(v));
const ORDER = { element: 'orders', type: 'confirm', state: 'غير مؤكد' };
const TICKET = { element: 'tickets', type: 'kind', state: 'leave' };

test('the registry: Arabic names, a meaning each, an order\'s or any alert\'s; never a phone or an address', () => {
  assert.equal(new Set(C.EXTRA_KEYS).size, C.EXTRA_KEYS.length, 'each name once');
  for (const x of C.EXTRA_VARS) {
    assert.match(x.key, /^([ء-ي_]+|SKU)$/, x.key);
    // 'order' / 'all', or the elements / «element.type» it fits (phase 6 — every element's own) — each a real one of the catalogue
    assert.ok(['order', 'all'].includes(x.of) || (Array.isArray(x.of) && x.of.length && x.of.every((s) => { const [e, t] = s.split('.'); return C.el(e) && (!t || C.typeOf(e, t)); })), x.key);
    if (x.perm) assert.ok(Array.isArray(x.perm) && /^[a-z_]+\.[a-z_]+$/.test(x.perm[0]) && ['P', 'F'].includes(x.perm[1]), 'a permission and its level: ' + x.key);
    assert.ok(x.mean && x.en && x.sample, 'meaning, the model\'s words and a sample: ' + x.key);
    assert.ok(!C.VARS.includes(x.key) && !C.MAKER_VARS.includes(x.key) && !C.MAKER_MSG_VARS.includes(x.key), 'no card variable twice: ' + x.key);
  }
  assert.ok(!C.EXTRA_KEYS.some((k) => /تليفون|موبايل|هاتف|عنوان/.test(k)), 'no phone, no address');
  assert.deepEqual(C.extrasFor(TICKET).map((x) => x.key), ['التاريخ', 'نوع_الطلب', 'حالة_الطلب', 'الفريق_المسؤول', 'عمر_الطلب'], 'a request\'s alert: the day and the request\'s own');
  assert.deepEqual(C.extrasFor(ORDER).map((x) => x.of), C.EXTRA_VARS.filter((x) => x.of === 'order' || x.of === 'all').map((x) => x.of), 'an order alert: the order\'s and the day');
  assert.ok(C.extrasFor({ element: 'subs', type: 'delay' }).some((x) => x.key === 'إجمالي_الأوردر') && C.extrasFor({ element: 'subs', type: 'delay' }).some((x) => x.key === 'الرصيد'), 'a sub-order: its order\'s and its maker\'s');
  assert.ok(!C.extrasFor({ element: 'subs', type: 'update' }).some((x) => x.of === 'order'), 'a sub-order\'s log line carries no order');
  assert.deepEqual(C.extrasFor({ element: 'ai', type: 'info' }).map((x) => x.key), ['التاريخ'], 'the assistants: the day only');
  for (const k of ['الرصيد', 'طلب_السحب']) assert.deepEqual(C.EXTRA_VARS.find((x) => x.key === k).perm, ['accounts.view', 'P'], 'money needs the accounts: ' + k);
  assert.ok(C.MAKER_MSG_VARS.every((k) => !C.EXTRA_KEYS.includes(k)), 'the maker\'s own message has none of them');
});

test('under «نص التنبيه»: the added ones that fit after the card\'s; «حفظ» refuses one not added or not for this alert', () => {
  assert.deepEqual(C.varsOf(ORDER), C.VARS, 'nothing added = the card\'s');
  assert.deepEqual(C.varsOf(ORDER, ['المحافظة', 'غريب', 'التاريخ']), C.VARS.concat(['المحافظة', 'التاريخ']), 'the registry\'s order, strangers out');
  assert.deepEqual(C.varsOf(TICKET, ['المحافظة', 'التاريخ']), C.BASE_VARS.concat(['التاريخ']));
  assert.deepEqual(C.tplExtras('{العميل} · {إجمالي_الأوردر}\n{التاريخ} {إجمالي_الأوردر} {غريب}'), ['إجمالي_الأوردر', 'التاريخ']);
  assert.deepEqual(C.tplPending(ORDER, '{العميل} · {المتبقي}', []), { key: 'المتبقي', why: 'off' });
  assert.deepEqual(C.tplPending(TICKET, '{التفاصيل} · {المتبقي}', ['المتبقي']), { key: 'المتبقي', why: 'unfit' });
  assert.equal(C.tplPending(ORDER, '{العميل} · {المتبقي}', ['المتبقي']), null); assert.equal(C.tplPending(ORDER, '', []), null);
});

test('the bell reads meta.x (the registry\'s keys only, no < >); an old alert without it drops the part; the form\'s sample has them', () => {
  const v = C.alertVars({ g: 'customer', gname: 'منى', ost: 'جاري التنفيذ', x: { 'إجمالي_الأوردر': '1,250 ج.م', 'طريقة_الدفع': 'كاش <script>', 'التليفون': '01012345678', 'غريب': 'x' } }, '', '');
  assert.equal(v['إجمالي_الأوردر'], '1,250 ج.م'); assert.equal(v['طريقة_الدفع'], 'كاش script'); assert.equal(v['التليفون'], '', 'meta.x never sets a phone'); assert.equal(v['غريب'], undefined);
  assert.deepEqual(J(C.cardLines('{العميل} · {إجمالي_الأوردر}\nالمحافظة: {المحافظة}', v)), [[{ kind: 'name', text: 'منى' }, { kind: 'text', text: '1,250 ج.م' }]], 'a part whose variable is empty goes');
  const s = C.sampleVars(ORDER, 'غير مؤكد'); assert.equal(s['المحافظة'], 'القاهرة'); assert.equal(C.sampleVars(TICKET, 'x')['المحافظة'], undefined);
  assert.equal(C.render({ name: 'تنبيه', template: 'الإجمالي {إجمالي_الأوردر} · يوم {التاريخ}' }, { ref: 'IB-1', x: { 'إجمالي_الأوردر': '50 ج.م', 'التاريخ': '05/12/2026' } }).body, 'الإجمالي 50 ج.م · يوم 05/12/2026');
});

test('an order\'s values: the money, the payment\'s and the source\'s words, the days in Cairo, the products and the governorate\'s name', () => {
  const states = new Map([['EG-01', 'القاهرة']]);
  const x = E.orderExtras({ total: 1250, deposit: 200, payment_method: 'cod', placed_at: '2026-11-30T23:30:00Z', confirm_at: '2026-12-02T09:00:00Z', bosta_tracking: '78451 20369',
    attr_type: 'utm', utm_source: 'ig', ad_platform: 'meta', customer_state: 'EG-01', customer_address: 'شارع 9', customer_phone: '01012345678' },
  [{ name: 'سلة راتان', qty: 2 }, { name: 'فازة فخار', qty: 1 }, { name: 'لوحة 01012345678', qty: 1 }], states);
  assert.deepEqual(x, { 'إجمالي_الأوردر': '1,250 ج.م', 'المتبقي': '1,050 ج.م', 'العربون': '200 ج.م', 'طريقة_الدفع': 'نقدًا عند الاستلام',
    'تاريخ_الأوردر': '01/12/2026', 'تاريخ_التأكيد': '02/12/2026', 'عدد_القطع': '4 قطع', 'المنتجات': 'سلة راتان × 2، فازة فخار، لوحة',
    'رقم_التتبع': '7845120369', 'مصدر_الأوردر': 'إنستجرام', 'المحافظة': 'القاهرة' }, 'Cairo\'s day (23:30 UTC = the 1st), no phone, no address');
  const y = E.orderExtras({ total: 99.5, deposit: 0, payment_method: 'my-gateway', payment_title: 'تحويل <بنكي>', customer_state: 'EG-99' }, [], states);
  assert.deepEqual(y, { 'إجمالي_الأوردر': '99.50 ج.م', 'المتبقي': '99.50 ج.م', 'طريقة_الدفع': 'تحويل بنكي', 'مصدر_الأوردر': 'الموقع' }, 'an unknown gateway = its title; an unknown code = no governorate; no lines = no pieces');
  assert.equal(E.money(1234567), '1,234,567 ج.م'); assert.equal(E.payKind('paymob-card'), 'card'); assert.equal(E.payKind('souhoola_x'), 'souhoola');
  assert.equal(E.sourceKind('utm', 'facebook.com', ''), 'facebook'); assert.equal(E.sourceKind('organic', 'google', ''), 'organic'); assert.equal(E.sourceKind('typein', '(direct)', ''), 'site');
  // a gateway's title or a product's name with a wallet / phone number — Latin or Arabic-Indic digits — never passes; a name that was only that goes
  const z = E.orderExtras({ total: 10, payment_method: 'my-gateway', payment_title: 'فودافون كاش 010 1234 5678' }, [{ name: '٠١٠١٢٣٤٥٦٧٨', qty: 2 }, { name: 'مرآة 40×180', qty: 1 }], states);
  assert.equal(z['طريقة_الدفع'], 'فودافون كاش'); assert.equal(z['المنتجات'], 'مرآة 40×180'); assert.equal(z['عدد_القطع'], '3 قطع');
  assert.ok(!/[\d٠-٩]{9}/.test(JSON.stringify(z).replace(/[\s-]/g, '')), 'no run of nine digits anywhere');
  const many = E.orderExtras({ total: 10 }, Array.from({ length: 9 }, (_, i) => ({ name: 'منتج ' + i, qty: 1 })), states);
  assert.match(many['المنتجات'], /منتج 5 و3 تانيين$/); assert.deepEqual(E.orderExtras(null, [], states), {});
  assert.deepEqual(E.dayExtras('2026-12-05'), { 'التاريخ': '05/12/2026' }); assert.deepEqual(E.dayExtras('x'), {});
});

test('the engine writes in meta.x only what the template names; the body has the values; no template = nothing more', () => {
  const roles = [{ id: 'admin', permissions: {} }]; const members = [{ id: 'a', role_id: 'admin', status: 'active' }];
  const rule = { id: 'r1', section_id: 's1', name: 'غير مؤكد', ...ORDER, at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'], channels: ['bell'],
    template: '{العميل} · {إجمالي_الأوردر}\nيوم {التاريخ} · {المحافظة}' };
  const ent = { id: 'o:1', name: 'منى', ref: 'IB-1', state: 'غير مؤكد', line: 'x', entity: 'orders/1', group: { g: 'customer', id: '1', name: 'منى' },
    o: { status: 'غير مؤكد', dl: 'ok', subs: 1, late: [], risk: [], mk: [], x: { 'إجمالي_الأوردر': '1,250 ج.م', 'طريقة_الدفع': 'فيزا', 'المحافظة': 'القاهرة' } } };
  const p = E.writePlan({ rule, ents: [ent], existing: [], members, roles, now: '2026-12-05T08:00:00Z', clock: { day: '2026-12-05', min: 600, ms: Date.parse('2026-12-05T08:00:00Z') } });
  const row = p.inserts[0];
  assert.deepEqual(row.meta.x, { 'إجمالي_الأوردر': '1,250 ج.م', 'التاريخ': '05/12/2026', 'المحافظة': 'القاهرة' }, 'the payment is not named — not kept');
  assert.equal(row.body, 'منى · 1,250 ج.م\nيوم 05/12/2026 · القاهرة');
  const plain = E.writePlan({ rule: { ...rule, template: '' }, ents: [ent], existing: [], members, roles, now: '2026-12-05T08:00:00Z' });
  assert.equal(plain.inserts[0].meta.x, undefined, 'the card\'s default template names none');
  assert.ok(!JSON.stringify(row.meta).match(/01\d{9}/), 'no phone in the meta');
});

// the auto-reply's phase 6 (Safwat 13 Dec «كل العناصر»): every element's own variables — money (the maker's balance and his withdrawal)
// leaves the member who cannot see the accounts
test('phase 6: a maker\'s alert carries his balance to who sees the accounts only; the rest carry his other variables', () => {
  const roles = [{ id: 'admin', permissions: {} }, { id: 'vf', permissions: { 'vendors.view': 'F', 'accounts.view': 'N' } }, { id: 'acc', permissions: { 'vendors.view': 'F', 'accounts.view': 'P' } }];
  const members = [{ id: 'a', role_id: 'vf', status: 'active' }, { id: 'b', role_id: 'acc', status: 'active' }];
  const rule = { id: 'r2', section_id: 's1', name: 'متأخر', element: 'makers', type: 'making', state: 'late', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['vf', 'acc'], channels: ['bell'],
    template: '{المبتكر} · {الرصيد} · {ميعاد_التحويل}' };
  const ent = { id: 'mk:late:v1', name: 'Art Craft', state: 'متأخر', line: 'x', entity: 'makers', group: { g: 'vendor', id: 'v1', name: 'Art Craft' },
    x: { 'الرصيد': '2,450 ج.م ليه', 'ميعاد_التحويل': 'يوم 16 ديسمبر' } };
  const p = E.writePlan({ rule, ents: [ent], existing: [], members, roles, now: '2026-12-13T08:00:00Z', clock: { day: '2026-12-13', min: 600, ms: Date.parse('2026-12-13T08:00:00Z') } });
  const of = (u) => p.inserts.find((r) => r.user_id === u);
  assert.deepEqual(of('b').meta.x, { 'الرصيد': '2,450 ج.م ليه', 'ميعاد_التحويل': 'يوم 16 ديسمبر' });
  assert.deepEqual(of('a').meta.x, { 'ميعاد_التحويل': 'يوم 16 ديسمبر' }, 'no accounts = no balance');
  assert.ok(!/2,450/.test(of('a').title + ' ' + (of('a').body || '')), 'nor in the text');
});

test('phase 6: the element variables fit their rules (and the AI is told what each holds)', () => {
  const keys = (r) => C.extrasFor(r).map((x) => x.key);
  assert.ok(keys({ element: 'products', type: 'stock' }).includes('السعر') && keys({ element: 'inventory', type: 'lost' }).includes('مبتكر_المنتج'));
  assert.ok(keys({ element: 'team', type: 'status' }).includes('ساعات_النهارده') && !keys({ element: 'team', type: 'status' }).includes('الرصيد'));
  assert.ok(keys({ element: 'accounts', type: 'real' }).includes('الحساب') && !keys({ element: 'accounts', type: 'expenses' }).includes('الحساب'));
  assert.ok(keys({ element: 'messages', type: 'customers' }).includes('مستني_من') && keys({ element: 'autoreply', type: 'approvals' }).includes('المهلة'));
  assert.ok(!keys({ element: 'customers', type: 'order_status' }).includes('الرصيد'), 'the customer\'s own message has its own variables');
  const s = C.sampleVars({ element: 'makers', type: 'accounts', state: 'withdraw' }, 'طلب سحب');
  assert.equal(s['الرصيد'], '2,450 ج.م ليه', 'the form\'s preview shows a sample of each');
});
