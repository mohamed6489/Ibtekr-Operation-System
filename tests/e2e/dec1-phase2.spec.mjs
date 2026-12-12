import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoDayOf, cairoStamp } from './cairo.mjs';

// Safwat's prompt of 1 Dec — phase 2 (docs/superpowers/plans/2026-12-01-dec1-requests.md; docs/requests/2026-12-01/prompt-2026-12-01.md
// 2.1 – 2.3; migration 0193): the sales by the order's status — «مرتجع» · «ملغي» · «فشل» each on its own, every period group by the
// day the order MOVED to its status, «تحت التنفيذ» and «معلق» the state now — and the table «أوردرات الفترة» with its one choice,
// its thirteen columns and its totals row. Mock only: made-up orders, never the request's screenshots.
const ADMIN = 'admin.dev@ibtekr.local';
const V1 = 'a0000000-0000-4000-8000-000000000001'; const V2 = 'a0000000-0000-4000-8000-000000000002'; // Art Craft, Antikiano
const ago = (d, h = 12) => cairoStamp(-d, String(h).padStart(2, '0') + ':00'); // d days ago on Cairo's calendar, at h o'clock there
const dmy = (iso) => { const [y, m, d] = cairoDayOf(iso).split('-'); return d + '/' + m + '/' + y; }; // the Cairo day of an instant, as the server dates it
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
  const order = (o) => ({ ...mock.orders[0], bosta_tracking: null, bosta_state: null, bosta_delivery: null, bosta_cod: null, customer_state: null, customer_city: null, customer_address: null, customer_note: null, confirm: 'مؤكد بدون عربون', status_at: null, raw: { id: o.id }, number: String(o.id), woo_updated_at: o.placed_at, synced_at: o.placed_at, created_at: o.placed_at, updated_at: o.placed_at, ...o });
  const line = (o) => ({ ...mock.orderItems[0], sub_order_id: null, product_id: null, qty: 1, status: 'تم الشحن للعميل', comment: null, commission_fee: 0, removed: false, raw: { id: o.id }, ...o });
  // the days are picked so «هذا الشهر» holds them whatever the day of the run (the e2e clock sits on days 11–21): 2–6 days ago is
  // this month, 25 days ago is last month
  mock.orders.push(
    // completed 3 days ago by the site's completion date (placed 40 days ago — its own day plays no part), with shipping, a discount and a coupon
    order({ id: 190001, customer_name: 'نهى فؤاد', customer_phone: '01000019001', status: 'مكتمل', woo_status: 'completed', total: 1050, placed_at: ago(40), raw: { id: 190001, date_completed_gmt: ago(3).slice(0, 19), shipping_total: '50.00', discount_total: '20.00', coupon_lines: [{ id: 1, code: 'WELCOME' }] } }),
    // refunded 2 days ago by the system's own log (it was completed last month — it is no completed order of any month now)
    order({ id: 190002, customer_name: 'هالة منير', customer_phone: '01000019002', status: 'استرجاع', woo_status: 'refunded', total: 700, placed_at: ago(30), status_at: ago(2) }),
    // cancelled 4 days ago and failed 6 days ago (the site's last-modified date)
    order({ id: 190003, customer_name: 'دينا رأفت', customer_phone: '01000019003', status: 'ملغي', woo_status: 'cancelled', total: 300, placed_at: ago(5), woo_updated_at: ago(4) }),
    order({ id: 190004, customer_name: 'سمر عادل', customer_phone: '01000019004', status: 'فشل', woo_status: 'failed', total: 250, placed_at: ago(6), woo_updated_at: ago(6), payment_method: 'paymob', payment_title: 'بطاقة ائتمان' }),
    // completed last month (25 days ago)
    order({ id: 190005, customer_name: 'ريم خالد', customer_phone: '01000019005', status: 'مكتمل', woo_status: 'completed', total: 900, placed_at: ago(45), raw: { id: 190005, date_completed_gmt: ago(25).slice(0, 19) } }),
    // completed 2 days ago, one of its two products cancelled
    order({ id: 190006, customer_name: 'مي شريف', customer_phone: '01000019006', status: 'مكتمل', woo_status: 'completed', total: 1000, placed_at: ago(9), raw: { id: 190006, date_completed_gmt: ago(2).slice(0, 19) } }),
  );
  mock.orderItems.push(
    line({ id: 590001, order_id: 190001, name: 'مفرش كروشيه', total: 1000, vendor_id: V1, commission_rate: 25, commission_fee: 10 }),
    line({ id: 590002, order_id: 190002, name: 'ستارة مكرمية', total: 700, vendor_id: V2, commission_rate: 10 }),
    line({ id: 590003, order_id: 190003, name: 'شمعدان', total: 300, vendor_id: V1, commission_rate: 10, status: 'ملغي' }),
    line({ id: 590004, order_id: 190004, name: 'مراية', total: 250, vendor_id: V1, commission_rate: 10, status: '' }),
    line({ id: 590005, order_id: 190005, name: 'سجادة', total: 900, vendor_id: V2, commission_rate: 10 }),
    line({ id: 590006, order_id: 190006, name: 'كوستر', total: 600, vendor_id: V1, commission_rate: 25 }),
    line({ id: 590007, order_id: 190006, name: 'كوستر اتلغى', total: 400, vendor_id: V1, commission_rate: 25, status: 'ملغي' }),
  );
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page, email = ADMIN) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const main = (page) => page.locator('#main');
async function openSales(page) {
  await signIn(page);
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  await expect(main(page)).toBeVisible();
  await main(page).getByRole('tab', { name: 'المبيعات' }).click();
  await expect(main(page).locator('[data-sales-card="completed"]')).toContainText('1,600.00', { timeout: 10000 }); // the period's numbers landed
}
const card = (page, g) => main(page).locator('[data-sales-card="' + g + '"]');
const so = (page) => main(page).locator('[data-sales-orders]');
async function show(page, label) { await so(page).locator('#so-group').click(); await page.locator('[role=listbox] [role=option]', { hasText: label }).first().click(); }
async function period(page, preset) { await main(page).getByRole('button', { name: 'اختيار الفترة' }).click(); await page.getByRole('radio', { name: preset }).click(); await page.getByRole('button', { name: 'تحديث', exact: true }).click(); }
const cells = (row) => row.locator('td').evaluateAll((l) => l.map((td) => td.innerText.replace(/\s+/g, ' ').trim()));

