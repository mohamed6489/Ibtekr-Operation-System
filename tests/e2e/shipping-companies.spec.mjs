import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// the shipping plan task 2 (Safwat 7 Dec — «جوه الربط بالمنصات»; 0237): «الإعدادات › الربط بالمنصات › شركات الشحن» — Bosta built in
// (API, its delete locked), «+ شركة شحن» adds one by hand, ⋮ «تعديل» changes it, the switch stops it, «حذف» removes one that never
// shipped and a company with shipments says to stop it instead; and «مراحل الشحن» in «القوائم والحالات». Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
async function start(page, opts = {}) {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, opts);
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-integrations'; });
  await page.locator('#pg-settings [role=tab]', { hasText: 'شركات الشحن' }).click();
  await expect(page.locator('[data-shipco-tab]')).toBeVisible();
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const card = (page, id) => page.locator('[data-shipco="' + id + '"]');
const menu = async (page, id, item) => { await card(page, id).getByRole('button', { name: 'إجراءات' }).click(); return page.getByRole('menuitem', { name: item }); };

test('Bosta is built in: API, its tracking link and account, «حذف» locked with its reason', async ({ page }) => {
  await start(page);
  const b = card(page, 'bosta');
  await expect(b.locator('[data-shipco-name]')).toHaveText('بوسطة');
  await expect(b).toContainText('API'); await expect(b.locator('[data-shipco-account]')).toHaveText('حساب بوسطة');
  await expect(b.locator('[data-shipco-link]')).toHaveAttribute('href', 'https://bosta.co/tracking-shipments?shipment-number=123456');
  await expect(page.locator('#pg-settings [role=tab]', { hasText: 'شركات الشحن' })).toContainText('1');
  const del = await menu(page, 'bosta', 'حذف');
  await expect(del).toHaveAttribute('aria-disabled', 'true');
  await del.click({ force: true });
  expect(mock.ship.rows.map((r) => r.id)).toEqual(['bosta']); // nothing deleted
});

test('«+ شركة شحن» adds one by hand; ⋮ «تعديل» renames it; the switch stops it; «حذف» removes it', async ({ page }) => {
  await start(page);
  await page.locator('[data-shipco-add]').click();
  const m = page.locator('.modal').last();
  await m.locator('#name').fill('مندوب تجربة');
  await m.locator('#trackUrl').fill('http://bad.example/{tracking}');
  await m.getByRole('button', { name: 'إضافة', exact: true }).click();
  await expect(m).toContainText('لينك التتبع لازم يبدأ بـ https://');
  await m.locator('#name').fill('بوسطة'); await m.locator('#trackUrl').fill('https://track.example/t/{tracking}'); // a name taken
  await m.getByRole('button', { name: 'إضافة', exact: true }).click();
  await expect(m).toContainText('فيه شركة شحن بالاسم ده');
  await m.locator('#name').fill('مندوب تجربة');
  await m.getByRole('button', { name: 'إضافة', exact: true }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  const added = mock.ship.rows.find((r) => r.name === 'مندوب تجربة');
  expect(added).toMatchObject({ kind: 'manual', track_url: 'https://track.example/t/{tracking}', account: 'حساب البنك', active: true });
  const c = card(page, added.id);
  await expect(c).toContainText('يدوي'); await expect(c.locator('[data-shipco-link]')).toHaveAttribute('href', 'https://track.example/t/123456');
  // ⋮ «تعديل»
  await (await menu(page, added.id, 'تعديل')).click();
  const e = page.locator('.modal').last(); await e.locator('#name').fill('مندوب ابتكر تجربة');
  await e.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(c.locator('[data-shipco-name]')).toHaveText('مندوب ابتكر تجربة');
  expect(added.kind).toBe('manual');
  // the switch: stopped
  await c.locator('.switch, [role=switch]').first().click();
  await expect(c).toContainText('موقوفة'); expect(added.active).toBe(false);
  // «حذف»
  await (await menu(page, added.id, 'حذف')).click();
  await page.locator('.modal').last().getByRole('button', { name: 'حذف', exact: true }).click();
  await expect(c).toHaveCount(0); expect(mock.ship.rows.map((r) => r.id)).toEqual(['bosta']);
});

test('a company with shipments is never deleted — the page says to stop it instead', async ({ page }) => {
  await start(page, { shippingCompanies: [{ id: 'bosta', name: 'بوسطة', kind: 'api', track_url: null, account: 'حساب بوسطة', active: true, builtin: true, sort: 0 },
    { id: 'c1', name: 'أوبر تجربة', kind: 'manual', track_url: null, account: 'أوبريشن', active: true, builtin: false, sort: 1 }], shippingInUse: ['c1'] });
  await (await menu(page, 'c1', 'حذف')).click();
  await page.locator('.modal').last().getByRole('button', { name: 'حذف', exact: true }).click();
  await expect(page.locator('.toast.show')).toContainText('وقّفها بدل ما تمسحها');
  await expect(card(page, 'c1')).toBeVisible();
});

test('«مراحل الشحن» in «القوائم والحالات › الأوردرات»: the 11 stages with their default names', async ({ page }) => {
  await start(page);
  await page.evaluate(() => { location.hash = 'settings-lists'; });
  await page.locator('[data-list-tab]', { hasText: 'مراحل الشحن' }).click();
  const box = page.locator('[data-lists]');
  for (const w of ['لسه مفيش بيك أب', 'مستني المندوب', 'في الطريق', 'خرجت للتوصيل', 'اتسلّمت للعميل', 'رجعتلنا', 'اتلغت']) await expect(box).toContainText(w);
});

// 0266 (Safwat 15 Dec — ship-money-pickup decisions 4 and 5): Bosta's card — «نظام التحويل» weekly / daily saved on its own in settings
// «bosta».cashout, and the opening transfer of the whole balance while no transfer is recorded (once)
test('Bosta\'s card: «نظام التحويل» weekly → daily saves settings «bosta».cashout; the opening transfer once, then gone', async ({ page }) => {
  await start(page, { bostaBalance: 8008.77 });
  const b = card(page, 'bosta');
  await expect(b.locator('[data-bosta-cash="weekly"]')).toBeVisible();
  await b.locator('#bosta-cashout-mode').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'يومي' }).click();
  await expect(b.locator('[data-bosta-cash="daily"]')).toBeVisible();
  await expect.poll(() => (mock.settings || []).find((r) => r.section === 'bosta')?.data?.cashout).toBe('daily');
  await b.locator('[data-bosta-open]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'حوّل', exact: true }).click();
  await expect.poll(() => mock.ship.cash.length).toBe(1);
  expect(mock.ship.cash[0]).toMatchObject({ amount: 8008.77, account: 'حساب البنك', opening: true });
  await expect(b.locator('[data-bosta-open]')).toHaveCount(0);
});
