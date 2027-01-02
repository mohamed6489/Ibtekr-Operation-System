import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The header assistant's tabs (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-ai-tabs.md): «المدير العام» for everyone, then the
// smart assistants the member may use (the same list as «الذكاء الاصطناعي» — by his role and level, every one for the admin; the teacher for
// everyone); an assistant's tab is its own chat inside the popup over the page; the popup opens on the last assistant talked to (here or on
// the page — user_prefs «ai.last»); «كبّر بالعرض» is the page's layout; the manager hands a task to the assistant in charge inside the popup.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  mock.st.vault.anthropic = JSON.stringify({ key: 'sk-ant-' + 'a'.repeat(40) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, id, hash = 'orders') {
  await page.goto('/');
  await page.fill('#lg-id', id); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((x) => { location.hash = x; }, hash);
}
const panel = (page) => page.locator('.ai-panel');
const tabs = (page) => panel(page).locator('[data-ai-tab]');
const tab = (page, name) => panel(page).getByRole('tab', { name, exact: true });
const host = (page) => panel(page).locator('[data-ai-host]');
const openAi = async (page) => { await page.getByRole('button', { name: 'مساعد AI' }).click(); await expect(panel(page)).toBeVisible(); };
const lastPref = () => (mock.prefs.find((p) => p.user_id === ADMIN_ID && p.key === 'ai.last') || {}).data;

test('the tabs: «المدير العام» first, then the assistants as «الذكاء الاصطناعي» lists them for the member — every one for the admin; an employee sees what his role is opened to, and the teacher', async ({ page }) => {
  await signIn(page, ADMIN, 'ai');
  await expect(page.locator('#pg-ai [role=tab]').first()).toBeVisible();
  const pageTabs = await page.locator('#pg-ai [role=tab]').allInnerTexts();
  expect(pageTabs.length).toBeGreaterThan(4);
  await page.evaluate(() => { location.hash = 'orders'; });
  await openAi(page);
  await expect(panel(page).locator('[role=tablist][data-ai-tabs]')).toHaveAttribute('aria-label', 'المساعدين الأذكياء');
  const names = await tabs(page).allInnerTexts();
  expect(names[0]).toBe('المدير العام');
  expect(names.slice(1)).toEqual(pageTabs.map((x) => x.replace(/\s*\d+$/, '').trim()).filter((x) => x !== 'المدير العام'));
  await expect(tab(page, 'المدير العام')).toHaveAttribute('aria-selected', 'true');
  // the manager's chat as it always was: his list, his box
  await expect(panel(page).locator('.ai-list')).toBeVisible(); await expect(panel(page).locator('.ai-input')).toBeVisible(); await expect(host(page)).toBeHidden();
});

test('an employee: the manager, the teacher — and the assistant of his team once the admin opens it to his role', async ({ page }) => {
  await signIn(page, OPS);
  await openAi(page);
  await expect(tabs(page)).toHaveText(['المدير العام', 'المعلم الذكي']);
  await page.evaluate(() => window.IBAuth.signOut()); await expect(page.locator('#login')).toBeVisible();
  mock.mkt.aiAgents.find((a) => a.id === 'stock').access = { ops: ['employee'] }; // 0185: «صلاحية الطلبات الذكية»
  await signIn(page, OPS);
  await openAi(page);
  await expect(tabs(page)).toHaveText(['المدير العام', 'التشغيل الذكي', 'المعلم الذكي']);
});

// 2 Jan: a list that lands while the member types redraws the popup too, and there is no page render there to give the caret back
test('the chat\'s box inside the popup keeps its caret through a redraw — a letter typed mid-text lands there', async ({ page }) => {
  await signIn(page, ADMIN); await openAi(page); await tabs(page).filter({ hasText: 'الميديا باير' }).click();
  const ask = host(page).locator('#mk-ask'); await ask.click(); await page.keyboard.type('abcd'); await ask.evaluate((el) => el.setSelectionRange(2, 2));
  const old = await ask.elementHandle(); await page.evaluate(() => { document.dispatchEvent(new CustomEvent('ib:marketing')); });
  expect(await old.evaluate((el) => el.isConnected)).toBe(false); await expect(ask).toBeFocused(); await page.keyboard.type('X'); await expect(ask).toHaveValue('abXcd');
});

