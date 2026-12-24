import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Usage plan decision 24 (0300 — docs/superpowers/plans/2026-12-14-usage-architecture.md): the orders page reads its whole list in
// one request (orders_screen) instead of ≈ 42 — the same cards — and a signal that names a few orders reads them in one more call.
// Before the function exists on the project (PGRST202) the page reads the separate tables as before, and asks no more for it.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }, info) => {
  test.skip(LIVE, 'counts the stand-in\'s requests');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
  if (/before 0300/.test(info.title)) mock.ordersScreenOff = true;
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
// woo_states is left out: other pages read the governorates' names too (IBCS, the makers' addresses)
const ordersReads = () => mock.requests.filter((r) => /^(GET|HEAD) \/rest\/v1\/(orders_v|order_items|sub_orders|status_map|order_shipments|product_lead_days)\b/.test(r));
const screenCalls = () => mock.requests.filter((r) => r === 'POST /rest/v1/rpc/orders_screen').length;

test('the orders page loads through orders_screen: one call, none of the separate reads, the same cards', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders #list .card')).toHaveCount(3);
  await expect.poll(screenCalls).toBeGreaterThanOrEqual(1);
  expect(ordersReads()).toEqual([]);
  expect(await page.evaluate(() => window.IBOrders.batches())).toBe(true);
  // the customer's name and a line's maker came with it
  await expect(page.locator('#orders #list')).toContainText('سلوى زيتوني');
});

test('a teammate\'s change to two orders: one orders_screen call for both, the cards follow without a reload', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders #list .card')).toHaveCount(3);
  const before = screenCalls(); const reads = ordersReads().length;
  const st = page.locator('#orders select[data-st="181668"]');
  const next = (await st.inputValue()) === 'جاهز للشحن' ? 'معلّق' : 'جاهز للشحن';
  Object.assign(mock.orders.find((o) => o.id === 181668), { status: next });
  const other = mock.orders.find((o) => o.id !== 181668 && !o.deleted_at);
  await page.evaluate((ids) => window.IBLive.signal({ payload: { t: 'orders', ids } }), [181668, other.id]);
  await expect(st).toHaveValue(next);
  await expect.poll(screenCalls).toBe(before + 1);
  expect(ordersReads().length).toBe(reads, 'no separate read for the two orders');
});

test('before 0300 (no orders_screen yet): the page reads the separate tables as before and asks for the function once', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders #list .card')).toHaveCount(3);
  expect(screenCalls()).toBe(1);
  expect(ordersReads().some((r) => r.startsWith('GET /rest/v1/orders_v'))).toBe(true);
  expect(await page.evaluate(() => window.IBOrders.batches())).toBe(false);
  await page.evaluate(() => window.IBOrders.load({ quiet: true }));
  expect(screenCalls()).toBe(1);
});
