import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md: «تخيّل» in the side menu — «لوحة التحكم» (the prototype panel, imagine-admin.html, inside —
// decision 21; its own tests in imagine-panel.spec.mjs), the settings (on / off, the link, who edits, the AI tool) and the anonymous
// counters; on 0291 / 0294's rules emulated in imagine-mock.mjs (imagineAdminRoute).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page, email) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const pg = (page) => page.locator('#pg-imagine');
const calls = (fn) => (mock.imagine.adminCalls || []).filter((c) => c[0] === fn).map((c) => c[1]);

test('the admin: the page in the side menu opens on «لوحة التحكم» — the prototype panel (imagine-admin.html) inside', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item', { hasText: 'تخيّل' }).click();
  await expect(page).toHaveURL(/#imagine-panel$/);
  const frame = pg(page).locator('iframe[data-ima-frame]');
  await expect(frame).toHaveAttribute('src', /imagine-admin\.html#admin-overview$/);
  await expect(page.frameLocator('iframe[data-ima-frame]').locator('.admin .side')).toBeVisible();
  await expect(pg(page).locator('[data-ima-panel-open]')).toHaveAttribute('href', 'imagine-admin.html');
  // the old tabs' links land on the panel
  await page.goto('/#imagine-looks');
  await expect(pg(page).locator('iframe[data-ima-frame]')).toBeVisible();
});

test('the settings: on / off, the link, who edits (the admin), the AI tool from the linked ones', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/#imagine-settings');
  await expect(pg(page).locator('.ima-link code')).toContainText('imagine.html');
  await expect(pg(page).locator('[data-ima-wa]')).toHaveAttribute('href', /wa\.me\/\?text=.*imagine\.html/);
  await pg(page).locator('#ima-on').click();
  await expect.poll(() => calls('imagine_settings_set').some((c) => c.p.on === false)).toBe(true);
  await expect(page.locator('#pg-imagine')).toContainText('صفحة تخيّل مقفولة للعملاء');
  // who edits: «العمليات» at «مدير» added
  await pg(page).locator('[data-ima-ed="ops:manager"]').click();
  await expect.poll(() => calls('imagine_editors_set').length).toBe(1);
  expect(calls('imagine_editors_set')[0].p_access).toEqual({ designer: ['manager', 'employee'], ops: ['manager'] });
  await expect(pg(page).locator('[data-ima-ed-reset]')).toBeVisible();
  // the AI tool
  await pg(page).locator('#ima-ai-tool').selectOption('higgsfield').catch(async () => { await pg(page).locator('#ima-ai-tool').click(); await page.getByRole('option', { name: /Higgsfield/ }).click(); });
  await expect.poll(() => (calls('imagine_settings_set').pop() || { p: {} }).p.ai && calls('imagine_settings_set').slice(-1)[0].p.ai.tool).toBe('higgsfield');
});

test('the counters: the opens, the most picked room and style, the looks opened — no person anywhere', async ({ page }) => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  mock.imagine.stats = [{ day, kind: 'open', key: '', n: 12 }, { day, kind: 'room', key: 'living', n: 7 }, { day, kind: 'room', key: 'bedroom', n: 2 }, { day, kind: 'style', key: 'boho', n: 5 },
    { day, kind: 'look', key: '0e0a0000-0000-4000-8000-000000000001'.replace(/-/g, ''), n: 3 }];
  await signIn(page, ADMIN);
  await page.goto('/#imagine-stats');
  await expect(pg(page).locator('.cards')).toContainText('12');
  await expect(pg(page).locator('.cards')).toContainText('غرفة معيشة (7)');
  await expect(pg(page).locator('.cards')).toContainText('بوهيمي (5)');
  await expect(pg(page)).toContainText('صالة بوهو دافية');
});

test('who sees the page: «العمليات» is out of the menu by default; in it once the admin adds it — the editors list read only', async ({ page }) => {
  await signIn(page, OPS);
  await expect(page.locator('.sidebar .nav-item', { hasText: 'لوحة التحكم' })).toBeVisible();
  await expect(page.locator('.sidebar .nav-item[data-page="imagine"]')).toBeHidden();
  mock.imagine.editors = { ops: ['manager', 'employee'] };
  await page.reload(); await expect(page.locator('#root')).toBeVisible();
  await expect(page.locator('.sidebar .nav-item[data-page="imagine"]')).toBeVisible();
  await page.goto('/#imagine-settings');
  await expect(pg(page).locator('[data-ima-ed]')).toHaveCount(0);
  await expect(pg(page)).toContainText('القايمة دي الأدمن بس اللي بيغيّرها');
});

for (const w of [390, 768, 1280, 1440]) {
  test('no overflow at ' + w + 'px — the panel tab and the settings', async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await signIn(page, ADMIN);
    await page.goto('/#imagine-panel');
    await expect(page.frameLocator('iframe[data-ima-frame]').locator('.admin .side')).toBeVisible();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await over()).toBeLessThanOrEqual(1);
    await page.goto('/#imagine-settings');
    await expect(pg(page).locator('.ima-link code')).toBeVisible();
    expect(await over()).toBeLessThanOrEqual(1);
  });
}
