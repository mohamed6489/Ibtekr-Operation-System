import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md decision 21: the team's panel = the prototype's admin (app/imagine-admin.html) on the
// system's session — the looks and settings from the server, every edit written back through IBImagineData (imagineAdminRoute).
const ADMIN = 'admin.dev@ibtekr.local';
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
const calls = (fn) => (mock.imagine.adminCalls || []).filter((c) => c[0] === fn).map((c) => c[1]);

test('the panel: the prototype admin on the server — overview, library, hide a look, the discount', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/imagine-admin.html');
  await expect(page).toHaveURL(/#admin-overview$/);
  await expect(page.locator('.admin .side')).toBeVisible();
  await expect(page.locator('.kpis .kpi').first()).toContainText('٤'); // the four published (Arabic digits)
  await page.locator('.admin .side a[href="#admin-library"]').click();
  const rows = page.locator('table.lib tbody tr');
  await expect(rows).toHaveCount(5);
  // hide the first look from ⋮ → saved on the server as «hidden»
  await rows.first().locator('[data-menu]').click();
  await page.locator('.menu [data-act=toggle]').click();
  await expect.poll(() => calls('imagine_look_save').length).toBe(1);
  expect(calls('imagine_look_save')[0].p.status).toBe('hidden');
  // decision 16 «إعدادات الخصم»: fixed values on the cart → settings «sell».tiers, then the site's coupons brought up to date
  await page.locator('.admin .side a[href="#admin-discounts"]').click();
  await expect(page.locator('.disc-row')).toHaveCount(3);
  await expect(page.locator('.disc-code code').first()).toHaveText('takhayal-10000');
  await page.fill('#dpct-0', '6');
  await page.fill('#dmin-1', '5000'); // smaller than the row before → refused on the page
  await expect(page.locator('.disc-err')).toBeVisible();
  await expect(page.locator('#discSave')).toBeDisabled();
  await page.fill('#dmin-1', '25000');
  await page.locator('#discAdd').click();
  await expect(page.locator('.disc-row')).toHaveCount(4);
  await page.locator('#discSave').click();
  await expect.poll(() => calls('imagine_settings_set').map((b) => b.p).filter((p) => p.sell).length).toBeGreaterThan(0);
  const set = calls('imagine_settings_set').map((b) => b.p).find((p) => p.sell);
  expect(set.sell.tiers.map((t) => [t.min, t.pct])).toEqual([[10000, 6], [25000, 8], [40000, 12], [80000, 15]]);
  await expect.poll(() => mock.imagine.couponCalls || 0).toBeGreaterThan(0);
  await expect(page.locator('.admin')).toContainText('اتحدّثت');
});

test('the panel: a member who does not edit «تخيّل» sees the refusal, not the panel', async ({ page }) => {
  await signIn(page, 'ops.dev@ibtekr.local');
  mock.imagine.editors = {};
  await page.goto('/imagine-admin.html');
  await expect(page.locator('#app')).toContainText('مش من صلاحياتك');
  await expect(page.locator('.admin')).toHaveCount(0);
});

for (const w of [390, 820]) {
  test(`the panel on ${w}px: no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 860 });
    await signIn(page, ADMIN);
    await page.goto('/imagine-admin.html#admin-library');
    await expect(page.locator('table.lib tbody tr').first()).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over).toBeLessThanOrEqual(1);
    // «إعدادات الخصم» (decision 16): no sideways scroll, inputs of 40px+, the delete button a 44px tap
    await page.goto('/imagine-admin.html#admin-discounts');
    await expect(page.locator('.disc-row')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    const del = await page.locator('.disc-del').first().boundingBox();
    expect(Math.min(del.width, del.height)).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: `test-results/disc-${w}.png`, fullPage: true });
  });
}

test('the panel: edit a look (title, a dot) and a new look with its picture → written to the server', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/imagine-admin.html#admin-edit-0e0a0000-0000-4000-8000-000000000001');
  await page.fill('#dtAr', 'صالة بوهو جديدة');
  await page.locator('#saveDraft').click();
  await expect.poll(() => calls('imagine_look_save').length).toBe(1);
  const p = calls('imagine_look_save')[0].p;
  expect(p.title).toBe('صالة بوهو جديدة');
  expect(p.id).toBe('0e0a0000-0000-4000-8000-000000000001');
  expect(p.items.find((x) => x.id === 173671)).toMatchObject({ x: 48, y: 62, qty: 1 });
  await expect(page).toHaveURL(/#admin-library$/);
  // a new look: two pieces, an uploaded picture → upload to the bucket, then a save without an id
  await page.goto('/imagine-admin.html#admin-new-room');
  await page.fill('#dtAr', 'لوك جديد');
  await page.locator('#openPicker').click();
  await page.locator('[data-pk="170494"]').first().click();
  await page.locator('[data-pk="132414"]').first().click();
  await page.locator('[data-close]').first().click();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.locator('#upImg').setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: png });
  await page.locator('#saveDraft').click();
  await expect.poll(() => calls('imagine_look_save').length).toBe(2);
  const n = calls('imagine_look_save')[1].p;
  expect(n.id).toBeNull(); expect(n.title).toBe('لوك جديد'); expect(n.items.map((x) => x.id).sort()).toEqual([132414, 170494]);
  expect(n.image_path).toMatch(/^looks\//);
  expect((mock.imagine.adminCalls || []).some((c) => c[0] === 'upload')).toBe(true);
});
