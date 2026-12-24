import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, TEST_PW } from './supabase-mock.mjs';
import { cairoAt, cairoClock, cairoDay, cairoMonth } from './cairo.mjs';

// docs/superpowers/plans/2026-12-23-maker-portal-v2.md phase 2: the prototype's six screens on the portal function (the mock's
// portal-mock.mjs on the mock's rows). Antikiano (VND 2) signs in for the first time; his products are Macrame Curtain (published) and
// Macrame Feathers (a draft). «سعر المبتكر» comes from the server (mock.portal.mp) — the page never sees a rate (decision 9).
const V2 = 'a0000000-0000-4000-8000-000000000002';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { dokanBalances: [{ vendor_id: V2, woo_vendor_id: 2377, balance: 2000, earning: 2000, sales: 3000, orders: 1, synced_at: '2026-11-08T10:00:00Z' }] }); // what the server lets him withdraw
  mock.portal.mp = { 9002: 1000 }; // Macrame Feathers: no rate on the system yet → no price
  // Dokan's statement: the opening balance and his share of an order 3 days ago (sub-order 777 of order 181668)
  mock.portal.statement = [{ type: 'opening_balance', balance: 0 }, { type: 'dokan_orders', date: cairoDay(-3), debit: 2000, credit: 0, ref: 777, order: '181668' }];
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page) {
  await page.goto('/portal.html');
  await page.fill('#pt-user', 'antikiano'); await page.fill('#pt-pw', TEST_PW); await page.locator('[data-pt-login]').click();
  await page.fill('#pt-p1', 'MyOwn2026'); await page.fill('#pt-p2', 'MyOwn2026'); await page.locator('[data-pt-save]').click();
  await expect(page.locator('#portal #page-title')).toHaveText('أهلاً، Antikiano');
}
const nav = (page, label) => page.locator('#portal .side-nav .nav-item', { hasText: label }).click();
const toast = (page, text) => expect(page.locator('.toast', { hasText: text })).toBeVisible();

test('المنتجات: his products only with «سعر المبتكر» (no rate anywhere); a price request goes to the server in his price; a product without his price cannot be repriced', async ({ page }) => {
  await signIn(page);
  await nav(page, 'المنتجات');
  const table = page.locator('#portal .prd-table');
  await expect(table).toContainText('Macrame Curtain'); await expect(table).toContainText('Macrame Feathers');
  await expect(table).not.toContainText('Cushion'); // another maker's
  await expect(table.locator('tr', { hasText: 'Macrame Curtain' })).toContainText('1,000');
  for (const w of ['عمولة', 'نسبة إبتكر', '30%']) expect(await page.locator('#portal').textContent()).not.toContain(w);
  // Macrame Feathers: no price on the system → no «تغيير السعر»
  await table.locator('tr', { hasText: 'Macrame Feathers' }).locator('.c-prod').click();
  await expect(page.locator('.modal [data-q="price"]')).toHaveCount(0);
  await page.locator('.modal .btn', { hasText: 'إغلاق' }).click();
  // Macrame Curtain: +10% → 1,100 in his price, the reason, then «إرسال طلب»
  await table.locator('tr', { hasText: 'Macrame Curtain' }).locator('.c-prod').click();
  await page.locator('.modal [data-q="price"]').click();
  await page.fill('[data-fk="bp-amt"]', '10');
  await page.locator('#bp-reason').click(); await page.locator('.menu [role=option]', { hasText: 'تكلفة التصنيع اتغيّرت' }).click();
  await page.locator('[data-fk="bp-review"]').click(); await page.locator('[data-fk="bp-send"]').click();
  await toast(page, 'اتبعت طلب تغيير السعر');
  const r = mock.portal.requests.at(-1);
  expect([r.vendor_id, r.kind, r.details.basis, r.details.items]).toEqual([V2, 'price', 'maker', [{ id: 9002, name: 'Macrame Curtain', from: 1000, to: 1100 }]]);
  await nav(page, 'الطلبات');
  await expect(page.locator('#portal main')).toContainText('Macrame Curtain — من 1,000 لـ 1,100 ج.م');
});

