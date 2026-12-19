import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// the shipping plan task 4 (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md decisions 10, 11): «شحن مع…» from an
// order's ⋮ and from the selection opens its shipment in «التتبع» at «مستني المندوب»; a manual row's ⋮ moves its stage; «اتسلّمت للعميل»
// asks the money (cost · who paid · account · collection) once; a Bosta row has no ⋮. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const UBER = { id: 'cuber', name: 'أوبر', kind: 'manual', logo: null, track_url: null, account: 'محفظة إلكترونية', active: true, builtin: false, sort: 1 };
const BOSTA = { id: 'bosta', name: 'بوسطة', kind: 'api', logo: null, track_url: 'https://bosta.co/tracking-shipments?shipment-number={tracking}', account: 'حساب بوسطة', active: true, builtin: true, sort: 0 };
const now = () => new Date().toISOString();
let mock = null; let pageErrors = [];
async function start(page, opts = {}) {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { shippingCompanies: [BOSTA, UBER], tracking: [{ order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'out', carrier_state: 'Out for delivery', stage_at: now(), started_at: now() }], trackCollect: { 181668: 650 }, ...opts });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="orders"]').click();
  await expect(page.locator('#orders .card[data-o="181668"]')).toBeVisible();
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const trk = (page) => page.locator('#orders .trk-root');
const dlg = (page) => page.locator('.modal[role=dialog]').last();

test('«شحن مع…» from the order\'s ⋮ → «التتبع»; its stage; delivered asks the money once', async ({ page }) => {
  await start(page);
  await page.locator('#orders .card[data-o="181668"] [data-more="o:181668"]').click();
  await page.locator('#orders #mpop [data-ma="shipwith"]').click();
  await expect(dlg(page)).toContainText('شحن IB-181668 مع…');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page)).toBeHidden();
  const call = mock.ship.calls.find((c) => c.fn === 'tracking_manual_open');
  expect(call.args).toMatchObject({ p_orders: [181668], p_company: 'cuber' });

  await page.locator('#orders [data-otab="trk"]').click();
  const row = trk(page).locator('[data-trk-row="181668"]');
  await expect(row).toContainText('مستني المندوب'); await expect(row).toContainText('أوبر');
  await trk(page).locator('[data-trk-row="180686"] .act-col button').click(); // Bosta's stage is Bosta's: its ⋮ has no «غيّر المرحلة» (decision 18)
  await expect(page.getByRole('menuitem', { name: 'افتح الأوردر' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'غيّر المرحلة' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await row.locator('.act-col button').click();
  await page.getByRole('menuitem', { name: 'غيّر المرحلة' }).click();
  await dlg(page).locator('#stage').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'اتسلّمت للعميل' }).first().click();
  await dlg(page).getByRole('button', { name: 'حفظ' }).click();
  // the money popup comes next (the admin has accounts.add)
  await expect(dlg(page)).toContainText('فلوس شحنة IB-181668 — أوبر');
  await expect(dlg(page).locator('#collected')).toHaveValue('650');
  await dlg(page).getByRole('button', { name: 'سجّل الفلوس' }).click();
  await expect(dlg(page).locator('#cost')).toHaveAttribute('aria-invalid', 'true'); // ابتكر paid: the cost is needed
  await dlg(page).locator('#cost').fill('55');
  await dlg(page).getByRole('button', { name: 'سجّل الفلوس' }).click();
  await expect(row.locator('[data-trk-money]')).toBeVisible();
  const m = mock.ship.calls.find((c) => c.fn === 'tracking_money_set');
  expect(m.args).toMatchObject({ p_order: 181668, p_cost: 55, p_bearer: 'ibtekr', p_account: 'محفظة إلكترونية', p_collected: 650 });
  await row.locator('.act-col button').click();
  await expect(page.getByRole('menuitem', { name: 'سجّل فلوس الشحنة' })).toHaveCount(0); // once
});

