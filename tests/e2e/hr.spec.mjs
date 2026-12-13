import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { hrToday, hrAt } from './hr-mock.mjs';
import { addDays, cairoClock, cairoDayOf, weekday as dow } from './cairo.mjs';

// «الموارد البشرية» on real data (phase 10 T5, docs/superpowers/plans/2026-11-05-phase-10-hr.md): the v5 page (block 15) on IBHR (0046) —
// the team and today from the server's rows (Cairo days), the attendance log with the fix of a missing end, the requests and the
// overtime decided through the RPCs (a refusal opens the one-to-one meeting with its date), the monthly sheet through its steps to
// «مدفوع» (the «المرتبات» expenses + one withdrawal from the account picked), «إضافة عضو» with the temporary password shown once,
// the KPIs rated by hand, the settings row; ops (hr.view P) sees herself only and no money. Mock only; the dates follow today.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const OPS_ID = '00000000-0000-4000-8000-000000000002'; const M03 = '00000000-0000-4000-8000-000000000003';
const ACC_ID = '00000000-0000-4000-8000-000000000004'; const VF_ID = '00000000-0000-4000-8000-000000000005';
const T = hrToday(); const MK = T.slice(0, 7) + '-01';
const workday = (from, step) => { let d = addDays(from, step); while (dow(d) === 5 || dow(d) === 6) d = addDays(d, step); return d; };
const W1 = workday(T, -1); const NEXT = workday(addDays(T, 6), 1);
const AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const monLabel = (iso) => AR[Number(iso.slice(5, 7)) - 1] + ' ' + iso.slice(0, 4);
const dmy = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
const cairoMin = () => cairoClock().min;
const SEED = {
  hrMembers: [{ member_id: OPS_ID, hire_date: '2024-05-12' }, { member_id: M03 }, { member_id: ACC_ID }, { member_id: VF_ID, shift_start: '10:00', shift_end: '18:00' }],
  hrPay: [{ member_id: OPS_ID, salary: 12000, holdback: 1500, allowances: 500 }, { member_id: ACC_ID, salary: 9600, holdback: 1000, allowances: 0 }],
  hrAttendance: [{ member_id: ACC_ID, day: W1, in_at: hrAt(W1, '09:00'), out_at: null, source: 'clock' }],
  hrOvertime: [{ member_id: VF_ID, day: W1, start_at: hrAt(W1, '18:00'), end_at: hrAt(W1, '19:30'), minutes: 90, note: 'شحن الأوردرات المتأخرة', created_at: new Date(Date.now() - 2 * 3600000).toISOString() }],
  hrRequests: [{ member_id: ACC_ID, type: 'إجازة سنوية', from_day: NEXT, to_day: NEXT, note: 'ظرف عائلي' }],
  hrKpis: [{ member_id: ACC_ID, name: 'تقفيل اليومية في ميعادها', weight: 60, target: 100 }, { member_id: ACC_ID, name: 'أخطاء القيود', weight: 40, target: 2, inverse: true }],
  hrPayroll: [{ month: MK, status: 'مسودة' }],
};
let mock = null; let pageErrors = [];
// December adds the year-end leave payout to every line (0083: «تسوية آخر السنة» = pay); the payroll cases are about the month's sheet,
// so they carry the year-end over — the same numbers whatever the month the suite runs in (they failed every December)
const yearEndCarry = () => { const r = mock.settings.find((x) => x.section === 'hr'); if (r) r.data = { ...r.data, leaveYearEnd: 'carry' }; else mock.settings.push({ section: 'hr', data: { leaveYearEnd: 'carry' } }); };
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, SEED);
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});
async function openHr(page, email = ADMIN, hash = 'hr-team') { // the owner 12 Nov: «#hr» opens «نظرة عامة»; most cases start on the team
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((x) => { location.hash = x; }, hash);
  await expect(page.locator('#pg-hr')).toBeVisible();
}
const P = (page) => page.locator('#pg-hr');
const modal = (page, text) => page.locator('.modal[role=dialog]', { hasText: text });
async function pick(page, scope, id, label) { await scope.locator('#' + id).click(); await page.locator('[role=listbox] [role=option]', { hasText: label }).first().click(); }
async function date(scope, id, iso) { await scope.locator('#' + id).fill(dmy(iso)); await scope.locator('#' + id).press('Tab'); }
const calls = (fn) => mock.hr.calls.filter((c) => c.fn === fn);

test('«الموارد البشرية» is open: the team from the server (the table lists everyone the admin sees — the salary-less admin too; the tiles count the staff), today\'s state, no requests tab', async ({ page }) => {
  await openHr(page);
  const table = P(page).locator('.hr-table');
  await expect(table.locator('tbody tr')).toHaveCount(6); // decision 15: everyone the admin sees — the salary-less admin and the suspended viewer too; the tiles stay on the staff (4)
  for (const n of ['سارة أحمد', 'محمد علي', 'منى حسن', 'هدى سمير', 'صفوت كمال', 'مشاهد تجريبي']) await expect(table).toContainText(n);
  await expect(table.locator('tbody tr', { hasText: 'مشاهد تجريبي' })).toContainText('موقوف');
  const offToday = dow(T) === 5 || dow(T) === 6; const after17 = cairoMin() > 17 * 60; // no day of hers today: absent once her shift is over
  await expect(table.locator('tbody tr', { hasText: 'منى حسن' })).toContainText(offToday ? 'راحة أسبوعية' : after17 ? 'غائب' : 'انصراف ناقص أمس');
  // the owner 12 Nov (every table): the picture at the right with the name next to it, aligned to the start; a long name cut with «…»
  await expect(table.locator('thead th.c-person')).toHaveCount(1);
  expect(await table.locator('tbody tr td:has(> .mlink)').first().evaluate((td) => getComputedStyle(td).textAlign)).toBe('start');
  const cut = await table.locator('tbody tr .mlink b').first().evaluate((b) => { b.textContent = 'عبد القادر علي عبد القادر محمد الشرقاوي الكبير المصري'; return [getComputedStyle(b).textOverflow, b.scrollWidth > b.clientWidth]; });
  expect(cut).toEqual(['ellipsis', true]);
  await expect(table.locator('tbody tr .mlink b').nth(1)).toHaveAttribute('title', /\S/);
  // Safwat 6 Dec (2026-11-12-hr-rebuild.md decision 11): «الفريق» = the members' data; the day's attendance moved to «سجل الحضور والانصراف»
  // — the same table shape with the team's names
  for (const x of ['الدور', 'المدير المباشر', 'تاريخ التعيين', 'رصيد الإجازات', 'الحالة اليوم']) await expect(table.locator('thead')).toContainText(x);
  for (const x of ['الدوام', 'حضور', 'انصراف', 'ساعات اليوم', 'ساعات الشهر', 'أوفر تايم']) await expect(table.locator('thead')).not.toContainText(x);
  await P(page).getByRole('tab', { name: 'سجل الحضور والانصراف' }).click();
  const att = P(page).locator('.hr-table.hr-att');
  await expect(att.locator('tbody tr')).toHaveCount(6);
  for (const x of ['الدوام', 'حضور', 'انصراف', 'ساعات اليوم', 'ساعات الشهر', 'أوفر تايم', 'الحالة اليوم']) await expect(att.locator('thead')).toContainText(x);
  await expect(att.locator('tbody tr', { hasText: 'هدى سمير' })).toContainText('10:00 ص – 6:00 م');
  await expect(att.locator('tbody tr', { hasText: 'منى حسن' })).toContainText(offToday ? 'راحة أسبوعية' : after17 ? 'غائب' : 'انصراف ناقص أمس');
  await expect(P(page).locator('[role=tab]', { hasText: 'الطلبات' })).toHaveCount(0); // the rebuild: the requests live in «طلبات الفريق»
  // the owner 12 Nov: the day's cards moved to «نظرة عامة» (the team tab keeps its table)
  await expect(P(page).locator('[data-hr-today]')).toHaveCount(0);
  await P(page).getByRole('tab', { name: 'نظرة عامة' }).click();
  await expect(P(page).locator('[data-hr-today]')).toContainText('من 4');
  await expect(P(page).locator('[data-hr-today]')).toContainText('طلبات مستنية');
});

