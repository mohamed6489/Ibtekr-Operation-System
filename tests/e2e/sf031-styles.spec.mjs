// SF-031 · 31.1/31.2 — الحماية الأولى، وهي الجملة اللي الشخص بيقولها: المنتج بيبان في فلتر كل خصيصة من خصايصه
// على الصفحة، والعدد صح، بالعربي والإنجليزي — **ومنتج مكتوب من الاستوديو ومنتج مكتوب بالمزامنة، الاتنين**.
// مش استدعاء `sf_list` لوحده: الصفحة نفسها اللي بتترسم، واللي بيترسم هو جواب الداتابيز الحقيقي (كل الترحيلات،
// والمرآة، والدالة) — `serve` بياخد `over.list` فبيسأل `sf_list` بنفس السؤال اللي الـWorker بيسأله.
// الحماية دي بتفشل لو الخصيصة مش على الصفحة خالص، ولو الفلتر مش بيضيّق، ولو العدد اللي جنبه مش عدد اللي بيظهر تحته،
// ولو منتج الاستوديو مش ظاهر زي منتج المزامنة (العيب اللي لقيته قبل أي كود: شكلين للخصايص، والموقع بيقرا واحد بس).
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { wholeShop } from '../../tools/storefront/whole.mjs';

test.describe.configure({ timeout: 180000 });

/** الستايلات واللون: الكلمة في المرآة، واسمها في اللغتين. */
const STYLES = [
  { term: 9101, slug: 'rustic', en: 'Rustic', ar: 'روستيك' },
  { term: 9102, slug: 'modern', en: 'Modern', ar: 'عصري' },
  { term: 9103, slug: 'simple', en: 'Simple', ar: 'بسيط' },
];
const COLORS = [
  { term: 9301, slug: 'red', en: 'Red', ar: 'أحمر' },
  { term: 9302, slug: 'blue', en: 'Blue', ar: 'أزرق' },
];
const ADMIN = '00000000-0000-4000-8000-0000000000aa';

/** الكلمات في المرآة، زي ما المزامنة بتكتبها. */
async function seedTerms(db) {
  for (const [taxonomy, list] of [['pa_style', STYLES], ['pa_color', COLORS]]) {
    for (const one of list) {
      for (const lang of ['en', 'ar']) {
        await db.query(
          `insert into public.sf_terms (taxonomy, term_id, lang, name, slug)
          values ($1, $2, $3, $4, $5) on conflict (taxonomy, term_id, lang) do update set name = excluded.name`,
          [taxonomy, one.term, lang, one[lang], one.slug],
        );
      }
    }
  }
}

/** عضو إداري: `shop_product_write` بتسأل الصلاحية، والهارنس مابيديهاش من نفسه. */
async function asAdmin(db) {
  await db.query(
    `insert into auth.users (id, email) values ($1, 'sf031@example.invalid') on conflict (id) do nothing`,
    [ADMIN],
  );
  await db.query(
    `insert into public.profiles (id, name, email, role_id, status)
    values ($1, 'SF-031', 'sf031@example.invalid', 'admin', 'active')
    on conflict (id) do update set role_id = 'admin', status = 'active'`,
    [ADMIN],
  );
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [ADMIN]);
}

/** منتج الاستوديو: بيتكتب بالدالة نفسها اللي الشاشة بتناديها، بشكل الشاشة (`key` + أرقام الكلمات). */
async function studioProduct(db) {
  const answer = await db.query('select public.shop_product_write($1::jsonb) as out', [JSON.stringify({
    fields: {
      name: 'Studio Lamp',
      sku: 'SF031-STUDIO',
      status: 'publish',
      type: 'simple',
      regular_price: 1200,
      stock_status: 'instock',
      manage_stock: true,
      stock_quantity: 4,
      attributes: [
        { key: 'pa_style', terms: STYLES.map((one) => one.term), variation: false },
        { key: 'pa_color', terms: [COLORS[0].term], variation: false },
      ],
    },
  })]);
  const out = answer.rows[0].out;
  if (!out || out.ok !== true) throw new Error('shop_product_write refused: ' + JSON.stringify(out));
  // الكتابة بتسيب المنتج مسودة (النشر حاجة تانية — SF-022)؛ الحارس ده عن الخصايص، فبننشره هنا عشان يبان في القايمة
  await db.query(`update public.products set status = 'publish' where id = $1`, [out.id]);
  // نظير المنتج العربي: الكتابة بتعمله برقمه، و**خصايصه بتيجي من الكتابة نفسها** (trigger 0491) — مش من هنا.
  // التست بيغيّر الاسم بس عشان يلاقي الكارت في الصفحة العربية.
  await db.query(`update public.products set status = 'publish', name = 'لمبة استوديو' where id = $1`, [out.ar_id]);
  return out.id;
}