test('an assistant\'s tab is its own chat inside the popup — the page behind stays; closed and opened again on it, after a reload too; the manager\'s tab is his', async ({ page }) => {
  await signIn(page, ADMIN);
  await openAi(page);
  await tab(page, 'المبرمج الذكي').click();
  await expect(tab(page, 'المبرمج الذكي')).toHaveAttribute('aria-selected', 'true');
  await expect(host(page)).toBeVisible(); await expect(panel(page).locator('.ai-list')).toBeHidden(); await expect(panel(page).locator('.ai-input')).toBeHidden();
  const box = host(page).locator('#mk-ask'); await expect(box).toBeFocused();
  await expect(page.locator('#mk-ask')).toHaveCount(1); // one chat on the screen
  await box.fill('ليه الموقع بطيء على الموبايل؟'); await box.press('Enter');
  await expect(host(page)).toContainText('سؤالك: ليه الموقع بطيء على الموبايل؟');
  expect(mock.mkt.calls.filter((c) => c.action === 'agent').map((c) => c.agent)).toEqual(['dev']);
  expect(await page.evaluate(() => location.hash)).toBe('#orders'); // the page stays
  await expect.poll(lastPref).toEqual({ agent: 'dev' });
  // closed and opened again: the same tab and its chat
  await panel(page).getByRole('button', { name: 'إغلاق' }).first().click(); await expect(panel(page)).toBeHidden();
  await openAi(page);
  await expect(tab(page, 'المبرمج الذكي')).toHaveAttribute('aria-selected', 'true'); await expect(host(page)).toContainText('سؤالك: ليه الموقع بطيء على الموبايل؟');
  // a new visit: the kept one
  await page.reload(); await expect(page.locator('#root')).toBeVisible();
  await openAi(page);
  await expect(tab(page, 'المبرمج الذكي')).toHaveAttribute('aria-selected', 'true'); await expect(host(page).locator('#mk-ask')).toBeVisible();
  // the manager's tab: his own chat; a message to him makes him the last one
  await tab(page, 'المدير العام').click();
  await expect(panel(page).locator('.ai-input')).toBeVisible(); await expect(host(page)).toBeHidden();
  await page.fill('.ai-input', 'افتح الأوردرات'); await panel(page).locator('.ai-form').press('Enter');
  await expect.poll(lastPref).toEqual({ agent: 'manager' });
});

test('talked to on «الذكاء الاصطناعي»: the popup opens on that assistant elsewhere; coming to the page takes the chat back to it; on the page itself a tab is the page\'s own', async ({ page }) => {
  await signIn(page, ADMIN, 'ai-designer');
  const pageBox = page.locator('#pg-ai #mk-ask'); await expect(pageBox).toBeVisible();
  await pageBox.fill('عايز فكرة بوست للمكرمية'); await pageBox.press('Enter');
  await expect(page.locator('#pg-ai')).toContainText('سؤالك: عايز فكرة بوست للمكرمية');
  await page.evaluate(() => { location.hash = 'orders'; });
  await openAi(page);
  await expect(tab(page, 'الديزاينر الذكي')).toHaveAttribute('aria-selected', 'true');
  await expect(host(page)).toContainText('سؤالك: عايز فكرة بوست للمكرمية');
  // to the page while the popup holds the chat: the popup closes, the page is the chat — still one on the screen
  await page.evaluate(() => { location.hash = 'ai-designer'; });
  await expect(panel(page)).toBeHidden(); await expect(page.locator('#pg-ai #mk-ask')).toBeVisible(); await expect(page.locator('#mk-ask')).toHaveCount(1);
  await expect(page.locator('#pg-ai')).toContainText('سؤالك: عايز فكرة بوست للمكرمية');
  // on the page: the popup is the manager's; another assistant's tab opens the page's own tab
  await openAi(page);
  await expect(tab(page, 'المدير العام')).toHaveAttribute('aria-selected', 'true'); await expect(host(page)).toBeHidden();
  await tab(page, 'الميديا باير الذكي').click();
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('#pg-ai').getByRole('tab', { name: /الميديا باير/ })).toHaveAttribute('aria-selected', 'true');
});