test('الحسابات + طلب سحب: the balance from Dokan\'s statement; a withdrawal is a request (pending in «طلبات السحب»), a second one is refused, cancelling frees it; Dokan down still shows our moves', async ({ page }) => {
  await signIn(page);
  await nav(page, 'الحسابات');
  await expect(page.locator('#portal')).toContainText('2,000');
  await page.locator('#portal .btn', { hasText: 'اطلب سحب' }).first().click();
  await page.fill('[data-fk="rq-amt"]', '600');
  await page.locator('.modal [data-rq="submit"]').click();
  await toast(page, 'اتبعت طلبك');
  expect(mock.portal.requests.map((x) => [x.kind, x.status, x.details.amount])).toEqual([['withdraw', 'pending', 600]]);
  await nav(page, 'الحسابات');
  await expect(page.locator('#portal .wd-table')).toContainText('600'); await expect(page.locator('#portal .wd-table')).toContainText('مستني');
  // the request form says one is waiting — no «إرسال طلب»
  await page.locator('#portal .btn', { hasText: 'اطلب سحب' }).first().click();
  await expect(page.locator('.modal')).toContainText('عندك طلب سحب مستني');
  await expect(page.locator('.modal [data-rq="submit"]')).toHaveCount(0);
  await page.locator('.modal [data-rq="cancel"]').click();
  // cancel it from «طلباتك»
  await nav(page, 'الطلبات');
  await page.locator('#portal [data-cancel]').first().click(); await page.locator('[data-rq="cancel-yes"]').click();
  await toast(page, 'اتلغى الطلب');
  expect(mock.portal.requests[0].status).toBe('cancelled');
  // Dokan does not answer: the page opens and says so
  mock.portal.dokan = 'down';
  await page.reload();
  await nav(page, 'الحسابات');
  await expect(page.locator('#portal')).toContainText('كشف الموقع (Dokan) ماردّش دلوقتي');
});

test('a request with a long number in the note is refused by the server and the maker reads why', async ({ page }) => {
  await signIn(page);
  await nav(page, 'الطلبات');
  await page.locator('#portal [data-rq="new"]').first().click();
  await page.locator('[data-fk="rq-type"]').click(); await page.locator('.menu [role=option]', { hasText: 'مدة التصنيع' }).click();
  await page.fill('[data-fk="rq-days"]', '12');
  await page.fill('[data-fk="rq-note"]', 'كلموني على 01001234567');
  await page.locator('.modal [data-rq="submit"]').click();
  await toast(page, 'متكتبش أرقام حسابات أو تليفونات');
  expect(mock.portal.requests).toHaveLength(0);
  await page.fill('[data-fk="rq-note"]', 'الشغل زاد');
  await page.locator('.modal [data-rq="submit"]').click();
  await toast(page, 'اتبعت طلبك');
  expect(mock.portal.requests.map((x) => [x.kind, x.details.to, x.details.note])).toEqual([['lead', 12, 'الشغل زاد']]);
});

// the pilot (Safwat 23 Dec): «زود مؤكد جديد لحالات الاوردارات» — and the account menu above the page («المفروض دايما يظهر فوق»)
test('«مؤكد جديد»: a confirmed line not started shows so (its filter counts it), «قيد التصنيع» starts it on the server; a line of an order not confirmed yet is «غير مؤكد» with nothing to pick', async ({ page }) => {
  await signIn(page);
  await nav(page, 'الأوردرات');
  const P = page.locator('#portal');
  await expect(P.locator('[data-fk="of-new"]')).toContainText('مؤكد جديد');
  await expect(P.locator('[data-fk="of-new"]')).toContainText('1'); // line 5002 «مؤكد»
  await expect(P.locator('[data-fk="of-open"]')).toContainText('تحت التنفيذ');
  const curtain = P.locator('.ord-table tbody tr', { hasText: 'Macrame Curtain' });
  const feathers = P.locator('.ord-table tbody tr', { hasText: 'Macrame Feathers' });
  await expect(curtain.locator('[data-fk="rt-5002"]')).toContainText('مؤكد جديد');
  await expect(feathers).toContainText('غير مؤكد'); // order 180656 «في انتظار الرد»: nothing to start
  await expect(feathers.locator('[data-fk^="rt-"]')).toHaveCount(0);
  // the dropdown: «مؤكد جديد» (now) · «قيد التصنيع» · «جاهز للشحن» — the first never picked again
  await curtain.locator('[data-fk="rt-5002"]').click();
  await expect(page.locator('.st-menu [role=option]')).toHaveText(['مؤكد جديد', 'قيد التصنيع', 'جاهز للشحن']);
  await page.locator('[data-fk="rto-making"]').click();
  await expect(page.locator('.modal')).toContainText('فريق إبتكر هيعرف إنك بدأت');
  await page.locator('[data-fk="rt-ok"]').click();
  await toast(page, 'بقى «قيد التصنيع»');
  expect(mock.orderItems.find((x) => x.id === 5002).status).toBe('قيد التنفيذ');
  await expect(P.locator('[data-fk="rt-5002"]')).toContainText('قيد التصنيع');
  await P.locator('[data-fk="rt-5002"]').click();
  await expect(page.locator('.st-menu [role=option]')).toHaveText(['قيد التصنيع', 'جاهز للشحن']); // no way back to «مؤكد جديد»
  await page.keyboard.press('Escape');
  await expect(P.locator('[data-fk="of-new"]')).toContainText('0');
  // the server holds the line of the order not confirmed (a crafted call)
  const tok = await page.evaluate(() => sessionStorage.getItem('ib.portal.token'));
  expect(tok).toBeTruthy();
  const r = await page.evaluate(async () => window.IBPortalAPI.lineStatus(5005, 'قيد التنفيذ'));
  expect([r.ok, r.error]).toEqual([false, 'not_allowed']);
  expect(mock.orderItems.find((x) => x.id === 5005).status).toBe('');
});

