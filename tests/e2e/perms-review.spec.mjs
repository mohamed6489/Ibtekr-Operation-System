import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The permissions review (Safwat 14 Dec — docs/superpowers/plans/2026-12-14-perms-review.md). Mock only: the order's «تعليق خدمة العملاء»
// needs orders.edit ≠ N and a line's comment orders.status = F (the server guards) — without them the box is read-only and says why,
// instead of letting the member type and then «مش من صلاحياتك»; the matrix names say what each permission really opens.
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
  const card = page.locator('#orders #list .card').first();
  await expect(card).toBeVisible();
  const b = card.locator('[data-tg]').first(); if ((await b.getAttribute('aria-label')) === 'فتح') await b.click();
}

test('decision 2 — no orders.edit: the CS comment box is read-only with its reason; the admin types in it', async ({ page }) => {
  await openOrders(page, 'accounts.dev@ibtekr.local'); // orders.view F · orders.status N · orders.edit N
  const note = page.locator('#orders [data-ne]').first();
  await expect(note).toHaveAttribute('readonly', '');
  await expect(note).toHaveAttribute('title', /تعليق خدمة العملاء والعنوان والعربون/);
  const line = page.locator('#orders [data-ce]').first();
  if (await line.count()) await expect(line).toHaveAttribute('readonly', '');
});

test('decision 2 — the admin\'s boxes stay writable', async ({ page }) => {
  await openOrders(page, 'admin.dev@ibtekr.local');
  const note = page.locator('#orders [data-ne]').first();
  await expect(note).not.toHaveAttribute('readonly', '');
  await expect(page.locator('#orders [data-perm-ro]')).toHaveCount(0);
});
