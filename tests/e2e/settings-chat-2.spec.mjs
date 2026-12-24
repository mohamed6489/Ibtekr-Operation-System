import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The developer edits the settings from his chat — phase 2 (docs/superpowers/plans/2026-11-29-settings-chat.md decisions 7–12):
// «القوائم والحالات», «الذكاء الاصطناعي», «الإجراءات السريعة». The steps in the chat, the settings page's own popup at their end (or its
// confirmation where the page has none) — its button is the member's; nothing is written from the chat. The lists and the AI are the
// admin's; a quick action is every member's own. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { vault: { gemini: JSON.stringify({ key: 'g'.repeat(32) }) },
    quickActions: [{ id: '9a000000-0000-4000-8000-000000000001', name: 'أوردرات مستنية تأكيد', link: '#orders', icon: 'link', scope: 'all', role_id: null, owner: null, active: true, sort: 1 }] });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const pg = (page) => page.locator('#pg-ai');
async function openAi(page, tab, as) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', as || ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="ai"]').click(); await expect(pg(page)).toBeVisible();
  await pg(page).getByRole('tab', { name: new RegExp(tab) }).click(); await expect(pg(page).getByRole('tab', { name: new RegExp(tab), selected: true })).toBeVisible();
  await expect(pg(page).locator('#mk-ask')).toBeVisible();
}
const send = async (page, text) => { await pg(page).locator('#mk-ask').fill(text); await pg(page).locator('[data-mk-ask]').click(); };
const lastAns = (page) => pg(page).locator('.mk-msg.ai[data-mk-turn]').last();
const asks = () => mock.mkt.calls.filter((c) => c.fn === 'ai-content' && c.action === 'agent');
const row = (section) => ((mock.settings || []).find((r) => r.section === section) || {}).data || {};

test('a list: «ضيف سبب إلغاء» — its group and list picked, a reason it has refused — then «سبب جديد» filled over the chat; its «إضافة» writes', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'ضيف سبب إلغاء');
  const card = pg(page).locator('[data-cf="listAdd"]'); await expect(card.locator('[data-cf-done="group"]')).toContainText('الأوردرات');
  await expect(card.locator('[data-cf-done="list"]')).toContainText('أسباب الإلغاء'); await expect(lastAns(page)).toContainText('هسألك كام سؤال'); expect(asks().length).toBe(0);
  const had = await page.evaluate(() => window.IBSettings.lists().cancel.filter((x) => x !== 'أخرى')[0]);
  await card.locator('[data-cf-in]').fill(had); await card.locator('[data-cf-next]').click(); await expect(card).toContainText('موجود في القايمة'); // checked in the chat
  await card.locator('[data-cf-in]').fill('العميل مش بيرد'); await card.locator('[data-cf-next]').click();
  await expect(card.locator('.cf-end')).toContainText('بوب أب «+ إضافة» بتاع القايمة'); await card.locator('[data-cf-open="listAdd"]').click();
  const pop = page.locator('.modal', { hasText: 'سبب جديد' }); await expect(pop).toBeVisible(); await expect(pop.locator('input')).toHaveValue('العميل مش بيرد');
  await expect(pg(page)).toBeVisible(); expect(row('lists').cancel || []).not.toContain('العميل مش بيرد'); // nothing from the chat
  await pop.getByRole('button', { name: 'إضافة', exact: true }).click(); await expect(pop).toHaveCount(0);
  await expect.poll(() => (row('lists').cancel || []).includes('العميل مش بيرد')).toBe(true);
});

