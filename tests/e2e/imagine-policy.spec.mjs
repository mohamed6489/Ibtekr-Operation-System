import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { SHOP_OPEN } from './imagine-mock.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md: the two «تخيّل» pages of ours under the site's own policy (app/.htaccess — `npm run serve`
// does not read it, so it is put on the pages here). What it stops shows nowhere else: fetch() of a picture held as data (connect-src) is
// refused, so «نزّل الصورة» and a design's picture brought by the team worked in every test and would have failed on the site.
const CSP = /Header always set Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('../../app/.htaccess', import.meta.url), 'utf8'))[1];
let mock = null; let pageErrors = []; let refused = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; refused = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => { if (/Refused to|Content Security Policy/i.test(m.text())) refused.push(m.text()); });
  mock = await installSupabaseMock(page, {});
  await page.route((url) => url.port === '4173' && /(^\/|\.html)$/.test(url.pathname), async (route) => { const res = await route.fetch(); await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const picture = async (page) => ({ name: 'room.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#D9CBB3'; g.fillRect(0, 0, 1600, 1200); g.fillStyle = '#A9825A'; g.fillRect(0, 840, 1600, 360); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }), 'base64') });
// the policy is in force: the very thing it stops
const inForce = async (page) => { expect(refused).toEqual([]); expect(await page.evaluate(() => fetch('data:image/png;base64,iVBORw0KGgo=').then(() => 'read', () => 'refused'))).toBe('refused'); await expect.poll(() => refused.length).toBeGreaterThan(0); };

test('the customer\'s page: a piece in the shopper\'s own photo, the picture downloaded and shared, the cart — nothing refused', async ({ page }) => {
  mock.imagine.cfg = Object.assign({}, mock.imagine.cfg, SHOP_OPEN);
  await page.addInitScript(() => { window.__shared = null; Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true }); Object.defineProperty(navigator, 'share', { value: async (d) => { window.__shared = d.files.map((f) => [f.name, f.type, f.size]); }, configurable: true }); });
  await page.goto('/imagine.html#imagine-piece'); await page.locator('[data-sp-pid="173671"]').click();
  await page.locator('[data-sp-photo]').first().setInputFiles(await picture(page)); await expect(page.locator('.v-place #spPiece')).toBeVisible();
  await page.locator('#spNext').click(); await expect(page.locator('#spBa input')).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#spDown').click()]);
  expect(file.suggestedFilename()).toMatch(/^imagine-ibtekr\.(png|jpg|webp)$/); expect(readFileSync(await file.path()).length).toBeGreaterThan(60);
  await page.locator('#spShareIt').click(); await expect.poll(() => page.evaluate(() => window.__shared && window.__shared.map(([n, t, size]) => [n, t, size > 60]))).toEqual([['imagine-ibtekr.png', 'image/png', true]]);
  await page.locator('[data-sp-add]').click(); await expect(page.locator('.v-added')).toBeVisible();
  await inForce(page);
});

test('the panel: a design\'s own picture is kept, a picture of the first page too, and every page of it opens — nothing refused', async ({ page }) => {
  await page.goto('/'); await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.goto('/imagine-admin.html#admin-new-room'); await expect(page.locator('#ed')).toBeVisible();
  await page.locator('[data-ed-room="living"]').click(); await page.locator('#edFoot [data-ed-step="2"]').click(); await page.locator('[data-pk="173671"]').click(); await page.locator('#edFoot [data-ed-step="3"]').click();
  await page.locator('#upImg').setInputFiles(await picture(page)); await expect(page.locator('#scImg')).toBeVisible();
  await expect.poll(() => mock.imagine.looks.filter((l) => /^looks\/[0-9a-f-]{36}-l\.(webp|jpg)$/.test(l.image_path || '')).length).toBe(1);
  // the first page's own picture, and the customer's page in its frame beside it (the same policy there)
  await page.goto('/imagine-admin.html#admin-home'); await page.locator('[data-hs-open="rooms"]').first().click(); await page.locator('#hs-rooms-items-living-img').click(); await page.locator('#hsFile').setInputFiles(await picture(page));
  await expect(page.frameLocator('#hsFrame').locator('.room[href="#room-living"] img')).toHaveAttribute('src', /home\/[0-9a-f-]+-s\.(webp|jpg)/); await page.locator('#hs-save').click(); await expect.poll(() => (mock.imagine.cfg.home || {}).rooms).toBeTruthy();
  const seen = new Set(['admin-home']); await page.goto('/imagine-admin.html#admin-overview');
  for (const next of ['admin-library', 'admin-buttons', 'admin-settings']) { await page.goto('/imagine-admin.html#' + next); await expect(page.locator('.ptabs [aria-current="page"]')).toHaveAttribute('href', '#' + next); seen.add(next); }
  for (const tab of await page.locator('main a[href^="#admin-"]').evaluateAll((a) => [...new Set(a.map((x) => x.getAttribute('href').slice(1)))])) {
    await page.goto('/imagine-admin.html#' + tab); await expect(page.locator('.stabs [aria-current="page"]')).toHaveCount(1); await expect(page.locator('main h1, main h2').first()).toBeVisible(); seen.add(tab);
    for (const sub of await page.locator('.subs a').evaluateAll((a) => a.map((x) => x.getAttribute('href').slice(1)))) { await page.goto('/imagine-admin.html#' + sub); await expect(page.locator('.subs [aria-current="page"]')).toHaveAttribute('href', '#' + sub); seen.add(sub); }
  }
  expect([...seen].sort()).toEqual(['admin-ai', 'admin-buttons', 'admin-commerce', 'admin-discounts', 'admin-home', 'admin-library', 'admin-links', 'admin-mapping', 'admin-palettes', 'admin-questions', 'admin-rules', 'admin-settings']);
  await inForce(page);
});
