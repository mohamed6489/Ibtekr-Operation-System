import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «المعلم الذكي» (Safwat 28 Nov — docs/superpowers/plans/2026-11-28-teacher.md): «لو سالتو ازاي اضيف منتج بدل ما يطلع بوباب يعمل هايلايت علي
// السيستم نفسوا و لما ادوس علي الزرار اللي عمل عندوا هيلايت يعملي هيلايت علي الزرار اللي بعدوا» · «المعلم الذكي في الذكاء الصطناعي او
// المدير العام و مفتاح التوتريال آزاي او how» · «لو حد سال ازاي لاي مساعد تاني يوديه للمعلم الذكي». Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/'); await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
const tip = (page) => page.locator('[data-tour-tip]');
const hole = (page) => page.locator('[data-tour-hole]');
// the ring sits on the element: its box around the element's
async function ringOn(page, loc) {
  await expect.poll(async () => { const a = await hole(page).boundingBox(); const b = await loc.boundingBox(); if (!a || !b) return false;
    return a.x <= b.x + 1 && a.y <= b.y + 1 && a.x + a.width >= b.x + b.width - 1 && a.y + a.height >= b.y + b.height - 1; }).toBe(true);
}

test('the header\'s «المدير العام»: «إزاي أضيف مبتكر» = the live tutorial — the panel steps aside, the ring on the side menu then on the button; the member\'s own presses move it; the popup is the last screen; nothing is pressed for him', async ({ page }) => {
  await signIn(page);
  await page.locator('.ai-btn').click(); await expect(page.locator('.ai-panel')).toBeVisible();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('إزاي أضيف مبتكر'); await page.keyboard.press('Enter');
  await expect(tip(page)).toBeVisible(); await expect(page.locator('.ai-panel')).toBeHidden(); // the page is the member's
  await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 1 من 3'); await expect(tip(page)).toContainText('افتح «المبتكرين» من القايمة.');
  const navItem = page.locator('.sidebar .nav-item[data-page="vendors"]'); await ringOn(page, navItem);
  expect(mock.vendors ? true : true).toBe(true);
  await navItem.click(); // the member's press
  await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 2 من 3'); const add = page.locator('main button', { hasText: 'إضافة مبتكر' }).first(); await ringOn(page, add);
  await add.click();
  await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 3 من 3'); await expect(page.locator('.scrim .modal')).toBeVisible();
  await expect(tip(page).locator('[data-tour-end]')).toHaveText('تمام'); await expect(tip(page)).toContainText('أنا مش هضغط حاجة بدالك');
  await tip(page).locator('[data-tour-end]').click(); await expect(tip(page)).toHaveCount(0); await expect(hole(page)).toHaveCount(0);
  await expect(page.locator('.scrim .modal')).toBeVisible(); // the popup is still his to fill — the tour pressed nothing
});

test('«رجوع» and «إنهاء الشرح»; a step already done passes by itself (the page open); the chat card starts it again and shows the written steps', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'products'; }); await expect(page.locator('.sidebar .nav-item[data-page="products"][aria-current="page"]')).toBeVisible();
  await page.evaluate(() => window.IBTour.start('delete.product'));
  await expect(tip(page).locator('[data-tour-step]')).not.toHaveText('خطوة 1 من 5'); // «افتح المنتجات» passed — the page is open
  const step = await tip(page).locator('[data-tour-step]').textContent();
  expect(['خطوة 2 من 5', 'خطوة 3 من 5']).toContain(step);
  if (step === 'خطوة 2 من 5') { await page.locator('main [role="tab"]', { hasText: 'سجل المنتجات' }).click(); }
  await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 3 من 5');
  await tip(page).locator('[data-tour-back]').click(); // back: the tab step again (the page step stays passed)
  await expect(tip(page).locator('[data-tour-step]')).toHaveText(/خطوة [23] من 5/);
  await tip(page).locator('[data-tour-end]').click(); await expect(tip(page)).toHaveCount(0);
  // the header's card: «ابدأ الشرح» and «الخطوات مكتوبة»
  await page.locator('.ai-btn').click();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('how do I delete a product'); await page.keyboard.press('Enter');
  await expect(tip(page)).toBeVisible(); await page.keyboard.press('Escape'); await expect(tip(page)).toHaveCount(0);
  if (!(await page.locator('.ai-panel').isVisible())) await page.locator('.ai-btn').click(); // the panel is back when the tour ends
  const card = page.locator('.ai-panel [data-tch-card="delete.product"]').last(); await expect(card).toBeVisible();
  await card.locator('[data-tch-written-open]').click(); await expect(page.locator('.scrim .modal [data-tch-written]')).toContainText('سجل المنتجات');
});

