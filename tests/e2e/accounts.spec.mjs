import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';

// The accounts page on real data (phase 4, docs/superpowers/plans/2026-10-27-phase-4-accounts.md): the ledgers written through
// IBAccounts (acc_* of 0019 — «حذف» is a void), the makers' Dokan balances and withdraw requests read-only, the sales from our
// own orders (accounts_sales), the maker's Dokan statement on demand, the moves log, the subscriptions, the columns per member.
// Mock only: the cases assert the mock's seed and the writes it recorded (mock.accWrites / activity / prefs / statements).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const ACCOUNTS = 'accounts.dev@ibtekr.local';
const V1 = 'a0000000-0000-4000-8000-000000000001'; const V2 = 'a0000000-0000-4000-8000-000000000002'; // Art Craft (store 2376), Antikiano (44)
const cairo = () => cairoDay();
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {
    dokanBalances: [{ vendor_id: V1, woo_vendor_id: 2376, balance: 2500, earning: 9000, sales: 11000, orders: 12, synced_at: '2026-10-27T10:00:00Z' }],
    dokanWithdrawals: [{ id: 501, woo_vendor_id: 2376, vendor_id: V1, amount: 1200, charge: 0, receivable: 1200, status: 'pending', method: 'bank', requested_at: '2026-10-25 12:00:00', synced_at: '2026-10-27T10:00:00Z' },
      { id: 400, woo_vendor_id: 44, vendor_id: V2, amount: 300, charge: 0, receivable: 300, status: 'cancelled', method: 'bank', requested_at: '2026-10-01 12:00:00', synced_at: '2026-10-27T10:00:00Z' }],
    statementRows: [{ date: '2026-10-01', type: 'opening_balance', title: 'Opening Balance', debit: 0, credit: 0, balance: 300 }, { date: '2026-10-05 10:00:00', type: 'dokan_orders', title: 'Order #55', debit: 500, credit: 0, balance: 800 }],
  });
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

async function signIn(page, email) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', email);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
async function openAccounts(page, email = ADMIN) {
  await signIn(page, email);
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  await expect(page.locator('#main')).toBeVisible();
  await page.locator('#main [role=tab]', { hasText: 'المصروفات' }).first().click(); // decision 61: the page opens on «نظرة عامة»
}
const main = (page) => page.locator('#main');
const tab = (page, label) => main(page).getByRole('tab', { name: label });
const modal = (page) => page.locator('.modal[role=dialog]');
async function pick(page, id, label) { await modal(page).locator('#' + id).click(); await page.locator('[role=listbox] [role=option]', { hasText: label }).first().click(); }
// 0143: every expense / maker withdraw names its account; an account going below zero asks «احفظ برضه» once
async function saveForm(page, account = 'حساب البنك') {
  const acc = modal(page).locator('#f-macc');
  if (await acc.count() && /اختار الحساب/.test(await acc.innerText())) await pick(page, 'f-macc', account);
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  const again = modal(page).getByRole('button', { name: 'احفظ برضه' });
  if (await again.waitFor({ state: 'visible', timeout: 800 }).then(() => true, () => false)) await again.click();
}
async function add(page, menu, dir) { await main(page).getByRole('button', { name: menu, exact: true }).click(); await page.locator('[role=menu] [role=menuitem], [role=menu] .opt', { hasText: dir }).first().click(); await expect(modal(page)).toBeVisible(); }

test('the page is open with its six tabs, no September seed: the numbers start at zero and the range is this month', async ({ page }) => {
  await openAccounts(page);
  await expect(main(page).getByRole('tab')).toHaveText(['نظرة عامة', 'المصروفات', 'الاشتراكات', 'المبيعات', 'حسابات المبتكرين', 'الحساب الفعلي', 'سجل الحركات', 'مفقودات', 'مصاريف مستردة', 'التقارير']); // the meeting 23 Nov #39: «مفقودات» · phase 5.5: «الاشتراكات» of its own; decision 61: «نظرة عامة» / «التقارير»
  await expect(main(page)).not.toContainText('سبتمبر 2026');
  await expect(main(page)).not.toContainText('Monthly Performance');
  await expect(main(page).locator('.empty')).toContainText('لسه مفيش مصروفات');
  await tab(page, 'الحساب الفعلي').click();
  await expect(main(page)).not.toContainText('132,800'); // the seed's bank balance is gone: opening balances are 0 until the import
});

test('an expense is written to acc_expenses and logged (kind, amount, date only); «حذف» voids it, «تراجع» records it again', async ({ page }) => {
  await openAccounts(page);
  await add(page, 'إضافة مصروفات', 'سحب');
  await modal(page).locator('#f-amount').fill('1250');
  await pick(page, 'f-cat', 'المصاريف'); // Safwat 2 Dec: the kind «المصروفات» shows as «المصاريف» — the value written stays «المصروفات»
  await pick(page, 'f-ben', 'آخر');
  await modal(page).locator('#f-other').fill('مطبعة النيل');
  await saveForm(page);
  await expect(modal(page)).toContainText('اكتب تفاصيل المصروف'); // phase 4.1: a general expense needs its details
  expect(mock.accWrites).toEqual([]);
  await modal(page).locator('#f-details').fill('ورق طباعة وكراتين');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.accWrites.length).toBe(1);
  expect(mock.accWrites[0]).toMatchObject({ table: 'acc_expenses', op: 'insert', on_date: cairo(), direction: 'withdraw', category: 'المصروفات', beneficiary: 'مطبعة النيل', beneficiary_other: true, amount: 1250, sub_alerts: [], details: 'ورق طباعة وكراتين', reason: null });
  await expect(main(page).locator('table').filter({ hasText: 'ورق طباعة وكراتين' })).toBeVisible(); // «البيان»
  await expect(main(page).locator('table').filter({ hasText: 'مطبعة النيل' })).toBeVisible();
  await expect.poll(() => mock.activity.map((a) => a.action)).toContain('accounts.expense');
  const logged = mock.activity.find((a) => a.action === 'accounts.expense');
  expect(logged.new_value).toBe('المصروفات · سحب · 1250 · ' + cairo());
  // void
  const row = main(page).locator('tr', { hasText: 'مطبعة النيل' });
  await row.getByRole('button', { name: 'إجراءات الصف' }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'حذف' }).first().click();
  await expect.poll(() => mock.accWrites.filter((w) => w.op === 'update').length).toBe(1);
  expect(mock.acc.acc_expenses[0].voided_at).toBeTruthy();
  await expect(main(page).locator('tr', { hasText: 'مطبعة النيل' })).toHaveCount(0);
  await main(page).getByRole('button', { name: 'تراجع' }).click();
  await expect.poll(() => mock.accWrites.filter((w) => w.op === 'insert').length).toBe(2);
  await expect(main(page).locator('tr', { hasText: 'مطبعة النيل' })).toHaveCount(1);
});

test('a subscription needs its name, end date and alerts; it is stored with them and listed with the days left', async ({ page }) => {
  await openAccounts(page);
  await add(page, 'إضافة مصروفات', 'سحب');
  await modal(page).locator('#f-amount').fill('450');
  await pick(page, 'f-cat', 'الاشتراكات');
  await saveForm(page);
  await expect(modal(page)).toContainText('اختار الاشتراك');
  expect(mock.accWrites).toEqual([]);
  await pick(page, 'f-subname', 'Canva');
  const ends = cairoDay(5); const d = ends.split('-').reverse().join('/');
  await modal(page).locator('#f-subends').fill(d); await modal(page).locator('#f-subends').press('Tab');
  // 0209 (Safwat 2 Dec): a new payment asks its price in dollars; the plan and the kind are its terms too
  await saveForm(page);
  await expect(modal(page)).toContainText('اكتب السعر بالدولار');
  expect(mock.accWrites).toEqual([]);
  await modal(page).locator('#f-subusd').fill('15');
  await modal(page).locator('#f-subplan').fill('Pro');
  await pick(page, 'f-subkind', 'Software');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.accWrites.length).toBe(1);
  expect(mock.accWrites[0]).toMatchObject({ table: 'acc_expenses', category: 'الاشتراكات', sub_name: 'Canva', sub_is_other: false, sub_alerts: ['month', 'week', 'day'], sub_usd: 15, sub_plan: 'Pro' });
  await expect.poll(() => mock.subsCalls.find((c) => c.p_patch && 'price_usd' in c.p_patch)).toMatchObject({ p_names: ['canva'], p_patch: { price_usd: 15, plan: 'Pro', kind: 'Software' } });
  await expect(main(page).locator('[data-subs-summary]')).toContainText('اشتراكات نشطة'); // phase 5.5: a summary in «المصروفات», the table in its own tab
  // the owner 13 Nov: the link's words at the right and its arrow after them at the left
  await expect(main(page).locator('[data-go-subs]')).toBeVisible(); // 0143: the ledgers are read again after the save (the linked account move)
  await expect.poll(() => main(page).locator('[data-go-subs]').evaluate((b) => { const t = Array.from(b.childNodes).find((n) => n.nodeType === 3 && n.textContent.trim()); const r = document.createRange(); r.selectNodeContents(t); return r.getBoundingClientRect().left > b.querySelector('svg').getBoundingClientRect().right; })).toBe(true);
  await main(page).locator('[data-go-subs]').click();
  await expect(main(page).locator('.subs-tbl')).toContainText('Canva');
  await expect(main(page).locator('.subs-tbl')).toContainText(/باقي [45] يوم/);
  // النوع · الباقة · السعر $ after the beneficiary; the dollars of every payment
  const c = (await main(page).locator('.subs-tbl tbody tr', { hasText: 'Canva' }).locator('td').allTextContents()).map((t) => t.replace(/[٬,]/g, '').trim());
  expect([c[3], c[4], c[5], c[9]]).toEqual(['Software', 'Pro', '15.00', '15.00']);
});

// Safwat 1 Dec (docs/superpowers/plans/2026-12-01-accounts-sheet.md decision 6): his sheet's two domains are paid years ahead — the payment is
// all the years' price, and a year's cost is its share (10,788.80 for ten years = 1,078.88 a year), not the whole payment
test('a subscription paid several years ahead: its yearly cost is the payment over its years; a yearly one its payment, a monthly one twelve', async ({ page }) => {
  const sub = (id, name, amount, ends, note, usd) => ({ id, on_date: '2024-01-04', direction: 'withdraw', category: 'الاشتراكات', beneficiary: name, beneficiary_other: false, amount, note: null, sub_name: name, sub_is_other: false,
    sub_ends: ends, sub_alerts: ['month', 'week', 'day'], sub_note: note, sub_usd: usd == null ? null : usd, sub_plan: null, details: null, staff_kind: null, reason: null, account: null, created_by: null, created_at: '2026-12-01T10:00:00Z', voided_at: null });
  mock.acc.acc_expenses.push(sub(70, 'ibtekr.club', 10788.8, '2034-01-04', 'دومين · مدفوع 10 سنين · 20 USD في السنة'), sub(71, 'ibtekr.com', 9170.45, '2029-05-12', 'دومين · مدفوع ٥ سنين'),
    sub(72, 'Hostinger', 33175.5, '2027-07-06', 'سنوي · Hosting · 615 USD', 615), sub(73, 'chat GPT', 1000, '2027-01-01', 'شهري · 19 USD'));
  await openAccounts(page);
  await tab(page, 'الاشتراكات').click();
  const row = (name) => main(page).locator('.subs-tbl tbody tr', { hasText: name }).locator('td');
  const cells = async (name) => (await row(name).allTextContents()).map((t) => t.replace(/[٬,]/g, '').trim());
  const club = await cells('ibtekr.club'); const com = await cells('ibtekr.com'); const host = await cells('Hostinger'); const gpt = await cells('chat GPT');
  // 0209: the selection box first — the cycle the 7th cell, a year's cost the 12th (dollars over pounds; no dollars written = the pounds)
  expect(club[11]).toBe('1078.88 ج.م'); // a year — the payment's tenth
  expect(com[11]).toBe('1834.09 ج.م');
  expect(host[11]).toBe('615.00 $33175.50 ج.م'); expect(host[5]).toBe('615.00'); // the dollars, then the pounds at the last payment's rate
  expect(gpt[11]).toBe('12000.00 ج.م');
  expect(gpt[6]).toBe('شهري'); expect(host[6]).toBe('سنوي'); // the cycle read from the note when none was picked
  // the yearly cost in dollars, the pounds under it: 1,078.88 + 1,834.09 + 33,175.50 + 12,000
  await expect(main(page).locator('.kpi', { hasText: 'التكلفة السنوية المتوقعة' })).toContainText('615.00');
  await expect(main(page).locator('.kpi', { hasText: 'التكلفة السنوية المتوقعة' })).toContainText(/48[٬,]?088\.47/);
});

