import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareOrder, intentional, reportOf, reportSafe, verdictOf } from '../../tools/storefront/twin/compare.mjs';
// 32.1 · 50 سلة على ووكومرس وهمي: 50/50، و8 فروق مزروعة بتتمسك بأساميها.
// 32.2 · تقرير الحركة: صفر فرق غير `ours`. 32.6 · التقرير مافيهوش تليفون ولا بريد.
const cart = (i) => {
  const lines = [{ price: 100 + i, qty: 1 + (i % 3) }, { price: 250 + i * 2, qty: 1 }];
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0) + 50 - (i % 5) * 10;
  return {
    orderId: 1000 + i,
    status: 'completed',
    currency: 'EGP',
    lines,
    shipping: 50,
    discount: (i % 5) * 10,
    total,
    makers: { A: Math.round(total * 0.4), B: Math.round(total * 0.25) },
  };
};

test('32.1أ · 50 سلة: كلها مطابقة (50/50)', () => {
  const list = [];
  for (let i = 0; i < 50; i++) {
    const o = cart(i);
    const v = verdictOf(compareOrder(o, JSON.parse(JSON.stringify(o))), o);
    assert.equal(v.verdict, 'same', 'سلة ' + i + ' طلعت ' + v.verdict + ' — ' + v.why);
    list.push({ ...v, orderId: o.orderId });
  }
  assert.equal(list.filter((x) => x.verdict === 'same').length, 50);
});

test('32.1ب · 8 فروق مزروعة: كل واحد بيتمسك باسمه', () => {
  const planted = [
    ['total', (t) => {
      t.total += 1;
    }],
    ['shipping', (t) => {
      t.shipping += 5;
    }],
    ['discount', (t) => {
      t.discount -= 10;
    }],
    ['lines', (t) => {
      t.lines.pop();
    }],
    ['line[0]', (t) => {
      t.lines[0].price += 3;
    }],
    ['maker:A', (t) => {
      t.makers.A += 7;
    }],
    ['maker:B', (t) => {
      t.makers.B -= 2;
    }],
    ['maker:C', (t) => {
      t.makers.C = 99;
    }],
  ];
  const caught = [];
  for (const [field, spoil] of planted) {
    const ours = cart(3);
    const twin = JSON.parse(JSON.stringify(ours));
    spoil(twin);
    const c = compareOrder(ours, twin);
    assert.equal(c.ok, false, 'الفرق في ' + field + ' مامتسكش');
    assert.ok(c.differences.includes(field), 'اتمسك ' + c.differences.join(',') + ' بدل ' + field);
    const v = verdictOf(c, ours);
    assert.equal(v.verdict, 'fail');
    caught.push(field);
  }
  assert.equal(caught.length, 8);
});

test('32.2 · المرتجع والحالة: `ours` مش فشل، وباقي الفروق فشل', () => {
  const o = cart(1);
  const twin = JSON.parse(JSON.stringify(o));
  twin.total -= 100;
  assert.equal(verdictOf(compareOrder(o, twin), { ...o, status: 'refunded' }).verdict, 'ours');
  assert.equal(verdictOf(compareOrder(o, twin), { ...o, status: 'completed' }).verdict, 'fail');
  assert.equal(intentional({ status: 'cancelled' }), true);
  assert.equal(intentional({ status: 'completed', refunded: true }), true);
  assert.equal(intentional({ status: 'completed' }), false);
});

test('32.6ب · التقرير أرقام بس: مفيش تليفون ولا بريد', () => {
  const list = [];
  for (let i = 0; i < 14; i++) {
    const o = cart(i);
    list.push({ ...verdictOf(compareOrder(o, o), o), orderId: o.orderId });
  }
  const md = reportOf(list);
  assert.ok(md.includes('مطابق: **14**'));
  assert.ok(!/@|\b\d{7,}\b/.test(md), 'التقرير فيه بيان زبون');
  assert.throws(() => reportSafe('تليفون 01000000000'), /بيان زبون/);
  assert.throws(() => reportSafe('mail me at a@b.c'), /بيان زبون/);
});
