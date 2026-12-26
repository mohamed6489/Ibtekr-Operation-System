import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoAt, cairoDay } from './cairo.mjs';

// the shipping plan task 3 (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md decisions 1, 2, 8): «الأوردرات › التتبع» —
// the customers' shipments by stage: the cards count them and a click filters the table, the stage shows its name from «مراحل الشحن»
// (else the company's own word), the tracking number opens the company's link, the order number its popup, and the orders' own tabs
// keep working. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const now = () => new Date().toISOString(); const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const TRACK = () => [
  { order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'waiting', carrier_state: 'Pickup requested', stage_at: daysAgo(5), started_at: daysAgo(5) },
  { order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'out', carrier_state: 'Out for delivery', stage_at: now(), started_at: daysAgo(2) },
  { order_id: 180656, company: 'bosta', tracking: '70123458', stage: null, carrier_state: 'Some new word', stage_at: now(), started_at: daysAgo(1) },
  { order_id: 150001, company: 'bosta', tracking: '70123459', stage: 'delivered', carrier_state: 'Delivered', stage_at: daysAgo(40), started_at: daysAgo(45), finished_at: daysAgo(40) }, // an old week: not here
];
let mock = null; let pageErrors = [];
async function start(page, opts = {}) {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { tracking: TRACK(), ...opts });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="orders"]').click();
  await expect(page.locator('#orders [data-otab="trk"]')).toBeVisible();
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const trk = (page) => page.locator('#orders .trk-root');

test('«التتبع»: the cards, the rows of this week, the stage names, the links; a card filters the table', async ({ page }) => {
  await start(page);
  const tab = page.locator('#orders [data-otab="trk"]');
  await expect(tab.locator('[data-otab-n="trk"]')).toHaveText('3'); // the old week's delivered one is out
  await expect(trk(page)).toBeHidden();
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(trk(page)).toBeVisible();
  await expect(page.locator('#orders #list')).toBeHidden(); // the orders' own list steps aside
  await expect(trk(page).locator('[data-trk-row]')).toHaveCount(3);
  await expect(trk(page).locator('[data-trk-card="all"] .kpi-val')).toHaveText('3');
  await expect(trk(page).locator('[data-trk-card="waiting"] .kpi-val')).toHaveText('1');
  await expect(trk(page).locator('[data-trk-card="out"] .kpi-val')).toHaveText('1');
  await expect(trk(page).locator('[data-trk-card="problem"] .kpi-val')).toHaveText('1'); // 5 days waiting for the courier
  const row = trk(page).locator('[data-trk-row="181668"]');
  await expect(row).toContainText('مستني المندوب'); await expect(row).toContainText('سلوى زيتوني');
  await expect(row.locator('[data-trk-link]')).toHaveAttribute('href', 'https://bosta.co/tracking-shipments?shipment-number=70123456');
  await expect(trk(page).locator('[data-trk-row="180656"]')).toContainText('Some new word'); // a word we do not know yet shows as it is
  // decision 40: the customer's phone under the name — the admin has «رقم العميل», so the whole number (orders_v masks it for the rest)
  await expect(row.locator('[data-trk-phone]')).toHaveText('01200007052');

  await trk(page).locator('[data-trk-card="out"]').click();
  await expect(trk(page).locator('[data-trk-row]')).toHaveCount(1);
  await expect(trk(page).locator('[data-trk-row="180686"]')).toContainText('خرجت للتوصيل');
  await trk(page).locator('[data-trk-all]').click();
  await expect(trk(page).locator('[data-trk-row]')).toHaveCount(3);

  // the order number opens the order's popup
  await row.locator('[data-trk-order]').click();
  await expect(page.locator('#orders #cscrim #cdlg').first()).toBeVisible();
});

