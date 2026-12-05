import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «المنتجات» in the reports (Safwat 5 Dec — docs/superpowers/plans/2026-12-05-products-types.md): three data types — «التفاصيل» ·
// «تحديث» · «الكمية المتوفرة» («المرتجعات» gone: «مرتجع يحتاج فحص» is a state of «تحديث»). «التفاصيل» is a report's type only: under
// each detail picked its values — the price / weight «من / لحد», the site's colours / sizes / materials / styles (the mirror's attrs —
// 0221; the Arabic translation's names where it has one); kept as 'price:1000..1300' / 'colors:بيج', read together (AND).
// The mock's products: every price 1,200 (sale); colours — Cushion «بيج» (its Arabic translation), Curtain White / Beige, mirror Gold.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); if (mock) expect(mock.unhandled).toEqual([]); });
async function signIn(page, hash) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
}
const R = (page) => page.locator('#reports');
const custom = (page) => page.locator('.modal[role=dialog]', { hasText: 'تخصيص التقارير — ' });
const form = (page) => page.locator('.modal[data-rep-modal]');
const pick = async (page, sel, name) => { await page.locator(sel).click(); await page.getByRole('option', { name, exact: true }).click(); };
const tick = async (page, id, ids) => { await page.locator('#' + id).click(); for (const s of ids) await page.locator('[data-mp-menu="' + id + '"] [data-mp-opt="' + s + '"]').click(); await page.locator('[data-mp-menu="' + id + '"] [data-mp-done]').click(); };
const saved = () => mock.st.reports;
const names = (scope) => scope.locator('tbody tr td:first-child').allInnerTexts().then((l) => l.map((x) => x.trim()));

test('«المنتجات»: «التفاصيل» · «تحديث» · «الكمية المتوفرة» — the details with their values under each (من / لحد, the site\'s colours), refused upside down, kept and read together', async ({ page }) => {
  await signIn(page, 'reports-products');
  await expect(R(page).locator('[data-pn-custom]')).toBeVisible();
  await R(page).locator('[data-pn-custom]').click();
  await custom(page).locator('[data-rep-new]').click();
  const f = form(page); await expect(f).toBeVisible();
  await pick(page, '#rq-el-0', 'المنتجات');
  await f.locator('#rq-ty-0').click();
  await expect(page.getByRole('option')).toHaveText(['التفاصيل', 'تحديث', 'الكمية المتوفرة']);
  await page.getByRole('option', { name: 'التفاصيل', exact: true }).click();
  await f.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['السعر', 'المقاس', 'الألوان', 'الخامة', 'الوزن', 'الستايل']);
  await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="price"]').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="colors"]').click();
  await page.locator('[data-mp-menu="rq-st-0"] [data-mp-done]').click();
  // under the details: «من / لحد» for the price, the site's colours to pick from (none = all)
  const from = f.locator('#rq-dt-0-price-from'); const to = f.locator('#rq-dt-0-price-to');
  await expect(from).toBeVisible(); await expect(to).toBeVisible(); await expect(f.locator('[data-rq-det-k="price"]')).toContainText('ج.م');
  await f.locator('#rq-dt-0-colors').click();
  const opts = await page.locator('[data-mp-menu="rq-dt-0-colors"] [data-mp-opt]').allInnerTexts();
  expect(opts.map((x) => x.trim()).sort()).toEqual(['Beige', 'Gold', 'White', 'بيج'].sort());
  await page.locator('[data-mp-menu="rq-dt-0-colors"] [data-mp-opt="بيج"]').click(); await page.locator('[data-mp-menu="rq-dt-0-colors"] [data-mp-done]').click();
  await f.locator('[data-rep-shape="table"]').click();
  // upside down → refused, nothing kept
  await from.fill('1300'); await to.fill('1000');
  await f.locator('[data-rep-save]').click(); await expect(f).toContainText('«السعر»: «من» لازم يكون أقل من «لحد» أو يساويه'); expect(saved()).toEqual([]);
  await from.fill('١٠٠٠'); await to.fill('1300');
  await expect(f.locator('#rep-name')).toHaveValue('المنتجات — التفاصيل: السعر من 1,000 لحد 1,300 ج.م · الألوان: بيج');
  await f.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ التقرير' })).toBeVisible();
  expect(saved()).toHaveLength(1);
  expect(saved()[0].spec).toEqual({ parts: [{ element: 'products', type: 'details', states: ['price:1000..1300', 'colors:بيج'], items: [] }] });
  const id = saved()[0].id;
  await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  // the price in range and the colour picked: the Cushion alone, with a column for each detail
  const here = R(page).locator('#rpanel [data-rep="' + id + '"]'); await expect(here).toBeVisible();
  await expect.poll(() => names(here)).toEqual(['Cushion']);
  await expect(here.locator('thead th')).toContainText(['السعر', 'الألوان']);
  // opened again: the values back in their boxes; another colour → the mirror
  await R(page).locator('[data-pn-custom]').click();
  await custom(page).locator('.dc-row[data-pn-item="rep:' + id + '"] [data-rep-edit]').click();
  const f2 = form(page); await expect(f2).toBeVisible();
  await expect(f2.locator('#rq-dt-0-price-from')).toHaveValue('1000'); await expect(f2.locator('#rq-dt-0-price-to')).toHaveValue('1300');
  await expect(f2.locator('#rq-dt-0-colors')).toContainText('بيج');
  await tick(page, 'rq-dt-0-colors', ['بيج', 'Gold']);
  await f2.locator('[data-rep-save]').click();
  await expect.poll(() => saved()[0].spec.parts[0].states).toEqual(['price:1000..1300', 'colors:Gold']);
  await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  await expect.poll(() => names(R(page).locator('#rpanel [data-rep="' + id + '"]'))).toEqual(['Boho mirror']);
});

test('the alert\'s form: «المنتجات» offers «تحديث» (with «مرتجع يحتاج فحص») and «الكمية المتوفرة» — not «التفاصيل», a rule on it refused', async ({ page }) => {
  await signIn(page, 'dashboard');
  const r = await page.evaluate(() => { const C = window.IBNotifCatalog;
    const rule = { name: 'تفاصيل', element: 'products', type: 'details', state: 'price', roles: ['admin'], users: [], channels: ['bell'], repeat: 'once', at: '09:00' };
    return { alert: C.alertTypes('products').map((t) => t.label), report: C.reportTypes('products').map((t) => t.label), wait: (C.stateOf('products', 'update', 'wait', {}) || {}).label,
      refused: !!(C.ruleError && C.ruleError(rule)), moved: C.moved('products', 'returns', 'wait') };
  });
  expect(r.alert).toEqual(['تحديث', 'الكمية المتوفرة']); expect(r.report).toEqual(['التفاصيل', 'تحديث', 'الكمية المتوفرة']);
  expect(r.wait).toBe('مرتجع يحتاج فحص'); expect(r.refused).toBe(true); expect(r.moved).toEqual(['products', 'update', 'wait']);
});

test('before 0221 (no attrs column): the products load as before — the details read without the site\'s values', async ({ page }) => {
  mock.noAttrs = true;
  await signIn(page, 'products');
  await page.waitForFunction(() => window.IBProducts && window.IBProducts.state() === 'ready');
  const r = await page.evaluate(() => ({ n: window.IBProducts.list().length, colors: window.IBProducts.attrValues('colors') }));
  expect(r.n).toBeGreaterThan(0); expect(r.colors).toEqual([]);
});