test('a list\'s name: «غيّر اسم حالة العميل متضايق لـ زعلان» (the old words still name «تقييم العميل» and its «غير جيد» — 1 Dec [#4]) — the item and the new name picked; its «تغيير الاسم» filled — and a removal\'s confirmation', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'غيّر اسم حالة العميل متضايق لـ زعلان');
  const card = pg(page).locator('[data-cf="list"]'); await expect(card.locator('[data-cf-done="list"]')).toContainText('تقييم العميل');
  await expect(card.locator('[data-cf-done="item"]')).toContainText('غير جيد'); await expect(card.locator('[data-cf-done="what"]')).toContainText('تغيير الاسم');
  await expect(card.locator('[data-cf-done="name"]')).toContainText('زعلان'); await card.locator('[data-cf-open="list"]').click();
  const pop = page.locator('.modal', { hasText: 'تغيير اسم «غير جيد»' }); await expect(pop.locator('input')).toHaveValue('زعلان');
  await pop.getByRole('button', { name: 'حفظ' }).click(); await expect(pop).toHaveCount(0);
  await expect.poll(() => ((row('lists').labels || {}).mood || {})['متضايق']).toBe('زعلان');
  // a removal: the reasons that go (not «أخرى»), the list's own «حذف؟»
  await send(page, 'امسح سبب إلغاء');
  const del = pg(page).locator('[data-cf="listDelete"]'); await expect(del.locator('[data-cf-opt="أخرى"]')).toHaveCount(0);
  const r = await page.evaluate(() => window.IBSettings.lists().cancel.filter((x) => x !== 'أخرى')[0]);
  await del.locator('[data-cf-opt="' + r + '"]').click(); await del.locator('[data-cf-open="listDelete"]').click();
  const cf = page.locator('.modal', { hasText: 'حذف «' + r + '»' }); await expect(cf).toBeVisible(); await cf.getByRole('button', { name: 'حذف', exact: true }).click();
  await expect.poll(() => Array.isArray(row('lists').cancel) && !row('lists').cancel.includes(r)).toBe(true);
});

test('the side menu: «اخفي المخزون من القائمة الجانبية» — the page and «إخفاء» picked, a confirmation, then it leaves the menu', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await expect(page.locator('.sidebar .nav-item[data-page="inventory"]')).toBeVisible();
  await send(page, 'اخفي المخزون من القائمة الجانبية');
  const card = pg(page).locator('[data-cf="list"]'); await expect(card.locator('[data-cf-done="item"]')).toContainText('المخزون');
  await expect(card.locator('[data-cf-done="what"]')).toContainText('إخفاء من القائمة'); await card.locator('[data-cf-open="list"]').click();
  const cf = page.locator('.modal', { hasText: 'تخفي «المخزون» من القائمة؟' }); await expect(cf).toBeVisible(); await cf.getByRole('button', { name: 'اخفيها' }).click();
  await expect(page.locator('.sidebar .nav-item[data-page="inventory"]')).toHaveCount(0);
});

test('the AI: «ضيف قاعدة للميديا باير» — the assistant picked, the title — then «قاعدة جديدة» filled for him; a provider by its kind and a linked company, then a confirmation', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'ضيف قاعدة للميديا باير');
  const card = pg(page).locator('[data-cf="aiAdd"]'); await expect(card.locator('[data-cf-done="agent"]')).toContainText('الميديا باير');
  await card.locator('[data-cf-in]').fill('الحد اليومي 5000'); await card.locator('[data-cf-next]').click(); await card.locator('[data-cf-open="aiAdd"]').click();
  const pop = page.locator('.modal', { hasText: 'قاعدة جديدة' }); await expect(pop).toBeVisible();
  await expect(pop.locator('input').nth(1)).toHaveValue('الحد اليومي 5000'); await expect(pop.locator('[data-kb-agent="buyer"]')).toHaveAttribute('aria-pressed', 'true');
  await pop.locator('input').first().fill('الميزانية'); await pop.getByRole('button', { name: 'ضيف', exact: true }).click(); await expect(pop).toHaveCount(0);
  await expect.poll(() => mock.mkt.aiKb.filter((k) => k.kind === 'rules').map((k) => [k.section, k.title, k.agents])).toEqual([['الميزانية', 'الحد اليومي 5000', ['buyer']]]);
  // a provider: the kind said, «النوع كله», the linked companies only (Gemini linked here) — the automatic choice on: no model asked
  await send(page, 'غير مزود النصوص لجيميني');
  const pv = pg(page).locator('[data-cf="ai"]'); await expect(pv.locator('[data-cf-done="section"]')).toContainText('المحتوى (النصوص)');
  await pv.locator('[data-cf-opt="__all"]').click(); await expect(pv.locator('[data-cf-done="company"]')).toContainText('Gemini');
  await expect(pv.locator('[data-cf-done="model"]')).toHaveCount(0); await pv.locator('[data-cf-open="ai"]').click();
  const cf = page.locator('.modal', { hasText: 'مصدر ذكاء «المحتوى (النصوص)»' }); await expect(cf).toBeVisible(); expect((row('ai').providers || {}).text).toBeUndefined();
  await cf.getByRole('button', { name: 'احفظ' }).click(); await expect.poll(() => ((row('ai').providers || {}).text || {}).default).toBe('gemini');
  await expect(cf).toHaveCount(0);
  // the images (2026-12-23-ai-models-live.md decision 11): their platform and model are their tab's — the flow ends on its link, nothing written
  await send(page, 'غير مزود الصور لجيميني');
  const pi = pg(page).locator('[data-cf="ai"]').last(); await expect(pi.locator('[data-cf-done="section"]')).toContainText('الصور');
  await expect(pi.locator('[data-cf-done="company"]')).toHaveCount(0);
  await pi.locator('[data-cf-open="ai"]').click();
  const lp = page.locator('.modal', { hasText: 'منصة الصور والموديل — من تابها' }); await expect(lp).toBeVisible();
  expect((row('ai').providers || {}).image).toBeUndefined();
  await lp.getByRole('button', { name: 'افتح تاب «الصور»' }).click();
  await expect(page.locator('[data-is-prod]')).toBeVisible();
});

