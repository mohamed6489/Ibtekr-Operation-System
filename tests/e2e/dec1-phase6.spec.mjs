import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { hrToday } from './hr-mock.mjs';
import { addMonths as addMonthsOf } from './cairo.mjs';

// Dec 1 phase 6 (Safwat [comment 1] — docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 6, 0196): the salaries table.
// «البونص» is a number for every member (the quarter's payout in its last month — in the net; the month's own bonus in the others — out
// of it), an empty «الأوفر تايم» / «إضافات» / «خصومات وسلف» is 0, the heading reads «خصومات وسلف», and ⋮ «تعديل الأرقام» sets any of the
// row's six numbers by hand — «للشهر ده بس» or «عام للموظف» (the member's file, for the numbers that have a field there) — logged with
// the old and the new value; a salary already transferred shows the action locked and the server refuses it.
// Mock only. The months are the quarter before this one (its first month = «M1», the second = «M2» inside the quarter, the third = «M3»,
// its last month) — always past, and near enough for the page's rows (it loads the last 400 days of transfers) — so the suite reads
// the same whatever the day it runs on. SHOTS=1 writes the phase's screenshots.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const OPS_ID = '00000000-0000-4000-8000-000000000002'; const ACC_ID = '00000000-0000-4000-8000-000000000004'; const M03 = '00000000-0000-4000-8000-000000000003';
const addMonths = (iso, n) => addMonthsOf(iso, n) + '-01'; // the first day of the month n months away (cairo.mjs: calendar arithmetic)
const T = hrToday(); const Q0 = addMonths(T, -((Number(T.slice(5, 7)) - 1) % 3) - 3); // the first month of the quarter before this one
const JAN = Q0; const FEB = addMonths(Q0, 1); const MAR = addMonths(Q0, 2); // M1 · M2 (inside the quarter) · M3 (the quarter's last month — the payout)
const AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const monLabel = (iso) => AR[Number(iso.slice(5, 7)) - 1] + ' ' + iso.slice(0, 4);
const SHOTS = process.env.SHOTS ? path.resolve(import.meta.dirname, '../../docs/requests/2026-12-01/shots/phase-6') : '';
const SEED = {
  hrMembers: [{ member_id: OPS_ID, hire_date: '2024-05-12' }, { member_id: ACC_ID, hire_date: '2024-05-12' }, { member_id: M03 }],
  // سارة أحمد: 12000 of which 1500 held for the bonus, 500 fixed allowances · منى حسن: 9600 of which 1000 held
  hrPay: [{ member_id: OPS_ID, salary: 12000, holdback: 1500, allowances: 500 }, { member_id: ACC_ID, salary: 9600, holdback: 1000, allowances: 0 }],
  // January: سارة evaluated (no attendance 0 · communication 5 · performance 5 → 3.75 → 75% of 1500 = 1125); منى never evaluated
  hrEvaluations: [{ member_id: OPS_ID, month: JAN, performance: 5, communication: 5 }],
};
let mock = null; let pageErrors = [];
test.use(SHOTS ? { deviceScaleFactor: 2, viewport: { width: 1440, height: 900 } } : {});
test.beforeEach(async ({ page }, info) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { ...SEED, ...(info.title.includes('before the migration') ? { hrNoPayrollEdit: true } : {}) });
  // December adds the year-end leave payout to «إضافات» (0083) — carried over here, so the numbers are the same when M3 is a December
  const r = mock.settings.find((x) => x.section === 'hr'); if (r) r.data = { ...r.data, leaveYearEnd: 'carry' }; else mock.settings.push({ section: 'hr', data: { leaveYearEnd: 'carry' } });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const P = (page) => page.locator('#pg-hr');
