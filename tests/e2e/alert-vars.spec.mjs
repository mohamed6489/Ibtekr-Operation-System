import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 3 Dec («لو احتاج يضيف متغيرات جديدة يالني و يضيفها بحيث مع الوقت اي متغير محتاجينوا يكون موجود في السيستم» → «يقترحه وأوافق» —
// docs/superpowers/plans/2026-12-05-alert-vars.md): the system's variables under «نص التنبيه» once the admin added them (settings
// «notif_vars»); «+ متغير من السيستم» adds one and puts it at the caret; after «اكتب بالذكاء الاصطناعي» the card «محتاج موافقتك» asks for a
// system variable not added yet («ضيفه للسيستم» / «شيله من النص») and for data no variable holds («اطلب من المبرمج» = «طلب جديد» to the
// developers' team, filled); «حفظ» refuses a system variable not added or not for this alert. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const M1 = '00000000-0000-4000-8000-0000000007f1'; const S1 = '00000000-0000-4000-8000-0000000007f2';
const BASE = { section_id: S1, at: '09:00', repeat: '24h', show: 'until_state', hours: 0, channels: ['bell'], mode: 'single', conds: [] };
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'الأوردرات', sort: 0 }, { id: S1, parent_id: M1, name: 'متابعة', sort: 0 }],
  rules: [{ ...BASE, id: 'or1', name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['cs'] },
    { ...BASE, id: 'tk1', name: 'طلب إجازة', element: 'tickets', type: 'kind', state: 'leave', roles: ['cs'], sort: 1 }],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
}
async function edit(page, id) {
  await page.locator('[data-nr-tree] [data-nr-rule="' + id + '"]').locator('.row-menu, [aria-haspopup=menu]').last().click();
  await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await expect(form).toBeVisible();
  return form;
}
const added = () => ((mock.settings.find((x) => x.section === 'notif_vars') || {}).data || {}).vars || [];

test('«+ متغير من السيستم»: the variables that fit and are not added; a pick adds it for the whole system, puts it at the caret and the card shows it; «حفظ» keeps it', async ({ page }) => {
  await signIn(page);
  const form = await edit(page, 'or1');
  const chips = form.locator('[data-nr-vars]');
  await expect(chips.locator('[data-nr-var="المحافظة"]')).toHaveCount(0); // nothing added yet
  const ta = form.locator('#nr-tpl');
  await ta.fill('{العميل} · '); await ta.press('End');
  await chips.locator('[data-nr-var-add]').click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveCount(13); // every system variable fits an order alert (Dec 21: «وقت التوصيل المتوقع» joined them)
  await menu.getByRole('menuitem', { name: /^\{المحافظة\} — محافظة العميل/ }).click();
  await expect(chips.locator('[data-nr-var="المحافظة"].sys')).toBeVisible();
  await expect(ta).toHaveValue('{العميل} · {المحافظة}');
  expect(added()).toEqual(['المحافظة']);
  await expect(page.locator('.toast.show')).toContainText('{المحافظة} اتضاف للسيستم');
  await expect(form.locator('[data-nr-card-prev]')).toContainText('القاهرة'); // the sample
  // it shows in the menu no more; another alert of the same kind gets the chip too (the whole system)
  await chips.locator('[data-nr-var-add]').click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveCount(12);
  await page.keyboard.press('Escape');
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect(mock.notif.rules.find((x) => x.id === 'or1').template).toBe('{العميل} · {المحافظة}');
});

