import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// 0268 (ship-money-pickup phase ب — Safwat 15 / 19 Dec, decisions 7–17): «شحن مع… › مندوب المبتكر» — the maker filled from the order, a
// group order asks first and ships one maker's products as its own shipment; how the customer pays (instapay · wallet · the maker's
// courier · paid) with the amount; «اتسلّمت» on it asks no money. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const A1 = 'a0000000-0000-4000-8000-000000000001'; const A2 = 'a0000000-0000-4000-8000-000000000002';
let mock = null; let pageErrors = [];
async function start(page, opts = {}) {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { trackMakers: { 181668: { makers: [A1, A2], left: 3541 }, 180656: { makers: [A2], left: 899 }, 180686: { makers: [A1], left: 1002 } }, ...opts });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders .card[data-o="181668"]')).toBeVisible();
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const dlg = (page) => page.locator('.modal[role=dialog]').last();
const trk = (page) => page.locator('#orders .trk-root');
async function shipWith(page, id) {
  await page.locator('#orders .card[data-o="' + id + '"] [data-more="o:' + id + '"]').click();
  await page.locator('#orders #mpop [data-ma="shipwith"]').click();
  await expect(dlg(page)).toContainText('شحن IB-' + id + ' مع…');
  await dlg(page).locator('#company').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'مندوب المبتكر' }).click();
}

test('one maker\'s order: the maker filled, «انستاباي» with the amount left → a whole shipment, the deposit; «اتسلّمت» asks no money', async ({ page }) => {
  await start(page);
  await shipWith(page, '180656');
  const d = dlg(page);
  await expect(d.locator('[data-sm-vendor-one]')).toContainText('Antikiano');
  await d.getByText('العميل دفع على حساب البنك').click();
  await expect(d.locator('[data-sm-pay-note="instapay"]')).toContainText('حساب البنك');
  await expect(d.locator('#amount')).toHaveValue('899');
  await d.getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page)).toBeHidden();
  const call = mock.ship.calls.find((c) => c.fn === 'tracking_maker_open');
  expect(call.args).toMatchObject({ p_order: 180656, p_vendor: A2, p_pay: 'instapay', p_amount: 899 });
  expect(mock.ship.makerMoney).toEqual([{ kind: 'deposit', order_id: 180656, account: 'حساب البنك', amount: 899 }]);
  await page.locator('#orders [data-otab="trk"]').click();
  const row = trk(page).locator('[data-trk-row="180656"]');
  await expect(row).toContainText('مندوب المبتكر'); await expect(row.locator('[data-trk-pay="instapay"]')).toContainText('899');
  await row.locator('.act-col button').click();
  await page.getByRole('menuitem', { name: 'غيّر المرحلة' }).click();
  await dlg(page).locator('#stage').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'اتسلّمت' }).first().click();
  await dlg(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(row).toContainText('اتسلّمت');
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(0); // no money popup (decision 17)
  await expect(row.locator('[data-trk-due]')).toHaveCount(0);
});

test('a group order: «هيتشحن على أكتر من شحنة؟» first, then one maker\'s own products — his courier collects → «تحصيل المبتكر» on him', async ({ page }) => {
  await start(page);
  await shipWith(page, '181668');
  const d = dlg(page);
  await d.getByText('مندوب المبتكر يحصّل').click();
  await d.getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(d).toContainText('أكّد إن الأوردر هيتشحن على أكتر من شحنة');
  await d.getByText('أيوه — المبتكر ده يشحن منتجاته بس').click();
  await d.locator('#vendor').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'Antikiano' }).click();
  await d.locator('#amount').fill('1200');
  await d.getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page)).toBeHidden();
  expect(mock.ship.calls.find((c) => c.fn === 'tracking_maker_open').args).toMatchObject({ p_order: 181668, p_vendor: A2, p_pay: 'maker', p_amount: 1200 });
  expect(mock.ship.makerMoney).toEqual([{ kind: 'تحصيل المبتكر', order_id: 181668, vendor_id: A2, amount: 1200 }]);
  await page.locator('#orders [data-otab="trk"]').click();
  const row = trk(page).locator('[data-trk-row="181668~' + A2 + '"]');
  await expect(row.locator('[data-trk-part]')).toContainText('Antikiano');
  // the other maker of the same order ships his part too: two rows for one order
  await page.locator('#orders [data-otab="cur"]').click().catch(() => {});
  await page.evaluate(() => window.IBShipManual.open(['181668']));
  await dlg(page).locator('#company').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'مندوب المبتكر' }).click();
  await dlg(page).getByText('أيوه — المبتكر ده يشحن منتجاته بس').click();
  await dlg(page).locator('#vendor').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'Art Craft' }).click();
  await dlg(page).getByText('مدفوع قبل كده').click();
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page)).toBeHidden();
  expect(mock.ship.track.filter((r) => r.order_id === 181668).map((r) => r.vendor_id).sort()).toEqual([A1, A2]);
});

test('the amount is checked against what is left; «محفظة» lands in the wallet; several orders cannot go with the maker', async ({ page }) => {
  await start(page);
  await shipWith(page, '180686');
  const d = dlg(page);
  await d.getByText('العميل دفع محفظة').click();
  await d.locator('#amount').fill('5000');
  await d.getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(d).toContainText('المبلغ من 1 لـ 1,002');
  await d.locator('#amount').fill('1002');
  await d.getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page)).toBeHidden();
  expect(mock.ship.makerMoney).toEqual([{ kind: 'deposit', order_id: 180686, account: 'محفظة إلكترونية', amount: 1002 }]);
  await page.evaluate(() => window.IBShipManual.open(['181668', '180656']));
  await dlg(page).locator('#company').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'مندوب المبتكر' }).click();
  await expect(dlg(page).locator('[data-sm-maker-one]')).toBeVisible();
});

for (const vp of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
  test('the maker\'s fields fit on ' + vp.width, async ({ page }) => {
    await page.setViewportSize(vp);
    await start(page);
    await page.evaluate(() => window.IBShipManual.open(['181668']));
    await dlg(page).locator('#company').click();
    await page.locator('[role=listbox] [role=option]', { hasText: 'مندوب المبتكر' }).click();
    const box = await dlg(page).locator('[data-sm-maker]').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
    await expect(dlg(page).getByText('مندوب المبتكر يحصّل')).toBeVisible();
  });
}
