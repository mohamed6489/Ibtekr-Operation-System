import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wholeShop } from '../../tools/storefront/whole.mjs';
// SF-032 §3 — الاستيراد من القديم: العدّ بيرجع، والتشغيل التاني **صفر كتابة**، والأرشيف مالوش تعديل.
// الحارس بيفشل لو الدالة كتبت صف تاني في التشغيل التاني، أو قبلت صف ناقص، أو سمحت لغير الأدمن.
const ADMIN = '00000000-0000-4000-8000-0000000000a1';
const NOBODY = '00000000-0000-4000-8000-0000000000b1';

async function member(db, id, role) {
  await db.query(`insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing`, [
    id,
    id + '@example.invalid',
  ]);
  await db.query(
    `insert into public.profiles (id, name, email, role_id, status) values ($1, 'SF-032', $2, $3, 'active')
    on conflict (id) do update set role_id = excluded.role_id, status = 'active'`,
    [id, id + '@example.invalid', role],
  );
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id]);
}
const call = async (db, fn, args) =>
  (await db.query(
    `select public.${fn}(${Object.keys(args).map((_, i) => '$' + (i + 1)).join(',')}) as out`,
    Object.values(args),
  )).rows[0].out;

const NOTES = [
  { order_id: 11, at: '2026-11-01T10:00:00Z', who: 'Safwat', words: 'اتصل قبل التسليم' },
  { order_id: 11, at: '2026-11-02T09:00:00Z', who: 'cs', words: 'العميل طلب تغيير اللون' },
  { order_id: 12, at: null, who: '', words: 'ملاحظة قديمة' },
];

test('32.4أ · الملاحظات: الدفعة بتتكتب، والتشغيل التاني صفر كتابة', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    const first = await call(shop.db, 'shop_move_notes', { p_rows: JSON.stringify(NOTES) });
    assert.deepEqual(first, { got: 3, wrote: 3, skipped: 0 });
    const second = await call(shop.db, 'shop_move_notes', { p_rows: JSON.stringify(NOTES) });
    assert.deepEqual(second, { got: 3, wrote: 0, skipped: 3 }, 'التشغيل التاني كتب تاني');
    const n = await shop.db.query('select count(*)::int as c from public.old_order_notes');
    assert.equal(n.rows[0].c, 3);
  } finally {
    await shop.close();
  }
});

test('32.4ب · كشف الحساب والسحوبات: نفس القاعدة', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    const st = [{ vendor_id: 7, day: '2026-10-30', kind: 'order', debit: 0, credit: 250.5, balance: 250.5 }];
    assert.deepEqual(await call(shop.db, 'shop_move_statements', { p_rows: JSON.stringify(st) }), {
      got: 1,
      wrote: 1,
      skipped: 0,
    });
    assert.deepEqual(await call(shop.db, 'shop_move_statements', { p_rows: JSON.stringify(st) }), {
      got: 1,
      wrote: 0,
      skipped: 1,
    });
    const w = [{
      id: 4411,
      woo_vendor_id: 7,
      amount: 100,
      charge: 2,
      receivable: 98,
      status: 'approved',
      method: 'bank',
      requested_at: '2026-11-05 12:00:00',
    }];
    assert.deepEqual(await call(shop.db, 'shop_move_withdrawals', { p_rows: JSON.stringify(w) }), {
      got: 1,
      wrote: 1,
      skipped: 0,
    });
    assert.deepEqual(await call(shop.db, 'shop_move_withdrawals', { p_rows: JSON.stringify(w) }), {
      got: 1,
      wrote: 0,
      skipped: 1,
    });
  } finally {
    await shop.close();
  }
});

test('32.4ج · صف ناقص بيرفض الدفعة كلها — مفيش صف بيتكتب نصّه', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    await assert.rejects(
      () => call(shop.db, 'shop_move_notes', { p_rows: JSON.stringify([{ order_id: 1, words: '' }]) }),
      /note without order_id or words/,
    );
    await assert.rejects(
      () => call(shop.db, 'shop_move_statements', { p_rows: JSON.stringify([{ vendor_id: 1, day: '2026-01-01' }]) }),
      /statement without/,
    );
    const n = await shop.db.query('select count(*)::int as c from public.old_order_notes');
    assert.equal(n.rows[0].c, 0);
  } finally {
    await shop.close();
  }
});

test('32.4د · المقارنة: أوردر واحد = صف واحد، والمقارنة الجديدة بتحدّثه', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    const a = await call(shop.db, 'shop_twin_save', {
      p_order_id: 500,
      p_woo_id: 9001,
      p_diff: { total: 0 },
      p_ok: true,
    });
    const b = await call(shop.db, 'shop_twin_save', {
      p_order_id: 500,
      p_woo_id: 9001,
      p_diff: { total: 1.5 },
      p_ok: false,
    });
    assert.equal(Number(a), Number(b), 'اتعمل صف تاني لنفس الأوردر');
    const rows = await shop.db.query('select diff, ok from public.shop_twin_orders where order_id = 500');
    assert.equal(rows.rows.length, 1);
    assert.deepEqual(rows.rows[0].diff, { total: 1.5 });
    assert.equal(rows.rows[0].ok, false);
  } finally {
    await shop.close();
  }
});

