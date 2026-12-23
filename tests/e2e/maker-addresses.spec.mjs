import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «عناوين المبتكر» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-maker-addresses.md; 0280): the maker's addresses in their own
// drawer card — add (here, or here + Bosta), register on Bosta later, edit (a Bosta one opens with Bosta's values and goes to Bosta),
// link a location already on Bosta, delete (Bosta too). Mock only: the writes it recorded (mock.addrWrites / addrCalls).
const ADMIN = 'admin.dev@ibtekr.local'; const VIEWER = 'accounts.dev@ibtekr.local'; // the accounts role: vendors.view, vendors.edit N
const V2 = 'a0000000-0000-4000-8000-000000000002'; // Antikiano
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  mock.bostaKey = true;
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function openMaker(page, email, id) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="vendors"]').click();
  await page.evaluate((h) => { location.hash = h; }, 'makers/' + id);
  await expect(drawer(page)).toBeVisible();
}
const drawer = (page) => page.locator('.drawer[aria-label^="ملف المبتكر"]');
const card = (page) => drawer(page).locator('section.vsection').filter({ has: page.locator('.head h3', { hasText: 'عناوين المبتكر' }) });
const modal = (page) => page.locator('.modal[role=dialog]').last();
async function pick(page, id, label) { await modal(page).locator('#' + id).click(); await page.locator('[role=listbox] [role=option]', { hasText: label }).click(); }
async function fillAddress(page, { name, address }) {
  await modal(page).locator('#name').fill(name);
  await pick(page, 'state', 'القاهرة');
  await pick(page, 'district', 'مدينة نصر');
  await modal(page).locator('#address').fill(address);
  await modal(page).locator('#floor').fill('2');
  await modal(page).locator('#landmark').fill('جنب البنك');
  await modal(page).locator('#first').fill('محمد'); await modal(page).locator('#last').fill('علي');
  await modal(page).locator('#phone').fill('01012345678');
}

test('the card replaces the contact address; add here + Bosta, add here only then «سجّل العنوان في بوسطة», edit a Bosta one, delete', async ({ page }) => {
  await openMaker(page, ADMIN, V2);
  const c = card(page);
  await expect(c).toBeVisible();
  await expect(c.locator('[data-ma-empty]')).toBeVisible();
  // 1) here + Bosta (the box is ticked by default)
  await c.locator('[data-ma-add]').click();
  await expect(modal(page)).toContainText('جهة الاتصال');
  // Safwat 22 Dec: the native tick is the system's green (html { accent-color }), never the browser's blue
  expect(await modal(page).locator('[data-ma-bosta] input').evaluate((e) => getComputedStyle(e).accentColor)).toBe('rgb(0, 86, 66)');
  await fillAddress(page, { name: 'أنتيكيانو 1', address: '12 شارع النصر الكبير' });
  await modal(page).getByRole('button', { name: 'احفظ وسجّله على بوسطة' }).click();
  await expect(c.locator('[data-ma-row]')).toHaveCount(1);
  await expect(c.locator('[data-ma-row]').first()).toContainText('على بوسطة');
  await expect(c.locator('[data-ma-row]').first()).toContainText('12 شارع النصر الكبير');
  expect(mock.addrCalls.map((x) => x.action).filter((a) => a !== 'vendor_address_locations')).toEqual(['vendor_address_bosta']);
  // 2) here only, then registered from the card
  await c.locator('[data-ma-add]').click();
  await fillAddress(page, { name: 'أنتيكيانو 2', address: '5 شارع عباس العقاد' });
  await modal(page).locator('[data-ma-bosta] input').uncheck();
  await modal(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  const second = c.locator('[data-ma-row]').filter({ hasText: 'أنتيكيانو 2' });
  await expect(second).toContainText('مش على بوسطة');
  expect(mock.addrCalls.filter((x) => x.action !== 'vendor_address_locations').length).toBe(1);
  await second.locator('[data-ma-to-bosta]').click();
  await expect(second).toContainText('على بوسطة');
  expect(mock.addrCalls.map((x) => x.action).filter((a) => a !== 'vendor_address_locations')).toEqual(['vendor_address_bosta', 'vendor_address_bosta']);
  // 3) edit a Bosta one: Bosta's own values in the popup, the save goes to Bosta (vendor_address_update)
  const first = c.locator('[data-ma-row]').filter({ hasText: 'أنتيكيانو 1' });
  await first.getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] [role=menuitem]', { hasText: 'تعديل' }).click();
  await expect(modal(page).locator('[data-ma-note]')).toContainText('اللي على بوسطة دلوقتي');
  await expect(modal(page).locator('#address')).toHaveValue('12 شارع النصر الكبير');
  await modal(page).locator('#address').fill('14 شارع النصر الكبير');
  await modal(page).getByRole('button', { name: 'احفظ على بوسطة' }).click();
  await expect(first).toContainText('14 شارع النصر الكبير');
  expect(mock.addrCalls.at(-1)).toMatchObject({ action: 'vendor_address_update', address: '14 شارع النصر الكبير', phone: '01012345678', landmark: 'جنب البنك' });
  // 4) delete: Bosta then the row
  await first.getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] [role=menuitem]', { hasText: 'حذف' }).click();
  await expect(modal(page)).toContainText('ومن بوسطة كمان');
  await modal(page).getByRole('button', { name: 'امسح' }).click();
  await expect(c.locator('[data-ma-row]')).toHaveCount(1);
  expect(mock.addrCalls.at(-1).action).toBe('vendor_address_delete');
  expect(mock.vendorAddresses.length).toBe(1);
});