test('the owner 12 Nov — «نظرة عامة» first: the day\'s cards, the month (hours, overtime, requests, leave days), who is in, what waits for a decision, the leaves coming; «سجل الحركات» lists the HR rows of the activity log with who did them (hr.view F; ops never has the tab)', async ({ page }) => {
  await openHr(page, ADMIN, 'hr');
  await expect(page).toHaveURL(/#hr$|#hr-overview$/);
  await expect(P(page).locator('[role=tab][aria-selected=true]')).toContainText('نظرة عامة');
  const names = await P(page).locator('[role=tab]').allInnerTexts();
  expect(names.map((x) => x.trim()).slice(0, 6)).toEqual(['نظرة عامة', 'الفريق والحضور', 'المرتبات', 'التقييمات', 'التقارير', 'سجل الحركات']); // the rebuild (12 Nov)
  await expect(P(page).locator('[data-hr-today]')).toContainText('حاضرين دلوقتي');
  await expect(P(page).locator('[data-hr-month]')).toContainText('ساعات الشهر');
  await expect(P(page).locator('[data-hr-month]')).toContainText('أيام إجازة الشهر');
  await expect(P(page)).toContainText('مين في الدوام دلوقتي');
  const wait = P(page).locator('.card', { hasText: 'مستني قرار' });
  await expect(wait).toContainText('إجازة سنوية'); await expect(wait).toContainText('وقت إضافي');
  await expect(P(page)).toContainText('الإجازات الجاية');
  // a decision from the overview: the leave opens its details
  await wait.locator('tbody tr', { hasText: 'إجازة سنوية' }).click();
  await expect(modal(page, 'إجازة سنوية')).toBeVisible();
  await page.keyboard.press('Escape');
  // «سجل الحركات»: the HR rows (a manual attendance and a request) with the label, the kind and who did them; not the others
  mock.activityRows.push({ id: 9001, at: new Date(Date.now() - 3600e3).toISOString(), actor: ACC_ID, action: 'hr.request.create', entity: 'hr', entity_id: 'HR-0001', old_value: null, new_value: 'HR-0001' },
    { id: 9002, at: new Date().toISOString(), actor: '00000000-0000-4000-8000-000000000001', action: 'hr.attendance.manual', entity: 'hr', entity_id: OPS_ID, old_value: null, new_value: 'M02 ' + T },
    { id: 9003, at: new Date().toISOString(), actor: '00000000-0000-4000-8000-000000000001', action: 'vendor.create', entity: 'vendor', entity_id: 'x', old_value: null, new_value: 'مبتكر' });
  await P(page).getByRole('tab', { name: 'سجل الحركات' }).click();
  await expect(page).toHaveURL(/#hr-log$/);
  const log = P(page).locator('table.hr-log');
  await expect(log.locator('tbody tr')).toHaveCount(2);
  await expect(log.locator('tbody tr').first()).toContainText('تسجيل حضور يدوي');
  await expect(log.locator('tbody tr').first()).toContainText('الحضور');
  await expect(log.locator('tbody tr').first()).toContainText('سارة أحمد'); // «على» = the member
  await expect(log.locator('tbody tr').nth(1)).toContainText('قدّم طلب');
  await expect(log.locator('tbody tr').nth(1)).toContainText('منى حسن'); // «بواسطة»
  await expect(log).not.toContainText('مبتكر');
});

test('the owner 12 Nov — ops (hr.view P) has no «سجل الحركات» tab and «#hr-log» falls back to «نظرة عامة»', async ({ page }) => {
  await openHr(page, OPS, 'hr-log');
  await expect(P(page).locator('[role=tab]', { hasText: 'سجل الحركات' })).toHaveCount(0);
  await expect(P(page).locator('[role=tab][aria-selected=true]')).toContainText('نظرة عامة');
});

test('the attendance log: the month day by day, a missing end fixed by hand on that session (hr_attendance_close — decision 24) and the day closed', async ({ page }) => {
  await openHr(page);
  await P(page).getByRole('tab', { name: 'سجل الحضور والانصراف' }).click();
  // decision 11: the members' table first; ⋮ «سجل العضو» opens her day by day, «كل الأعضاء» goes back
  await P(page).locator('.hr-att tbody tr', { hasText: 'منى حسن' }).getByRole('button', { name: 'إجراءات منى حسن' }).click();
  await page.getByRole('menuitem', { name: 'سجل العضو' }).click();
  await expect(P(page).locator('[data-hr-att-back]')).toBeVisible();
  await expect(P(page).locator('.hr-att')).toHaveCount(0);
  await pick(page, P(page), 'log-m', 'العضو: منى حسن');
  if (W1.slice(0, 7) !== T.slice(0, 7)) { // comments decision 75: the month list is the system's period picker — last month by its own dates
    await P(page).locator('[data-hr-att-period] .date-field').click();
    const dp = page.locator('.dp.range'); await dp.getByLabel('من تاريخ').fill(dmy(W1.slice(0, 8) + '01')); await dp.getByLabel('من تاريخ').press('Tab');
    await dp.getByLabel('إلى تاريخ').fill(dmy(W1)); await dp.getByLabel('إلى تاريخ').press('Tab'); await dp.getByRole('button', { name: 'تحديث' }).click();
  }
  const row = P(page).locator('tbody tr', { hasText: 'انصراف ناقص' }).first();
  await expect(row).toContainText('9:00 ص'); // batch 2 decision 9: the 12-hour clock
  await row.getByRole('button', { name: 'تصحيح' }).click();
  const f = modal(page, 'تصحيح انصراف ناقص');
  await f.locator('#out').fill('17:30'); await f.locator('#reason').fill('نسيت أسجل');
  await expect(f.locator('#out')).toHaveValue('17:30'); await expect(f.locator('#reason')).toHaveValue('نسيت أسجل');
  await f.getByRole('button', { name: 'حفظ التصحيح' }).click();
  await expect(f).toBeHidden();
  const open = mock.hr.attendance.find((a) => a.member_id === ACC_ID && a.day === W1);
  expect(calls('hr_attendance_close').map((c) => [c.p_id, c.p_out, c.p_note])).toEqual([[open.id, '17:30', 'نسيت أسجل']]);
  expect(calls('hr_attendance_set')).toEqual([]); // the day's other sessions stay
  await expect(P(page).locator('tbody tr', { hasText: 'تصحيح' }).first()).toContainText('5:30 م');
  // 2026-12-06-teacher-everything.md phase 2b: every row of the table opens its member's log — the admin with no salary too (it did nothing)
  await P(page).locator('[data-hr-att-back]').click();
  await P(page).locator('.hr-att tbody tr', { hasText: 'صفوت كمال' }).getByRole('button', { name: 'إجراءات صفوت كمال' }).click();
  await page.getByRole('menuitem', { name: 'سجل العضو' }).click();
  await expect(P(page).locator('[data-hr-att-back]')).toBeVisible();
  await expect(P(page).getByRole('heading', { name: /سجل الحضور والانصراف — صفوت كمال/ })).toBeVisible();
});

test('the kit (decision 18 b): a form\'s first-field focus a tick later leaves a field already focused inside it — the text stays where it is typed', async ({ page }) => {
  await openHr(page);
  const focused = await page.evaluate(async () => {
    const K = window.IBKit; let a = '';
    K.form({ title: 'تجربة التركيز', values: {}, fields: (f, e, set) => [K.field.text('first', 'الأولى', f, e, set), K.field.text('second', 'التانية', f, e, set)], submit: () => true });
    document.getElementById('second').focus(); // focused before the tick (a busy page made it late)
    await new Promise((r) => setTimeout(r, 30)); a = document.activeElement && document.activeElement.id; return a;
  });
  expect(focused).toBe('second');
  await modal(page, 'تجربة التركيز').getByRole('button', { name: 'إلغاء' }).click();
  const first = await page.evaluate(async () => { // nothing focused inside: the first field, as before
    const K = window.IBKit; K.form({ title: 'تجربة التركيز 2', values: {}, fields: (f, e, set) => [K.field.text('first2', 'الأولى', f, e, set), K.field.text('second2', 'التانية', f, e, set)], submit: () => true });
    await new Promise((r) => setTimeout(r, 30)); return document.activeElement && document.activeElement.id;
  });
  expect(first).toBe('first2');
});

test('the rebuild: the requests are decided from «نظرة عامة › مستني قرار» — approve the leave in its popup, «ضيفه» part of the overtime from its own popup; «#hr-requests» lands on «نظرة عامة»', async ({ page }) => {
  await openHr(page, ADMIN, 'hr-requests');
  await expect(P(page).locator('[role=tab][aria-selected=true]')).toContainText('نظرة عامة');
  const wait = P(page).locator('.card', { hasText: 'مستني قرار' });
  await wait.locator('tbody tr', { hasText: 'إجازة سنوية' }).click();
  await modal(page, 'تفاصيل طلب').getByRole('button', { name: 'موافقة' }).click();
  await expect.poll(() => calls('hr_request_decide').map((c) => c.p_decision)).toEqual(['موافق']);
  await expect(wait.locator('tbody tr', { hasText: 'إجازة سنوية' })).toHaveCount(0);
  // the overtime: its popup → «ضيفه» 45 of the 90 minutes
  await wait.locator('tbody tr', { hasText: 'وقت إضافي' }).click();
  const d = modal(page, 'وقت إضافي — هدى سمير');
  await expect(d).toContainText('شحن الأوردرات المتأخرة');
  await d.getByRole('button', { name: 'ضيفه', exact: true }).click();
  const f = modal(page, 'ضيف الوقت الإضافي');
  await f.getByRole('radio', { name: 'جزء منه' }).click();
  await f.locator('#minutes').fill('45');
  await f.getByRole('button', { name: 'ضيفه', exact: true }).click();
  await expect(f).toBeHidden();
  expect(calls('hr_overtime_decide').map((c) => [c.p_decision, c.p_minutes])).toEqual([['add', 45]]);
  expect(mock.hr.overtime[0]).toMatchObject({ status: 'اتضاف', paid_minutes: 45, pay_month: W1.slice(0, 7) + '-01' });
  // «كل الطلبات» → «طلبات الفريق»
  await wait.locator('[data-hr-all-requests]').click();
  await expect(page).toHaveURL(/#tickets/);
});

test('«متضيفهوش» from the overtime\'s popup: the refusal with its reason, the meeting the server opened gets its date (اتحدد ميعاد)', async ({ page }) => {
  await openHr(page, ADMIN, 'hr');
  await P(page).locator('.card', { hasText: 'مستني قرار' }).locator('tbody tr', { hasText: 'وقت إضافي' }).click();
  await modal(page, 'وقت إضافي — هدى سمير').getByRole('button', { name: 'متضيفهوش' }).click();
  const f = modal(page, 'متضيفهوش');
  await f.locator('#why').fill('مش متفق عليه قبلها');
  await date(f, 'date', NEXT);
  await f.getByRole('button', { name: 'متضيفهوش وحدد الميتنج' }).click();
  await expect(f).toBeHidden();
  expect(calls('hr_overtime_decide').map((c) => [c.p_decision, c.p_reason])).toEqual([['reject', 'مش متفق عليه قبلها']]);
  await expect.poll(() => mock.hr.meetings.map((x) => [x.ref, x.status, x.day, x.time_text])).toEqual([['OT-1', 'اتحدد ميعاد', NEXT, '10:00']]);
});

test('the rebuild — «المرتبات»: the month\'s lines; ⋮ «تحويل المرتب» for one (early = its reason); «تحويل المرتبات» shows the rest with the totals and pays them = an «المرتبات» expense each + one withdrawal; then locked', async ({ page }) => {
  yearEndCarry();
  await openHr(page, ADMIN, 'hr-payroll');
  const sheet = P(page).locator('table.hr-pay');
  // ش31 (the owner 16 Nov — «حط كل الفريق حتي الادمنز و المالك»): the paid lines, then every other active member as «مالوش مرتب»
  await expect(sheet.locator('tbody tr').filter({ hasNotText: 'مالوش مرتب' })).toHaveCount(2);
  await expect(sheet.locator('tbody tr', { hasText: 'مالوش مرتب' }).first()).toBeVisible();
  await expect(sheet.locator('tbody tr', { hasText: 'مالوش مرتب' }).filter({ hasText: /سارة أحمد|منى حسن/ })).toHaveCount(0);
  await expect(sheet.locator('tbody tr', { hasText: 'سارة أحمد' })).toContainText('11,000'); // 12000 − 1500 + 500
  await expect(sheet.locator('tbody tr', { hasText: 'منى حسن' })).toContainText('8,600');
  // one member first: before the pay day (28) the reason is a must
  const early = Number(T.slice(8, 10)) < 28;
  await sheet.locator('tbody tr', { hasText: 'منى حسن' }).getByRole('button', { name: /إجراءات/ }).click();
  await page.getByRole('menuitem', { name: 'تحويل المرتب' }).click();
  const one = modal(page, 'تحويل مرتب منى حسن');
  if (early) { await one.getByRole('button', { name: 'حوّل المرتب' }).click(); await expect(one).toContainText('اكتب سبب التحويل المبكر'); await one.locator('#reason').fill('ظرف عائلي'); }
  await one.getByRole('button', { name: 'حوّل المرتب' }).click();
  await expect(one).toBeHidden();
  expect(calls('hr_pay_member').map((c) => [c.p_member, c.p_account, c.p_reason])).toEqual([[ACC_ID, 'حساب البنك', early ? 'ظرف عائلي' : null]]);
  await expect(sheet.locator('tbody tr', { hasText: 'منى حسن' })).toContainText('اتحوّل');
  // the rest in one step: the popup lists who is left, the totals and the grand total
  await P(page).locator('[data-hr-transfer]').click();
  const f = modal(page, 'تحويل المرتبات');
  await expect(f.locator('table tbody tr')).toHaveCount(1);
  await expect(f.locator('[data-hr-transfer-sum]')).toContainText('إجمالي المرتبات');
  await expect(f.locator('[data-hr-transfer-sum]')).toContainText('الإجمالي اللي هيتحوّل');
  await expect(f.locator('[data-hr-transfer-sum]')).toContainText('11,000');
  await f.getByRole('button', { name: /^حوّل 11,000/ }).click();
  await expect(f).toBeHidden();
  await expect(P(page).locator('[data-hr-transfer]')).toBeDisabled();
  expect(mock.acc.acc_expenses.map((e) => [e.category, e.beneficiary, e.amount])).toEqual([['المرتبات', 'منى حسن', 8600], ['المرتبات', 'سارة أحمد', 11000]]);
  expect(mock.acc.acc_account_moves.map((m) => [m.account, m.direction, m.amount])).toEqual([['حساب البنك', 'withdraw', 8600], ['حساب البنك', 'withdraw', 11000]]);
  expect(calls('hr_payroll_transfer').map((c) => c.p_account)).toEqual(['حساب البنك']);
  expect((mock.hr.payroll.find((x) => x.month === MK) || {}).status).toBe('مدفوع');
});

test('the rebuild — ⋮ «تحويل سلفة» (all of it off this month: an approved advance + the money out) and «تصحيح الأوفر تايم» (minutes less, its reason) — the month\'s line follows', async ({ page }) => {
  yearEndCarry();
  await openHr(page, ADMIN, 'hr-payroll');
  const row = () => P(page).locator('table.hr-pay tbody tr', { hasText: 'سارة أحمد' });
  await expect(row()).toContainText('11,000');
  await row().getByRole('button', { name: /إجراءات/ }).click();
  await page.getByRole('menuitem', { name: 'تحويل سلفة' }).click();
  const f = modal(page, 'تحويل سلفة');
  await f.locator('#amount').fill('2000'); await f.locator('#reason').fill('مصاريف علاج');
  await f.getByRole('button', { name: 'حوّل السلفة' }).click();
  await expect(f).toBeHidden();
  expect(calls('hr_advance_give').map((c) => [c.p_member, c.p_amount, c.p_account])).toEqual([[OPS_ID, 2000, 'حساب البنك']]);
  expect(mock.hr.requests.filter((r) => r.type === 'سُلفة').map((r) => [r.status, r.pay_from])).toEqual([['موافق', MK]]);
  await expect(row()).toContainText('9,000'); // 11,000 − 2,000 this month
  expect(mock.acc.acc_account_moves.map((m) => [m.amount, m.note])).toEqual([[2000, expect.stringMatching(/^سلفة HR-/)]]);
  // the overtime fix: 1:30 more (it was recorded short)
  await row().getByRole('button', { name: /إجراءات/ }).click();
  await page.getByRole('menuitem', { name: 'تصحيح الأوفر تايم' }).click();
  const o = modal(page, 'تصحيح الأوفر تايم');
  await o.locator('#hours').fill('1'); await o.locator('#minutes').fill('30'); await o.locator('#reason').fill('اتسجل ناقص يوم الجرد');
  await o.getByRole('button', { name: 'سجّل التصحيح' }).click();
  await expect(o).toBeHidden();
  expect(calls('hr_ot_adjust_add').map((c) => [c.p_member, c.p_month, c.p_minutes])).toEqual([[OPS_ID, MK, 90]]);
  await expect(row()).toContainText('9,093.75'); // + 90 minutes at 12000/24/8 = 62.5/h → 93.75
});

test('the rebuild — «التقييمات»: the month (the attendance automatic; «قيّم» with the month\'s tasks in front of the manager, the performance and the communication out of 5 → hr_evaluate), and the quarter from its months', async ({ page }) => {
  await openHr(page, ADMIN, 'hr-evals');
  const t = P(page).locator('table.hr-evals');
  await expect(t.locator('tbody tr')).toHaveCount(4);
  await t.locator('tbody tr', { hasText: 'منى حسن' }).locator('[data-hr-rate]').click();
  const f = modal(page, 'تقييم منى حسن');
  await expect(f).toContainText('الحضور (تلقائي)');
  await expect(f.locator('[data-hr-rate-tasks]')).toContainText('مهام خلصت');
  await f.getByRole('button', { name: 'حفظ التقييم' }).click();
  await expect(f).toContainText('اختار تقييم الأداء');
  await f.locator('#ev-perf [data-star="4"]').click(); await f.locator('#ev-comm [data-star="5"]').click();
  await f.getByRole('button', { name: 'حفظ التقييم' }).click();
  await expect(f).toBeHidden();
  // 0155: the items' scores (the default items — التواصل / الأداء) → hr_evaluate with p_scores
  expect(calls('hr_evaluate').map((c) => [c.p_member, c.p_month, c.p_scores])).toEqual([[ACC_ID, MK, { perf: 4, comm: 5 }]]);
  const r = t.locator('tbody tr', { hasText: 'منى حسن' });
  await expect(r.locator('[data-hr-eval-items]')).toContainText('التواصل 5'); await expect(r.locator('[data-hr-eval-items]')).toContainText('الأداء 4');
  await P(page).getByRole('tab', { name: 'التقييم الربع سنوي' }).click();
  await expect(P(page).locator('table.hr-evals-q tbody tr', { hasText: 'منى حسن' })).toContainText('1 / 3');
});

test('«إضافة عضو» (decision 14): team-admin makes the login and mails the set-your-password link — the modal says so, no password anywhere; «ابعت إيميل الباسورد تاني» from the row menu', async ({ page }) => {
  await openHr(page);
  await P(page).getByRole('button', { name: 'إضافة عضو' }).click();
  const f = modal(page, 'إضافة عضو');
  await expect(f).toContainText('هيوصله إيميل بلينك يعمل منه الباسورد');
  await f.locator('#name').fill('كريم سامي'); await f.locator('#title').fill('مصوّر منتجات');
  await f.locator('#email').fill('karim.dev@ibtekr.local'); await f.locator('#phone').fill('01012345678');
  await date(f, 'hire', T);
  await f.locator('#salary').fill('9000'); await f.locator('#holdback').fill('1000');
  await f.getByRole('button', { name: 'إضافة وعمل الحساب' }).click();
  await expect(f).toBeHidden();
  const ok = modal(page, 'اتبعت الإيميل');
  await expect(ok).toContainText('لينك يعمل منه الباسورد'); await expect(ok.locator('[data-mailed-to]')).toHaveText('karim.dev@ibtekr.local');
  await expect(ok.locator('[data-temp-password]')).toHaveCount(0);
  expect(mock.hr.mails).toEqual([{ to: 'karim.dev@ibtekr.local', kind: 'invite' }]);
  expect(calls('team-admin').map((c) => c.action)).toEqual(['member_create']);
  expect(mock.hr.writes.filter((w) => w.table === 'hr_pay').map((w) => [w.salary, w.holdback])).toEqual([[9000, 1000]]);
  await ok.getByRole('button', { name: 'تمام' }).click();
  await expect(P(page).locator('.hr-table')).toContainText('كريم سامي');
  // the mail again from the row menu (an active member who is not me)
  await P(page).locator('.hr-table tbody tr', { hasText: 'كريم سامي' }).getByRole('button', { name: 'إجراءات كريم سامي' }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'ابعت إيميل الباسورد تاني' }).first().click();
  await modal(page, 'ابعت إيميل الباسورد تاني').getByRole('button', { name: 'ابعت' }).click();
  await expect(page.locator('.toast.show')).toContainText('اتبعت الإيميل لـ كريم سامي');
  expect(mock.hr.mails.length).toBe(2); expect(calls('team-admin').map((c) => c.action)).toEqual(['member_create', 'member_invite']);
  // decision 15: «حذف العضو نهائي» — the new member left no trace, so the row goes; a member with a trace is refused with the table
  await P(page).locator('.hr-table tbody tr', { hasText: 'كريم سامي' }).getByRole('button', { name: 'إجراءات كريم سامي' }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'حذف العضو نهائي' }).first().click();
  const del = modal(page, 'حذف كريم سامي نهائي؟'); await expect(del).toContainText('مافيش رجوع');
  await del.getByRole('button', { name: 'احذف نهائي' }).click();
  await expect(page.locator('.toast.show')).toContainText('اتحذف كريم سامي نهائي');
  await expect(P(page).locator('.hr-table')).not.toContainText('كريم سامي');
  expect(mock.profiles.some((p) => p.email === 'karim.dev@ibtekr.local')).toBe(false);
  expect(mock.activityRows.filter((r) => r.action === 'hr.member.delete').map((r) => r.new_value)).toEqual(['كريم سامي']);
  mock.activityRows.push({ id: 900, at: new Date().toISOString(), actor: OPS_ID, action: 'auth.login', entity: 'profile', entity_id: OPS_ID, new_value: null });
  await P(page).locator('.hr-table tbody tr', { hasText: 'سارة أحمد' }).getByRole('button', { name: 'إجراءات سارة أحمد' }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'حذف العضو نهائي' }).first().click();
  await modal(page, 'حذف سارة أحمد نهائي؟').getByRole('button', { name: 'احذف نهائي' }).click();
  await expect(page.locator('.toast.show')).toContainText('العضو له سجل في «سجل النشاط» — اوقفه بدل ما تمسحه');
  await expect(P(page).locator('.hr-table')).toContainText('سارة أحمد');
});