const modal = (page, text) => page.locator('.modal[role=dialog]', { hasText: text });
const sheet = (page) => P(page).locator('table.hr-pay');
const row = (page, name) => sheet(page).locator('tbody tr', { hasText: name });
const cells = async (page, name) => (await row(page, name).locator('td').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
const calls = (fn) => mock.hr.calls.filter((c) => c.fn === fn);
// a row's cells settle a moment after a save or a month change (the lines are read again): wait until they are the ones expected
async function rowIs(page, name, want) {
  const idx = Object.keys(want).map(Number);
  await expect.poll(async () => { const c = await cells(page, name); return idx.map((i) => c[i]); }, { timeout: 8000 }).toEqual(idx.map((i) => want[i]));
}
// the bonus cell's note: drawn under the number by the CSS from data-note — the cell's own text stays its number
const noteIs = (page, name, text) => expect(row(page, name).locator('[data-hr-bonus]')).toHaveAttribute('data-note', text);
async function pick(page, id, label) { await P(page).locator('#' + id).click(); await page.locator('[role=listbox] [role=option]', { hasText: label }).first().click(); }
async function openPayroll(page, month, email = ADMIN) {
  await page.goto('/'); await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'hr-payroll'; }); await expect(page.locator('#pg-hr')).toBeVisible();
  if (month) await toMonth(page, month);
}
async function toMonth(page, month) {
  await pick(page, 'sh-y', 'السنة: ' + month.slice(0, 4)); await pick(page, 'sh-m', 'الشهر: ' + AR[Number(month.slice(5, 7)) - 1]);
  await expect(P(page).locator('[data-hr-month-pick]')).toHaveAttribute('data-hr-month-pick', month.slice(0, 7));
  await expect(sheet(page).locator('tbody tr').first()).toBeVisible();
}
async function openEdit(page, name) {
  await row(page, name).getByRole('button', { name: /إجراءات/ }).click();
  await page.getByRole('menuitem', { name: 'تعديل الأرقام' }).click();
  const f = modal(page, 'تعديل الأرقام — ' + name); await expect(f).toBeVisible(); return f;
}
const shot = async (page, name, target) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.waitForTimeout(450); /* a menu / a popup has faded in */ await (target || page).screenshot({ path: path.join(SHOTS, name + '.jpg'), type: 'jpeg', quality: 80 }); };

test('the table: «خصومات وسلف», a 0 where there is nothing, a bonus number for every member — out of the net inside the quarter', async ({ page }) => {
  await openPayroll(page, FEB);
  const heads = (await sheet(page).locator('thead th').allInnerTexts()).map((t) => t.trim());
  expect(heads.slice(0, 8)).toEqual(['العضو', 'المرتب', 'البونص', 'الأوفر تايم', 'إضافات', 'خصومات وسلف', 'الصافي', 'التحويل']);
  await expect(P(page)).not.toContainText('سُلف'); // the heading's word, the card and the note — no «شلف» look
  // سارة: 10,500 paid · the month's bonus 0 with the held amount under it (February is not evaluated) · 0 overtime · 500 · 0 cuts · net 11,000
  await rowIs(page, 'سارة أحمد', { 1: '10,500.00', 2: '0', 3: '0', 4: '500.00', 5: '0', 6: '11,000.00' }); await noteIs(page, 'سارة أحمد', 'محجوز 1,500 · مستني التقييم');
  await rowIs(page, 'منى حسن', { 1: '8,600.00', 2: '0', 3: '0', 4: '0', 5: '0', 6: '8,600.00' });
  // no dash left in a paid line's numbers; a member with no salary: «—» for the salary and the net only
  for (const name of ['سارة أحمد', 'منى حسن']) expect((await cells(page, name)).slice(1, 7).some((t) => t === '—')).toBe(false);
  const none = (await sheet(page).locator('tbody tr', { hasText: 'مالوش مرتب' }).first().locator('td').allInnerTexts()).map((t) => t.trim());
  expect(none.slice(1, 7)).toEqual(['—', '0', '0', '0', '0', '—']);
  await expect(row(page, 'سارة أحمد').locator('[data-hr-bonus]')).toHaveAttribute('data-hr-bonus', 'month');
  await expect(P(page).locator('[data-hr-pay-note]')).toContainText('البونص برّه الصافي الشهر ده — بيتصرف مع مرتب ' + monLabel(MAR));
  await expect(P(page).locator('[data-hr-pay-note]')).toContainText('آخر شهر في كل ربع (مارس · يونيو · سبتمبر · ديسمبر)');
  await shot(page, '01-table-inside-quarter');
  // January: her bonus by the month's evaluation (75% of 1500) — shown, never in January's net
  await toMonth(page, JAN);
  await rowIs(page, 'سارة أحمد', { 2: '1,125.00', 6: '11,000.00' }); await noteIs(page, 'سارة أحمد', 'بتقييم الشهر · برّه الصافي');
  await expect(row(page, 'سارة أحمد').locator('[data-hr-bonus]')).toHaveAttribute('data-hr-bonus-by', 'eval');
  await noteIs(page, 'منى حسن', 'محجوز 1,000 · مستني التقييم');
  // the note shows under the number (drawn by the CSS)
  expect(await row(page, 'سارة أحمد').locator('[data-hr-bonus]').evaluate((el) => getComputedStyle(el, '::after').content)).toContain('بتقييم الشهر');
});

