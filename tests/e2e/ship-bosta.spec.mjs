import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// ship-money-pickup phase ج (Safwat 15 / 19 Dec, decisions 18–22): «شحن مع… › بوسطة» = the maker's pickup — the picked orders split by
// IBPickupPlan: a one-maker order to its customer (its own waybill), his products in a group order to the warehouse on one waybill with
// the numbers; more than one maker = pick one; the maker's lines go with the request (their status follows the courier — ج4). Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
async function start(page, prep) {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
  mock.bostaKey = true;
  if (prep) prep(mock);
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders .card[data-o="181668"]')).toBeVisible();
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const dlg = (page) => page.locator('.modal[role=dialog]').last();
// the plan the page makes from what IBOrders holds — the test asks it the same way
const planOf = (page, ids) => page.evaluate((ids) => {
  const D = window.IBOrders.data(); const L = Array.isArray(D) ? D : D.orders;
  const os = ids.map((id) => L.find((o) => String(o.id) === id)).filter(Boolean);
  const mk = window.IBPickupPlan.makersOf(os);
  return { makers: mk, plans: mk.map((v) => ({ id: v.id, plan: window.IBPickupPlan.plan(os, v.id) })) };
}, ids);

test('«شحن مع… › بوسطة» on the picked orders: one maker = his pickup popup filled; more = pick him first; his lines go with the request', async ({ page }) => {
  await start(page);
  const ids = ['181668', '180656', '180686'];
  const { makers, plans } = await planOf(page, ids);
  expect(makers.length).toBeGreaterThan(0);
  for (const id of ids) await page.locator('#orders .card[data-o="' + id + '"] [data-osel]').first().check();
  await page.locator('#orders [data-obulk-ship]').click();
  await expect(dlg(page)).toContainText('مع…');
  await dlg(page).locator('#company').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'بوسطة (بيك أب من المبتكر)' }).click();
  let pick = plans[0];
  if (makers.length > 1) {
    await expect(dlg(page).locator('[data-sm-bosta]')).toContainText(String(makers.length) + ' مبتكرين');
    await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
    await expect(dlg(page)).toContainText('اختار المبتكر'); // no maker = refused
    await dlg(page).locator('#vendor').click();
    await page.locator('[role=listbox] [role=option]', { hasText: makers[0].name }).first().click();
  } else {
    await expect(dlg(page).locator('[data-sm-bosta-maker]')).toContainText(makers[0].name);
  }
  pick = plans.find((p) => p.id === makers[0].id);
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  const m = dlg(page);
  await expect(m).toContainText('بيك أب');
  // filled from the plan: the warehouse waybill with the group orders' numbers, the one-maker orders to their customers
  if (pick.plan.toWarehouse.orders.length) await expect(m.locator('#wn0')).toHaveValue(pick.plan.toWarehouse.note);
  await expect(m.locator('[data-bp-tag]')).toHaveCount(pick.plan.toCustomer.length);
  await m.locator('#location').click();
  await page.locator('[role=listbox] [role=option]').filter({ hasNotText: 'اختار' }).first().click();
  await m.getByRole('button', { name: 'اطلب البيك أب' }).click();
  await expect(page.locator('[data-bp-done]')).toBeVisible();
  const call = mock.pickupCalls.at(-1);
  expect(call.vendor_id).toBe(makers[0].id);
  expect((call.lines || []).map(String).sort()).toEqual(pick.plan.lines.map(String).sort());
});

for (const vp of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
  test('«بوسطة» shows in «شحن مع…» on ' + vp.width, async ({ page }) => {
    await page.setViewportSize(vp);
    await start(page);
    await page.locator('#orders .card[data-o="180686"] [data-more="o:180686"]').click();
    await page.locator('#orders #mpop [data-ma="shipwith"]').click();
    await dlg(page).locator('#company').click();
    const opt = page.locator('[role=listbox] [role=option]', { hasText: 'بوسطة (بيك أب من المبتكر)' });
    await expect(opt).toBeVisible();
    const box = await opt.boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
  });
}