/** منتج المزامنة: الصف زي ما `woo-sync` بيكتبه — الخصايص بشكل الموقع من الأول. */
async function syncProduct(db) {
  const id = 990031;
  await db.query(
    `insert into public.products (id, sku, name, vendor_id, price, regular_price, status, permalink, lang, type,
    stock_status, manage_stock, stock_quantity, backorders, category_ids)
    values ($1, 'SF031-SYNC', 'Synced Lamp', (select id from public.vendors limit 1), 900, 900, 'publish',
      '/product/sf031-sync/', 'en', 'simple', 'instock', true, 3, 'no', '{}') on conflict (id) do nothing`,
    [id],
  );
  await db.query(
    `insert into public.sf_products (product_id, attributes) values ($1, $2::jsonb)
    on conflict (product_id) do update set attributes = excluded.attributes`,
    [
      id,
      JSON.stringify([
        { slug: 'pa_style', name: 'Style', values: [STYLES[1].en], variation: false },
        { slug: 'pa_color', name: 'Color', values: [COLORS[1].en], variation: false },
      ]),
    ],
  );
  const arId = 990032;
  await db.query(
    `insert into public.products (id, sku, name, vendor_id, price, regular_price, status, permalink, lang, type,
    stock_status, manage_stock, stock_quantity, backorders, category_ids)
    values ($1, null, 'لمبة مزامنة', (select id from public.vendors limit 1), 900, 900, 'publish',
      '/ar/product/sf031-sync/', 'ar', 'simple', 'instock', true, 3, 'no', '{}') on conflict (id) do nothing`,
    [arId],
  );
  await db.query(
    `insert into public.sf_products (product_id, attributes) values ($1, $2::jsonb)
    on conflict (product_id) do update set attributes = excluded.attributes`,
    [
      arId,
      JSON.stringify([
        { slug: 'pa_style', name: 'الستايل', values: [STYLES[1].ar], variation: false },
        { slug: 'pa_color', name: 'اللون', values: [COLORS[1].ar], variation: false },
      ]),
    ],
  );
  return id;
}

/** الصفحة بتترسم من الداتابيز: كل قراية `sf_list` بتروح للدالة نفسها. */
const listFromDb = (shop) => async (args) =>
  (await shop.db.query('select public.sf_list($1::jsonb) as out', [JSON.stringify(args)])).rows[0].out;

test('31.1 · منتج الاستوديو ومنتج المزامنة بيبانوا في فلتر كل خصيصة على الصفحة، والعدد صح — بالعربي والإنجليزي', async ({ page }) => {
  const shop = await wholeShop();
  const site = await serve(0, { list: listFromDb(shop) });
  const at = (path) => `http://localhost:${site.port}${path}`;
  try {
    await asAdmin(shop.db);
    await seedTerms(shop.db);
    const studio = await studioProduct(shop.db);
    const sync = await syncProduct(shop.db);
    const nameOf = async (id) =>
      (await shop.db.query('select name from public.products where id = $1', [id])).rows[0].name;
    const NAMES = {
      '/shop/': [await nameOf(studio), await nameOf(sync)],
      '/ar/shop/': ['لمبة استوديو', 'لمبة مزامنة'],
    };
    const STUDIO = NAMES['/shop/'][0];
    const SYNC = NAMES['/shop/'][1];

    for (const listPath of ['/shop/', '/ar/shop/']) {
      // (1) الفلترين على الصفحة، وكل كلمة قابلة للدوس
      await page.goto(at(listPath));
      for (const [name, list] of [['filter_style', STYLES], ['filter_color', COLORS]]) {
        for (const one of list) {
          await expect(
            page.locator(`input[name="${name}"][value="${one.slug}"]`),
            `the filter is not on the page (${listPath}): ${name}=${one.slug}`,
          ).toHaveCount(1);
        }
      }
    }

    // (2) كل منتج تحت كل كلمة من كلماته — مرة واحدة — واللي مالوش الكلمة مايجييش
    for (const listPath of ['/shop/', '/ar/shop/']) {
      const [S, Y] = NAMES[listPath];
      const cases = [
        { attr: 'style', product: S, own: ['rustic', 'modern', 'simple'], other: 'red' },
        { attr: 'style', product: Y, own: ['modern'], other: 'simple' },
        { attr: 'color', product: S, own: ['red'], other: 'blue' },
        { attr: 'color', product: Y, own: ['blue'], other: 'red' },
      ];
      for (const one of cases) {
        for (const slug of one.own) {
          await page.goto(at(`${listPath}?filter_${one.attr}=${slug}`));
          await expect(
            page.locator('.sf-card', { hasText: one.product }),
            `${one.product} is not under ${one.attr}=${slug} (${listPath})`,
          ).toHaveCount(1);
        }
        await page.goto(at(`${listPath}?filter_${one.attr}=${one.other}`));
        await expect(
          page.locator('.sf-card', { hasText: one.product }),
          `${one.product} came back under ${one.attr}=${one.other}, which it does not have (${listPath})`,
        ).toHaveCount(0);
      }
    }

    // (3) العدد اللي جنب الكلمة هو عدد الكروت اللي بتظهر تحتها بالظبط
    for (const listPath of ['/shop/', '/ar/shop/']) {
      await page.goto(at(listPath));
      for (const [name, list] of [['filter_style', STYLES], ['filter_color', COLORS]]) {
        for (const one of list) {
          const shown = Number(
            (await page.locator(`label:has(input[name="${name}"][value="${one.slug}"])`).innerText()).replace(
              /[^0-9]/g,
              '',
            ) || 0,
          );
          await page.goto(at(`${listPath}?filter_${name.replace('filter_', '')}=${one.slug}`));
          const cards = await page.locator('.sf-card').count();
          expect(shown, `the number beside ${one.slug} is not what it shows (${listPath})`).toBe(cards);
          await page.goto(at(listPath));
        }
      }
    }
  } finally {
    site.close();
    await shop.close();
  }
});
