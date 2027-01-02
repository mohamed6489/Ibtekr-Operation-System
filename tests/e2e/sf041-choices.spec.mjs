import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';

// SF-041 · 41.1 (الشاشة) — الخصايص ← القيم ← اعمل التركيبات ← الجدول ← تعديل جماعي ← حفظ بـ`variations_add`.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null;
let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked shop_product_doc and the request the screen sent');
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

test('the choices screen builds the variations from the picked values and saves the new ones', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => {
    location.hash = '#choices/100000301';
  });
  await expect(page.locator('[data-choices-product]')).toContainText('شال كتان');
  // القيم: لون واحد ومقاس واحد مختارين من الأصل؛ نزوّد لون تاني → 2×1 = تركيبتين
  await page.locator('[data-attr="pa_color"] [data-value]').nth(1).click();
  await page.locator('[data-choices-build]').click();
  const table = page.locator('[data-choices-table]');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  // اسم الخاصية بالعربي مش `pa_color`، وترتيب الحقول في السطرين واحد، والجديدة مش شغّالة
  await expect(page.locator('[data-attr-name="pa_color"]')).toHaveText('اللون');
  await expect(page.locator('[data-attr-name="pa_size"]')).toHaveText('المقاس');
  const labels = await table.locator('[data-choice-label]').allInnerTexts();
  expect(labels).toHaveLength(2);
  expect(labels[0].startsWith('اللون: ')).toBe(true);
  expect(labels[1].startsWith('اللون: ')).toBe(true);
  await expect(table.locator('tr[data-choice="new"] [data-on]')).not.toBeChecked();
  // التعديل الجماعي بيتكلم كلام الأعمدة، مش اسم العمود في الداتابيز
  await expect(page.locator('[data-bulk-field] option[data-bulk-opt="regular_price"]')).toHaveText('السعر');
  for (const f of ['regular_price', 'sale_price', 'sku', 'is_on']) {
    expect(await page.locator(`[data-bulk-field] option[data-bulk-opt="${f}"]`).innerText())
      .toBe(await table.locator(`thead th[data-col="${f}"]`).innerText());
  }
  // التعديل الجماعي على الكل: السعر 120
  await page.locator('[data-bulk-field]').selectOption('regular_price');
  await page.locator('[data-bulk-value]').fill('120');
  await page.locator('[data-bulk-apply]').click();
  await expect(table.locator('[data-field="regular_price"]').first()).toHaveValue('120');
  await page.locator('[data-choices-save]').click();
  await expect.poll(() => (mock.catalogWrites || []).filter((w) => w.action === 'product_save').length).toBeGreaterThan(
    0,
  );
  const sent = mock.catalogWrites.filter((w) => w.action === 'product_save').at(-1);
  expect(sent.id).toBe(100000301);
  expect(sent.variations_add.length).toBe(1); // التركيبة الجديدة بس
  expect(sent.variations_add[0].regular_price).toBe('120');
  expect(sent.variations_add[0].options).toEqual({ pa_color: 'Camel', pa_size: 'Camel' }); // الجديدة بس — الأصلية بـid مش بتتعاد
  expect(sent.variations_remove).toEqual([]);
  // التركيبة القديمة بتتعدّل في السعر بس (التعديل الجماعي)، وقيم خصايصها تفضل زي ما الموقع بعتها (`Brown`)
  expect(sent.variations_edit).toHaveLength(1);
  expect(sent.variations_edit[0].id).toBe(7001);
  expect(sent.variations_edit[0].options).toEqual({ pa_color: 'Brown', pa_size: 'Camel' });
});

// الشكل: الجدول بيسحل أفقي جوه صندوقه (مش الصفحة كلها)، وشريط التعديل الجماعي بيتلفّ
// بدل ما الزر يخرج بره الشاشة على الموبايل.
test('the grid stays inside the screen and the bulk button stays reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => {
    location.hash = '#choices/100000301';
  });
  await expect(page.locator('[data-choices-table]')).toBeVisible();
  await page.locator('[data-attr="pa_color"] [data-value]').nth(1).click();
  await page.locator('[data-choices-build]').click();
  await expect(page.locator('[data-choices-table] tbody tr')).toHaveCount(2);

  const topOf = async (sel) => (await page.locator(sel).boundingBox()).y;
  expect(Math.abs((await topOf('[data-bulk-field]')) - (await topOf('[data-bulk-apply]')))).toBeLessThan(4);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('[data-choices-table]')).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBe(0);
  const b = await page.locator('[data-bulk-apply]').boundingBox();
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(390);
});