// Safwat 2 Dec (0203 — «اختيار متعدد و bulk edit … أوقف الاشتراك أو أحذفه من الـ 3 نقط … هولد لمدة شهرين أو شهر أو سنة … إضافة وتعديل
// وحذف»): each row's ⋮ and the selection bar — hold for a time, stop, back to active, the renewal cycle, edit (a rename moves its payments
// and its state), delete (its payments kept or voided too) and «المحذوفة» to bring one back
test('subscriptions (0203): hold two months from ⋮, stop and resume several by the selection, edit with a rename, delete and bring back', async ({ page }) => {
  const day = (n) => cairoDay(n);
  const sub = (id, name, amount, ends) => ({ id, on_date: day(-30), direction: 'withdraw', category: 'الاشتراكات', beneficiary: name, beneficiary_other: false, amount, note: null, sub_name: name, sub_is_other: false,
    sub_ends: ends, sub_alerts: ['month', 'week', 'day'], sub_note: 'سنوي', details: null, staff_kind: null, reason: null, account: null, created_by: null, created_at: day(-30) + 'T10:00:00Z', voided_at: null });
  mock.acc.acc_expenses.push(sub(80, 'Canva', 1200, day(20)), sub(81, 'Figma', 9000, day(100)), sub(82, 'Notion', 600, day(200)), sub(83, 'Notion', 500, day(-165)));
  await openAccounts(page);
  await tab(page, 'الاشتراكات').click();
  const rowOf = (name) => main(page).locator('.subs-tbl tbody tr').filter({ has: page.locator('[data-sub-menu="' + name + '"]') });
  const menu = async (name, item) => { await main(page).locator('[data-sub-menu="' + name + '"]').click(); await page.getByRole('menuitem', { name: item, exact: true }).click(); };
  await expect(main(page).locator('[data-sub-add]')).toBeVisible();
  // ⋮ → «تعليق مؤقت» → «شهرين»
  await menu('Figma', 'تعليق مؤقت');
  await modal(page).getByRole('radio', { name: /^شهرين/ }).click();
  await modal(page).getByRole('button', { name: 'علّق' }).click();
  await expect.poll(() => (mock.accSubs.find((x) => x.name_key === 'figma') || {}).status).toBe('hold');
  const until = mock.accSubs.find((x) => x.name_key === 'figma').hold_until;
  expect(until > day(58) && until < day(63)).toBe(true);
  await expect(rowOf('Figma').locator('[data-sub-state="hold"]')).toContainText('معلّق لحد');
  // the selection: stop two, then one back
  await main(page).locator('[data-bulk-box="Canva"]').click(); await main(page).locator('[data-bulk-box="Notion"]').click();
  await expect(main(page).locator('[data-bulk="subs"]')).toContainText('محدد 2');
  await main(page).locator('[data-bulk-act="pause"]').click();
  await expect.poll(() => ['canva', 'notion'].map((k) => (mock.accSubs.find((x) => x.name_key === k) || {}).status)).toEqual(['paused', 'paused']);
  await expect(rowOf('Canva').locator('[data-sub-state="paused"]')).toHaveText('متوقف');
  await expect(main(page).locator('.kpi', { hasText: 'اشتراكات نشطة' })).toContainText('2 متوقف · 1 معلّق');
  await main(page).locator('[data-sub-menu="Canva"]').click(); // a stopped one is not renewed — «تفعيل» first
  await expect(page.getByRole('menuitem', { name: 'جدّد', exact: true })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'تفعيل الاشتراك', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await main(page).locator('[data-bulk-box="Canva"]').click();
  await main(page).locator('[data-bulk-act="resume"]').click();
  await expect.poll(() => mock.accSubs.find((x) => x.name_key === 'canva').status).toBe('active');
  await expect(rowOf('Canva').locator('[data-sub-state="active"]')).toBeVisible();
  // ⋮ → «تعديل»: a new name and a monthly cycle — its payments renamed, its state moved
  await menu('Figma', 'تعديل');
  await modal(page).locator('#name').fill('Figma Pro');
  await modal(page).getByRole('radio', { name: 'شهري' }).click();
  await modal(page).getByRole('button', { name: 'احفظ' }).click();
  await expect.poll(() => mock.acc.acc_expenses.find((x) => x.id === 81).sub_name).toBe('Figma Pro');
  await expect.poll(() => mock.accSubs.find((x) => x.name_key === 'figma pro') || null).toMatchObject({ status: 'hold', cycle: '1m' });
  await expect(rowOf('Figma Pro')).toContainText('شهري');
  // Safwat 2 Dec («أقدر أحدد المدة اللي أنا عايزها»): ⋮ → «دورة التجديد» → «مدة مخصصة» — every 45 days; a count over the limit is refused
  await menu('Figma Pro', 'دورة التجديد');
  await modal(page).getByRole('radio', { name: 'كل 6 شهور' }).waitFor();
  await modal(page).getByRole('radio', { name: 'مدة مخصصة' }).click();
  await modal(page).locator('[data-sub-custom] #cn').fill('2000');
  await pick(page, 'cu', 'يوم');
  await modal(page).getByRole('button', { name: 'احفظ' }).click();
  await expect(modal(page)).toContainText('اكتب رقم من 1 لحد 1095');
  await modal(page).locator('[data-sub-custom] #cn').fill('45');
  await modal(page).getByRole('button', { name: 'احفظ' }).click();
  await expect.poll(() => mock.accSubs.find((x) => x.name_key === 'figma pro').cycle).toBe('45d');
  await expect(rowOf('Figma Pro')).toContainText('كل 45 يوم');
  // ⋮ → «حذف» keeping the payments: off the tab, in «المحذوفة», back with «رجّعه»
  await menu('Canva', 'حذف');
  await modal(page).getByRole('button', { name: 'احذف' }).click();
  await expect(rowOf('Canva')).toHaveCount(0);
  expect(mock.acc.acc_expenses.find((x) => x.id === 80).voided_at).toBeNull();
  await main(page).locator('[data-subs-gone]').click();
  await modal(page).locator('[data-sub-restore="Canva"]').click();
  await expect(rowOf('Canva')).toHaveCount(1);
  // the selection → «حذف» with its payments voided too
  await main(page).locator('[data-bulk-box="Notion"]').click();
  await main(page).locator('[data-bulk-act="del"]').click();
  await modal(page).getByRole('checkbox', { name: /والغي دفعاته من المصروفات كمان \(2 دفعة/ }).click();
  await modal(page).getByRole('button', { name: 'احذف' }).click();
  await expect.poll(() => mock.acc.acc_expenses.filter((x) => x.sub_name === 'Notion').map((x) => !!x.voided_at)).toEqual([true, true]);
  await expect(rowOf('Notion')).toHaveCount(0);
});

// 0209 (Safwat 2 Dec — «في حالة تغيير الباقة أو السعر لو غلي في أي اشتراك يتم تطبيق ده على الجديد فقط»): ⋮ «تعديل» changes the price,
// plan and kind of the next renewal (acc_subscriptions) — the payments made keep theirs, the total of every payment in dollars is theirs,
// «جدّد» starts from the new price (the pounds left empty — what the card pays that day)
test('subscriptions (0209): a new price or plan from «تعديل» is for the next renewal only; the dollars of every payment add up', async ({ page }) => {
  const day = (n) => cairoDay(n);
  const pay = (id, amount, usd, on, ends) => ({ id, on_date: on, direction: 'withdraw', category: 'الاشتراكات', beneficiary: 'Fibo Search', beneficiary_other: false, amount, note: null, sub_name: 'Fibo Search', sub_is_other: false,
    sub_ends: ends, sub_alerts: ['month', 'week', 'day'], sub_note: null, sub_usd: usd, sub_plan: 'Starter Plan', details: null, staff_kind: null, reason: null, account: null, created_by: null, created_at: on + 'T10:00:00Z', voided_at: null });
  mock.acc.acc_expenses.push(pay(90, 2400, 50, day(-400), day(-35)), pay(91, 2697.2, 50, day(-35), day(330)));
  await openAccounts(page);
  await tab(page, 'الاشتراكات').click();
  const cells = async () => (await main(page).locator('.subs-tbl tbody tr', { hasText: 'Fibo Search' }).locator('td').allTextContents()).map((t) => t.replace(/[٬,]/g, '').trim());
  let c = await cells();
  expect([c[4], c[5], c[9]]).toEqual(['Starter Plan', '50.00', '100.00']); // the plan and price of the last payment; both payments' dollars
  await main(page).locator('[data-sub-menu="Fibo Search"]').click(); await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  await expect(modal(page)).toContainText('من التجديد الجاي');
  await modal(page).locator('#usd').fill('60');
  await modal(page).locator('#plan').fill('Pro Plan');
  await pick(page, 'f-subkind', 'Plugin');
  await modal(page).getByRole('button', { name: 'احفظ' }).click();
  await expect.poll(() => mock.accSubs.find((x) => x.name_key === 'fibo search') || null).toMatchObject({ price_usd: 60, plan: 'Pro Plan', kind: 'Plugin' });
  expect(mock.acc.acc_expenses.filter((x) => x.sub_name === 'Fibo Search').map((x) => [x.sub_usd, x.sub_plan])).toEqual([[50, 'Starter Plan'], [50, 'Starter Plan']]);
  await expect.poll(async () => { const x = await cells(); return [x[3], x[4], x[5], x[9]]; }).toEqual(['Plugin', 'Pro Plan', '60.00', '100.00']);
  c = await cells(); expect(c[11]).toBe('60.00 $3236.64 ج.م'); // a year at the new price, the pounds at the last payment's rate (2,697.20 ÷ 50)
  // «جدّد» from the new price: the pounds empty, the dollars and the plan the subscription's now
  await main(page).locator('[data-sub-menu="Fibo Search"]').click(); await page.getByRole('menuitem', { name: 'جدّد', exact: true }).click();
  await expect(modal(page).locator('#f-subusd')).toHaveValue('60');
  await expect(modal(page).locator('#f-subplan')).toHaveValue('Pro Plan');
  await expect(modal(page).locator('#f-amount')).toHaveValue('');
});

// 0209 (Safwat 2 Dec — «حط بقية الاشتراكات اللي مش موجودة حتى اللي مكتوب عليه expire» · «ضفلنا إني أعمل اشتراك مدى الحياة»): a subscription
// with no payment here (its own row — shown name, price, the dollars paid before the system) has no renewal day until one is written
// from «تعديل»; a lifetime one is never renewed nor due; a new payment can be «مدى الحياة» (no end asked)
test('subscriptions (0209): one with no payment here, its day written from «تعديل»; a lifetime one; a lifetime payment added', async ({ page }) => {
  const row = (name_key, x) => Object.assign({ name_key, status: 'active', hold_until: null, cycle: null, deleted_at: null, price_usd: null, plan: null, kind: null, name: null, ends: null, prior_usd: null, note: null }, x);
  mock.accSubs.push(row('dokan pro (marketplace)', { name: 'Dokan Pro (Marketplace)', kind: 'Plugin', price_usd: 249, prior_usd: 498, note: 'Starter Plan', cycle: '1y' }),
    row('woodmart', { name: 'Woodmart', kind: 'Plugin', price_usd: 29, prior_usd: 29, cycle: 'life', note: 'Theme & updates' }));
  await openAccounts(page);
  await tab(page, 'الاشتراكات').click();
  const cells = async (name) => (await main(page).locator('.subs-tbl tbody tr').filter({ has: page.locator('[data-sub-menu="' + name + '"]') }).locator('td').allTextContents()).map((t) => t.replace(/[٬,]/g, '').trim());
  let d = await cells('Dokan Pro (Marketplace)');
  expect([d[3], d[5], d[6], d[7], d[8], d[9], d[13]]).toEqual(['Plugin', '249.00', 'سنوي', '—', 'من غير تاريخ تجديد', '498.00', 'Starter Plan']);
  const w = await cells('Woodmart');
  expect([w[6], w[7], w[8], w[9], w[11]]).toEqual(['مدى الحياة', '—', 'مدى الحياة', '29.00', '— مدى الحياة']);
  await main(page).locator('[data-sub-menu="Woodmart"]').click();
  await expect(page.getByRole('menuitem', { name: 'جدّد', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // «تعديل» the one with no payment: its renewal day on its own row
  await main(page).locator('[data-sub-menu="Dokan Pro (Marketplace)"]').click(); await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  const ends = cairoDay(40); await modal(page).locator('#ends').fill(ends.split('-').reverse().join('/')); await modal(page).locator('#ends').press('Tab');
  await modal(page).getByRole('button', { name: 'احفظ' }).click();
  await expect.poll(() => (mock.accSubs.find((x) => x.name_key === 'dokan pro (marketplace)') || {}).ends).toBe(ends);
  await expect.poll(async () => (await cells('Dokan Pro (Marketplace)'))[8]).toMatch(/باقي (39|40) يوم/);
  // a lifetime payment: no end, no alert asked; its cycle written with its terms
  await main(page).locator('[data-sub-add]').click(); await expect(modal(page)).toBeVisible();
  await modal(page).locator('#f-amount').fill('21481.84');
  await pick(page, 'f-subname', 'Canva');
  await pick(page, 'f-subcycle', 'مدى الحياة');
  await expect(modal(page).locator('#f-subends')).toHaveCount(0);
  await modal(page).locator('#f-subusd').fill('399');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.acc.acc_expenses.find((x) => x.sub_name === 'Canva') || null).toMatchObject({ sub_usd: 399, sub_ends: cairoDay(0) });
  await expect.poll(() => (mock.accSubs.find((x) => x.name_key === 'canva') || {}).cycle).toBe('life');
});

// Safwat 3 Dec («ظبط فلاتر الاشتراك بشكل منطقي و منظم» — 2026-12-01-accounts-sheet.md decision 7, the table's filter): the table's own
// «فلتر» — the state in words (never «باقي N يوم»), the renewal day, the kind, the cycle, the plan, the price, the last payment — and its
// «ترتيب», by state first (the ones needing renewal on top, the stopped last); the kit's automatic filter is gone from this table
test('subscriptions: the filter by state in words, kind, cycle, plan, price and two days; the order by state puts the stopped last', async ({ page }) => {
  const day = (n) => cairoDay(n);
  const sub = (id, name, ends, usd, plan) => ({ id, on_date: day(-30), direction: 'withdraw', category: 'الاشتراكات', beneficiary: name, beneficiary_other: false, amount: 1000, note: null, sub_name: name, sub_is_other: false,
    sub_ends: ends, sub_alerts: ['month', 'week', 'day'], sub_note: null, sub_usd: usd, sub_plan: plan || null, details: null, staff_kind: null, reason: null, account: null, created_by: null, created_at: day(-30) + 'T10:00:00Z', voided_at: null });
  mock.acc.acc_expenses.push(sub(90, 'Figma', day(200), 170, 'Pro'), sub(91, 'Slack', day(300), 15), sub(92, 'Canva', day(20), 22), sub(93, 'Notion', day(-10), null));
  const row = (name_key, x) => Object.assign({ name_key, status: 'active', hold_until: null, cycle: null, deleted_at: null, price_usd: null, plan: null, kind: null, name: null, ends: null, prior_usd: null, note: null }, x);
  mock.accSubs.push(row('slack', { status: 'paused', kind: 'Software' }), row('figma', { kind: 'Software', cycle: '1y' }), row('canva', { kind: 'Web Service', cycle: '1m' }));
  await openAccounts(page);
  await tab(page, 'الاشتراكات').click();
  const card = main(page).locator('.table-card', { has: page.locator('.subs-tbl') });
  const names = () => main(page).locator('.subs-tbl tbody tr [data-sub-menu]').evaluateAll((els) => els.map((e) => e.getAttribute('data-sub-menu')));
  // the order «حسب الحالة»: انتهى · قرب يتجدد · ساري · متوقف
  await expect.poll(names).toEqual(['Notion', 'Canva', 'Figma', 'Slack']);
  await expect(card.locator('[data-sm-btn="subs"]')).toContainText('حسب الحالة');
  await expect(card.locator('[data-fm-btn^="auto"], [data-sm-btn^="auto"]')).toHaveCount(0);
  await expect(card.locator('[data-th-sub]')).toContainText('4 من 4 اشتراك');
  // the groups in their order; the state's seven words in theirs
  const open = async () => { await card.locator('[data-fm-btn="subs"]').click(); await expect(page.locator('[data-fm-menu="subs"]')).toBeVisible(); return page.locator('[data-fm-menu="subs"]'); };
  let menu = await open();
  await expect(menu.locator('[data-fm-tab] .fm-tl')).toHaveText(['الحالة', 'تاريخ التجديد', 'النوع', 'دورة التجديد', 'الباقة', 'السعر ($)', 'تاريخ آخر دفعة']);
  await expect(menu.locator('[data-fm-key="state"] .opt')).toHaveText(['ساري', 'قرب يتجدد', 'انتهى', 'من غير تاريخ تجديد', 'مدى الحياة', 'معلّق', 'متوقف']);
  await menu.locator('[data-fm="state:paused"]').click(); await menu.locator('[data-fm="state:expired"]').click();
  await expect(menu.locator('[data-fm-apply]')).toHaveText('اعرض 2 اشتراك');
  await menu.locator('[data-fm-apply]').click();
  await expect.poll(names).toEqual(['Notion', 'Slack']);
  await expect(card.locator('[data-af="subs"] [data-af-chip]')).toHaveCount(2);
  await expect(card.locator('[data-af="subs"]')).toContainText('الحالة: متوقف'); await expect(card.locator('[data-af="subs"]')).toContainText('الحالة: انتهى');
  await expect(card.locator('[data-th-sub]')).toContainText('2 من 4 اشتراك');
  await card.locator('[data-af="subs"] [data-af-clear]').click();
  await expect.poll(names).toEqual(['Notion', 'Canva', 'Figma', 'Slack']);
  // the kind: the list's kinds, then «من غير نوع»; the cycles on the rows, the shortest first; the plans, then «من غير باقة»
  menu = await open();
  await menu.locator('[data-fm-tab="kind"]').click();
  await expect(menu.locator('[data-fm-key="kind"] .opt')).toHaveText(['Plugin', 'Software', 'Hosting', 'Web Service', 'دومين', 'من غير نوع']);
  await menu.locator('[data-fm-tab="cycle"]').click();
  await expect(menu.locator('[data-fm-key="cycle"] .opt')).toHaveText(['شهري', 'سنوي']);
  await menu.locator('[data-fm-tab="plan"]').click();
  await expect(menu.locator('[data-fm-key="plan"] .opt')).toHaveText(['Pro', 'من غير باقة']);
  await menu.locator('[data-fm-tab="kind"]').click(); await menu.locator('[data-fm="kind:Software"]').click();
  await menu.locator('[data-fm-apply]').click();
  await expect.poll(names).toEqual(['Figma', 'Slack']);
  await card.locator('[data-af="subs"] [data-af-clear]').click();
  // the price: «لا يوجد» = no dollars written; the renewal day: a period
  menu = await open();
  await menu.locator('[data-fm-tab="usd"]').click(); await menu.locator('[data-fm="usd:none"]').click();
  await menu.locator('[data-fm-apply]').click();
  await expect.poll(names).toEqual(['Notion']);
  await card.locator('[data-af="subs"] [data-af-clear]').click();
  menu = await open();
  await menu.locator('[data-fm-tab="ends"]').click();
  await menu.locator('[data-fm-range="ends:0"]').fill(day(0)); await menu.locator('[data-fm-range="ends:1"]').fill(day(60));
  await menu.locator('[data-fm-apply]').click();
  await expect.poll(names).toEqual(['Canva']);
  await card.locator('[data-af="subs"] [data-af-clear]').click();
  // «ترتيب»: the name, then the latest renewal first (no day last)
  await card.locator('[data-sm-btn="subs"]').click(); await page.getByRole('option', { name: 'الاسم: أ ← ي' }).click();
  await expect.poll(names).toEqual(['Canva', 'Figma', 'Notion', 'Slack']);
  await card.locator('[data-sm-btn="subs"]').click(); await page.getByRole('option', { name: 'الأبعد تجديدًا الأول' }).click();
  await expect.poll(names).toEqual(['Slack', 'Figma', 'Canva', 'Notion']);
});

test('makers: Dokan balance, the open Dokan request, a deposit recorded here lowers the net; the brief and the Dokan statement read-only', async ({ page }) => {
  await openAccounts(page);
  await page.evaluate(() => window.IBReportBlocks.periodSet('makers-acc', { from: '2020-01-01', to: '2030-12-31' })); // Safwat 24 Nov: the tab's period — every date here
  await tab(page, 'حسابات المبتكرين').click();
  const table = main(page).locator('table.vendors-table');
  await expect(table.locator('thead th')).toContainText(['رصيد Dokan', 'الصافي']);
  const art = table.locator('tbody tr', { hasText: 'Art Craft' });
  await expect(art).toContainText('2,500.00');
  await expect(art.locator('[data-wd]')).toHaveText('طلب جديد'); await expect(art.locator('[data-wd-amt]')).toHaveText('1,200.00'); // the pending Dokan request (0078: its status and amount)
  await expect(table.locator('tbody tr', { hasText: 'Antikiano' }).locator('[data-wd]')).toHaveText('تم الرفض'); // the meeting of 23 Nov [#19]: the latest request shows even when Dokan cancelled it (its rejection)
  // 0078: an «عربون» of 700 paid to Art Craft is a «سحب» from his net («إضافة مبلغ»)
  await add(page, 'إضافة مبلغ', 'سحب');
  await pick(page, 'f-vendor', 'Art Craft');
  await modal(page).locator('#f-amount').fill('700');
  await pick(page, 'f-type', 'عربون');
  await saveForm(page);
  await expect.poll(() => mock.accWrites.length).toBe(1);
  expect(mock.accWrites[0]).toMatchObject({ table: 'acc_vendor_moves', vendor_id: V1, direction: 'withdraw', kind: 'عربون', kind_name: null, amount: 700 });
  await expect(art).toContainText('1,800.00'); // 2,500 − 700
  // the brief: no internal request, no payout here; the statement fetched on demand (the approval: its own case)
  await art.locator('[data-wd]').click();
  // wd-menu decision 1 (Safwat 19 Dec): the pending request opens on its own orders — the ones completed since his last approved withdrawal
  await expect(modal(page)).toContainText('طلب السحب رقم 501 — Art Craft');
  await expect(modal(page).locator('[data-vb-window="wd"]')).toContainText('النهارده — الطلب لسه مستني');
  await expect(modal(page)).toContainText('وبعدين وافق أو ارفض — الاتنين بيتكتبوا على Dokan نفسه');
  await expect(modal(page).getByRole('button', { name: /طلب سحب داخلي|تسجيل التحويل/ })).toHaveCount(0);
  // comments decision 10: «كشف حساب Dokan» and «نسخ CSV» left the popup — three buttons: «مشاركة» · «التقرير الكامل» · «إغلاق»; the statement is in the row's ⋮
  await expect(modal(page).locator('.modal-f button')).toHaveText(['مشاركة', 'التقرير الكامل', 'إغلاق']);
  await page.keyboard.press('Escape');
  await art.getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'كشف حساب Dokan' }).first().click();
  await expect(page.locator('.modal[role=dialog]', { hasText: 'كشف حساب Dokan — Art Craft' })).toBeVisible();
  // wd-menu decision 3: his balance on Dokan now, every request with its status, then the period's statement under them
  const stm = page.locator('.modal[role=dialog]', { hasText: 'كشف حساب Dokan' });
  await expect(stm.locator('[data-st-tile="bal"]')).toContainText('2,500.00');
  await expect(stm.locator('[data-st-wds] tbody tr')).not.toHaveCount(0);
  await expect(stm.locator('[data-st-wds]')).toContainText('#501');
  await expect(stm).toContainText('Order #55');
  expect(mock.statements).toEqual([expect.objectContaining({ vendor_id: V1 })]);
});

test('the columns (phase 4.1, every table): hiding one is saved for the member in user_prefs (table.cols); the first column stays', async ({ page }) => {
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  await expect(main(page).locator('table.vendors-table')).toHaveClass(/sticky-col1/);
  await main(page).locator('[data-cols^="tbl:حسابات المبتكرين"]').click();
  await expect(modal(page).locator('[data-col-item="المبتكر"] [role=switch], [data-col-item="المبتكر"] input').first()).toBeDisabled();
  await modal(page).locator('[data-col-item="رصيد Dokan"] [role=switch], [data-col-item="رصيد Dokan"] input').first().click();
  await saveForm(page);
  await expect(main(page).locator('table.vendors-table thead th', { hasText: 'رصيد Dokan' })).toBeHidden();
  await expect.poll(() => { const p = mock.prefs.find((x) => x.key === 'table.cols'); return p ? Object.entries(p.data).map(([k, v]) => [k, v.hidden]) : null; }).toEqual([['tbl:حسابات المبتكرين', ['رصيد Dokan']]]);
  // decision 50: the order by the six-dot grip (drag) — no arrows; the first column has no grip
  await main(page).locator('[data-cols^="tbl:حسابات المبتكرين"]').click();
  await expect(modal(page).getByRole('button', { name: /^لفوق|^لتحت/ })).toHaveCount(0);
  await expect(modal(page).locator('[data-col-item="المبتكر"] [data-grip]')).toHaveCount(0);
  const ids = () => modal(page).locator('[data-col-item]').evaluateAll((rs) => rs.map((r) => r.dataset.colItem));
  const before = await ids();
  const moving = before[3]; const target = before[1];
  const g = await modal(page).locator(`[data-col-item="${moving}"] [data-grip]`).boundingBox();
  const t = await modal(page).locator(`[data-col-item="${target}"]`).boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2, t.y + 4, { steps: 12 }); await page.mouse.up();
  await expect.poll(async () => (await ids()).indexOf(moving)).toBe(1);
  expect((await ids())[0]).toBe('المبتكر');
  await saveForm(page);
  await expect.poll(() => { const p = mock.prefs.find((x) => x.key === 'table.cols'); return p ? p.data['tbl:حسابات المبتكرين'].order.indexOf(moving) : -1; }).toBe(1);
  // another tab's table has its own button
  await tab(page, 'المبيعات').click();
  await expect(main(page).locator('[data-cols="tbl:تفاصيل المبيعات حسب حالة الأوردر"]')).toBeVisible();
});

test('sales come from our orders by status group; the moves log lists Dokan requests', async ({ page }) => {
  await openAccounts(page);
  await tab(page, 'المبيعات').click();
  // the mock's open orders are 6 and 8 days old: in the month's first days they fall in the month before, so the range is the last 30 days
  await main(page).getByRole('button', { name: 'اختيار الفترة' }).click();
  await page.getByRole('radio', { name: 'آخر 30 يومًا' }).click();
  await page.getByRole('button', { name: 'تحديث', exact: true }).click();
  const sales = main(page).locator('table').first();
  // Safwat 1 Dec [#9, #10] (dec1-requests phase 2): six groups, «مرتجع» · «ملغي» · «فشل» each on its own; the full cases are in dec1-phase2.spec
  for (const g of ['مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي', 'فشل', 'إجمالي الفترة']) await expect(sales).toContainText(g);
  await expect(sales).not.toContainText('مرتجع / ملغي');
  await expect(sales.locator('tr', { hasText: 'تحت التنفيذ' })).toContainText('4,543.00'); // the mock's open orders — now, whatever the period
  await tab(page, 'سجل الحركات').click();
  await main(page).getByRole('tab', { name: 'حسابات المبتكرين' }).last().click();
  await main(page).locator('.mlog-bar [aria-label="اختيار الفترة"]').click(); await page.getByRole('radio', { name: 'أقصى فترة' }).click(); await page.getByRole('button', { name: 'تحديث', exact: true }).click(); // the meeting of 23 Nov [#4]: the log opens on this month — the request of 25 Oct is older
  await expect(main(page).locator('.mlog-table')).toContainText('#501');
  await expect(main(page).locator('.mlog-table')).toContainText('طلب جديد');
});

test('ops (accounts.view = P, add N): no «المرتبات» rows, no add button; the server refuses a forced insert', async ({ page }) => {
  mock.acc.acc_expenses.push({ id: 90, on_date: cairo(), direction: 'withdraw', category: 'المرتبات', beneficiary: 'رواتب أكتوبر', beneficiary_other: true, amount: 9000, note: null, sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null, created_by: '00000000-0000-4000-8000-000000000001', created_at: '2026-10-27T08:00:00Z', voided_at: null },
    { id: 91, on_date: cairo(), direction: 'withdraw', category: 'الإعلانات', beneficiary: 'ميتا', beneficiary_other: true, amount: 3000, note: null, sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null, created_by: '00000000-0000-4000-8000-000000000001', created_at: '2026-10-27T08:00:00Z', voided_at: null });
  await openAccounts(page, OPS);
  await expect(main(page).locator('tr', { hasText: 'ميتا' })).toHaveCount(1);
  await expect(main(page).locator('tr', { hasText: 'رواتب أكتوبر' })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'إضافة مصروفات' })).toHaveCount(0);
  const r = await page.evaluate(() => window.IBAccounts.add('accountMoves', { account: 'حساب البنك', date: '2026-10-27', direction: 'deposit', amount: 5 }));
  expect(r).toEqual({ ok: false, reason: 'forbidden' });
  expect(mock.accWrites).toEqual([]);
});