// decision 10 (Safwat 21 Dec «خلي المحافظة تبان بالاسم»): the Dokan address's governorate by the site's own name, not its code; and
// «كمّله واحفظه كعنوان» opens with that governorate and the area matched by its name
test('the Dokan card shows the governorate by its name (woo_states), and «كمّله واحفظه كعنوان» starts from it', async ({ page }) => {
  const v = mock.vendors.find((x) => x.id === V2);
  v.address_parts = { street_1: '12 شارع النصر الكبير', street_2: '', city: 'مدينة نصر', state: 'EG-01', zip: '', country: 'EG' }; v.address = '12 شارع النصر الكبير، مدينة نصر، EG-01';
  await openMaker(page, ADMIN, V2);
  const dk = card(page).locator('[data-ma-dokan]');
  await expect(dk).toContainText('القاهرة');
  await expect(dk).not.toContainText('EG-01');
  await dk.locator('[data-ma-from-dokan]').click();
  await expect(modal(page)).toContainText('جهة الاتصال');
  await expect(modal(page).locator('#state')).toContainText('القاهرة');
  await expect(modal(page).locator('#district')).toContainText('مدينة نصر');
  await expect(modal(page).locator('#address')).toHaveValue('12 شارع النصر الكبير');
});

test('«اربط من بوسطة»: a location no maker has becomes his address; the viewer reads, never edits', async ({ page }) => {
  await openMaker(page, ADMIN, V2);
  await card(page).locator('[data-ma-link]').click();
  await pick(page, 'loc', 'Zaan');
  await modal(page).getByRole('button', { name: 'اربط' }).click();
  await expect(card(page).locator('[data-ma-row]')).toHaveCount(1);
  await expect(card(page).locator('[data-ma-row]')).toContainText('Zaan');
  await expect(card(page).locator('[data-ma-row]')).toContainText('على بوسطة');
  expect(mock.addrCalls.filter((x) => x.action !== 'vendor_address_locations').map((x) => [x.action, x.bosta_id])).toEqual([['vendor_address_link', 'ZAAN']]);
});

test('a member without vendors.edit sees the addresses without the buttons', async ({ page }) => {
  mock.vendorAddresses = [{ id: 'va-x', vendor_id: V2, name: 'أنتيكيانو 1', first_name: 'محمد', last_name: 'علي', phone: '01012345678', state: 'EG-01', state_name: 'القاهرة', district: 'dNasr', district_name: 'مدينة نصر', first_line: '12 شارع النصر الكبير', second_line: null, building: null, floor: null, apartment: null, is_store: true, bosta_id: 'WH9', created_at: new Date().toISOString() }];
  await openMaker(page, VIEWER, V2);
  await expect(card(page).locator('[data-ma-row]')).toContainText('12 شارع النصر الكبير');
  await expect(card(page).locator('[data-ma-store-tag]')).toBeVisible();
  await expect(card(page).locator('[data-ma-add]')).toHaveCount(0);
  await expect(card(page).locator('[data-ma-link]')).toHaveCount(0);
});

test('the pickup popup picks the maker\'s own Bosta address first («★ عنوانه»)', async ({ page }) => {
  mock.vendorAddresses = [{ id: 'va-z', vendor_id: V2, name: 'Zaan', first_name: 'أ', last_name: 'ب', phone: '01012345678', state: 'EG-01', state_name: 'القاهرة', district: 'dZ', district_name: 'النزهة', first_line: 'شارع النزهة الكبير', second_line: null, building: null, floor: null, apartment: null, is_store: true, bosta_id: 'ZAAN', created_at: new Date().toISOString() }];
  await openMaker(page, ADMIN, V2);
  await expect(card(page).locator('[data-ma-row]')).toHaveCount(1);
  await page.evaluate((id) => window.IBBosta.pickup({ vendorId: id, vendorName: 'Antikiano' }), V2);
  await expect(modal(page).locator('#location')).toContainText('★ عنوانه — Zaan');
});
