import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «القيم» of «الأوردرات الرئيسية» (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-orders-value.md): a report's data type whose two
// states — «أكبر من» / «أصغر من» — take a number typed beside them, like the customers' «إجمالي الشراء». Kept as 'gt:1000' / 'lt:3000';
// the two of one part are read together (between them, neither bound counts). A report's type only: the alert's form never lists it.
// The mock's orders: 181668 = 3,541 · 180686 = 1,002 · 180656 = 899 · 150001 = 500 (over a year old). Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const SPEC = (states) => ({ parts: [{ element: 'orders', type: 'value', states, items: [] }] });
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
  if (hash && /^settings/.test(hash)) {
    await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
}
const R = (page) => page.locator('#reports');
const custom = (page) => page.locator('.modal[role=dialog]', { hasText: 'تخصيص التقارير — ' });
const form = (page) => page.locator('.modal[data-rep-modal]');
const pick = async (page, sel, name) => { await page.locator(sel).click(); await page.getByRole('option', { name, exact: true }).click(); };
// the states' pick ticks (or unticks) each one and closes with «تم»
const tick = async (page, id, ids) => { await page.locator('#' + id).click(); for (const s of ids) await page.locator('[data-mp-menu="' + id + '"] [data-mp-opt="' + s + '"]').click(); await page.locator('[data-mp-menu="' + id + '"] [data-mp-done]').click(); };
const saved = () => mock.st.reports;
const orderNos = (scope) => scope.locator('tbody tr td:first-child').allInnerTexts().then((l) => l.map((x) => (x.match(/\d{5,}/) || [''])[0]));

test('«القيم» in the main orders\' data types: «أكبر من» / «أصغر من» with the number typed beside each — refused empty, in letters or upside down; kept as gt: / lt:, read together as «between», opened again with what was typed', async ({ page }) => {
  await signIn(page, 'reports-orders');
  await expect(R(page).locator('#rpanel .kpi').first()).toBeVisible();
  await R(page).locator('[data-pn-custom]').click();
  await custom(page).locator('[data-rep-new]').click();
  const f = form(page); await expect(f).toBeVisible();
  await pick(page, '#rq-el-0', 'الأوردرات الرئيسية');
  // «نوع البيانات»: «القيم» with the element's other types
  await f.locator('#rq-ty-0').click();
  await expect(page.getByRole('option')).toHaveText(['حالة التأكيد', 'حالة الأوردر', 'حالة التأخير', 'القيم', 'تحديث', 'الشحن', 'حالة الشحن']);
  await page.getByRole('option', { name: 'القيم', exact: true }).click();
  // «الوضع»: the two bounds; nothing to type until one is picked
  await expect(f.locator('[data-rq-num]')).toHaveCount(0);
  await f.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['أكبر من', 'أصغر من']);
  await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="gt"]').click();
  await page.locator('[data-mp-menu="rq-st-0"] [data-mp-done]').click();
  const gt = f.locator('#rq-nv-0-gt'); const lt = f.locator('#rq-nv-0-lt');
  await expect(gt).toBeVisible(); await expect(lt).toHaveCount(0);
  await expect(gt).toHaveAttribute('aria-label', 'القيم — أكبر من'); await expect(f.locator('[data-rq-num="orders.value"]')).toContainText('ج.م');
  await f.locator('[data-rep-shape="table"]').click();
  // nothing typed · letters: refused with what to do, nothing saved
  await f.locator('[data-rep-save]').click(); await expect(f).toContainText('«القيم»: اكتب الرقم بتاع «أكبر من»'); expect(saved()).toEqual([]);
  await gt.fill('ألف'); await f.locator('[data-rep-save]').click(); await expect(f).toContainText('«القيم»: اكتب المبلغ أرقام بس (زي 2500)'); expect(saved()).toEqual([]);
  // Arabic digits with their separator are a number; the report is named after what it is
  await gt.fill('١٬٠٠٠');
  await expect(f.locator('#rep-name')).toHaveValue('الأوردرات الرئيسية — القيم: أكبر من 1,000 ج.م');
  // the second bound: under the first one is refused; over it = between them
  await tick(page, 'rq-st-0', ['lt']);
  await expect(lt).toBeVisible(); await expect(gt).toHaveValue('١٬٠٠٠'); // what was typed stays while the states change
  await lt.fill('500'); await f.locator('[data-rep-save]').click(); await expect(f).toContainText('«القيم»: «أكبر من» لازم يكون أقل من «أصغر من»'); expect(saved()).toEqual([]);
  await lt.fill('3000');
  await expect(f.locator('#rep-name')).toHaveValue('الأوردرات الرئيسية — القيم: أكبر من 1,000 ج.م وأصغر من 3,000 ج.م');
  await f.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ التقرير' })).toBeVisible();
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatchObject({ name: 'الأوردرات الرئيسية — القيم: أكبر من 1,000 ج.م وأصغر من 3,000 ج.م', shape: 'table', home: 'reports:orders', spec: SPEC(['gt:1000', 'lt:3000']) });
  const id = saved()[0].id;
  await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  // in the tab: the one order between the two (1,002) — not 3,541, not 899
  const here = R(page).locator('#rpanel [data-rep="' + id + '"]'); await expect(here).toBeVisible();
  await expect.poll(() => orderNos(here)).toEqual(['180686']);
  // opened again from the list: the two states ticked and their numbers in their boxes
  await R(page).locator('[data-pn-custom]').click();
  await custom(page).locator('.dc-row[data-pn-item="rep:' + id + '"] [data-rep-edit]').click();
  const f2 = form(page); await expect(f2).toBeVisible();
  await expect(f2.locator('#rq-ty-0')).toContainText('القيم'); await expect(f2.locator('#rq-st-0')).toContainText('أكبر من');
  await expect(f2.locator('#rq-nv-0-gt')).toHaveValue('1000'); await expect(f2.locator('#rq-nv-0-lt')).toHaveValue('3000');
  // «أصغر من» unticked: over 1,000 alone — the two orders over it
  await tick(page, 'rq-st-0', ['lt']);
  await expect(f2.locator('#rq-nv-0-lt')).toHaveCount(0);
  await f2.locator('[data-rep-save]').click();
  await expect.poll(() => saved()[0].spec).toEqual(SPEC(['gt:1000']));
  await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  await expect.poll(() => orderNos(R(page).locator('#rpanel [data-rep="' + id + '"]')).then((l) => l.sort())).toEqual(['180686', '181668']);
});

