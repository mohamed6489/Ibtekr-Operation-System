import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
// ship-money-pickup ج1 (Safwat 15 Dec, decisions 18–21): «شحن مع… › بوسطة» splits the picked orders for one maker's pickup
const P = loadUmd(new URL('../../app/js/pages/pickup-plan.js', import.meta.url));
const plain = (v) => JSON.parse(JSON.stringify(v));
const S = (itemId, vendorId, ss = 'مؤكد', extra = {}) => ({ itemId, vendorId, vendor: vendorId === 'sala' ? 'Sala' : 'Antikiano', ss, pulled: false, qty: 1, ...extra });

test('Safwat\'s example: sala and Antikiano picked — only Antikiano\'s, his one-maker order to its customer, his part of the group order to the warehouse', () => {
  const orders = [
    { id: 1, trk: '', subs: [S(11, 'anti'), S(12, 'anti', 'قيد التنفيذ')] }, // his alone → to the customer
    { id: 2, trk: '', subs: [S(21, 'anti', 'مؤكد', { qty: 2 }), S(22, 'sala')] }, // group → his products to the warehouse
    { id: 3, trk: '', subs: [S(31, 'sala')] }, // sala's alone — not his: stays for sala
  ];
  assert.deepEqual(plain(P.makersOf(orders)).map((m) => m.id).sort(), ['anti', 'sala']);
  const p = plain(P.plan(orders, 'anti'));
  assert.deepEqual(p.toCustomer, ['1']);
  assert.deepEqual(p.toWarehouse, { orders: ['2'], note: 'IB-2', parcels: 2 });
  assert.deepEqual(p.lines, ['11', '12', '21']);
});

test('one already on Bosta goes with its waybill (decision 21); cancelled, taken from the warehouse and shipped products stay out (decision 20)', () => {
  const orders = [
    { id: 4, trk: '7012345', subs: [S(41, 'anti')] },
    { id: 5, trk: '', subs: [S(51, 'anti', 'ملغي'), S(52, 'anti', 'مؤكد', { pulled: true }), S(53, 'anti', 'تم الشحن للعميل')] },
    { id: 6, trk: '', subs: [S(61, 'anti', 'ملغي'), S(62, 'sala'), S(63, 'anti', 'قيد التنفيذ'), S(64, 'anti', 'وصل المخزن')] },
  ];
  const p = plain(P.plan(orders, 'anti'));
  assert.deepEqual(p.toCustomer, ['4']); assert.deepEqual(p.existing, ['4']);
  assert.deepEqual(p.skipped, [{ id: '5', why: 'nothing' }]);
  assert.deepEqual(p.toWarehouse, { orders: ['6'], note: 'IB-6', parcels: 1 });
  assert.deepEqual(p.lines, ['41', '63']);
});

test('several group orders: one warehouse waybill, the orders\' numbers its note and the cartons their count', () => {
  const orders = [{ id: 7, subs: [S(71, 'anti'), S(72, 'sala')] }, { id: 8, subs: [S(81, 'anti', 'مؤكد', { qty: 3 }), S(82, 'sala')] }];
  const p = plain(P.plan(orders, 'anti'));
  assert.deepEqual(p.toWarehouse, { orders: ['7', '8'], note: 'IB-7 · IB-8', parcels: 4 }); assert.deepEqual(p.toCustomer, []);
});

// phase د (decision 26): «من المخزن» suggestions — orders not on Bosta with products in the warehouse, all there first, «ناقص N» on the rest
test('warehouseSuggest: products in the warehouse first, the missing counted; on Bosta / finished / nothing there left out', () => {
  const s = P.warehouseSuggest([
    { id: 1, st: 'جاري التنفيذ', subs: [{ ss: 'وصل المخزن' }, { ss: 'مؤكد' }, { ss: 'ملغي' }] },
    { id: 2, trk: '7001', subs: [{ ss: 'وصل المخزن' }] },
    { id: 3, subs: [{ ss: 'جاهز للشحن من المخزن للعميل' }, { ss: 'قيد التنفيذ', pulled: true }] },
    { id: 4, st: 'مكتمل', subs: [{ ss: 'وصل المخزن' }] },
    { id: 5, subs: [{ ss: 'مؤكد' }] },
  ]);
  assert.deepEqual(plain(s), [{ id: '3', missing: 0 }, { id: '1', missing: 1 }]);
});
