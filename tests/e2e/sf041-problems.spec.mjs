import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';

// SF-041 · «منتجات فيها مشكلة»: العدد الكلي مع الصفحة، وكل مشكلة خانتها، والصفحة بتتقلّب.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null;
let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked shop_product_problems');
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

// المُطفرات (كلها اتشوفت وهي بتحمر):
// 1. سطر العدّاد رجع فاضي (`st.total ? … : ''` → `''`) → «toContainText('120')».
// 2. زرار «اللي بعده» بقى `type: 'text'` زي الواقف → الخلفية بقت شفافة → «expect(bg(next)).not.toBe('rgba(0, 0, 0, 0)')».
//    (الأول كان `expect(bg(prev)).not.toBe(bg(next))` وعدّى تحت المُطفر — الواقف بيتشكل مختلف حتى لو الاتنين نص،
//    فالحارس ماكانش بيثبت إن المفعّل شكله زرار. اتضاف السطر اللي بيثبت ده.)
// 3. شيب «واقف» فقد تعبئته (قاعدة `.chip.stop` بقت زي `.chip.warn`) → مقارنة الخلفية بين الشيبين بتحمر.
// 4. `open()` مايغيّرش الـhash → سطر «بيفتح خانته» (الـURL بيفضل `#problems`).
test('the problem list shows the total with the page, and every problem is its own button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="problems"]').click();
  const table = page.locator('[data-problems-table]');
  await expect(table).toBeVisible();
  await expect(table.locator('tbody tr')).toHaveCount(2);
  // العدد الكلي مع الصفحة: 120 منتج · صفحة 1 من 3
  await expect(page.locator('[data-problems-counts]')).toContainText('120');
  await expect(page.locator('[data-problems-counts]')).toContainText('1');
  await expect(page.locator('[data-problems-counts]')).toContainText('3');
  // كل مشكلة خانتها: زرار لكل فحص، وكل واحد بيقول كلمته
  const first = table.locator('[data-problem="100000301"]');
  await expect(first.locator('[data-check]')).toHaveCount(2);
  await expect(first.locator('[data-check="price_missing"]')).toContainText('السعر ناقص');
  await expect(first.locator('[data-check="category_missing"]')).toContainText('مفيش قسم');
  await expect(table.locator('[data-problem="100000302"] [data-check="no_description"]')).toContainText('مفيش وصف');
  // **الفرق بيتقاس، مش بيتقال:** الزرار المفعّل مش نفس الزرار الواقف، والشيب اللي بيمنع مش نفس التنبيه
  const prev = page.locator('[data-page-prev]');
  const next = page.locator('[data-page-next]');
  await expect(prev).toBeDisabled();
  await expect(next).toBeEnabled();
  const bg = async (l) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bg(prev)).not.toBe(await bg(next));
  // و«مفعّل» يعني زرار له جسم، مش نص عادي: الخلفية مش شفافة
  expect(await bg(next)).not.toBe('rgba(0, 0, 0, 0)');
  const stopChip = first.locator('[data-stops="1"]').first();
  const warnChip = table.locator('[data-problem="100000302"] [data-stops="0"]').first();
  await expect(stopChip).toContainText('واقف');
  await expect(warnChip).not.toContainText('واقف');
  expect(await bg(stopChip)).not.toBe(await bg(warnChip));
  // والزرار بيفتح خانته: الضغط بيودّي للمنتج وبخانته
  await first.locator('[data-check="price_missing"]').click();
  await expect(page).toHaveURL(/#products\/100000301\/regular_price/);
});
