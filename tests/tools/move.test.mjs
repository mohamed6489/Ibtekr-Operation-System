import { test } from 'node:test';
import assert from 'node:assert/strict';
import { batchesOf, MOVERS, pick, runAll, runOne, summaryOf } from '../../tools/storefront/move/index.mjs';
// 32.4 · كل سكريبت في §3 على موقع وهمي: عدّ هنا = عدّ هناك، والتشغيل التاني صفر كتابة، والوقفة في النص بتكمّل.
// الحارس بيفشل لو ناقل كتب في وضع الـdry، أو كتب تاني في التشغيل التاني، أو ضاع صف في الوقفة.
const KEY_OF = {
  notes: 'order_id',
  statements: 'vendor_id',
  withdrawals: 'id',
  coupons: 'code',
  coupon_uses: 'order_id',
  addresses: 'phone',
};

function fakeDb() {
  const tables = new Map();
  const key = (
    mover,
    row,
  ) => (mover.name === 'coupons'
    ? row.code
    : mover.name === 'withdrawals'
    ? row.id
    : mover.name === 'statements'
    ? [row.vendor_id, row.day, row.kind, row.debit ?? 0, row.credit ?? 0].join('|')
    : mover.name === 'addresses'
    ? [row.phone, row.name ?? '', row.state ?? '', row.area ?? '', row.street ?? ''].join('|')
    : [row.code ?? '', row.order_id ?? ''].join('|'));
  return {
    calls: [],
    async rpc(name, args) {
      const mover = MOVERS.find((m) => m.rpc === name);
      const rows = JSON.parse(args.p_rows);
      if (!tables.has(mover.table)) tables.set(mover.table, new Set());
      const set = tables.get(mover.table);
      let wrote = 0, skipped = 0;
      for (const row of rows) {
        const k = key(mover, row);
        if (set.has(k)) {
          skipped += 1;
          continue;
        }
        set.add(k);
        wrote += 1;
      }
      this.calls.push(name);
      return { got: rows.length, wrote, skipped };
    },
    async count(table, _k, rows) {
      const set = tables.get(table) || new Set();
      const mover = MOVERS.find((m) => m.table === table);
      return rows.filter((r) => set.has(key(mover, r))).length;
    },
  };
}
const rowsFor = (mover) => {
  switch (mover.name) {
    case 'notes':
      return [{ order_id: 1, at: null, who: 'a', words: 'x' }, { order_id: 2, at: null, who: 'b', words: 'y' }];
    case 'statements':
      return [{ vendor_id: 7, day: '2026-10-01', kind: 'order', debit: 0, credit: 10 }];
    case 'withdrawals':
      return [{ id: 55, woo_vendor_id: 7, status: 'approved', amount: 10 }];
    case 'coupons':
      return [{ code: 'A1', kind: 'percent', amount: 5 }, { code: 'B2', kind: 'cart', amount: 20 }];
    case 'coupon_uses':
      return [{ code: 'A1', order_id: 'O1', phone_tag: 't' }];
    case 'addresses':
      return [{ phone: '0100', name: 'س', state: 'ق', area: 'م', street: 'ش' }];
    default:
      return [];
  }
};

test('32.4أ · كل ناقل: dry مابيكتبش، والتشغيل الأول عدّه هنا = هناك', async () => {
  for (const m of MOVERS) {
    const db = fakeDb();
    // الافتراضي نفسه لازم يكون dry — من غير ما نمرّر `dry` خالص
    const byDefault = await runOne({ mover: m, source: rowsFor(m), db });
    assert.equal(byDefault.wrote, 0, m.name + ' كتب لما ممرّرناش dry — الافتراضي مش dry');
    assert.equal(db.calls.length, 0, m.name + ' ندى الدالة والافتراضي مش dry');
    const dry = await runOne({ mover: m, source: rowsFor(m), db, dry: true });
    assert.equal(dry.wrote, 0, m.name + ' كتب في الـdry');
    assert.equal(db.calls.length, 0, m.name + ' ندى الدالة في الـdry');
    const real = await runOne({ mover: m, source: rowsFor(m), db, dry: false });
    assert.equal(real.same, true, m.name + ': العدّ مش متساوي (' + real.there + ' من ' + real.got + ')');
    assert.equal(real.wrote, real.got, m.name + ': مفيش كل الصفوف اتكتبت');
  }
});

test('32.4ب · التشغيل التاني صفر كتابة', async () => {
  for (const m of MOVERS) {
    const db = fakeDb();
    await runOne({ mover: m, source: rowsFor(m), db, dry: false });
    const again = await runOne({ mover: m, source: rowsFor(m), db, dry: false });
    assert.equal(again.wrote, 0, m.name + ' كتب تاني في التشغيل التاني');
    assert.equal(again.skipped, again.got, m.name + ': المتخطّى مش كل الصفوف');
    assert.equal(again.same, true);
  }
});

test('32.4ج · الوقفة في النص بتكمّل: نصف الدفعات ثم الباقي = نفس النتيجة', async () => {
  const m = MOVERS.find((x) => x.name === 'coupons');
  const many = Array.from({ length: 25 }, (_, i) => ({ code: 'C' + i, kind: 'percent', amount: 5 }));
  const db = fakeDb();
  const parts = batchesOf(many, 10);
  assert.equal(parts.length, 3);
  for (const part of parts.slice(0, 2)) await db.rpc(m.rpc, { p_rows: JSON.stringify(part) });
  const resumed = await runOne({ mover: m, source: many, db, dry: false, size: 10 });
  assert.equal(resumed.wrote, 5, 'الوقفة ضيّعت أو كرّرت: ' + resumed.wrote);
  assert.equal(resumed.same, true);
});

test('32.4د · `pick` بيرفض ناقل مش معروف، والملخّص بيقول العدّ', () => {
  assert.equal(pick([]).length, MOVERS.length);
  assert.throws(() => pick(['nope']), /ناقل مش معروف/);
  const out = summaryOf({
    rows: [{ name: 'notes', got: 2, wrote: 2, skipped: 0, there: 2, same: true }],
    ok: true,
    bad: [],
  });
  assert.ok(out.includes('notes: 2 في القديم · 2 اتكتب'));
  assert.ok(!/@|\b\d{7,}\b/.test(out), 'الملخّص فيه بيان زبون');
});
