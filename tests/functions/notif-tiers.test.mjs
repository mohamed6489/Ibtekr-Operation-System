// شرايح قيمة الأوردر (صفوت 20 ديسمبر — «المستخدم يقدر يضيف قيم مختلفة برسايل مختلفة»؛ docs/superpowers/plans/2026-12-20-order-value-tiers.md):
// «أوردر جديد» بياخد قايمة شرايح متصلة، كل شريحة برسالتها — أول واحدة من 0، نهاية كل واحدة = بداية اللي بعدها، والأخيرة «فيما فوق».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue as C } from '../../supabase/functions/_shared/notif-engine.js';

const RULE = { id: 'r1', name: 'أوردرك وصلنا', element: 'customers', type: 'order_status', state: 'new', at: '09:00', instant: true, repeat: '24h', days: [], show: 'until_state', hours: 0,
  roles: [], channels: ['whatsapp'], template: '', mode: 'single', conds: [], customer_tpl: 'أهلًا {العميل} — أوردرك {رقم_الأوردر}', active: true };
const TIERS = [{ to: 500, tpl: 'صغير {رقم_الأوردر}' }, { to: 2000, tpl: 'متوسط {رقم_الأوردر}' }, { to: null, tpl: 'كبير {رقم_الأوردر}' }];
const ent = (val) => ({ id: 'cus:o:4512:new', ref: '4512', state: 'أوردر جديد', val, group: { g: 'customer', id: '4512', name: 'منى أحمد علي' },
  x: { 'المنتجات': 'سلة راتان', 'إجمالي_الأوردر': '1,250 ج.م' } });

test('tiersOf: the saved tiers, else the old limit as two, else none — and never on another state', () => {
  assert.deepEqual(C.tiersOf({ ...RULE, customer_tiers: TIERS }), TIERS);
  assert.deepEqual(C.tiersOf({ ...RULE, customer_min: 2000, customer_tpl_low: 'صغير' }), [{ to: 2000, tpl: 'صغير' }, { to: null, tpl: '' }], '0263 reads as two tiers');
  assert.deepEqual(C.tiersOf({ ...RULE, customer_tiers: TIERS, customer_min: 900 }), TIERS, 'the tiers win over the old pair');
  assert.deepEqual(C.tiersOf(RULE), []);
  assert.deepEqual(C.tiersOf({ ...RULE, state: 'قيد الشحن', customer_tiers: TIERS }), [], 'another state takes no tiers');
  assert.deepEqual(C.tiersOf({ ...RULE, element: 'orders', type: 'status', customer_tiers: TIERS }), []);
  assert.deepEqual(C.tiersOf(null), []);
});

test('tierOf: the first tier the value is under — its top is the next one\'s start', () => {
  const R = { ...RULE, customer_tiers: TIERS };
  assert.equal(C.tierOf(R, 0).tpl, 'صغير {رقم_الأوردر}');
  assert.equal(C.tierOf(R, 499.5).tpl, 'صغير {رقم_الأوردر}');
  assert.equal(C.tierOf(R, 500).tpl, 'متوسط {رقم_الأوردر}', 'the top itself belongs to the tier after it');
  assert.equal(C.tierOf(R, 1999).tpl, 'متوسط {رقم_الأوردر}');
  assert.equal(C.tierOf(R, 2000).tpl, 'كبير {رقم_الأوردر}');
  assert.equal(C.tierOf(R, 9999999).tpl, 'كبير {رقم_الأوردر}', 'the last one has no top');
  assert.equal(C.tierOf(R, null), null, 'no value = no tier');
  assert.equal(C.tierOf(RULE, 100), null, 'no tiers = no tier');
});

