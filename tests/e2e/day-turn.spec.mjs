import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «دخلنا يوم جديد» (the owner 2 Dec — docs/superpowers/plans/2026-12-02-day-turn.md). Parts of the app keep the day the page was
// opened on (block 28's TODAY: a log's default «هذا الشهر», the date filters' presets), so a tab left open past Cairo's midnight
// goes on counting from yesterday until it is refreshed — how tests/e2e/settings.spec.mjs «the activity log on the server» failed
// when a CI run crossed that midnight. app/js/pages/day-turn.js: when Cairo's day turned under an open page, a small card under the
// top bar offers «اعمل رفريش» (and «بعدين», 30 minutes). Here the page's own clock (Playwright's) is put a minute or two before the
// midnight that began Cairo's today and moved over it — the laptop's lid closed and opened again (clock.fastForward).
const ADMIN = 'admin.dev@ibtekr.local';
const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
const cairoDay = (ms) => DAY.format(new Date(ms));
// the moment Cairo's day of `ms` began (the e2e clock runs on days 11–21 of a month: no change of the zone's clock inside them)
const midnight = (ms) => { const [h, m, s] = CLOCK.format(new Date(ms)).split(':').map(Number); return ms - ((h * 60 + m) * 60 + s) * 1000 - (ms % 1000); };
let mock = null; let pageErrors = [];
// the page opens `before` seconds ahead of that midnight — the last minutes of yesterday on its own clock, which then runs on.
// (The mock first, Playwright's clock after it: the mock moves the page's Date by the e2e clock's weeks — clock.mjs browserShift —
// and a clock installed before that move would be moved by it a second time.)
async function openBefore(page, before) {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  const turn = midnight(Date.now());
  await page.clock.install({ time: new Date(turn - before * 1000) });
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  return { turn, yesterday: cairoDay(turn - 1000), today: cairoDay(turn) };
}
async function signIn(page) {
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
// the day the page counts from, and where a log's default «هذا الشهر» ends (block 28's TODAY)
const days = (page) => page.evaluate(() => [window.IBDayTurn.opened(), window.IBReportBlocks.logRange('activity').to]);
test.beforeEach(() => { test.skip(LIVE, 'the page\'s clock is moved: the mocked Supabase only'); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

test('the day turns under the open app: the card under the top bar; «بعدين» puts it away for 30 minutes; «اعمل رفريش» reloads the page onto the new day', async ({ page }) => {
  const { yesterday, today } = await openBefore(page, 150); await signIn(page); // 23:57:30
  expect(yesterday).not.toBe(today); expect(await days(page)).toEqual([yesterday, yesterday]);
  const card = page.locator('[data-day-turn]');
  await page.clock.fastForward('01:00'); await expect(card).toHaveCount(0); // 23:58:30 — still the day the page opened on
  await page.clock.fastForward('02:00'); await expect(card).toBeVisible(); // 00:00:30
  await expect(card).toHaveAttribute('role', 'status'); await expect(card).toContainText('دخلنا يوم جديد');
  await expect(card).toContainText('اعمل رفريش عشان التواريخ والسجلات تبقى على النهارده');
  await expect(card.locator('[data-day-refresh]')).toHaveText('اعمل رفريش'); await expect(card.locator('[data-day-later]')).toHaveText('بعدين');
  expect(await days(page)).toEqual([yesterday, yesterday]); // what the card is for: the logs' default period still ends yesterday
  expect(await page.evaluate(() => document.activeElement === document.body || !document.activeElement.closest('[data-day-turn]'))).toBe(true); // it took no focus
  // under the top bar, in the screen's middle — inside the page's own column —, over the page and under a popup
  const topbar = page.locator('.topbar'); const [box, bar] = [await card.boundingBox(), await topbar.boundingBox()];
  expect(Math.round(box.y)).toBe(Math.round(bar.y + bar.height) + 8); expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThanOrEqual(1);
  expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width - 11);
  expect(await page.evaluate(() => { const z = (q) => Number(getComputedStyle(document.querySelector(q)).zIndex); const s = document.createElement('div'); s.className = 'scrim'; document.body.append(s); const scrim = z('.scrim'); s.remove(); return [z('[data-day-turn]') > z('.topbar'), z('[data-day-turn]') < scrim]; })).toEqual([true, true]);
  // a narrower window: the screen's middle would put the card over the side menu — it moves over, clear of it; and back
  await page.setViewportSize({ width: 1024, height: 720 });
  await expect.poll(async () => { const [b, t] = [await card.boundingBox(), await topbar.boundingBox()]; return b.x >= t.x + 11 && b.x + b.width <= t.x + t.width - 11 && b.x + b.width / 2 < 500; }).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(async () => { const b = await card.boundingBox(); return Math.abs(b.x + b.width / 2 - 640) <= 1; }).toBe(true);
  // «بعدين»
  await card.locator('[data-day-later]').click(); await expect(card).toHaveCount(0);
  await page.clock.fastForward('29:00'); await expect(card).toHaveCount(0);
  await page.clock.fastForward('02:00'); await expect(card).toBeVisible(); // 31 minutes after «بعدين»
  // «اعمل رفريش»: the same page again, the member still in — on today
  const loaded = page.waitForEvent('load');
  await card.locator('[data-day-refresh]').click(); await loaded;
  await expect(page.locator('#root')).toBeVisible(); await expect(page.locator('#login')).toBeHidden();
  expect(await days(page)).toEqual([today, today]);
  await page.clock.fastForward('01:00'); await expect(card).toHaveCount(0);
});

test('only over the signed-in app: midnight passes on the sign-in screen without a card; it comes with the app and goes with it', async ({ page }) => {
  const { yesterday } = await openBefore(page, 60);
  const card = page.locator('[data-day-turn]');
  await page.clock.fastForward('02:00'); await expect(page.locator('#login')).toBeVisible(); await expect(card).toHaveCount(0);
  await signIn(page); // the app's day is the one the page opened on
  await expect(card).toBeVisible(); expect(await days(page)).toEqual([yesterday, yesterday]);
  await page.evaluate(() => { document.getElementById('root').hidden = true; }); await expect(card).toHaveCount(0);
  await page.evaluate(() => { document.getElementById('root').hidden = false; }); await expect(card).toBeVisible();
});

// CI 2 Dec («the card on a tablet» failed in one of the commit's two runs — no card after the jump): the first-paint cover stays in
// the page 400 ms after it is told to go (loader.js bootDone); the member was in sooner than that, the look after the jump came with
// the cover still there, and the card waited for the next look, 30 s on. Here that order on purpose, whatever the machine's speed:
// the cover's removal is held until the test lets it go.
test('the first-paint cover still in the page when the look comes (a sign-in quicker than its fade): the card comes as the cover goes — not a look later', async ({ page }) => {
  await page.addInitScript(() => {
    const rm = Node.prototype.removeChild; let held = null;
    Node.prototype.removeChild = function (n) { if (n && n.id === 'ib-boot' && held !== false) { held = () => rm.call(this, n); return n; } return rm.call(this, n); };
    window.__coverOff = () => { const go = held; held = false; if (go) go(); return !!go; };
  });
  await openBefore(page, 30); await signIn(page);
  const card = page.locator('[data-day-turn]'); const covered = () => page.evaluate(() => !!document.getElementById('ib-boot'));
  await page.clock.fastForward('01:00'); // 00:00:30 — the look, and the cover's own timer (held)
  expect(await covered()).toBe(true); await expect(card).toHaveCount(0); // the app is in, the cover not yet out of the page: no card under it
  expect(await page.evaluate(() => window.__coverOff())).toBe(true); expect(await covered()).toBe(false);
  await expect(card).toBeVisible({ timeout: 2000 }); // with the cover's going, not at the next look
});

test('a page that does not cross midnight shows nothing — hours on, the same day', async ({ page }) => {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page);
  await page.clock.install({ time: new Date(midnight(Date.now()) + 60 * 1000) }); // 00:01 of Cairo's today
  await page.goto('/'); await signIn(page);
  await page.clock.fastForward('07:00:00'); // 07:01 — under the 8 hours of the idle sign-out
  await expect(page.locator('#root')).toBeVisible(); await expect(page.locator('[data-day-turn]')).toHaveCount(0);
});

// a phone and a tablet (the top bar is 56px there; css/mobile.css §44: on a phone the card takes the width, a finger's buttons)
for (const [name, size] of [['a phone', { width: 390, height: 844 }], ['a tablet', { width: 820, height: 1180 }]]) {
  test('the card on ' + name + ': inside the screen, under the top bar, two buttons a finger can press, the page no wider', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, locale: 'ar-EG', viewport: size, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await openBefore(page, 30); await signIn(page);
    await page.clock.fastForward('01:00');
    const card = page.locator('[data-day-turn]'); await expect(card).toBeVisible();
    const [box, bar] = [await card.boundingBox(), await page.locator('.topbar').boundingBox()];
    expect(bar.height).toBe(56); expect(Math.round(box.y)).toBe(64);
    expect(box.x).toBeGreaterThanOrEqual(bar.x + 11); expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width - 11); // the tablet's side rail is clear
    if (size.width < 768) expect(Math.round(box.width)).toBe(size.width - 24);
    for (const q of ['[data-day-refresh]', '[data-day-later]']) {
      const b = await card.locator(q).boundingBox();
      expect(b.height).toBeGreaterThanOrEqual(44); expect(b.x).toBeGreaterThanOrEqual(box.x); expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width); expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await card.locator('[data-day-later]').tap(); await expect(card).toHaveCount(0);
    await ctx.close();
  });
}
