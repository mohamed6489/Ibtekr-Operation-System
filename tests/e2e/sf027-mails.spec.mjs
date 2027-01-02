import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';

// SF-027 · «إيميلات الأوردر» في اللوحة: الستة في مستند واحد، والمعاينة (إطار srcdoc بـ sandbox فاضي) على أوردر وهمي.
// موك بس — الداتا من الموك، والرسم من الصفحة. السيرفر بييجي من baseURL (tests/playwright.local.mjs على بورت حر).
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});

test('SF-027 · the mails screen and its preview, at 1440 and 390', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await installSupabaseMock(page);
  await page.goto('/');
  await page.fill('#lg-id', 'admin.dev@ibtekr.local');
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    location.hash = '#shop-reach-mails';
  });
  await page.waitForTimeout(1500);

  await expect(page.locator('[data-mail-preview]')).toBeVisible();
  const frame = page.locator('[data-mail-frame]');
  await expect(frame).toHaveAttribute('sandbox', ''); // خامل: مفيش allow-scripts ولا allow-same-origin
  const inner = page.frames().find((f) => f !== page.mainFrame());
  expect(await inner.locator('h1').textContent()).toContain('231045'); // الرسالة جوّه، مش صندوق فاضي
  await page.screenshot({ path: '/downloads/sf027-top-1440.png' });

  await frame.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: '/downloads/sf027-preview-1440.png' });
  await frame.screenshot({ path: '/downloads/sf027-frame-only.png' }); // الإطار لوحده: fullPage مابيصوّرهوش

  await page.setViewportSize({ width: 390, height: 900 });
  await page.waitForTimeout(500);
  await page.locator('[data-mail-preview]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: '/downloads/sf027-preview-390.png' });
  await frame.screenshot({ path: '/downloads/sf027-frame-390.png' });

  await page.selectOption('[data-preview-kind]', 'refunded');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-preview-kind]')).toHaveValue('refunded'); // النوع اللي بيتعاين بيتغيّر
  const after = page.frames().find((f) => f !== page.mainFrame());
  expect(await after.locator('h1').textContent()).toContain('231045'); // والرسالة لسه بتترسم بعد التغيير
});