test('after the AI wrote: «محتاج موافقتك» — a system variable to add or take out, data with no variable to ask «البرمجة»; «حفظ» waits on the one not added', async ({ page }) => {
  mock.settings.push({ section: 'notif_vars', data: { vars: ['طريقة_الدفع'] }, updated_at: new Date().toISOString(), updated_by: null });
  await signIn(page);
  const form = await edit(page, 'or1');
  await expect(form.locator('[data-nr-vars] [data-nr-var="طريقة_الدفع"]')).toBeVisible(); // added before
  mock.aiAnswer = (kind) => (kind === 'alert' ? { text: '{العميل} · {إجمالي_الأوردر}\nالإجمالي: {المتبقي} · الدفع: {طريقة_الدفع}', propose: [{ name: 'كود الخصم', why: 'الكود اللي العميل دخله' }] } : null);
  await form.locator('[data-nr-ai="team"]').click(); await page.locator('[data-ai-ask] [data-ai-go]').click();
  await expect(form.locator('#nr-tpl')).toHaveValue('{العميل} · {إجمالي_الأوردر}\nالإجمالي: {المتبقي} · الدفع: {طريقة_الدفع}');
  expect(mock.aiCalls.at(-1)).toMatchObject({ vars: expect.arrayContaining(['طريقة_الدفع']), more: expect.arrayContaining(['إجمالي_الأوردر', 'المتبقي']) });
  const card = form.locator('[data-nr-needs]');
  await expect(card).toBeVisible(); await expect(page.locator('.toast.show')).toContainText('محتاج موافقتك');
  await expect(card.locator('[data-nr-need]')).toHaveCount(3);
  await expect(card.locator('[data-nr-need="كود_الخصم"]')).toContainText('الكود اللي العميل دخله');
  // «حفظ» refuses a system variable not added yet
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.nr-foot-err')).toContainText('{إجمالي_الأوردر} لسه مااتضافش للسيستم');
  // «ضيفه للسيستم»: added, its ask gone, its chip there
  await card.locator('[data-nr-need-add="إجمالي_الأوردر"]').click();
  await expect(form.locator('[data-nr-vars] [data-nr-var="إجمالي_الأوردر"]')).toBeVisible();
  expect(added()).toEqual(['طريقة_الدفع', 'إجمالي_الأوردر']);
  // «شيله من النص»: the variable and its label («الإجمالي:») go, the other part stays
  await card.locator('[data-nr-need-drop="المتبقي"]').click();
  await expect(form.locator('#nr-tpl')).toHaveValue('{العميل} · {إجمالي_الأوردر}\nالدفع: {طريقة_الدفع}');
  expect(added()).not.toContain('المتبقي');
  // «اطلب من المبرمج»: «طلب جديد» over the form, to the developers' team, its title and line filled
  await card.locator('[data-nr-need-dev="كود_الخصم"]').click();
  const req = page.locator('.modal[role=dialog]', { hasText: 'طلب جديد' });
  await expect(req).toBeVisible();
  await expect(req.locator('#t-title')).toHaveValue('متغير جديد للتنبيهات: {كود_الخصم}');
  await expect(req.locator('#t-desc')).toHaveValue(/محتاج متغير \{كود_الخصم\}[\s\S]*هيعرض: الكود اللي العميل دخله/);
  const dev = await page.evaluate(() => window.IBTickets.rolesOf('developer')[0]);
  expect(dev).toBeTruthy();
  await expect(req.locator('#t-role')).toContainText(dev);
  await req.getByRole('button', { name: 'إلغاء' }).click(); await expect(req).toHaveCount(0);
  await expect(card.locator('[data-nr-need-asked="كود_الخصم"]')).toHaveText('اتفتح طلب للمبرمج');
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect(mock.notif.rules.find((x) => x.id === 'or1').template).toBe('{العميل} · {إجمالي_الأوردر}\nالدفع: {طريقة_الدفع}');
});

test('an order\'s variable is not for another alert: not in its menu, and «حفظ» refuses it typed by hand; the day and the request\'s own fit a request\'s alert', async ({ page }) => {
  mock.settings.push({ section: 'notif_vars', data: { vars: ['إجمالي_الأوردر'] }, updated_at: new Date().toISOString(), updated_by: null });
  await signIn(page);
  const form = await edit(page, 'tk1');
  await expect(form.locator('[data-nr-vars] [data-nr-var="إجمالي_الأوردر"]')).toHaveCount(0);
  await form.locator('[data-nr-vars] [data-nr-var-add]').click();
  // the day fits any alert, and a request's alert has its own (the auto-reply's phase 6 — every element's variables)
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText([/^\{التاريخ\} — يوم التنبيه/, /^\{نوع_الطلب\}/, /^\{حالة_الطلب\}/, /^\{الفريق_المسؤول\}/, /^\{عمر_الطلب\}/]);
  await page.keyboard.press('Escape');
  await form.locator('#nr-tpl').fill('{التفاصيل} · {إجمالي_الأوردر}');
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.nr-foot-err')).toContainText('{إجمالي_الأوردر} مش للتنبيه ده');
  expect(mock.notif.rules.find((x) => x.id === 'tk1').template || '').toBe('');
});
