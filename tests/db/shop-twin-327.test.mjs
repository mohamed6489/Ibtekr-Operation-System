import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wholeShop } from '../../tools/storefront/whole.mjs';
// 32.7 · كتالوج تجربة 200 منتج (100 منهم SKU موجود عندنا): الـ100 بيتحدّثوا **بنفس أرقامهم ولينكاتهم**،
// والـ100 التانيين بيتعملوا جداد، والتشغيل التاني صفر كتابة، ومفيش عنوان `stage.` بيسيب في الكتالوج الحي.
const doc = (sku, name, extra = {}) => ({
  fields: { sku, name, status: 'publish', regular_price: '100', stock_status: 'instock', ...extra },
  ar: { name: 'اسم ' + name },
});

const ADMIN = '00000000-0000-4000-8000-0000000000d1';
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

test('32.7 · 200 منتج بالـSKU: الموجود بيتحدّث بنفس رقمه، والجديد بيتعمل، والتاني صفر كتابة', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    // 100 موجودين قبل «النقل»
    const before = new Map();
    for (let i = 1; i <= 100; i++) {
      const sku = 'LIVE-' + String(i).padStart(3, '0');
      const r = await shop.db.query('select public.shop_product_write($1::jsonb) as o', [
        JSON.stringify(doc(sku, 'قديم ' + i)),
      ]);
      assert.equal(r.rows[0].o.ok, true, 'كتابة المنتج ' + sku + ' رفضت: ' + JSON.stringify(r.rows[0].o).slice(0, 120));
      const id = (await shop.db.query('select id from public.products where sku = $1', [sku])).rows[0].id;
      before.set(sku, Number(id));
    }
    // «النقل»: الـ100 الموجودين باسم جديد + 100 جداد
    const moved = [];
    for (let i = 1; i <= 100; i++) moved.push(doc('LIVE-' + String(i).padStart(3, '0'), 'جديد ' + i));
    for (let i = 1; i <= 100; i++) moved.push(doc('NEW-' + String(i).padStart(3, '0'), 'طازه ' + i));
    let wrote = 0;
    for (const d of moved) {
      const r = await shop.db.query('select public.shop_product_write($1::jsonb) as o', [JSON.stringify(d)]);
      assert.equal(
        r.rows[0].o.ok,
        true,
        'النقل رفض ' + d.fields.sku + ': ' + JSON.stringify(r.rows[0].o).slice(0, 120),
      );
      if (r.rows[0].o.wrote) wrote += 1;
    }
    assert.equal(wrote, 200, 'مش كل الـ200 اتكتبوا: ' + wrote);

    // الموجودون: نفس الأرقام
    for (const [sku, id] of before) {
      const now = (await shop.db.query('select id, name from public.products where sku = $1', [sku])).rows[0];
      assert.equal(Number(now.id), id, sku + ' خد رقم جديد');
      assert.equal(now.name, 'جديد ' + Number(sku.slice(5)), sku + ' اسمه ماتحدّثش');
    }
    const total = (await shop.db.query(
      `select count(*)::int as c from public.products where sku like any (array['LIVE-%','NEW-%'])`,
    )).rows[0].c;
    assert.equal(total, 200, 'الكتالوج فيه ' + total + ' مش 200');

    // التشغيل التاني: صفر كتابة
    let again = 0;
    for (const d of moved) {
      const r = await shop.db.query('select public.shop_product_write($1::jsonb) as o', [JSON.stringify(d)]);
      if (r.rows[0].o.wrote) again += 1;
    }
    assert.equal(again, 0, 'التشغيل التاني كتب ' + again);

    // مفيش عنوان التجربة في الكتالوج الحي
    const stage = await shop.db.query(
      `select count(*)::int as c from public.products where coalesce(name,'') ilike '%stage.%' or coalesce(sku,'') ilike '%stage.%'`,
    );
    assert.equal(stage.rows[0].c, 0, 'فيه أثر من التجربة في الكتالوج الحي');
  } finally {
    await shop.close();
  }
});