test('accounts (approve P) edits its own move but only views the admin\'s', async ({ page }) => {
  mock.acc.acc_account_moves.push({ id: 70, account: 'حساب البنك', on_date: cairo(), direction: 'deposit', amount: 5000, note: null, created_by: '00000000-0000-4000-8000-000000000001', created_at: '2026-10-27T08:00:00Z', voided_at: null });
  await openAccounts(page, ACCOUNTS);
  await tab(page, 'الحساب الفعلي').click();
  const row = main(page).locator('tbody tr', { hasText: '5,000.00' }).last();
  await row.getByRole('button', { name: 'إجراءات الصف' }).click();
  await expect(page.locator('[role=menu]')).toContainText('عرض');
  await expect(page.locator('[role=menu]')).not.toContainText('حذف');
});

// the owner 18 Nov: «ضفلي امكانية رفض طلب السحب و يسمع علي dokan بالرفض»
test('owner 18 Nov: reject a pending Dokan request from ⋮ — a reason is required, woo-sync withdraw_reject cancels it, logged without the reason', async ({ page }) => {
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  const art = main(page).locator('table.vendors-table tbody tr', { hasText: 'Art Craft' });
  await art.getByRole('button', { name: /إجراءات Art Craft/ }).click();
  await page.locator('[role=menu]').getByText('رفض طلب السحب').click();
  const brief = page.locator('.modal.vb-modal');
  await expect(brief).toContainText('رفض طلب السحب #501 بمبلغ 1,200.00 ج.م؟');
  await brief.locator('[data-vb-reject-go]').click();
  await expect(brief.locator('[data-vb-res]')).toContainText('اكتب سبب الرفض الأول');
  expect(mock.rejects).toEqual([]);
  await brief.locator('[data-vb-reject-note]').fill('الحساب البنكي غلط');
  await brief.locator('[data-vb-reject-go]').click();
  await expect(brief.locator('[data-vb-res]')).toContainText('اترفض طلب السحب #501');
  expect(mock.rejects).toEqual([{ id: 501, by: ADMIN, note: 'الحساب البنكي غلط', result: 'ok' }]);
  expect(mock.acc.dokan_withdrawals.find((w) => w.id === 501).status).toBe('cancelled');
  await expect.poll(() => mock.activity.filter((a) => a.action === 'accounts.withdraw.reject').map((a) => a.new_value)).toEqual(['#501 · 1200']);
  expect(JSON.stringify(mock.activity)).not.toContain('الحساب البنكي غلط');
  await expect(brief.getByRole('button', { name: 'رفض الطلب' })).toHaveCount(0);
});

