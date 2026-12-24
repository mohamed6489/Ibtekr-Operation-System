import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md: «تخيّل» in the side menu — «لوحة التحكم» (the panel, imagine-admin.html, in a frame that
// stays while it is open — decision 35; its own tests in imagine-panel.spec.mjs), «التشغيل والصلاحيات» (on / off, who edits) and the
// anonymous counters; on the rules of 0291 / 0294 / 0306 emulated in imagine-mock.mjs (imagineAdminRoute).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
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

const inner = (page) => page.frameLocator('iframe[data-ima-frame]');

test('the admin: the page in the side menu opens on «لوحة التحكم» — the panel with its four places in a frame', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item', { hasText: 'تخيّل' }).click();
  await expect(page).toHaveURL(/#imagine-panel$/);
  const frame = pg(page).locator('iframe[data-ima-frame]');
  await expect(frame).toHaveAttribute('src', /imagine-admin\.html#admin-overview$/);
  await expect(inner(page).locator('.ptabs a')).toHaveText([/نظرة عامة/, /التصميمات/, /الزراير/, /الإعدادات/]);
  await expect(pg(page).locator('[data-ima-panel-open]')).toHaveAttribute('href', 'imagine-admin.html');
  // the old tabs' links land on the panel
  await page.goto('/#imagine-looks');
  await expect(pg(page).locator('iframe[data-ima-frame]')).toBeVisible();
});

test('the panel stays as it is while the system reads the team again; another tab and back opens it where it was; work not saved asks first', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/#imagine-panel');
  await inner(page).locator('.ptabs a', { hasText: 'الزراير' }).click();
  await expect(inner(page).locator('#bp-on')).toBeVisible();
  // a live signal (the team, the page's own access): the frame is the same one, on the same page
  await page.evaluate(() => { document.querySelector('[data-ima-frame]').contentWindow.__same = 1; document.dispatchEvent(new CustomEvent('ib:directory')); document.dispatchEvent(new CustomEvent('ib:imagine')); });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => { const w = document.querySelector('[data-ima-frame]').contentWindow; return [w.__same, w.location.hash]; })).toEqual([1, '#admin-buttons']);
  // the counters and back: the same place
  await pg(page).getByRole('tab', { name: 'الإحصائيات' }).click();
  await expect(pg(page).locator('.cards').first()).toBeVisible();
  await pg(page).getByRole('tab', { name: 'لوحة التحكم' }).click();
  await expect(inner(page).locator('#bp-on')).toBeVisible();
  // a change not saved: leaving asks — «ارجع للوحة» stays with the change, «اخرج من غير حفظ» goes
  await inner(page).locator('#bp-piece-text-ar').fill('شوفها في بيتك');
  await pg(page).getByRole('tab', { name: 'الإحصائيات' }).click();
  await expect(page.locator('.modal')).toContainText('فيه تغييرات لسه ماتحفظتش في لوحة التحكم');
  await page.locator('.modal').getByRole('button', { name: 'ارجع للوحة' }).click();
  await expect(inner(page).locator('#bp-piece-text-ar')).toHaveValue('شوفها في بيتك');
  await page.locator('.sidebar .nav-item[data-page="orders"]').click(); // another page of the system: the same question
  await page.locator('.modal').getByRole('button', { name: 'اخرج من غير حفظ' }).click();
  await expect(page).toHaveURL(/#orders/);
  // the side menu opens the page on its first view
  await page.locator('.sidebar .nav-item[data-page="imagine"]').click();
  await expect(inner(page).locator('.ptabs a[aria-current="page"]')).toContainText('نظرة عامة');
});

test('«التشغيل والصلاحيات»: the page on / off, who edits (the admin); the rest is the panel\'s — its settings one press away', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/#imagine-settings');
  await expect(pg(page).getByRole('tab', { selected: true })).toHaveText('التشغيل والصلاحيات');
  await pg(page).locator('#ima-on').click();
  await expect.poll(() => calls('imagine_settings_set').some((c) => c.p.on === false)).toBe(true);
  await expect(pg(page)).toContainText('مقفولة: اللي يفتح اللينك بيشوف «تخيّل جاي قريب»'); // the switch says it here; the other tabs have a line above them
  await expect(pg(page).locator('[data-ima-off]')).toBeEmpty();
  // who edits: «العمليات» at «مدير» added
  await pg(page).locator('[data-ima-ed="ops:manager"]').click();
  await expect.poll(() => calls('imagine_editors_set').length).toBe(1);
  expect(calls('imagine_editors_set')[0].p_access).toEqual({ designer: ['manager', 'employee'], ops: ['manager'] });
  await expect(pg(page).locator('[data-ima-ed-reset]')).toBeVisible();
  // the link, the tool and its cost, the discount: in the panel's settings
  await pg(page).locator('[data-ima-rest]').click();
  await expect(inner(page).locator('.ptabs a[aria-current="page"]')).toContainText('الإعدادات');
  await expect(pg(page).locator('[data-ima-off]')).toContainText('صفحة تخيّل مقفولة للعملاء دلوقتي');
  // a link of the panel to a page of the system: the system goes there itself — nothing is loaded again
  await page.evaluate(() => { window.__same = 1; });
  await inner(page).locator('a[target="_top"][href="index.html#imagine-settings"]').first().click();
  await expect(pg(page).locator('#ima-on')).toBeVisible(); expect(await page.evaluate(() => window.__same)).toBe(1);
});

test('the counters: the opens, the most picked room and style, the designs opened, the two popups — no person anywhere', async ({ page }) => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  mock.imagine.stats = [{ day, kind: 'open', key: '', n: 12 }, { day, kind: 'room', key: 'living', n: 7 }, { day, kind: 'room', key: 'bedroom', n: 2 }, { day, kind: 'style', key: 'boho', n: 5 },
    { day, kind: 'look', key: '0e0a0000-0000-4000-8000-000000000001'.replace(/-/g, ''), n: 3 }, { day, kind: 'studio', key: '', n: 41 }, { day, kind: 'try', key: '', n: 4 }, { day, kind: 'try', key: '101', n: 22 },
    { day, kind: 'made', key: '', n: 19 }, { day, kind: 'cart', key: '0e0a000000004000800000000000001', n: 3 }, { day, kind: 'cart_room', key: '', n: 5 }, { day, kind: 'cart_piece', key: '', n: 6 }];
  await signIn(page, ADMIN);
  await page.goto('/#imagine-stats');
  const cards = pg(page).locator('.cards');
  await expect(cards.first()).toContainText('12'); await expect(cards.first()).toContainText('غرفة معيشة (7)'); await expect(cards.first()).toContainText('بوهيمي (5)');
  await expect(cards.nth(1)).toHaveText(/فتحوا «ابني أوضتك»\s*41.*فتحوا «جرّب منتجك»\s*26.*صور اتعملت للعملاء\s*19.*ضافوا للعربة\s*14/s);
  await expect(pg(page)).toContainText('صالة بوهو دافية');
  await expect(pg(page).locator('.card', { hasText: 'القطع اللي اتجرّبت' }).locator('tbody tr')).toHaveCount(1);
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
    await expect(page.frameLocator('iframe[data-ima-frame]').locator('.admin .ptop')).toBeVisible();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await over()).toBeLessThanOrEqual(1);
    await page.goto('/#imagine-settings');
    await expect(pg(page).locator('[data-ima-rest]')).toBeVisible();
    expect(await over()).toBeLessThanOrEqual(1);
  });
}
