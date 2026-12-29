import { test, expect } from '@playwright/test';
import { LIVE } from './supabase-mock.mjs';
import { seedPieces, PIECES, OPS } from './bundle-walk.mjs';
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
  // the branch's own category menu carries «شوف الصفحة»
  await main.locator('[data-cat-menu="' + SUB + '"] button').click();
  await expect(page.getByRole('menuitem', { name: 'شوف الصفحة' })).toBeVisible();
  await page.keyboard.press('Escape');
  // and the site keeps the slug of the main category: «تعديل» on a sub-category opens the form; the main one is not editable from here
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
  await expect(m.locator('#cat-en, input#en')).toHaveValue('Bundles');
  await expect(m.locator('#cat-slug, input#slug')).toHaveValue('bundles');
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
  const labels = await main.locator('.bndl-table td[data-l]').evaluateAll((l) => l.map((td) => td.getAttribute('data-l')).filter(Boolean));
  expect(labels).toEqual(expect.arrayContaining(['القطع', 'السعر', 'القسم', 'المتاح', 'الحالة']));
  // the page itself never scrolls sideways (R5)
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
});
