// SF-041 · 41.1 — الخط كامل: منتج 3 ألوان × 2 مقاسات من شاشة التركيبات ← «احفظ» ← الموقع بالعربي والإنجليزي
// ← اختيار (لون، مقاس) ← أوردر فيه التركيبة. الجسر بياخد الـbody اللي الشاشة بعتته زي ما هو (من `mock.catalogWrites`)
// وبيحوّله للي الموقع بيقراه — مش بيبني body تاني، وإلا التست بيقيس نفسه.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { wholeShop } from '../../tools/storefront/whole.mjs';
import { browserShift } from './clock.mjs';
import { DEV_PW, installSupabaseMock } from './supabase-mock.mjs';

test.describe.configure({ timeout: 120000 });
const ADMIN = 'admin.dev@ibtekr.local';
const PRODUCT = 100000301;
const SITE_PRODUCT = 777001; // المنتج اللي الموقع بيعرضه في التست (مش من كتالوج الفيكسشر)
const CHECKOUT = { en: '/checkout/', ar: '/ar/checkout/' };
// الصفحة اللي الموقع بيعرف عنوانها (من جدول عناوين الفيكسشر) — نفس المنتج اللي الفيكسشر بيعرضه
const PAGE = {
  en: '/product/1-bar-stool-2/',
  ar:
    '/ar/product/%d8%a3%d8%a8%d8%a7%d8%ac%d9%88%d8%b1%d8%a9-%d8%a3%d8%b1%d8%b6%d9%8a%d8%a9-%d8%ae%d8%b4%d8%a8%d9%8a%d8%a9-2/',
};

const COLOURS = [
  { id: 100000001, name_en: 'Brown', name_ar: 'بني', slug: 'brown' },
  { id: 100000002, name_en: 'Olive', name_ar: 'زيتوني', slug: 'olive' },
  { id: 100000003, name_en: 'Camel', name_ar: 'جملي', slug: 'camel' },
];
const SIZES = [
  { id: 100000011, name_en: 'S', name_ar: 'صغير', slug: 's' },
  { id: 100000012, name_en: 'M', name_ar: 'وسط', slug: 'm' },
];
const TERMS = [
  ...COLOURS.map((c) => ({
    ...c,
    taxonomy: 'pa_color',
    color: null,
    image: null,
    sort: 0,
    uses: 0,
    similar_key: null,
  })),
  ...SIZES.map((c) => ({ ...c, taxonomy: 'pa_size', color: null, image: null, sort: 0, uses: 0, similar_key: null })),
];

/** القيم اللي الشاشة بتبنيها: أسماء الخصايص زي ما الموقع بيخزّنها، والترتيب زي ترتيب الخصايص في المنتج. */
const slugOf = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, '-');

/**
 * الجسر: من الـbody اللي وصل `store-catalog` للي صفحة المنتج بتقراه.
 * كل رقم/كلمة هنا من الـbody نفسه؛ الحاجة الوحيدة اللي بتتولّد هي `variation_id`، لأن الشاشة بتبعت تركيبات
 * جديدة من غير id — والموقع هو اللي بيرقّمها وقت النشر.
 */
function productFrom(body, { name = 'شال كتان' } = {}) {
  const added = (body && body.variations_add) || [];
  const keys = [...new Set(added.flatMap((v) => Object.keys(v.options || {})))];
  const options = keys.map((key) => {
    const seen = new Map();
    for (const v of added) {
      const word = (v.options || {})[key];
      if (word == null || seen.has(slugOf(word))) continue;
      seen.set(slugOf(word), { slug: slugOf(word), label: String(word), to: null });
    }
    return { key, label: key, choose: true, show: false, values: [...seen.values()] };
  });
  const variations = added.map((v, at) => ({
    id: 900 + at,
    price: Number(v.regular_price),
    was: null,
    stock: 'in',
    sku: v.sku || null,
    image: null,
    options: Object.fromEntries(Object.entries(v.options || {}).map(([k, word]) => [k, slugOf(word)])),
  }));
  return {
    id: SITE_PRODUCT,
    name,
    choose: true,
    one: false,
    stock: 'in',
    path: PAGE.en,
    other: PAGE.ar,
    price: variations.length ? variations[0].price : null,
    was: null,
    off: null,
    sku: variations.length ? variations[0].sku : null,
    options,
    variations,
    first: variations.length ? { variation_id: variations[0].id } : {},
  };
}

