import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 29 Nov (docs/superpowers/plans/2026-11-29-alerts-reports.md):
//   decision 4 — «ف التقارير ف الذكاء الاصطناعي المفروض يبقي كل انواع البيانات تبان - بنفس فكرة التنبيهات»: every element, data type and
//     state of the alerts is in «تفاصيل التقرير», and a state whose rows are not on the pages is read under the member's rights first;
//   decision 5 — «ف بوب اب تفاصيل التقرير - يضيف الفترة»: the system's date filter in the popup, the report opening on it.
// Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}

test('decision 4 — every element of the alerts is in «تفاصيل التقرير», an event too («الأوردرات › تحديث»)', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => window.IBReportAsk.open({ onSend: () => {} }));
  const pop = page.locator('[data-rq]'); await expect(pop).toBeVisible();
  await pop.locator('#rq-el-0').click();
  const els = await page.getByRole('option').allTextContents();
  for (const e of ['التقارير اليومية', 'عهدة التشغيل', 'أعضاء الفريق', 'الأوردرات الرئيسية', 'الأوردرات الفرعية', 'المنتجات', 'الحسابات', 'طلبات الفريق', 'الرسايل', 'الذكاء الاصطناعي', 'المبتكرين', 'المخزن', 'السيستم'])
    expect(els, e).toContain(e);
  // Safwat 1 Dec (0197 — docs/superpowers/plans/2026-12-02-ai-alerts.md): «الأعطال» and «مساحة التخزين» are «الذكاء الاصطناعي › معلومات» now
  expect(els).not.toContain('الأعطال'); expect(els).not.toContain('مساحة التخزين');
  await page.getByRole('option', { name: 'الذكاء الاصطناعي', exact: true }).click();
  // Safwat 2 Dec («شيل مساعدين الذكاء الاصطناعي من دروب داون نوع البيانات في التقارير»): the two types of his drawing only — no assistant's own
  await pop.locator('#rq-ty-0').click(); await expect(page.getByRole('option')).toHaveText(['معلومات', 'تحديث']);
  await page.getByRole('option', { name: 'معلومات', exact: true }).click();
  await pop.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['آخر التريندات', 'إعلانات المنافسين', 'أعطال النظام', 'حالة البيكسل', 'تحديثات ووردبريس', 'أداء الحملات الإعلانية', 'مشاكل API', 'مساحة التخزين', 'كفاءة النظام', 'أداء المنشورات (السوشيال ميديا)', 'إيقاف حملة تلقائي']);
  await page.keyboard.press('Escape');
  await pop.locator('#rq-ty-0').click(); await page.getByRole('option', { name: 'تحديث', exact: true }).click();
  await pop.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['إضافة قاعدة', 'حذف قاعدة', 'تعديل قاعدة', 'إضافة سكيل', 'حذف سكيل', 'تعديل سكيل', 'إضافة مساعد', 'تعديل مساعد', 'حذف مساعد', 'نشر بوست', 'تعديل بوست', 'حذف بوست']); // his second drawing (2 Dec)
  await page.keyboard.press('Escape');
  await pop.locator('#rq-el-0').click();
  await page.getByRole('option', { name: 'الأوردرات الرئيسية', exact: true }).click();
  await pop.locator('#rq-ty-0').click(); await expect(page.getByRole('option')).toHaveText(['حالة التأكيد', 'حالة الأوردر', 'حالة التأخير', 'القيم', 'تحديث', 'الشحن', 'حالة الشحن']); // «القيم»: a report's type only (2 Dec)
  await page.getByRole('option', { name: 'تحديث' }).click();
  await pop.locator('#rq-st-0').click(); await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['أوردر جديد', 'تعديل أوردر', 'حذف أوردر']);
  await page.keyboard.press('Escape');
  // Safwat 2 Dec: «الرسايل» without «تقييم العملاء»; «أعضاء الفريق › تحديث» with the members' own changes
  await pop.locator('#rq-el-0').click(); await page.getByRole('option', { name: 'الرسايل', exact: true }).click();
  await pop.locator('#rq-ty-0').click(); await expect(page.getByRole('option')).toHaveText(['رسايل العملاء', 'رسايل المبتكرين', 'السوشيال ميديا']);
  await page.keyboard.press('Escape');
  await pop.locator('#rq-el-0').click(); await page.getByRole('option', { name: 'أعضاء الفريق', exact: true }).click();
  await pop.locator('#rq-ty-0').click(); await page.getByRole('option', { name: 'تحديث', exact: true }).click();
  await pop.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['تسجيل الحضور', 'تسجيل الانصراف', 'إضافة عضو', 'حذف عضو', 'تعديل عضو', 'وقف عضو', 'تنشيط عضو', 'تغيير صلاحيات']);
  await page.keyboard.press('Escape');
  await pop.locator('#rq-el-0').click(); await page.getByRole('option', { name: 'الحسابات', exact: true }).click();
  await pop.locator('#rq-ty-0').click(); await expect(page.getByRole('option')).toHaveText(['مصاريف', 'مرتبات', 'اشتراكات', 'إعلانات', 'حسابات المبتكرين', 'الحساب الفعلي', 'الحركة المالية', 'تحويل بوسطة', 'تحصيل المبتكر', 'مبيعات']); // «تحصيل المبتكر»: ship-money-pickup ب5 (0268); «مبيعات»: phase 4.3 (a report only); «تحويل بوسطة»: the shipping plan task 6 (0240)
});