test('«شحن مع…» from the selection: the open and the done ones are named and left out', async ({ page }) => {
  await start(page, { trackDone: [181643] });
  for (const id of ['181668', '180686']) await page.locator(`#orders .card[data-o="${id}"] [data-osel]`).first().check();
  await page.locator('#orders [data-obulk-ship]').click();
  await expect(dlg(page)).toContainText('شحن 2 أوردر مع…');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(page.getByText('IB-180686 (عليه شحنة لسه مفتوحة)', { exact: false }).first()).toBeVisible();
  expect(mock.ship.calls.find((c) => c.fn === 'tracking_manual_open').args.p_orders.sort()).toEqual([180686, 181668]);
  await expect(page.locator('#orders [data-otab-n="trk"]')).toHaveText('2');
});

// decision 19 (Safwat 12 Dec): «شحن مع…» from the «التتبع» tab itself — the order numbers typed; a delivered manual shipment with no money
// says «فلوسها لسه» and opens the money popup; the stage popup says where the shipment is now
test('decision 19 / 23: no «شحن مع…» on the tab, the popup with typed numbers; «فلوسها لسه» opens the money; the stage popup says the stage now', async ({ page }) => {
  await start(page, { tracking: [{ order_id: 180656, company: 'cuber', tracking: null, stage: 'delivered', carrier_state: null, stage_at: now(), started_at: now(), finished_at: now(), note: 'مع أحمد' }] });
  await page.locator('#orders [data-otab="trk"]').click();
  // decision 23 (Safwat 14 Dec): no «شحن مع…» on the tab's head any more — the popup with typed numbers still opens from code
  await expect(trk(page).locator('.trk-head')).toBeVisible();
  await expect(trk(page).locator('.trk-head [data-trk-ship]')).toHaveCount(0);
  await expect(trk(page).locator('.trk-head').getByRole('button', { name: 'شحن مع…' })).toHaveCount(0);
  await page.evaluate(() => window.IBShipManual.open([]));
  await expect(dlg(page)).toContainText('شحن مع…');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page).locator('#orders')).toHaveAttribute('aria-invalid', 'true'); // no number yet
  await dlg(page).locator('#orders').fill('IB-181668، 180686 181668');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect.poll(() => (mock.ship.calls.find((c) => c.fn === 'tracking_manual_open') || {}).args).toMatchObject({ p_orders: [181668, 180686], p_company: 'cuber' });
  // the delivered manual shipment with no money recorded
  const row = trk(page).locator('[data-trk-row="180656"]');
  await expect(row.locator('[data-trk-note]')).toHaveText('مع أحمد');
  await row.locator('[data-trk-due]').click();
  await expect(dlg(page)).toContainText('فلوس شحنة IB-180656');
  await dlg(page).getByRole('button', { name: 'بعدين' }).click();
  await row.locator('.act-col button').click();
  await page.getByRole('menuitem', { name: 'غيّر المرحلة' }).click();
  await expect(dlg(page)).toContainText('دلوقتي: «اتسلّمت للعميل» — النهارده · أوبر · مع أحمد');
});

