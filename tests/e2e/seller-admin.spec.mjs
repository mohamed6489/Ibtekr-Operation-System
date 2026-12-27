import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «البائع الذكي» task 3 (docs/superpowers/plans/2026-12-26-smart-seller.md): the seller's page in the side menu under «تخيّل» — on / off on
// the store (with a confirm), the welcome and its other words saved through seller_settings_set (only what differs from the defaults), the
// visitor's states, the occasions, and each published product's line: «محتاج مراجعة» first, edited in a popup, Instinct's file imported
// with a report before anything is written. A member who sees the products reads it. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async () => { test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function openSeller(page, email = ADMIN, opts = {}, hash = 'seller', more) {
  page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, opts); if (more) more(mock);
  await page.goto('/'); await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((x) => { location.hash = x; }, hash);
  await expect(page.locator('#pg-seller h1, #pg-seller .page-head').first()).toBeVisible();
}
const pg = (page) => page.locator('#pg-seller');

test('the menu: «البائع الذكي» right under «تخيّل»', async ({ page }) => {
  await openSeller(page);
  const pages = await page.locator('nav [data-page]').evaluateAll((l) => l.map((e) => e.getAttribute('data-page')));
  expect(pages.indexOf('seller')).toBe(pages.indexOf('imagine') + 1);
});

test('on / off: turning it on asks first and writes on: true; the welcome changed is written alone (the defaults stay out)', async ({ page }) => {
  await openSeller(page);
  await expect(pg(page).locator('[data-sel-script]')).toContainText('smart-seller.js');
  await pg(page).locator('label[for="sel-on"], #sel-on').first().click();
  await page.getByRole('button', { name: 'شغّله' }).click();
  await expect.poll(() => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').length).toBe(1);
  let set = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set');
  expect(set.at(-1).p).toEqual({ on: true }); await expect(pg(page).locator('#sel-on')).toBeChecked();
  await page.fill('#sel-w-ar', 'أهلاً بيك في ابتكر — كل قطعة بضمان.');
  await expect(pg(page).locator('[data-sel-dirty]')).toHaveText('فيه تغييرات لسه ماتحفظتش');
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect(pg(page).locator('[data-sel-dirty]')).toHaveText('كل حاجة محفوظة');
  set = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set');
  const p = set.at(-1).p;
  expect(p.on).toBe(true); expect(p.welcome).toEqual({ ar: 'أهلاً بيك في ابتكر — كل قطعة بضمان.' }); expect(p.offer).toEqual({ ar: '', en: '', until: '' });
});

test('the states: one turned off and its pause changed → states holds only that', async ({ page }) => {
  await openSeller(page, ADMIN, {}, 'seller-states');
  const cart = pg(page).locator('[data-sel-state="cart"]');
  await expect(pg(page).locator('[data-sel-state]')).toHaveCount(12);
  await expect(cart).toHaveCount(1); await cart.getByRole('switch').click(); await expect(cart.getByRole('switch')).not.toBeChecked();
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect.poll(() => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').length).toBe(1);
  expect(mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').at(-1).p.states).toEqual({ cart: { on: false } });
});

test('the occasions: the fixed ones with one press, a new one by date; each saved at once', async ({ page }) => {
  await openSeller(page, ADMIN, {}, 'seller-occasions');
  await pg(page).locator('[data-sel-occ-fixed]').click();
  await expect(pg(page).locator('table tbody tr')).toHaveCount(3);
  expect(mock.seller.cfg.occasions.map((o) => o.from)).toEqual(['01-01', '02-14', '03-14']);
  await pg(page).locator('[data-sel-occ-add]').click();
  await page.fill('#name', 'رمضان'); await page.fill('#from', '2027-02-08'); await page.fill('#to', '2027-03-09');
  await page.fill('#ar', 'رمضان كريم — هدية بإيد مصرية للمّة.');
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  await expect(pg(page).locator('table tbody tr')).toHaveCount(4);
});

test('a member who sees the products but does not edit «تخيّل» reads it: no switch to press, no save', async ({ page }) => {
  await openSeller(page, OPS);
  await expect(pg(page)).toContainText('بتشوف الصفحة بس');
  await expect(pg(page).locator('#sel-on')).toBeDisabled();
  await expect(pg(page).locator('[data-sel-save-btn]')).toHaveCount(0);
});

test('the products\' lines: the one whose data changed first («محتاج مراجعة»), reviewed in its popup and saved with the fingerprint now', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerLines: [{ product_id: 9001, ar: 'كلام قديم عن مقاس تاني', en: 'Old words', source: 'instinct', basis: '0000000000000000' }] }, 'seller-lines');
  await expect(pg(page).getByRole('tab', { name: /محتاج مراجعة/, selected: true })).toBeVisible();
  await expect(pg(page).locator('table tbody tr')).toHaveCount(1);
  await pg(page).locator('[data-sel-line="9001"]').click();
  await expect(page.locator('.modal')).toContainText('اتغيّرت');
  await page.fill('#ar', 'مخدة قطن بيج ٥٠ في ٥٠ سم. وتقدر تعاينها قبل ما تستلمها.');
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.seller.rows.get(9001) && mock.seller.rows.get(9001).source).toBe('manual');
  expect(mock.seller.rows.get(9001).basis).toMatch(/^[0-9a-f]{16}$/);
  await expect(pg(page).getByRole('tab', { name: /كله/, selected: true })).toBeVisible(); // nothing left to review
});

