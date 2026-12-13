import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The makers' execution limits (Safwat 13 Dec — 0246, docs/superpowers/plans/2026-12-13-maker-exec.md): «قواعد التنفيذ» in the makers'
// settings (the switch off by default, 8 / 8, the warn and the way-back lines), each maker's own limits in «الاتفاق التجاري», his work in
// hand, and «رجّع المنتجات» from his file and from the way-back alert. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const V1 = 'a0000000-0000-4000-8000-000000000001'; // Art Craft
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(400); };
const exec = () => (((mock.settings || []).find((r) => r.section === 'makers') || {}).data || {}).exec;
const drawer = (page) => page.locator('.drawer[aria-label^="ملف المبتكر"]');
const section = (page, title) => drawer(page).locator('section.vsection').filter({ has: page.locator('.head h3', { hasText: title }) });
const info = (scope, page, label) => scope.locator('.info-row').filter({ has: page.locator('.lab', { hasText: label }) }).locator('.val');

test('settings › إعدادات المبتكرين › «قواعد التنفيذ»: the switch off by default, 8 / 8, the warn and the way back; each saved in «makers».exec', async ({ page }) => {
  await signIn(page);
  await go(page, 'settings-makers');
  const card = page.locator('#pg-settings .card.sec.exec-rules');
  await expect(card.locator('h2')).toHaveText('قواعد التنفيذ');
  const sw = card.getByRole('switch', { name: 'إيقاف مؤقت للمبتكر في حالة الوصول للحد الأقصى للتنفيذ' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(card.locator('#ex-orders')).toContainText('8 أوردر');
  await expect(card.locator('#ex-pieces')).toContainText('8 قطعة');
  await sw.click();
  await expect.poll(() => (exec() || {}).on).toBe(true);
  await card.locator('#ex-orders').click(); await page.locator('[role=listbox] [role=option]', { hasText: /^10 أوردر$/ }).first().click();
  await expect.poll(() => (exec() || {}).orders).toBe(10);
  await card.locator('#ex-back').click(); await page.locator('[role=listbox] [role=option]', { hasText: /^3 أوردر/ }).first().click();
  await expect.poll(() => (exec() || {}).back).toBe(3);
  expect(exec()).toMatchObject({ on: true, orders: 10, pieces: 8, warn: 2, back: 3 });
});

test('«الاتفاق التجاري»: the maker\'s limits (default, then his own), his work in hand; a paused maker → «رجّع المنتجات»', async ({ page }) => {
  mock.makerCounts = [{ vendor_id: V1, orders: 5, pieces: 9 }];
  mock.makerExec = [{ vendor_id: V1, paused_at: new Date().toISOString(), product_ids: [11, 12, 13], back_at: null, near_at: null, armed: true }];
  await signIn(page);
  await go(page, 'makers/' + V1);
  await expect(drawer(page)).toBeVisible();
  const terms = section(page, 'الاتفاق التجاري');
  await expect(info(terms, page, 'الحد الأقصى للتنفيذ')).toHaveText('8 أوردر · 8 قطعة (الافتراضي)');
  await expect(info(terms, page, 'قيد التنفيذ دلوقتي')).toContainText('5 أوردر · 9 قطعة');
  await expect(terms.locator('[data-exec-paused]')).toContainText('مقفولة — وصل للحد (3 منتج)');
  // his own limits from «تعديل»
  await terms.locator('[data-edit="terms"]').click();
  const m = page.locator('.modal[role=dialog]');
  await expect(m.locator('#g-exo')).toHaveAttribute('placeholder', '8');
  await m.locator('#g-exo').fill('0');
  await m.getByRole('button', { name: 'حفظ' }).click();
  await expect(m).toContainText('رقم من 1 لـ 999 أو فاضي');
  await m.locator('#g-exo').fill('4'); await m.locator('#g-exp').fill('12');
  await m.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.execLimits).toEqual([{ vendor: V1, orders: 4, pieces: 12 }]);
  await expect(info(section(page, 'الاتفاق التجاري'), page, 'الحد الأقصى للتنفيذ')).toHaveText('4 أوردر · 12 قطعة');
  // «رجّع المنتجات»
  await section(page, 'الاتفاق التجاري').locator('[data-exec-resume]').click();
  await expect.poll(() => mock.execResumes).toEqual([V1]);
  await expect(page.locator('#vendors .note')).toContainText('رجع 3 منتج منشور');
});

test('the way-back alert: «رجّع المنتجات» / «بعدين» in its popup', async ({ page }) => {
  mock.makerExec = [{ vendor_id: V1, paused_at: new Date().toISOString(), product_ids: [11, 12], back_at: new Date().toISOString(), near_at: null, armed: true }];
  await signIn(page);
  const ok = await page.evaluate((vid) => {
    const P = window.IBAlertPopup; if (!P || !P.open) return false;
    P.open({ id: 'x1', title: 'Art Craft', body: 'Art Craft · نزل تحت الحد — ترجّع منتجاته؟', entity: 'makers', entityId: 'mx:back:7', meta: { g: 'vendor', gid: vid, gname: 'Art Craft' } }, {});
    return true;
  }, V1);
  expect(ok).toBe(true);
  const pop = page.locator('.modal[role=dialog]');
  await expect(pop.locator('[data-ap-exec]')).toBeVisible();
  await expect(pop.locator('[data-ap-act="later"]')).toHaveText('بعدين');
  await pop.locator('[data-ap-act="exec-resume"]').click();
  await expect.poll(() => mock.execResumes).toEqual([V1]);
  await expect(pop).toHaveCount(0);
});