test('2.1 / 2.2: the six groups each on its own — «مرتجع» · «ملغي» · «فشل» apart, by the day the order moved to its status; «تحت التنفيذ» and «معلق» say «(دلوقتي)» and stay out of «إجمالي الفترة»', async ({ page }) => {
  await openSales(page);
  // the cards: this month (the default period)
  await expect(card(page, 'completed')).toContainText('مكتملة'); await expect(card(page, 'completed')).toContainText('1,600.00'); // 1000 + 600 — the cancelled product is no sale
  await expect(card(page, 'refunded')).toContainText('مرتجع'); await expect(card(page, 'refunded')).toContainText('700.00');
  await expect(card(page, 'cancelled')).toContainText('ملغي'); await expect(card(page, 'cancelled')).toContainText('700.00'); // the cancelled order 300 + the cancelled product 400
  await expect(card(page, 'failed')).toContainText('فشل'); await expect(card(page, 'failed')).toContainText('250.00');
  await expect(card(page, 'in_progress')).toContainText('تحت التنفيذ (دلوقتي)'); await expect(card(page, 'in_progress')).toContainText('4,543.00'); await expect(card(page, 'in_progress')).toContainText('الوضع دلوقتي، مش رقم الفترة');
  await expect(card(page, 'on_hold')).toContainText('معلق (دلوقتي)'); await expect(card(page, 'on_hold')).toContainText('899.00');
  await expect(card(page, 'total')).toContainText('إجمالي الفترة'); await expect(card(page, 'total')).toContainText('3,250.00'); await expect(card(page, 'total')).toContainText('مكتملة + مرتجع + ملغي + فشل');
  await expect(main(page)).not.toContainText('مرتجع / ملغي');
  // the table by status: the rows in the prompt's order, the totals row = the four period groups
  const t = main(page).locator('[data-sales-status-table] table');
  expect(await t.locator('tbody tr td:first-child').allInnerTexts()).toEqual(['مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي', 'فشل']);
  expect(await cells(t.locator('tbody tr').nth(0))).toEqual(['مكتملة', '2', '1,600.00', '410.00', '1,190.00']); // 1000 × 25% + 10, 600 × 25%
  expect(await cells(t.locator('tbody tr').nth(3))).toEqual(['مرتجع', '1', '700.00', '70.00', '630.00']);
  expect(await cells(t.locator('tbody tr').nth(4))).toEqual(['ملغي', '1', '700.00', '130.00', '570.00']); // one cancelled order; the money counts the cancelled product too
  expect(await cells(t.locator('tbody tr').nth(5))).toEqual(['فشل', '1', '250.00', '25.00', '225.00']);
  expect(await cells(t.locator('tfoot tr'))).toEqual(['إجمالي الفترة', '5', '3,250.00', '635.00', '2,615.00']); // 2 + 1 + 1 + 1 orders — nothing of «دلوقتي»
  // the meeting's rule [#2] on this table: a search sums the rows it leaves («إجمالي النتايج») — the two «دلوقتي» rows never enter the totals row
  const st0 = main(page).locator('[data-sales-status-table]'); const find = st0.locator('[data-tq-row] input');
  await st0.locator('[data-tq-btn]').click();
  await find.fill('مرتجع'); await expect.poll(() => cells(t.locator('tfoot tr'))).toEqual(['إجمالي النتايج', '1', '700.00', '70.00', '630.00']);
  await find.fill('دلوقتي'); await expect.poll(() => cells(t.locator('tfoot tr'))).toEqual(['إجمالي النتايج', '0', '0.00', '0.00', '0.00']);
  await find.fill(''); await expect.poll(() => cells(t.locator('tfoot tr'))).toEqual(['إجمالي الفترة', '5', '3,250.00', '635.00', '2,615.00']);
  await st0.locator('[data-tq-close]').click();
  await expect(main(page).locator('.source').last()).toContainText('بتاريخ التحويل من سجل الحالات مش تاريخ الأوردر');
  await expect(main(page).locator('.source').last()).toContainText('أرقام الفترات القديمة بتتغيّر لو حالة أوردر اتغيّرت بعدين');
  await expect(main(page).locator('.source').last()).toContainText('مش أرقام الفترة');

  // last month: the order completed 25 days ago is its only completed one; the refunded order (completed then) is nowhere in it; «دلوقتي» does not move
  await period(page, 'الشهر الماضي');
  await expect(card(page, 'completed')).toContainText('900.00');
  await expect(card(page, 'refunded')).toContainText('0.00'); await expect(card(page, 'failed')).toContainText('0.00');
  await expect(card(page, 'in_progress')).toContainText('4,543.00'); await expect(card(page, 'on_hold')).toContainText('899.00');
  await expect(card(page, 'total')).toContainText('900.00');
  // a card's details: by maker, the «now» card says the period plays no part
  await card(page, 'in_progress').getByRole('button', { name: /تفاصيل/ }).click();
  await expect(page.locator('.modal[role=dialog]')).toContainText('الوضع دلوقتي — الفترة مالهاش دعوة');
  await expect(page.locator('.modal[role=dialog]')).toContainText('Art Craft');
});