test('32.9أ · غير الأدمن: مفيش قراية ولا كتابة في الأرشيف', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, NOBODY, 'cs');
    await assert.rejects(
      () => call(shop.db, 'shop_move_notes', { p_rows: JSON.stringify(NOTES) }),
      /no permission: admin/,
    );
    await assert.rejects(
      () => call(shop.db, 'shop_twin_save', { p_order_id: 1, p_woo_id: null, p_diff: {}, p_ok: true }),
      /no permission: admin/,
    );
    const seen = await shop.db.query('select count(*)::int as c from public.old_statements');
    assert.equal(seen.rows[0].c, 0, 'غير الأدمن شاف الأرشيف');
  } finally {
    await shop.close();
  }
});

const COUPONS = [
  { code: 'WELCOME10', kind: 'percent', amount: 10, used: 3, uses_each: 1, is_public: true },
  { code: 'SHIP50', kind: 'cart', amount: 50, least: 500, used: 0 },
];

test('32.4هـ · الكوبونات: بتتكتب مرة، والتشغيل التاني صفر، والكود الموجود بيتخطّى', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    assert.deepEqual(await call(shop.db, 'shop_move_coupons', { p_rows: JSON.stringify(COUPONS) }), {
      got: 2,
      wrote: 2,
      skipped: 0,
    });
    assert.deepEqual(await call(shop.db, 'shop_move_coupons', { p_rows: JSON.stringify(COUPONS) }), {
      got: 2,
      wrote: 0,
      skipped: 2,
    });
    const rows = await shop.db.query(
      `select code, kind, amount::int as amount, used, uses_each from public.shop_coupons where code in ('WELCOME10','SHIP50') order by code`,
    );
    assert.deepEqual(rows.rows.map((r) => [r.code, r.kind, r.amount, r.used, r.uses_each]), [[
      'SHIP50',
      'cart',
      50,
      0,
      null,
    ], ['WELCOME10', 'percent', 10, 3, 1]]);
  } finally {
    await shop.close();
  }
});

test('32.8 · كوبون استعمله زبون في القديم: الاستعمال بيتكتب بـphone_tag، واليتيم بيرجع orphans', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    await call(shop.db, 'shop_move_coupons', { p_rows: JSON.stringify(COUPONS) });
    const uses = [{ code: 'WELCOME10', order_id: 'OLD-9001', phone_tag: 't-abc', at: '2026-11-02T10:00:00Z' }];
    assert.deepEqual(await call(shop.db, 'shop_move_coupon_uses', { p_rows: JSON.stringify(uses) }), {
      got: 1,
      wrote: 1,
      skipped: 0,
      orphans: 0,
    });
    assert.deepEqual(await call(shop.db, 'shop_move_coupon_uses', { p_rows: JSON.stringify(uses) }), {
      got: 1,
      wrote: 0,
      skipped: 1,
      orphans: 0,
    });
    // كوبون لسه ماجاش: الاستعمال مابيتكتبش يتيم
    const orphan = await call(shop.db, 'shop_move_coupon_uses', {
      p_rows: JSON.stringify([{ code: 'LATER', order_id: 'OLD-9002' }]),
    });
    assert.deepEqual(orphan, { got: 1, wrote: 0, skipped: 0, orphans: 1 });
    const n = await shop.db.query('select count(*)::int as c from public.shop_coupon_uses');
    assert.equal(n.rows[0].c, 1);
  } finally {
    await shop.close();
  }
});

test('32.4و · العناوين: المفتاح الطبيعي بيمنع التكرار، والتقييمات عدّ بس', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    const a = [{ phone: '01000000000', name: 'صفوت', state: 'القاهرة', area: 'مدينة نصر', street: 'شارع 9' }];
    assert.deepEqual(await call(shop.db, 'shop_move_addresses', { p_rows: JSON.stringify(a) }), {
      got: 1,
      wrote: 1,
      skipped: 0,
    });
    assert.deepEqual(await call(shop.db, 'shop_move_addresses', { p_rows: JSON.stringify(a) }), {
      got: 1,
      wrote: 0,
      skipped: 1,
    });
    assert.deepEqual(await call(shop.db, 'shop_move_reviews_count', { p_ids: JSON.stringify([1, 2, 3]) }), {
      got: 3,
      found: 0,
      missing: 3,
    });
    await assert.rejects(
      () => call(shop.db, 'shop_move_addresses', { p_rows: JSON.stringify([{ name: 'بلا تليفون' }]) }),
      /address without phone/,
    );
  } finally {
    await shop.close();
  }
});