test('Instinct\'s file: a report first (to save · not ours · refused), then the lines written as «instinct»; a member\'s own line stays', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerLines: [{ product_id: 9002, ar: 'كلام الفريق', source: 'manual', basis: null }] }, 'seller-lines');
  await expect(pg(page).locator('[data-sel-import-btn]')).toBeVisible();
  const file = { 9001: { ar: 'مخدة قطن ناعمة. وتقدر تعاينها قبل ما تستلمها.', en: 'A soft cotton cushion.' }, 9002: { ar: 'كلام إنستينكت', en: '' }, 999999: { ar: 'مش عندنا' }, 9003: { ar: '<b>لا</b>' } };
  const chooser = page.waitForEvent('filechooser'); await pg(page).locator('[data-sel-import-btn]').click();
  await (await chooser).setFiles({ name: 'seller-lines.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  const rep = page.locator('[data-sel-import]');
  await expect(rep).toContainText('في الملف'); await expect(page.locator('.modal')).toContainText('مكتوب بإيد الفريق');
  await page.locator('[data-sel-import-go]').click();
  await expect.poll(() => mock.seller.rows.get(9001) && mock.seller.rows.get(9001).source).toBe('instinct');
  expect(mock.seller.rows.get(9002).ar).toBe('كلام الفريق');
  const put = mock.seller.calls.find((c) => c.fn === 'seller_lines_put'); expect(put.p_over).toBe(false); expect(put.p_rows.map((r) => r.id).sort()).toEqual([9001, 9002]);
});


test('«مشاكل الكتالوج»: Instinct\'s points with their products and their state now (still · changed · not here); the system\'s own checks; a product opens its page — nothing edited', async ({ page }) => {
  const add = (m, id, name, extra = {}) => { const r = structuredClone(m.products[0]); Object.assign(r, { id, name, sku: 'IBTX' + id, translation_ids: { en: id }, ...extra }); m.products.push(r); };
  await openSeller(page, ADMIN, {}, 'seller-issues', (m) => { add(m, 135211, 'Abaya'); add(m, 175788, 'Macrame coaster 2 pieces'); add(m, 164471, 'Room Divider', { price: 0, sale_price: null, regular_price: null }); });
  const one = pg(page).locator('[data-sel-iss="1"]'), two = pg(page).locator('[data-sel-iss="2"]');
  await expect(pg(page).locator('[data-sel-iss]')).toHaveCount(17);
  await expect(one.locator('[data-sel-iss-p="135211"]')).toContainText('لسه زي ما هي');
  await expect(two.locator('[data-sel-iss-p="175788"]')).toContainText('اتغيّرت من ساعتها');
  await expect(one.locator('[data-sel-iss-p="135213"]')).toContainText('مش موجود في المنتجات');
  await expect(pg(page).locator('[data-sel-live="price0"]')).toContainText('منشور بسعر صفر');
  await one.locator('[data-sel-iss-p="135211"] button').click();
  await expect(page).toHaveURL(/#products-edit-135211/);
  expect(mock.syncs.filter((x) => /product_save|products_batch/.test(x.action || ''))).toHaveLength(0);
});

// Safwat 27 Dec (brief-azure-voice.md): the paid voice. Its key lives in «الإعدادات › الربط بالمنصات» — this page has no key field, shows the
// link's state, keeps the switch locked while the card is not linked, and never calls the voice function on an ordinary visit.
test('the paid voice: «مش مربوط» with the switch locked, no key field here, «افتح الربط» — and no call to seller-voice on a visit', async ({ page }) => {
  await openSeller(page);
  const box = pg(page).locator('[data-sel-azure]');
  await expect(box).toHaveAttribute('data-sel-azure', 'مش مربوط');
  await expect(box).toContainText('الربط بالمنصات');
  await expect(pg(page).locator('#sel-azure')).toBeDisabled();
  await expect(pg(page).locator('#sel-azure-voice')).toHaveCount(1);
  await expect(pg(page).locator('input[type="password"], [data-sel-azure] input')).toHaveCount(0);
  await expect(pg(page).locator('[data-sel-azure-link]')).toBeVisible();
  await expect(pg(page).locator('[data-sel-voice-gen]')).toHaveCount(0);
  await expect(pg(page).locator('[data-sel-voice]')).toContainText('شغّل الصوت المدفوع الأول');
});