test('the quarter\'s last month pays the bonus: the three months in «البونص» and in the net', async ({ page }) => {
  await openPayroll(page, MAR);
  // M1 1,125 (its evaluation) + M2 0 + M3 0 → 1,125 in the net; two months still without an evaluation
  await rowIs(page, 'سارة أحمد', { 2: '1,125.00', 6: '12,125.00' }); await noteIs(page, 'سارة أحمد', 'بونص الربع · ناقص تقييم شهرين · محجوز 4,500');
  await expect(row(page, 'سارة أحمد').locator('[data-hr-bonus]')).toHaveAttribute('data-hr-bonus', 'payout');
  await rowIs(page, 'منى حسن', { 2: '0', 6: '8,600.00' }); await noteIs(page, 'منى حسن', 'بونص الربع · ناقص تقييم 3 شهور · محجوز 3,000');
  await expect(P(page).locator('[data-hr-pay-note]')).toContainText(monLabel(MAR) + ' شهر صرف البونص: بونص الربع داخل في الصافي');
  await expect(sheet(page).locator('tr.dt-total, tfoot tr').first()).toContainText('1,125.00');
  await shot(page, '02-table-payout-month');
  // a month's bonus set by hand inside the quarter feeds the payout: February 900 → March 2,025
  await toMonth(page, FEB);
  const f = await openEdit(page, 'سارة أحمد');
  await f.locator('#pe-bonus').fill('900'); await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(f).toBeHidden(); // the bonus has no field in the member's file: saved for the month, no question
  await expect(page.locator('.modal[role=dialog]', { hasText: 'للشهر ده بس ولا عام' })).toHaveCount(0);
  await rowIs(page, 'سارة أحمد', { 2: '900.00', 6: '11,000.00' }); await noteIs(page, 'سارة أحمد', 'متعدّل بالإيد · برّه الصافي'); // M2's net is the same
  await toMonth(page, MAR);
  await rowIs(page, 'سارة أحمد', { 2: '2,025.00', 6: '13,025.00' }); await noteIs(page, 'سارة أحمد', 'بونص الربع · ناقص تقييم شهر · محجوز 4,500');
});

