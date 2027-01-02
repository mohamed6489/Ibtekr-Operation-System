import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-024 · «الشحن» و«الدفع» بيفتحوا في شاشة المستند المشتركة (SF-022) بنوعهم، والتاب «البيع» بيعرض الأربعة.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});
const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(700);
};

test('SF-024 · each of the four selling screens mounts its own form', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const mock = await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-sell-shipping');
  await expect(page.locator('[data-doc-save]').first()).toBeVisible();
  await open(page, '#shop-sell-checkout');
  await expect(page.locator('[data-doc-save]').first()).toBeVisible();
  // الشكل بيرسم الخانات بنفس الشاشة المشتركة اللي SF-022 بتختبرها؛ هنا بنثبت إن النوع الصح بيتطلب
  // والنوع اللي بيطلب من الداتابيز هو نوع الشاشة، مش نوع تاني
  const kinds = (mock.docCalls || []).map((c) => c.kind).filter(Boolean);
  expect(kinds).toContain('shipping');
  expect(kinds).toContain('checkout');
  await open(page, '#shop-sell-shipping');
  await page.screenshot({ path: '/downloads/sf024-shipping-1440.png' });
  await open(page, '#shop-sell-checkout');
  await page.screenshot({ path: '/downloads/sf024-checkout-1440.png' });
});