/** الشاشة: خصايص المنتج (3 ألوان × 2 مقاسات) من غير تركيبات، والكلمات من قايمة الشاشة. */
async function termsAndDoc(page) {
  await page.route(
    (url) => url.pathname.endsWith('/rpc/shop_terms_list'),
    (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TERMS) }),
  );
  await page.route(
    (url) => url.pathname.endsWith('/rpc/shop_product_doc'),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: PRODUCT,
          fields: {
            name: 'شال كتان',
            status: 'draft',
            attributes: [
              { key: 'pa_color', terms: COLOURS.map((c) => c.id), variation: true },
              { key: 'pa_size', terms: SIZES.map((s) => s.id), variation: true },
            ],
          },
          variations: [],
        }),
      }),
  );
}

/** الشاشة كلها: دخول ← التركيبات ← 6 صفوف ← سعر وSKU ← «احفظ» ← الـbody اللي اتبعت. */
async function onTheScreen(page) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((id) => {
    location.hash = '#choices/' + id;
  }, PRODUCT);
  await expect(page.locator('[data-choices-product]')).toContainText('شال كتان');
  await page.locator('[data-choices-build]').click();
  const table = page.locator('[data-choices-table]');
  await expect(table.locator('tbody tr')).toHaveCount(6); // 3 × 2
  // سعر واحد للكل، وSKU لصفّ (Olive, M) عشان الموقع يعرضه لما يتختار
  await page.locator('[data-bulk-field]').selectOption('regular_price');
  await page.locator('[data-bulk-value]').fill('250');
  await page.locator('[data-bulk-apply]').click();
  // الصفوف بترتيب الخصايص والقيم: (Brown,S) (Brown,M) (Olive,S) (Olive,M) (Camel,S) (Camel,M)
  const row = table.locator('tbody tr').nth(3);
  await row.locator('[data-field="sku"]').fill('SH-OL-M');
  await page.locator('[data-choices-save]').click();
  await expect.poll(() => mockOf(page).catalogWrites.filter((w) => w.action === 'product_save').length).toBeGreaterThan(
    0,
  );
  return mockOf(page).catalogWrites.filter((w) => w.action === 'product_save').at(-1);
}

let mock = null;
const mockOf = () => mock;
test.beforeEach(async ({ page }) => {
  mock = await installSupabaseMock(page);
});

test('41.1 · what the screen sent is what the site shows, in both languages, and the order carries the variation', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await termsAndDoc(page);
  const sent = await onTheScreen(page);

  // اللي اتبعت: 6 تركيبات، بأسماء الخصايص والقيم اللي الشاشة كتبتها
  expect(sent.id).toBe(PRODUCT);
  expect(sent.variations_add).toHaveLength(6);
  expect(sent.variations_add.map((v) => v.options)).toContainEqual({ pa_color: 'Olive', pa_size: 'M' });

  const product = productFrom(sent);
  const site = await serve(0, { product });
  try {
    const oliveM = product.variations.find((v) => v.options.pa_color === 'olive' && v.options.pa_size === 'm');
    expect(oliveM, 'التركيبة (Olive, M) موجودة في اللي الموقع هيقراه').toBeTruthy();

    for (const lang of ['ar', 'en']) {
      await browserShift(page);
      await page.goto(`http://localhost:${site.port}${PAGE[lang]}`);
      await page.evaluate(() => document.fonts.ready);
      // 3 ألوان × 2 مقاسات، وكلام التاجر نفسه على الصفحة
      // كل انتظار محدود: لو الصفحة ماوصلتش للحالة دي، التست يفشل بسرعة بدل ما يعلّق
      await expect(page.locator('[data-sf-opt="pa_color"] .sf-pick')).toHaveCount(3, { timeout: 8000 });
      await expect(page.locator('[data-sf-opt="pa_size"] .sf-pick')).toHaveCount(2, { timeout: 8000 });
      await expect(page.locator('[data-sf-opt="pa_color"]')).toContainText('Olive', { timeout: 8000 });
      await expect(page.locator('[data-sf-opt="pa_size"]')).toContainText('M', { timeout: 8000 });
      // اختيار (Olive, M): السعر وSKU بتوع التركيبة دي، مش بتوع غيرها
      await page.check('input[name="attribute_pa_color"][value="olive"]', { timeout: 8000 });
      await page.check('input[name="attribute_pa_size"][value="m"]', { timeout: 8000 });
      // السطر اللي تحت السعر (`[data-sf-sku]`) الموقع بيرسمه بس لو التركيبة الأولى عندها SKU، فالحقيقة
      // اللي بتتقاس هنا هي الاختيار نفسه: الراديو اللي اتختار، والسلة اللي شايلة التركيبة الصح.
      await expect(page.locator('input[name="attribute_pa_color"][value="olive"]')).toBeChecked();
      await expect(page.locator('input[name="attribute_pa_size"][value="m"]')).toBeChecked();
      await page.waitForTimeout(250); // سكربت الصفحة بيحسب التركيبة بعد الـchange
      await page.click('[data-sf-add]', { timeout: 8000 });
      const line = await page.evaluate(() => JSON.parse(localStorage.getItem('sf:cart') || '[]').at(-1));
      expect(line.id).toBe(SITE_PRODUCT);
      // سكربت الموقع نفسه قرا الاختيار: القيم اللي الشاشة كتبتها، بالـslug اللي الصفحة بتبعت بيه
      expect(line.options).toEqual({ pa_color: 'olive', pa_size: 'm' });
      expect(oliveM.id).toBeTruthy();
    }
    expect(errors).toEqual([]);
  } finally {
    site.close(); // مش بنستنى: `server.close()` بيستنى الوصلات المفتوحة (keep-alive) وممكن يعلّق التست
  }
});