test('his message: the tier\'s own text, an empty one falls back to «رسالة العميل», and no tiers = one message', () => {
  const R = { ...RULE, customer_tiers: TIERS };
  assert.equal(C.customerText(R, ent(300)).body, 'صغير 4512');
  assert.equal(C.customerText(R, ent(1200)).body, 'متوسط 4512');
  assert.equal(C.customerText(R, ent(4000)).body, 'كبير 4512');
  const empty = { ...RULE, customer_tiers: [{ to: 500, tpl: '' }, { to: null, tpl: 'كبير {رقم_الأوردر}' }] };
  assert.equal(C.customerText(empty, ent(100)).body, 'أهلًا منى — أوردرك 4512', 'an empty tier = «رسالة العميل»');
  assert.equal(C.customerText(RULE, ent(100)).body, 'أهلًا منى — أوردرك 4512');
  // the old pair still sends its two messages (a rule saved before 0277)
  const old = { ...RULE, customer_min: 2000, customer_tpl_low: 'صغير {رقم_الأوردر}' };
  assert.equal(C.customerText(old, ent(1999)).body, 'صغير 4512');
  assert.equal(C.customerText(old, ent(2000)).body, 'أهلًا منى — أوردرك 4512');
  // another state never splits
  assert.equal(C.customerText({ ...RULE, state: 'قيد الشحن', customer_tiers: TIERS }, { ...ent(100), state: 'قيد الشحن' }).body, 'أهلًا منى — أوردرك 4512');
});

test('tiersError: two to ten, chained and rising, the last with no top, each message ≤ 600 with his variables only', () => {
  const E = (t) => String(C.tiersError({ ...RULE, customer_tiers: t }));
  assert.equal(C.tiersError({ ...RULE, customer_tiers: TIERS }), '');
  assert.equal(C.tiersError(RULE), '', 'no tiers = one message');
  assert.match(E([{ to: null, tpl: '' }]), /اتنين على الأقل/);
  assert.match(E(Array.from({ length: 11 }, (_, i) => ({ to: i === 10 ? null : (i + 1) * 100, tpl: '' }))), /لحد 10/);
  assert.match(E([{ to: 500, tpl: '' }, { to: 2000, tpl: '' }]), /آخر شريحة/);
  assert.match(E([{ to: null, tpl: '' }, { to: null, tpl: '' }]), /اكتب «لحد»/);
  assert.match(E([{ to: '', tpl: '' }, { to: null, tpl: '' }]), /اكتب «لحد»/);
  assert.match(E([{ to: 0, tpl: '' }, { to: null, tpl: '' }]), /رقم من 1/);
  assert.match(E([{ to: 20000000, tpl: '' }, { to: null, tpl: '' }]), /رقم من 1/);
  assert.match(E([{ to: 2000, tpl: '' }, { to: 500, tpl: '' }, { to: null, tpl: '' }]), /أكبر من/, 'the tops rise');
  assert.match(E([{ to: 500, tpl: '' }, { to: 500, tpl: '' }, { to: null, tpl: '' }]), /أكبر من/, 'and never repeat');
  // الحد بقى حد واتساب نفسه (صفوت 21 ديسمبر — «شيل الـ limited character»): 600 حرف بيعدّي، و4001 لأ
  assert.equal(E([{ to: 500, tpl: 'ا'.repeat(1200) }, { to: null, tpl: '' }]), '');
  assert.match(E([{ to: 500, tpl: 'ا'.repeat(4001) }, { to: null, tpl: '' }]), /4000 حرف/);
  assert.match(E([{ to: 500, tpl: 'أهلًا <b>' }, { to: null, tpl: '' }]), /< >/);
  assert.match(E([{ to: 500, tpl: 'من {المبتكر}' }, { to: null, tpl: '' }]), /\{المبتكر\} مش منهم/);
  assert.match(E([{ to: 500, tpl: 'رقمك {التليفون}' }, { to: null, tpl: '' }]), /\{التليفون\} مش منهم/);
  // the sentence names the tier so the admin knows which card to fix
  assert.match(E([{ to: 500, tpl: '' }, { to: 300, tpl: '' }, { to: null, tpl: '' }]), /الشريحة رقم 2/);
});

test('ruleError refuses a rule whose tiers are wrong, and takes a right one', () => {
  const R = { ...RULE, channels: ['whatsapp'] };
  assert.equal(C.ruleError({ ...R, customer_tiers: TIERS }, {}), null);
  assert.match(String(C.ruleError({ ...R, customer_tiers: [{ to: 500, tpl: '' }, { to: 300, tpl: '' }, { to: null, tpl: '' }] }, {})), /الشريحة رقم 2/);
  assert.match(String(C.ruleError({ ...R, customer_tiers: [{ to: null, tpl: '' }] }, {})), /اتنين على الأقل/);
  assert.equal(C.ruleError({ ...R, state: 'قيد الشحن', customer_tiers: [{ to: null, tpl: '' }] }, {}), null, 'another state ignores them');
});
