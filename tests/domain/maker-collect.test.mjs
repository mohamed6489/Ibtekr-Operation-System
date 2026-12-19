import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
// 0268 (ship-money-pickup ب3 / ب5 — Safwat 15 Dec, decision 11): «تحصيل المبتكر» — the maker's courier collected the order's money; it is
// deducted from his net like a deposit he holds. Safwat's example: an order of 1,000, Ibtekr's share 30%, the courier collected 1,000.
const D = loadUmd(new URL('../../app/js/blocks/02-accounts-domain.js', import.meta.url));

test('the collection lowers the net and counts in the open moves; Dokan adds his 700 on «مكتمل» → 300 left on him (Ibtekr\'s share)', () => {
  const v0 = { id: 'a', name: 'A', balance: 0, dokanBalance: 0 };
  const v1 = D.applyVendorMovement(v0, 'withdraw', 1000, D.COLLECT);
  assert.equal(v1.collect, 1000); assert.equal(v1.balance, -1000); assert.equal(D.openOf(v1), 1000);
  // «مكتمل»: Dokan credits his part (700) → his net is −300 until the internal request settles the 700 of it (ب4) and the 300 stays
  const v2 = { ...v1, balance: v1.balance + 700 };
  assert.equal(v2.balance, -300);
  // the internal request (700) settles 700 of the open 1,000; 300 is carried — the next settlement takes it, or his deposit closes it
  const plan = D.settlePlan(700, D.openOf(v1));
  assert.deepEqual({ ...plan }, { amount: 700, open: 1000, consumed: 700, carryOut: 300, cash: 0 });
  // he transfers the 300 himself = a correction (إيداع) on him → open 0
  const v3 = D.applyVendorMovement({ ...v1, collect: 0, carry: 300 }, 'deposit', 300, 'أخرى');
  assert.equal(D.openOf(v3), 0);
});

test('with a deposit of 200 paid to us: he collects 800, 800 is deducted, 100 left (Safwat\'s second example)', () => {
  const v1 = D.applyVendorMovement({ id: 'a', name: 'A', balance: 0 }, 'withdraw', 800, D.COLLECT);
  assert.equal(D.openOf(v1), 800);
  const plan = D.settlePlan(700, 800);
  assert.equal(plan.carryOut, 100); assert.equal(plan.cash, 0);
});

test('the summary sums the collection apart from the other debts; recoverables take it like a deposit', () => {
  const list = [D.applyVendorMovement({ id: 'a', name: 'A', balance: 0 }, 'withdraw', 500, D.COLLECT), D.applyVendorMovement({ id: 'b', name: 'B', balance: 100 }, 'withdraw', 40, 'أخرى')];
  const s = D.vendorSummary(list);
  assert.equal(s.collect, 500); assert.equal(s.other, 40);
  const r = D.recoverables(list);
  assert.equal(r.total, 500); assert.equal(r.rows[0].name, 'A');
});
