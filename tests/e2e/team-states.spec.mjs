import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { hrToday, hrAt } from './hr-mock.mjs';

// Safwat 29 Nov — his drawings (the first in docs/superpowers/plans/2026-11-29-team-alerts.md, the second — «ف اعضاء الفريق هنشيل
// الطلبات و نحطها ف مكانها الصح اللي هو نوع الطلب ف طلبات الفريق» — in 2026-11-29-alerts-reports.md decision 1): «أعضاء الفريق»
// (حالة · تحديث = the attendance) and «طلبات الفريق» (النوع · تحديث) are the same in «الإجراءات الذكية» as in the alerts, and every
// state is a report with its rows — a request's kind by the HR request behind it. Mock only; the dates follow today.
const ADMIN = 'admin.dev@ibtekr.local';
const OPS_ID = '00000000-0000-4000-8000-000000000002'; const ACC_ID = '00000000-0000-4000-8000-000000000004';
const T = hrToday();
const SEED = {
  hrMembers: [{ member_id: OPS_ID }, { member_id: ACC_ID }],
  hrAttendance: [{ member_id: ACC_ID, day: T, in_at: hrAt(T, '09:10'), out_at: hrAt(T, '17:05'), source: 'clock' }],
  hrRequests: [{ member_id: OPS_ID, type: 'إجازة اعتيادية', from_day: T, to_day: T, status: 'جديد', ticket_id: 41 }],
  tickets: [{ id: 41, type: 'internal', title: 'طلب إجازة — علي', description: '', priority: 'normal', assignee_role: 'مدير النظام', status: 'open' },
    { id: 42, type: 'customer', title: 'عميل اشتكى من التأخير', description: '', priority: 'high', assignee_role: 'مدير النظام', status: 'waiting' }],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, JSON.parse(JSON.stringify(SEED)));
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.IBHR && window.IBHR.data && Array.isArray(window.IBHR.data.attendance) && window.IBHR.data.attendance.length > 0);
  await page.waitForFunction(() => window.IBTickets && window.IBTickets.all && window.IBTickets.all().length === 2);
}
const opts = (page) => page.getByRole('option');

test('«إجراءات ذكية» › تقرير: «أعضاء الفريق» حالة / تحديث and «طلبات الفريق» by kind — the same lists as the alerts, every state there', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => window.IBReportAsk.open({ onSend: () => {} }));
  const pop = page.locator('[data-rq]'); await expect(pop).toBeVisible();
  await pop.locator('#rq-el-0').click(); await page.getByRole('option', { name: 'أعضاء الفريق' }).click();
  await pop.locator('#rq-ty-0').click(); await expect(opts(page)).toHaveText(['حالة', 'تحديث']); await page.getByRole('option', { name: 'حالة' }).click();
  await pop.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['التقييم الشهري', 'لم يسجل حضور', 'بدء وقت إضافي', 'لم يسجل انصراف']);
  await page.keyboard.press('Escape');
  await pop.locator('#rq-ty-0').click(); await page.getByRole('option', { name: 'تحديث' }).click();
  await pop.locator('#rq-st-0').click(); await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['تسجيل الحضور', 'تسجيل الانصراف', 'إضافة عضو', 'حذف عضو', 'تعديل عضو', 'وقف عضو', 'تنشيط عضو', 'تغيير صلاحيات']); // Safwat 2 Dec: the members' own changes
  await page.keyboard.press('Escape');
  await pop.locator('#rq-el-0').click(); await page.getByRole('option', { name: 'طلبات الفريق' }).click();
  await pop.locator('#rq-ty-0').click();
  await expect(opts(page)).toHaveText(['النوع', 'تحديث']); await page.getByRole('option', { name: 'النوع' }).click();
  await pop.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['طلب إجازة', 'طلب سلفة', 'طلب فترة راحة', 'طلب خاص', 'طلب وقت إضافي']);
  await page.keyboard.press('Escape');
  await pop.locator('#rq-ty-0').click(); await page.getByRole('option', { name: 'تحديث' }).click();
  await pop.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['موافقة', 'تعديل طلب', 'جاري العمل', 'في انتظار الرد', 'تم الحل', 'طلبات متأخرة', 'طلبات جديدة', 'رفض']);
});

test('a kind\'s report lists its own requests (the leave by the HR request behind it); the attendance log; «في انتظار الرد»', async ({ page }) => {
  await signIn(page);
  const open = async (part) => { await page.evaluate((p) => window.IBReportAsk.result({ parts: [Object.assign({ items: [] }, p)] }), part); const rep = page.locator('[data-rq-report]'); await expect(rep).toBeVisible(); return rep; };
  let rep = await open({ element: 'tickets', type: 'kind', states: ['leave'] });
  await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(1); await expect(rep.locator('[data-rq-tbl] tbody tr').first()).toContainText('TKT-0041');
  await expect(rep.locator('[data-rq-tbl] tbody tr').first()).toContainText('طلب إجازة');
  await page.keyboard.press('Escape'); await expect(rep).toHaveCount(0);
  // a past chat's link on the first drawing's ids opens on the second (IBNotifCatalog.moved)
  rep = await open({ element: 'tickets', type: 'leave', states: ['new'] }); await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(1);
  await page.keyboard.press('Escape'); await expect(rep).toHaveCount(0);
  rep = await open({ element: 'tickets', type: 'update', states: ['new'] });
  await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(1); // the customer's problem is «في انتظار الرد», not new
  await page.keyboard.press('Escape'); await expect(rep).toHaveCount(0);
  rep = await open({ element: 'tickets', type: 'update', states: ['waiting'] });
  await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(1); await expect(rep.locator('[data-rq-tbl]')).toContainText('مشكلة عميل');
  await page.keyboard.press('Escape'); await expect(rep).toHaveCount(0);
  rep = await open({ element: 'team', type: 'update', states: ['clock_in'] });
  await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(1); await expect(rep.locator('[data-rq-tbl] tbody tr').first()).toContainText('9:10');
});
