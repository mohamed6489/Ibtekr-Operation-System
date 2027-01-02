import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wholeShop } from '../../tools/storefront/whole.mjs';
// 43.10 · «نقل ← رجوع ← رصيد Dokan اتحرك ← نقل تاني»: `shop_move_ledger_reset()` بيشتغل **قبل الفتح بس**.
// الحارس بيفشل لو التفريغ اشتغل والموقع مفتوح، أو والمنصة system، أو لو السجل بيقبل خطوة برّه 1..20.
const ADMIN = '00000000-0000-4000-8000-0000000000e1';
async function member(db, id, role) {
  await db.query(`insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing`, [
    id,
    id + '@example.invalid',
  ]);
  await db.query(
    `insert into public.profiles (id, name, email, role_id, status) values ($1, 'SF-043', $2, $3, 'active')
    on conflict (id) do update set role_id = excluded.role_id, status = 'active'`,
    [id, id + '@example.invalid', role],
  );
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id]);
}
const call = async (db, fn, args = {}) =>
  (await db.query(
    `select public.${fn}(${Object.keys(args).map((_, i) => '$' + (i + 1)).join(',')}) as out`,
    Object.values(args),
  )).rows[0].out;

test('43.10أ · التفريغ بيشتغل قبل الفتح، وبيرفض بعد الفتح أو على system', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    await shop.db.query(`insert into public.settings (section, data) values ('store', '{"platform":"woo"}'::jsonb)
      on conflict (section) do update set data = public.settings.data || excluded.data`);
    await shop.db.query(
      `insert into public.shop_mode (one, live) values (true, false) on conflict (one) do update set live = false`,
    );
    // دفتر فيه أوردر واحد
    const day = (await shop.db.query('select public.mk_cairo_day() as d')).rows[0].d;
    await shop.db.query(`insert into public.settings (section, data) values ('maker_book',
      '{"wait_days":7,"least":100,"due":["completed"],"cod_excluded":true,"shipping_to":"admin"}'::jsonb)
      on conflict (section) do update set data = excluded.data`);
    await shop.db.query(
      `insert into public.vendors (id, name, lead_days) values ('00000000-0000-4000-8000-0000000000e2','M',3) on conflict (id) do nothing`,
    );
    await shop.db.query(
      `select public.mk_order(jsonb_build_object('main', 990001, 'day', $1::date, 'cash', false, 'orders',
      jsonb_build_array(jsonb_build_object('id', 990001, 'vendor', '00000000-0000-4000-8000-0000000000e2', 'parts', jsonb_build_array(
        jsonb_build_object('part','1','total',1000,'ibtekr',200,'maker',800,'rate',20,'from','vendor'))))))`,
      [day],
    );

    const first = await call(shop.db, 'shop_move_ledger_reset');
    assert.equal(Number(first.orders), 1, 'التفريغ مالقاش الأوردر');
    const left = (await shop.db.query('select count(*)::int as c from public.mk_orders')).rows[0].c;
    assert.equal(left, 0);

    // بعد الفتح: بيرفض
    await shop.db.query('update public.shop_mode set live = true');
    await assert.rejects(() => call(shop.db, 'shop_move_ledger_reset'), /the ledger is live/);
    await shop.db.query('update public.shop_mode set live = false');
    // على system: بيرفض كمان
    await call(shop.db, 'shop_move_platform', { p_to: 'system' });
    await assert.rejects(() => call(shop.db, 'shop_move_ledger_reset'), /the ledger is live/);
  } finally {
    await shop.close();
  }
});

test('43.10ب · تبديل المنصة بيرجّع من/إلى، وبيرفض نفس القيمة', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    await shop.db.query(`insert into public.settings (section, data) values ('store', '{"platform":"woo"}'::jsonb)
      on conflict (section) do update set data = public.settings.data || excluded.data`);
    assert.deepEqual(await call(shop.db, 'shop_move_platform', { p_to: 'system' }), { from: 'woo', to: 'system' });
    await assert.rejects(() => call(shop.db, 'shop_move_platform', { p_to: 'system' }), /already system/);
    assert.deepEqual(await call(shop.db, 'shop_move_platform', { p_to: 'woo' }), { from: 'system', to: 'woo' });
    await assert.rejects(() => call(shop.db, 'shop_move_platform', { p_to: 'shopify' }), /must be woo or system/);
  } finally {
    await shop.close();
  }
});

test('43.2أ · السجل: كل خطوة صف، ومفيش تعديل، وآخر نتيجة هي اللي بتتقري', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    await shop.db.query(`select public.shop_move_step(1, 'ok', 'آخر أرشيف')`);
    await shop.db.query(`select public.shop_move_step(2, 'failed', 'الموقع ماسمعش')`);
    await shop.db.query(`select public.shop_move_step(2, 'ok', 'بعد المحاولة التانية')`);
    const done = await call(shop.db, 'shop_move_done', { p_step: 2 });
    assert.equal(done.result, 'ok');
    assert.equal(done.note, 'بعد المحاولة التانية');
    const rows = (await shop.db.query('select count(*)::int as c from public.shop_move_log')).rows[0].c;
    assert.equal(rows, 3, 'السجل مش 3 صفوف — يعني صف اتحدّث بدل ما يتضاف');
    await assert.rejects(() => shop.db.query(`select public.shop_move_step(21, 'ok')`), /step must be 1\.\.20/);
    await assert.rejects(() => shop.db.query(`select public.shop_move_step(3, 'maybe')`), /result must be/);
  } finally {
    await shop.close();
  }
});