test('«إضافة عضو» without Resend: the temporary password shows once (not in any log)', async ({ page }) => {
  mock = await installSupabaseMock(page, { ...SEED, hrResend: false });
  await openHr(page);
  await P(page).getByRole('button', { name: 'إضافة عضو' }).click();
  const f = modal(page, 'إضافة عضو');
  await f.locator('#name').fill('كريم سامي'); await f.locator('#title').fill('مصوّر منتجات');
  await f.locator('#email').fill('karim.dev@ibtekr.local'); await f.locator('#phone').fill('01012345678');
  await date(f, 'hire', T);
  await f.locator('#salary').fill('9000'); await f.locator('#holdback').fill('1000');
  await f.getByRole('button', { name: 'إضافة وعمل الحساب' }).click();
  await expect(f).toBeHidden(); // phase 13 decision 13 (the owner): the popup closes on the click; the password modal follows the answer
  const pw = modal(page, 'الباسورد المؤقت');
  await expect(pw).toContainText('بيظهر مرة واحدة بس');
  await expect(pw.locator('[data-temp-password]')).toHaveText('mock-temp-1');
  expect(calls('team-admin').map((c) => c.action)).toEqual(['member_create']);
  expect(mock.hr.writes.filter((w) => w.table === 'hr_pay').map((w) => [w.salary, w.holdback])).toEqual([[9000, 1000]]);
  expect(JSON.stringify(mock.activityRows)).not.toContain('mock-temp-1');
  await pw.getByRole('button', { name: 'تمام' }).click();
  await expect(P(page).locator('.hr-table')).toContainText('كريم سامي');
});

