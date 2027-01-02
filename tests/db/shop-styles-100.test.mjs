import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wholeShop } from '../../tools/storefront/whole.mjs';
import { productsBatchAct } from '../../supabase/functions/store-catalog/acts/products_batch.js';
// SF-031 §4 و31.5 — تشغيلة على 100 منتج: منهم 10 من غير ستايل و5 بكلمة برّه القايمة، والرجوع بيرجّعهم **بالحرف**
// (الفاضي فاضي، و«Vintage» ترجع «Vintage»)، والقيم بتتقرا من صف التشغيلة على السيرفر مش من الصفحة.
// الحارس ده بيفشل لو الرجوع قرا من الطلب، أو لو الفاضي بقى ستايل، أو لو كلمة برّه القايمة اتشالت، أو لو منتج مااتغيّرش.
const ADMIN = '00000000-0000-4000-8000-0000000000aa';
const STYLE = { term: 9101, en: 'Rustic' };
const NEXT = { term: 9102, en: 'Modern' };
const N = 100;

async function setup(shop) {
  const db = shop.db;
  await db.query(
    `insert into auth.users (id, email) values ($1, 'sf031@example.invalid') on conflict (id) do nothing`,
    [ADMIN],
  );
  await db.query(
    `insert into public.profiles (id, name, email, role_id, status) values ($1, 'SF-031', 'sf031@example.invalid', 'admin', 'active')
    on conflict (id) do update set role_id = 'admin', status = 'active'`,
    [ADMIN],
  );
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [ADMIN]);
  for (const one of [STYLE, NEXT]) {
    for (const lang of ['en', 'ar']) {
      await db.query(
        `insert into public.sf_terms (taxonomy, term_id, lang, name, slug) values ('pa_style', $1, $2, $3, $4)
        on conflict (taxonomy, term_id, lang) do nothing`,
        [one.term, lang, lang === 'en' ? one.en : one.en === 'Rustic' ? 'روستيك' : 'عصري', one.en.toLowerCase()],
      );
    }
  }
  const skus = [];
  for (let i = 0; i < N; i += 1) {
    const id = 900001 + i;
    const sku = 'SF031-' + id;
    const before = i < 10 ? [] : i < 15 ? ['Vintage'] : [STYLE.en]; // 10 من غير ستايل · 5 بكلمة برّه القايمة · الباقي Rustic
    await db.query(
      `insert into public.products (id, sku, name, price, regular_price, status, permalink, lang, type, stock_status,
      manage_stock, stock_quantity, backorders, category_ids)
      values ($1, $2, $3, 500, 500, 'publish', $4, 'en', 'simple', 'instock', true, 5, 'no', '{}') on conflict (id) do nothing`,
      [id, sku, 'Product ' + id, '/product/sf031-' + id + '/'],
    );
    await db.query(
      `insert into public.sf_products (product_id, attributes) values ($1, $2::jsonb)
      on conflict (product_id) do update set attributes = excluded.attributes`,
      [
        id,
        JSON.stringify(before.length ? [{ slug: 'pa_style', name: 'Style', values: before, variation: false }] : []),
      ],
    );
    // الخمسة اللي بكلمة برّه القايمة لهم توأم عربي، عشان الرجوع يتأكد إنه بيرجّع الاتنين
    if (before[0] === 'Vintage') {
      const arId = 800000 + i;
      await db.query(
        `insert into public.products (id, name, price, regular_price, status, permalink, lang, type, stock_status,
        manage_stock, stock_quantity, backorders, category_ids, translation_ids)
        values ($1, $2, 500, 500, 'publish', $3, 'ar', 'simple', 'instock', true, 5, 'no', '{}', $4::jsonb) on conflict (id) do nothing`,
        [arId, 'منتج ' + id, '/ar/product/sf031-' + id + '/', JSON.stringify({ en: id, ar: arId })],
      );
      await db.query(`update public.products set translation_ids = $2::jsonb where id = $1`, [
        id,
        JSON.stringify({ en: id, ar: arId }),
      ]);
      await db.query(
        `insert into public.sf_products (product_id, attributes) values ($1, $2::jsonb)
        on conflict (product_id) do update set attributes = excluded.attributes`,
        [arId, JSON.stringify([{ slug: 'pa_style', name: 'الستايل', values: ['فينتاج'], variation: false }])],
      );
      skus.push({ id, sku, before, arId });
    } else skus.push({ id, sku, before });
  }
  return skus;
}

const rpcOf = (db) => async (name, args) => {
  const answer = await db.query(
    `select public.${name}(${Object.keys(args).map((_, i) => '$' + (i + 1)).join(',')}) as out`,
    Object.values(args),
  );
  return { data: answer.rows[0].out, error: null };
};

