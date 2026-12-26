import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { hrToday, hrAt } from './hr-mock.mjs';
import { addDays, cairoDay, weekday as dow } from './cairo.mjs';

// PR2 of Instinct's review (docs/superpowers/plans/2026-12-26-instinct-ideas.md): the ideas Safwat picked from the pages' write-ups —
//   1. a number says what it is out of: reports › orders «أوردرات تحتاج تدخّل» = «N من M مفتوح في الفترة», its details and its table
//      head carry the period and the total;
//   2. the makers' overview: «المستحق للمبتكرين — الآن» = each maker's net (Dokan − what is not settled yet), its details maker by maker
//      adding up, and «مواصلات المبتكرين» a real number — both for whoever sees the accounts page only;
//   3. HR «نظرة عامة»: the month's salaries at a glance (whoever sees salaries) and the month's attendance per member.
// Mock only; the dates follow today.
const ADMIN = 'admin.dev@ibtekr.local'; const VF = 'vf.dev@ibtekr.local'; const ACC = 'accounts.dev@ibtekr.local';
const OPS_ID = '00000000-0000-4000-8000-000000000002'; const M03 = '00000000-0000-4000-8000-000000000003';
const ACC_ID = '00000000-0000-4000-8000-000000000004'; const VF_ID = '00000000-0000-4000-8000-000000000005';
const T = hrToday(); const MK = T.slice(0, 7) + '-01';
const workday = (from, step) => { let d = addDays(from, step); while (dow(d) === 5 || dow(d) === 6) d = addDays(d, step); return d; };
const W1 = workday(T, -1); // a past workday of this month (the suite's clock keeps today on days 11–21)
const SEED = {
  hrMembers: [{ member_id: OPS_ID }, { member_id: M03 }, { member_id: ACC_ID }, { member_id: VF_ID }],
  hrPay: [{ member_id: OPS_ID, salary: 12000, holdback: 1500, allowances: 500 }, { member_id: ACC_ID, salary: 9600, holdback: 1000, allowances: 0 }],
  hrAttendance: [{ member_id: ACC_ID, day: W1, in_at: hrAt(W1, '09:00'), out_at: hrAt(W1, '17:00'), source: 'clock' },
    { member_id: OPS_ID, day: W1, in_at: hrAt(W1, '09:30'), out_at: null, source: 'clock' }], // a past day's session left open
  hrPayroll: [{ month: MK, status: 'مسودة' }],
  hrPayrollPaid: [{ month: MK, member_id: OPS_ID, amount: 11000, account: 'حساب البنك' }], // paid early, one by one
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, SEED);
  // December adds the year-end leave payout to every line (0083 «pay»): carried over, the month's net is the same in any month
  const r = mock.settings.find((x) => x.section === 'hr'); if (r) r.data = { ...r.data, leaveYearEnd: 'carry' }; else mock.settings.push({ section: 'hr', data: { leaveYearEnd: 'carry' } });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function fillSignIn(page, id) {
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', id); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
async function signIn(page, id) { await page.goto('/'); await fillSignIn(page, id); }
// another member on the same page: the account menu's «تسجيل الخروج» reloads the page (every store starts over), then the sign-in form
async function switchTo(page, id) {
  await page.locator('.user-btn').click();
  const loaded = page.waitForEvent('load');
  await page.getByRole('menuitem', { name: 'تسجيل الخروج' }).click();
  await loaded;
  await fillSignIn(page, id);
}
const go = (page, hash) => page.evaluate((h) => { location.hash = h; }, hash);
const tile = (page, label) => page.locator('.kpi', { hasText: label }).first();
const sheet = (page) => page.locator('.scrim > .modal[data-details]');

test('decision 1: «أوردرات تحتاج تدخّل» says what it is out of — the tile, its details (with their value and a total row) and the table head (the period and the total)', async ({ page }) => {
  await signIn(page, ADMIN);
  await go(page, 'reports-orders');
  const deliv = page.locator('.card', { hasText: 'حالة التسليم' }).first(); await expect(deliv).toBeVisible();
  const open = Number(((await deliv.innerText()).match(/الأوردرات المفتوحة في الفترة · (\d+) أوردر/) || [])[1]);
  expect(open).toBeGreaterThan(0);
  const t = tile(page, 'أوردرات تحتاج تدخّل');
  await expect(t).toContainText('من ' + open + ' أوردر مفتوح في الفترة');
  const need = Number((await t.locator('.t-h3').innerText()).replace(/[^\d]/g, ''));
  await t.getByText('التفاصيل').click();
  await expect(sheet(page).locator('.modal-h')).toContainText(need + ' من ' + open + ' مفتوح');
  await expect(sheet(page)).toContainText('مفتوح في الفترة'); await expect(sheet(page)).toContainText('قيمتها');
  await expect(sheet(page)).toContainText('الإجمالي — ' + need + ' أوردر');
  await page.keyboard.press('Escape'); await expect(page.locator('.scrim')).toHaveCount(0);
  // the table under the cards: the kit's head line with the period and the total
  const card = page.locator('.card', { hasText: 'أوردرات تحتاج تدخّل — قابلة للتأخير أو غير مؤكدة' }).first();
  await expect(card.locator('[data-th-sub]')).toContainText('الفترة:');
  await expect(card.locator('[data-th-sub]')).toContainText('ج.م');
});

test('decision 2: «المستحق للمبتكرين — الآن» is each maker\'s net now (Dokan − what is not settled yet), its details add up maker by maker; «مواصلات المبتكرين» is the open transport; a member without the accounts page has neither', async ({ page }) => {
  mock.acc.dokan_balances.push({ vendor_id: 'a0000000-0000-4000-8000-000000000002', woo_vendor_id: 44, balance: 25000, earning: 30000, sales: 40000, orders: 20, synced_at: '2026-11-11T10:00:00Z' },
    { vendor_id: 'a0000000-0000-4000-8000-000000000001', woo_vendor_id: 2376, balance: 4200, earning: 9000, sales: 11000, orders: 12, synced_at: '2026-11-11T10:00:00Z' });
  const day = cairoDay(-3); const by = '00000000-0000-4000-8000-000000000001';
  mock.acc.acc_vendor_moves.push({ id: 9001, vendor_id: 'a0000000-0000-4000-8000-000000000002', kind: 'عربون', direction: 'withdraw', amount: 1500, date: day, note: '', created_by: by, created_at: day + 'T10:00:00Z', settled_by: null, voided_at: null },
    { id: 9002, vendor_id: 'a0000000-0000-4000-8000-000000000001', kind: 'مواصلات', direction: 'withdraw', amount: 300, date: day, note: '', created_by: by, created_at: day + 'T11:00:00Z', settled_by: null, voided_at: null });
  await signIn(page, ADMIN);
  await go(page, 'makers');
  const owed = tile(page, 'المستحق للمبتكرين — الآن');
  await expect(owed).toContainText('27,400.00'); // (25,000 − 1,500) + (4,200 − 300)
  await expect(owed).toContainText('2 مبتكر ليهم');
  await expect(tile(page, 'مواصلات المبتكرين')).toContainText('300.00');
  await expect(tile(page, 'مواصلات المبتكرين')).toContainText('1 مبتكر');
  await owed.getByText('التفاصيل').click();
  const s = sheet(page); await expect(s.locator('.modal-h')).toContainText('المستحق للمبتكرين دلوقتي — 27,400.00 ج.م');
  for (const v of ['Antikiano', '25,000.00', '1,500.00', '23,500.00', 'Art Craft', '4,200.00', '3,900.00', '29,200.00', '1,800.00']) await expect(s).toContainText(v);
  await s.locator('tbody tr', { hasText: 'Antikiano' }).click(); // a row opens his «كشف حساب Dokan»: his balance, his withdrawals, the moves
  await expect(page.locator('.scrim > .modal', { hasText: 'رصيده على Dokan دلوقتي' })).toContainText('25,000.00');
  await page.keyboard.press('Escape'); await expect(page.locator('.scrim')).toHaveCount(0);
  // follow-up of the makers (vendors.view, no accounts page): no money tile — the negative-balance count stays
  await switchTo(page, VF);
  await go(page, 'makers');
  await expect(tile(page, 'عندهم رصيد سالب (عرابين) — الآن')).toBeVisible();
  await expect(page.locator('.kpi', { hasText: 'المستحق للمبتكرين — الآن' })).toHaveCount(0);
  await expect(page.locator('.kpi', { hasText: 'مواصلات المبتكرين' })).toHaveCount(0);
});

test('decision 3: HR «نظرة عامة» has the month\'s salaries for whoever sees salaries (the sheet\'s state, its net, paid of how many, the pay day) and the month\'s attendance per member; each opens its tab', async ({ page }) => {
  await signIn(page, ACC); // «الحسابات» sees salaries (0115)
  await go(page, 'hr-overview');
  const pay = page.locator('[data-hr-pay-glance]'); await expect(pay).toBeVisible();
  await expect(pay).toContainText('مسودة');
  await expect(pay).toContainText('19,600.00'); // 12,000 − 1,500 + 500 and 9,600 − 1,000
  await expect(pay).toContainText('1 من 2 موظف');
  await expect(pay).toContainText(/فاضل \d+ يوم|النهارده/);
  const att = page.locator('table.hr-att-glance');
  await expect(att.locator('tbody tr')).toHaveCount(1); // hr.view P: herself (nobody reports to her)
  await switchTo(page, ADMIN);
  await go(page, 'hr-overview');
  await expect(page.locator('[data-hr-pay-glance]')).toContainText('1 من 2 موظف');
  const rows = page.locator('table.hr-att-glance tbody tr'); await expect(rows).toHaveCount(4);
  await expect(rows.filter({ hasText: 'سارة أحمد' })).toContainText('1 يوم'); // the open session of a past day: «انصراف ناقص»
  await expect(rows.filter({ hasText: 'منى حسن' })).toContainText('8:00');
  await rows.filter({ hasText: 'منى حسن' }).click(); await expect(page.locator('.drawer')).toContainText('منى حسن'); // a row opens the member's drawer
  await page.keyboard.press('Escape'); await expect(page.locator('.drawer')).toHaveCount(0);
  await page.getByRole('button', { name: 'افتح المرتبات' }).click();
  await expect(page.locator('[data-hr-month-pick]')).toHaveAttribute('data-hr-month-pick', T.slice(0, 7));
  await go(page, 'hr-overview');
  await page.locator('[data-hr-open-att]').click();
  await expect(page.getByRole('tab', { name: 'سجل الحضور والانصراف' })).toHaveAttribute('aria-selected', 'true');
  // follow-up of the makers (no salaries): no salaries card
  await switchTo(page, VF);
  await go(page, 'hr-overview');
  await expect(page.locator('table.hr-att-glance')).toBeVisible();
  await expect(page.locator('[data-hr-pay-glance]')).toHaveCount(0);
});