// Safwat 7 Dec (docs/superpowers/plans/2026-12-07-dev-alerts.md decision 4 — the race behind this file's settings test under load): a page
// drawn again while the member types (late data: ib:directory / ib:settings) keeps the field — its focus, its caret and what was typed
test('a render that lands while typing keeps the field: focus, caret and the typed text (the pay day, 2 → render → 5 = 25)', async ({ page }) => {
  await openHr(page, ADMIN, 'hr');
  await page.evaluate(() => { location.hash = 'settings-hr'; });
  const S = page.locator('[data-hr-settings]');
  const day = S.locator('#hs-payday');
  await day.fill('');
  await day.pressSequentially('2');
  await page.evaluate(() => document.dispatchEvent(new Event('ib:directory'))); // the settings page draws itself again
  await page.keyboard.type('5');
  await expect(day).toHaveValue('25');
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('hs-payday');
});

test('the rebuild — the HR settings live in «الإعدادات › الموارد البشرية» (#hr-settings lands there): the pay day, the bonus bar and the year\'s end saved with «حفظ»; a holiday added at once', async ({ page }) => {
  await openHr(page, ADMIN, 'hr');
  await page.evaluate(() => { location.hash = 'hr-settings'; });
  await expect(page).toHaveURL(/#settings-hr$/);
  const S = page.locator('[data-hr-settings]');
  await expect(S.locator('[data-hs-day][aria-checked=true]')).toHaveText(['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس']); // owner batch 14 Nov decision 7: the work days are editable chips
  await S.locator('#hs-payday').fill('25');
  // 0155 (the meeting of 23 Nov phase 7): the bonus bar is gone — the point of «قواعد التقييم والبونص» instead
  await S.locator('#hs-ev-point').fill('15');
  await expect(async () => { await S.getByRole('radio', { name: /يترحّل/ }).click(); await expect(S.getByRole('radio', { name: /يترحّل/ })).toHaveAttribute('aria-checked', 'true', { timeout: 1000 }); }).toPass();
  await expect(S.locator('#hs-payday')).toHaveValue('25');
  await page.locator('[data-set-save]').first().click();
  await expect.poll(() => ((mock.settings.find((x) => x.section === 'hr') || {}).data || {})).toMatchObject({ payDay: 25, leaveYearEnd: 'carry', evalRules: { point: 15 } });
  await S.locator('[data-hs-holiday]').click();
  const f = modal(page, 'إضافة عطلة');
  await f.locator('#name').fill('عيد تجريبي'); await date(f, 'date', NEXT);
  await f.getByRole('button', { name: 'إضافة' }).click();
  await expect(f).toBeHidden();
  expect(mock.hr.holidays.map((x) => [x.name, x.day, x.status])).toEqual([['عيد تجريبي', NEXT, 'متوقع']]);
  await expect(S).toContainText('عيد تجريبي');
  // the card on the settings hub
  await page.locator('[data-set-back]').click();
  await expect(page.locator('[data-set-card="hr"]')).toContainText('يوم الصرف 25');
});
test('ops (hr.view P, no team of her own, no salaries): herself only, no «المرتبات» tab and no admin buttons; «التقييمات» lists her without «قيّم» (never her own month)', async ({ page }) => {
  await openHr(page, OPS);
  await expect(P(page).locator('.hr-table tbody tr')).toHaveCount(1);
  await expect(P(page).locator('.hr-table')).toContainText('سارة أحمد');
  await expect(P(page).getByRole('button', { name: 'إضافة عضو' })).toHaveCount(0);
  await expect(P(page).getByRole('button', { name: 'تسجيل حضور يدوي' })).toHaveCount(0);
  await expect(P(page).locator('[role=tab]', { hasText: 'المرتبات' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'التقييمات' }).click();
  await expect(P(page).locator('table.hr-evals tbody tr')).toHaveCount(1);
  await expect(P(page).locator('table.hr-evals [data-hr-rate]')).toHaveCount(0);
  await expect(P(page).locator('table.hr-evals')).not.toContainText('البونص');
});
test('every tab and sub-tab draws without a page error (the calendar, the payroll, the evaluations, the staff reports, the log)', async ({ page }) => {
  await openHr(page);
  const tab = (name) => page.getByRole('tab', { name });
  for (const sub of ['سجل الحضور والانصراف', 'تقويم الفريق', 'الفريق']) { await P(page).getByRole('tab', { name: sub, exact: true }).click(); await expect(P(page).locator('.panel')).toBeVisible(); }
  await expect(P(page)).toContainText('هدى سمير');
  await P(page).getByRole('tab', { name: 'تقويم الفريق' }).click();
  await P(page).getByRole('button', { name: 'التالي ›' }).click(); await P(page).getByRole('button', { name: 'النهارده' }).click();
  await expect(P(page).locator('.tcal2 .tc-row')).toHaveCount(5); // the head + the 4 members
  await tab('المرتبات').click(); await expect(P(page).locator('[data-hr-pay-cards]')).toBeVisible();
  await tab('التقييمات').click(); await expect(P(page).locator('[data-hr-eval-cards]')).toBeVisible();
  await P(page).getByRole('tab', { name: 'التقييم الربع سنوي' }).click(); await expect(P(page).locator('table.hr-evals-q')).toBeVisible();
  await tab('التقارير').click(); await expect(P(page).locator('[data-staff="absence"], [data-staff="rating"]').first()).toBeVisible(); // the reports page's «تقارير الموظفين» (T8)
  await tab('سجل الحركات').click(); await expect(P(page).locator('.panel')).toBeVisible();
});

test('owner batch 14 Nov decision 13 — the evaluation ⋮: a low month offers a meeting / a warning / a plan, a high one a thanks / a bonus; the meeting opens a team request with the time only; the member sees it all in «ملفي › أدائي»', async ({ page }) => {
  // منى حسن: performance 1, communication 2 → under the bar (3); سارة أحمد: 5 and 5 with no working day asked yet (hired later) → 5
  mock.hr.members.find((x) => x.member_id === OPS_ID).hire_date = addDays(T, 40);
  mock.hr.evaluations.push({ member_id: ACC_ID, month: MK, performance: 1, communication: 2, note: null, rated_by: null, rated_at: new Date().toISOString() },
    { member_id: OPS_ID, month: MK, performance: 5, communication: 5, note: null, rated_by: null, rated_at: new Date().toISOString() });
  await openHr(page, ADMIN, 'hr-evals');
  const t = P(page).locator('table.hr-evals');
  const menu = async (name) => { await t.locator('tbody tr', { hasText: name }).getByRole('button', { name: 'إجراءات تقييم ' + name }).click(); return page.locator('[role=menu]').last(); };
  let m = await menu('منى حسن');
  for (const x of ['حدد ميتنج', 'ابعت إنذار', 'خطة تحسين']) await expect(m.getByRole('menuitem', { name: x })).toBeVisible();
  await expect(m.getByRole('menuitem', { name: 'ابعت شكر' })).toHaveCount(0);
  await m.getByRole('menuitem', { name: 'ابعت إنذار' }).click();
  let f = modal(page, 'ابعت إنذار — منى حسن');
  await f.getByRole('button', { name: 'ابعت الإنذار' }).click();
  await expect(f).toContainText('اكتب سبب الإنذار');
  await f.locator('#body').fill('القيود اتأخرت أكتر من مرة');
  await f.getByRole('button', { name: 'ابعت الإنذار' }).click();
  await expect(f).toBeHidden();
  m = await menu('منى حسن'); await m.getByRole('menuitem', { name: 'حدد ميتنج' }).click();
  f = modal(page, 'حدد ميتنج — منى حسن');
  await expect(f).toContainText('من غير التقييم');
  await date(f, 'day', addDays(T, 2));
  await f.locator('#body').fill('نراجع القيود');
  await f.getByRole('button', { name: 'حدد الميتنج' }).click();
  await expect(f).toBeHidden();
  const notes = calls('hr_member_note_add');
  expect(notes.map((c) => [c.p_member, c.p_kind, c.p_period])).toEqual([[ACC_ID, 'warning', MK.slice(0, 7)], [ACC_ID, 'meeting', MK.slice(0, 7)]]);
  expect(cairoDayOf(notes[1].p_due) <= addDays(T, 2)).toBe(true);
  // the request: to the member's role with the time only (no rating, no agenda); the bell to the member
  const tk = mock.tickets.find((x) => x.title.startsWith('ميتنج فردي — منى حسن'));
  expect(tk && tk.assignee_role).toBe('الحسابات');
  expect(tk.title + tk.description).not.toMatch(/تقييم|القيود/);
  expect(mock.alerts.filter((a) => a.kind === 'hr.note').map((a) => a.user_id)).toEqual([ACC_ID, ACC_ID]);
  m = await menu('منى حسن'); await m.getByRole('menuitem', { name: 'اللي اتبعت (2)' }).click();
  f = modal(page, 'اللي اتبعت لـ منى حسن');
  await expect(f.locator('[data-hr-notes]')).toContainText('إنذار'); await expect(f.locator('[data-hr-notes]')).toContainText('ميتنج فردي');
  await f.locator('.btn', { hasText: 'إغلاق' }).click(); await expect(f).toBeHidden();
  // the high row: a thanks and the payroll bonus popup with its line named
  m = await menu('سارة أحمد');
  await expect(m.getByRole('menuitem', { name: 'ابعت إنذار' })).toHaveCount(0);
  await m.getByRole('menuitem', { name: 'أضف مكافأة' }).click();
  f = modal(page, 'مكافأة / خصم');
  await expect(f.locator('#label')).toHaveValue('مكافأة تقييم ' + monLabel(MK));
  await page.keyboard.press('Escape'); await expect(f).toBeHidden();
  m = await menu('سارة أحمد'); await m.getByRole('menuitem', { name: 'ابعت شكر' }).click();
  f = modal(page, 'ابعت شكر — سارة أحمد');
  await f.getByRole('button', { name: 'ابعت الشكر' }).click();
  await expect(f).toBeHidden();
  expect(calls('hr_member_note_add').map((c) => [c.p_member, c.p_kind])).toContainEqual([OPS_ID, 'thanks']);
  // the quarter rows carry the ⋮ too
  await P(page).getByRole('tab', { name: 'التقييم الربع سنوي' }).click();
  await expect(P(page).locator('table.hr-evals-q tbody tr', { hasText: 'منى حسن' }).getByRole('button', { name: 'إجراءات تقييم منى حسن' })).toBeVisible();
  // منى herself: «ملفي › أدائي» lists what was sent
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { window.IBAuth.signOut(); })]); // the SIGNED_OUT reloads the page first
  await expect(page.locator('#lg-id')).toBeVisible(); await page.fill('#lg-id', 'accounts.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'profile-performance'; });
  const pf = page.locator('table.pf-notes');
  await expect(pf.locator('tbody tr')).toHaveCount(2);
  await expect(pf).toContainText('القيود اتأخرت أكتر من مرة'); await expect(pf).toContainText('ميتنج فردي');
});

