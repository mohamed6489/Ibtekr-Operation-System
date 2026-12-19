import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «عربون عميل» (Safwat 14 Dec — docs/superpowers/plans/2026-12-14-perms-review.md decision 4; 0254). Mock only: a click on «قيمة العربون»
// opens the popup (no typing in the card); «حفظ» sends order_deposit_set with the amount, the account and the day; the card shows it.
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function openOrders(page, email) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders #list .card').first()).toBeVisible();
}

test('decision 4 — «قيمة العربون» opens «عربون IB-…»: amount + account + day → one order_deposit_set; the card shows the deposit', async ({ page }) => {
  await openOrders(page, 'admin.dev@ibtekr.local');
  const dep = page.locator('#orders [data-depop="180686"]').first();
  await expect(dep).toHaveAttribute('readonly', '');
  await dep.click();
  const m = page.locator('.modal').filter({ hasText: 'عربون IB-180686' });
  await expect(m).toBeVisible();
  await expect(m).toContainText('عربون عميل');
  await m.locator('#amount').fill('500');
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toHaveCount(0);
  await expect.poll(() => (mock.depositCalls || []).length).toBe(1);
  const call = mock.depositCalls[0];
  expect([call.p_order, call.p_amount, call.p_account]).toEqual([180686, 500, 'حساب البنك']);
  expect(call.p_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const mv = mock.acc.acc_account_moves.find((x) => x.order_id === 180686);
  expect([mv.direction, mv.beneficiary_kind, mv.amount]).toEqual(['deposit', 'customer', 500]);
  await expect(page.locator('#orders [data-depop="180686"]').first()).toHaveValue(/500/);
});

// Safwat 15 Dec (0262) and 19 Dec (0265 — InstaPay is the bank account): the deposit goes into «حساب البنك · محفظة إلكترونية» only.
test('0265 — the deposit account list is the bank and the e-wallet only; the e-wallet is sent as picked', async ({ page }) => {
  await openOrders(page, 'admin.dev@ibtekr.local');
  await page.locator('#orders [data-depop="180686"]').first().click();
  const m = page.locator('.modal').filter({ hasText: 'عربون IB-180686' });
  await expect(m).toBeVisible();
  await m.locator('#amount').fill('400');
  await m.locator('#account').click();
  const list = m.getByRole('listbox');
  await expect(list.getByRole('option')).toHaveText(['حساب البنك', 'محفظة إلكترونية']);
  await list.getByRole('option', { name: 'محفظة إلكترونية' }).click();
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toHaveCount(0);
  await expect.poll(() => (mock.depositCalls || []).length).toBe(1);
  expect(mock.depositCalls[0].p_account).toBe('محفظة إلكترونية');
});

// Safwat 19 Dec (perms-review decision 6): «مؤكد بعربون» from anywhere — an order with no deposit opens the deposit popup first
// (cancel = nothing changes); an order that already has a deposit is confirmed at once and the deposit goes to «حساب البنك».
test('decision 6 — «مؤكد بعربون» on an order with no deposit opens the popup; cancel keeps the confirm, save confirms with the account', async ({ page }) => {
  await openOrders(page, 'admin.dev@ibtekr.local');
  const sel = page.locator('#orders select[data-cf="180686"]').first();
  await sel.selectOption('مؤكد بعربون');
  const m = page.locator('.modal').filter({ hasText: 'تأكيد بعربون — IB-180686' });
  await expect(m).toBeVisible();
  await m.getByRole('button', { name: 'إغلاق' }).first().click();
  await expect(m).toHaveCount(0);
  await expect(page.locator('#orders select[data-cf="180686"]').first()).toHaveValue('مؤكد بدون عربون');
  expect(mock.depositCalls || []).toEqual([]);
  await page.locator('#orders select[data-cf="180686"]').first().selectOption('مؤكد بعربون');
  await expect(m).toBeVisible();
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toContainText('اكتب مبلغ العربون');
  await m.locator('#amount').fill('300');
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toHaveCount(0);
  await expect.poll(() => (mock.depositCalls || []).length).toBe(1);
  expect([mock.depositCalls[0].p_amount, mock.depositCalls[0].p_account]).toEqual([300, 'حساب البنك']);
  await expect.poll(() => mock.orders.find((x) => x.id === 180686).confirm).toBe('مؤكد بعربون');
});

test('decision 6 — «مؤكد بعربون» on an order that already has a deposit confirms at once and puts it in «حساب البنك»', async ({ page }) => {
  mock.orders.find((x) => x.id === 180686).deposit = 250;
  await openOrders(page, 'admin.dev@ibtekr.local');
  await page.locator('#orders select[data-cf="180686"]').first().selectOption('مؤكد بعربون');
  await expect.poll(() => mock.orders.find((x) => x.id === 180686).confirm).toBe('مؤكد بعربون');
  await expect(page.locator('.modal').filter({ hasText: 'تأكيد بعربون' })).toHaveCount(0);
  await expect.poll(() => (mock.depositCalls || []).length).toBe(1);
  expect([mock.depositCalls[0].p_amount, mock.depositCalls[0].p_account]).toEqual([250, 'حساب البنك']);
});