test('the orders\' tabs keep working: back to «الأوردرات الحالية», the arrows go round the three', async ({ page }) => {
  await start(page);
  await page.locator('#orders [data-otab="trk"]').click();
  await expect(trk(page)).toBeVisible();
  await page.locator('#orders [data-otab="cur"]').click();
  await expect(trk(page)).toBeHidden();
  await expect(page.locator('#orders #list')).toBeVisible();
  await page.locator('#orders [data-otab="cur"]').focus();
  await page.keyboard.press('ArrowLeft'); await expect(page.locator('#orders [data-otab="arch"]')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft'); await expect(page.locator('#orders [data-otab="trk"]')).toHaveAttribute('aria-selected', 'true');
  await expect(trk(page)).toBeVisible();
  await page.keyboard.press('ArrowLeft'); await expect(page.locator('#orders [data-otab="cur"]')).toHaveAttribute('aria-selected', 'true');
});

test('no shipments: an empty state that says what shows here', async ({ page }) => {
  await start(page, { tracking: [] });
  await page.locator('#orders [data-otab="trk"]').click();
  await expect(trk(page)).toContainText('مفيش شحنات للعملاء دلوقتي');
});

// the flow review (Safwat 12 Dec — «نظبط الفلو اهم حاجة و ال ui», decision 16): the order's card says its shipment the way «التتبع» does —
// the company and the stage's shown name, Bosta or by hand — and on a tablet / phone the tab's table is cards with each column's name
test('the order card shows its shipment from «التتبع»; the tab names every cell on a tablet', async ({ page }) => {
  await start(page, { shippingCompanies: [{ id: 'cuber', name: 'أوبر', kind: 'manual', logo: null, track_url: null, account: 'محفظة إلكترونية', active: true, builtin: false, sort: 1 }],
    tracking: [...TRACK().filter((r) => r.order_id !== 180656), { order_id: 180656, company: 'cuber', tracking: null, stage: 'picked', carrier_state: null, stage_at: now(), started_at: now() }] });
  const open = async (id) => { const b = page.locator(`#orders .card[data-o="${id}"] [data-tg]`).first(); if ((await b.getAttribute('aria-label')) === 'فتح') await b.click(); };
  await open('181668'); await open('180656');
  const bosta = page.locator('#orders .card[data-o="181668"] .arow [data-trk]');
  await expect(bosta).toContainText('بوسطة'); await expect(bosta).toContainText('70123456'); await expect(bosta).toContainText('مستني المندوب'); // our stage, not the plugin's word
  const hand = page.locator('#orders .card[data-o="180656"] .arow [data-trk]');
  await expect(hand).toContainText('أوبر'); await expect(hand).toHaveAttribute('data-trk-ship', 'picked');

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.locator('#orders [data-otab="trk"]').click();
  const row = trk(page).locator('[data-trk-row="181668"]');
  await expect(row.locator('td[data-l="العميل"]')).toContainText('سلوى زيتوني');
  await expect(row.locator('.trk-mstage')).toContainText('مستني المندوب'); // the card's head says the stage (decision 40)
  // the help line and «تخصيص التقارير» stay above the short reports
  const above = await trk(page).evaluate((el) => { const h = el.querySelector('.trk-head'); const z = el.querySelector('[data-sr-zone]'); return !!(h && z && (h.compareDocumentPosition(z) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  expect(above).toBe(true);
});

test('the order popup says its shipment (head pill + a row) and «افتح في التتبع» opens the tab; each tab opens at its top', async ({ page }) => {
  await start(page);
  await page.evaluate(() => window.OrdersApp.details('181668'));
  const dlg = page.locator('#orders #cdlg.ddlg');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('[data-dship]')).toContainText('مستني المندوب');
  const row = dlg.locator('[data-dship-row]');
  await expect(row).toContainText('70123456'); await expect(row).toContainText('مستني المندوب');
  await expect(row).toContainText('واقفة'); // five days at the same stage
  await expect(row.locator('a[href*="70123456"]')).toHaveCount(1);
  // a long info tab scrolled down; the sub-orders tab still opens at its top
  await dlg.locator('#dbody').evaluate((b) => { b.scrollTop = 9999; });
  await dlg.locator('[data-dtab="subs"]').click();
  expect(await dlg.locator('#dbody').evaluate((b) => b.scrollTop)).toBe(0);
  await dlg.locator('[data-dtab="info"]').click();
  await dlg.locator('[data-dtrk]').click();
  await expect(dlg).toBeHidden();
  await expect(page.locator('#orders [data-otab="trk"]')).toHaveAttribute('aria-selected', 'true');
  await expect(trk(page).locator('[data-trk-row="181668"]')).toBeVisible();
});

test('an order with no shipment: no pill, no row in its popup', async ({ page }) => {
  await start(page, { tracking: TRACK().filter((r) => r.order_id !== 180656) });
  await page.evaluate(() => window.OrdersApp.details('180656'));
  const dlg = page.locator('#orders #cdlg.ddlg');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('[data-dship]')).toHaveCount(0);
  await expect(dlg.locator('[data-dship-row]')).toHaveCount(0);
});

test('decision 18: what needs a hand first, «واقفة» in words, ⋮ on every row; a phone card says the stage on its head', async ({ page }) => {
  await start(page);
  await page.locator('#orders [data-otab="trk"]').click();
  const ids = () => trk(page).locator('[data-trk-row]').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-trk-row')));
  // decision 40: the newest first (Bosta's own order); «المحتاج تدخّل الأول» (decision 18) is one of «ترتيب»'s choices
  await expect.poll(ids).toEqual(['180656', '180686', '181668']);
  await trk(page).locator('[data-sm-btn="trk"]').click(); await page.getByRole('option', { name: 'المحتاج تدخّل الأول' }).click();
  await expect.poll(async () => (await ids())[0]).toBe('181668'); // five days waiting for the courier — standing
  await expect(trk(page).locator('[data-trk-row="181668"]')).toHaveClass(/trk-problem/);
  await expect(trk(page).locator('[data-trk-row="181668"] [data-trk-stuck]')).toHaveText('واقفة');
  await expect(trk(page).locator('[data-trk-row="181668"] [data-trk-stuck]')).toHaveAttribute('title', /من 5 أيام/); // the days: its title and «سجل الشحنة»
  await trk(page).locator('[data-trk-row="181668"] .act-col button').click();
  for (const name of ['افتح الأوردر', 'انسخ رقم التتبع']) await expect(page.getByRole('menuitem', { name })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /^افتح التتبع عند/ })).toBeVisible();
  await page.getByRole('menuitem', { name: 'افتح الأوردر' }).click();
  await expect(page.locator('#orders #cdlg').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  const row = trk(page).locator('[data-trk-row="181668"]');
  await expect(row.locator('.trk-mstage')).toBeVisible();
  await expect(row.locator('.trk-mstage')).toContainText('مستني المندوب');
  await expect(row.locator('td.trk-col-stage .trk-tag')).toBeHidden(); // said once on a phone — the cell keeps its small words
  await expect(row.locator('td.trk-col-stage [data-trk-stuck]')).toBeVisible();
});

// decision 20 (Safwat 12 Dec — «كمل في فلو الشحن»): «سجل الشحنة» — the shipment's stages, the newest on top, each with its day and
// time, where it came from and how long it stayed; from ⋮ in the tab and from the order's popup («رجوع للأوردر» opens it again).
test('decision 20: «سجل الشحنة» from ⋮ and from the order popup — the stages newest on top, the same word twice is one step', async ({ page }) => {
  await start(page, { trackEvents: [
    { order_id: 181668, stage: 'cancelled', carrier_state: 'Canceled', source: 'pull', at: daysAgo(30) }, // an older shipment of the order: not this one's
    { order_id: 181668, stage: 'label', carrier_state: 'Created', source: 'open', at: daysAgo(5) },
    { order_id: 181668, stage: 'waiting', carrier_state: 'Pickup requested', source: 'hook', at: daysAgo(4) },
    { order_id: 181668, stage: 'waiting', carrier_state: 'Pickup requested', source: 'pull', at: daysAgo(3) }, // the same again: no new step
    { order_id: 150001, stage: 'delivered', carrier_state: 'Delivered', source: 'pull', at: daysAgo(40) }, // another order: not here
  ] });
  await page.locator('#orders [data-otab="trk"]').click();
  await trk(page).locator('[data-trk-row="181668"] .act-col button').click();
  await page.getByRole('menuitem', { name: 'سجل الشحنة' }).click();
  const m = page.locator('[data-trk-hist-modal="181668"]');
  await expect(m).toBeVisible();
  const steps = m.locator('[data-trk-step]');
  await expect(steps).toHaveCount(2);
  await expect(steps.nth(0)).toContainText('مستني المندوب'); await expect(steps.nth(0)).toContainText('دلوقتي');
  await expect(steps.nth(0)).toContainText('Pickup requested'); await expect(steps.nth(0)).toContainText('بوسطة بلّغت');
  await expect(steps.nth(0)).toContainText('بقالها 4 أيام');
  await expect(steps.nth(1)).toContainText('لسه مفيش بيك أب'); await expect(steps.nth(1)).toContainText('اتفتحت الشحنة'); await expect(steps.nth(1)).toContainText('فضلت يوم');
  await expect(m.locator('[data-trk-back]')).toHaveCount(0); // from the tab: no way back to an order
  await m.getByRole('button', { name: 'إغلاق' }).last().click();
  await expect(m).toBeHidden();

  // from the order's popup: it closes (its layer is above the kit's), the history opens, «رجوع للأوردر» opens the order again
  await page.evaluate(() => window.OrdersApp.details('181668'));
  const dlg = page.locator('#orders #cdlg.ddlg');
  await expect(dlg.locator('[data-dship-row]')).toContainText('من 5 أيام');
  await dlg.locator('[data-dhist]').click();
  await expect(dlg).toBeHidden();
  await expect(m).toBeVisible(); await expect(m.locator('[data-trk-step]')).toHaveCount(2);
  await expect(m.locator('text=01200007052')).toHaveCount(0); // never a phone in the history
  await m.locator('[data-trk-back]').click();
  await expect(m).toBeHidden();
  await expect(page.locator('#orders #cdlg.ddlg')).toBeVisible();
});

test('decision 20: a shipment with no history yet shows its stage now as one step', async ({ page }) => {
  await start(page);
  await page.locator('#orders [data-otab="trk"]').click();
  await page.evaluate(() => window.IBTrackView.history('180686'));
  const m = page.locator('[data-trk-hist-modal="180686"]');
  await expect(m.locator('[data-trk-step]')).toHaveCount(1);
  await expect(m.locator('[data-trk-step]')).toContainText('خرجت للتوصيل');
});

// decision 24 (Safwat 14 Dec — «زرار «حوّله لمكتمل» … جوة ال 3 نقط … يتغير حسب الحالة … و يتشال لما نسجل السبب»): ⋮ on a row says the
// order's next status by the shipment's stage — the orders page's own popups (the rating for مكتمل, the reason for ملغي) — and the
// row leaves the tab once the order is in its final status. Before delivery the item shows locked with its reason.
test('decision 24 / 26: ⋮ «حوّله لمكتمل» (delivered) and «حوّله لملغي (مرتجع)» by the stage; a completed order leaves, a cancelled one waits for its return; any status before delivery (0275)', async ({ page }) => {
  await start(page, { tracking: [
    { order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'delivered', carrier_state: 'Delivered', stage_at: now(), started_at: daysAgo(2), finished_at: now() },
    { order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'returning', carrier_state: 'Returning to origin', stage_at: now(), started_at: daysAgo(5) },
    { order_id: 180656, company: 'bosta', tracking: '70123458', stage: 'out', carrier_state: 'Out for delivery', stage_at: now(), started_at: daysAgo(1) },
  ] });
  const tab = page.locator('#orders [data-otab="trk"]');
  await tab.click();
  await expect(trk(page).locator('[data-trk-row]')).toHaveCount(3);
  // before delivery (0275 — Safwat 20 Dec): no locked shortcut; «غيّر حالة الأوردر» takes any of the order's statuses
  await trk(page).locator('[data-trk-row="180656"] .act-col button').click();
  await expect(page.getByRole('menuitem', { name: /حوّله لمكتمل/ })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'غيّر حالة الأوردر' }).click();
  const pick = page.locator('[data-trk-status-modal="180656"]');
  await expect(pick).toBeVisible();
  await pick.locator('#trk-st').click();
  for (const st of ['قيد الانتظار', 'جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن', 'مكتمل', 'استرجاع', 'ملغي', 'فشل']) await expect(page.getByRole('option', { name: st, exact: true })).toHaveCount(1);
  await expect(page.getByRole('option', { name: 'معلّق', exact: true })).toHaveCount(0); // its own status now
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await expect(pick).toHaveCount(0);
  // delivered: «حوّله لمكتمل» = the rating, then the row is gone
  await trk(page).locator('[data-trk-row="180686"] .act-col button').click();
  await page.getByRole('menuitem', { name: 'حوّله لمكتمل' }).click();
  const rate = page.getByRole('dialog', { name: /قيّم العميل — IB-180686/ });
  await rate.locator('#rt-sat [data-star="5"]').click(); await rate.locator('#rt-manners [data-star="5"]').click();
  await rate.getByRole('button', { name: 'احفظ التقييم وقفّل الأوردر' }).click();
  await expect(trk(page).locator('[data-trk-row="180686"]')).toHaveCount(0);
  await expect(trk(page).locator('[data-trk-row]')).toHaveCount(2);
  await expect(tab.locator('[data-otab-n="trk"]')).toHaveText('2');
  await expect.poll(() => mock.patches.find((p) => p.id === 180686)).toEqual({ table: 'orders', id: 180686, status: 'مكتمل' });
  // coming back: «حوّله لملغي (مرتجع)» = the cancel reason, then the row is gone
  await trk(page).locator('[data-trk-row="181668"] .act-col button').click();
  await page.getByRole('menuitem', { name: 'حوّله لملغي (مرتجع)' }).click();
  const dlg = page.locator('.modal[role=dialog]', { hasText: 'إلغاء — IB-181668' });
  await expect(dlg).toBeVisible();
  await dlg.locator('#reason').click();
  await page.getByRole('option', { name: 'أوردر مكرر' }).click();
  await dlg.getByRole('button', { name: 'تأكيد' }).click();
  // decisions 26 / 36: cancelled after the shipment went out with the courier — the row stays, says «مرتجع», and ⋮ waits for the return
  const back = trk(page).locator('[data-trk-row="181668"]');
  await expect(back.locator('[data-trk-cancelled]')).toHaveText('مرتجع');
  await expect(tab.locator('[data-otab-n="trk"]')).toHaveText('2');
  await back.locator('.act-col button').click();
  await expect(page.getByRole('menuitem', { name: /الأوردر ملغي|حوّله لملغي/ })).toHaveCount(0); // no locked line (0275)
  await expect(page.getByRole('menuitem', { name: 'غيّر حالة الأوردر' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => mock.patches.find((p) => p.id === 181668)).toMatchObject({ table: 'orders', id: 181668, status: 'ملغي', cancel: { reason: 'أوردر مكرر' } });
});

test('decision 24: no «تغيير الحالة» in the orders — the item shows locked with its reason', async ({ page }) => {
  await start(page, { tracking: [{ order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'delivered', carrier_state: 'Delivered', stage_at: now(), started_at: daysAgo(2), finished_at: now() }] });
  await page.evaluate(() => { const D = window.IBDirectory; const was = D.perm; D.perm = (k) => (k === 'orders.status' ? 'N' : was.call(D, k)); });
  await page.locator('#orders [data-otab="trk"]').click();
  await trk(page).locator('[data-trk-row="180686"] .act-col button').click();
  const item = page.getByRole('menuitem', { name: /حوّله لمكتمل/ });
  await expect(item).toHaveAttribute('aria-disabled', 'true');
  await expect(item).toContainText('محتاج صلاحية «تغيير الحالة» في الأوردرات');
});

// decision 27 (Safwat 14 Dec — «خلي «تالف» مش زي «ضاعت» كل حاجة لوحدها لان تالف ممكن ترجع للفيندور تاني»): «تالفة» a stage of its own,
// its own card, and ⋮ «غيّر حالة الأوردر» — any status, picked by what happened, then the orders page's own popup
test('decision 27: «تالفة» — its own card and stage name; ⋮ «غيّر حالة الأوردر» picks any status; a final one takes the row away', async ({ page }) => {
  await start(page, { tracking: [
    { order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'damaged', carrier_state: 'Damaged', stage_at: now(), started_at: daysAgo(3), finished_at: now() },
    { order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'lost', carrier_state: 'Lost', stage_at: now(), started_at: daysAgo(5), finished_at: now() },
  ] });
  await page.locator('#orders [data-otab="trk"]').click();
  await expect(trk(page).locator('[data-trk-card="damaged"] .kpi-val')).toHaveText('1');
  await expect(trk(page).locator('[data-trk-card="lost"] .kpi-val')).toHaveText('1');
  const row = trk(page).locator('[data-trk-row="180686"]');
  await expect(row.locator('td.trk-col-stage')).toContainText('تالفة');
  await expect(trk(page).locator('[data-trk-row="181668"] td.trk-col-stage')).toContainText('ضاعت');
  // decision 36: «تالفة» and «ضاعت / اتلغت» start hidden (8 number cards) — their filter still works
  await expect(trk(page).locator('[data-trk-card="damaged"]')).toBeHidden();
  await page.evaluate(() => window.IBTrackView.setCard('damaged'));
  await expect(trk(page).locator('[data-trk-row]')).toHaveCount(1);
  await row.locator('.act-col button').click();
  await page.getByRole('menuitem', { name: 'غيّر حالة الأوردر' }).click();
  const pick = page.locator('[data-trk-status-modal="180686"]');
  await expect(pick).toContainText('الشحنة تالفة');
  await expect(pick.locator('[data-trk-st-ok]')).toBeDisabled();
  await pick.locator('#trk-st').click();
  await page.getByRole('option', { name: 'فشل' }).click();
  await pick.locator('[data-trk-st-ok]').click();
  const ok = page.locator('.modal[role=dialog]', { hasText: 'تحديث الأوردر IB-180686' });
  await ok.locator('[data-st-ok]').click();
  await expect(trk(page).locator('[data-trk-row="180686"]')).toHaveCount(0);
  await expect.poll(() => mock.patches.find((p) => p.id === 180686)).toMatchObject({ table: 'orders', id: 180686, status: 'فشل' });
});

// the shipping plan's decisions 29–32 (Safwat 15 Dec): «في المرحلة دي» = the days and the day; ⋮ «الغي الشحنة على بوسطة» before the
// courier takes it and «حوّله لقيد الشحن» for an order still before it; a checkbox on each row and the selection bar — the orders'
// status one by one, Bosta's waybills, stopping on Bosta, the stage of the manual shipments (a Bosta row is left, said so)
const UBER = { id: 'cuber', name: 'أوبر', kind: 'manual', logo: null, track_url: null, account: 'محفظة إلكترونية', active: true, builtin: false, sort: 1 };
const BOSTA_CO = { id: 'bosta', name: 'بوسطة', kind: 'api', logo: null, track_url: 'https://bosta.co/tracking-shipments?shipment-number={tracking}', account: 'حساب بوسطة', active: true, builtin: true, sort: 0 };
test('decisions 29–32: the stage\'s day, ⋮ stop on Bosta / «قيد الشحن», the selection bar\'s actions', async ({ page }) => {
  await start(page, { shippingCompanies: [BOSTA_CO, UBER], tracking: [
    { order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'waiting', carrier_state: 'Pickup requested', stage_at: daysAgo(2), started_at: daysAgo(2) },
    { order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'out', carrier_state: 'Out for delivery', stage_at: now(), started_at: daysAgo(2) },
    { order_id: 180656, company: 'cuber', tracking: null, stage: 'waiting', stage_at: now(), started_at: now() },
  ] });
  mock.bostaKey = true;
  await page.locator('#orders [data-otab="trk"]').click();
  const row = (id) => trk(page).locator('[data-trk-row="' + id + '"]');
  // «في المرحلة دي» left the table (decision 40) — «سجل الشحنة» says the days and the day
  await page.evaluate(() => window.IBTrackView.history('181668'));
  const hist = page.locator('[data-trk-hist-modal="181668"] [data-trk-facts]');
  await expect(hist).toContainText('من يومين'); await expect(hist).toContainText('Pickup requested');
  await page.locator('[data-trk-hist-modal="181668"]').getByRole('button', { name: 'إغلاق' }).last().click();
  // both Bosta orders are «جاري التنفيذ»: the one out for delivery is «لسه مش قيد الشحن», the one only waiting for the courier is not
  // (decision 33); the manual one is «معلّق» — no
  await expect(row(181668).locator('[data-trk-shipdue]')).toHaveCount(0);
  await expect(row(180686).locator('[data-trk-shipdue]')).toBeVisible();
  await expect(row(180656).locator('[data-trk-shipdue]')).toHaveCount(0);
  // ⋮ «الغي الشحنة على بوسطة» — waiting for the courier only (the one out for delivery has none)
  await row(180686).locator('.act-col button').click();
  await expect(page.getByRole('menuitem', { name: 'الغي الشحنة على بوسطة' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'حوّله لقيد الشحن' })).toBeVisible();
  await page.keyboard.press('Escape');
  await row(181668).locator('.act-col button').click();
  await page.getByRole('menuitem', { name: 'الغي الشحنة على بوسطة' }).click();
  const stop = page.locator('[data-trk-stop-modal]');
  await expect(stop).toContainText('IB-181668');
  await stop.locator('[data-trk-stop-ok]').click();
  await expect.poll(() => mock.stopCalls || []).toEqual([[181668]]);
  await expect(page.locator('.busy-pill').last()).toContainText('اتلغت 1 شحنة على بوسطة');
  await expect(row(181668).locator('td.trk-col-stage')).toContainText('اتلغت');
  // the selection bar: «غيّر المرحلة» takes the manual one, a Bosta one is left and said
  await row(180656).locator('[data-bulk-box]').click();
  await row(180686).locator('[data-bulk-box]').click();
  const bar = trk(page).locator('[data-bulk="trk"]');
  await expect(bar).toContainText('محدد 2 شحنة');
  await bar.locator('[data-bulk-act="stage"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'مرحلة 1 شحنة' });
  await expect(form).toContainText('1 على بوسطة اتسابوا');
  await form.locator('#stage').click();
  await page.getByRole('option', { name: 'في الطريق', exact: true }).click();
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect(row(180656).locator('td.trk-col-stage')).toContainText('في الطريق');
  // «حوّلهم لقيد الشحن»: the order the bar fits gets the orders page's own confirm
  await row(180686).locator('[data-bulk-box]').click();
  await bar.locator('[data-bulk-act="ship"]').click();
  const ok = page.locator('.modal[role=dialog]', { hasText: 'تحديث الأوردر IB-180686' });
  await ok.locator('[data-st-ok]').click();
  await expect.poll(() => mock.patches.find((p) => p.id === 180686)).toMatchObject({ table: 'orders', id: 180686, status: 'قيد الشحن' });
  await expect(row(180686).locator('[data-trk-shipdue]')).toHaveCount(0);
  // «اطبع بوليصات بوسطة»: Bosta's PDF of the Bosta rows picked
  await row(180686).locator('[data-bulk-box]').click();
  const pop = page.waitForEvent('popup');
  await bar.locator('[data-bulk-act="print"]').click();
  await pop;
  await expect.poll(() => (mock.awbCalls || []).length).toBe(1);
});

// decision 36 (Safwat 19 Dec): «لسه مفيش بيك أب» its own card; a cancelled order whose shipment never left goes at once; the order and
// its shipment disagreeing = «محتاج مراجعة» with why, first in the table, ⋮ «غيّر حالة الأوردر»
test('decision 36: «لسه مفيش بيك أب», a cancelled order that never left goes, «محتاج مراجعة» with why', async ({ page }) => {
  await start(page, { tracking: [
    { order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'label', carrier_state: 'Pickup requested', stage_at: daysAgo(1), started_at: daysAgo(1) },
    { order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'waiting', carrier_state: 'Pickup requested', stage_at: daysAgo(1), started_at: daysAgo(1) },
    { order_id: 180656, company: 'bosta', tracking: '70123458', stage: 'transit', carrier_state: 'In transit', stage_at: daysAgo(1), started_at: daysAgo(2) },
  ] });
  await page.locator('#orders [data-otab="trk"]').click();
  await expect(trk(page).locator('[data-trk-card="nopickup"] .kpi-val')).toHaveText('1');
  await expect(trk(page).locator('[data-trk-card="waiting"] .kpi-val')).toHaveText('1');
  await expect(trk(page).locator('[data-trk-row="180686"] td.trk-col-stage')).toContainText('لسه مفيش بيك أب');
  // the order of 181668 cancelled while its shipment waits for the courier → it leaves the tab at once
  await page.evaluate(() => { window.OrdersApp.patch('181668', { st: 'ملغي' }); document.dispatchEvent(new CustomEvent('ib:orders')); });
  await expect(trk(page).locator('[data-trk-row="181668"]')).toHaveCount(0);
  // the order of 180686 completed while nobody asked a courier → «محتاج مراجعة», first, with why
  await page.evaluate(() => { window.OrdersApp.patch('180686', { st: 'مكتمل' }); document.dispatchEvent(new CustomEvent('ib:orders')); });
  const row = trk(page).locator('[data-trk-row="180686"]');
  await expect(row.locator('[data-trk-review="final_open"]')).toHaveText('محتاج مراجعة');
  await expect(row.locator('[data-trk-review="final_open"]')).toHaveAttribute('title', /والشحنة لسه «لسه مفيش بيك أب»/); // decision 40: the why in its title and ⋮
  await expect(trk(page).locator('[data-trk-card="review"] .kpi-val')).toHaveText('2'); // and 180656: «معلّق» with its shipment on the road;
  await trk(page).locator('[data-sm-btn="trk"]').click(); await page.getByRole('option', { name: 'المحتاج تدخّل الأول' }).click();
  await expect(trk(page).locator('[data-trk-row]').first()).toHaveAttribute('data-trk-row', '180686');
  // decision 40: ⋮ «ليه محتاج مراجعة؟» — the why in words, «غيّر حالة الأوردر» from it
  await row.locator('.act-col button').click();
  await page.getByRole('menuitem', { name: 'ليه محتاج مراجعة؟' }).click();
  const why = page.locator('[data-trk-why-modal="180686"]');
  await expect(why.locator('[data-trk-why="final_open"]')).toContainText('الأوردر «مكتمل» والشحنة لسه «لسه مفيش بيك أب»');
  await why.locator('[data-trk-why-fix]').click();
  await expect(page.locator('[data-trk-status-modal="180686"]')).toContainText('محتاج مراجعة');
});

// decision 40 (Safwat 22 Dec — «سهلة شبه بتاعت بوسطة»): the table like Bosta's — the order · the company · the tracking number · the customer
// with the phone · the area · the size · the cash · the status · the attempts · the promised day · made · last change; Bosta's own values
// read by the pull (0286), a manual shipment's Bosta-only cells «—»; the newest first; its own filter and sort; ⋮ «ليه محتاج مراجعة؟» and
// «سجل الشحنة» carry what left the table; a phone card like Bosta's app
const ahead = (n) => new Date(Date.now() + n * 86400000).toISOString();
const INFO = { pkg_size: null, pkg_type: 'Small', pkg_handling: 'OPEN', pkg_weight: 1, promise_late: false, info_at: now() }; // live's shape (22 Dec)
const TRACK40 = () => [
  { order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'waiting', carrier_state: 'Pickup requested', stage_at: daysAgo(1), started_at: daysAgo(2), ...INFO,
    attempts: 0, promise_at: ahead(2), promise_max_at: ahead(4), carrier_cod: 3541, carrier_created_at: daysAgo(2), carrier_updated_at: daysAgo(1), area_city: 'القاهره', area_zone: 'مدينة نصر' }, // Bosta's own spelling
  { order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'failed', carrier_state: 'Delivery failed', stage_at: now(), started_at: daysAgo(4), ...INFO,
    attempts: 2, promise_at: daysAgo(1), promise_max_at: ahead(1), promise_late: true, carrier_cod: 1002, carrier_created_at: daysAgo(4), carrier_updated_at: now(), area_city: 'الجيزه', area_zone: 'الدقي' },
  { order_id: 180656, company: 'bosta', tracking: '70123458', stage: 'transit', carrier_state: 'In transit', stage_at: daysAgo(1), started_at: daysAgo(6), ...INFO,
    pkg_handling: null, attempts: 1, promise_at: daysAgo(3), promise_max_at: daysAgo(2), carrier_cod: 0, carrier_created_at: daysAgo(6), carrier_updated_at: daysAgo(1), area_city: 'دمياط', area_zone: 'دمياط الجديدة - المنطقة الصناعية التالتة بجوار الميناء' },
  { order_id: 190001, company: 'cuber', tracking: null, stage: 'transit', carrier_state: null, stage_at: now(), started_at: now(), note: 'المندوب كريم' },
];
// a fourth order the stand-in does not have: cash on delivery, a deposit, the governorate by its site code and the area as written
const ORDER40 = { id: 190001, number: '190001', customer_name: 'محمد هشام', customer_phone: '01102189189', customer_state: 'EG-25', customer_city: 'الدقي', customer_address: null,
  payment_method: 'cod', payment_title: 'الدفع عند الاستلام', status: 'قيد الشحن', woo_status: 'processing', confirm: 'مؤكد بدون عربون', confirm_at: null, confirm_note: null,
  deposit: 500, total: 1850, currency: 'EGP', note: null, customer_note: null, cancel: null, ret: null, status_custom: null, bosta_tracking: null, bosta_state: null, bosta_delivery: null,
  bosta_cod: null, bosta_cod_due: false, bosta_cod_error: null, bosta_district: null, address_set_at: null, came_back: false, bosta_rate: null, bosta_rate_state: null,
  bosta_rate_trend: null, bosta_rate_at: null, bosta_rate_tries: 0, raw: { id: 190001 }, placed_at: now(), woo_updated_at: now(), synced_at: now(), created_at: now(), updated_at: now() };
async function start40(page, as = ADMIN) {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { tracking: TRACK40(), shippingCompanies: [BOSTA_CO, UBER] });
  mock.orders.push({ ...ORDER40 });
  await page.goto('/');
  await page.fill('#lg-id', as); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await page.locator('#orders [data-otab="trk"]').click();
  await expect(trk(page).locator('[data-trk-row]')).toHaveCount(4);
}
const ids40 = (page) => trk(page).locator('[data-trk-row]').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-trk-row')));

test('decision 40: Bosta\'s columns — the phone, the area, the size, the cash, the attempts, the promise, made / last change; a manual shipment «—»; the newest first', async ({ page }) => {
  await start40(page);
  await expect(trk(page).locator('[data-trk-table] thead th:not(.sel-col):not(.act-col)')).toHaveText(['الأوردر', 'شركة الشحن', 'رقم التتبع', 'العميل', 'المنطقة', 'حجم الشحنة', 'مبلغ التحصيل', 'الحالة', 'المحاولات', 'وقت التوصيل المتوقع', 'تاريخ الإنشاء', 'تاريخ آخر تحديث']);
  await expect.poll(() => ids40(page)).toEqual(['190001', '181668', '180686', '180656']); // by the day it was made, the newest first
  await expect(trk(page).locator('[data-sm-btn="trk"]')).toContainText('الأحدث الأول');
  await expect(trk(page).locator('[data-fm-btn^="auto"], [data-sm-btn^="auto"]')).toHaveCount(0); // its own filter and sort, not the kit's
  const a = trk(page).locator('[data-trk-row="181668"]');
  await expect(a.locator('[data-trk-phone]')).toHaveText('01200007052');
  await expect(a.locator('td.trk-col-area')).toContainText('القاهرة'); await expect(a.locator('td.trk-col-area')).toContainText('مدينة نصر');
  await expect(a.locator('[data-trk-size="Small"]')).toHaveText('شحنة خفيفة'); // Bosta's own «حجم الشحنة» (its package word and the weight on hover)
  await expect(a.locator('[data-trk-size="Small"]')).toHaveAttribute('title', 'صغيرة · 1 كجم');
  await expect(a.locator('[data-trk-cash="3541"]')).toHaveText('3,541 ج.م'); await expect(a.locator('.trk-cod')).toHaveText('عند الاستلام');
  await expect(a.locator('[data-trk-att="0/3"]')).toBeVisible();
  await expect(a.locator('[data-trk-eta]')).toContainText('بحد أقصى'); await expect(a.locator('[data-trk-late]')).toHaveCount(0);
  await expect(a.locator('td.trk-col-made .trk-s')).toHaveText(/\d{1,2}:\d{2} [صم]/); // the time under the day
  // late on its promise, two of three attempts
  const b = trk(page).locator('[data-trk-row="180686"]');
  await expect(b.locator('[data-trk-late="late"]')).toHaveText('اتأخر'); await expect(b.locator('[data-trk-att="2/3"]')).toHaveClass(/tone-warn/);
  await expect(b.locator('td.trk-col-upd')).toContainText('النهارده');
  // past its latest day; no cash; Bosta's spelling of a governorate shown by ours (one spelling in the «المنطقة» filter)
  const c = trk(page).locator('[data-trk-row="180656"]');
  await expect(c.locator('[data-trk-late="over"]')).toHaveText('عدّى الميعاد');
  await expect(c.locator('[data-trk-cash="0"]')).toHaveText('بدون تحصيل');
  await expect(c.locator('[data-trk-size="Small"]')).toHaveText('شحنة خفيفة');
  await expect(b.locator('td.trk-col-area')).toContainText('الجيزة'); await expect(trk(page).locator('[data-trk-table]')).not.toContainText('القاهره');
  // a manual shipment: Bosta's own cells «—», the area from the order (the governorate by its name), the cash = the total less the deposit
  const d = trk(page).locator('[data-trk-row="190001"]');
  for (const k of ['size', 'att', 'eta']) await expect(d.locator('td.trk-col-' + k + ' .trk-none')).toHaveText('—');
  await expect(d.locator('td.trk-col-area')).toContainText('الجيزة'); await expect(d.locator('td.trk-col-area')).toContainText('الدقي');
  await expect(d.locator('[data-trk-cash="1350"]')).toHaveText('1,350 ج.م');
  await expect(d.locator('td.trk-col-co')).toContainText('أوبر'); await expect(d.locator('[data-trk-note]')).toHaveText('المندوب كريم');
  // what left the table: «في المرحلة دي», the company's word, the review's explanation
  await expect(trk(page).locator('[data-trk-day], td[data-l="في المرحلة دي"], [data-trk-review-why]')).toHaveCount(0);
  await expect(trk(page).locator('[data-trk-table]')).not.toContainText('Delivery failed');
});

// decision 41 (Safwat 23 Dec, on the live table): every column its width, every value one line with «…» and the whole on hover, each
// header one line; the table slides sideways in its box with the order and ⋮ fixed, a bar over it in step, and a redraw keeps the slide
test('decision 41: fixed widths, one line a value with «…» and its whole on hover, sideways slide with the order and ⋮ fixed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await start40(page);
  const t = trk(page).locator('[data-trk-table]');
  const look = await t.evaluate((tb) => ({ layout: getComputedStyle(tb).tableLayout,
    heads: [...tb.querySelectorAll('thead th:not(.sel-col):not(.act-col)')].map((th) => [th.textContent.trim(), getComputedStyle(th).whiteSpace, th.scrollWidth - th.clientWidth]),
    lines: [...tb.querySelectorAll('tbody td .trk-c, tbody td .trk-s')].map((x) => [getComputedStyle(x).whiteSpace, getComputedStyle(x).textOverflow]),
    slides: tb.closest('.scroll-x').scrollWidth - tb.closest('.scroll-x').clientWidth }));
  expect(look.layout).toBe('fixed');
  for (const [name, ws, cut] of look.heads) { expect(ws, name).toBe('nowrap'); expect(cut, name + ' fits its column').toBeLessThanOrEqual(1); }
  for (const [ws, to] of look.lines) { expect(ws).toBe('nowrap'); expect(to).toBe('ellipsis'); }
  expect(look.slides).toBeGreaterThan(100); // wider than a 1280 laptop's page: it slides
  // a long area ends in «…» and says itself whole on hover
  const zone = trk(page).locator('[data-trk-row="180656"] td.trk-col-area .trk-s');
  expect(await zone.evaluate((x) => x.scrollWidth > x.clientWidth)).toBe(true);
  await zone.hover();
  await expect(zone).toHaveAttribute('title', 'دمياط الجديدة - المنطقة الصناعية التالتة بجوار الميناء');
  const name = trk(page).locator('[data-trk-row="181668"] td.trk-col-cust .trk-c');
  await name.hover(); await expect(name).not.toHaveAttribute('data-trk-cut', ''); // a whole value gets no title of its own
  // the order and ⋮ stay in the box when it slides to the far end; the bar over the table slides with it
  const box = trk(page).locator('[data-trk-box]'); const bar = trk(page).locator('[data-trk-xbar]');
  await expect(bar).toBeVisible();
  const end = await box.evaluate((b) => { b.scrollLeft = -(b.scrollWidth - b.clientWidth); return b.scrollLeft; });
  expect(end).toBeLessThan(-100);
  await expect.poll(() => bar.evaluate((b) => b.scrollLeft)).toBe(end);
  const inBox = (sel) => trk(page).locator('[data-trk-row="181668"] ' + sel).evaluate((c) => { const r = c.getBoundingClientRect(); const b = c.closest('.scroll-x').getBoundingClientRect(); return r.left >= b.left - 1 && r.right <= b.right + 1; });
  expect(await inBox('td.trk-col-order')).toBe(true); expect(await inBox('td.act-col')).toBe(true); expect(await inBox('td.sel-col')).toBe(true);
  expect(await inBox('td.trk-col-cust')).toBe(false); // the middle slid away
  // the bar moves the box too, and a live redraw keeps where it was slid
  await bar.evaluate((b) => { b.scrollLeft = -200; });
  await expect.poll(() => box.evaluate((b) => Math.round(b.scrollLeft))).toBe(-200);
  await page.evaluate(() => document.dispatchEvent(new Event('ib:tracking')));
  await expect.poll(() => trk(page).locator('[data-trk-box]').evaluate((b) => Math.round(b.scrollLeft))).toBe(-200);
});

test('decision 40: without «رقم العميل» the phone is masked', async ({ page }) => {
  await start40(page, 'accounts.dev@ibtekr.local');
  await expect(trk(page).locator('[data-trk-row="181668"] [data-trk-phone]')).toHaveText('012••••7052');
  await expect(trk(page).locator('[data-trk-table]')).not.toContainText('01200007052');
});

test('decision 40: its own filter (company · status · area · size · cash · promise) with chips, its own sort', async ({ page }) => {
  await start40(page);
  const open = async () => { await trk(page).locator('[data-fm-btn="trk"]').click(); const m = page.locator('[data-fm-menu="trk"]'); await expect(m).toBeVisible(); return m; };
  let menu = await open();
  await expect(menu.locator('[data-fm-tab] .fm-tl')).toHaveText(['شركة الشحن', 'الحالة', 'المنطقة', 'حجم الشحنة', 'مبلغ التحصيل', 'وقت التوصيل المتوقع']);
  await menu.locator('[data-fm="co:bosta"]').click();
  await expect(menu.locator('[data-fm-apply]')).toHaveText('اعرض 3 شحنة');
  await menu.locator('[data-fm-apply]').click();
  await expect.poll(() => ids40(page)).toEqual(['181668', '180686', '180656']);
  await expect(trk(page).locator('[data-af="trk"]')).toContainText('شركة الشحن: بوسطة');
  await expect(trk(page).locator('[data-th-sub]')).toContainText('3 من 4 شحنة');
  await trk(page).locator('[data-af="trk"] [data-af-clear]').click();
  await expect.poll(() => ids40(page)).toHaveLength(4);
  menu = await open();
  await menu.locator('[data-fm-tab="eta"]').click();
  await expect(menu.locator('[data-fm-key="eta"] .opt')).toHaveText(['اتأخر', 'عدّى الميعاد', 'من غير ميعاد']);
  await menu.locator('[data-fm="eta:over"]').click(); await menu.locator('[data-fm-apply]').click();
  await expect.poll(() => ids40(page)).toEqual(['180656']);
  await trk(page).locator('[data-af="trk"] [data-af-clear]').click();
  menu = await open();
  await menu.locator('[data-fm-tab="cash"]').click(); await menu.locator('[data-fm="cash:none"]').click(); await menu.locator('[data-fm-apply]').click();
  await expect.poll(() => ids40(page)).toEqual(['180656']);
  await trk(page).locator('[data-af="trk"] [data-af-clear]').click();
  // «ترتيب»: the cash, the promise
  await trk(page).locator('[data-sm-btn="trk"]').click(); await page.getByRole('option', { name: 'مبلغ التحصيل الأعلى' }).click();
  await expect.poll(() => ids40(page)).toEqual(['181668', '190001', '180686', '180656']);
  await trk(page).locator('[data-sm-btn="trk"]').click(); await page.getByRole('option', { name: 'ميعاد التوصيل الأقرب' }).click();
  await expect.poll(() => ids40(page)).toEqual(['180656', '180686', '181668', '190001']); // no promise last
});

test('decision 40: «سجل الشحنة» says what left the table — the days in the stage, the company\'s word, the attempts, the promise', async ({ page }) => {
  await start40(page);
  await trk(page).locator('[data-trk-row="180686"] .act-col button').click();
  await page.getByRole('menuitem', { name: 'سجل الشحنة' }).click();
  const f = page.locator('[data-trk-hist-modal="180686"] [data-trk-facts]');
  await expect(f).toContainText('في المرحلة دي'); await expect(f).toContainText('النهارده');
  await expect(f).toContainText('Delivery failed'); await expect(f).toContainText('2 من 3');
  await expect(f).toContainText('وقت التوصيل المتوقع'); await expect(f).toContainText('بحد أقصى');
  await expect(f).toContainText('شحنة خفيفة');
  await expect(page.locator('[data-trk-hist-modal="180686"]')).not.toContainText('01000007030'); // never a phone in the history
});

// decision 43 (Safwat 23 Dec — «أيوه خليه شرطة»): Bosta's promised day only while the shipment heads to the customer — a delivered one
// (here a day early) and one coming back (returning, or its order cancelled after it went out) say «—», no line in «سجل الشحنة», no
// «اتأخر»; «من غير ميعاد» in the filter and last in the sort
test('decision 43: «وقت التوصيل المتوقع» «—» once delivered or coming back, still there on the way to the customer', async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { shippingCompanies: [BOSTA_CO, UBER], tracking: [
    { order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'delivered', carrier_state: 'Delivered', stage_at: now(), started_at: daysAgo(2), finished_at: now(), ...INFO, attempts: 1, promise_at: ahead(1), promise_max_at: ahead(3) },
    { order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'returning', carrier_state: 'Received at warehouse', stage_at: now(), started_at: daysAgo(5), ...INFO, attempts: 3, promise_at: daysAgo(1), promise_max_at: ahead(2) },
    { order_id: 190002, company: 'bosta', tracking: '70123460', stage: 'out', carrier_state: 'Picked up', stage_at: now(), started_at: daysAgo(3), ...INFO, attempts: 1, promise_at: daysAgo(1), promise_max_at: ahead(1) },
    { order_id: 180656, company: 'bosta', tracking: '70123458', stage: 'out', carrier_state: 'Picked up', stage_at: now(), started_at: daysAgo(1), ...INFO, attempts: 1, promise_at: ahead(1), promise_max_at: ahead(3) },
  ] });
  mock.orders.push({ ...ORDER40, id: 190002, number: '190002', customer_name: 'سارة علي', status: 'ملغي', deposit: 0 }); // cancelled after its shipment went out
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await page.locator('#orders [data-otab="trk"]').click();
  await expect(trk(page).locator('[data-trk-row]')).toHaveCount(4);
  await expect(trk(page).locator('[data-trk-row="190002"] [data-trk-cancelled]')).toHaveText('مرتجع');
  for (const id of ['180686', '181668', '190002']) {
    const r = trk(page).locator(`[data-trk-row="${id}"]`);
    await expect(r.locator('td.trk-col-eta .trk-none')).toHaveText('—');
    await expect(r.locator('[data-trk-eta], [data-trk-late]')).toHaveCount(0);
  }
  const going = trk(page).locator('[data-trk-row="180656"] [data-trk-eta]');
  await expect(going).toContainText('بكرة'); await expect(going).toContainText('بحد أقصى');
  // «سجل الشحنة»: the delivered one has no promised day; the one on its way still has it
  const facts = async (id) => {
    await trk(page).locator(`[data-trk-row="${id}"] .act-col button`).click();
    await page.getByRole('menuitem', { name: 'سجل الشحنة' }).click();
    const m = page.locator(`[data-trk-hist-modal="${id}"]`); await expect(m.locator('[data-trk-facts]')).toContainText('في المرحلة دي');
    const text = await m.locator('[data-trk-facts]').innerText();
    await m.getByRole('button', { name: 'إغلاق' }).last().click(); await expect(m).toHaveCount(0);
    return text;
  };
  expect(await facts('180686')).not.toContain('وقت التوصيل المتوقع');
  expect(await facts('181668')).not.toContain('وقت التوصيل المتوقع');
  expect(await facts('180656')).toContain('وقت التوصيل المتوقع');
  // the filter: the three are «من غير ميعاد»; the sort: the one with a promise first, the rest after it
  await trk(page).locator('[data-fm-btn="trk"]').click();
  const menu = page.locator('[data-fm-menu="trk"]'); await expect(menu).toBeVisible();
  await menu.locator('[data-fm-tab="eta"]').click();
  await expect(menu.locator('[data-fm-key="eta"] .opt')).toHaveText(['بكرة', 'من غير ميعاد']);
  await menu.locator('[data-fm="eta:none"]').click(); await menu.locator('[data-fm-apply]').click();
  await expect.poll(() => ids40(page).then((x) => x.sort())).toEqual(['180686', '181668', '190002']);
  await trk(page).locator('[data-af="trk"] [data-af-clear]').click();
  await trk(page).locator('[data-sm-btn="trk"]').click(); await page.getByRole('option', { name: 'ميعاد التوصيل الأقرب' }).click();
  await expect.poll(() => ids40(page).then((x) => x[0])).toBe('180656');
});