test('ش31 (the owner 16 Nov): «المرتبات» lists the whole team — the paid lines and every other active member (the admins too) as «مالوش مرتب» with «حدد المرتب»; «الحسابات» (sensitive.salaries F — 0115) opens «الموارد البشرية › المرتبات» too', async ({ page }) => {
  await openHr(page, ADMIN, 'hr-payroll');
  const sheet = P(page).locator('table.hr-pay');
  await expect(sheet.locator('tbody tr', { hasText: 'سارة أحمد' })).toContainText('11,000');
  const none = sheet.locator('tbody tr', { hasText: 'مالوش مرتب' });
  expect(await none.count()).toBeGreaterThanOrEqual(2);
  await expect(none.filter({ hasText: /مدير|أدمن|Admin/ }).first()).toBeVisible(); // an admin is on the sheet as well
  await none.first().getByRole('button', { name: /إجراءات/ }).click();
  await expect(page.getByRole('menuitem', { name: 'حدد المرتب' })).toBeVisible();
  await page.keyboard.press('Escape');
  // «الحسابات» signs in: the HR page is in the menu for the salaries, and the sheet shows the same lines
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { window.IBAuth.signOut(); })]);
  await expect(page.locator('#lg-id')).toBeVisible(); await page.fill('#lg-id', 'accounts.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await expect(page.locator('.sidebar .nav-item[data-page="hr"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'hr-payroll'; });
  await expect(P(page).locator('table.hr-pay tbody tr', { hasText: 'سارة أحمد' })).toContainText('11,000');
});