// ج3 (decision 23): a maker with no pickup location on Bosta — «+ ضيف عنوان المبتكر على بوسطة», a popup filled from his name; Bosta's
// governorate and area; a field missing is refused here; then the new location is the one picked
test('a maker with no location on Bosta: add it from the pickup popup and it becomes the pickup\'s location', async ({ page }) => {
  await start(page);
  await page.evaluate(() => window.IBBosta.pickup({ vendorId: null, vendorName: 'مبتكر جديد خالص' }));
  const m = dlg(page);
  await expect(m).toContainText('بيك أب من مبتكر جديد خالص');
  await m.locator('[data-bp-addloc]').click();
  const a = dlg(page);
  await expect(a).toContainText('عنوان مبتكر جديد خالص على بوسطة');
  await expect(a.locator('#name')).toHaveValue('مبتكر جديد خالص');
  await a.getByRole('button', { name: 'ضيفه على بوسطة' }).click();
  await expect(a).toContainText('رقم موبايل مصري صحيح'); // nothing sent
  expect(mock.locationCalls || []).toEqual([]);
  await a.locator('#phone').fill('01012345678');
  await a.locator('#address').fill('12 شارع النصر الدور التاني');
  await a.locator('#state').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'القاهرة' }).click();
  await a.locator('#district').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'مدينة نصر' }).click();
  await a.getByRole('button', { name: 'ضيفه على بوسطة' }).click();
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(1);
  expect(mock.locationCalls[0]).toMatchObject({ name: 'مبتكر جديد خالص', phone: '01012345678', state: 'EG-01', district: 'dNasr' });
  await expect(dlg(page).locator('#location')).toContainText('مبتكر جديد خالص');
  await expect(dlg(page).locator('[data-bp-addloc]')).toHaveText('+ عنوان تاني للمبتكر'); // maker-addresses decision 8: another address any time
});

// phase د (decisions 24–26) + Safwat 21 Dec: «من المخزن» — the picked orders written in, no suggestions; the waybills to the
// customers only, the courier asked at the warehouse
test('«من المخزن»: the picked orders written in (no suggestions), the waybills to the customers, the courier at the warehouse', async ({ page }) => {
  await start(page, (m) => {
    m.orderItems.find((x) => x.id === 5003).status = 'وصل المخزن';
    m.orderItems.find((x) => x.id === 5005).status = 'وصل المخزن';
  });
  await page.evaluate(() => window.IBBosta.pickup({ from: 'warehouse' }));
  let m = dlg(page);
  await expect(m.locator('[data-bp-tab="warehouse"]')).toHaveAttribute('aria-selected', 'true');
  await expect(m.locator('[data-bp-wh-at]')).toContainText('مكتب فيصل');
  await expect(m.locator('[data-bp-wh-sug]')).toHaveCount(0); // no suggestions (Safwat 21 Dec)
  await expect(m.locator('[data-bp-wh-none]')).toHaveCount(0);
  await expect(m.locator('[data-bp-row]')).toHaveCount(0); // no waybill to the warehouse here
  await m.getByRole('button', { name: 'اطلب البيك أب' }).click();
  await expect(m).toContainText('اختار أوردر واحد على الأقل');
  await page.keyboard.press('Escape');
  // the orders picked in «شحن مع…» are there already — on the tab from the start and when the tab is switched to
  await page.evaluate(() => window.IBBosta.pickup({ from: 'warehouse', picked: ['180686'] }));
  m = dlg(page);
  await expect(m.locator('[data-bp-tag]')).toHaveText(['180686×']);
  await m.locator('[data-bp-tab="maker"]').click();
  await m.locator('[data-bp-tab="warehouse"]').click();
  await expect(m.locator('[data-bp-tag]')).toHaveText(['180686×']);
  await m.getByRole('button', { name: 'اطلب البيك أب' }).click();
  await expect(page.locator('[data-bp-done]')).toBeVisible();
  expect(mock.pickupCalls.at(-1)).toMatchObject({ from: 'warehouse', location: 'WH1', warehouse: [], orders: '180686' });
  // the tab back to the maker: his location and a warehouse waybill again
  await page.evaluate(() => window.IBBosta.pickup({ from: 'warehouse' }));
  await dlg(page).locator('[data-bp-tab="maker"]').click();
  await expect(dlg(page).locator('[data-bp-row]')).toHaveCount(1);
  await expect(dlg(page).locator('[data-bp-addloc]')).toBeVisible();
  // Safwat 20 Dec: the chosen tab green with beige words; a waybill row's «شيل» is a trash icon
  const on = await dlg(page).locator('[data-bp-tab="maker"]').evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.color]; });
  const brand = await page.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--color-brand-default)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  expect(on[0]).toBe(brand); expect(on[1]).not.toBe(brand);
  await expect(dlg(page).locator('[data-bp-row]').getByRole('button', { name: 'شيل', exact: true })).toHaveCount(0);
  await dlg(page).locator('[data-bp-drop="0"]').click();
  await expect(dlg(page).locator('[data-bp-row]')).toHaveCount(0);
});