test('2.3: «أوردرات الفترة» — one choice inside the table, the title and the count say it, the thirteen columns, the totals row with Ibtekr\'s % = total share ÷ total sales, the status filter lists every status', async ({ page }) => {
  await openSales(page);
  const box = so(page); const tbl = box.locator('table');
  // the default: the orders placed in the period, whatever their status
  await expect(box.locator('[data-so-group]')).toHaveAttribute('data-so-group', 'placed');
  await expect(box.locator('.table-title h2')).toContainText('أوردرات الفترة (');
  expect(await tbl.locator('thead th').allInnerTexts()).toEqual(['رقم الأوردر', 'تاريخ الأوردر', 'تاريخ آخر تغيير للحالة', 'العميل', 'المبتكرين', 'الحالة', 'طريقة الدفع', 'إجمالي الأوردر (ج.م)', 'الشحن (ج.م)', 'الخصم والكوبون (ج.م)', 'حصة إبتكر (ج.م)', 'حصة المبتكرين (ج.م)', 'نسبة إبتكر %']);
  for (const id of ['190003', '190004', '190006', '181668', '180686']) await expect(tbl.locator('[data-sales-order="' + id + '"]')).toHaveCount(1); // placed this month — every status
  await expect(tbl.locator('[data-sales-order="190001"]')).toHaveCount(0); // placed 40 days ago
  // not tabs: one select inside the card, the seven choices
  await box.locator('#so-group').click();
  expect(await page.locator('[role=listbox] [role=option]').allInnerTexts()).toEqual(['أوردرات الفترة', 'مكتملة', 'مرتجع', 'ملغي', 'فشل', 'معلق (دلوقتي)', 'تحت التنفيذ (دلوقتي)']);
  await page.locator('[role=listbox] [role=option]', { hasText: 'مكتملة' }).click();
  // «مكتملة»: completed inside the period by the day it moved — 190001 (placed 40 days ago, completed 3 days ago) and 190006
  await expect(box.locator('.table-title h2')).toHaveText('مكتملة في الفترة (2)');
  await expect(box.locator('[data-th-sub]')).toContainText('اتحوّلت للحالة دي في');
  await expect(box.locator('[data-th-sub]')).toContainText('2 من 2 أوردر');
  const row = tbl.locator('tbody tr', { has: page.locator('[data-sales-order="190001"]') });
  expect(await cells(row)).toEqual(['#190001', dmy(ago(40)), dmy(ago(3)), 'نهى فؤاد', 'Art Craft', 'مكتمل', 'الدفع عند الاستلام', '1,050.00', '50.00', '20.00', '260.00', '740.00', '26.0%']);
  await expect(row.locator('.so-cpn')).toHaveAttribute('data-code', 'WELCOME'); // the coupon beside its discount
  expect(await row.locator('.so-cpn').evaluate((x) => getComputedStyle(x, '::after').content)).toContain('WELCOME');
  await expect(row.locator('[data-so-src]')).toHaveAttribute('title', 'تاريخ الإكمال من الموقع (أوردر قديم)');
  // the totals row: the money summed; Ibtekr's % = 410 ÷ 1600, not 26.0 + 25.0
  expect(await cells(tbl.locator('tfoot tr'))).toEqual(['الإجمالي', '', '', '', '', '', '', '2,050.00', '50.00', '20.00', '410.00', '1,190.00', '25.6%']);
  // a wide table by the kit's rules: it scrolls sideways inside its box, the first column stays, the columns can be hidden and ordered
  await expect(tbl).toHaveClass(/sticky-col1/);
  expect(await tbl.evaluate((t) => { const b = t.closest('.scroll-x'); return getComputedStyle(b).overflowX; })).toBe('auto');
  await expect(box.locator('[data-cols]')).toHaveCount(1);
  // the search finds the coupon; the totals row follows the rows shown — the % too
  await box.locator('[data-tq-btn]').click(); await box.locator('[data-tq-row] input').fill('WELCOME');
  await expect(tbl.locator('tbody tr:not(.tq-hide):not(.tq-none)')).toHaveCount(1);
  expect((await cells(tbl.locator('tfoot tr'))).slice(7)).toEqual(['1,050.00', '50.00', '20.00', '260.00', '740.00', '26.0%']);
  await box.locator('[data-tq-close]').click();
  expect((await cells(tbl.locator('tfoot tr'))).slice(10)).toEqual(['410.00', '1,190.00', '25.6%']);
  // the status column's filter lists every order status of the system — the ones no row here has too
  await box.locator('[data-fm-btn]').click();
  await page.locator('[data-fm-menu] [data-fm-tab]', { hasText: 'الحالة' }).click();
  const opts = await page.locator('[data-fm-menu] [data-fm^="الحالة:"]').evaluateAll((l) => l.map((x) => x.getAttribute('data-fm').split(':')[1]));
  for (const st of ['قيد الانتظار', 'معلّق', 'جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن', 'مكتمل', 'ملغي', 'استرجاع', 'فشل']) expect(opts).toContain(st);
  await page.keyboard.press('Escape');

  // the other choices, each by its definition; the «now» ones do not follow the period
  await show(page, 'مرتجع'); await expect(box.locator('.table-title h2')).toHaveText('مرتجع في الفترة (1)');
  await expect(tbl.locator('[data-sales-order="190002"]')).toHaveCount(1); await expect(tbl.locator('[data-so-src]').first()).toHaveAttribute('title', 'من سجل الحالات في السيستم');
  await show(page, 'فشل'); await expect(box.locator('.table-title h2')).toHaveText('فشل في الفترة (1)'); await expect(tbl.locator('tbody tr').first()).toContainText('بطاقة ائتمان');
  await show(page, 'ملغي'); await expect(box.locator('.table-title h2')).toHaveText('ملغي في الفترة (1)');
  await expect(box.locator('[data-so-extra]')).toContainText('400.00'); // the product cancelled inside the completed order: in the card, not a cancelled order
  await show(page, 'تحت التنفيذ'); await expect(box.locator('.table-title h2')).toHaveText('تحت التنفيذ دلوقتي (2)'); await expect(box.locator('[data-th-sub]')).toContainText('الوضع دلوقتي — الفترة مالهاش دعوة');
  await show(page, 'معلق'); await expect(box.locator('.table-title h2')).toHaveText('معلق دلوقتي (1)');
  await period(page, 'الشهر الماضي');
  await expect(box.locator('.table-title h2')).toHaveText('معلق دلوقتي (1)'); // still the choice, still now
  await show(page, 'مكتملة'); await expect(box.locator('.table-title h2')).toHaveText('مكتملة في الفترة (1)'); await expect(tbl.locator('[data-sales-order="190005"]')).toHaveCount(1);
  await show(page, 'فشل'); await expect(box.locator('.table-title h2')).toHaveText('فشل في الفترة (0)'); await expect(box).toContainText('مفيش أوردرات «فشل» في الفترة دي');
  // one request per period and choice
  const asked = mock.requests.filter((r) => r === 'POST /rest/v1/rpc/accounts_sales_orders').length; expect(asked).toBeGreaterThanOrEqual(8); expect(asked).toBeLessThanOrEqual(10);
});

