import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-026 · «الصور» in the panel: the library's rows as `shop_media` keeps them, the search, and a name saved where it is.
// Mock only — the rows are the mock's, the drawing is the page's.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});

const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(700);
};

test('SF-026 · the library: two rows, the search, and the alt saved in place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1600 });
  const mock = await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-pictures');
  await expect(page.locator('[data-media-row]')).toHaveCount(2);
  await expect(page.locator('[data-media-count]')).toContainText('كل 2 صورة');
  // the room and the sizes are said in words, from the row's own numbers
  await expect(page.locator('[data-media-row]').first()).toContainText('640×427');
  await expect(page.locator('[data-media-row]').first()).toContainText('640x427');
  await page.screenshot({ path: '/downloads/sf026-pictures-1440.png' });
  // the search narrows by the path and by either name
  await page.fill('[data-media-q]', 'instagram');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-media-row]')).toHaveCount(1); // the name is searched, not only the path
  await expect(page.locator('[data-media-row]').first()).toHaveAttribute('data-media-row', /social/);
  await page.fill('[data-media-q]', 'bamboo');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-media-row]')).toHaveCount(1);
  // a name changed and saved where it is: the row goes back with the same path and the new words
  await page.fill('[data-media-alt-en]', 'Bamboo set, six pieces');
  await page.click('[data-media-save]');
  await page.waitForTimeout(500);
  await expect(page.locator('[data-media-said]')).toContainText('الاسم اتحفظ');
  const calls = mock.mediaCalls || [];
  const saved = calls.filter((c) => c.name === 'shop_media_taken').pop();
  expect(saved).toBeTruthy();
  expect(saved.body.p.alt_en).toBe('Bamboo set, six pieces');
  expect(saved.body.p.path).toBe('/media/2027/01/bamboo-set-01-0123abcd-640.webp');
  await page.screenshot({ path: '/downloads/sf026-pictures-saved-1440.png' });
});

test('SF-026 · 390: the library stays inside the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-pictures');
  await expect(page.locator('[data-media-row]')).toHaveCount(2);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0); // nothing runs off the side of a 390 screen
  await page.screenshot({ path: '/downloads/sf026-pictures-390.png', fullPage: true });
});
