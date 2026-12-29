import { test, expect } from '@playwright/test';
import { LIVE } from './supabase-mock.mjs';
import { seedPieces, addPiece, next, PIECES, OPS } from './bundle-walk.mjs';
import { setup, signIn } from './tour-walk.mjs';

// «العروض المجمعة» — B5 (29 Dec, brief-B5-v2.md §1): the page in the right-hand menu with «العروض» and «الأقسام». What it is walked
// for: the menu's own line, the two offers (one ready, one short of its category and its pieces), the price the admin sees and the
// member who adds products does not, the tree under the main category `bundles` and the main category made from the page itself, and
// the phone, where the table is the kit's own cards. Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });

const ADMIN = 'admin.dev@ibtekr.local';
const T0 = '2026-01-01T00:00:00Z';
const ROOT = 9400; const SUB = 9401;
// the site's categories: «العروض المجمعة» with one sub-category, plus what the mock already has
function seedCats(mock, withRoot = true) {
  if (!withRoot) return mock;
  mock.wooCategories.push({ id: ROOT, name: 'Bundles', slug: 'bundles', parent_id: null, updated_at: T0 });
  mock.wooCategories.push({ id: SUB, name: 'Screens', slug: 'screens', parent_id: ROOT, updated_at: T0 });
  return mock;
}
// two saved bundles in the studio's own table — the batch is a studio_batches row of type «Bundle» with state.bundle
function seedBundles(mock) {
  const row = (id, title, bundle) => ({ id, title, brand_id: null, vendor_id: null, type: 'Bundle', step: 5, status: 'draft', result: null, updated_at: T0, archived_at: null,
    state: { flow: 2, case: 'bundle', type: 'Bundle', bundle } });
  mock.studioBatches.push(row('0b6f2f5e-1d2c-4a8b-9e3f-000000000101', 'طقم البامبو — طقم (عرض مجمّع)', {
    pieces: [{ productId: PIECES[0].id, qty: 1 }, { productId: PIECES[1].id, qty: 1 }],
    nameAr: 'طقم البامبو', nameEn: 'Bamboo Set', descAr: '', descEn: '', categoryId: SUB, discountPct: 12, main: null }));
  mock.studioBatches.push(row('0b6f2f5e-1d2c-4a8b-9e3f-000000000102', 'طقم ناقص — طقم (عرض مجمّع)', {
    pieces: [{ productId: PIECES[2].id, qty: 1 }], nameAr: 'طقم ناقص', nameEn: 'Short Set', descAr: '', descEn: '', categoryId: null, discountPct: 0, main: null }));
  return mock;
}
async function pageWithBundles(page, opts = {}) {
  const mock = seedBundles(seedCats(seedPieces(await setup(page)), opts.withRoot !== false));
  await signIn(page, opts.who || ADMIN);
  return mock;
}