test('owner 18 Nov: the reject button sits next to the approve one in the brief; a member without accounts.approve sees neither', async ({ page }) => {
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  await main(page).locator('table.vendors-table tbody tr', { hasText: 'Art Craft' }).locator('[data-vreport]').click();
  const brief = page.locator('.modal.vb-modal');
  await expect(brief.locator('[data-vb-reject]')).toBeVisible();
  await brief.locator('[data-vb-reject]').click();
  await expect(brief.locator('[data-vb-reject-note]')).toBeVisible();
  await brief.locator('[data-vb-later]').click();
  await expect(brief.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'pending');
  expect(mock.rejects).toEqual([]);
});

// ---------------------------------------------------------------- phase 4.1 (docs/superpowers/plans/2026-10-28-phase-4-1-accounts-prototype.md)

test('approve a pending Dokan request from the brief (admin): confirm → woo-sync withdraw_approve, logged; with the push gate off nothing is approved', async ({ page }) => {
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  const art = main(page).locator('table.vendors-table tbody tr', { hasText: 'Art Craft' });
  mock.pushEnabled = false;
  await art.locator('[data-vreport]').click(); // the name opens the brief (no «تقرير» button)
  // comments decision 11: the approval is asked and answered inside the same popup — no second popup, the brief stays open
  const brief = page.locator('.modal.vb-modal');
  await brief.getByRole('button', { name: /موافقة على طلب السحب/ }).click();
  await expect(brief.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'ask');
  await expect(brief).toContainText('طلب السحب #501 بمبلغ 1,200.00 ج.م على Dokan — توافق عليه دلوقتي؟');
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(1);
  await brief.locator('[data-vb-approve]').click(); // 0143: no account picked → asked, nothing sent
  await expect(brief.locator('[data-vb-res]')).toHaveText('اختار الحساب اللي هيتحوّل منه للمبتكر الأول.');
  expect(mock.approvals).toEqual([]);
  await brief.locator('[data-vb-acc]').selectOption('حساب البنك');
  await brief.locator('[data-vb-approve]').click();
  await expect(brief.locator('[data-vb-res]')).toHaveText('الكتابة على Dokan مقفولة دلوقتي — الطلب ما اتوافقش عليه.');
  await expect(main(page)).toContainText('الكتابة على Dokan مقفولة دلوقتي');
  expect(mock.approvals).toEqual([{ id: 501, by: ADMIN, result: 'skipped', reason: 'push_disabled' }]);
  mock.pushEnabled = true;
  await brief.getByRole('button', { name: /موافقة على طلب السحب/ }).click(); // the same popup, again
  await brief.locator('[data-vb-later]').click(); // «بعدين»: nothing is sent, the request stays pending
  await expect(brief.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'pending');
  expect(mock.approvals).toHaveLength(1);
  await brief.getByRole('button', { name: /موافقة على طلب السحب/ }).click();
  await expect(brief.locator('[data-vb-acc]')).toHaveValue('حساب البنك'); // the account picked before is kept
  await brief.locator('[data-vb-approve]').click();
  await expect(brief.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'approved'); // the popup follows Dokan's mirror
  await expect(brief.locator('[data-vb-res]')).toContainText('اتوافق على طلب السحب #501');
  await page.keyboard.press('Escape');
  await expect(main(page)).toContainText('اتوافق على طلب السحب #501');
  expect(mock.approvals.at(-1)).toEqual({ id: 501, by: ADMIN, result: 'ok', account: 'حساب البنك' });
  // 0143: the cash transferred leaves the account picked, the maker its beneficiary
  expect(mock.acc.acc_account_moves.filter((m) => m.withdraw_id === 501).map((m) => [m.account, m.direction, m.amount, m.beneficiary])).toEqual([['حساب البنك', 'withdraw', 1200, 'Art Craft']]);
  expect(mock.acc.dokan_withdrawals.find((w) => w.id === 501).status).toBe('approved');
  await expect.poll(() => mock.activity.filter((a) => a.action === 'accounts.withdraw.approve').map((a) => a.new_value)).toEqual(['#501 · 1200']);
  expect(mock.accWrites.filter((w) => w.table === 'acc_vendor_moves')).toEqual([]); // no payout move: Dokan lowers the balance itself
  await art.locator('[data-vreport]').click();
  await expect(modal(page).getByRole('button', { name: /موافقة على طلب السحب/ })).toHaveCount(0);
  await expect(modal(page)).toContainText('تم الدفع على Dokan');
});