// agents-brain decision 22 (the owner 22 Nov — «صلّحها في الأصلي دلوقتي»): «تحويل المرتب» asked of an assistant (open_form salary_pay)
// opens the payroll's own «تحويل مرتب <العضو>» popup — the member's slip is found by the member's code (it never was: the popup
// always said the sheet was still loading); a member with no line on the sheet is said; nothing is paid before the popup's button.
test('decision 22 — «تحويل المرتب» from an assistant: the payroll popup of the member named opens (from another page too); no line = said; nothing paid before its button', async ({ page }) => {
  await openHr(page, ADMIN, 'hr-team');
  expect(await page.evaluate(() => window.IBAiAction('open_form', { form: 'salary_pay', values: { member: 'منى حسن' } }))).toBe('form salary_pay');
  const one = modal(page, 'تحويل مرتب منى حسن'); await expect(one).toBeVisible({ timeout: 10000 }); await expect(one.getByRole('button', { name: 'حوّل المرتب' })).toBeVisible();
  await expect(page).toHaveURL(/#hr-team/); expect(calls('hr_pay_member')).toEqual([]); // agent-chat-flows decision 2: over the page the member is on
  await one.getByRole('button', { name: 'إلغاء' }).click(); await expect(one).toBeHidden();
  // a member with no salary has no line on the sheet: said outright, no popup, and not «the sheet is still loading»
  const none = await page.evaluate(() => { const m = window.IBHR.everyone().find((x) => !(x.salary > 0) && x.status !== 'suspended'); try { window.IBAiAction('open_form', { form: 'salary_pay', values: { member: m.name } }); return 'opened'; } catch (e) { return e.message.replace(m.name, '<الاسم>'); } });
  // over this page (agent-chat-flows decision 2) the sheet may still be reading: the same words then come in a toast once it is in
  if (none === 'opened') await expect(page.locator('.toast.show')).toContainText('مالوش سطر في كشف الشهر ده', { timeout: 10000 });
  else expect(none).toBe('<الاسم> مالوش سطر في كشف الشهر ده');
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(0);
  expect(calls('hr_pay_member')).toEqual([]);
});

test('Safwat 13 Dec — «رصيد الإجازات السنوي للموظفين و المديرين» in «الإجازات»: each number written on its group with «حفظ»; a later save leaves a member\'s own days', async ({ page }) => {
  await openHr(page, ADMIN, 'hr');
  await page.evaluate(() => { location.hash = 'settings-hr'; });
  const S = page.locator('[data-hr-settings]');
  const box = S.locator('[data-hs-annual]');
  await expect(box).toBeVisible();
  // the two numbers sit inside the «الإجازات» card
  await expect(S.locator(':is(section, .card):has([data-hs-annual])').last()).toContainText('+ نوع إجازة');
  const emp = S.locator('#hs-annual-emp'); const mgr = S.locator('#hs-annual-mgr');
  await expect(emp).toHaveValue('20'); await expect(mgr).toHaveValue('24'); // Safwat 13 Dec: the defaults
  // «السبت محسوب من الإجازة» — off by default, saved with the page
  const sat = S.locator('#hs-leave-sat');
  await expect(sat).toHaveAttribute('aria-checked', 'false');
  await sat.click(); await expect(sat).toHaveAttribute('aria-checked', 'true');
  await emp.fill('25'); await mgr.fill('30');
  await page.locator('[data-set-save]').first().click();
  await expect.poll(() => JSON.stringify(((mock.settings.find((x) => x.section === 'hr') || {}).data || {}).annualLeave)).toBe(JSON.stringify({ employee: 25, manager: 30 }));
  expect(((mock.settings.find((x) => x.section === 'hr') || {}).data || {}).leaveSat).toBe(true);
  const BOSS = '00000000-0000-4000-8000-000000000001'; // the admin role = managers
  const days = (id) => Number((mock.hr.members.find((x) => x.member_id === id) || {}).leave_days);
  await expect.poll(() => days(BOSS)).toBe(30);
  await expect.poll(() => mock.hr.members.filter((x) => x.member_id !== BOSS).every((x) => Number(x.leave_days) === 25)).toBe(true);
  await expect(page.locator('.toast.show')).toContainText('رصيد الإجازات السنوي اتحدّث');
  // a later save that never touches them leaves a member's own days
  const other = mock.hr.members.find((x) => x.member_id !== BOSS); other.leave_days = 33;
  await expect(page.locator('.save-bar')).toHaveCount(0);
  await S.locator('#hs-payday').fill('26');
  await page.locator('[data-set-save]').first().click();
  await expect.poll(() => ((mock.settings.find((x) => x.section === 'hr') || {}).data || {}).payDay).toBe(26);
  expect(other.leave_days).toBe(33);
  await expect(S.locator('#hs-annual-mgr')).toHaveValue('30');
});