test('⋮ «تعديل الأرقام» under «مكافأة / خصم»: the six numbers; the month-only ones save with no question; the log keeps old → new and who', async ({ page }) => {
  await openPayroll(page, FEB);
  await row(page, 'سارة أحمد').getByRole('button', { name: /إجراءات/ }).click();
  const items = (await page.locator('[role=menu] [role=menuitem]').allInnerTexts()).map((t) => t.trim());
  expect(items).toEqual(['تحويل المرتب', 'تحويل سلفة', 'تصحيح الأوفر تايم', 'مكافأة / خصم', 'تعديل الأرقام', 'القسيمة']);
  await shot(page, '03-row-menu');
  await page.getByRole('menuitem', { name: 'تعديل الأرقام' }).click();
  const f = modal(page, 'تعديل الأرقام — سارة أحمد'); await expect(f).toBeVisible();
  await expect(f).toContainText(monLabel(FEB));
  expect(await f.locator('[data-hr-edit-field]').evaluateAll((l) => l.map((x) => [x.getAttribute('data-hr-edit-field'), x.getAttribute('data-hr-edit-scope-of'), x.querySelector('label').textContent.trim(), x.querySelector('input').value])))
    .toEqual([['salary', 'general', 'المرتب', '10500'], ['bonus', 'month', 'البونص', '0'], ['overtime', 'month', 'الأوفر تايم', '0'], ['extras', 'general', 'الإضافات', '500'], ['deductions', 'month', 'الخصومات', '0'], ['advance', 'month', 'السلف', '0']]);
  await shot(page, '04-edit-popup');
  // nothing changed: nothing is sent
  await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page.locator('.toast.show')).toContainText('مفيش رقم اتغيّر'); await expect(f).toBeVisible(); expect(calls('hr_payroll_edit')).toEqual([]);
  // a bad number stays in the popup
  await f.locator('#pe-overtime').fill('-5'); await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(f.locator('[data-hr-edit-field="overtime"]')).toContainText('اكتب رقم صحيح'); expect(calls('hr_payroll_edit')).toEqual([]);
  await f.locator('#pe-overtime').fill('350'); await f.locator('#pe-deductions').fill('120.5'); await f.locator('#pe-advance').fill('٢٠٠'); // Arabic digits read too
  await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(f).toBeHidden();
  await expect(page.locator('.modal[role=dialog]', { hasText: 'للشهر ده بس ولا عام' })).toHaveCount(0);
  await expect(page.locator('.toast.show')).toContainText('اتعدّلت أرقام سارة أحمد — لمرتب ' + monLabel(FEB) + ' بس');
  expect(calls('hr_payroll_edit').map((x) => [x.p_month, x.p_member, x.p_scope, x.p_values])).toEqual([[FEB, OPS_ID, 'month', { overtime: 350, deductions: 120.5, advance: 200 }]]);
  // the cells are the numbers typed, each with its mark; the net is the cells' sum: 10,500 + 350 + 500 − 120.5 − 200
  await rowIs(page, 'سارة أحمد', { 3: '350.00', 5: '− 320.50', 6: '11,029.50' });
  await expect(row(page, 'سارة أحمد').locator('[data-hr-hand]')).toHaveCount(2); // the overtime, and the cuts' cell (deductions + advance)
  await expect(row(page, 'سارة أحمد').locator('[data-hr-hand="overtime"]')).toBeVisible();
  await expect(row(page, 'منى حسن').locator('[data-hr-hand]')).toHaveCount(0);
  await shot(page, '05-table-after-edit');
  // the member's file is untouched; the server's log row: who, the month, each number's old and new value
  expect(mock.hr.pay.find((x) => x.member_id === OPS_ID)).toMatchObject({ salary: 12000, holdback: 1500, allowances: 500 });
  const log = mock.activityRows.filter((r) => r.action === 'hr.payroll.edit');
  expect(log).toHaveLength(1); expect(log[0].entity).toBe('hr_pay'); expect(log[0].entity_id).toBe(OPS_ID); expect(log[0].actor).toBeTruthy();
  expect(log[0].new_value).toBe(FEB.slice(0, 7) + ' · السلف: 0.00 ← 200.00 · الخصومات: 0.00 ← 120.50 · الأوفر تايم: 0.00 ← 350.00');
  // … and nothing of it went through the client's own logger
  expect(mock.activity.filter((a) => /payroll\.edit/.test(a.action || ''))).toEqual([]);
  // «سجل الحركات» shows it with its values
  await page.evaluate(() => { location.hash = 'hr-log'; });
  const logRow = P(page).locator('table tbody tr', { hasText: 'عدّل أرقام المرتب' }).first();
  await expect(logRow).toBeVisible(); await expect(logRow).toContainText('الأوفر تايم: 0.00 ← 350.00'); await expect(logRow).toContainText('سارة أحمد');
  await shot(page, '06-log');
  // the payslip adds up to the edited net
  await page.evaluate(() => { location.hash = 'hr-payroll'; }); await toMonth(page, FEB);
  await row(page, 'سارة أحمد').getByRole('button', { name: /إجراءات/ }).click(); await page.getByRole('menuitem', { name: 'القسيمة' }).click();
  const slip = modal(page, 'قسيمة مرتب'); await expect(slip.locator('.slip-row.total')).toContainText('11,029.50');
  const sum = await slip.locator('.slip-row:not(.total)').evaluateAll((l) => l.reduce((n, r) => { const b = r.querySelector('b'); const v = Number(b.textContent.replace(/[^\d.]/g, '')); return n + (b.classList.contains('neg') ? -v : v); }, 0));
  expect(Math.round(sum * 100) / 100).toBe(11029.5);
});

