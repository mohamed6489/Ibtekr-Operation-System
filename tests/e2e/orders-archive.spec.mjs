import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoStamp } from './cairo.mjs';
// The orders archive (0182 — docs/superpowers/plans/2026-11-30-orders-archive.md, Safwat 30 Nov): two tabs on the orders page
// («الأوردرات الحالية» / «الأرشيف»), orders go in and come out by the bulk bar only, a status the archive does not take blocks the
// whole move with a popup naming them, an archived order is read-only (its card, its popup, the adapter) until taken out, and a
// search finds it tagged «في الأرشيف». Mock only (the seed below + mock.archiveCalls / mock.patches); E2E_SUPABASE_LIVE=1 skips.
const ADMIN = 'admin.dev@ibtekr.local'; const ACCOUNTS = 'accounts.dev@ibtekr.local'; // accounts: orders.status N
let mock = null; let pageErrors = [];
const ago = (d) => cairoStamp(-d); // d days ago on Cairo's calendar, at its noon
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  // the seed: 181668 processing (the archive refuses it), 180686 completed (may go in), 180656 on hold; 179900 cancelled and already
  // archived (20 days ago — in the default 60 days); 150001 completed, archived and older than the page's 12 months (decision 6)
  const o180686 = mock.orders.find((o) => o.id === 180686); Object.assign(o180686, { status: 'مكتمل', woo_status: 'completed' });
  mock.orders.push({ ...o180686, id: 179900, number: '179900', customer_name: 'عميل الأرشيف', customer_phone: '01000007099', status: 'ملغي', woo_status: 'cancelled', total: 750, placed_at: ago(20), archived_at: ago(1), archived_by: null });
  const line = mock.orderItems.find((i) => i.id === 5003);
  mock.orderItems.push({ ...line, id: 5007, order_id: 179900, status: 'ملغي' });
  Object.assign(mock.orders.find((o) => o.id === 150001), { archived_at: ago(30) });
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

async function signIn(page, email) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', email);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const cards = (page) => page.locator('#orders #list .card');
const card = (page, id) => page.locator(`#orders .card[data-o="${id}"]`);
const tab = (page, v) => page.locator(`#orders [data-otab="${v}"]`);
const count = (page, v) => page.locator(`#orders [data-otab-n="${v}"]`);
const toast = (page) => page.locator('#orders #toast');
const bulk = (page) => page.locator('#orders #obulk');
async function openOrders(page, email = ADMIN) {
  await signIn(page, email);
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders')).toBeVisible();
  await expect(cards(page)).toHaveCount(3); // the current tab: every order but the archived ones
}
const pick = (page, id) => page.locator(`#orders [data-osel="${id}"]`).click();

test('two tabs: «الأوردرات الحالية» without the archived orders, «الأرشيف» with them (its count from the server, its old orders loaded when it opens)', async ({ page }) => {
  await openOrders(page);
  await expect(tab(page, 'cur')).toHaveAttribute('aria-selected', 'true');
  await expect(count(page, 'cur')).toHaveText('3');
  await expect(count(page, 'arch')).toHaveText('2'); // 179900 + 150001 (the HEAD count of every archived order)
  await expect(card(page, '179900')).toHaveCount(0);
  expect(await page.evaluate(() => window.IBOrders.data().orders.some((o) => o.id === '150001'))).toBe(false); // older than the 12 months
  await tab(page, 'arch').click();
  await expect(tab(page, 'arch')).toHaveAttribute('aria-selected', 'true');
  await expect(cards(page)).toHaveCount(1); // the default «آخر 60 يومًا» keeps 150001 out (decision 8)
  await expect(card(page, '179900').locator('[data-arch-tag]')).toHaveText('في الأرشيف');
  await expect.poll(() => page.evaluate(() => window.IBOrders.data().orders.some((o) => o.id === '150001' && o.arch))).toBe(true); // decision 6
  await expect(count(page, 'arch')).toHaveText('2');
  // the arrow keys move between the tabs (role=tablist)
  await tab(page, 'arch').press('ArrowRight'); // RTL: right = the tab before (the shipping plan task 3 added «التتبع» after «الأرشيف»)
  await expect(tab(page, 'cur')).toHaveAttribute('aria-selected', 'true');
  await expect(cards(page)).toHaveCount(3);
});

test('«نقل للأرشيف»: a status the archive does not take blocks the whole move with a popup naming it; the closed one moves after a confirm', async ({ page }) => {
  await openOrders(page);
  await pick(page, '181668'); await pick(page, '180686');
  await bulk(page).locator('[data-obulk-arch]').click();
  const blocked = page.locator('#orders [data-arch-blocked]');
  await expect(blocked).toBeVisible();
  await expect(blocked.locator('[data-arch-row]')).toHaveCount(1);
  await expect(blocked.locator('[data-arch-row="181668"]')).toContainText('IB-181668');
  await expect(blocked.locator('[data-arch-row="181668"]')).toContainText('جاري التنفيذ');
  expect(mock.archiveCalls).toBeUndefined(); // nothing sent, nothing moved
  await blocked.locator('.cf [data-cc]').click();
  await expect(blocked).toHaveCount(0);
  await pick(page, '181668'); // off the selection
  await bulk(page).locator('[data-obulk-arch]').click();
  const dlg = page.locator('#orders [data-arch-dlg]');
  await expect(dlg).toContainText('الموقع مابيتغيّرش');
  await dlg.locator('[data-cok]').click();
  await expect(toast(page)).toContainText('اتنقل 1 أوردر للأرشيف');
  expect(mock.archiveCalls).toEqual([{ ids: [180686], on: true, by: ADMIN }]);
  expect(mock.orders.find((o) => o.id === 180686).archived_at).toBeTruthy();
  await expect(cards(page)).toHaveCount(2);
  await expect(card(page, '180686')).toHaveCount(0);
  await expect(count(page, 'arch')).toHaveText('3');
  expect(mock.patches.filter((p) => p.id === 180686)).toEqual([]); // the archive never touches the order itself (nor the site)
  expect(mock.pushes || []).toEqual([]);
});