// task 6 (decision 13 — 0240): Bosta's Wednesday transfer alert — the week's numbers, «حولت» (amount + account, «حساب البنك» by default) once
test('Bosta\'s Wednesday transfer alert: the week\'s net, «حولت» records the transfer once; «لسه» closes', async ({ page }) => {
  await start(page, { bostaWeek: { from: '2026-12-09', to: '2026-12-15', amount: 4250.5, shipments: 3 } });
  const alert = { id: 'a-cash', title: 'بوسطة حولت — 2026-12-16', body: 'بوسطة حولت 4,251 ج.م', entity: 'bosta-cashout/2026-12-16', at: now() };
  await page.evaluate((a) => window.IBAlertPopup.open(a, {}), alert);
  const pop = page.locator('[data-alert-popup="a-cash"]');
  await expect(pop.locator('[data-ap-cash="2026-12-16"]')).toContainText('4,250.5 ج.م');
  await expect(pop.locator('[data-ap-cash="2026-12-16"]')).toContainText('3');
  await pop.locator('[data-ap-act="later"]').click(); await expect(pop).toBeHidden();
  await page.evaluate((a) => window.IBAlertPopup.open(a, {}), alert);
  await page.locator('[data-alert-popup="a-cash"] [data-ap-act="cashout"]:not([disabled])').click();
  const form = dlg(page); await expect(form).toContainText('بوسطة حولت — شحنات 2026-12-09 لحد 2026-12-15');
  await expect(form.locator('#amount')).toHaveValue('4250.5');
  await form.locator('#amount').fill('4200');
  await form.getByRole('button', { name: 'حولت', exact: true }).click();
  await expect.poll(() => mock.ship.cash.length).toBe(1);
  expect(mock.ship.cash[0]).toMatchObject({ week: '2026-12-16', amount: 4200, account: 'حساب البنك' });
  await page.evaluate((a) => window.IBAlertPopup.open(a, {}), alert);
  await expect(page.locator('[data-alert-popup="a-cash"] [data-ap-cash-done]')).toBeVisible();
  await expect(page.locator('[data-alert-popup="a-cash"] [data-ap-act="cashout"]')).toBeDisabled();
});

// decision 20: a member's stage change is a step in «سجل الشحنة» with the member's name
test('decision 20: a manual stage change shows in «سجل الشحنة» by the member who made it', async ({ page }) => {
  await start(page, { tracking: [{ order_id: 181668, company: 'cuber', tracking: null, stage: 'waiting', carrier_state: null, stage_at: now(), started_at: now() }],
    trackEvents: [{ order_id: 181668, stage: 'waiting', source: 'open', at: now() }] });
  await page.locator('#orders [data-otab="trk"]').click();
  await page.evaluate(() => window.IBShipManual.stage('181668'));
  await dlg(page).locator('#stage').click();
  await page.locator('[role=listbox] [role=option]', { hasText: 'اتستلمت منا' }).first().click();
  await dlg(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(trk(page).locator('[data-trk-row="181668"]')).toContainText('اتستلمت منا');
  await page.evaluate(() => window.IBTrackView.history('181668'));
  const m = page.locator('[data-trk-hist-modal="181668"]');
  await expect(m.locator('[data-trk-step]')).toHaveCount(2);
  await expect(m.locator('[data-trk-step]').first()).toContainText('اتستلمت منا');
  await expect(m.locator('[data-trk-step]').first()).toContainText('صفوت كمال');
});


// decision 22 (Safwat 14 Dec — 0253): «شحن مع…» lists أوبر · إن درايف · مندوب ابتكر and «تطبيق آخر»: the name typed is the company
// (added once, found again whatever its case); with no manual company on, the popup still opens on «تطبيق آخر»
const INDRIVE = { id: 'indrive', name: 'إن درايف', kind: 'manual', logo: null, track_url: null, account: 'حساب البنك', active: true, builtin: false, sort: 2 };
const COURIER = { id: 'own_courier', name: 'مندوب ابتكر', kind: 'manual', logo: null, track_url: null, account: 'حساب البنك', active: true, builtin: false, sort: 3 };
test('decision 22: Uber, inDrive, our courier and «تطبيق آخر» with its typed name', async ({ page }) => {
  await start(page, { shippingCompanies: [BOSTA, { ...UBER, id: 'uber' }, INDRIVE, COURIER] });
  await page.locator('#orders .card[data-o="181668"] [data-more="o:181668"]').click();
  await page.locator('#orders #mpop [data-ma="shipwith"]').click();
  await dlg(page).locator('#company').click();
  const opts = page.locator('[role=listbox] [role=option]');
  await expect(opts).toHaveText(['بوسطة (بيك أب من المبتكر)', 'أوبر', 'إن درايف', 'مندوب ابتكر', 'تطبيق آخر (اكتب اسمه)']);
  await opts.filter({ hasText: 'تطبيق آخر' }).click();
  await expect(dlg(page).locator('#app')).toBeVisible();
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page).locator('#app')).toHaveAttribute('aria-invalid', 'true'); // the name is needed
  await dlg(page).locator('#app').fill('  Bolt  ');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page)).toBeHidden();
  expect(mock.ship.calls.find((c) => c.fn === 'tracking_manual_open').args).toMatchObject({ p_orders: [181668], p_company: null, p_app: 'Bolt' });
  expect(mock.ship.rows.filter((r) => r.name === 'Bolt')).toHaveLength(1);
  await page.locator('#orders [data-otab="trk"]').click();
  await expect(trk(page).locator('[data-trk-row="181668"]')).toContainText('Bolt');

  // the typed app is in the list next time; the same name in another case reuses it
  await page.evaluate(() => window.IBShipManual.open(['181643']));
  await dlg(page).locator('#company').click();
  await expect(page.locator('[role=listbox] [role=option]', { hasText: 'Bolt' })).toHaveCount(1);
  await page.locator('[role=listbox] [role=option]', { hasText: 'تطبيق آخر' }).click();
  await dlg(page).locator('#app').fill('bolt');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(dlg(page)).toBeHidden();
  expect(mock.ship.rows.filter((r) => r.name.toLowerCase() === 'bolt')).toHaveLength(1);
  expect(mock.ship.track.find((r) => Number(r.order_id) === 181643).company).toBe(mock.ship.rows.find((r) => r.name === 'Bolt').id);
});

