// شاشة الفريق (`review: 'team'`)، والعميل اللي التصميم رجع له (`review: 'edit'`)، ولينك التصميم المرفوض (404 و409).
import { test, expect } from '@playwright/test';
import { PAGE, STORE, open, openProduct, prodOf } from './design-kit.mjs';
const PHOTOS = { 'asset-1': STORE + '/wp-content/uploads/mine.png' };

test('الفريق: بيفتح على أول كلام معلّم، «صور التصميم» مش «صوري»، مفيش «ضيف اختيار تاني»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openProduct(page, 'mug', { review: 'team', photos: PHOTOS });
  // أول كلام في التصميم متعلّم من أول ما الصفحة تفتح
  await expect(page.locator('.tabs [data-tab=text]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.sel')).toBeVisible();
  // «صور التصميم» مش «صوري»
  await page.locator('.tabs [data-tab=photo]').click();
  await expect(page.locator('.panel')).toContainText('صور التصميم');
  await expect(page.locator('.panel')).not.toContainText('صوري');
  // مفيش «ضيف اختيار تاني» للفريق
  await expect(page.locator('.vars .addv')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('الفريق: الألبوم بيفتح من غير «ابدأ بصورك»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openProduct(page, 'album', { review: 'team', photos: PHOTOS });
  await expect(page.locator('.panel:visible').first()).toBeVisible();
  expect(await page.locator('.gate:visible').count(), 'مفيش بوابة صور للفريق').toBe(0);
  expect(errors).toEqual([]);
});

test('معاينة الفريق: «شكله بعد التعديل»، من غير «راجعت التصميم»، والتنبيهات بتتقال ومابتقفلش «احفظ التعديل»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openProduct(page, 'mug', { review: 'team' });
  await page.getByRole('button', { name: /عاين/ }).first().click();
  await expect(page.locator('.pvwrap')).toBeVisible();
  // الزرار بتاع الفريق، ومفيش علامة «راجعت التصميم»
  await expect(page.locator('.pv')).toContainText('احفظ التعديل');
  await expect(page.locator('#ok'), 'مفيش علامة الموافقة للفريق').toHaveCount(0);
  // التنبيهات بتتقال، والزرار مش مقفول
  const btn = page.getByRole('button', { name: 'احفظ التعديل' }).first();
  await expect(btn).toHaveAttribute('aria-disabled', 'false');
  expect(errors).toEqual([]);
});

test('العميل اللي اترجعله التصميم: «طلبنا منك» فوق، والزرار «ابعت التعديل للمراجعة»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openProduct(page, 'mug', { review: 'edit', asked: 'نغيّر اللون لكحلي' });
  await expect(page.locator('.asked')).toBeVisible();
  await expect(page.locator('.asked')).toContainText('طلبنا منك');
  await expect(page.locator('.asked')).toContainText('نغيّر اللون لكحلي');
  await page.getByRole('button', { name: /عاين/ }).first().click();
  await expect(page.locator('.pv')).toContainText('ابعت التعديل للمراجعة');
  // واللي بيوقف السلة بيوقف الإرسال كمان: من غير علامة «راجعت» الزرار مقفول
  await expect(page.locator('#ok')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'ابعت التعديل للمراجعة' }).first()).toHaveAttribute('aria-disabled', 'true');
  expect(errors).toEqual([]);
});

test('open_link رد 404: شاشة «مقدرناش نفتح تصميمك»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const x = prodOf('mug');
  await open(page, { rows: x.rows, shape: x.shape, answer: { open_link: () => [404, { error: 'design' }] } });
  await page.goto(PAGE + '?product=16&lang=ar&edit=' + 'e'.repeat(43));
  await expect(page.locator('body')).toContainText('مقدرناش نفتح تصميمك', { timeout: 15000 });
});

test('open_link رد 409: شاشة «التصميم ده اتطلب»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const x = prodOf('mug');
  await open(page, { rows: x.rows, shape: x.shape, answer: { open_link: () => [409, { error: 'locked' }] } });
  await page.goto(PAGE + '?product=16&lang=ar&edit=' + 'e'.repeat(43));
  await expect(page.locator('body')).toContainText('التصميم ده اتطلب', { timeout: 15000 });
});
