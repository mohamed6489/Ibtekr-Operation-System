import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as C from '../../supabase/functions/_shared/ar-customers.js';

// «الرد الآلي»'s answers to the team about the customers (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2b — decisions
// 36–37): the customer-service page's own filters, stage and rating on the rows 0233 reads as the member. Pure — no database.
const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('the server reads the customers with the page\'s own filters, stage and rating (letter for letter)', () => {
  assert.equal(read('supabase/functions/_shared/customer-filters.js'), read('app/js/pages/customer-filters.js'), '_shared/customer-filters.js = app/js/pages/customer-filters.js');
  const b19 = read('app/js/blocks/' + readdirSync(new URL('../../app/js/blocks/', import.meta.url)).find((f) => f.startsWith('19')));
  for (const fn of [C.customerStage, C.customerRating]) {
    const body = fn.toString(); assert.ok(b19.includes(body), fn.name + ' = block 19\'s own');
  }
});

const TODAY = '2026-12-07';
const row = (o) => ({ id: o.id, name: o.name, mood: o.mood ?? null, created_from: 'orders', created_at: o.created ?? '2026-01-01T10:00:00Z', orders: o.orders ?? 0, total: o.total ?? 0,
  last_order_at: o.lastOrder ?? null, refused: 0, returned: 0, open_complaints: 0, late_open: 0, conversations: o.convs ?? 1, last_active_at: o.active ?? null,
  rating_sat: null, rating_manners: null, rating_count: 0, override_stars: null, payments: o.pay ?? [], confirms: [], sources: o.sources ?? [], channels: o.chans ?? [] });
const LIST = [
  row({ id: 'a', name: 'أحمد', orders: 12, total: 15000, lastOrder: '2026-12-02T09:00:00Z', active: '2026-12-05T09:00:00Z', chans: ['whatsapp'], pay: ['cod'], created: '2026-12-01T08:00:00Z', mood: 'سعيد' }),
  row({ id: 'b', name: 'بسمة', orders: 2, total: 3000, lastOrder: '2026-10-01T09:00:00Z', active: '2026-12-06T09:00:00Z', chans: ['messenger'], sources: ['instagram'], mood: 'متضايق' }),
  row({ id: 'c', name: 'كريم', orders: 1, total: 800, lastOrder: '2026-09-01T09:00:00Z', active: '2026-09-02T09:00:00Z', chans: ['instagram'] }),
  row({ id: 'd', name: 'دينا', orders: 0, total: 0, active: '2026-12-07T08:00:00Z', convs: 3, created: '2026-12-06T08:00:00Z' }),
].map(C.customerOf);
const MONTH = { from: '2026-12-01', to: '2026-12-07' };

test('a row never carries a phone: the name is cleaned of numbers, and the fields the filters read are the page\'s', () => {
  const cu = C.customerOf({ id: 'x', name: 'عميل 01012345678', phone: '01012345678', address: 'شارع', orders: '3', total: '1200.5', payments: null });
  assert.equal(cu.name, 'عميل'); assert.equal(cu.phone, undefined); assert.equal(cu.address, undefined);
  assert.equal(cu.orders, 3); assert.equal(cu.total, 1200.5); assert.equal(cu.payments, undefined, 'not read (no orders.view) = the page\'s fallback');
});

test('«{الوضع}»: the picked kinds by their words, the typed ones by a number, the dates «من N يوم» — else ask / the period', () => {
  assert.equal(C.custModeIn('chans', 'العملاء اللي جايين من الواتساب'), 'whatsapp');
  assert.equal(C.custModeIn('stages', 'عملاء VIP كام'), 'VIP');
  assert.equal(C.custModeIn('stars', 'العملاء اللي تقييمهم من 4 إلى 5'), '4-5');
  assert.equal(C.custModeIn('pay', 'اللي بيدفعوا كاش'), 'cod');
  assert.equal(C.custModeIn('total', 'اللي اشتروا بأكتر من 5,000'), 'gt:5000');
  assert.equal(C.custModeIn('orders', 'عندهم أقل من 3 أوردرات'), 'lt:3');
  assert.equal(C.custModeIn('total', 'إجمالي الشراء'), '', 'no number = «ابعتلي الرقم»');
  assert.equal(C.custModeIn('last_order', 'مااشتروش من 30 يوم'), 'before:30');
  assert.equal(C.custModeIn('last_order', 'آخر أوردر'), '');
  assert.equal(C.custModeIn('chans', 'العملاء'), '');
  assert.deepEqual(C.custChoices('chans').map((c) => c.to).slice(0, 3), ['mode:x', 'mode:snapchat', 'mode:facebook']);
  assert.equal(C.custChoices('total').length, 0);
  assert.equal(C.custModeLabel('total', 'gt:5000', false), 'أكبر من 5,000 ج.م');
  assert.equal(C.custModeLabel('orders', 'lt:3', true), 'under 3 orders');
  assert.equal(C.custModeLabel('last_active', 'before:30', false), 'من 30 يوم أو أكتر');
  assert.equal(C.custModeLabel('chans', 'whatsapp', false), 'واتساب');
});

test('decision 36: the period = the customers active in it; «كل العملاء» = all and the new ones made in it', () => {
  const all = C.custAnswer(LIST, 'all', '', MONTH, TODAY, false);
  assert.equal(all.vars['العدد'], '4'); assert.equal(all.vars['الجداد'], '2');
  const vip = C.custAnswer(LIST, 'stages', 'VIP', MONTH, TODAY, false);
  assert.equal(vip.n, 1); assert.equal(vip.vars['العملاء'], 'أحمد');
  // كريم is a «عميل» but not active in the period
  assert.equal(C.custAnswer(LIST, 'stages', 'عميل', MONTH, TODAY, false).n, 0);
  // where they talked to us or ordered from: ماسنجر = فيسبوك, an order's source counts too
  assert.equal(C.custAnswer(LIST, 'chans', 'facebook', MONTH, TODAY, false).vars['العملاء'], 'بسمة');
  assert.equal(C.custAnswer(LIST, 'chans', 'instagram', MONTH, TODAY, false).vars['العملاء'], 'بسمة');
  assert.equal(C.custAnswer(LIST, 'total', 'gt:2000', MONTH, TODAY, false).n, 2);
  const r = C.custAnswer(LIST, 'rating', '', MONTH, TODAY, false);
  assert.deepEqual([r.vars['جيد'], r.vars['متوسط'], r.vars['غير_جيد']], ['1', '1', '1']);
});

test('«آخر أوردر / آخر نشاط»: the period is their own date, «من N يوم أو أكتر» needs none; the sheet has no phone', () => {
  assert.equal(C.custAnswer(LIST, 'last_order', 'within', MONTH, TODAY, false).vars['العملاء'], 'أحمد');
  const old = C.custAnswer(LIST, 'last_order', 'before:60', null, TODAY, false);
  assert.deepEqual(old.vars['العملاء'].split('، ').sort(), ['بسمة', 'كريم'].sort());
  const sheet = C.custAnswer(LIST, 'total', 'gt:0', MONTH, TODAY, true).rows;
  assert.deepEqual(sheet[0], ['Name', 'Stage', 'Customer rating', 'Orders', 'Total bought', 'Last order', 'Last active']);
  assert.ok(!JSON.stringify(sheet).match(/01\d{9}/));
});