test('the server has the last word: an order whose status moved on before the press is named in the same popup and stays out', async ({ page }) => {
  await openOrders(page);
  Object.assign(mock.orders.find((o) => o.id === 180686), { status: 'جاري التنفيذ', woo_status: 'processing' }); // the page still shows «مكتمل»
  await pick(page, '180686');
  await bulk(page).locator('[data-obulk-arch]').click();
  await page.locator('#orders [data-arch-dlg] [data-cok]').click();
  const blocked = page.locator('#orders [data-arch-blocked]');
  await expect(blocked.locator('[data-arch-row="180686"]')).toContainText('جاري التنفيذ');
  expect(mock.orders.find((o) => o.id === 180686).archived_at).toBeFalsy();
});

test('an archived order is read-only: its card, its popup and the adapter refuse every change until it is taken out', async ({ page }) => {
  await openOrders(page);
  await tab(page, 'arch').click();
  const c = card(page, '179900');
  await expect(c).toHaveAttribute('data-arch', '');
  await expect(c.locator('select[data-st="179900"]')).toBeDisabled();
  await expect(c.locator('[data-more]').first()).toBeDisabled();
  await expect(c.locator('select[data-cf="179900"]')).toBeDisabled();
  await expect(c.locator('.oc-id')).toBeEnabled(); // reading it still works
  await expect(c.locator('[data-osel="179900"]')).toBeEnabled(); // and the selection, to take it out
  await c.locator('.oc-id').click();
  const dlg = page.locator('#orders #cdlg');
  await expect(dlg.locator('[data-arch-note]')).toContainText('الأوردر ده في الأرشيف');
  await expect(dlg.locator('[data-arch-pill]')).toBeVisible();
  await expect(dlg.locator('[data-eok]')).toBeHidden();
  await expect(dlg.locator('#dbody textarea, #dbody select').first()).toBeDisabled();
  // the status and the confirmation in the drawer's head are locked too, and it has no ⋮
  await expect(dlg.locator('#dmeta select[data-f="st"]')).toBeDisabled(); await expect(dlg.locator('#dmeta select[data-f="cf"]')).toBeDisabled();
  await expect(dlg.locator('.dact [data-more]')).toHaveCount(0);
  await dlg.locator('.cf [data-cc]').click();
  // the adapter refuses before the server (and the server's guard refuses a member's write too — the mock's 42501)
  const r = await page.evaluate(() => window.IBOrders.setOrderStatus('179900', 'جاري التنفيذ'));
  expect(r).toMatchObject({ ok: false, reason: 'archived' });
  expect(mock.patches.filter((p) => p.id === 179900)).toEqual([]);
  const viaAi = await page.evaluate(() => window.OrdersApp.aiUpdate({ id: '179900', status: 'جاري التنفيذ' }));
  expect(viaAi).toBe('archived');
});

test('the search finds an archived order with the current ones, tagged «في الأرشيف» (the top bar and the page)', async ({ page }) => {
  await openOrders(page);
  const q = page.locator('#gq'); const res = page.locator('#gq-res');
  await q.fill('179900');
  await expect(res).toContainText('IB-179900');
  await expect(res).toContainText('في الأرشيف');
  await q.press('Enter');
  await expect(cards(page)).toHaveCount(1);
  await expect(card(page, '179900').locator('[data-arch-tag]')).toBeVisible();
  await expect(tab(page, 'cur')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#orders [data-osel="179900"]')).toBeDisabled(); // selected from the archive tab only
});

test('«طلّع من الأرشيف» from the archive tab: the order is the team\'s to change again', async ({ page }) => {
  await openOrders(page);
  await tab(page, 'arch').click();
  await pick(page, '179900');
  await expect(bulk(page).locator('[data-obulk-arch]')).toHaveCount(0);
  await expect(bulk(page).locator('[data-obulk-del]')).toHaveCount(0);
  await bulk(page).locator('[data-obulk-unarch]').click();
  await expect(toast(page)).toContainText('رجع 1 أوردر للأوردرات الحالية');
  expect(mock.archiveCalls).toEqual([{ ids: [179900], on: false, by: ADMIN }]);
  expect(mock.orders.find((o) => o.id === 179900).archived_at).toBeNull();
  await expect(cards(page)).toHaveCount(0);
  await tab(page, 'cur').click();
  await expect(cards(page)).toHaveCount(4);
  await expect(card(page, '179900').locator('[data-arch-tag]')).toHaveCount(0);
  await expect(card(page, '179900').locator('select[data-st="179900"]')).toBeEnabled();
});

test('decision 5: a member who may not change an order\'s status has no archive buttons (and the server refuses the call)', async ({ page }) => {
  await openOrders(page, ACCOUNTS);
  await pick(page, '180686');
  await expect(bulk(page)).toBeVisible();
  await expect(bulk(page).locator('[data-obulk-arch]')).toHaveCount(0);
  const r = await page.evaluate(() => window.IBOrders.archive(['180686'], true));
  expect(r).toMatchObject({ ok: false, reason: 'forbidden' });
  expect(mock.orders.find((o) => o.id === 180686).archived_at).toBeFalsy();
});