test('the approve button needs accounts.approve = F; the maker\'s file opens in place', async ({ page }) => {
  await openAccounts(page, ACCOUNTS);
  await tab(page, 'حسابات المبتكرين').click();
  const art = main(page).locator('table.vendors-table tbody tr', { hasText: 'Art Craft' });
  await art.locator('[data-vreport]').click();
  await expect(modal(page)).toContainText('تقرير مختصر — Art Craft');
  await expect(modal(page).getByRole('button', { name: /موافقة على طلب السحب/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(modal(page)).toHaveCount(0);
  await art.getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'افتح ملف المبتكر' }).first().click();
  await expect(page.locator('.drawer')).toBeVisible();
  expect(new URL(page.url()).hash).not.toContain('makers');
  await expect(main(page).getByRole('tab', { name: 'حسابات المبتكرين' })).toBeVisible(); // still on the accounts page
});

test('fields per type: a deposit takes its source and reason; a payroll to someone outside the team is staff / freelance; ads take the platform', async ({ page }) => {
  await openAccounts(page);
  await add(page, 'إضافة مصروفات', 'إيداع');
  await modal(page).locator('#f-amount').fill('300');
  await pick(page, 'f-cat', 'الاشتراكات');
  await expect(modal(page).locator('#f-subname')).toHaveCount(0); // a deposit is money coming back: no subscription fields
  await modal(page).locator('#f-src').fill('Canva');
  await pick(page, 'f-reason', 'إلغاء اشتراك');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.accWrites.length).toBe(1);
  expect(mock.accWrites[0]).toMatchObject({ category: 'الاشتراكات', direction: 'deposit', beneficiary: 'Canva', reason: 'إلغاء اشتراك', sub_name: null, sub_alerts: [] });
  await add(page, 'إضافة مصروفات', 'سحب');
  await modal(page).locator('#f-amount').fill('900');
  await pick(page, 'f-cat', 'المرتبات');
  await pick(page, 'f-ben', 'حد من بره الفريق');
  await modal(page).locator('#f-other').fill('سامح فريلانسر');
  await modal(page).getByText('فريلانس — شغل مرة واحدة وخلص').click();
  await saveForm(page);
  await expect.poll(() => mock.accWrites.length).toBe(2);
  expect(mock.accWrites[1]).toMatchObject({ category: 'المرتبات', beneficiary: 'سامح فريلانسر', beneficiary_other: true, staff_kind: 'freelance' });
  await add(page, 'إضافة مصروفات', 'سحب');
  await modal(page).locator('#f-amount').fill('500');
  await pick(page, 'f-cat', 'الإعلانات');
  await pick(page, 'f-plat', '+ إضافة منصة جديدة');
  await page.locator('.modal[role=dialog]', { hasText: 'إضافة منصة إعلانات' }).locator('input').first().fill('سناب شات');
  await page.locator('.modal[role=dialog]', { hasText: 'إضافة منصة إعلانات' }).getByRole('button', { name: 'إضافة' }).click();
  await expect.poll(() => mock.accWrites.filter((w) => w.table === 'acc_list_items')).toEqual([expect.objectContaining({ list: 'ads', name: 'سناب شات' })]);
  await saveForm(page);
  await expect.poll(() => mock.accWrites.filter((w) => w.table === 'acc_expenses').length).toBe(3);
  expect(mock.accWrites.filter((w) => w.table === 'acc_expenses')[2]).toMatchObject({ category: 'الإعلانات', beneficiary: 'سناب شات' });
});

test('subscriptions: «جدّد» opens a new expense a year on; the sales show the makers\' share', async ({ page }) => {
  await openAccounts(page);
  await add(page, 'إضافة مصروفات', 'سحب');
  await modal(page).locator('#f-amount').fill('450');
  await pick(page, 'f-cat', 'الاشتراكات');
  await pick(page, 'f-subname', 'Canva');
  const ends = cairoDay(5); const d = ends.split('-').reverse().join('/');
  await modal(page).locator('#f-subends').fill(d); await modal(page).locator('#f-subends').press('Tab');
  await modal(page).locator('#f-subusd').fill('15');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await tab(page, 'الاشتراكات').click();
  await expect(main(page).locator('.subs-tbl')).toContainText('Canva');
  await expect(main(page).locator('.subs-tbl [data-renew]')).toHaveCount(0); // Safwat 2 Dec: «جدّد» is in the ⋮ only
  await main(page).locator('[data-sub-menu="Canva"]').click(); await page.getByRole('menuitem', { name: 'جدّد', exact: true }).click();
  await expect(modal(page)).toBeVisible();
  await expect(modal(page).locator('#f-subends')).toHaveValue([ends.slice(8, 10), ends.slice(5, 7), Number(ends.slice(0, 4)) + 1].join('/'));
  await expect(modal(page).locator('#f-subusd')).toHaveValue('15'); // 0209: the renewal at its price now
  await expect(modal(page).locator('#f-amount')).toHaveValue('450');
  await modal(page).getByRole('button', { name: 'إلغاء' }).click();
  await tab(page, 'المبيعات').click();
  await expect(main(page).locator('table thead').first()).toContainText('حصة المبتكرين (ج.م)');
  await expect(main(page).locator('table thead').first()).not.toContainText('نسبة حصة إبتكر');
});

test('«تحديث من Dokan» brings a new request now; the withdraw filter shows only the makers with one', async ({ page }) => {
  await openAccounts(page, ACCOUNTS);
  await page.evaluate(() => window.IBReportBlocks.periodSet('makers-acc', { from: '2020-01-01', to: '2030-12-31' })); // Safwat 24 Nov: the tab's period — every date here
  await tab(page, 'حسابات المبتكرين').click();
  const table = main(page).locator('table.vendors-table');
  await expect(table.locator('tbody tr', { hasText: 'Antikiano' }).locator('[data-wd]')).toHaveText('تم الرفض'); // [#19]: its cancelled request
  mock.dokanNewRequests = [{ id: 601, woo_vendor_id: 44, vendor_id: V2, amount: 450, charge: 0, receivable: 450, status: 'pending', method: 'bank', requested_at: '2026-10-28 09:00:00', synced_at: '2026-10-28T09:00:00Z' }];
  // the owner (11 Nov): any call the member starts shows the busy pill with what is happening (busy.js; the mock answers at once,
  // so the pill's delay is 0 here)
  await page.evaluate(() => window.IBBusy.setDelay(0));
  await main(page).locator('[data-dokan-refresh]').click();
  await expect(page.locator('.busy-stack .busy-pill', { hasText: 'بنحدّث الأرصدة وطلبات السحب من Dokan…' })).toBeVisible();
  await expect(main(page)).toContainText('اتحدّثت أرصدة المبتكرين وطلبات السحب من Dokan — 2 طلب مستني الموافقة.');
  expect(mock.refreshes).toBe(1);
  await expect(table.locator('tbody tr', { hasText: 'Antikiano' }).locator('[data-wd]')).toHaveText('طلب جديد');
  // the filter: makers with a request only
  await main(page).locator('[data-wd-filter]').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'طلب جديد بس' }).first().click();
  await expect(table.locator('tbody tr')).toHaveCount(2); // Art Craft (#501) + Antikiano (#601)
  await expect(table.locator('tbody tr', { hasText: 'Art Craft' })).toHaveCount(1);
  await expect(main(page).locator('.table-title [data-th-sub]')).toContainText('طلب جديد بس'); // the head's count line (2026-11-13-table-head.md)
  await main(page).locator('[data-wd-filter]').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'طلبات السحب: الكل' }).first().click();
  await expect(table.locator('tbody tr', { hasText: 'Antikiano' })).toHaveCount(1);
  await expect(table.locator('tbody tr', { hasText: 'Bian eg' })).toHaveCount(0); // the meeting of 23 Nov [#17]: stopped, nothing on his account
});

test('the refresh needs accounts.view; ops (view P) may refresh, Dokan down → an error note', async ({ page }) => {
  await openAccounts(page, OPS);
  await tab(page, 'حسابات المبتكرين').click();
  mock.wooDown = true;
  await main(page).locator('[data-dokan-refresh]').click();
  await expect(main(page)).toContainText('Dokan مش بيرد دلوقتي');
});


// ---- phase 5.5 (the owner's prototype v2, plan decision 4): the accounts additions ----
test('5.5: the moves log has its own period (wide by default) and a bulk export; the owner 13 Nov: the expenses details card has no buttons in its head', async ({ page }) => {
  await openAccounts(page);
  // expenses details (the owner 13 Nov — «شيل الزراير من تفاصيل المصروفات»): the four categories with their total, no «بحث» / «فلتر» / «ترتيب» / columns
  const details = main(page).locator('.table-card', { hasText: 'تفاصيل المصروفات' });
  await expect(details.locator('tbody tr')).toHaveCount(5); // the four base kinds + «شحن» (shipping task 4 — 0238)
  await expect(details.locator('table')).toContainText('إجمالي الفئات'); // five kinds now (+ «شحن»)
  await expect(details.locator('[data-tq-btn], [data-fm-btn], [data-sm-btn], [data-cols], .af-row')).toHaveCount(0);
  // the moves log: the Dokan request of 25 Oct is in the wide default period; its own range field; the bulk bar exports the ticked rows
  await tab(page, 'سجل الحركات').click();
  await main(page).getByRole('tab', { name: 'حسابات المبتكرين' }).last().click();
  await main(page).locator('.mlog-bar [aria-label="اختيار الفترة"]').click(); await page.getByRole('radio', { name: 'أقصى فترة' }).click(); await page.getByRole('button', { name: 'تحديث', exact: true }).click(); // the meeting of 23 Nov [#4]: the log opens on this month — the request of 25 Oct is older
  await expect(main(page).locator('.mlog-table')).toContainText('#501');
  await expect(main(page).locator('.mlog-bar [aria-label="اختيار الفترة"]')).toBeVisible();
  await main(page).locator('.mlog-table [data-bulk-box]').first().click();
  await expect(main(page).locator('[data-bulk^="mlog-"] b')).toHaveText('محدد 1 حركة');
  await main(page).locator('[data-bulk-act="xlsx"]').click();
  await expect.poll(() => page.evaluate(() => window.__lastExport && window.__lastExport.rows)).toBe(2); // the header + one row
  await expect(main(page).locator('[data-bulk^="mlog-"]')).toHaveCount(0);
});

test('the owner 13 Nov: the moves log\'s calendar «مقارنة بفترة سابقة» puts each card against the same length before; «نسخ CSV» never hands a spreadsheet a formula (a name starting with =)', async ({ page }) => {
  const day = (n) => cairoDay(n);
  const exp = (id, on, amount, who) => ({ id, on_date: on, direction: 'withdraw', category: 'المصروفات', beneficiary: who || 'مكتب', beneficiary_other: true, amount, note: null, sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null, created_by: '00000000-0000-4000-8000-000000000001', created_at: on + 'T08:00:00Z', voided_at: null });
  mock.acc.acc_expenses.push(exp(95, day(-1), 500, '=HYPERLINK("http://x.example","اضغط")'), exp(96, day(-10), 200, null));
  await openAccounts(page);
  await page.evaluate(() => { window.__copied = []; navigator.clipboard.writeText = (t) => { window.__copied.push(t); return Promise.resolve(); }; });
  await tab(page, 'سجل الحركات').click();
  await main(page).getByRole('tab', { name: 'المصروفات' }).last().click();
  const out = main(page).locator('.kpi[aria-label="خارج"]');
  await expect(out.locator('.kpi-delta')).toHaveCount(0);
  // a 7-day period with the comparison: the period before holds the 200 one
  await main(page).locator('.mlog-bar .date-field').click();
  await page.locator('.dp .presets [role=radio]', { hasText: 'آخر 7 أيام' }).click();
  await page.locator('.dp [data-rp-compare="mlog"] input[type=checkbox]').check();
  await page.locator('.dp').getByRole('button', { name: 'تحديث' }).click();
  await expect(out).toContainText('500.00');
  await expect(out.locator('.kpi-delta')).toContainText('عن الفترة اللي قبلها (200.00)');
  await expect(out.locator('.kpi-delta .pill')).toHaveText('+150%');
  await main(page).locator('[data-mlog-csv]').click();
  await expect.poll(() => page.evaluate(() => (window.__copied || []).length)).toBe(1);
  const csv = await page.evaluate(() => window.__copied[0]);
  expect(csv).toContain("'=HYPERLINK");
  expect(csv).not.toMatch(/(^|,)"?=HYPERLINK/m);
});

test('5.5: the makers\' table shows the latest Dokan request per maker; the actual balance shows Ibtekr\'s balance after the makers\' Dokan balances', async ({ page }) => {
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  const table = main(page).locator('table.vendors-table');
  await expect(table.locator('thead th')).toContainText(['آخر طلب سحب']);
  await expect(table.locator('tbody tr', { hasText: 'Art Craft' }).locator('[data-last]')).toHaveAttribute('data-last', '2026-10-25');
  await expect(table.locator('tbody tr', { hasText: 'Art Craft' }).locator('[data-last]')).toContainText('25/10/2026');
  await expect(table.locator('tbody tr', { hasText: 'Antikiano' }).locator('[data-last]')).toHaveText('—'); // a cancelled request does not count
  await tab(page, 'الحساب الفعلي').click();
  const owed = main(page).locator('[data-owed]');
  await expect(owed).toContainText('رصيد إبتكر بعد حساب المبتكرين');
  await expect(owed).toContainText('2,500'); // Art Craft's Dokan balance
  await expect(owed.locator('[data-owed-wd]')).toContainText('1 مبتكر · منه 1,200.00 في 1 طلب سحب');
});

// 2026-12-26-dashboard-roles-tiles.md decision 4: «في طلب سحب مفتوح» = the requests still pending — an approved one is paid (Dokan took it off the
// balance), so it was counting money twice (on live: 2,884,854.48 in 209 requests where 11,350 in 2 were open)
test('decision 4: the owed card counts the pending withdrawals only — an approved one is not «مفتوح»', async ({ page }) => {
  mock.acc.dokan_withdrawals.push({ id: 502, woo_vendor_id: 2376, vendor_id: V1, amount: 5000, charge: 0, receivable: 5000, status: 'approved', method: 'bank', requested_at: '2026-10-10 12:00:00', synced_at: '2026-10-27T10:00:00Z' });
  await openAccounts(page);
  await tab(page, 'الحساب الفعلي').click();
  await expect(main(page).locator('[data-owed] [data-owed-wd]')).toContainText('1 مبتكر · منه 1,200.00 في 1 طلب سحب');
});

// the accounts report by period (decision 4): tests/e2e/reports.spec.mjs (phase 9 opened the reports page)

test('the meeting of 23 Nov [#27]: «كشف بالفترة» left the makers\' accounts — no sub-tab; Safwat 24 Nov: the tab\'s own period (this month) over the moves and the requests', async ({ page }) => {
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  await expect(main(page).locator('table.vendors-table')).toBeVisible();
  await expect(main(page).getByRole('tab', { name: 'كشف بالفترة' })).toHaveCount(0);
  await expect(main(page).locator('[data-acc-period] .date-field')).toHaveCount(1);
  expect(mock.statements.length).toBe(0); // no statement asked from Dokan
});

// phase 13 decision 61: «نظرة عامة» first and «التقارير» last in the accounts page
test('decision 61: the accounts tabs start with «نظرة عامة» (the period at a glance, each tile opens its tab) and end with «التقارير»', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  const tabs = main(page).locator('[role=tablist]').first().locator('[role=tab]');
  await expect(tabs).toHaveText(['نظرة عامة', 'المصروفات', 'الاشتراكات', 'المبيعات', 'حسابات المبتكرين', 'الحساب الفعلي', 'سجل الحركات', 'مفقودات', 'مصاريف مستردة', 'التقارير']);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#acc-overview$/);
  await expect(main(page).locator('[data-acc-ov]')).toHaveCount(6);
  await expect(main(page).locator('.kpi[aria-label="إجمالي المصروفات"]')).toBeVisible();
  await expect(main(page)).toContainText('المصروفات حسب النوع');
  await main(page).locator('[data-acc-ov="expenses"] button').click();
  await expect(tab(page, 'المصروفات')).toHaveAttribute('aria-selected', 'true');
  await tabs.last().click();
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
  await expect(main(page).locator('[data-accrep-page]')).toHaveCount(0); // comments decision 12: no «افتح في صفحة التقارير» on a reports tab
  await expect(main(page)).not.toContainText('افتح في صفحة التقارير');
});