test('decision 4 — a state read from the server first («المنتجات › تحديث › حذف منتج» from the activity log), «بنحمّل…» meanwhile', async ({ page }) => {
  mock.activityRows.push({ id: 9001, at: new Date().toISOString(), actor: ADMIN_ID, action: 'product.trash', entity: 'product', entity_id: '501', old_value: null, new_value: { ids: [501] } });
  await signIn(page);
  await page.evaluate(() => window.IBReportAsk.result({ parts: [{ element: 'products', type: 'update', states: ['trash'], items: [] }] }));
  const rep = page.locator('[data-rq-report]'); await expect(rep).toBeVisible();
  await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(1); await expect(rep.locator('[data-rq-tbl] tbody tr').first()).toContainText('501');
  await expect(rep.locator('[data-rq-tbl] tbody tr').first()).toContainText('product.trash');
});

test('decision 5 — «الفترة» in «تفاصيل التقرير»: the system\'s date filter, said in the message, the report opening on it', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { window.__spec = null; window.IBReportAsk.open({ onSend: (s) => { window.__spec = s; } }); });
  const pop = page.locator('[data-rq]'); await expect(pop).toBeVisible();
  await pop.locator('#rq-el-0').click(); await page.getByRole('option', { name: 'الأوردرات الرئيسية', exact: true }).click();
  await pop.locator('#rq-ty-0').click(); await page.getByRole('option', { name: 'تحديث' }).click();
  await pop.locator('#rq-st-0').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="new"]').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-done]').click();
  await expect(pop.locator('[data-rq-ask-period]')).toContainText('كل الفترات');
  await pop.locator('[data-rq-ask-period]').click(); const dp = page.locator('.dp.range'); await expect(dp).toBeVisible();
  await dp.getByLabel('من تاريخ').fill('01/01/2020'); await dp.getByLabel('من تاريخ').press('Tab'); await dp.getByLabel('إلى تاريخ').fill('02/01/2020'); await dp.getByLabel('إلى تاريخ').press('Tab');
  await dp.getByRole('button', { name: 'تحديث' }).click(); await expect(dp).toBeHidden();
  await expect(pop.locator('[data-rq-ask-period]')).toContainText('2020-01-01 – 2020-01-02'); await expect(pop.locator('[data-rq-period-all]')).toBeVisible();
  await pop.locator('[data-rq-send]').click(); await expect(pop).toHaveCount(0);
  const spec = await page.evaluate(() => window.__spec);
  expect(spec.period).toEqual({ preset: 'custom', from: '2020-01-01', to: '2020-01-02' });
  expect(await page.evaluate((s) => window.IBReportAsk.summary(s), spec)).toContain('الفترة: 2020-01-01 – 2020-01-02');
  // the report opens on that period: no order of the demo is in it
  await page.evaluate((s) => window.IBReportAsk.result(s), spec);
  const rep = page.locator('[data-rq-report]'); await expect(rep).toBeVisible();
  await expect(rep.locator('[data-rq-period]')).not.toContainText('كل الفترات');
  await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(0);
  await rep.locator('[data-rq-clear]').click(); await expect(rep.locator('[data-rq-period]')).toContainText('كل الفترات');
});