test('31.5 · مية منتج اتغيّروا ورجعوا زي ما كانوا بالحرف — والصفحة بتقرا الستايل من الصف', async () => {
  const shop = await wholeShop();
  try {
    const list = await setup(shop);
    const db = shop.db;
    const styleOf = async (id) => {
      const row = await db.query(`select attributes from public.sf_products where product_id = $1`, [id]);
      const one = (row.rows[0].attributes || []).find((a) => a.slug === 'pa_style' || a.key === 'pa_style');
      return one ? (one.values || []).join(', ') : '';
    };
    const beforeAll = [];
    for (const one of list) beforeAll.push(await styleOf(one.id));

    // (1) التشغيلة بتتفتح **قبل** أول تغيير، وصفوفها فيها القيم الأصلية
    // `before` فيها المنتج وتوأمه: الإنجليزي زي ما كان، والعربي «فينتاج» للخمسة اللي لهم توأم
    const rows = list.map((one) => ({
      sku: one.sku,
      before: { en: one.before.join(', '), ar: one.arId ? 'فينتاج' : '' },
      after: { en: NEXT.en, ar: one.arId ? 'عصري' : '' },
    }));
    const runId = Number(
      (await db.query('select public.shop_style_run_open($1::jsonb) as out', [JSON.stringify(rows)])).rows[0].out,
    );
    assert.ok(runId > 0);
    assert.equal((await db.query('select public.shop_style_run_of($1) as out', [runId])).rows[0].out.rows.length, N);

    // (2) المية كلهم اتغيّروا
    for (const one of list) {
      const out = await db.query('select public.shop_style_write($1,$2::jsonb,$3::jsonb) as out', [
        one.sku,
        JSON.stringify([NEXT.en]),
        JSON.stringify(one.arId ? ['عصري'] : []),
      ]);
      // صف واحد، أو اتنين لو المنتج له توأم عربي (الدالة بترجّع الاتنين)
      assert.ok(Number(out.rows[0].out.rows) >= 1, 'not written: ' + one.sku);
      assert.equal(out.rows[0].out.twin, one.arId ? 'written' : 'none', 'twin state: ' + one.sku);
    }
    for (const one of list) assert.equal(await styleOf(one.id), NEXT.en);
    // والتوأم العربي اتغيّر هو كمان — مش الإنجليزي بس
    const twinStyle = async (id) => {
      const row = await db.query(`select attributes from public.sf_products where product_id = $1`, [id]);
      const pa = (row.rows[0].attributes || []).find((a) => a.slug === 'pa_style');
      return pa ? pa.values.join(', ') : '';
    };
    for (const one of list.filter((x) => x.arId)) {
      assert.equal(await twinStyle(one.arId), 'عصري', 'the Arabic twin was not written: ' + one.sku);
    }
    const site =
      (await db.query('select public.sf_list($1::jsonb) as out', [JSON.stringify({ kind: 'shop', lang: 'en' })]))
        .rows[0].out;
    const group = site.groups.find((g) => g.key === 'style');
    assert.equal(group.values.find((v) => v.slug === 'modern').count, N);

    // (3) الرجوع: القيم من صف التشغيلة، والقيم القديمة ترجع بحرفها (فاضي · Vintage · Rustic)
    const rpc = rpcOf(db);
    const undo = list.map((one) => ({ id: one.id, fields: { sku: one.sku }, styles_back: runId }));
    const answer = await productsBatchAct({ body: { action: 'products_batch', update: undo } }, { db: { rpc } });
    assert.deepEqual(answer.body.counts, { saved: N, failed: 0 });
    for (const [i, one] of list.entries()) assert.equal(await styleOf(one.id), beforeAll[i], 'not back: ' + one.sku);
    // والتوأم العربي رجع معاه — مش رجوع نصّ نصّ
    for (const one of list.filter((x) => x.arId)) {
      const row = await db.query(`select attributes from public.sf_products where product_id = $1`, [one.arId]);
      const pa = (row.rows[0].attributes || []).find((a) => a.slug === 'pa_style');
      assert.deepEqual(pa.values, ['فينتاج'], 'the Arabic twin did not come back: ' + one.sku);
    }

    // (4) والتشغيلة بتتقفل مرة واحدة
    assert.equal(
      Number((await db.query('select public.shop_style_run_done($1, true) as out', [runId])).rows[0].out),
      1,
    );
    assert.ok((await db.query('select public.shop_style_run_of($1) as out', [runId])).rows[0].out.undone_at);
  } finally {
    await shop.close();
  }
});
