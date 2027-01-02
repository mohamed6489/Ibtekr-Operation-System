import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-039 · «الشكل» in the panel: the site default, the exceptions under it, and the fields an exception leaves empty so
// it inherits. Mock only — the rows are the mock's, the drawing is the page's.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});
const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(800);
};
const CAT = 'category|/product-category/decor/';

test('SF-039 · the shapes: the default, one exception, what it inherits, and clearing it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const mock = await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-templates');
  await expect(page.locator('[data-tpl-card]')).toHaveCount(2);
  // the site default says it is the one everything else falls back to
  await expect(page.locator('[data-tpl-title="site|"]')).toContainText('الافتراضي');
  await expect(page.locator('[data-tpl-card="site|"]')).toContainText('كل قسم وكل منتج مالهوش استثناء بياخد اللي هنا');
  // the exception names its category and the one field it writes; the fields it leaves empty say they inherit
  await expect(page.locator(`[data-tpl-title="${CAT}"]`)).toContainText('/product-category/decor/');
  await expect(page.locator(`[data-tpl-row="${CAT}"][data-tpl-f="list_layout"]`)).toHaveValue('tiles');
  await expect(page.locator(`[data-tpl-row="${CAT}"][data-tpl-f="product_layout"]`)).toHaveValue('');
  await expect(page.locator(`[data-tpl-row="${CAT}"][data-tpl-f="product_layout"] option:checked`)).toContainText(
    'بياخد اللي فوقه',
  );
  await expect(page.locator(`[data-tpl-row="${CAT}"][data-tpl-f="count"]`)).toHaveValue('12');
  // the two yes/no fields are three-state, so «not written» is a state you can see and not an empty box that reads «no»
  await expect(page.locator(`[data-tpl-row="${CAT}"][data-tpl-f="show_was"]`)).toHaveValue('');
  await expect(page.locator(`[data-tpl-row="${CAT}"][data-tpl-f="show_was"] option:checked`)).toContainText(
    'زي الافتراضي',
  );
  await expect(page.locator(`[data-tpl-row="${CAT}"][data-tpl-f="add_button"]`)).toHaveValue('');
  // the default has no «زي الافتراضي»: it is the value everything else inherits
  await expect(page.locator('[data-tpl-row="site|"][data-tpl-f="show_was"] option')).toHaveCount(2);
  await expect(page.locator('[data-tpl-row="site|"][data-tpl-f="show_was"]')).toHaveValue('true');
  // one set to «لأ», the other left inheriting — the state that has to be visible
  await page.selectOption(`[data-tpl-row="${CAT}"][data-tpl-f="show_was"]`, 'false');
  await page.screenshot({ path: '/downloads/sf039-templates-1440.png' });
  // saving one field sends that field, and only that field: the rest stay unwritten so they keep inheriting
  await page.fill(`[data-tpl-row="${CAT}"][data-tpl-f="count"]`, '8');
  await page.click(`[data-tpl-save="${CAT}"]`);
  await page.waitForTimeout(600);
  const saves = (mock.tplCalls || []).filter((c) => c.name === 'shop_put_template');
  expect(saves.length).toBe(1);
  expect(saves[0].body.p.scope).toBe('category');
  expect(saves[0].body.p.ref).toBe('/product-category/decor/');
  expect(saves[0].body.p.count).toBe(8);
  expect(saves[0].body.p.product_layout).toBe(null);
  expect(saves[0].body.p.show_was).toBe(false);
  expect(saves[0].body.p.add_button).toBe(null);
  await expect(page.locator(`[data-tpl-row="${CAT}"][data-tpl-f="count"]`)).toHaveValue('8');
  // clearing deletes the row, so the shape falls back to the site's rather than being stored as a copy of it
  await page.click(`[data-tpl-clear="${CAT}"]`);
  await page.waitForTimeout(600);
  const clears = (mock.tplCalls || []).filter((c) => c.name === 'shop_put_template' && c.body.p.clear === true);
  expect(clears.length).toBe(1);
  expect(clears[0].body.p.scope).toBe('category');
  await expect(page.locator('[data-tpl-card]')).toHaveCount(1);
  await expect(page.locator('[data-tpl-said]')).toContainText('رجع للي فوقه');
});

test('SF-039 · 390: the shapes stay inside the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-templates');
  await expect(page.locator('[data-tpl-card]')).toHaveCount(2);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await page.screenshot({ path: '/downloads/sf039-templates-390.png', fullPage: true });
});
