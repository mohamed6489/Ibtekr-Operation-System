import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';

// SF-040 · شاشة الكلمات: الكلمة · لونها · عدد المنتجات · «مالهاش عربي» · «شبه بعض» — والمصدر `shop_terms_list`.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null;
let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked shop_terms_list');
  pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => {
  if (!LIVE) {
    expect(pageErrors).toEqual([]);
    expect(mock.unhandled).toEqual([]);
  }
});

test('the words screen draws every word with its property, colour, count and the two flags', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  // من القايمة نفسها — مدخل الشاشة بيتجرّب زي أي حاجة تانية في الصفحة
  await page.locator('.sidebar .nav-item[data-page="terms"]').click();
  const table = page.locator('[data-terms-table]');
  await expect(table).toBeVisible();
  await expect(table.locator('tbody tr')).toHaveCount(4);
  const brown = table.locator('[data-term="100000001"]');
  await expect(brown).toContainText('Brown');
  await expect(brown.locator('.swatch')).toHaveCount(1);
  await expect(brown).toContainText('12');
  // «مالهاش عربي»: اللي عربيها فاضي، واللي عربيها هو هو الإنجليزي
  await expect(table.locator('[data-term="100000002"]')).toContainText('مالهاش عربي');
  await expect(table.locator('[data-term="100000003"]')).toContainText('مالهاش عربي');
  await expect(brown).not.toContainText('مالهاش عربي');
  // «شبه بعض» على اللي ليه مفتاح
  await expect(table.locator('[data-term="100000004"]')).toContainText('شبه بعض');
  await expect(table.locator('[data-term="100000003"]')).not.toContainText('شبه بعض');
  // الصفوف اللي بنفس الاسم لازم تتفرّق بالخاصية: Camel في اللون و Camel في المقاس
  await expect(table.locator('thead th').first()).toHaveText('الخاصية');
  await expect(table.locator('[data-term="100000002"] [data-term-tax]')).toHaveText('اللون');
  await expect(table.locator('[data-term="100000003"] [data-term-tax]')).toHaveText('المقاس');
  await expect(table.locator('[data-term="100000004"] [data-term-tax]')).toHaveText('المقاس');
  // العدّاد فوق
  await expect(page.locator('[data-terms-counts]')).toContainText('4');
  // وفilter على خاصية واحدة: عمود الخاصية مايبقاش له لزمة، فيختفي
  await page.locator('[data-terms-tax]').selectOption('pa_size');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(table.locator('thead th').first()).toHaveText('الكلمة');
});