// decision 41's follow-up (23 Dec): the order popup's «في المرحلة دي» counts Cairo's calendar like «سجل الشحنة» — a stage that began last
// night is «من امبارح» after midnight, not «النهارده» (whole days: under 24 hours), with its day in brackets; «واقفة» stays on whole days
test('decision 41 follow-up: the order popup says the stage in Cairo\'s days and its day, like «سجل الشحنة»', async ({ page }) => {
  const lastNight = cairoAt(cairoDay(-1), '23:59');
  await start(page, { tracking: [{ order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'waiting', carrier_state: 'Pickup requested', stage_at: lastNight, started_at: lastNight }] });
  const day = await page.evaluate((at) => window.IBTracking.stageDay({ stage_at: at }), lastNight);
  expect(day).not.toBe('');
  await page.evaluate(() => window.OrdersApp.details('181668'));
  const dlg = page.locator('#orders #cdlg.ddlg');
  const row = dlg.locator('[data-dship-row]');
  await expect(row).toContainText('من امبارح (' + day + ')');
  await expect(row).not.toContainText('النهارده');
  await expect(row).not.toContainText('واقفة');
  // «سجل الشحنة» from the same row says the same words
  await dlg.locator('[data-dhist]').click();
  await expect(page.locator('[data-trk-hist-modal="181668"] [data-trk-facts]')).toContainText('من امبارح (' + day + ')');
});