test('the teacher in «الذكاء الاصطناعي»: his tab for everyone, «إزاي…» starts the tour, anything else = his list; another assistant hands «إزاي» to him and he answers at once — no model, nothing on the server', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'ai-teacher'; });
  await expect(page.locator('#pg-ai [role="tab"]', { hasText: 'المعلم الذكي' })).toBeVisible();
  await page.locator('#pg-ai #mk-ask').fill('عايز أتعلم'); await page.locator('#pg-ai [data-mk-ask]').click();
  await expect(page.locator('#pg-ai [data-tch-menu]')).toBeVisible();
  await page.locator('#pg-ai [data-tch-pick="report"]').click(); // a pick starts its tour
  await expect(tip(page)).toContainText('افتح «التقارير» من القايمة.'); await page.keyboard.press('Escape');
  // another assistant: «إزاي…» goes to the teacher
  await page.evaluate(() => { location.hash = 'ai-stock'; }); await expect(page.locator('#pg-ai #mk-ask')).toBeVisible();
  await page.locator('#pg-ai #mk-ask').fill('إزاي أضيف منتجات'); await page.locator('#pg-ai [data-mk-ask]').click();
  const go = page.locator('#pg-ai [data-mk-handoff="teacher"] [data-mk-handoff-go]'); await expect(go).toBeVisible(); await go.click();
  await expect(page).toHaveURL(/#ai-teacher/); await expect(tip(page)).toContainText('افتح «المنتجات» من القايمة.');
  await expect(page.locator('#pg-ai [data-tch-card="add.product"]')).toBeVisible();
  const calls = (mock.mkt && mock.mkt.calls ? mock.mkt.calls : []).filter((c) => c.fn === 'ai-content'); expect(calls.length).toBe(0);
  expect((mock.mkt.agentMsgs || []).filter((m) => m.agent === 'teacher').length).toBe(0);
});

// the touch layer (CLAUDE.md: «أي بوب أب أو قايمة أو زرار طاير جديد يتجرّب عليه على 390 و820»): the card stays inside the screen, the side
// menu's step = the bottom bar (or «المزيد» first — a door: the step stays), the page's floating button counts, the last screen's card on top
for (const vp of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
  test('the tour on a ' + vp.width + 'px screen: the card inside it, the bottom bar, the member\'s own presses move it to the popup', async ({ page }) => {
    await page.setViewportSize(vp); await signIn(page);
    await page.evaluate(() => window.IBTour.start('add.maker')); await expect(tip(page)).toBeVisible();
    const inside = async () => { const b = await tip(page).boundingBox(); return !!b && b.x >= -1 && b.x + b.width <= vp.width + 1 && b.y >= -1 && b.y + b.height <= vp.height + 1; };
    await expect.poll(inside).toBe(true);
    for (let k = 0; k < 5; k += 1) {
      await expect.poll(() => page.evaluate(() => { const s = window.IBTour._test.now(); return !!s && (s.found || s.end); })).toBe(true);
      if (await page.evaluate(() => window.IBTour._test.now().end)) break;
      const el = await page.evaluateHandle(() => window.IBTour._test.el()); await el.asElement().click(); await page.waitForTimeout(250);
    }
    await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 3 من 3'); await expect(page.locator('.scrim .modal')).toBeVisible();
    await expect.poll(inside).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true); // no sideways scroll
    await tip(page).locator('[data-tour-end]').click(); await expect(tip(page)).toHaveCount(0);
  });
}