test('2.3: the member\'s columns are kept under one key whatever the choice; an order\'s number opens its popup over the page', async ({ page }) => {
  await openSales(page);
  const box = so(page); const tbl = box.locator('table');
  const modal = page.locator('.modal[role=dialog]');
  await box.locator('[data-cols="tbl:sales-orders"]').click();
  await expect(modal.locator('[data-col-item="رقم الأوردر"] [role=switch], [data-col-item="رقم الأوردر"] input').first()).toBeDisabled(); // the first column stays
  await modal.locator('[data-col-item="طريقة الدفع"] [role=switch], [data-col-item="طريقة الدفع"] input').first().click();
  await modal.getByRole('button', { name: 'حفظ' }).click();
  await expect(tbl.locator('thead th', { hasText: 'طريقة الدفع' })).toBeHidden();
  await show(page, 'مكتملة');
  await expect(box.locator('.table-title h2')).toHaveText('مكتملة في الفترة (2)');
  await expect(tbl.locator('thead th', { hasText: 'طريقة الدفع' })).toBeHidden(); // the same choice of columns on another list
  await expect.poll(() => { const p = mock.prefs.find((x) => x.key === 'table.cols'); return p ? Object.entries(p.data).map(([k, v]) => [k, v.hidden]) : null; }).toEqual([['tbl:sales-orders', ['طريقة الدفع']]]);
  // the kit's fix found here: a member's hidden columns survive the page's redraws (the kit's own pass used to show them again) — on the
  // table by status too, across a change of tab
  const st = main(page).locator('[data-sales-status-table]');
  await st.locator('[data-cols]').click();
  await modal.locator('[data-col-item="حصة إبتكر (ج.م)"] [role=switch], [data-col-item="حصة إبتكر (ج.م)"] input').first().click();
  await modal.getByRole('button', { name: 'حفظ' }).click();
  await expect(st.locator('thead th', { hasText: 'حصة إبتكر' })).toBeHidden();
  await main(page).getByRole('tab', { name: 'المصروفات' }).click(); await main(page).getByRole('tab', { name: 'المبيعات' }).click();
  await expect(st.locator('thead th', { hasText: 'إجمالي المبيعات' })).toBeVisible();
  await page.waitForTimeout(400); // the kit's passes run after the draw
  await expect(st.locator('thead th', { hasText: 'حصة إبتكر' })).toBeHidden();
  await expect(tbl.locator('thead th', { hasText: 'طريقة الدفع' })).toBeHidden();
  await tbl.locator('[data-sales-order="190006"]').click();
  await expect(page.locator('#root')).toContainText('مي شريف'); // the order's popup
  await expect(main(page).getByRole('tab', { name: 'المبيعات' })).toHaveAttribute('aria-selected', 'true'); // still on the sales
});

