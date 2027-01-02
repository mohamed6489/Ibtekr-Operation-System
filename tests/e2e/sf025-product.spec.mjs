import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';

// SF-025 · on the `system` platform the product screen writes through `store-catalog`, not `woo-sync` — the same screen, the
// same request, the same answer. The product here has variations, because a merchant's first real product usually does.
// Mock only: the request the screen sent is what is asserted (mock.catalogWrites), and that woo-sync was not called.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null;
let pageErrors = [];
let warnings = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (the call the screen made)');
  pageErrors = [];
  warnings = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'warning') warnings.push(m.text());
  });
  mock = await installSupabaseMock(page);
  // the store's platform row: `system` (the mock seeds none, and no row means WooCommerce)
  mock.settings.push({ section: 'store', data: { platform: 'system' } });
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
  // rule 1-و: nothing on this page reads the platform before the settings are loaded
  expect(warnings.filter((w) => w.includes('before ensure()'))).toEqual([]);
});

for (const width of [390, 820, 1440]) {
  test(`SF-025 · a product with variations is read and saved through store-catalog, and woo-sync is never called (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/');
    await expect(page.locator('#login')).toBeVisible();
    await page.fill('#lg-id', ADMIN);
    await page.fill('#lg-pw', DEV_PW);
    await page.getByRole('button', { name: 'دخول', exact: true }).click();
    await expect(page.locator('#root')).toBeVisible();
    // the page by its address: the sidebar is a drawer at 390, and this spec is about the product, not the menu
    await page.evaluate(() => {
      location.hash = '#products-records';
    });
    await expect(page.locator('#pg-products .pr-table')).toBeVisible();

    // the variable product: read live, through store-catalog
    await page.locator('[data-pedit="9002"]').click();
    await expect(page.locator('#e-en')).toHaveValue('Macrame Curtain');
    await page.getByRole('tab', { name: 'المتغيرات' }).click();
    await expect(page.locator('#vv-r0')).toBeVisible();
    // a sentence that names WooCommerce has no place on a platform that has none
    const note = page.locator('#pg-products').getByText('السعر والمخزون بيتحدثوا').first();
    await expect(note).toBeVisible();
    await expect(note).not.toContainText('ووكومرس');
    const got = (mock.catalogWrites || []).filter((c) => c.action === 'product_get');
    expect(got.length).toBeGreaterThan(0);
    expect(got.at(-1).id).toBe(9002);

    // one variation's price, then save
    await page.fill('#vv-r0', '1200');
    await page.getByRole('button', { name: 'احفظ على الموقع' }).first().click();
    await expect(page.locator('.toast.show')).toBeVisible();
    const saved = (mock.catalogWrites || []).filter((c) => c.action === 'product_save');
    expect(saved.length).toBe(1);
    expect(saved[0].id).toBe(9002);
    expect(saved[0].variations).toEqual([{ id: 9901, regular_price: '1200' }]);
    // nothing went to woo-sync: the switch is the whole point
    expect(mock.productWrites || []).toEqual([]);
    expect(mock.syncs || []).toEqual([]);
    await page.screenshot({ path: `/downloads/sf025-product-variations-${width}.png`, fullPage: false });
  });
}
