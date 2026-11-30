import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The developer edits the settings from his chat — phase 3 (docs/superpowers/plans/2026-11-29-settings-chat.md decisions 13–19):
// «إعداد» — the rest of the settings (the company, the brand, HR, the makers, the stock, the payments, the security, the papers, the
// data). The steps in the chat; the last one the setting's own popup over the chat («دلوقتي: …» and «احفظ», saved the section's way)
// or the page's own popup / confirmation — its button is the member's; nothing is written from the chat. The admin's only. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const pg = (page) => page.locator('#pg-ai');
async function signIn(page, as) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', as || ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
async function openAi(page, tab, as) {
  await signIn(page, as);
  await page.locator('.sidebar .nav-item[data-page="ai"]').click(); await expect(pg(page)).toBeVisible();
  await pg(page).getByRole('tab', { name: new RegExp(tab) }).click(); await expect(pg(page).getByRole('tab', { name: new RegExp(tab), selected: true })).toBeVisible();
  await expect(pg(page).locator('#mk-ask')).toBeVisible();
}
const send = async (page, text) => { await pg(page).locator('#mk-ask').fill(text); await pg(page).locator('[data-mk-ask]').click(); };
const lastAns = (page) => pg(page).locator('.mk-msg.ai[data-mk-turn]').last();
const asks = () => mock.mkt.calls.filter((c) => c.fn === 'ai-content' && c.action === 'agent');
const row = (section) => ((mock.settings || []).find((r) => r.section === section) || {}).data || {};
const modal = (page, title) => page.locator('.modal', { hasText: title });

test('a setting by its name and value: «خلي يوم الصرف 25» — its section, the setting and the value picked — then «يوم الصرف» over the chat with «دلوقتي»; its «احفظ» saves the row «hr»', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'خلي يوم الصرف 25');
  const card = pg(page).locator('[data-cf="setting"]'); await expect(card.locator('[data-cf-done="sec"]')).toContainText('الموارد البشرية');
  await expect(card.locator('[data-cf-done="field"]')).toContainText('يوم الصرف'); await expect(card.locator('[data-cf-done="text"]')).toContainText('25');
  expect(asks().length).toBe(0); // the system understood it — no model
  await card.locator('[data-cf-open="setting"]').click();
  const pop = modal(page, 'يوم الصرف'); await expect(pop).toBeVisible(); await expect(pop.locator('[data-set-now]')).toContainText('دلوقتي');
  await expect(pop.locator('input')).toHaveValue('25'); expect(row('hr').payDay).not.toBe(25); // nothing from the chat
  await pop.getByRole('button', { name: 'احفظ', exact: true }).click(); await expect(pop).toHaveCount(0);
  await expect.poll(() => row('hr').payDay).toBe(25);
  await expect(pg(page)).toBeVisible(); // the chat's page stays
});

test('a choice and a switch: «بداية الأسبوع الأحد» saves the row «general»; «شغّل السحب التلقائي» opens its switch on and saves the stock\'s row', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'بداية الأسبوع الأحد');
  const card = pg(page).locator('[data-cf="setting"]').last(); await expect(card.locator('[data-cf-done="value"]')).toContainText('الأحد');
  await card.locator('[data-cf-open="setting"]').click();
  const pop = modal(page, 'بداية الأسبوع'); await expect(pop).toBeVisible(); await expect(pop.locator('[data-set-now]')).toContainText('السبت'); await expect(pop.getByRole('button', { name: 'بداية الأسبوع' })).toContainText('الأحد');
  await pop.getByRole('button', { name: 'احفظ', exact: true }).click(); await expect(pop).toHaveCount(0);
  await expect.poll(() => row('general').week).toBe('الأحد');
  await send(page, 'شغل السحب التلقائي');
  const c2 = pg(page).locator('[data-cf="setting"]').last(); await expect(c2.locator('[data-cf-done="value"]')).toContainText('تشغيل');
  await c2.locator('[data-cf-open="setting"]').click();
  const p2 = modal(page, 'السحب التلقائي'); await expect(p2).toBeVisible(); await expect(p2.locator('[role="switch"]')).toHaveAttribute('aria-checked', 'true');
  await p2.getByRole('button', { name: 'احفظ', exact: true }).click(); await expect(p2).toHaveCount(0);
  await expect.poll(() => row('inventory').firstWarehouse).toBe(true);
});

test('an item: «ضيف عطلة شم النسيم» = «إضافة عطلة» filled; «امسح قاعدة العربون …» = its «تمسح؟» — its «امسح» saves the row «makers»', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'ضيف عطلة شم النسيم');
  const add = pg(page).locator('[data-cf="settingAdd"]'); await expect(add.locator('[data-cf-done="what"]')).toContainText('عطلة');
  await expect(add.locator('[data-cf-done="name"]')).toContainText('شم النسيم'); await add.locator('[data-cf-open="settingAdd"]').click();
  const pop = modal(page, 'إضافة عطلة'); await expect(pop).toBeVisible(); await expect(pop.locator('input').first()).toHaveValue('شم النسيم');
  await pop.getByRole('button', { name: 'إلغاء' }).click(); await expect(pop).toHaveCount(0);
  const rule = await page.evaluate(() => (window.IBMakerDefaults ? (window.IBMakerDefaults().depositRules || [{ name: 'الأوردرات الكبيرة' }]) : [{ name: 'الأوردرات الكبيرة' }])[0].name);
  await send(page, 'امسح قاعدة العربون ' + rule);
  const del = pg(page).locator('[data-cf="settingDelete"]'); await expect(del.locator('[data-cf-done="item"]')).toContainText(rule);
  await del.locator('[data-cf-open="settingDelete"]').click();
  const cf = modal(page, 'تمسح «' + rule + '»؟'); await expect(cf).toBeVisible();
  await cf.getByRole('button', { name: 'امسح' }).click(); await expect(cf).toHaveCount(0);
  await expect.poll(() => Array.isArray(row('makers').depositRules) && row('makers').depositRules.length === 0).toBe(true);
});