test('a number that has a field in the member\'s file asks «للشهر ده بس ولا عام للموظف؟» — «عام» writes the file, «للشهر ده بس» leaves it; «رجّع المحسوب»', async ({ page }) => {
  await openPayroll(page, FEB);
  let f = await openEdit(page, 'سارة أحمد');
  await f.locator('#pe-salary').fill('11000'); await f.locator('#pe-extras').fill('800'); await f.locator('#pe-overtime').fill('100');
  await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  const q = modal(page, 'التعديل ده للشهر ده بس ولا عام للموظف؟'); await expect(q).toBeVisible(); await expect(f).toBeVisible();
  expect(await q.locator('[data-hr-scope-line]').evaluateAll((l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()))).toEqual(['المرتب10,500.00 ← 11,000.00', 'الأوفر تايم0.00 ← 100.00', 'الإضافات500.00 ← 800.00']);
  await expect(q.locator('[data-hr-scope="general"]')).toContainText('المرتب والبدلات الثابتة هيتعدّلوا في ملف سارة أحمد كمان');
  await expect(q.locator('[data-hr-scope="general"]')).toContainText('الأوفر تايم: للشهر ده بس (مالوش خانة في ملف الموظف)');
  await expect(q.locator('[data-hr-scope="month"]')).toContainText('ملف سارة أحمد زي ما هو');
  await shot(page, '07-scope-question');
  // «رجوع» goes back to the popup with nothing sent
  await q.getByRole('button', { name: 'رجوع' }).click(); await expect(q).toBeHidden(); await expect(f).toBeVisible(); expect(calls('hr_payroll_edit')).toEqual([]);
  await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  await modal(page, 'التعديل ده للشهر ده بس ولا عام للموظف؟').locator('[data-hr-scope="general"]').click();
  await expect(f).toBeHidden();
  await expect(page.locator('.toast.show')).toContainText('اتعدّلت أرقام سارة أحمد — وملف الموظف اتحدّث');
  expect(calls('hr_payroll_edit').map((x) => [x.p_scope, x.p_values])).toEqual([['general', { salary: 11000, extras: 800, overtime: 100 }]]);
  // the file: the salary = what is paid + the bonus held back; the fixed allowances; the overtime never reaches it
  expect(mock.hr.pay.find((x) => x.member_id === OPS_ID)).toMatchObject({ salary: 12500, holdback: 1500, allowances: 800 });
  await rowIs(page, 'سارة أحمد', { 1: '11,000.00', 3: '100.00', 4: '800.00', 6: '11,900.00' });
  await expect(row(page, 'سارة أحمد').locator('[data-hr-hand]')).toHaveCount(1); // the overtime alone is the month's own
  // the file reaches the other open months; the month-only number does not
  await toMonth(page, JAN);
  await rowIs(page, 'سارة أحمد', { 1: '11,000.00', 3: '0', 4: '800.00' });
  // «للشهر ده بس»: January's salary alone
  f = await openEdit(page, 'سارة أحمد');
  await f.locator('#pe-salary').fill('9000'); await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  await modal(page, 'التعديل ده للشهر ده بس ولا عام للموظف؟').locator('[data-hr-scope="month"]').click();
  await expect(f).toBeHidden();
  expect(mock.hr.pay.find((x) => x.member_id === OPS_ID).salary).toBe(12500);
  await rowIs(page, 'سارة أحمد', { 1: '9,000.00' }); await expect(row(page, 'سارة أحمد').locator('[data-hr-hand="salary"]')).toBeVisible();
  await toMonth(page, FEB); await rowIs(page, 'سارة أحمد', { 1: '11,000.00', 3: '100.00' });
  // «رجّع المحسوب»: the cell goes back to the computation
  await toMonth(page, JAN);
  f = await openEdit(page, 'سارة أحمد');
  await expect(f.locator('[data-hr-edit-hand="salary"]')).toContainText('متعدّل بالإيد'); await expect(f.locator('[data-hr-edit-hand]')).toHaveCount(1);
  await f.locator('[data-hr-edit-reset="salary"]').click();
  await expect(f.locator('[data-hr-edit-hand="salary"]')).toContainText('هيرجع للمحسوب'); await expect(f.locator('#pe-salary')).toBeDisabled();
  await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(f).toBeHidden(); // a reset is the month's: no question
  expect(calls('hr_payroll_edit').slice(-1)[0].p_values).toEqual({ salary: null });
  await rowIs(page, 'سارة أحمد', { 1: '11,000.00' }); await expect(row(page, 'سارة أحمد').locator('[data-hr-hand]')).toHaveCount(0);
  expect(mock.activityRows.filter((r) => r.action === 'hr.payroll.edit').map((r) => r.new_value)).toEqual([
    FEB.slice(0, 7) + ' · الإضافات (عام): 500.00 ← 800.00 · الأوفر تايم: 0.00 ← 100.00 · المرتب (عام): 10500.00 ← 11000.00',
    JAN.slice(0, 7) + ' · المرتب: 11000.00 ← 9000.00', JAN.slice(0, 7) + ' · المرتب: 9000.00 ← المحسوب']);
});