// ---------------------------------------------------------------- 0078 (the owner, 11 Nov): the makers' settlement
const mvRow = (id, vendor_id, on_date, direction, kind, amount, extra = {}) => ({ id, vendor_id, on_date, direction, kind, kind_name: null, amount, note: null, created_by: null, created_at: on_date + 'T09:00:00Z', voided_at: null, settled_by: null, settled_at: null, ...extra });

test('0078: «الرصيد دلوقتي» is now (no period) and chains to the net; «إجراء» = «سحب» (عربون · مواصلات · أخرى) or «إيداع» (a correction with its title and description)', async ({ page }) => {
  await openAccounts(page);
  await page.evaluate(() => window.IBReportBlocks.periodSet('makers-acc', { from: '2020-01-01', to: '2030-12-31' })); // Safwat 24 Nov: the tab's period — every date here
  await tab(page, 'حسابات المبتكرين').click();
  await expect(main(page).locator('[data-acc-period]')).toHaveCount(1); // Safwat 24 Nov: the tab's period (the moves and the requests; the balance now)
  await expect(main(page).locator('.table-title h2', { hasText: 'حسابات المبتكرين' })).toBeVisible();
  await main(page).getByRole('button', { name: 'إضافة مبلغ', exact: true }).click();
  await expect(page.locator('[role=menu]')).toContainText('سحب — عربون · مواصلات · أخرى');
  await expect(page.locator('[role=menu]')).toContainText('إيداع خارجي');
  await page.keyboard.press('Escape');
  // «إيداع» = a correction: no kind, a title (required) and a description
  await add(page, 'إضافة مبلغ', 'إيداع');
  await expect(modal(page)).toContainText('إيداع خارجي للمبتكر');
  await expect(modal(page).locator('#f-type')).toHaveCount(0);
  await pick(page, 'f-vendor', 'Art Craft');
  await modal(page).locator('#f-amount').fill('300');
  await saveForm(page);
  await expect(modal(page).locator('#f-other')).toHaveAttribute('aria-invalid', 'true');
  await modal(page).locator('#f-other').fill('فرق مقاس مخصص');
  await modal(page).locator('#f-note').fill('العميل طلب مقاس أكبر');
  await saveForm(page);
  await expect.poll(() => mock.accWrites.length).toBe(1);
  expect(mock.accWrites[0]).toMatchObject({ table: 'acc_vendor_moves', vendor_id: V1, direction: 'deposit', kind: 'أخرى', kind_name: 'فرق مقاس مخصص', note: 'العميل طلب مقاس أكبر', amount: 300 });
  // «سحب»: مواصلات 150 + أخرى «خامات» 200
  await add(page, 'إضافة مبلغ', 'سحب');
  await pick(page, 'f-vendor', 'Art Craft'); await modal(page).locator('#f-amount').fill('150'); await pick(page, 'f-type', 'مواصلات');
  await saveForm(page); await expect(modal(page)).toBeHidden();
  await add(page, 'إضافة مبلغ', 'سحب');
  await pick(page, 'f-vendor', 'Art Craft'); await modal(page).locator('#f-amount').fill('200'); await pick(page, 'f-type', 'أخرى');
  await modal(page).locator('#f-other').fill('خامات اتشرت له');
  await saveForm(page); await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.accWrites.length).toBe(3);
  const table = main(page).locator('table.vendors-table');
  await expect(table.locator('thead th')).toContainText(['رصيد Dokan', 'العرابين', 'المواصلات', 'ديون أخرى', 'إيداع خارجي', 'الصافي', 'طلب السحب', 'آخر طلب سحب']);
  await expect(table.locator('thead th', { hasText: 'مكتمل — عدد' })).toHaveCount(0); // the orders by period live in «كشف بالفترة»
  // 2,500 − 150 − 200 + 300 = 2,450
  await expect(table.locator('[data-vbal="Art Craft"]')).toHaveText('2,450.00');
});

test('0078: «تسوية دلوقتي» files a request on Dokan for the whole Dokan balance (pending); the approval settles the open moves and transfers the rest', async ({ page }) => {
  mock.acc.dokan_balances.push({ vendor_id: V2, woo_vendor_id: 44, balance: 25000, earning: 30000, sales: 40000, orders: 20, synced_at: '2026-11-11T10:00:00Z' });
  const d = cairo();
  mock.acc.acc_vendor_moves.push(mvRow(81, V2, d, 'withdraw', 'عربون', 4000), mvRow(82, V2, d, 'withdraw', 'مواصلات', 1000));
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  const table = main(page).locator('table.vendors-table');
  const anti = table.locator('tbody tr', { hasText: 'Antikiano' });
  await expect(anti.locator('[data-vbal="Antikiano"]')).toHaveText('20,000.00'); // the owner's example: 25,000 − 4,000 − 1,000
  // the push gate off: nothing is filed
  mock.pushEnabled = false;
  await anti.getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'تسوية دلوقتي (تقفيل الحساب)' }).first().click();
  // comments decision 11: «تقفيل الحساب» is the short report's own popup, opened on the request's box with the open moves listed
  const settle = page.locator('.modal.vb-modal', { hasText: 'تقفيل حساب — Antikiano' });
  await expect(settle).toHaveAttribute('data-vb-modal', 'settle');
  await expect(settle.locator('[data-vb-tile]')).toHaveText([/رصيد Dokan\s*25,000\.00 ج\.م/, /العرابين\s*4,000\.00 ج\.م/, /المواصلات\s*1,000\.00 ج\.م/, /إيداع خارجي\s*0\.00 ج\.م/, /صافي الرصيد\s*20,000\.00 ج\.م/]);
  await expect(settle.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'settle');
  await expect(settle).toContainText('رصيده على Dokan 25,000.00 ج.م');
  // the owner 22 Nov: the amount is typed (up to the Dokan balance) and what the maker gets is said as it is typed
  await settle.locator('[data-vb-amount]').fill('25000');
  await expect(settle.locator('[data-vb-amt-msg]')).toContainText('الخصومات المفتوحة (5,000.00 ج.م) بتتصفّى منه — المبتكر يتحوّله 20,000.00 ج.م');
  await expect(settle.locator('[data-vb-moves]')).toHaveAttribute('open', '');
  await expect(settle.locator('[data-vb-moves] tbody tr')).toHaveCount(2);
  await settle.getByRole('button', { name: /اعمل طلب سحب على Dokan/ }).click();
  await expect(settle.locator('[data-vb-res]')).toHaveText('الكتابة على Dokan مقفولة دلوقتي — الطلب ما اتعملش.'); // the answer in the same popup
  await expect(main(page)).toContainText('الكتابة على Dokan مقفولة دلوقتي — الطلب ما اتعملش.');
  expect(mock.withdrawCreates).toEqual([{ vendor_id: V2, by: ADMIN, result: 'skipped', reason: 'push_disabled' }]);
  // the gate on: a pending request of 25,000 on Dokan, mirrored at once — and the same popup asks «وافق دلوقتي» / «بعدين»
  mock.pushEnabled = true;
  await settle.getByRole('button', { name: /اعمل طلب سحب على Dokan/ }).click();
  await expect(settle.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'ask');
  await expect(settle).toContainText('بمبلغ 25,000.00 ج.م على Dokan — توافق عليه دلوقتي؟');
  await expect(settle).toContainText('الخصومات المفتوحة (5,000.00 ج.م) بتتصفّى منه، واللي بيتحوّل للمبتكر 20,000.00 ج.م');
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(1); // no second popup
  await expect(main(page)).toContainText('بمبلغ 25,000.00 ج.م على Dokan — مستني موافقتك.');
  // the owner (11 Nov — «خلي يبقي زي popup notification»): the call ran under the busy pill at the bottom centre, which ends with the result
  await expect(page.locator('.busy-stack .busy-pill[data-busy="ok"]')).toContainText('بمبلغ 25,000.00 ج.م على Dokan — مستني موافقتك.');
  expect(mock.withdrawCreates.at(-1)).toMatchObject({ vendor_id: V2, by: ADMIN, result: 'ok', amount: 25000, status: 'pending' });
  await expect.poll(() => mock.activity.filter((a) => a.action === 'accounts.withdraw.create').length).toBe(1);
  await settle.locator('[data-vb-later]').click(); // «بعدين»: the request waits
  await expect(settle.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'pending');
  expect(mock.approvals || []).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(anti.locator('[data-wd]')).toHaveText('طلب جديد'); await expect(anti.locator('[data-wd-amt]')).toHaveText('25,000.00');
  await anti.getByRole('button', { name: /إجراءات/ }).click();
  await expect(page.locator('[role=menu]')).not.toContainText('تسوية دلوقتي'); // never with a pending request
  await page.keyboard.press('Escape');
  // the approval: the request covers the 5,000 of moves, 20,000 is transferred; Dokan's balance and the net follow
  await anti.locator('[data-vreport]').click();
  await expect(modal(page)).toContainText('واللي بيتحوّل للمبتكر 20,000.00 ج.م');
  await modal(page).getByRole('button', { name: /موافقة على طلب السحب/ }).click();
  const conf = page.locator('.modal.vb-modal');
  await expect(conf).toContainText('الخصومات المفتوحة (5,000.00 ج.م) بتتصفّى منه، واللي بيتحوّل للمبتكر 20,000.00 ج.م.');
  await conf.locator('[data-vb-acc]').selectOption('حساب البنك');
  await conf.locator('[data-vb-approve]').click();
  await expect(conf.locator('[data-vb-res]')).toContainText('واتصفّى منه 5,000.00 ج.م خصومات (2 حركة) — حوّل للمبتكر 20,000.00 ج.م.');
  await page.keyboard.press('Escape');
  await expect(main(page)).toContainText('واتصفّى منه 5,000.00 ج.م خصومات (2 حركة) — حوّل للمبتكر 20,000.00 ج.م.');
  expect(mock.acc.acc_vendor_settlements.at(-1)).toMatchObject({ vendor_id: V2, amount: 25000, consumed: 5000, carry_out: 0, cash: 20000, moves: 2 });
  await expect(anti.locator('[data-vbal="Antikiano"]')).toHaveText('0.00'); // Dokan 0 − nothing open
  await expect(anti.locator('[data-wd]')).toHaveText('تم الدفع'); await expect(anti.locator('[data-wd-amt]')).toHaveText('20,000.00');
  // a settled move is final: no «تعديل» / «حذف» in the moves log
  await tab(page, 'سجل الحركات').click();
  await main(page).getByRole('tab', { name: 'حسابات المبتكرين' }).last().click();
  const settled = main(page).locator('.mlog-table tbody tr', { hasText: 'Antikiano' }).filter({ hasText: 'عربون' }).first();
  await expect(settled).toContainText('اتصفّت مع طلب السحب #');
});

