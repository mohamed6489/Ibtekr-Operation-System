import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «البائع الذكي» task 1 (docs/superpowers/plans/2026-12-26-smart-seller.md): the line the seller says on a product's page, kept in the system
// and written from the product's «الأوصاف» tab by an editor of «تخيّل» — saved by its own button (never with «احفظ على الموقع»), its
// fingerprint kept so a product whose facts changed shows «محتاج مراجعة» and the line from its data is said instead. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; // sees and edits the products, not an editor of «تخيّل» (the mock's editors: the designers)
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function openDesc(page, email, opts = {}) {
  mock = await installSupabaseMock(page, opts);
  await page.goto('/'); await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'products-edit-9001-desc'; });
  await expect(page.getByRole('tab', { name: 'الأوصاف', selected: true })).toBeVisible();
}
const card = (page) => page.locator('#pg-products .card, #pg-products section').filter({ hasText: 'كلام البائع الذكي' }).first();

test('an editor writes the line: none yet = the line from the data is said; «ابدأ من التلقائي», edit, «احفظ الكلام» → seller_lines_put (manual, with the fingerprint); «رجّع للتلقائي» takes it off', async ({ page }) => {
  await openDesc(page, ADMIN);
  await expect(card(page)).toContainText('مفيش كلام مكتوب — بيتقال التلقائي');
  await expect(card(page).locator('[data-seller-ar]')).toHaveText('القطعة دي مقاسها ٥٠ في ٥٠ سم، خامتها قطن، ولونها بيج، من Art Craft. وتقدر تعاينها قبل ما تستلمها.') // the site's Arabic terms (attrsOfRow);
  await card(page).locator('[data-seller-fill]').click();
  await expect(page.locator('#seller-ar')).toHaveValue(/مقاسها ٥٠ في ٥٠ سم/);
  await page.fill('#seller-ar', 'مخدة قطن بيج ٥٠ في ٥٠ سم، ناعمة وبتكمّل الكنبة. وتقدر تعاينها قبل ما تستلمها.');
  await card(page).locator('[data-seller-save]').click();
  await expect(card(page)).toContainText('اتحفظ — هيتقال على صفحة المنتج.');
  await expect(card(page)).toContainText('مكتوب بإيد الفريق');
  const put = mock.seller.calls.find((c) => c.fn === 'seller_lines_put');
  expect(put.p_over).toBe(true); expect(put.p_rows[0]).toMatchObject({ id: 9001, source: 'manual' }); expect(put.p_rows[0].basis).toMatch(/^[0-9a-f]{16}$/);
  await expect(card(page).locator('[data-seller-ar]')).toHaveText(/ناعمة وبتكمّل الكنبة/);
  expect(mock.syncs.filter((s) => s.action === 'product_save')).toHaveLength(0); // never with «احفظ على الموقع»
  await card(page).locator('[data-seller-reset]').click();
  await expect(card(page)).toContainText('رجع للكلام التلقائي');
  expect(mock.seller.rows.has(9001)).toBe(false);
});

test('a line written from other facts is «محتاج مراجعة» and is not said — kept in the box to be fixed', async ({ page }) => {
  await openDesc(page, ADMIN, { sellerLines: [{ product_id: 9001, ar: 'كلام قديم عن مقاس تاني', en: 'Old words', source: 'instinct', basis: '0000000000000000' }] });
  await expect(card(page)).toContainText('محتاج مراجعة — بيانات المنتج اتغيّرت من ساعة ما اتكتب');
  await expect(card(page).locator('[data-seller-ar]')).not.toContainText('كلام قديم');
  await expect(page.locator('#seller-ar')).toHaveValue('كلام قديم عن مقاس تاني'); // kept in the box to be fixed
});

test('a member who edits the products but is not an editor of «تخيّل» reads what is said, with no box', async ({ page }) => {
  await openDesc(page, OPS);
  await expect(card(page).locator('[data-seller-ar]')).toBeVisible();
  await expect(page.locator('#seller-ar')).toHaveCount(0); await expect(card(page).locator('[data-seller-save]')).toHaveCount(0);
});

test('before 0307 is applied the tab shows no seller card and nothing fails', async ({ page }) => {
  await openDesc(page, ADMIN, { sellerOff: true });
  await expect(page.locator('#pg-products')).toContainText('الأوصاف (EN)');
  await expect(card(page)).toHaveCount(0);
});