test('a salary already transferred: «تعديل الأرقام» shows locked with «المرتب اتحوّل — مفيش تعديل», and the server refuses it', async ({ page }) => {
  mock.hr.payroll_paid.push({ month: FEB, member_id: ACC_ID, amount: 8600, account: 'حساب البنك', early_reason: null, paid_by: null, paid_at: new Date().toISOString() });
  await openPayroll(page, FEB);
  await expect(row(page, 'منى حسن')).toContainText('اتحوّل');
  await row(page, 'منى حسن').getByRole('button', { name: /إجراءات/ }).click();
  const item = page.getByRole('menuitem', { name: /تعديل الأرقام/ });
  await expect(item).toHaveAttribute('aria-disabled', 'true'); await expect(item).toContainText('المرتب اتحوّل — مفيش تعديل');
  // «مكافأة / خصم» stays as it was, right above it
  expect((await page.locator('[role=menu] [role=menuitem]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(['تحويل سلفة', 'مكافأة / خصم', 'تعديل الأرقام المرتب اتحوّل — مفيش تعديل', 'القسيمة']);
  await shot(page, '08-locked-after-transfer');
  await item.click({ force: true });
  await expect(page.locator('.modal[role=dialog]', { hasText: 'تعديل الأرقام —' })).toHaveCount(0);
  await expect(page.locator('[role=menu]')).toBeVisible(); // a press does nothing — the menu stays
  await page.keyboard.press('Escape');
  // whoever calls the function anyway is refused by the server with its reason; nothing is written
  const r = await page.evaluate(([id, m]) => window.IBHR.payrollEdit(id, m, { overtime: 50 }, 'month'), [ACC_ID, FEB]);
  expect(r).toMatchObject({ ok: false, reason: 'paid', message: 'المرتب اتحوّل — مفيش تعديل' });
  const g = await page.evaluate(([id, m]) => window.IBHR.payrollEdit(id, m, { salary: 1 }, 'general'), [ACC_ID, FEB]);
  expect(g).toMatchObject({ ok: false, reason: 'paid' });
  expect(mock.hr.payroll_edits).toEqual([]); expect(mock.hr.pay.find((x) => x.member_id === ACC_ID).salary).toBe(9600);
  // the member not paid yet in the same month is still edited
  const f = await openEdit(page, 'سارة أحمد'); await f.locator('#pe-overtime').fill('60'); await f.getByRole('button', { name: 'حفظ', exact: true }).click(); await expect(f).toBeHidden();
  await rowIs(page, 'سارة أحمد', { 3: '60.00' });
  // the whole month transferred («تحويل المرتبات»): every row is locked — with the numbers it was paid on
  const tr = await page.evaluate((m) => window.IBHR.transfer(m, 'حساب البنك'), FEB.slice(0, 7));
  expect(tr.ok).toBe(true); expect((mock.hr.payroll.find((x) => x.month === FEB) || {}).status).toBe('مدفوع');
  await expect(row(page, 'سارة أحمد')).toContainText('اتحوّل');
  await rowIs(page, 'سارة أحمد', { 3: '60.00' }); // the line she was paid on keeps the number set by hand
  await row(page, 'سارة أحمد').getByRole('button', { name: /إجراءات/ }).click();
  await expect(page.getByRole('menuitem', { name: /تعديل الأرقام/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('menuitem', { name: /تعديل الأرقام/ })).toContainText('المرتب اتحوّل — مفيش تعديل');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(([id, m]) => window.IBHR.payrollEdit(id, m, { overtime: 1 }, 'month'), [OPS_ID, FEB])).toMatchObject({ ok: false, reason: 'paid' });
});

test('only sensitive.salaries edits: a member without it is refused by the server, and never reads the edits\' log', async ({ page }) => {
  mock.hr.payroll_edits.push({ id: 1, month: FEB, member_id: ACC_ID, field: 'overtime', value: 75, old_value: 0, scope: 'month', created_by: null, created_at: new Date().toISOString() });
  mock.activityRows.push({ id: 990001, at: new Date().toISOString(), actor: '00000000-0000-4000-8000-000000000001', action: 'hr.payroll.edit', entity: 'hr_pay', entity_id: ACC_ID, new_value: FEB.slice(0, 7) + ' · الأوفر تايم: 0.00 ← 75.00' });
  await openPayroll(page, null, OPS);
  await expect(P(page).locator('table.hr-pay')).toHaveCount(0); // the salaries are the admin's
  const r = await page.evaluate(([id, m]) => window.IBHR.payrollEdit(id, m, { overtime: 50 }, 'month'), [ACC_ID, FEB]);
  expect(r).toMatchObject({ ok: false, reason: 'forbidden' });
  const marks = await page.evaluate((m) => window.IBHR.payrollMarks(m), FEB.slice(0, 7));
  expect(marks.ok).toBe(false);
  const seen = await page.evaluate(async () => { const cl = window.IBSupabase.client; const a = await cl.from('activity_log').select('id, action').like('action', 'hr.payroll.%'); const b = await cl.from('hr_payroll_edits').select('id'); return [a.data, b.data]; });
  expect(seen).toEqual([[], []]);
  // … and the row cannot be forged through the client's logger
  const forged = await page.evaluate(async () => (await window.IBSupabase.client.rpc('log_activity', { action: 'hr.payroll.edit', entity: 'hr_pay', entity_id: 'x', old_value: null, new_value: 'مزوّر' })).error);
  expect(forged && forged.code).toBe('42501');
  expect(mock.activityRows.filter((x) => x.action === 'hr.payroll.edit')).toHaveLength(1);
});

test('before the migration: the table still reads (the month\'s bonus from its evaluation) and «تعديل الأرقام» is not offered', async ({ page }) => {
  await openPayroll(page, JAN);
  await rowIs(page, 'سارة أحمد', { 2: '1,125.00', 3: '0', 6: '11,000.00' }); await noteIs(page, 'سارة أحمد', 'بتقييم الشهر · برّه الصافي');
  await row(page, 'سارة أحمد').getByRole('button', { name: /إجراءات/ }).click();
  expect((await page.locator('[role=menu] [role=menuitem]').allInnerTexts()).map((t) => t.trim())).toEqual(['تحويل المرتب', 'تحويل سلفة', 'تصحيح الأوفر تايم', 'مكافأة / خصم', 'القسيمة']);
  await page.keyboard.press('Escape');
  const r = await page.evaluate(([id, m]) => window.IBHR.payrollEdit(id, m, { overtime: 50 }, 'month'), [OPS_ID, JAN]);
  expect(r).toMatchObject({ ok: false, reason: 'missing' });
});

test.describe('on a phone (390)', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('the salaries, the edit popup and its question fit the screen', async ({ page }) => {
    await openPayroll(page, FEB);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await wide()).toBeLessThanOrEqual(1);
    await noteIs(page, 'سارة أحمد', 'محجوز 1,500 · مستني التقييم');
    await row(page, 'سارة أحمد').scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, 260));
    await shot(page, '09-phone-table');
    await row(page, 'سارة أحمد').getByRole('button', { name: /إجراءات/ }).click();
    await expect(page.getByRole('menuitem', { name: 'تعديل الأرقام' })).toBeVisible();
    await shot(page, '10-phone-menu');
    await page.getByRole('menuitem', { name: 'تعديل الأرقام' }).click();
    const f = modal(page, 'تعديل الأرقام — سارة أحمد'); await expect(f).toBeVisible();
    const inside = async (el) => { const b = await el.boundingBox(); return b.x >= -1 && b.x + b.width <= 391; };
    expect(await inside(f)).toBe(true);
    for (const k of ['salary', 'bonus', 'overtime', 'extras', 'deductions', 'advance']) expect(await inside(f.locator('#pe-' + k))).toBe(true);
    await shot(page, '11-phone-edit-popup');
    await f.locator('#pe-salary').fill('11000'); await f.getByRole('button', { name: 'حفظ', exact: true }).click();
    const q = modal(page, 'التعديل ده للشهر ده بس ولا عام للموظف؟'); await expect(q).toBeVisible();
    expect(await inside(q)).toBe(true); expect(await inside(q.locator('[data-hr-scope="month"]'))).toBe(true); expect(await inside(q.locator('[data-hr-scope="general"]'))).toBe(true);
    await shot(page, '12-phone-scope-question');
    await q.locator('[data-hr-scope="month"]').click(); await expect(f).toBeHidden();
    expect(calls('hr_payroll_edit').map((x) => [x.p_scope, x.p_values])).toEqual([['month', { salary: 11000 }]]);
    expect(await wide()).toBeLessThanOrEqual(1);
  });
});

