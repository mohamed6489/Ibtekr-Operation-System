import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// the shipping plan task 4 (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md decisions 10, 11): «شحن مع…» from an
// order's ⋮ and from the selection opens its shipment in «التتبع» at «مستني المندوب»; a manual row's ⋮ moves its stage; «اتسلّمت للعميل»
// asks the money (cost · who paid · account · collection) once; a Bosta row has no ⋮. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const UBER = { id: 'cuber', name: 'أوبر', kind: 'manual', logo: null, track_url: null, account: 'محفظة إلكترونية', active: true, builtin: false, sort: 1 };
const BOSTA = { id: 'bosta', name: 'بوسطة', kind: 'api', logo: null, track_url: 'https://bosta.co/tracking-shipments?shipment-number={tracking}', account: 'حساب بوسطة', active: true, builtin: true, sort: 0 };
const now = () => new Date().toISOString();
let mock = null; let pageErrors = [];
async function start(page, opts = {}) {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { shippingCompanies: [BOSTA, UBER], tracking: [{ order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'out', carrier_state: 'Out for delivery', stage_at: now(), started_at: now() }], trackCollect: { 181668: 650 }, ...opts });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="orders"]').click();
  await expect(page.locator('#orders .card[data-o="181668"]')).toBeVisible();
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const trk = (page) => page.locator('#orders [data-trk]');
const dlg = (page) => page.locator('.modal[role=dialog]').last();

test('«شحن مع…» from the order\'s ⋮ → «التتبع»; its stage; delivered asks the money once', async ({ page }) => {
  await start(page);
  await page.locator('#orders .card[data-o="181668"] [data-more="o:181668"]').click();
  await page.locator('#orders #mpop [data-ma="shipwith"]').click();
  await expect(dlg(page)).toContainText('شحن IB-181668 مع…');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page)).toBeHidden();
  const call = mock.ship.calls.find((c) => c.fn === 'tracking_manual_open');
  expect(call.args).toMatchObject({ p_orders: [181668], p_company: 'cuber' });

  await page.locator('#orders [data-otab="trk"]').click();
  const row = trk(page).locator('[data-trk-row="181668"]');
  await expect(row).toContainText('مستني المندوب'); await expect(row).toContainText('أوبر');
  await expect(trk(page).locator('[data-trk-row="180686"] .act-col button')).toHaveCount(0); // Bosta's stage is Bosta's

  await row.locator('.act-col button').click();
  await page.getByRole('menuitem', { name: 'غيّر المرحلة' }).click();
  await dlg(page).locator('#stage').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'اتسلّمت للعميل' }).first().click();
  await dlg(page).getByRole('button', { name: 'حفظ' }).click();
  // the money popup comes next (the admin has accounts.add)
  await expect(dlg(page)).toContainText('فلوس شحنة IB-181668 — أوبر');
  await expect(dlg(page).locator('#collected')).toHaveValue('650');
  await dlg(page).getByRole('button', { name: 'سجّل الفلوس' }).click();
  await expect(dlg(page).locator('#cost')).toHaveAttribute('aria-invalid', 'true'); // ابتكر paid: the cost is needed
  await dlg(page).locator('#cost').fill('55');
  await dlg(page).getByRole('button', { name: 'سجّل الفلوس' }).click();
  await expect(row.locator('[data-trk-money]')).toBeVisible();
  const m = mock.ship.calls.find((c) => c.fn === 'tracking_money_set');
  expect(m.args).toMatchObject({ p_order: 181668, p_cost: 55, p_bearer: 'ibtekr', p_account: 'محفظة إلكترونية', p_collected: 650 });
  await row.locator('.act-col button').click();
  await expect(page.getByRole('menuitem', { name: 'سجّل فلوس الشحنة' })).toHaveCount(0); // once
});

test('«شحن مع…» from the selection: the open and the done ones are named and left out', async ({ page }) => {
  await start(page, { trackDone: [181643] });
  for (const id of ['181668', '180686']) await page.locator(`#orders .card[data-o="${id}"] [data-osel]`).first().check();
  await page.locator('#orders [data-obulk-ship]').click();
  await expect(dlg(page)).toContainText('شحن 2 أوردر مع…');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(page.getByText('IB-180686 (عليه شحنة لسه مفتوحة)', { exact: false }).first()).toBeVisible();
  expect(mock.ship.calls.find((c) => c.fn === 'tracking_manual_open').args.p_orders.sort()).toEqual([180686, 181668]);
  await expect(page.locator('#orders [data-otab-n="trk"]')).toHaveText('2');
});
