// SF-042 · كلمة «Dokan» على المنصتين: على `woo` الكلام بيقول Dokan (المصدر لسه هو)، وعلى `system` الدفتر بتاعنا
// والكلمة مابانش. المنصة من `settings.store.platform` — نفس اللي `mk_platform` بتقراه على السيرفر.
import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';

const ADMIN = 'admin.dev@ibtekr.local';
let mock = null;

test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  mock = null;
  void page;
});

async function signIn(page) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}

const word = (page, action) => page.evaluate((a) => window.IBBusy.labelOf('woo-sync', { action: a }), action);

test('on woo the busy words still say Dokan', async ({ page }) => {
  mock = await installSupabaseMock(page, {});
  await signIn(page);
  expect(await word(page, 'statement')).toContain('Dokan'); // ok — the source is still Dokan
  expect(await word(page, 'withdraw_create')).toContain('Dokan');
});

test('on system the busy words say «دفترنا» and never Dokan', async ({ page }) => {
  mock = await installSupabaseMock(page, {});
  mock.settings.push({ section: 'store', data: { platform: 'system' } }); // المنصة قبل الدخول: الصفحة بتقرا الإعدادات وقت الدخول
  await signIn(page);
  for (const a of ['statement', 'withdraw_create', 'accounts', 'push_vendor', 'withdraw_approve', 'probe_dokan']) {
    const w = await word(page, a);
    expect(w).not.toContain('Dokan'); // ok — our own book on system
  }
  expect(await word(page, 'statement')).toContain('دفترنا'); // the sentence still reads («من دفترنا»)
  expect(await word(page, 'accounts')).toContain('حساباتنا');
});