test('decision 40: a phone — a compact card like Bosta\'s app: the order and its stage on top, the facts as tiles with short names', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start40(page);
  const card = trk(page).locator('[data-trk-row="181668"]');
  await expect(card.locator('.trk-mstage')).toContainText('مستني المندوب');
  await expect(card.locator('[data-trk-phone]')).toBeVisible();
  for (const [k, word] of [['cash', 'التحصيل'], ['eta', 'ميعاد التوصيل'], ['att', 'المحاولات'], ['size', 'الحجم'], ['made', 'اتعملت'], ['upd', 'آخر تحديث']]) {
    const td = card.locator('td.trk-col-' + k);
    await expect(td).toBeVisible();
    expect(await td.evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"' + word + '"');
  }
  // the customer and the area as wide as the card (the table's caps would wrap a longer name's phone under it — live, 22 Dec)
  for (const k of ['cust', 'area']) expect(await card.locator('td.trk-col-' + k + ' .trk-2').evaluate((e) => getComputedStyle(e).maxWidth)).toBe('none');
  // the box and ⋮ sit inside the card's head; nothing sideways
  const box = await card.boundingBox(); const sel = await card.locator('td.sel-col').boundingBox(); const act = await card.locator('td.act-col').boundingBox();
  expect(sel.y).toBeLessThan(box.y + 40); expect(act.y).toBeLessThan(box.y + 40);
  expect(sel.x).toBeGreaterThan(act.x); // RTL: the box on the right, ⋮ on the left
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // the manual shipment: no tracking number line, its company and note
  const hand = trk(page).locator('[data-trk-row="190001"]');
  await expect(hand.locator('td.trk-col-trk')).toBeHidden();
  await expect(hand.locator('td.trk-col-co')).toContainText('أوبر');
});