test('the menu line is where Safwat put it, and the page opens on «العروض» with both offers and their counts', async ({ page }) => {
  await pageWithBundles(page);
  const nav = page.locator('.sidebar .nav-item[data-page]');
  const order = await nav.evaluateAll((l) => l.filter((b) => !b.hidden).map((b) => b.dataset.page));
  expect(order.indexOf('bundles')).toBe(order.indexOf('products') + 1); // right after «المنتجات»
  await page.locator('.sidebar .nav-item[data-page="bundles"]').click();
  await expect(page).toHaveURL(/#bundles$/);
  const main = page.locator('#pg-bundles');
  await expect(main.locator('.tabs [role=tab]')).toHaveCount(2);
  await expect(main.getByRole('tab', { name: 'العروض' })).toHaveAttribute('aria-selected', 'true');
  await expect(main).toContainText('طقم البامبو');
  await expect(main).toContainText('Bamboo Set'); // the English name under the Arabic one
  await expect(main).toContainText('طقم ناقص');
  // the chips count both states
  await expect(main.locator('[data-bundle-filter="all"]')).toContainText('2');
  await expect(main.locator('[data-bundle-filter="ready"]')).toContainText('1');
  await expect(main.locator('[data-bundle-filter="draft"]')).toContainText('1');
  // the draft says what it is short of, by name — the pieces and the category (its discount is the admin's line too)
  await expect(main).toContainText('مسودة');
  await expect(main).toContainText('ناقص:');
  await expect(main).toContainText('قطعتين على الأقل');
  await expect(main).toContainText('القسم');
  await expect(main).toContainText('جاهز للنشر');
  // the ready one's price, for the admin: the offer price beside what it was before
  await expect(main).toContainText('18,480'); // 21,000 at 12% off Ibtekr's share
  await expect(main).toContainText('بدل 21,000');
  // the filter leaves one row, and the search finds a bundle by one of its pieces' SKU
  await main.locator('[data-bundle-filter="draft"]').click();
  await expect(main).not.toContainText('طقم البامبو');
  await main.locator('[data-bundle-filter="all"]').click();
  await page.fill('[data-bundle-page-q]', PIECES[0].sku);
  await expect(main).not.toContainText('طقم ناقص');
  await expect(main).toContainText('طقم البامبو');
});

test('the price is the admin\'s: the member who adds products sees no number, and the discount says whose it is', async ({ page }) => {
  await pageWithBundles(page, { who: OPS });
  await page.locator('.sidebar .nav-item[data-page="bundles"]').click();
  const main = page.locator('#pg-bundles');
  await expect(main).toContainText('طقم البامبو');
  await expect(main).toContainText('مستني الأدمن'); // the draft without a discount
  await expect(main).toContainText('اتحدد'); // the one the admin priced, no number
  await expect(main).not.toContainText('18,480');
  await expect(main).not.toContainText('بدل');
  await expect(main).toContainText('الخصم (الأدمن)');
});

test('«الأقسام»: the branch under the main category, its counts, and «شوف الصفحة» — and the main category made from the page', async ({ page }) => {
  const mock = await pageWithBundles(page);
  await page.locator('.sidebar .nav-item[data-page="bundles"]').click();
  await page.locator('#pg-bundles').getByRole('tab', { name: 'الأقسام' }).click();
  await expect(page).toHaveURL(/#bundles-cats$/);
  const main = page.locator('#pg-bundles');
  await expect(main).toContainText('أقسام «العروض المجمعة»');
  await expect(main.locator('[data-cat="' + SUB + '"]')).toContainText('Screens');
  await expect(main.locator('[data-cat="' + SUB + '"]')).toContainText('1 عرض'); // the one bundle in it
  // the main category is not a row of its own: no delete for it, and no «قسم رئيسي جديد»
  await expect(main).not.toContainText('قسم رئيسي جديد');
  await expect(main.locator('[data-cat="' + ROOT + '"]')).toHaveCount(0);
  // each category opens its own page on the site, by the address the site writes (the main category first), and the main one is the
  // bundles' page there
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await main.locator('[data-cat-menu="' + SUB + '"] button').click();
  await expect(page.getByRole('menuitem', { name: 'افتح في السجل' })).toHaveCount(0); // the products page's own
  await page.getByRole('menuitem', { name: 'شوف الصفحة' }).click();
  await main.locator('[data-bundle-root-see]').click();
  const opened = await page.evaluate(() => window.__opened); const origin = new URL(opened[0]).origin; // the site's own, from its products' links
  expect(opened).toEqual([origin + '/product-category/bundles/screens/', origin + '/product-category/bundles/']);
  expect(mock.products.map((p) => String(p.permalink || '').split('/product')[0])).toContain(origin);
  // the main category's names are edited from here, never its slug: the page and the site find it by `bundles`
  await main.locator('[data-bundle-root-edit]').click();
  await expect(page.locator('.modal #slug')).toBeDisabled();
  await expect(page.locator('.modal')).toContainText('ثابت');
  expect(mock.wooCategories.find((c) => c.id === ROOT).slug).toBe('bundles');
});

test('no main category yet: the page says so and makes it from its own form, filled — and the tree shows without a reload', async ({ page }) => {
  const mock = await pageWithBundles(page, { withRoot: false });
  await page.locator('.sidebar .nav-item[data-page="bundles"]').click();
  await page.locator('#pg-bundles').getByRole('tab', { name: 'الأقسام' }).click();
  const main = page.locator('#pg-bundles');
  await expect(main).toContainText('لسه مفيش قسم «العروض المجمعة» على الموقع');
  await main.locator('[data-bundle-mkroot]').click();
  const m = page.locator('.modal');
  await expect(m).toContainText('قسم «العروض المجمعة» على الموقع');
  await expect(m.locator('input#en')).toHaveValue('Bundles');
  await expect(m.locator('input#slug')).toHaveValue('bundles');
  await expect(m.locator('input#slug')).toBeDisabled(); // another slug here = a category the page never finds
  await m.getByRole('button', { name: 'اعمل القسم' }).click();
  // the site took it (woo-sync category_create), the mirror has it, and the tree is drawn — no reload
  await expect(main).toContainText('أقسام «العروض المجمعة»');
  expect(mock.categoriesCreated.some((c) => c.slug === 'bundles')).toBe(true);
  await expect(page).toHaveURL(/#bundles-cats$/);
});

test('the phone: the offers are the kit\'s own cards with a label on every value, and the page does not slide sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await pageWithBundles(page);
  await page.evaluate(() => { location.hash = 'bundles'; });
  const main = page.locator('#pg-bundles');
  await expect(main).toContainText('طقم البامبو');
  // every cell carries the column's name (data-l) — the kit's own card on a phone
  const labels = await main.locator('.bnp-table td[data-l]').evaluateAll((l) => l.map((td) => td.getAttribute('data-l')).filter(Boolean));
  expect(labels).toEqual(expect.arrayContaining(['القطع', 'السعر', 'القسم', 'المتاح', 'الحالة']));
  // the page itself never scrolls sideways (R5)
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
});

// ---- the review of B5-v1 (29 Dec): what the page says when the data is late, old or gone
const wait = (page, re, ms) => page.route(re, async (r) => { await new Promise((ok) => setTimeout(ok, ms)); await r.fallback(); });

test('a new bundle from the page is on the page when the member comes back — one press makes one, and one left empty is not kept', async ({ page }) => {
  const mock = await pageWithBundles(page); const had = mock.studioBatches.length; const live = () => mock.studioBatches.filter((b) => !b.archived_at);
  await page.evaluate(() => { location.hash = 'bundles'; });
  const main = page.locator('#pg-bundles'); await expect(main).toContainText('طقم البامبو');
  await page.locator('[data-bundle-new]').dblclick();
  await expect(page).toHaveURL(/#products-flow-[\w-]+-1$/); await expect(page.locator('.modal')).toHaveCount(0);
  await page.waitForTimeout(300); expect(mock.studioBatches.length).toBe(had + 1); expect(mock.studioBatches[had].type).toBe('Bundle');
  await page.getByRole('button', { name: 'اخرج' }).click(); // nothing in it
  await expect(page).toHaveURL(/#bundles$/); await expect.poll(() => live().length).toBe(had);
  await expect(main.locator('[data-bundle-filter="all"]')).toContainText(String(had));
  // two pieces and out: the row is there with them, no reload
  await page.locator('[data-bundle-new]').click(); await expect(page.locator('[data-bundle-q]')).toBeVisible();
  await addPiece(page, PIECES[0]); await addPiece(page, PIECES[2]);
  await page.getByRole('button', { name: 'اخرج' }).click();
  await expect(main.locator('[data-bundle-filter="all"]')).toContainText(String(had + 1));
  const row = main.locator('.bnp-table tbody tr', { hasText: 'طقم من غير اسم' });
  await expect(row).toContainText('قطعتين'); await expect(row).toContainText('ناقص: الاسم بالعربي');
  // and an edit made in the steps is what the page says next
  await row.getByRole('button', { name: 'كمّل' }).click(); await next(page, 1); await page.fill('#bndl-f-nameAr', 'طقم الضيوف');
  await page.getByRole('button', { name: 'اخرج' }).click();
  await expect(main).toContainText('طقم الضيوف'); await expect(main).not.toContainText('طقم من غير اسم');
  expect(mock.unhandled).toEqual([]);
});

test('while the products are on their way the page only says it is loading — no piece «اتشالت», no «لسه مفيش قسم» and no button to make it', async ({ page }) => {
  await wait(page, /\/rest\/v1\/products\?/, 2500);
  const mock = seedBundles(seedCats(seedPieces(await setup(page)))); await wait(page, /\/rest\/v1\/products\?/, 2500);
  await signIn(page, ADMIN); await page.evaluate(() => { location.hash = 'bundles-cats'; });
  const main = page.locator('#pg-bundles');
  await expect(main).toContainText('بنحمّل الأقسام'); await expect(main.locator('[data-bundle-mkroot]')).toHaveCount(0);
  await main.getByRole('tab', { name: 'العروض' }).click();
  await expect(main).toContainText('بنحمّل العروض'); await expect(main).not.toContainText('اتشالت');
  await expect(main).toContainText('طقم البامبو', { timeout: 15000 }); await expect(main).not.toContainText('اتشالت');
  expect(mock.unhandled).toEqual([]);
});

test('a piece that ran out or left the site is told by its name, its picture is the site\'s own, and a category deleted since is missing again', async ({ page }) => {
  const signs = []; page.on('request', (r) => { if (/\/storage\/v1\/object\/sign\//.test(r.url())) signs.push(r.url()); });
  await page.route('https://ibtekr.club/wp-content/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>' }));
  const mock = seedBundles(seedCats(seedPieces(await setup(page)))); const of = (i) => mock.products.find((x) => x.id === PIECES[i].id);
  of(0).image_url = 'https://ibtekr.club/wp-content/uploads/mirror.jpg'; of(1).status = 'trash'; of(1).trashed_at = T0;
  Object.assign(mock.productStock.find((x) => x.sku === PIECES[0].sku), { maker_ready: 0, site_sync: true, when_out: 'out' }); // «نفد» on the site, not «بالطلب»
  const b = mock.studioBatches[mock.studioBatches.length - 2].state.bundle; b.pieces.push({ productId: 987654, qty: 1 }); b.categoryId = 555111;
  await signIn(page, ADMIN); await page.evaluate(() => { location.hash = 'bundles'; });
  const row = page.locator('#pg-bundles .bnp-table tbody tr', { hasText: 'طقم البامبو' });
  await expect(row).toContainText('خلصت: ' + PIECES[0].name);
  await expect(row).toContainText('اتشالت من الموقع: ' + PIECES[1].name); await expect(row).toContainText('اتشالت من الموقع: #987654');
  await expect(row).toContainText('القسم'); await expect(row).toContainText('مسودة'); await expect(row).toContainText('3 قطع');
  await expect(row.locator('.bnp-thumbs img')).toHaveAttribute('src', /wp-content\/uploads\/mirror\.jpg/);
  expect(signs.filter((u) => /wp-content/.test(decodeURIComponent(u)))).toEqual([]); // the bucket is asked for its own files only
});

test('the list that could not be read says so and is asked for again by its button; another member\'s change shows by itself', async ({ page }) => {
  const mock = seedBundles(seedCats(seedPieces(await setup(page)))); let down = true;
  await page.route(/\/rest\/v1\/studio_batches\?.*Bundle/, (r) => (down ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"down"}' }) : r.fallback()));
  await signIn(page, ADMIN); await page.evaluate(() => { location.hash = 'bundles'; });
  const main = page.locator('#pg-bundles'); await expect(main.locator('[role="alert"]')).toContainText('مقدرناش نجيب العروض المجمعة');
  down = false; await main.locator('[data-bundle-again]').click(); await expect(main).toContainText('طقم البامبو'); await expect(main.locator('[role="alert"]')).toHaveCount(0);
  // the live signal (0104 «studio») reads the studio again, and the page with it — what is on the screen stays until the new list is here
  mock.studioBatches.at(-1).state.bundle.nameAr = 'اتغيّر عند عضو تاني';
  await page.evaluate(() => window.IBStudio.load({ quiet: true }));
  await expect(main).toContainText('اتغيّر عند عضو تاني'); await expect(main).toContainText('طقم البامبو');
});

test('the page opened by its address, or refreshed: the offers and the buttons are there once the member is known', async ({ page }) => {
  await pageWithBundles(page); await page.evaluate(() => { location.hash = 'bundles'; });
  const main = page.locator('#pg-bundles'); await expect(main).toContainText('طقم البامبو');
  await page.reload();
  await expect(main).toContainText('طقم البامبو'); await expect(main).toContainText('18,480'); await expect(main.locator('[data-bundle-new]')).toBeVisible();
  await expect(main).not.toContainText('لما تتنشر');
});

test('a member who sees the products and does not add them: a line saying so — no buttons, and no number that was not read', async ({ page }) => {
  const mock = seedBundles(seedCats(seedPieces(await setup(page))));
  mock.profiles.find((p) => p.email === OPS).custom_perms = { 'products.view': 'F', 'products.add': 'N' };
  await signIn(page, OPS); await page.evaluate(() => { location.hash = 'bundles'; });
  const main = page.locator('#pg-bundles');
  await expect(main).toContainText('العروض بتظهر هنا لما تتنشر'); await expect(main.locator('[data-bundle-new]')).toHaveCount(0); await expect(main).not.toContainText('طقم البامبو');
  await main.getByRole('tab', { name: 'الأقسام' }).click();
  await expect(main.locator('[data-cat="' + SUB + '"]')).toContainText('Screens'); await expect(main.locator('[data-cat-count]')).toHaveCount(0); // «0 عرض» would be a guess
  await expect(main.locator('[data-cat-new], [data-bundle-root-edit]')).toHaveCount(0);
});

test('the bundle\'s second step picks from the branch only, and a category made there is the bundle\'s', async ({ page }) => {
  const mock = await pageWithBundles(page);
  await page.evaluate((id) => { location.hash = 'products-flow-' + id + '-2'; }, mock.studioBatches[mock.studioBatches.length - 1].id);
  const field = page.locator('#bndlCat'); await expect(field).toBeVisible();
  expect((await field.boundingBox()).height).toBeLessThanOrEqual(48); // a control's own height, beside «قسم جديد»
  await field.click(); await expect(page.locator('.modal .cat-pick')).toHaveText(/^\W*Screens\W*$/); await page.keyboard.press('Escape');
  await page.locator('[data-bundle-newcat]').click(); const m = page.locator('.modal'); await expect(m).toContainText('Bundles');
  await m.locator('input#en').fill('Ramadan'); await m.locator('input#ar').fill('رمضان'); await m.getByRole('button', { name: 'اعمل القسم' }).click();
  await expect(field).toContainText('Ramadan');
  expect(mock.categoriesCreated.at(-1)).toMatchObject({ name_en: 'Ramadan', parent: ROOT });
  await expect.poll(() => mock.studioBatches.at(-1).state.bundle.categoryId).toBeGreaterThan(0);
});

test('the phone\'s card: the name and the two buttons do not sit on each other', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = seedBundles(seedCats(seedPieces(await setup(page)))); mock.studioBatches[mock.studioBatches.length - 2].state.bundle.nameAr = 'طقم البامبو والستائر المنسوجة يدوي لأوضة المعيشة';
  await signIn(page, ADMIN); await page.evaluate(() => { location.hash = 'bundles'; });
  const row = page.locator('#pg-bundles .bnp-table tbody tr').first(); await expect(row).toContainText('طقم البامبو والستائر');
  await expect.poll(() => row.evaluate((r) => { const n = r.querySelector('.bnp-nm').getBoundingClientRect(); const a = r.querySelector('.bnp-acts').getBoundingClientRect(); return n.height > 0 && a.height > 0 && a.top >= n.bottom; })).toBe(true);
});