test('decision 22: no manual company on — «شحن مع…» still opens on «تطبيق آخر»; a name taken by Bosta is refused', async ({ page }) => {
  await start(page, { shippingCompanies: [BOSTA] });
  await page.locator('#orders .card[data-o="181668"] [data-more="o:181668"]').click();
  await page.locator('#orders #mpop [data-ma="shipwith"]').click();
  await dlg(page).locator('#company').click();
  await expect(page.locator('[role=listbox] [role=option]')).toHaveText(['بوسطة (بيك أب من المبتكر)', 'تطبيق آخر (اكتب اسمه)']);
  await page.locator('[role=listbox] [role=option]', { hasText: 'تطبيق آخر' }).click();
  await dlg(page).locator('#app').fill('بوسطة');
  await dlg(page).getByRole('button', { name: 'ابدأ الشحن' }).click();
  await expect(page.getByText('الاسم ده لشركة موقوفة أو لبوسطة', { exact: false }).first()).toBeVisible();
  expect(mock.ship.track.some((r) => Number(r.order_id) === 181668)).toBe(false);
});

// 0267 (ship-money-pickup decisions 2 and 6): a daily period with no transfer before («من الأول»), and what the last transfer left behind
test('Bosta\'s transfer by period: «من الأول» with no transfer before, the carry from the last one in the amount to transfer', async ({ page }) => {
  await start(page, { bostaWeek: { from: null, to: '2026-12-18', net: 900, carry: 50, amount: 950, shipments: 2 } });
  const alert = { id: 'a-cash2', title: 'بوسطة حولت — 2026-12-19', body: 'بوسطة حولت 950 ج.م', entity: 'bosta-cashout/2026-12-19', at: now() };
  await page.evaluate((a) => window.IBAlertPopup.open(a, {}), alert);
  const box = page.locator('[data-alert-popup="a-cash2"] [data-ap-cash="2026-12-19"]');
  await expect(box).toContainText('من الأول'); await expect(box).toContainText('فاضل من التحويل اللي فات'); await expect(box).toContainText('950 ج.م');
  await page.locator('[data-alert-popup="a-cash2"] [data-ap-act="cashout"]:not([disabled])').click();
  const form = dlg(page); await expect(form.locator('#amount')).toHaveValue('950');
  await form.getByRole('button', { name: 'حولت', exact: true }).click();
  await expect.poll(() => mock.ship.cash.length).toBe(1);
  expect(mock.ship.cash[0]).toMatchObject({ week: '2026-12-19', amount: 950 });
});