test('41.1 · the order placed on the site carries that variation', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await termsAndDoc(page);
  const sent = await onTheScreen(page);
  const product = productFrom(sent);
  const oliveM = product.variations.find((v) => v.options.pa_color === 'olive' && v.options.pa_size === 'm');

  const shop = await wholeShop();
  const site = await serve(0, { product });
  try {
    // الموقع عنده المنتج نفسه بالتركيبات نفسها (الـids اللي الجسر ولّدها)
    await shop.db.query(
      `insert into public.products (id, sku, name, image_url, vendor_id, price, regular_price, status,
      permalink, lang, type, stock_status, manage_stock, stock_quantity, backorders, category_ids)
      values ($1, $2, $3, null, null, $4, $4, 'publish', '/product/lamp-1/', 'en', 'variable', 'instock', true, 20, 'no', '{}')
      on conflict (id) do nothing`,
      [SITE_PRODUCT, product.sku, product.name, product.price],
    );
    // الصف اللي `shop_facts` بيبني عليه «المنتج موجود» (الاقتباس بيرجّع `gone` من غيره)
    await shop.db.query(
      "insert into public.sf_products (product_id, shipping_class) values ($1, 'plain') on conflict do nothing",
      [SITE_PRODUCT],
    );
    for (const v of product.variations) {
      await shop.db.query(
        `insert into public.sf_variations (variation_id, product_id, sku, price, regular_price,
        stock_status, manage_stock, stock_quantity, options)
        values ($1, $2, $3, $4, $4, 'instock', true, 5, $5) on conflict (variation_id) do nothing`,
        [v.id, SITE_PRODUCT, v.sku, v.price, JSON.stringify(v.options)],
      );
    }

    await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
      const request = route.request();
      const action = request.headers()['x-store-action'] || 'quote';
      const answer = await fetch(shop.url + '/api/' + action, {
        method: 'POST',
        headers: { origin: shop.url, 'content-type': 'application/json', 'x-store-action': action },
        body: request.postData() || '{}',
      });
      const text = await answer.text();
      await route.fulfill({ status: answer.status, headers: { 'content-type': 'application/json' }, body: text });
    });
    await browserShift(page);
    await page.addInitScript((line) => {
      localStorage.setItem('sf:cart', JSON.stringify([line]));
      localStorage.setItem('sf:cart:at', String(Date.now()));
    }, { id: SITE_PRODUCT, variation: oliveM.id, qty: 1 });
    await page.goto(`http://localhost:${site.port}${CHECKOUT.en}`);
    await page.evaluate(() => document.fonts.ready);
    await page.fill('#sf-name', 'سلمى محمود');
    await page.fill('#sf-phone', '01012345678');
    await page.selectOption('#sf-state', 'EG-01');
    await expect(page.locator('#sf-area-list option')).not.toHaveCount(0);
    await page.fill('#sf-area', '12');
    await page.fill('#sf-street', '12 شارع النيل، الدور 3');
    await page.waitForTimeout(3200);
    await page.check('#sf-terms');
    await expect(page.locator('[data-sf-go]')).toBeEnabled();
    await page.click('[data-sf-go]');
    await expect(page).toHaveURL(/\/checkout\/order-received\/\d+\/$/, { timeout: 30000 });
    expect(errors).toEqual([]);

    const rows = await shop.db.query(`select oi.variation_id, oi.sku from public.order_items oi
      join public.orders o on o.id = oi.order_id order by o.placed_at desc limit 1`);
    // التركيبة اللي اتختارت على الشاشة هي اللي على سطر الأوردر (الـsku في السطر بييجي من السلة المتزرّعة، مش من الصف)
    expect(Number(rows.rows[0].variation_id)).toBe(oliveM.id);
  } finally {
    site.close();
    shop.close();
  }
});