test('0078: «تسوية دلوقتي» needs accounts.approve = F', async ({ page }) => {
  mock.acc.dokan_balances.push({ vendor_id: V2, woo_vendor_id: 44, balance: 900, earning: 900, sales: 1200, orders: 2, synced_at: '2026-11-11T10:00:00Z' });
  await openAccounts(page, ACCOUNTS);
  await tab(page, 'حسابات المبتكرين').click();
  const anti = main(page).locator('table.vendors-table tbody tr', { hasText: 'Antikiano' });
  await anti.getByRole('button', { name: /إجراءات/ }).click();
  await expect(page.locator('[role=menu]')).toContainText('تقرير المبتكر');
  await expect(page.locator('[role=menu]')).not.toContainText('تسوية دلوقتي');
});


// 0143 (the owner 19 Nov — «اي سحب او ايداع … يجبلي الحساب … و دايما يبقي فيه مستفيد و كله يبقي مربوط ببعضه»)
test('0143: an expense names its account and makes one linked account move; a maker withdraw from «الحساب الفعلي» lands on his balance; a transfer makes its other side', async ({ page }) => {
  await openAccounts(page);
  // an expense without its account is refused; with it, the account move follows (beneficiary = the payee), after the overdraft warning
  await add(page, 'إضافة مصروفات', 'سحب');
  await modal(page).locator('#f-amount').fill('300');
  await pick(page, 'f-cat', 'المصاريف'); // Safwat 2 Dec: the kind «المصروفات» shows as «المصاريف» — the value written stays «المصروفات»
  await pick(page, 'f-ben', 'آخر');
  await modal(page).locator('#f-other').fill('مكتبة سمير');
  await modal(page).locator('#f-details').fill('ورق');
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(modal(page)).toContainText('اختار الحساب');
  expect(mock.accWrites).toEqual([]);
  await pick(page, 'f-macc', 'أوبريشن');
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(modal(page).locator('[data-acc-overdraft]')).toContainText('رصيد «أوبريشن» هيبقى -300.00 ج.م');
  expect(mock.accWrites).toEqual([]);
  await modal(page).getByRole('button', { name: 'احفظ برضه' }).click();
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.acc.acc_account_moves.map((m) => [m.account, m.direction, m.amount, m.beneficiary, !!m.expense_id])).toEqual([['أوبريشن', 'withdraw', 300, 'مكتبة سمير', true]]);
  await tab(page, 'الحساب الفعلي').click();
  const linked = main(page).locator('tr', { hasText: 'مكتبة سمير' });
  await expect(linked).toBeVisible();
  // «حذف» from the account tab voids the expense itself (and its move with it)
  await linked.getByRole('button', { name: 'إجراءات الصف' }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'حذف' }).first().click();
  await expect.poll(() => mock.acc.acc_expenses[0].voided_at).toBeTruthy();
  await expect.poll(() => mock.acc.acc_account_moves.filter((m) => !m.voided_at).length).toBe(0);
  // a withdraw for a maker from the account tab = a maker move with that account
  await add(page, 'إضافة مبلغ', 'سحب');
  await pick(page, 'f-account', 'حساب البنك');
  await pick(page, 'f-benkind', 'مبتكر');
  await pick(page, 'f-benname', 'Art Craft');
  await pick(page, 'f-type', 'عربون');
  await modal(page).locator('#f-amount').fill('500');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.acc.acc_vendor_moves.map((m) => [m.kind, m.amount, m.account])).toEqual([['عربون', 500, 'حساب البنك']]);
  await expect.poll(() => mock.acc.acc_account_moves.filter((m) => !m.voided_at && m.vendor_move_id).map((m) => [m.account, m.amount, m.beneficiary])).toEqual([['حساب البنك', 500, 'Art Craft']]);
  // Safwat 20 Dec: «سحب» / «إيداع» have no «حساب تاني» any more — a transfer is its own choice «تحويل بين الحسابات»
  await add(page, 'إضافة مبلغ', 'إيداع');
  await modal(page).locator('#f-benkind').click();
  await expect(page.locator('[role=listbox] [role=option], .sel-menu [role=option]', { hasText: 'حساب تاني' })).toHaveCount(0);
  await expect(page.locator('[role=listbox] [role=option], .sel-menu [role=option]', { hasText: 'مبتكر' }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await modal(page).getByRole('button', { name: 'إلغاء' }).click();
  await expect(modal(page)).toBeHidden();
  // a transfer bank → أوبريشن: the deposit on the other side, both shown
  await add(page, 'إضافة مبلغ', 'تحويل بين الحسابات');
  await expect(modal(page)).toContainText('تحويل بين الحسابات');
  await expect(modal(page).locator('#f-benkind')).toHaveCount(0);
  await pick(page, 'f-account', 'حساب البنك');
  await pick(page, 'f-toacc', 'أوبريشن');
  await modal(page).locator('#f-amount').fill('2000');
  await modal(page).locator('#f-note').fill('مصاريف الأسبوع');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.acc.acc_account_moves.filter((m) => !m.voided_at && m.beneficiary_kind === 'account').map((m) => [m.account, m.direction, m.amount]).sort()).toEqual([['أوبريشن', 'deposit', 2000], ['حساب البنك', 'withdraw', 2000]]);
  await expect(main(page).locator('tr', { hasText: 'تحويل إلى أوبريشن' })).toBeVisible();
  const inRow = main(page).locator('tr', { hasText: 'تحويل من حساب البنك' });
  await expect(inRow).toBeVisible();
  // its deposit side opens in the same popup, read the right way: from the bank, to أوبريشن
  await inRow.getByRole('button', { name: 'إجراءات الصف' }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'تعديل' }).first().click();
  await expect(modal(page)).toContainText('تعديل — تحويل بين الحسابات');
  await expect(modal(page).locator('#f-account')).toContainText('حساب البنك');
  await expect(modal(page).locator('#f-toacc')).toContainText('أوبريشن');
  await expect(modal(page).locator('#f-note')).toHaveValue('مصاريف الأسبوع'); // the live test 20 Dec: read without the server's «تحويل من …»
  await modal(page).locator('#f-amount').fill('2500');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.acc.acc_account_moves.filter((m) => !m.voided_at && m.beneficiary_kind === 'account').map((m) => [m.account, m.direction, m.amount, m.beneficiary]).sort()).toEqual([['أوبريشن', 'deposit', 2500, 'حساب البنك'], ['حساب البنك', 'withdraw', 2500, 'أوبريشن']]);
  // saved on the withdraw side, so the note is never prefixed twice
  expect(mock.acc.acc_account_moves.filter((m) => !m.voided_at && m.beneficiary_kind === 'account').map((m) => [m.direction, m.note]).sort()).toEqual([['deposit', 'تحويل من حساب البنك — مصاريف الأسبوع'], ['withdraw', 'مصاريف الأسبوع']]);
  // Safwat 14 Dec (0255): «إعلانات» → the platform, the account move alone (no expense — Meta's own numbers are the ads expense)
  const exp0 = mock.acc.acc_expenses.length;
  await add(page, 'إضافة مبلغ', 'سحب');
  await pick(page, 'f-account', 'حساب البنك');
  await pick(page, 'f-benkind', 'إعلانات');
  await saveForm(page);
  await expect(modal(page).locator('[role=alert], .err', { hasText: 'اختار المنصة' }).first()).toBeVisible();
  await pick(page, 'f-benname', 'تيك توك');
  await modal(page).locator('#f-amount').fill('750');
  await saveForm(page);
  await expect(modal(page)).toBeHidden();
  await expect.poll(() => mock.acc.acc_account_moves.filter((m) => !m.voided_at && m.beneficiary_kind === 'ads').map((m) => [m.account, m.direction, m.amount, m.beneficiary])).toEqual([['حساب البنك', 'withdraw', 750, 'تيك توك']]);
  expect(mock.acc.acc_expenses.length).toBe(exp0);
});

// Safwat 24 Nov («لما بعدل التاريخ في حساب المبتكرين الأرقام مبتتغيرش» — picked «رصيد آخر الفترة من Dokan») and 13 Dec («لما بغير
// التاريخ بتجيب ارقام غلط» — Dokan's opening row was the same for every store): a period that ends before today shows each maker's
// balance at its last day = his balance now less what his statement from the day after to today moved; this month stays «دلوقتي»
test('makers\' accounts: a past period = each maker\'s balance now less his statement rows after the day (never Dokan\'s opening row); this month = now', async ({ page }) => {
  mock.acc.dokan_balances.push({ vendor_id: V2, woo_vendor_id: 44, balance: 300, earning: 300, sales: 300, orders: 1, synced_at: '2026-11-11T10:00:00Z' });
  mock.statementRows = [{ date: '2026-09-01', type: 'opening_balance', title: 'Opening Balance', debit: 0, credit: 0, balance: 78744.6 },
    { date: '2026-09-03 14:00:00', type: 'dokan_orders', title: 'Order', debit: 250, credit: 0, balance: 78994.6, ref: 9 },
    { date: '2026-09-10 10:00:00', type: 'dokan_withdraw', title: 'Withdraw', debit: 0, credit: 50, balance: 78944.6 }];
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  await expect(main(page).locator('[data-acc-period]')).toContainText('دلوقتي');
  expect(mock.statements.length).toBe(0); // this month: no statement asked
  await page.evaluate(() => window.IBReportBlocks.periodSet('makers-acc', { from: '2026-08-01', to: '2026-08-31' }));
  await tab(page, 'المصروفات').click(); await tab(page, 'حسابات المبتكرين').click();
  await expect(main(page).locator('[data-acc-period]')).toContainText('يوم');
  await expect.poll(() => mock.statements.length).toBeGreaterThan(0);
  const to = mock.statements[0].to; expect(to >= '2026-09-01').toBe(true);
  expect(mock.statements.every((x) => x.from === '2026-09-01' && x.to === to)).toBe(true); // from the day after to today
  await expect(main(page).locator('[data-acc-atend="loading"]')).toHaveCount(0);
  // Antikiano had 300 now; after Aug 31 Dokan credited 250 and paid out 50 → 100 on Aug 31 — never the opening row's 78,744.60
  const row = main(page).locator('tr', { has: page.locator('[data-vreport="Antikiano"]') });
  await expect(row).toContainText('100.00');
  await expect(main(page)).not.toContainText('78,744.60');
});

test('Safwat 12 Dec: «مصاريف مستردة» = a maker\'s deposit his balance does not cover — in the expenses now, gone once his balance covers it', async ({ page }) => {
  mock.acc.dokan_balances.push({ vendor_id: V2, woo_vendor_id: 44, balance: 300, earning: 300, sales: 300, orders: 1, synced_at: '2026-11-11T10:00:00Z' });
  const d = cairo();
  mock.acc.acc_vendor_moves.push(mvRow(91, V2, d, 'withdraw', 'عربون', 1000)); // 300 covered, 700 not
  await openAccounts(page);
  await tab(page, 'المصروفات').click();
  const card = main(page).locator('.cat-card', { hasText: 'مصاريف مستردة' });
  await expect(card).toContainText('700.00');
  await expect(main(page).locator('.sum-card')).toContainText('700.00'); // in the period's total (no other expense here)
  await card.locator('.kpi-details').click();
  const pop = page.locator('.modal').last();
  await expect(pop).toContainText('Antikiano'); await expect(pop.locator('tbody tr').first()).toContainText('1,000.00'); await expect(pop.locator('tbody tr').first()).toContainText('700.00');
});

