import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-023 · «الصفحات» in the panel: the home, a page and an article, each with its two addresses and its state, the kind
// filter and the search. Mock only — the rows are the mock's, the drawing is the page's.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});

const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(700);
};

test('SF-023 · the pages list: three rows, their states, the kind filter and the search', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-pages');
  await expect(page.locator('[data-page-row]')).toHaveCount(3);
  await expect(page.locator('[data-pages-count]')).toContainText('3');
  // the state of each row is said in a word, not a colour
  await expect(page.locator('[data-page-state="1002"]')).toContainText('مسودة');
  await expect(page.locator('[data-page-state="1003"]')).toContainText('ناقصة ترجمة');
  // both addresses are on the row
  await expect(page.locator('[data-page-row="1002"]')).toContainText('/ar/about-us');
  await page.screenshot({ path: '/downloads/sf023-pages-1440.png' });
  // the kind filter
  await page.getByRole('tab', { name: 'مقالات' }).click();
  await page.waitForTimeout(300);
  await expect(page.locator('[data-page-row]')).toHaveCount(1);
  await expect(page.locator('[data-page-row="1003"]')).toBeVisible();
  await page.getByRole('tab', { name: 'الكل' }).click();
  await page.waitForTimeout(300);
  // the search, over both titles and the address
  await page.fill('[data-pages-q]', 'من نحن');
  await page.waitForTimeout(300);
  await expect(page.locator('[data-page-row]')).toHaveCount(1);
  await page.fill('[data-pages-q]', 'how-we-pack');
  await page.waitForTimeout(300);
  await expect(page.locator('[data-page-row="1003"]')).toBeVisible();
  await page.fill('[data-pages-q]', 'nothing-like-this');
  await page.waitForTimeout(300);
  await expect(page.locator('[data-page-row]')).toHaveCount(0);
});

test('SF-023 · 390: the list stays inside the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-pages');
  await expect(page.locator('[data-page-row]')).toHaveCount(3);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await page.screenshot({ path: '/downloads/sf023-pages-390.png', fullPage: true });
});
