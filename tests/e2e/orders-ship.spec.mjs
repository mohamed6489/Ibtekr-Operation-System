import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «حالة الشحن» of «الأوردرات الرئيسية» (Safwat 13 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md decision 21): a report's (and an
// alert's) data type — the shipment's stages of the «التتبع» tab and «متأخر / مشكلة». The report lists the shipments in the stage with their
// company, tracking number and makers; never a phone. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
const HOURS = (h) => new Date(Date.now() - h * 3600000).toISOString();
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { tracking: [
    { order_id: 181668, company: 'bosta', tracking: '7845120369', stage: 'out', stage_at: HOURS(3), started_at: HOURS(50) },
    { order_id: 180686, company: 'bosta', tracking: '7845120370', stage: 'transit', stage_at: HOURS(24 * 5), started_at: HOURS(24 * 6) }] });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); if (mock) expect(mock.unhandled).toEqual([]); });

test('«حالة الشحن» in the report\'s data types: the stages and «متأخر / مشكلة»; the report lists the shipments in it with company and tracking — no phone', async ({ page }) => {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  const rows = await page.evaluate(async () => {
    const spec = { parts: [{ element: 'orders', type: 'ship', states: ['out'], items: [] }] };
    const src = await window.IBAgentDetails.gatherFor(spec.parts, null); return window.IBReportAsk.rowsOf(spec, src);
  });
  expect(rows, 'IBReportAsk.rowsOf').toBeTruthy();
  const json = JSON.stringify(rows);
  expect(json).toContain('181668'); expect(json).toContain('7845120369'); expect(json).not.toContain('180686');
  expect(json).not.toMatch(/01\d{9}/);
  const stuck = await page.evaluate(async () => { const spec = { parts: [{ element: 'orders', type: 'ship', states: ['stuck'], items: [] }] };
    return JSON.stringify(window.IBReportAsk.rowsOf(spec, await window.IBAgentDetails.gatherFor(spec.parts, null))); });
  expect(stuck).toContain('180686'); expect(stuck).not.toContain('181668');
  const states = await page.evaluate(() => window.IBNotifCatalog.statesOf('orders', 'ship').map((x) => x.label));
  expect(states).toEqual(['لسه مفيش بيك أب', 'مستني المندوب', 'اتستلمت منا', 'في الطريق', 'خرجت للتوصيل', 'اتسلّمت للعميل', 'محاولة فاشلة / مؤجل', 'مرتجع في الطريق', 'رجعتلنا', 'ضاعت', 'تالفة', 'اتلغت', 'متأخر / مشكلة']);
});