test('Safwat 13 Dec: «مصاريف مستردة» tab — each maker move with its state, the old sheet rows «مسترد» and out of the expenses (0250)', async ({ page }) => {
  mock.acc.dokan_balances.push({ vendor_id: V2, woo_vendor_id: 44, balance: 300, earning: 300, sales: 300, orders: 1, synced_at: '2026-11-11T10:00:00Z' });
  const d = cairo();
  mock.acc.acc_vendor_moves.push(mvRow(91, V2, d, 'withdraw', 'عربون', 1000, { account: 'حساب البنك' }), // 300 covered, 700 not → «مخصوم مؤقتًا»
    mvRow(92, V1, d, 'withdraw', 'مواصلات', 80, { settled_by: 5, settled_at: d + 'T10:00:00Z' })); // settled → «مسترد»
  const exp = (id, amount, details, extra = {}) => ({ id, on_date: d, direction: 'withdraw', category: 'المصروفات', beneficiary: null, beneficiary_other: false, amount, note: 'شيت المصاريف', sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null,
    details, created_by: null, created_at: d + 'T08:00:00Z', voided_at: null, recovered_at: null, ...extra });
  mock.acc.acc_expenses.push(exp(301, 450, 'مواصلات بوسطة — Art Craft', { recovered_at: d + 'T12:00:00Z' }), exp(302, 120, 'ورق طباعة'));
  await openAccounts(page);
  await tab(page, 'المصروفات').click();
  // the recovered sheet row left the expenses: 120 + the 700 «مصاريف مستردة» now
  await expect(main(page).locator('.sum-card')).toContainText('820.00');
  await tab(page, 'مصاريف مستردة').click();
  const cards = main(page).locator('[data-rec-cards]');
  await expect(cards).toContainText('700.00'); // مخصوم مؤقتًا دلوقتي
  await expect(cards).toContainText('1,000.00'); // لسه على المبتكرين
  await expect(cards).toContainText('530.00'); // اتسترد في الفترة: 80 + 450
  await expect(main(page).locator('[data-rec-state]')).toHaveCount(3);
  const row = (id) => main(page).locator('tr', { has: page.locator('[data-rec-row="' + id + '"]') });
  await expect(row('m91')).toContainText('مخصوم مؤقتًا من حساب البنك'); await expect(row('m91')).toContainText('Antikiano');
  await expect(row('m92')).toContainText('مسترد'); await expect(row('m92')).toContainText('مواصلات');
  await expect(row('e301')).toContainText('مسترد'); await expect(row('e301')).toContainText('Art Craft'); await expect(row('e301')).toContainText('450.00');
  // Safwat 13 Dec («ضيف الإجمالي في أي جدول فيه حسابات»): a totals row, and the head line says the sum as text (it read «[object HTMLSpanElement]»)
  const card = main(page).locator('.card', { has: page.locator('.recovered-table') });
  await expect(card.locator('tfoot tr.total')).toContainText('الإجمالي'); await expect(card.locator('tfoot tr.total')).toContainText('1,530.00');
  await expect(card).toContainText('1,530.00 ج.م'); await expect(card).not.toContainText('[object');
});

// Safwat 19 Dec (confirmed-word decision 8, «أ»): what each maker is settled on — completed / cancelled / returned since his last approved
// withdrawal, each count opens its orders with photos; ⋮ «إصدار فاتورة للمبتكر» = a summary tab and the completed orders tab, shareable
test('makers: completed / cancelled / returned counts since the last approved withdrawal, and «إصدار فاتورة للمبتكر»', async ({ page }) => {
  await openAccounts(page);
  await page.evaluate(() => window.IBReportBlocks.periodSet('makers-acc', { from: '2020-01-01', to: '2030-12-31' }));
  await tab(page, 'حسابات المبتكرين').click();
  const table = main(page).locator('table.vendors-table');
  await expect(table.locator('thead th')).toContainText(['أوردرات مكتملة', 'أوردرات ملغية', 'أوردرات مرتجعة']);
  const art = table.locator('tbody tr', { hasText: 'Art Craft' });
  await expect(art.locator('td').filter({ hasText: '…' })).toHaveCount(0);
  const btn = table.locator('[data-vset]').first();
  if (await btn.count()) { await btn.click(); const sp = page.locator('.modal[data-mlines="completed"]'); await expect(sp).toBeVisible(); await expect(sp.locator('[data-settle="completed"] tbody tr')).not.toHaveCount(0); await sp.locator('.btn-text', { hasText: 'إغلاق' }).click(); }
  await art.locator('.act-col button, td:last-child button').last().click();
  await page.getByRole('menuitem', { name: 'إصدار فاتورة للمبتكر' }).click();
  const inv = page.locator('.modal[data-invoice="Art Craft"]'); await expect(inv).toBeVisible();
  await expect(inv.locator('[data-inv-sum]')).toContainText('حق المبتكر من الأوردرات المكتملة'); await expect(inv.locator('[data-inv-sum]')).toContainText('الصافي دلوقتي');
  // decision 11: four numbers on top, his share (not the order's value), no zero rows, and «تحصيل خارجي» only when the maker has it
  await expect(inv.locator('.inv-kpi')).toHaveCount(4);
  await expect(inv.locator('[data-inv-row="المواصلات"], [data-inv-row="تحصيل خارجي — نصيب إبتكر"]')).toHaveCount(0);
  await inv.getByRole('tab', { name: /الأوردرات المكتملة/ }).click(); await expect(inv.locator('[data-inv-sum]')).toHaveCount(0);
  await expect(inv.getByRole('tab', { name: /الأوردرات المكتملة/ })).toHaveAttribute('aria-selected', 'true'); await expect(inv.getByRole('tab', { name: 'الملخص' })).toHaveAttribute('aria-selected', 'false'); // the underline follows the click (decision 13)
  await expect(inv.locator('[data-settle="completed"] thead th')).not.toContainText(['القيمة']);
  await expect(inv.locator('[data-share]')).toBeVisible();
});

test('makers ⋮ (Safwat 19 Dec, wd-menu): «تقرير المبتكر» = the full report, «طلب السحب» = its own orders, «كشف حساب Dokan» = balance + requests', async ({ page }) => {
  await openAccounts(page);
  await page.evaluate(() => window.IBReportBlocks.periodSet('makers-acc', { from: '2020-01-01', to: '2030-12-31' }));
  await tab(page, 'حسابات المبتكرين').click();
  const table = main(page).locator('table.vendors-table'); const art = table.locator('tbody tr', { hasText: 'Art Craft' });
  await expect(art.locator('td').filter({ hasText: '…' })).toHaveCount(0);
  const cell = art.locator('[data-vset="completed"]'); const done = (await cell.count()) ? Number((await cell.textContent()).trim()) : 0;
  const menu = async (label) => { await art.locator('.act-col button, td:last-child button').last().click(); await page.getByRole('menuitem', { name: label }).click(); };
  // «تقرير المبتكر»: the whole report since he started — not the short report
  await menu('تقرير المبتكر');
  await expect(modal(page)).toContainText('التقرير الكامل — Art Craft'); await expect(modal(page).locator('[data-vfull-scope]')).toBeVisible();
  await page.keyboard.press('Escape');
  // «طلب السحب»: a request still waiting = the orders completed since his last approved withdrawal up to today — the column's own count
  await menu(/^طلب السحب/);
  const wd = page.locator('.modal.vb-modal'); await expect(wd).toContainText('طلب السحب رقم 501 — Art Craft');
  await expect(wd.locator('[data-vb-window="wd"]')).toContainText('Dokan مابيقولش');
  if (done) await expect(wd.locator('[data-vb-period="wd"] .dt-total')).toContainText(done + ' أوردر');
  else await expect(wd.locator('[data-vb-period="wd"]')).toHaveCount(0);
  await expect(wd.locator('[data-vb-ask]')).toBeVisible(); // the approval stays in the same popup
  await page.keyboard.press('Escape');
  // «كشف حساب Dokan»: the balance now, every request with its status (a row opens that request), the statement under them
  await menu('كشف حساب Dokan');
  const st = page.locator('.modal[data-statement="Art Craft"]');
  await expect(st.locator('[data-st-tile="bal"]')).toContainText('2,500.00');
  await expect(st.locator('[data-st-wds] tbody tr').first()).toContainText('#501');
  await expect(st.locator('[data-st-rows]')).toContainText('Order #55');
  await st.locator('[data-st-wds] tbody tr').first().click();
  await expect(page.locator('.modal.vb-modal')).toContainText('طلب السحب رقم 501');
});

// 0268 (ship-money-pickup ب3 — decisions 14, 15): «تحصيل المبتكر» — its own column in «حسابات المبتكرين» (and the total row), deducted from
// the net; its rows in «مصاريف مستردة» with their state and in the totals
test('0268: «تحصيل المبتكر» is a column of «حسابات المبتكرين» (total row too) and a row of «مصاريف مستردة»', async ({ page }) => {
  mock.acc.dokan_balances.push({ vendor_id: V2, woo_vendor_id: 44, balance: 700, earning: 700, sales: 700, orders: 1, synced_at: '2026-11-11T10:00:00Z' });
  const d = cairo();
  mock.acc.acc_vendor_moves.push(mvRow(95, V2, d, 'withdraw', 'تحصيل المبتكر', 1000, { order_id: 181668, note: 'مندوبه حصّل أوردر IB-181668' }));
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  const t = main(page).locator('.vendors-table');
  await expect(t.locator('thead')).toContainText('تحصيل خارجي');
  const row = t.locator('tbody tr', { hasText: 'Antikiano' });
  await expect(row).toContainText('1,000.00'); await expect(row.locator('[data-vbal="Antikiano"]')).toContainText('-300.00');
  await expect(t.locator('tfoot tr.total')).toContainText('1,000.00');
  await expect(t.locator('thead')).not.toContainText('متبقي من تسوية');
  await tab(page, 'مصاريف مستردة').click();
  const rec = main(page).locator('tr', { has: page.locator('[data-rec-row="m95"]') });
  await expect(rec).toContainText('تحصيل المبتكر'); await expect(rec).toContainText('مخصوم مؤقتًا');
});

// Safwat 20 Dec: «تحصيل خارجي» is always a column of «حسابات المبتكرين» (even before any maker has one) — hidden or shown back
// from the kit's «أعمدة الجدول», kept for the member
test('Safwat 20 Dec: «تحصيل خارجي» is always a column, and «أعمدة الجدول» hides it', async ({ page }) => {
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  const t = main(page).locator('.vendors-table');
  const th = t.locator('thead th', { hasText: 'تحصيل خارجي' });
  await expect(th).toBeVisible();
  await main(page).getByRole('button', { name: 'أعمدة الجدول — حسابات المبتكرين' }).click();
  const modal = page.locator('.modal', { hasText: 'أعمدة الجدول' });
  await modal.locator('[data-col-item="تحصيل خارجي"] [role=switch], [data-col-item="تحصيل خارجي"] input').first().click();
  await modal.getByRole('button', { name: 'حفظ' }).click();
  await expect(th).toBeHidden();
});

// Safwat 21 Dec (decision 12 — 0278): «تحصيل خارجي» = Ibtekr's share only (the collected amount less the maker's earning on that order) from
// the first day, the net follows it; «تقرير المبتكر» and «فاتورة المبتكر» list each collection — collected · his · Ibtekr's
test('0278: «تحصيل خارجي» counts Ibtekr\'s share only, and the report and the invoice list each collection', async ({ page }) => {
  mock.acc.dokan_balances.push({ vendor_id: V2, woo_vendor_id: 44, balance: 700, earning: 700, sales: 700, orders: 1, synced_at: '2026-11-11T10:00:00Z' });
  const d = cairo();
  mock.acc.acc_vendor_moves.push(mvRow(96, V2, d, 'withdraw', 'تحصيل المبتكر', 1000, { order_id: 181668, note: 'مندوبه حصّل' }));
  mock.acc.collections = [{ move_id: 96, earning: 700 }];
  await openAccounts(page);
  await tab(page, 'حسابات المبتكرين').click();
  const t = main(page).locator('.vendors-table');
  const row = t.locator('tbody tr', { hasText: 'Antikiano' });
  await expect(row).toContainText('300.00'); await expect(row.locator('[data-vbal="Antikiano"]')).toContainText('400.00');
  await row.locator('[data-vreport="Antikiano"]').click();
  const rep = page.locator('.modal.vb-modal');
  const tb = rep.locator('[data-vb-collect]');
  await expect(tb.locator('tbody tr').first()).toContainText('#181668');
  await expect(tb.locator('tbody tr').first()).toContainText('1,000.00'); await expect(tb.locator('tbody tr').first()).toContainText('700.00');
  await expect(tb.locator('tbody tr').first()).toContainText('مستني «مكتمل»');
  await page.keyboard.press('Escape');
  await row.locator('.act-col button, td:last-child button').last().click();
  await page.getByRole('menuitem', { name: 'إصدار فاتورة للمبتكر' }).click();
  const inv = page.locator('.modal[data-invoice="Antikiano"]'); await expect(inv).toBeVisible();
  await expect(inv.locator('[data-inv-row="تحصيل خارجي — نصيب إبتكر"]')).toContainText('300.00');
  await expect(inv.locator('[data-inv-row="متبقي من آخر تسوية"]')).toHaveCount(0);
  await inv.getByRole('tab', { name: /التحصيل الخارجي/ }).click();
  await expect(inv.locator('[data-vb-collect] tbody tr').first()).toContainText('#181668');
});
