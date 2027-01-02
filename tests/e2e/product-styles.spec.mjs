import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// ST33 — «الستايل من شيت» («الإعدادات › القوائم والحالات › ستايلات المنتجات»): file → count → a trial on one product a style → the rest. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = []; let prods = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page);
  mock.siteStyles = [{ id: 81, en: 'Bohemian', ar: 'بوهيمى', count: 3 }, { id: 82, en: 'Modern', ar: 'مودرن', count: 2 }];
  const seed = mock.products.find((p) => p.sku && p.lang !== 'ar' && p.status === 'publish') || mock.products[0];
  prods = Array.from({ length: 26 }, (_, i) => ({ ...seed, id: 990001 + i, sku: 'ST-' + (i + 1), name: 'منتج ستايل ' + (i + 1), translation_ids: {} })); mock.products.push(...prods);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); if (mock) expect(mock.unhandled).toEqual([]); });

const sheet = (rows) => ({ name: 'styles.csv', mimeType: 'text/csv', buffer: Buffer.from('ID,SKU,attribute:pa_style\r\n' + rows.map((r) => r.join(',')).join('\r\n')) });
async function open(page, file) {
  await page.goto('/'); await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible(); await page.evaluate(() => { location.hash = 'settings-lists'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'ستايلات المنتجات' }).click(); await page.locator('[data-style-sheet]').click();
  const pop = page.locator('.modal').last(); await pop.locator('#pst-file').setInputFiles(file); await pop.locator('[data-styles-next]').click(); return pop;
}
const row = (p, style) => [p.id, p.sku, style];

test('the count writes nothing and says each problem; the trial skips the refused rows; the way back; then the rest after a confirmation', async ({ page }) => {
  mock.siteStyleOf = { [prods[1].id]: ['Modern'] };
  const pop = await open(page, sheet([[prods[0].id, 'WRONG', 'Bohemian'], [999999, 'X', 'Bohemian'], ...prods.slice(1).map((p, i) => row(p, i % 2 ? 'Modern' : 'Bohemian')), [prods[3].id, prods[3].sku, 'Modern']]));
  const num = pop.locator('[data-styles-numbers]'); await expect(num).toContainText('لسه ماتكتبش أي حاجة على الموقع');
  await expect(num).toContainText('الـ SKU مختلف عن الموقع'); await expect(num).toContainText('المنتج مش على الموقع'); await expect(num).toContainText('الرقم متكرر في الشيت'); expect(mock.styleCalls || []).toEqual([]);
  await pop.locator('button[data-styles-trial]').click();
  await expect(pop.locator('.tg', { hasText: 'صح على الموقع' })).toHaveCount(2); expect(mock.styleCalls).toHaveLength(1);
  expect(mock.styleCalls[0].ids).not.toContain(prods[0].id); expect(mock.styleCalls[0].ids).not.toContain(999999);
  // the rest: asked first, 10 a request, and never the refused ones or the trial's
  await pop.locator('[data-styles-rest]').click(); await expect(page.locator('.modal').last()).toContainText('نكتب الستايل على 23 منتج؟'); expect(mock.styleCalls).toHaveLength(1);
  await page.getByRole('button', { name: 'اكتبهم' }).click();
  await expect(page.locator('[data-styles-progress-text]')).toHaveText('تم 23 من 23'); await expect(page.locator('[data-styles-run]')).toContainText('خلصوا كلهم على الموقع');
  expect(mock.styleCalls.slice(1).map((c) => c.ids.length)).toEqual([10, 10, 3]); expect(mock.siteStyleOf[prods[0].id]).toBeUndefined();
});

test('a product the site leaves in the trial: its name is said, the rest stays shut, and «رجّعهم» puts the others back', async ({ page }) => {
  mock.siteStyleOf = { [prods[0].id]: ['Modern'] }; mock.styleLeft = [prods[1].id];
  const pop = await open(page, sheet([row(prods[0], 'Bohemian'), row(prods[1], 'Modern'), row(prods[2], 'Modern')])); await pop.locator('button[data-styles-trial]').click();
  await expect(pop.locator('.tg', { hasText: 'مانفعش' })).toHaveCount(1); await expect(pop.locator('[data-styles-rest]')).toBeDisabled(); await expect(pop).not.toContainText('في مشكلة في الاتصال');
  expect(mock.siteStyleOf[prods[0].id]).toEqual(['Bohemian']); await pop.locator('[data-styles-back]').click();
  await expect(pop).toContainText('رجّعناهم زي ما كانوا'); expect(mock.siteStyleOf[prods[0].id]).toEqual(['Modern']); expect(mock.styleCalls.at(-1).restore).toBe(true);
});

test('«وقّف» ends after the request in hand and «كمّل» goes on from it', async ({ page }) => {
  const pop = await open(page, sheet(prods.map((p) => row(p, 'Modern')))); await pop.locator('button[data-styles-trial]').click(); await expect(pop.locator('.tg', { hasText: 'صح على الموقع' })).toHaveCount(1);
  let free; mock.styleWait = () => new Promise((r) => { free = r; });
  await pop.locator('[data-styles-rest]').click(); await page.getByRole('button', { name: 'اكتبهم' }).click();
  await page.locator('[data-styles-stop]').click(); await expect.poll(() => typeof free).toBe('function'); mock.styleWait = null; free();
  await expect(page.locator('[data-styles-progress-text]')).toHaveText('تم 10 من 25 — وقفت'); await expect(page.locator('[data-styles-run]')).not.toContainText('خلصوا كلهم');
  await page.locator('[data-styles-go-on]').click(); await expect(page.locator('[data-styles-progress-text]')).toHaveText('تم 25 من 25');
  expect(mock.styleCalls.slice(1).map((c) => c.ids.length)).toEqual([10, 10, 5]);
});

for (const [w, hgt] of [[1440, 900], [820, 1180], [390, 844]]) test('the count fits the screen at ' + w, async ({ page }) => {
  await page.setViewportSize({ width: w, height: hgt }); mock.siteStyleOf = { [prods[0].id]: ['Modern'] };
  const pop = await open(page, sheet([row(prods[0], 'Bohemian'), row(prods[1], 'Modern'), [999999, 'X', 'Modern']])); await expect(pop.locator('[data-styles-numbers]')).toBeVisible();
  expect(await pop.evaluate((m) => m.scrollWidth - m.clientWidth)).toBeLessThanOrEqual(1);
  if (process.env.SHOTS) { await page.screenshot({ path: process.env.SHOTS + '/st33-' + w + '-2.png' }); await pop.locator('button[data-styles-trial]').click(); await expect(pop.locator('.tg').first()).toBeVisible(); await page.screenshot({ path: process.env.SHOTS + '/st33-' + w + '-3.png' }); }
});