test('2.1: everywhere the groups were one — the accounts overview and report, the dashboard, the maker\'s file, the assistant\'s reading', async ({ page }) => {
  await signIn(page);
  // the dashboard: the completed sales of its period; the net = the completed share − the expenses
  const kpi = (label) => page.locator('#pg-dashboard .kpi, #pg-dashboard .kpi-tile, #pg-dashboard [data-kpi]', { hasText: label }).first();
  await expect(kpi('المبيعات المكتملة')).toContainText('1,600', { timeout: 10000 });
  await expect(kpi('المبيعات المكتملة')).toContainText('2 أوردر اكتمل في الفترة');
  await expect(kpi('صافي الفترة')).toContainText('حصة إبتكر من المكتملة 410');
  // the accounts overview
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  const ov = (tab) => main(page).locator('[data-acc-ov="' + tab + '"]');
  await expect(ov('sales').first()).toContainText('1,600.00', { timeout: 10000 }); await expect(ov('sales').first()).toContainText('2 أوردر اكتمل في الفترة');
  await expect(ov('sales').nth(1)).toContainText('410.00');
  // the accounts report: the chart by status has the six groups
  await main(page).getByRole('tab', { name: 'التقارير' }).click();
  const chart = main(page).locator('.chart-card', { hasText: 'المبيعات حسب حالة الأوردر' });
  for (const g of ['مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي', 'فشل']) await expect(chart).toContainText(g, { timeout: 10000 });
  await expect(chart).toContainText('2 أوردر مكتمل');
  await expect(main(page).locator('.acc-month-tbl thead')).toContainText('مبيعات مكتملة');
  // the maker's file: «ملغي» · «مرتجع» · «فشل» apart on both tabs
  await page.evaluate((h) => { location.hash = h; }, 'makers/' + V1);
  const dr = page.locator('.drawer[aria-label^="ملف المبتكر"]'); await expect(dr).toBeVisible();
  await dr.getByRole('tab', { name: 'الأوردرات' }).click();
  for (const [k, n] of [['cancelled', '1'], ['refunded', '0'], ['failed', '1']]) await expect(dr.locator('[data-kind="' + k + '"]')).toContainText(n);
  await expect(dr.locator('[data-kind="cancelled"]')).toContainText('ملغي'); await expect(dr.locator('[data-kind="refunded"]')).toContainText('مرتجع'); await expect(dr.locator('[data-kind="failed"]')).toContainText('فشل');
  await expect(dr).not.toContainText('ملغي / مرتجع');
  await dr.getByRole('tab', { name: 'الحسابات' }).click();
  expect(await dr.locator('.vsection', { hasText: 'حسب حالة الأوردر' }).locator('tbody tr td:first-child').allInnerTexts()).toEqual(['مكتمل', 'تحت التنفيذ', 'مرتجع', 'ملغي', 'فشل']); // phase 4.3: the group's one name
});