test('asked of the assistant in words: «الأوردرات اللي قيمتها أكبر من 1000» opens the report\'s details with the number said, and the report lists the orders over it — no phone, nothing saved', async ({ page }) => {
  await signIn(page, 'dashboard');
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  const panel = page.locator('.ai-panel'); const last = () => panel.locator('.ai-msg.ai').last();
  await page.fill('.ai-input', 'عايز تقرير الأوردرات اللي قيمتها أكبر من 1000'); await page.locator('.ai-form').press('Enter');
  await expect(last()).toContainText('املا التفاصيل من اللينك ده'); await last().locator('[data-ai-rep-ask]').click();
  const pop = page.locator('[data-rq]');
  await expect(pop.locator('#rq-el-0')).toContainText('الأوردرات الرئيسية'); await expect(pop.locator('#rq-ty-0')).toContainText('القيم');
  await expect(pop.locator('#rq-st-0')).toContainText('أكبر من'); await expect(pop.locator('#rq-nv-0-gt')).toHaveValue('1000');
  await pop.locator('[data-rq-send]').click();
  await expect(panel.locator('.ai-msg.user').last()).toContainText('الأوردرات الرئيسية › القيم › أكبر من 1,000 ج.م');
  await expect(last()).toContainText('البيانات جاهزة في اللينك ده'); await last().locator('[data-ai-rep-open]').click();
  const rep = page.locator('[data-rq-report]'); await expect(rep).toContainText('الأوردرات الرئيسية › القيم › أكبر من 1,000 ج.م · 2 صفوف');
  await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(2);
  expect((await orderNos(rep.locator('[data-rq-tbl]'))).sort()).toEqual(['180686', '181668']);
  expect(await rep.innerText()).not.toMatch(/01\d{9}/);
  expect(saved()).toEqual([]);
});

test('a report\'s data type only: the alert\'s form does not offer «القيم» under «الأوردرات الرئيسية», and a rule on it is refused', async ({ page }) => {
  await signIn(page, 'dashboard');
  const r = await page.evaluate(() => { const C = window.IBNotifCatalog;
    const rule = { name: 'قيم', element: 'orders', type: 'value', state: 'gt', roles: [], users: [], channels: ['bell'], repeat: 'once', at: '09:00' };
    return { report: C.reportTypes('orders').map((t) => t.label), alert: C.alertTypes('orders').map((t) => t.label), refused: !!(C.ruleError && C.ruleError(rule)) }; });
  expect(r.report).toContain('القيم');
  expect(r.alert).toEqual(['حالة التأكيد', 'حالة الأوردر', 'حالة التأخير', 'تحديث', 'الشحن', 'حالة الشحن']);
  expect(r.refused).toBe(true);
});
