import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wholeShop } from '../../tools/storefront/whole.mjs';
// SF-031 §4 — التشغيلة والرجوع: الصف بيتكتب **قبل** أول تغيير، و`before` فيها القيم الأصلية للمنتج ونظيره،
// والصلاحية `products.bulk` بتتحرس في الدالة نفسها (مش في الصفحة)، والرجوع مرتين مش بيغيّر حاجة.
// الحارس ده بيفشل لو التشغيلة اتفتحت من غير صلاحية، أو لو قبلت سطر من غير `before`، أو لو القفل اشتغل مرتين.
const ADMIN = '00000000-0000-4000-8000-0000000000aa';
const NOBODY = '00000000-0000-4000-8000-0000000000bb';

async function member(db, id, role) {
  await db.query(`insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing`, [
    id,
    id + '@example.invalid',
  ]);
  await db.query(
    `insert into public.profiles (id, name, email, role_id, status) values ($1, 'SF-031', $2, $3, 'active')
    on conflict (id) do update set role_id = excluded.role_id, status = 'active'`,
    [id, id + '@example.invalid', role],
  );
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id]);
}

const call = async (db, fn, args) => {
  const answer = await db.query(
    `select public.${fn}(${Object.keys(args).map((_, i) => '$' + (i + 1)).join(',')}) as out`,
    Object.values(args),
  );
  return answer.rows[0].out;
};

const ROWS = [
  { sku: 'SKU-1', before: { en: '', ar: '' }, after: { en: 'Modern', ar: 'عصري' } },
  { sku: 'SKU-2', before: { en: 'Rustic', ar: 'روستيك' }, after: { en: 'Modern, Rustic', ar: 'عصري، روستيك' } },
];

test('31.5أ · التشغيلة بتتفتح للعضو اللي عنده products.bulk، وبتترجع برقمها وبصفوفها', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    const id = await call(shop.db, 'shop_style_run_open', { p_rows: JSON.stringify(ROWS) });
    assert.ok(Number(id) > 0, 'no run id');
    const run = await call(shop.db, 'shop_style_run_of', { p_id: Number(id) });
    assert.equal(run.rows.length, 2);
    assert.deepEqual(run.rows[0].before, { en: '', ar: '' });
    assert.equal(run.undone_at, null);
  } finally {
    await shop.close();
  }
});

test('31.4 · عضو من غير products.bulk: التشغيلة بتترفض من الدالة نفسها', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, NOBODY, 'cs');
    await assert.rejects(
      () => call(shop.db, 'shop_style_run_open', { p_rows: JSON.stringify(ROWS) }),
      /no permission: products\.bulk/,
    );
    await assert.rejects(
      () => call(shop.db, 'shop_style_run_done', { p_id: 1, p_undone: true }),
      /no permission: products\.bulk/,
    );
  } finally {
    await shop.close();
  }
});

test('31.5ب · سطر من غير before أو من غير sku: التشغيلة مابتتفتحش', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    for (
      const bad of [[{ sku: 'SKU-1', after: { en: 'Modern' } }], [{ before: { en: '' }, after: { en: 'Modern' } }], []]
    ) {
      await assert.rejects(
        () => call(shop.db, 'shop_style_run_open', { p_rows: JSON.stringify(bad) }),
        /shop_style_runs/,
      );
    }
  } finally {
    await shop.close();
  }
});

test('31.5د · NULL مكان الصفوف: التشغيلة مابتتفتحش (شرط NULL بيسقط بصمت)', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    await assert.rejects(() => call(shop.db, 'shop_style_run_open', { p_rows: null }), /shop_style_runs/);
    await assert.rejects(
      () => call(shop.db, 'shop_style_run_open', { p_rows: JSON.stringify({ rows: [] }) }),
      /shop_style_runs/,
    );
  } finally {
    await shop.close();
  }
});

test('31.5هـ · عنصر فيه key من غير terms: بيمشي زي ما هو، مايتضافش له values فاضي', async () => {
  const shop = await wholeShop();
  try {
    const one = await call(shop.db, 'shop_attrs_site', {
      p_attrs: JSON.stringify([{ key: 'pa_style' }]),
      p_lang: 'en',
    });
    assert.deepEqual(one, [{ key: 'pa_style' }]);
  } finally {
    await shop.close();
  }
});

test('31.5ج · القفل بيكتب undone_at مرة واحدة، والرجوع مرتين مش بيغيّر حاجة', async () => {
  const shop = await wholeShop();
  try {
    await member(shop.db, ADMIN, 'admin');
    const id = Number(await call(shop.db, 'shop_style_run_open', { p_rows: JSON.stringify(ROWS) }));
    assert.equal(await call(shop.db, 'shop_style_run_done', { p_id: id, p_undone: true }), 1);
    const first = (await call(shop.db, 'shop_style_run_of', { p_id: id })).undone_at;
    assert.ok(first, 'undone_at was not written');
    assert.equal(await call(shop.db, 'shop_style_run_done', { p_id: id, p_undone: true }), 1);
    assert.equal((await call(shop.db, 'shop_style_run_of', { p_id: id })).undone_at, first);
  } finally {
    await shop.close();
  }
});
