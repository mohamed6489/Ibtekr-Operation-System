import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «عربون عميل» (Safwat 14 Dec — docs/superpowers/plans/2026-12-14-perms-review.md decision 4; 0254). Mock only: a click on «قيمة العربون»
// opens the popup (no typing in the card); «حفظ» sends order_deposit_set with the amount, the account and the day; the card shows it.
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function openOrders(page, email) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders #list .card').first()).toBeVisible();
}

test('decision 4 — «قيمة العربون» opens «عربون IB-…»: amount + account + day → one order_deposit_set; the card shows the deposit', async ({ page }) => {
  await openOrders(page, 'admin.dev@ibtekr.local');
  const dep = page.locator('#orders [data-depop="180686"]').first();
  await expect(dep).toHaveJSProperty('tagName', 'BUTTON'); // the card's «العربون» cell: read there, written in its popup only
  await dep.click();
  const m = page.locator('.modal').filter({ hasText: 'عربون IB-180686' });
  await expect(m).toBeVisible();
  await expect(m).toContainText('عربون عميل');
  await m.locator('#amount').fill('500');
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toHaveCount(0);
  await expect.poll(() => (mock.depositCalls || []).length).toBe(1);
  const call = mock.depositCalls[0];
  expect([call.p_order, call.p_amount, call.p_account]).toEqual([180686, 500, 'حساب البنك']);
  expect(call.p_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const mv = mock.acc.acc_account_moves.find((x) => x.order_id === 180686);
  expect([mv.direction, mv.beneficiary_kind, mv.amount]).toEqual(['deposit', 'customer', 500]);
  await expect(page.locator('#orders [data-depop="180686"]').first()).toContainText('500 ج.م');
});

// Safwat 15 Dec (0262) and 19 Dec (0265 — InstaPay is the bank account): the deposit goes into «حساب البنك · محفظة إلكترونية» only.
test('0265 — the deposit account list is the bank and the e-wallet only; the e-wallet is sent as picked', async ({ page }) => {
  await openOrders(page, 'admin.dev@ibtekr.local');
  await page.locator('#orders [data-depop="180686"]').first().click();
  const m = page.locator('.modal').filter({ hasText: 'عربون IB-180686' });
  await expect(m).toBeVisible();
  await m.locator('#amount').fill('400');
  await m.locator('#account').click();
  const list = m.getByRole('listbox');
  await expect(list.getByRole('option')).toHaveText(['حساب البنك', 'محفظة إلكترونية']);
  await list.getByRole('option', { name: 'محفظة إلكترونية' }).click();
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toHaveCount(0);
  await expect.poll(() => (mock.depositCalls || []).length).toBe(1);
  expect(mock.depositCalls[0].p_account).toBe('محفظة إلكترونية');
});

// Safwat 19 Dec (perms-review decision 6): «مؤكد بعربون» from anywhere — an order with no deposit opens the deposit popup first
// (cancel = nothing changes); an order that already has a deposit is confirmed at once and the deposit goes to «حساب البنك».
test('decision 6 — «مؤكد بعربون» on an order with no deposit opens the popup; cancel keeps the confirm, save confirms with the account', async ({ page }) => {
  await openOrders(page, 'admin.dev@ibtekr.local');
  const sel = page.locator('#orders select[data-cf="180686"]').first();
  await sel.selectOption('مؤكد بعربون');
  const m = page.locator('.modal').filter({ hasText: 'تأكيد بعربون — IB-180686' });
  await expect(m).toBeVisible();
  await m.getByRole('button', { name: 'إغلاق' }).first().click();
  await expect(m).toHaveCount(0);
  await expect(page.locator('#orders select[data-cf="180686"]').first()).toHaveValue('مؤكد بدون عربون');
  expect(mock.depositCalls || []).toEqual([]);
  await page.locator('#orders select[data-cf="180686"]').first().selectOption('مؤكد بعربون');
  await expect(m).toBeVisible();
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toContainText('اكتب مبلغ العربون');
  await m.locator('#amount').fill('300');
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toHaveCount(0);
  await expect.poll(() => (mock.depositCalls || []).length).toBe(1);
  expect([mock.depositCalls[0].p_amount, mock.depositCalls[0].p_account]).toEqual([300, 'حساب البنك']);
  await expect.poll(() => mock.orders.find((x) => x.id === 180686).confirm).toBe('مؤكد بعربون');
});

test('decision 6 — «مؤكد بعربون» on an order that already has a deposit confirms at once and puts it in «حساب البنك»', async ({ page }) => {
  mock.orders.find((x) => x.id === 180686).deposit = 250;
  await openOrders(page, 'admin.dev@ibtekr.local');
  await page.locator('#orders select[data-cf="180686"]').first().selectOption('مؤكد بعربون');
  await expect.poll(() => mock.orders.find((x) => x.id === 180686).confirm).toBe('مؤكد بعربون');
  await expect(page.locator('.modal').filter({ hasText: 'تأكيد بعربون' })).toHaveCount(0);
  await expect.poll(() => (mock.depositCalls || []).length).toBe(1);
  expect([mock.depositCalls[0].p_amount, mock.depositCalls[0].p_account]).toEqual([250, 'حساب البنك']);
});

// Safwat 24 Dec (perms-review decision 7): the order's two popups — «تفاصيل الأوردر» (an alert, a list, the search) and «تعديل» (⋮) — saved
// «مؤكد بعربون» with no deposit and never asked. The deposit popup opens as it is chosen, over the order's popup; «إلغاء» / Esc brings back
// the choice that was there; the deposit is recorded once, by its own popup, and the confirm once, by «حفظ التعديلات».
const DEP = 'مؤكد بعربون'; const ID = 180686;
const dlg = (page) => page.locator('#orders #cdlg'); const cfOf = (page) => dlg(page).locator('select[data-f="cf"]');
const ask = (page) => page.locator('.modal').filter({ hasText: 'تأكيد بعربون — IB-' + ID });
const POPUPS = {
  '«تفاصيل الأوردر»': (page) => page.evaluate((id) => window.OrdersApp.details(String(id)), ID),
  '«تعديل»': async (page) => { await page.locator(`#orders [data-more="o:${ID}"]`).first().click(); await page.locator('#orders #mpop [data-ma="edit"]').click(); },
};
// what a press in the middle of the popup's field lands on: the popup itself (true), or something drawn over it
const seen = (box) => box.evaluate((el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && (hit === el || el.contains(hit)); });
const serverOrder = () => mock.orders.find((x) => x.id === ID);

for (const [name, openPopup] of Object.entries(POPUPS)) {
  test(`decision 7 — ${name}: «مؤكد بعربون» with no deposit asks for it over the popup; «إلغاء» brings the old choice back, «حفظ» records it once and «حفظ التعديلات» the confirm once`, async ({ page }) => {
    await openOrders(page, 'admin.dev@ibtekr.local');
    await openPopup(page);
    const save = dlg(page).locator('[data-eok]'); const note = dlg(page).locator('[data-f="note"]');
    await expect(cfOf(page)).toHaveValue('مؤكد بدون عربون'); await expect(save).toBeDisabled();
    // chosen: the deposit popup at once, over the order's popup (which stays under it); Esc closes it alone and nothing changed
    await cfOf(page).selectOption(DEP);
    await expect(ask(page)).toBeVisible(); await expect(dlg(page)).toBeVisible();
    expect(await seen(ask(page).locator('#amount'))).toBe(true);
    await expect(ask(page)).toContainText('مع «حفظ التعديلات»');
    await page.keyboard.press('Escape');
    await expect(ask(page)).toHaveCount(0); await expect(dlg(page)).toBeVisible();
    await expect(cfOf(page)).toHaveValue('مؤكد بدون عربون'); await expect(cfOf(page)).toBeFocused();
    await expect(save).toBeDisabled();
    // with other things typed: the choice that was in the form comes back (not the saved one), and what was typed stays
    await note.fill('هيحوّل العربون بكرة');
    await cfOf(page).selectOption('في انتظار الرد');
    await cfOf(page).selectOption(DEP);
    await ask(page).getByRole('button', { name: 'إلغاء', exact: true }).click();
    await expect(ask(page)).toHaveCount(0);
    await expect(cfOf(page)).toHaveValue('في انتظار الرد'); await expect(note).toHaveValue('هيحوّل العربون بكرة'); await expect(save).toBeEnabled();
    expect(mock.depositCalls || []).toEqual([]); expect(mock.patches).toEqual([]);
    // recorded: the popup shows the deposit and what is left; the confirm waits for «حفظ التعديلات»
    await cfOf(page).selectOption(DEP);
    await ask(page).locator('#amount').click(); await ask(page).locator('#amount').fill('300');
    await ask(page).getByRole('button', { name: 'حفظ', exact: true }).click();
    await expect(ask(page)).toHaveCount(0);
    await expect(cfOf(page)).toHaveValue(DEP); await expect(dlg(page).locator('[data-f="dep"]')).toHaveValue('300');
    await expect(dlg(page)).toContainText(name === '«تعديل»' ? 'المتبقي بعد العربون 702 ج.م' : /المتبقي بعد العربون\s*702 ج.م/);
    await expect(note).toHaveValue('هيحوّل العربون بكرة');
    expect([serverOrder().confirm, serverOrder().deposit]).toEqual(['مؤكد بدون عربون', 300]);
    await save.click();
    await expect(dlg(page)).toHaveCount(0);
    await expect.poll(() => [serverOrder().confirm, serverOrder().note]).toEqual([DEP, 'هيحوّل العربون بكرة']);
    // each thing written once: one deposit (one live move in the account), one confirm, one comment — and never a deposit from this form
    await expect(page.locator(`#orders select[data-cf="${ID}"]`).first()).toHaveValue(DEP);
    await expect(page.locator(`#orders [data-depop="${ID}"]`).first()).toContainText('300 ج.م');
    expect(mock.depositCalls.map((x) => [x.p_order, x.p_amount, x.p_account])).toEqual([[ID, 300, 'حساب البنك']]);
    expect(mock.acc.acc_account_moves.filter((x) => x.order_id === ID && !x.voided_at).length).toBe(1);
    expect(mock.patches.map(({ table, id, ...f }) => f)).toEqual([{ confirm: DEP }, { note: 'هيحوّل العربون بكرة' }]);
  });

  test(`decision 7 — ${name}: an order that already has a deposit is not asked; its old deposit goes to «حساب البنك» once`, async ({ page }) => {
    serverOrder().deposit = 250;
    await openOrders(page, 'admin.dev@ibtekr.local');
    await openPopup(page);
    await cfOf(page).selectOption(DEP);
    await expect(dlg(page).locator('[data-eok]')).toBeEnabled();
    await expect(page.locator('.scrim')).toHaveCount(0);
    await dlg(page).locator('[data-eok]').click();
    await expect.poll(() => serverOrder().confirm).toBe(DEP);
    await expect.poll(() => (mock.depositCalls || []).map((x) => [x.p_amount, x.p_account])).toEqual([[250, 'حساب البنك']]);
    expect(mock.patches.some((x) => 'deposit' in x)).toBe(false);
  });
}

// a teammate's change that comes in with the order read again after the deposit: the fields nobody touched follow it, so «حفظ التعديلات»
// does not write the old values back over it
test('decision 7 — a comment a teammate wrote meanwhile is not written over by «حفظ التعديلات» after the deposit', async ({ page }) => {
  await openOrders(page, 'admin.dev@ibtekr.local');
  await POPUPS['«تفاصيل الأوردر»'](page);
  await cfOf(page).selectOption(DEP);
  serverOrder().note = 'العميل عايز اللون البيج'; // written on another screen while the popup is open
  await ask(page).locator('#amount').fill('300');
  await ask(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(ask(page)).toHaveCount(0);
  await expect(dlg(page).locator('[data-f="note"]')).toHaveValue('العميل عايز اللون البيج');
  await dlg(page).locator('[data-eok]').click();
  await expect.poll(() => serverOrder().confirm).toBe(DEP);
  expect(serverOrder().note).toBe('العميل عايز اللون البيج');
  expect(mock.patches.map(({ table, id, ...f }) => f)).toEqual([{ confirm: DEP }]);
});

// whatever the way, the popup never saves «مؤكد بعربون» on an order with no deposit: here a teammate took the deposit off after it was chosen
test('decision 7 — the deposit gone between the choice and «حفظ التعديلات»: not saved, and the popup says what to do', async ({ page }) => {
  serverOrder().deposit = 250;
  await openOrders(page, 'admin.dev@ibtekr.local');
  await POPUPS['«تعديل»'](page);
  await cfOf(page).selectOption(DEP);
  serverOrder().deposit = 0;
  await page.evaluate((id) => window.IBOrders.refetch(String(id)), ID);
  await expect.poll(() => page.evaluate((id) => window.OrdersApp.get(String(id)).dep, ID)).toBe(0);
  await dlg(page).locator('[data-eok]').click();
  await expect(dlg(page).locator('#eerr')).toContainText('«مؤكد بعربون» محتاج عربون');
  expect(serverOrder().confirm).toBe('مؤكد بدون عربون'); expect(mock.patches).toEqual([]);
  // chosen again: asked now, and it goes through
  await cfOf(page).selectOption('غير مؤكد'); await cfOf(page).selectOption(DEP);
  await ask(page).locator('#amount').fill('300'); await ask(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(ask(page)).toHaveCount(0);
  await dlg(page).locator('[data-eok]').click();
  await expect.poll(() => [serverOrder().confirm, serverOrder().deposit]).toEqual([DEP, 300]);
});

test('decision 7 — a member who may not record a deposit: said why, the old choice is back and nothing is left to save', async ({ page }) => {
  await openOrders(page, 'accounts.dev@ibtekr.local'); // orders.edit N
  await POPUPS['«تفاصيل الأوردر»'](page);
  await cfOf(page).selectOption(DEP);
  await expect(page.locator('.toast.show')).toContainText('«مؤكد بعربون» محتاج العربون');
  await expect(cfOf(page)).toHaveValue('مؤكد بدون عربون');
  await expect(dlg(page).locator('[data-eok]')).toBeDisabled();
  await expect(page.locator('.scrim')).toHaveCount(0);
});

test('decision 7 — on a phone: the deposit popup is over the order\'s popup and works with a finger\'s width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openOrders(page, 'admin.dev@ibtekr.local');
  await POPUPS['«تفاصيل الأوردر»'](page);
  await cfOf(page).selectOption(DEP);
  await expect(ask(page)).toBeVisible();
  expect(await seen(ask(page).locator('#amount'))).toBe(true);
  await ask(page).locator('#amount').fill('300');
  await ask(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(ask(page)).toHaveCount(0);
  await expect(dlg(page).locator('[data-f="dep"]')).toHaveValue('300');
  await dlg(page).locator('[data-eok]').click();
  await expect.poll(() => serverOrder().confirm).toBe(DEP);
  expect(mock.depositCalls.length).toBe(1);
});

// Safwat 22 Dec: the same deposit from «الحساب الفعلي» («إضافة مبلغ › إيداع › عربون عميل») — it was saved, then the page crashed on its own
// message (a name that popup never had), so the popup stayed open as if nothing had happened
test('decision 4 — «عربون عميل» from «الحساب الفعلي»: saved, the popup closes and says so; a refused one says why and stays open', async ({ page }) => {
  await page.goto('/');
  await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  const main = page.locator('#main');
  await main.getByRole('tab', { name: 'الحساب الفعلي' }).click();
  await main.getByRole('button', { name: 'إضافة مبلغ', exact: true }).click();
  await page.locator('[role=menu] [role=menuitem], [role=menu] .opt', { hasText: 'إيداع' }).first().click();
  const m = page.locator('.modal[role=dialog]');
  const pick = async (id, label) => { await m.locator('#' + id).click(); await page.locator('[role=listbox] [role=option]', { hasText: label }).first().click(); };
  await pick('f-account', 'حساب البنك');
  await pick('f-benkind', 'عربون عميل');
  // an order that is not there: refused, in words, and the popup keeps what was written
  await m.locator('#f-order').fill('999999'); await m.locator('#f-amount').fill('300');
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page.locator('.toast.show')).toContainText('الأوردر ده مش موجود');
  await expect(m).toBeVisible();
  await m.locator('#f-order').fill('180686');
  await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m).toBeHidden();
  await expect(page.locator('.toast.show')).toContainText('اتسجّل عربون IB-180686 في حساب البنك');
  const call = mock.depositCalls[mock.depositCalls.length - 1];
  expect([call.p_order, call.p_amount, call.p_account]).toEqual([180686, 300, 'حساب البنك']);
});