test('2.3 on a phone (390): the choice, the cards and the table fit — nothing off the screen, nothing dropped', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.evaluate(() => { location.hash = 'sales'; });
  await expect(main(page).locator('[data-sales-card="completed"]')).toContainText('1,600.00', { timeout: 10000 });
  for (const g of ['completed', 'in_progress', 'on_hold', 'refunded', 'cancelled', 'failed', 'total']) await expect(card(page, g)).toBeVisible();
  const box = so(page); await expect(box.locator('#so-group')).toBeVisible(); await expect(box.locator('[data-so-pick]')).toContainText('اعرض');
  await show(page, 'مكتملة'); await expect(box.locator('.table-title h2')).toHaveText('مكتملة في الفترة (2)');
  const r = box.locator('tbody tr', { has: page.locator('[data-sales-order="190001"]') });
  for (const lb of ['تاريخ آخر تغيير للحالة', 'الحالة', 'الخصم والكوبون (ج.م)', 'نسبة إبتكر %']) await expect(r.locator('td[data-l="' + lb + '"]')).toBeVisible(); // every column is there, as a card's lines
  expect(await r.locator('td').evaluateAll((l) => l.map((td) => td.getAttribute('data-l')))).toEqual(['رقم الأوردر', 'تاريخ الأوردر', 'تاريخ آخر تغيير للحالة', 'العميل', 'المبتكرين', 'الحالة', 'طريقة الدفع', 'إجمالي الأوردر (ج.م)', 'الشحن (ج.م)', 'الخصم والكوبون (ج.م)', 'حصة إبتكر (ج.م)', 'حصة المبتكرين (ج.م)', 'نسبة إبتكر %']); // each line named by its column
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('Safwat 12 Dec: a row of «تفاصيل المبيعات حسب حالة الأوردر» opens the orders inside it; «إجمالي الفترة» opens its four groups together', async ({ page }) => {
  await openSales(page);
  const t = main(page).locator('[data-sales-status-table] table');
  await expect(t.locator('tbody tr[data-sales-open]')).toHaveCount(6); await expect(t.locator('tfoot tr[data-sales-open="total"]')).toHaveCount(1);
  await t.locator('tr[data-sales-open="refunded"]').click();
  const m = page.locator('.modal[role=dialog]', { hasText: 'أوردرات مرتجع' });
  await expect(m).toContainText('1 أوردر'); await expect(m.locator('tbody tr.dt-click')).toHaveCount(1); await expect(m).toContainText('700.00');
  await m.getByRole('button', { name: 'إغلاق' }).first().click(); await expect(m).toHaveCount(0);
  await t.locator('tr[data-sales-open="total"]').press('Enter');
  const all = page.locator('.modal[role=dialog]', { hasText: 'أوردرات إجمالي الفترة' });
  await expect(all).toContainText('5 أوردر'); await expect(all.locator('tbody tr.dt-click')).toHaveCount(5);
});