test('a quick action: the admin\'s «امسح الإجراء السريع …» = its «تمسح؟»; its «امسح» writes', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'امسح الإجراء السريع أوردرات مستنية تأكيد');
  const del = pg(page).locator('[data-cf="quickDelete"]'); await expect(del.locator('[data-cf-done="item"]')).toContainText('أوردرات مستنية تأكيد');
  await del.locator('[data-cf-open="quickDelete"]').click();
  const cf = page.locator('.modal', { hasText: 'تمسح «أوردرات مستنية تأكيد»؟' }); await expect(cf).toBeVisible(); expect(mock.st.quick.length).toBe(1);
  await cf.getByRole('button', { name: 'امسح' }).click(); await expect.poll(() => mock.st.quick.length).toBe(0);
});

test('a quick action of a member\'s own, from his assistant: the page said, the name, «أنا بس» by itself — then «إجراء سريع جديد» filled', async ({ page }) => {
  mock.mkt.aiAgents.find((a) => a.id === 'stock').access = { ops: ['employee'] }; // 0185: «التشغيل الذكي» opened to ops' employees here
  await openAi(page, 'التشغيل', 'ops.dev@ibtekr.local');
  await send(page, 'ضيف إجراء سريع للأوردرات');
  // the developer's work: offered to him, or — not one of his assistants — done here. The answer is drawn first: one or the other
  // (asked before it is there, neither shows — the slower CI runner answered after the count)
  const go = lastAns(page).locator('[data-mk-scope-go]'); const card = pg(page).locator('[data-cf="quickAdd"]');
  await expect(go.or(card).first()).toBeVisible();
  if (await go.count()) await go.click();
  await expect(card.locator('[data-cf-done="page"]')).toContainText('الأوردرات');
  await card.locator('[data-cf-in]').fill('أوردراتي المتأخرة'); await card.locator('[data-cf-next]').click();
  await expect(card.locator('[data-cf-done="scope"]')).toContainText('أنا بس'); await card.locator('[data-cf-open="quickAdd"]').click();
  const pop = page.locator('.modal', { hasText: 'إجراء سريع جديد' }); await expect(pop).toBeVisible();
  await expect(pop.locator('input').first()).toHaveValue('أوردراتي المتأخرة'); await expect(pop.locator('input').nth(1)).toHaveValue('#orders');
  await pop.getByRole('button', { name: 'ضيف', exact: true }).click(); await expect(pop).toHaveCount(0);
  await expect.poll(() => mock.st.quick.filter((x) => x.scope === 'me').map((x) => x.name)).toEqual(['أوردراتي المتأخرة']);
});

test('not the admin: the lists and the AI are «مش من صلاحياتك»', async ({ page }) => {
  mock.mkt.aiAgents.find((a) => a.id === 'stock').access = { ops: ['employee'] }; // 0185: «التشغيل الذكي» opened to ops' employees here
  await openAi(page, 'التشغيل', 'ops.dev@ibtekr.local');
  await send(page, 'ضيف سبب إلغاء');
  await expect(lastAns(page)).toContainText('مش من صلاحياتك'); await expect(pg(page).locator('[data-cf="listAdd"]')).toHaveCount(0);
});