test('the account menu stays above the page on the computer — over the orders\' sticky filter bar too', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await signIn(page);
  await nav(page, 'الأوردرات');
  await expect(page.locator('#portal .ord-tools')).toBeVisible();
  await page.locator('#portal .topbar .user-btn').click();
  const menu = page.locator('#portal .menu.acct');
  await expect(menu).toBeVisible();
  // every item of the menu is the element on top at its own point (the sticky bar under it used to cover «خروج»)
  const hits = await menu.locator('[role=menuitem]').evaluateAll((items) => items.map((it) => {
    const r = it.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!top && it.contains(top);
  }));
  expect(hits.length).toBeGreaterThanOrEqual(2);
  expect(hits.every(Boolean)).toBe(true);
});

test.describe('the phone (390 × 844, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  test('every screen fits the width, the bottom bar moves between them', async ({ page }) => {
    await signIn(page);
    for (const label of ['الأوردرات', 'المنتجات', 'الحسابات', 'الطلبات', 'نظرة عامة']) {
      await page.locator('#portal .bottom-nav .bn-item', { hasText: label }).click();
      await expect(page.locator('#portal .bottom-nav [aria-current=page]')).toContainText(label);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, label).toBeLessThanOrEqual(1);
    }
  });
});

// Safwat 24 Dec — «هيا شغالة حقيقي بداتا حقيقي ولا ده بروتو تايب؟»: two things the prototype had written in (the hour of «آخر تحديث», the
// chart's July–December 2026) and one the server cut (90 days of orders under a chart of six months)
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const sixMonths = () => [-5, -4, -3, -2, -1, 0].map((n) => ({ key: cairoMonth(n), name: MONTHS[Number(cairoMonth(n).slice(5)) - 1] }));
test('نظرة عامة: «آخر تحديث» is when the server answered, and «مبيعاتك آخر 6 شهور» the last six months with every order in them', async ({ page }) => {
  const months = sixMonths();
  const o = mock.orders.find((x) => x.id === 181668); const l = mock.orderItems.find((x) => x.id === 5002);
  [[170001, 0, 5400], [170002, 1, 491]].forEach(([id, i, total]) => { mock.orders.push({ ...o, id, number: String(id), status: 'مكتمل', placed_at: cairoAt(months[i].key + '-10') }); mock.orderItems.push({ ...l, id: id * 10, order_id: id, sub_order_id: null, total, special: null, special_total: null, status: '' }); });
  await signIn(page);
  const now = cairoClock().min;
  const [, h, m, ap] = (await page.locator('#portal .page-head').innerText()).match(/الساعة\s*(\d{1,2}):(\d\d)\s*([صم])/);
  const shown = (Number(h) % 12) * 60 + Number(m) + (ap === 'م' ? 720 : 0); expect(Math.abs(now - shown) % 1438).toBeLessThanOrEqual(2); // the minute may turn
  await page.locator('#portal [data-fk="acc-sales"]').click();
  const bars = page.locator('#portal .cols .col'); await expect(bars).toHaveCount(6);
  expect(await bars.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').split(':')[0]))).toEqual(months.map((x) => x.name));
  await expect(bars.nth(0)).toHaveAttribute('aria-label', months[0].name + ': 5,400 جنيه'); await expect(bars.nth(0)).toContainText('5');
  await expect(bars.nth(1)).toHaveAttribute('aria-label', months[1].name + ': 491 جنيه'); await expect(bars.nth(1)).toContainText('0.5'); // under a thousand is not 0
});
test('نظرة عامة in a new year: the chart ends on January, and the hour is Cairo\'s', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T13:07:00Z'));
  await signIn(page);
  await expect(page.locator('#portal .page-head')).toContainText('05/01/2027 الساعة 3:07 م');
  await page.locator('#portal [data-fk="acc-sales"]').click();
  expect(await page.locator('#portal .cols .col').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').split(':')[0]))).toEqual(['أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر', 'يناير']);
  await expect(page.locator('#portal .chart-foot')).toContainText('يناير لحد 05/01/2027');
});
