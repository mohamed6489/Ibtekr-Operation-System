import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { openDrawer } from './orders-ui.mjs';

// «طلبات خاصة» on an order line + the pictures on «ملاحظة للمبتكر» (Safwat 12 Dec — docs/superpowers/plans/2026-12-12-special-requests.md,
// 0245). Mock only: the size and colour from the product's own options (products.attrs), a new price that becomes the line's value,
// a picture uploaded to «order-files» and saved on the line; the note's pictures; nothing else is written.
const ADMIN = 'admin.dev@ibtekr.local';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const cards = (page) => page.locator('#orders #list .card');
const sr = (page, sel) => page.locator('#orders ' + sel);
async function openOrders(page) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(cards(page)).toHaveCount(3);
}
// «تعديل المنتج» from ⋮ of the product, inside its order's drawer (181668) — the popup sits over the drawer
const editLine = async (page, id) => { await openDrawer(page, '181668'); await sr(page, `#cdlg [data-more="s:${id}"]`).click(); await sr(page, '#mpop [data-ma="edit"]').click(); await expect(sr(page, '#cdlg.edlg')).toBeVisible(); };

test('Safwat 12 Dec — «طلبات خاصة»: size and colour from the product, a new price (the line\'s value), a picture; back in «تعديل المنتج» with its summary', async ({ page }) => {
  await openOrders(page);
  await editLine(page, 5001);
  await sr(page, '#cdlg.edlg [data-osp-open]').click();
  await expect(sr(page, '#cdlg.edlg')).toHaveCount(0); // «تعديل المنتج» closed for the kit's
  const m = page.locator('.modal[data-order-special="5001"]');
  await expect(m).toBeVisible();
  await m.locator('#sizePick').click();
  await expect(page.locator('[role=listbox] [role=option]')).toContainText(['— زي ما هو —', '50×50 cm', 'أخرى (اكتبه)']); // the product's own sizes
  await page.locator('[role=listbox] [role=option]', { hasText: 'أخرى (اكتبه)' }).click();
  await m.locator('#size').fill('60×60 cm');
  await m.locator('#colorPick').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'Beige' }).first().click();
  await m.locator('#price').fill('1250');
  await m.locator('[data-osp-input]').setInputFiles({ name: 'ref.png', mimeType: 'image/png', buffer: PNG });
  await expect(m.locator('[data-osp-file]')).toHaveCount(1);
  await m.getByRole('button', { name: 'حفظ الطلب الخاص' }).click();
  await expect.poll(() => (mock.orderItems.find((x) => x.id === 5001).special || {}).size).toBe('60×60 cm');
  const it = mock.orderItems.find((x) => x.id === 5001);
  expect([it.special.color, it.special_total, it.special.files.length]).toEqual(['Beige', 1250, 1]);
  expect(it.special.files[0]).toMatch(/^181668\/5001\/[A-Za-z0-9._-]+\.png$/);
  // «تعديل المنتج» comes back with the summary; the line's value is the special price
  await expect(sr(page, '#cdlg.edlg [data-osp-sum]')).toContainText('المقاس: 60×60 cm');
  await expect(sr(page, '#cdlg.edlg [data-osp-sum]')).toContainText('السعر: 1,250 ج.م');
  await expect(sr(page, '#cdlg.edlg [data-osp-open]')).toHaveText('تعديل الطلبات الخاصة');
  await expect(sr(page, '#cdlg.edlg [data-f="tot"]')).toHaveValue('1250');
});

test('Safwat 12 Dec — the maker note\'s pictures: «+ ارفع صورة للمبتكر» uploads and saves them on the line', async ({ page }) => {
  await openOrders(page);
  await editLine(page, 5001);
  await sr(page, '#cdlg.edlg [data-osp-note]').click();
  const m = page.locator('.modal[data-order-note-files="5001"]');
  await expect(m).toBeVisible();
  await m.locator('[data-osp-input]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }]);
  await expect(m.locator('[data-osp-file]')).toHaveCount(2);
  await m.locator('.osp-x').first().click(); await expect(m.locator('[data-osp-file]')).toHaveCount(1);
  await m.getByRole('button', { name: 'حفظ الصور' }).click();
  await expect.poll(() => (mock.orderItems.find((x) => x.id === 5001).note_files || []).length).toBe(1);
  await expect(sr(page, '#cdlg.edlg [data-osp-note]')).toHaveText('صور الملاحظة (1)');
});

test('Safwat 12 Dec — unsaved changes in «تعديل المنتج» keep it open: save first', async ({ page }) => {
  await openOrders(page);
  await editLine(page, 5001);
  await sr(page, '#cdlg.edlg [data-f="cm"]').fill('تعديل لسه ماتحفظش');
  await sr(page, '#cdlg.edlg [data-osp-open]').click();
  await expect(sr(page, '#cdlg.edlg')).toBeVisible();
  await expect(page.locator('.modal[data-order-special]')).toHaveCount(0);
});