test('the data: «صدّر الأوردرات» = the export dialog of that sheet; «امسح كل البيانات» = the danger zone\'s own card (its sentence first)', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'صدر الأوردرات');
  const ex = pg(page).locator('[data-cf="setting"]'); await expect(ex.locator('[data-cf-done="group"]')).toContainText('الأوردرات');
  await ex.locator('[data-cf-open="setting"]').click(); const dlg = page.locator('.scrim .modal').last(); await expect(dlg).toBeVisible(); await expect(dlg).toContainText('الأوردرات');
  await page.keyboard.press('Escape'); await expect(page.locator('.scrim .modal')).toHaveCount(0);
  await send(page, 'امسح كل البيانات');
  const wipe = pg(page).locator('[data-cf="settingDelete"]').last(); await expect(wipe.locator('.cf-end')).toContainText('منطقة الخطر');
  await wipe.locator('[data-cf-open="settingDelete"]').click();
  const w = page.locator('[data-wipe-modal]'); await expect(w).toBeVisible(); await expect(w.locator('[data-wipe-all-phrase]')).toBeVisible();
  await expect(w.locator('[data-wipe-all]')).toBeDisabled(); // nothing goes before the sentence
});

test('step by step: «عدّل إعداد» asks the section and the setting (its value now under its name); a page link for what lives on its page (the logo)', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'غير اللوجو');
  const lg = pg(page).locator('[data-cf="setting"]'); await expect(lg.locator('[data-cf-done="field"]')).toContainText('اللوجو');
  await expect(lg.locator('.cf-end')).toContainText('لينك صفحته'); await lg.locator('[data-cf-open="setting"]').click();
  const link = page.locator('[data-mk-link]'); await expect(link).toBeVisible(); await expect(link).toContainText('الهوية البصرية');
  await link.locator('[data-mk-link-close]').click();
  await expect(pg(page)).toBeVisible(); // the chat's page stays — the link is the member's press
});

test('the page has unsaved changes in that section: the popup says so and does not write over them', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = '#settings-hr'; }); await expect(page.locator('[data-set-wrap="hr"]')).toBeVisible();
  await page.locator('#hs-payday').fill('27'); await expect(page.locator('[data-set-dirty]')).toBeVisible();
  await page.getByRole('button', { name: 'مساعد AI' }).click(); const panel = page.locator('.ai-panel'); await expect(panel).toBeVisible();
  await page.fill('.ai-input', 'خلي يوم الصرف 25'); await page.locator('.ai-form').press('Enter');
  const card = panel.locator('[data-cf="setting"]'); await expect(card.locator('[data-cf-done="text"]')).toContainText('25');
  await card.locator('[data-cf-open="setting"]').click();
  const pop = modal(page, 'يوم الصرف'); await expect(pop).toBeVisible(); await expect(pop).toContainText('تغييرات مش محفوظة');
  await pop.getByRole('button', { name: 'احفظ', exact: true }).click(); await expect(pop).toBeVisible(); // refused — the page's draft is the member's
  expect(row('hr').payDay).not.toBe(25);
});

test('not the admin: «خلي يوم الصرف 25» is «مش من صلاحياتك»', async ({ page }) => {
  mock.mkt.aiAgents.find((a) => a.id === 'stock').access = { ops: ['employee'] }; // 0185: «التشغيل الذكي» opened to ops' employees here
  await openAi(page, 'التشغيل', 'ops.dev@ibtekr.local');
  await send(page, 'خلي يوم الصرف 25');
  await expect(lastAns(page)).toBeVisible(); await expect(pg(page).locator('[data-cf="setting"]')).toHaveCount(0);
});

test('the brand: a font from the chat saves the colours and the fonts only — the side menu (brand.menu) stays; so does a colour on the page', async ({ page }) => {
  const menu = { order: ['orders', 'dashboard'], hidden: ['inventory'], labels: {}, icons: {} };
  mock.settings = (mock.settings || []).filter((r) => r.section !== 'brand').concat([{ section: 'brand', data: { menu }, updated_at: '2026-11-17T10:00:00Z', updated_by: null }]);
  await openAi(page, 'المبرمج');
  await send(page, 'غير خط العناوين لـ Tajawal');
  const card = pg(page).locator('[data-cf="setting"]'); await expect(card.locator('[data-cf-done="value"]')).toContainText('تجوّل');
  await card.locator('[data-cf-open="setting"]').click();
  const pop = modal(page, 'خط العناوين'); await expect(pop).toBeVisible(); await pop.getByRole('button', { name: 'احفظ', exact: true }).click(); await expect(pop).toHaveCount(0);
  await expect.poll(() => (row('brand').fonts || {}).head).toBe('Tajawal'); expect(row('brand').menu).toEqual(menu);
  // the page's own save of the brand (a colour) keeps it too
  await page.evaluate(() => { location.hash = '#settings-brand'; }); await expect(page.locator('[data-set-wrap="brand"]')).toBeVisible();
  const hex = page.locator('[data-clr-row] .hex-in').first(); await hex.fill('#123456'); await hex.press('Enter'); await hex.blur();
  await expect.poll(() => Object.keys(row('brand').colors || {}).length).toBeGreaterThan(0); expect(row('brand').menu).toEqual(menu);
});
