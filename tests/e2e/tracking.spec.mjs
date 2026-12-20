import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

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
  await expect(row).toContainText('مستني المندوب'); await expect(row).toContainText('سلوى زيتوني'); await expect(row).toContainText('من 5 أيام');
  await expect(row.locator('[data-trk-link]')).toHaveAttribute('href', 'https://bosta.co/tracking-shipments?shipment-number=70123456');
  await expect(trk(page).locator('[data-trk-row="180656"]')).toContainText('Some new word'); // a word we do not know yet shows as it is
  await expect(page.locator('#orders').locator('text=01200007052')).toHaveCount(0); // never a phone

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
  await expect(row.locator('td[data-l="المرحلة"]')).toContainText('مستني المندوب');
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
  const ids = await trk(page).locator('[data-trk-row]').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-trk-row')));
  expect(ids[0]).toBe('181668'); // five days waiting for the courier — standing
  await expect(trk(page).locator('[data-trk-row="181668"]')).toHaveClass(/trk-problem/);
  await expect(trk(page).locator('[data-trk-row="181668"] [data-trk-stuck]')).toHaveText('واقفة');
  await expect(trk(page).locator('[data-trk-row="181668"] td[data-l="في المرحلة دي"]')).toContainText('من 5 أيام');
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
  await expect(row.locator('td.trk-stage-cell')).toBeHidden(); // said once on a phone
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
  await expect(row.locator('td.trk-stage-cell')).toContainText('تالفة');
  await expect(trk(page).locator('[data-trk-row="181668"] td.trk-stage-cell')).toContainText('ضاعت');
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
  await expect(row(181668).locator('[data-trk-day]')).not.toHaveText('');
  await expect(row(181668)).toContainText('من يومين');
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
  await expect(row(181668).locator('td.trk-stage-cell')).toContainText('اتلغت');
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
  await expect(row(180656).locator('td.trk-stage-cell')).toContainText('في الطريق');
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
  await expect(trk(page).locator('[data-trk-row="180686"] td.trk-stage-cell')).toContainText('لسه مفيش بيك أب');
  // the order of 181668 cancelled while its shipment waits for the courier → it leaves the tab at once
  await page.evaluate(() => { window.OrdersApp.patch('181668', { st: 'ملغي' }); document.dispatchEvent(new CustomEvent('ib:orders')); });
  await expect(trk(page).locator('[data-trk-row="181668"]')).toHaveCount(0);
  // the order of 180686 completed while nobody asked a courier → «محتاج مراجعة», first, with why
  await page.evaluate(() => { window.OrdersApp.patch('180686', { st: 'مكتمل' }); document.dispatchEvent(new CustomEvent('ib:orders')); });
  const row = trk(page).locator('[data-trk-row="180686"]');
  await expect(row.locator('[data-trk-review="final_open"]')).toHaveText('محتاج مراجعة');
  await expect(row.locator('[data-trk-review-why]')).toContainText('والشحنة لسه «لسه مفيش بيك أب»');
  await expect(trk(page).locator('[data-trk-card="review"] .kpi-val')).toHaveText('2'); // and 180656: «معلّق» with its shipment on the road;
  await expect(trk(page).locator('[data-trk-row]').first()).toHaveAttribute('data-trk-row', '180686');
  await row.locator('.act-col button').click();
  await page.getByRole('menuitem', { name: 'غيّر حالة الأوردر' }).click();
  await expect(page.locator('[data-trk-status-modal="180686"]')).toContainText('محتاج مراجعة');
});
