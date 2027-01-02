import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-039 · «المجموعات» in the panel: the collections, the products each one holds **now**, its two addresses, and the
// switch that takes it off the site. Mock only — the rows are the mock's, the drawing is the page's.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});
const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(800);
};

test('SF-039 · the collections: two rows, their live counts, both addresses, and the switch', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const mock = await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-collections');
  await expect(page.locator('[data-coll-row]')).toHaveCount(2);
  await expect(page.locator('[data-coll-name="1"]')).toContainText('بوهيمي بأقل من ١٠٠٠');
  await expect(page.locator('[data-coll-count="1"]')).toContainText('12 منتج');
  await expect(page.locator('[data-coll-row="1"]')).toContainText('/collection/boho-under-1000/');
  await expect(page.locator('[data-coll-row="1"]')).toContainText('/ar/collection/boho-taht-1000/');
  // the hand collection with nothing in it says so, and is already off
  await expect(page.locator('[data-coll-count="2"]')).toContainText('مفيش منتجات');
  await expect(page.locator('[data-coll-row="2"]')).toContainText('مقفولة');
  await page.screenshot({ path: '/downloads/sf039-collections-1440.png' });
  // the switch
  await page.click('[data-coll-toggle="1"]');
  await page.waitForTimeout(500);
  const calls = (mock.collCalls || []).filter((c) => c.name === 'shop_collection_on');
  expect(calls.length).toBe(1);
  expect(calls[0].body.p_id).toBe(1);
  expect(calls[0].body.p_on).toBe(false);
  await expect(page.locator('[data-coll-row="1"]')).toContainText('مقفولة');
  await expect(page.locator('[data-colls-said]')).toContainText('اتقفلت');
});

test('SF-039 · 390: the collections stay inside the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-collections');
  await expect(page.locator('[data-coll-row]')).toHaveCount(2);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await page.screenshot({ path: '/downloads/sf039-collections-390.png', fullPage: true });
});