test.describe('on a tablet (820)', () => {
  test.use({ viewport: { width: 820, height: 1180 } });
  test('the row menu with the locked action, the edit popup and its question stay inside the screen', async ({ page }) => {
    mock.hr.payroll_paid.push({ month: FEB, member_id: ACC_ID, amount: 8600, account: 'حساب البنك', early_reason: null, paid_by: null, paid_at: new Date().toISOString() });
    await openPayroll(page, FEB);
    const inside = async (el) => { const b = await el.boundingBox(); return b.x >= -1 && b.x + b.width <= 821; };
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await row(page, 'منى حسن').getByRole('button', { name: /إجراءات/ }).click();
    const locked = page.getByRole('menuitem', { name: /تعديل الأرقام/ });
    await expect(locked).toHaveAttribute('aria-disabled', 'true'); await expect(locked).toContainText('المرتب اتحوّل — مفيش تعديل');
    expect(await inside(locked)).toBe(true);
    await page.keyboard.press('Escape');
    const f = await openEdit(page, 'سارة أحمد');
    expect(await inside(f)).toBe(true);
    await f.locator('#pe-extras').fill('900'); await f.getByRole('button', { name: 'حفظ', exact: true }).click();
    const q = modal(page, 'التعديل ده للشهر ده بس ولا عام للموظف؟'); await expect(q).toBeVisible();
    expect(await inside(q)).toBe(true); expect(await inside(q.locator('[data-hr-scope="general"]'))).toBe(true);
    await expect(q.locator('[data-hr-scope="general"]')).toContainText('البدلات الثابتة هيتعدّل في ملف سارة أحمد كمان');
    await q.locator('[data-hr-scope="general"]').click(); await expect(f).toBeHidden();
    expect(mock.hr.pay.find((x) => x.member_id === OPS_ID).allowances).toBe(900);
    await rowIs(page, 'سارة أحمد', { 4: '900.00', 6: '11,400.00' });
  });
});