test('«كبّر بالعرض»: the popup at the page\'s layout — the chats\' list beside the chat; «صغّر» brings it back; the keys move along the tabs', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, ADMIN);
  await openAi(page);
  await tab(page, 'المبرمج الذكي').click();
  const wide = panel(page).locator('[data-ai-wide]');
  await expect(wide).toHaveAttribute('aria-pressed', 'false'); await expect(wide).toHaveAttribute('aria-label', 'كبّر بالعرض');
  expect((await panel(page).boundingBox()).width).toBeLessThanOrEqual(430);
  await expect(host(page).locator('.mk-agent-side')).toBeHidden(); await expect(host(page).locator('[data-mk-chats-toggle]')).toBeVisible(); // narrow: the list behind «الشاتات»
  await wide.click();
  await expect(wide).toHaveAttribute('aria-pressed', 'true'); await expect(wide).toHaveAttribute('aria-label', 'صغّر');
  const b = await panel(page).boundingBox(); const bar = await page.locator('.topbar').boundingBox();
  expect(b.width).toBeGreaterThan(1000); expect(b.y).toBeGreaterThanOrEqual(bar.y + bar.height); expect(b.x + b.width).toBeLessThanOrEqual(bar.x + bar.width + 1); // over the page, not the side menu
  await expect(host(page).locator('.mk-agent-side')).toBeVisible(); await expect(host(page).locator('[data-mk-chats-toggle]')).toBeHidden();
  // the strip's keys (RTL): the left arrow is the next tab
  await tab(page, 'المبرمج الذكي').focus(); await page.keyboard.press('ArrowLeft');
  const after = (await tabs(page).allInnerTexts()); const i = after.indexOf('المبرمج الذكي');
  await expect(tab(page, after[i + 1])).toHaveAttribute('aria-selected', 'true'); await expect(tab(page, after[i + 1])).toBeFocused();
  await wide.click(); await expect(wide).toHaveAttribute('aria-pressed', 'false');
  expect((await panel(page).boundingBox()).width).toBeLessThanOrEqual(430);
});

test('the manager hands a task to the assistant in charge inside the popup: its tab, its greeting from «المدير العام», the task sent at once — the page stays', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'دي شغلة المبرمج — حوّلتهاله.', actions: [{ name: 'ask_agent', input: { agent: 'dev', question: 'ليه صفحة المنتج بطيئة؟' } }] } : null);
  await signIn(page, ADMIN);
  await openAi(page);
  await page.fill('.ai-input', 'ليه الموقع بطيء على الموبايل؟'); await panel(page).locator('.ai-form').press('Enter'); // (the system does not take it: the outside model answers)
  await expect(tab(page, 'المبرمج الذكي')).toHaveAttribute('aria-selected', 'true');
  await expect(host(page).locator('[data-mk-greet="dev"]')).toHaveText(/^أهلا يا \S+، عينيا حاضر — «المدير العام» بعتلي طلبك وهبدأ فيه على طول\.$/);
  await expect(host(page)).toContainText('سؤالك: ليه صفحة المنتج بطيئة؟');
  await expect.poll(() => mock.mkt.calls.filter((c) => c.action === 'agent').map((c) => [c.agent, c.chat])).toEqual([['dev', null]]);
  expect(await page.evaluate(() => location.hash)).toBe('#orders'); await expect(page.locator('#pg-ai')).toBeHidden();
  // the manager's answer is still his
  await tab(page, 'المدير العام').click();
  await expect(panel(page).locator('.ai-msg.ai').last().locator('.ai-text')).toHaveText('دي شغلة المبرمج — حوّلتهاله.');
});

test('the teacher in the popup: his tour runs on the page with the popup out of the way, and the popup is back on his tab after', async ({ page }) => {
  await signIn(page, ADMIN, 'dashboard');
  await openAi(page);
  await tab(page, 'المعلم الذكي').click();
  const box = host(page).locator('#mk-ask'); await box.fill('إزاي أضيف مبتكر'); await box.press('Enter');
  const tip = page.locator('[data-tour-tip]'); await expect(tip).toBeVisible();
  await expect(panel(page)).toBeHidden();
  await tip.locator('[data-tour-end]').click();
  await expect(panel(page)).toBeVisible(); await expect(tab(page, 'المعلم الذكي')).toHaveAttribute('aria-selected', 'true');
});

test('on a phone (390): the tabs are one line that slides, the chat fills the sheet, no «كبّر بالعرض», nothing off the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, ADMIN);
  await openAi(page);
  const strip = panel(page).locator('[data-ai-tabs]');
  const s = await strip.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, h: el.getBoundingClientRect().height }));
  expect(s.sw).toBeGreaterThan(s.cw); expect(s.h).toBeLessThan(80); // one line
  await expect(panel(page).locator('[data-ai-wide]')).toBeHidden();
  await tab(page, 'الديزاينر الذكي').scrollIntoViewIfNeeded(); await tab(page, 'الديزاينر الذكي').click();
  await expect(host(page).locator('#mk-ask')).toBeVisible();
  const hb = await host(page).boundingBox(); expect(hb.x).toBeGreaterThanOrEqual(-1); expect(hb.x + hb.width).toBeLessThanOrEqual(391);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  const t = await tab(page, 'الديزاينر الذكي').boundingBox(); expect(t.height).toBeGreaterThanOrEqual(43); // a touch target
});
