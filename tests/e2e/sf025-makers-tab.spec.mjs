import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';

// SF-025 · the makers' features are the settings' answer (the «store» row), and the shell draws before that answer is read. So the
// answer before the row lands is «hidden»: nothing a member should not see is drawn and then taken away, and the row's arrival shows
// it for a store that has makers. Two places carry it: the sidebar's «المبتكرين» and the accounts page's «حسابات المبتكرين» tab.
const ADMIN = 'admin.dev@ibtekr.local';
const NAV = '[data-page="vendors"]';
let mock = null;
let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked settings row');
  pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => {
  if (!LIVE) expect(pageErrors).toEqual([]);
});

async function signIn(page) {
  await page.fill('#lg-id', ADMIN);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}

test('the makers’ features are out before the settings are read, and in when the store has makers', async ({ page }) => {
  mock.settings.push({ section: 'store', data: { platform: 'system', mode: 'multi' } });
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  // the shell is drawn and the settings are not read yet: neither the sidebar's makers' page nor the accounts page's makers' tab is there
  expect(await page.evaluate(() => window.IBSettings.loaded())).toBe(false);
  expect(await page.locator(NAV).count()).toBeGreaterThan(0);
  expect(await page.locator(NAV).first().evaluate((b) => b.hidden)).toBe(true);
  expect(await page.locator('#tab-vendors').count()).toBe(0);
  await signIn(page);
  // the row lands after the sign-in: «multi» means makers, and both come in with nothing clicked
  await page.waitForFunction(() => window.IBSettings.loaded() === true);
  expect(await page.evaluate(() => window.IBSettings.single())).toBe(false);
  await expect.poll(() => page.locator(NAV).first().evaluate((b) => b.hidden)).toBe(false);
  await page.evaluate(() => {
    location.hash = '#acc-overview';
  });
  await expect(page.locator('#tab-vendors')).toHaveCount(1);
  await expect(page.locator('#tab-vendors')).toBeVisible();
});

test('on a single-seller store neither ever appears', async ({ page }) => {
  mock.settings.push({ section: 'store', data: { platform: 'system', mode: 'single' } });
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  expect(await page.locator('#tab-vendors').count()).toBe(0);
  await signIn(page);
  await page.waitForFunction(() => window.IBSettings.loaded() === true);
  expect(await page.evaluate(() => window.IBSettings.single())).toBe(true);
  await page.waitForTimeout(300); // the redraw the settings' arrival caused has run
  expect(await page.locator(NAV).first().evaluate((b) => b.hidden)).toBe(true);
  await page.evaluate(() => {
    location.hash = '#acc-overview';
  });
  await expect(page.locator('#tab-acc-overview')).toBeVisible();
  expect(await page.locator('#tab-vendors').count()).toBe(0);
});
