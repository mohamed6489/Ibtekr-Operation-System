import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW, USERS } from './supabase-mock.mjs';
import { cairoStamp, cairoDay } from './cairo.mjs';

// The inventory hub «المخزن» on real data (phase 7, docs/superpowers/plans/2026-11-04-phase-7-inventory.md): the v2 page (block 16)
// on IBInventory (0044) — the quantities from the moves, receiving writes a lot + its first move, a status change patches the lot,
// a count's lines carry the server's quantity and its approval writes the adjustments, and the buttons follow inventory.edit /
// inventory.approve. Mock only: the cases assert the mock's seed and the writes it recorded (mock.invWrites / activity).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const ACCOUNTS = 'accounts.dev@ibtekr.local';
const V1 = 'a0000000-0000-4000-8000-000000000001'; // Art Craft
const L1 = 'b7000000-0000-4000-8000-000000000001'; const L2 = 'b7000000-0000-4000-8000-000000000002';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {
    invLots: [{ id: L1, reason: 'متاح للبيع', status: 'متاح', sku: 'IBT-AR-0999', name: 'سلة كروشيه', vendor_id: V1, loc: 'A', cost: 260, mode: 'أمانة' },
      { id: L2, reason: 'تصوير', status: 'مستني تصوير', sku: 'IBT-AR-1000', name: 'فازة سيراميك', vendor_id: V1, loc: 'P', cost: 300 }],
    invMoves: [{ lot_id: L1, type: 'in', qty: 3, label: 'دخول — للبيع', reason: 'متاح للبيع' }, { lot_id: L1, type: 'out', qty: 1, label: 'خروج', reason: 'متاح للبيع' },
      { lot_id: L2, type: 'in', qty: 1, label: 'دخول — تصوير', reason: 'تصوير' }],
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
async function openInventory(page, email = ADMIN) {
  await signIn(page, email);
  await page.locator('.sidebar .nav-item[data-page="inventory"]').click();
  await expect(page.locator('#pg-inventory')).toBeVisible();
  await page.locator('#pg-inventory [role=tab]', { hasText: 'سجل المخزون' }).click(); // decision 58: the page opens on «نظرة عامة»
  await expect(page.locator('#pg-inventory')).toContainText('سلة كروشيه');
}
const modal = (page, text) => page.locator('.modal[role=dialog]', { hasText: text });
const rowOf = (page, name) => page.locator('#pg-inventory tr', { hasText: name });

test('«المخزون» is open: the lots from inv_lots, the quantity from the moves (3 in − 1 out = 2), the maker by its id', async ({ page }) => {
  await openInventory(page);
  await expect(page.locator('nav.sidebar .nav-item[data-page="inventory"]')).not.toHaveAttribute('data-soon', /.*/);
  const r = rowOf(page, 'سلة كروشيه');
  await expect(r).toContainText('Art Craft');
  await expect(r).toContainText('متاح للبيع');
  await expect(r.locator('td').nth(7)).toHaveText('2');
  await expect(rowOf(page, 'فازة سيراميك')).toContainText('مستني تصوير');
});

test('receiving by hand (no order) writes the lot and its first move (the maker\'s id, the place\'s code, the quantity) and the page reloads it; the place is one of the three fixed ones, optional (B6)', async ({ page }) => {
  await openInventory(page);
  await page.getByRole('button', { name: 'استلام في المخزن' }).click();
  await modal(page, 'استلام في المخزن').getByRole('button', { name: 'استلام يدوي (من غير أوردر)' }).click(); // decision 8: «من أوردر» is the default
  const m = modal(page, 'استلام في المخزن');
  await m.locator('#name').fill('شنطة جلد');
  await m.locator('#sku').fill('IBT-AR-1001');
  await m.locator('#vendor').click(); await page.getByRole('option', { name: 'Art Craft' }).click();
  await m.locator('#qty').fill('4');
  await m.getByRole('radio', { name: /^متاح للبيع/ }).click();
  await expect(m.locator('#loc')).toHaveText('— من غير مكان —'); // «متاح للبيع» has no place of its own
  await m.locator('#loc').click();
  await expect(page.getByRole('option')).toHaveText(['— من غير مكان —', 'T — تجميع', 'R — مرتجعات', 'P — تصوير']);
  await page.getByRole('option', { name: 'P — تصوير' }).click();
  await m.getByRole('button', { name: 'استلام', exact: true }).click();
  await expect(rowOf(page, 'شنطة جلد')).toBeVisible();
  await expect.poll(() => mock.invWrites.filter((w) => w.table === 'inv_moves').length).toBe(1);
  const lot = mock.invWrites.find((w) => w.table === 'inv_lots');
  expect(lot).toMatchObject({ op: 'insert', reason: 'متاح للبيع', status: 'متاح', sku: 'IBT-AR-1001', name: 'شنطة جلد', vendor_id: V1, loc: 'P', mode: 'أمانة' });
  expect(mock.invWrites.find((w) => w.table === 'inv_moves')).toMatchObject({ lot_id: lot.id, type: 'in', qty: 4, by: '00000000-0000-4000-8000-000000000001' });
  await expect(rowOf(page, 'شنطة جلد').locator('td').nth(7)).toHaveText('4');
});

test('a status change patches the lot (علّم إنه اتصور)', async ({ page }) => {
  await openInventory(page);
  await rowOf(page, 'فازة سيراميك').getByRole('button', { name: 'إجراءات فازة سيراميك' }).click();
  await page.getByRole('menuitem', { name: 'علّم إنه اتصور' }).click();
  await expect.poll(() => mock.invWrites.find((w) => w.table === 'inv_lots' && w.op === 'update')).toMatchObject({ status: 'اتصور', id: L2 });
  await expect(rowOf(page, 'فازة سيراميك')).toContainText('اتصور');
});

test('a manual adjustment needs inventory.approve: ops does not get «تسوية كمية»; the admin\'s writes an adjust move', async ({ page }) => {
  await openInventory(page, OPS);
  await rowOf(page, 'سلة كروشيه').getByRole('button', { name: 'إجراءات سلة كروشيه' }).click();
  await expect(page.getByRole('menuitem', { name: 'تفاصيل المنتج' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'تسوية كمية' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'استلام في المخزن' })).toBeVisible();
});

test('the admin\'s adjustment: the difference as an adjust move', async ({ page }) => {
  await openInventory(page);
  await rowOf(page, 'سلة كروشيه').getByRole('button', { name: 'إجراءات سلة كروشيه' }).click();
  await page.getByRole('menuitem', { name: 'تسوية كمية' }).click();
  const m = modal(page, 'تسوية كمية — سلة كروشيه');
  await m.locator('#qty').fill('1');
  await m.locator('#why').click(); await page.getByRole('option', { name: 'ضايع' }).click();
  await m.getByRole('button', { name: 'حفظ التسوية' }).click();
  await expect.poll(() => mock.invWrites.find((w) => w.table === 'inv_moves')).toMatchObject({ lot_id: L1, type: 'adjust', qty: -1, reason: 'ضايع' });
  await expect(page.locator('.toast.show', { hasText: 'اتسجلت تسوية — قلّت 1 قطعة' })).toBeVisible(); // words, not «-1» (the live check, 22 Dec)
});

test('view only (accounts): no receiving, no count, no actions but the details', async ({ page }) => {
  await openInventory(page, ACCOUNTS);
  await expect(page.getByRole('button', { name: 'استلام في المخزن' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'جرد جديد' })).toHaveCount(0);
  await rowOf(page, 'فازة سيراميك').getByRole('button', { name: 'إجراءات فازة سيراميك' }).click();
  await expect(page.getByRole('menuitem')).toHaveCount(1);
  expect(mock.invWrites).toEqual([]);
});

test('a count: its lines carry the server\'s quantity, a counted figure is saved by «حفظ», «مطابقة» shows the difference and its approval writes the adjustment', async ({ page }) => {
  await openInventory(page);
  await page.getByRole('button', { name: 'جرد جديد' }).click();
  const m = modal(page, 'جرد جديد');
  await m.getByRole('button', { name: /ابدأ/ }).click();
  await expect.poll(() => mock.inv.inv_count_lines.length).toBe(2);
  expect(mock.inv.inv_count_lines.find((l) => l.lot_id === L1).system).toBe(2);
  // comments decision 34: the counting is a big popup — nothing is written while the member types
  const pop = page.locator('.modal.cnt-modal'); await expect(pop).toBeVisible();
  const input = pop.locator('tr', { hasText: 'سلة كروشيه' }).locator('input').first();
  await input.fill('5'); await input.press('Tab');
  expect(mock.inv.inv_count_lines.find((l) => l.lot_id === L1).counted).toBeNull();
  await pop.locator('[data-count-save]').click();
  await expect.poll(() => (mock.inv.inv_count_lines.find((l) => l.lot_id === L1) || {}).counted).toBe(5);
  await pop.locator('[data-count-match-btn]').click();
  const rm = modal(page, 'مطابقة الجرد');
  await expect(rm.locator('table tbody tr')).toHaveCount(1); await expect(rm.locator('table tbody tr')).toContainText('سلة كروشيه');
  await rm.locator('[data-count-approve]').click();
  await expect.poll(() => mock.inv.inv_moves.find((x) => x.type === 'adjust')).toMatchObject({ lot_id: L1, qty: 3, ref: 'CNT-1' });
  expect(mock.inv.inv_counts[0].status).toBe('approved');
  await expect(pop).toHaveCount(0);
});

test('the reports tab (decision 6): the pieces and the value now from the lots × their quantity', async ({ page }) => {
  await openInventory(page);
  await page.evaluate(() => { location.hash = 'inventory-reports'; });
  const kpi = (label) => page.locator('#pg-inventory .kpi', { hasText: label });
  await expect(kpi('قطع في المخزن الآن')).toContainText('3'); // 2 + 1
  await expect(kpi('قيمة المخزن')).toContainText('820'); // 260 × 2 + 300 × 1
  await expect(page.locator('#pg-inventory')).toContainText('أعلى 20 قطعة بالتكلفة');
});

// ---------- T5: the orders page writes the hub (plan decision 3) ----------
async function openOrders(page) {
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders .card[data-o="181668"]')).toBeVisible();
  await unfoldAll(page);
}
// decision 48: the orders start closed — open each one the way a member does (its fold button)
async function unfoldAll(page) {
  await expect(page.locator('#orders #list .card').first()).toBeVisible();
  for (const id of await page.locator('#orders #list .card').evaluateAll((cs) => cs.map((c) => c.dataset.o))) {
    const b = page.locator(`#orders .card[data-o="${id}"] [data-tg]`).first();
    if ((await b.getAttribute('aria-label')) === 'فتح') await b.click();
    await expect(page.locator(`#orders .card[data-o="${id}"] [data-tg]`).first()).toHaveAttribute('aria-label', 'طي');
  }
}
test('«تجميع في المخزن» from the orders page writes the consolidation of the picked lines (order_items ids)', async ({ page }) => {
  await openOrders(page);
  await page.locator('#orders .card[data-o="181668"] [data-more="o:181668"]').click();
  await page.locator('#orders #mpop [data-ma="cons"]').click();
  await modal(page, 'تجميع في المخزن — IB-181668').getByRole('button', { name: 'ابدأ التجميع' }).click();
  await expect.poll(() => mock.inv.inv_consolidation_items.map((x) => x.item_id).sort()).toEqual([5001, 5002]);
  expect(mock.inv.inv_consolidations).toHaveLength(1);
  expect(mock.inv.inv_consolidations[0]).toMatchObject({ order_id: 181668, zone: 'T', status: 'open' });
  await expect(page.locator('#orders .card[data-o="181668"] .consbar')).toContainText('0 من 2 وصلوا');
});

test('«وصل المخزن» on a line inside a consolidation: the lot of that line (item_id, order) + its in-move of the line\'s quantity', async ({ page }) => {
  await openOrders(page);
  await page.locator('#orders .card[data-o="181668"] [data-more="o:181668"]').click();
  await page.locator('#orders #mpop [data-ma="cons"]').click();
  await modal(page, 'تجميع في المخزن — IB-181668').getByRole('button', { name: 'ابدأ التجميع' }).click();
  await expect.poll(() => mock.inv.inv_consolidation_items.length).toBe(2);
  await page.locator('#orders select[data-ss="5001"]').selectOption('وصل المخزن');
  const m = modal(page, 'وصل المخزن — فرعي #181669');
  await expect(m.getByRole('radio', { name: /^تجميع أوردر/ })).toHaveAttribute('aria-checked', 'true');
  await expect(m.locator('#loc')).toHaveText('T — تجميع'); // B6: the place is optional, «تجميع أوردر» starts on T
  await m.getByRole('button', { name: 'تأكيد' }).click();
  const lotOf = (item) => mock.inv.inv_lots.find((l) => l.item_id === item);
  await expect.poll(() => lotOf(5001)).toMatchObject({ reason: 'تجميع أوردر', status: 'وصل المخزن', order_id: 181668, name: 'Cushion', loc: 'T' });
  await expect.poll(() => mock.inv.inv_moves.filter((x) => x.lot_id === lotOf(5001).id)).toEqual([expect.objectContaining({ type: 'in', qty: 2 })]);
  await expect.poll(() => mock.patches.find((p) => p.id === 5001)).toMatchObject({ table: 'order_items', status: 'وصل المخزن' });
});

test('«مرتجع للمخزن» on a line: a «مرتجع — بانتظار الفحص» lot with the line and the reason, in the returns place', async ({ page }) => {
  await openOrders(page);
  await page.locator('#orders select[data-ss="5002"]').selectOption('مرتجع للمخزن');
  const m = modal(page, 'مرتجع للمخزن — فرعي #181670');
  await m.locator('#reason').click(); await page.getByRole('option').first().click();
  await m.getByRole('button', { name: 'تسجيل مرتجع للمخزن' }).click();
  const lot = () => mock.inv.inv_lots.find((l) => l.item_id === 5002);
  await expect.poll(lot).toMatchObject({ reason: 'مرتجع', status: 'بانتظار الفحص', order_id: 181668, loc: 'R', ref: '#181670' });
  expect(lot().note).toBeTruthy();
  await expect.poll(() => mock.inv.inv_moves.filter((x) => x.lot_id === lot().id)).toEqual([expect.objectContaining({ type: 'in', qty: 1, reason: 'مرتجع' })]);
  await page.evaluate(() => { location.hash = 'inventory-returns'; });
  await expect(page.locator('#pg-inventory')).toContainText('Macrame Curtain');
});

// ---------- B6 (owner, 11 Nov): the settings live on the settings page «المخزن» ----------
test('B6: no «إعدادات المخزن» tab — its old link opens the settings page «المخزن»; the admin saves the five settings to the row «inventory» (the old keys dropped); a day out of 1–90 is refused', async ({ page }) => {
  mock.settings.push({ section: 'inventory', data: { firstWarehouse: false, photoMax: 14, wooSync: true, zone: 'T — منطقة التجميع' } });
  await openInventory(page);
  await expect(page.locator('#pg-inventory [role=tab]', { hasText: 'إعدادات المخزن' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ مكان' })).toHaveCount(0);
  await page.evaluate(() => { location.hash = 'inventory-settings'; });
  await expect(page).toHaveURL(/#settings-inventory$/);
  const sec = page.locator('#pg-settings [data-inv-settings]');
  await expect(sec.locator('[data-inv-place]')).toHaveText(['Tتجميع', 'Rمرتجعات', 'Pتصوير']);
  const auto = page.getByRole('switch', { name: 'السحب التلقائي' });
  await expect(auto).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('#inv-consolidationAlert')).toHaveValue('5'); await expect(page.locator('#inv-photoMax')).toHaveValue('14'); await expect(page.locator('#inv-returnWait')).toHaveValue('7');
  await expect(sec.getByRole('radio', { name: 'يرجع للمبتكر' })).toHaveAttribute('aria-checked', 'true');
  await expect(sec).not.toContainText('كمية الموقع');
  // a day out of 1–90: refused, nothing saved
  await page.locator('#inv-returnWait').fill('0');
  await page.locator('[data-set-save]').click();
  await expect(page.locator('.toast.show')).toContainText('من 1 لـ 90');
  expect(mock.settings.find((x) => x.section === 'inventory').data.wooSync).toBe(true);
  await page.locator('#inv-returnWait').fill('٣');
  await page.locator('#inv-photoMax').fill('10');
  await auto.click();
  await sec.getByRole('radio', { name: /^يستنى أوردر/ }).click();
  await page.locator('[data-set-save]').click();
  await expect.poll(() => mock.settings.find((x) => x.section === 'inventory').data).toEqual({ firstWarehouse: true, consolidationAlert: 5, photoMax: 10, returnWait: 3, returnDefault: 'يستنى أوردر' });
  await expect(page.locator('[data-set-dirty]')).toBeHidden();
  // the inventory page reads them: the auto-pull hint and the late returns by the new days
  await page.evaluate(() => { location.hash = 'inventory-overview'; });
  await expect.poll(() => page.evaluate(() => window.IBKit.store.invSettings.returnWait)).toBe(3);
});

test('B6: the settings are the admin\'s — ops reads them on the settings page, nothing to change', async ({ page }) => {
  await signIn(page, OPS);
  await page.evaluate(() => { location.hash = 'settings-inventory'; });
  const sec = page.locator('#pg-settings [data-inv-settings]');
  await expect(sec).toContainText('للأدمن بس');
  await expect(page.getByRole('switch', { name: 'السحب التلقائي' })).toBeDisabled();
  await expect(page.locator('#inv-photoMax')).toBeDisabled();
  await expect(sec.getByRole('radio')).toHaveCount(0);
  await expect(sec.locator('[data-inv-return]')).toHaveText('يرجع للمبتكر');
  expect(mock.settings.find((x) => x.section === 'inventory')).toBeUndefined();
});

// ---------- T7: auto-pull (decision 1 b) — built, off ----------
test('auto-pull from «متاح للبيع» is off by default; with «السحب التلقائي» on (the settings page) it reserves the piece for the order (a reserve move) and the lot is «محجوز لأوردر»', async ({ page }) => {
  await openInventory(page);
  const pull = () => page.evaluate(() => window.IBPages.all().inventory.api.autoPull('IBT-AR-0999', 1, '181668'));
  expect(await pull()).toBe(false);
  expect(mock.invWrites).toEqual([]);
  await page.evaluate(() => { location.hash = 'settings-inventory'; });
  await page.getByRole('switch', { name: 'السحب التلقائي' }).click();
  await page.locator('[data-set-save]').click();
  await expect.poll(() => (mock.settings.find((x) => x.section === 'inventory') || {}).data).toMatchObject({ firstWarehouse: true });
  await expect.poll(() => page.evaluate(() => window.IBKit.store.invSettings.firstWarehouse)).toBe(true); // the saved answer reached the page
  expect(await pull()).toBe(true);
  await expect.poll(() => mock.inv.inv_moves.find((x) => x.type === 'reserve')).toMatchObject({ lot_id: L1, qty: 1, ref: 'IB-181668' });
  await expect.poll(() => mock.inv.inv_lots.find((x) => x.id === L1).status).toBe('محجوز لأوردر');
});

// ---------- decision 8 (owner, 4 Nov): receiving from an order ----------
test('«استلام في المخزن» from an order: search the order, its lines with a box each, the ticked lines become lots tied to their order line', async ({ page }) => {
  await openInventory(page);
  await page.getByRole('button', { name: 'استلام في المخزن' }).click();
  const m = modal(page, 'استلام في المخزن');
  await m.locator('#rc-q').fill('181668');
  await expect(m.locator('[data-rc-order]')).toHaveCount(1);
  await m.locator('[data-rc-order="181668"]').click();
  const lines = m.locator('[data-rc-lines] [role=checkbox]');
  await expect(lines).toHaveCount(2);
  await m.getByRole('button', { name: 'استلام', exact: true }).click();
  await expect(m).toContainText('علّم على منتج واحد على الأقل');
  await lines.filter({ hasText: 'Cushion' }).click();
  await m.getByRole('radio', { name: /^متاح للبيع/ }).click();
  await m.getByRole('radio', { name: /^ملك ابتكر/ }).click();
  await m.getByRole('button', { name: 'استلام', exact: true }).click();
  const lot = () => mock.inv.inv_lots.find((l) => l.item_id === 5001);
  await expect.poll(lot).toMatchObject({ reason: 'متاح للبيع', status: 'متاح', order_id: 181668, name: 'Cushion', sku: 'IBTA4040PAHC000013', mode: 'ملك ابتكر', loc: null, cost: 651.3 }); // decision 10: the maker's price — 1002 less the line's 35%
  expect(mock.inv.inv_lots.find((l) => l.item_id === 5002)).toBeUndefined();
  await expect.poll(() => mock.inv.inv_moves.filter((x) => x.lot_id === lot().id)).toEqual([expect.objectContaining({ type: 'in', qty: 2 })]);
  // the line already in the hub is not offered again
  await page.getByRole('button', { name: 'استلام في المخزن' }).click();
  const m2 = modal(page, 'استلام في المخزن');
  await m2.locator('#rc-q').fill('IB-181668');
  await m2.locator('[data-rc-order="181668"]').click();
  await expect(m2.locator('[data-rc-lines] [role=checkbox]', { hasText: 'Cushion' })).toBeDisabled();
  await expect(m2.locator('[data-rc-lines] [role=checkbox]', { hasText: 'Macrame Curtain' })).toBeEnabled();
});

test('the order search matches the customer\'s name too; a word with no order says so', async ({ page }) => {
  await openInventory(page);
  await page.getByRole('button', { name: 'استلام في المخزن' }).click();
  const m = modal(page, 'استلام في المخزن');
  const name = await page.evaluate(() => window.IBOrders.data().orders.find((o) => o.id === '181668').name);
  await m.locator('#rc-q').fill(name.slice(0, 3));
  await expect(m.locator('[data-rc-order="181668"]')).toBeVisible();
  await m.locator('#rc-q').fill('zzzz-مفيش');
  await expect(m).toContainText('مفيش أوردر بالرقم أو الاسم ده');
});

test('receiving an order\'s line as «تجميع أوردر» opens the order\'s consolidation (its lines not shipped), the line counts as arrived, «بتتجمع» shows it', async ({ page }) => {
  await openInventory(page);
  await page.getByRole('button', { name: 'استلام في المخزن' }).click();
  const m = modal(page, 'استلام في المخزن');
  await m.locator('#rc-q').fill('181668');
  await m.locator('[data-rc-order="181668"]').click();
  await m.locator('[data-rc-lines] [role=checkbox]', { hasText: 'Cushion' }).click();
  await m.getByRole('radio', { name: /^تجميع أوردر/ }).click();
  await m.getByRole('button', { name: 'استلام', exact: true }).click();
  await expect.poll(() => mock.inv.inv_consolidation_items.map((x) => x.item_id).sort()).toEqual([5001, 5002]);
  expect(mock.inv.inv_consolidations).toEqual([expect.objectContaining({ order_id: 181668, zone: 'T', status: 'open' })]);
  await page.locator('#pg-inventory [role=tab]', { hasText: 'نظرة عامة' }).click(); // decision 58: the cards are on «نظرة عامة»
  await expect(page.locator('#pg-inventory .kpi, #pg-inventory [data-details]', { hasText: 'بتتجمع' }).first()).toContainText('1');
  await page.evaluate(() => { location.hash = 'inventory-consolidate'; });
  await expect(page.locator('#pg-inventory')).toContainText('1 من 2');
  // the owner 13 Nov: an order's consolidation card has no filter, sort or columns
  await expect(page.locator('#pg-inventory section.cons')).toHaveCount(1);
  await expect(page.locator('#pg-inventory section.cons [data-fm-btn], #pg-inventory section.cons [data-sm-btn], #pg-inventory section.cons [data-cols]')).toHaveCount(0);
  // the second line received later joins the same consolidation (no second one)
  await page.getByRole('button', { name: 'استلام في المخزن' }).click();
  const m2 = modal(page, 'استلام في المخزن');
  await m2.locator('#rc-q').fill('181668');
  await m2.locator('[data-rc-order="181668"]').click();
  await m2.locator('[data-rc-lines] [role=checkbox]', { hasText: 'Macrame Curtain' }).click();
  await m2.getByRole('radio', { name: /^تجميع أوردر/ }).click();
  await m2.getByRole('button', { name: 'استلام', exact: true }).click();
  await expect.poll(() => mock.inv.inv_lots.filter((l) => l.order_id === 181668).length).toBe(2);
  expect(mock.inv.inv_consolidations).toHaveLength(1);
  await expect(page.locator('#pg-inventory')).toContainText('2 من 2');
  await expect.poll(() => mock.inv.inv_lots.filter((l) => l.order_id === 181668).map((l) => l.status)).toEqual(['جاهز يطلع كامل', 'جاهز يطلع كامل']); // the last line made the order ready
});

// ---------- decision 9 (owner, 4 Nov): the gathered order goes «قيد الشحن» → its pieces leave the hub ----------
test('a gathered order saved as «قيد الشحن» on the orders page: its pieces leave the hub (out moves), the consolidation closes, the lines are «تم الشحن للعميل»', async ({ page }) => {
  await openInventory(page);
  await page.getByRole('button', { name: 'استلام في المخزن' }).click();
  const m = modal(page, 'استلام في المخزن');
  await m.locator('#rc-q').fill('181668');
  await m.locator('[data-rc-order="181668"]').click();
  await m.getByRole('button', { name: 'اختار الكل' }).click();
  await m.getByRole('radio', { name: /^تجميع أوردر/ }).click();
  await m.getByRole('button', { name: 'استلام', exact: true }).click();
  await expect.poll(() => mock.inv.inv_consolidations.length).toBe(1);
  await expect.poll(() => mock.inv.inv_moves.filter((x) => x.type === 'in' && mock.inv.inv_lots.some((l) => l.id === x.lot_id && l.order_id === 181668)).length).toBe(2);
  await page.evaluate(() => { location.hash = 'orders'; });
  await page.locator('#orders select[data-st="181668"]').selectOption('قيد الشحن');
  const outs = () => mock.inv.inv_moves.filter((x) => x.type === 'out' && x.ref === 'IB-181668');
  await expect.poll(() => outs().map((x) => x.qty).sort()).toEqual([1, 2]); // Cushion × 2, Macrame Curtain × 1
  await expect.poll(() => mock.inv.inv_consolidations[0].status).toBe('shipped');
  await expect.poll(() => mock.patches.filter((p) => p.table === 'order_items' && p.status === 'تم الشحن للعميل').map((p) => p.id).sort()).toEqual([5001, 5002]);
  await page.evaluate(() => { location.hash = 'inventory-consolidate'; });
  await expect(page.locator('#pg-inventory')).not.toContainText('IB-181668');
});

test('an order not gathered in the hub going «قيد الشحن» writes nothing to the hub', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'orders'; });
  await page.locator('#orders select[data-st="181668"]').selectOption('قيد الشحن');
  await expect.poll(() => mock.patches.find((p) => p.table === 'orders')).toBeTruthy();
  expect(mock.invWrites).toEqual([]);
});

// ---------- decision 10 (d): «اسحب من المخزن» with the team's confirmation ----------
test('a line whose SKU is «متاح للبيع» in the hub shows «في المخزن»; «اسحب من المخزن» asks, then reserves the piece for the order and the line is «مخزن ابتكر»', async ({ page }) => {
  const LH = 'b7000000-0000-4000-8000-000000000009';
  mock.inv.inv_lots.push({ id: LH, reason: 'متاح للبيع', status: 'متاح', sku: 'IBTA4040PAHC000013', name: 'Cushion', vendor_id: V1, order_id: null, item_id: null, ref: null, loc: 'A', mode: 'ملك ابتكر', cost: 650, condition: null, condition_note: null, note: null, product_id: null, since: '2026-11-01', closed_at: null, created_by: null, created_at: '2026-11-01T10:00:00Z' });
  mock.inv.inv_moves.push({ id: 99, lot_id: LH, type: 'in', qty: 3, label: 'دخول — للبيع', reason: 'متاح للبيع', ref: null, note: null, by: null, at: '2026-11-01T10:00:00Z' });
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'orders'; });
  await unfoldAll(page);
  const row = (n) => page.locator('#orders .row', { has: page.locator(`[data-ss="${n}"]`) });
  await expect(row(5001).locator('[data-hub-has]').first()).toBeVisible();
  await expect(row(5002).locator('[data-hub-has]')).toHaveCount(0);
  await page.locator('#orders [data-more="s:5002"]').first().click();
  await expect(page.locator('#orders #mpop [data-ma="pull"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('#orders [data-more="s:5001"]').first().click();
  await page.locator('#orders #mpop [data-ma="pull"]').click();
  const m = modal(page, 'اسحب من المخزن — IB-181668');
  await expect(m).toContainText('متاح 3');
  await m.getByRole('button', { name: 'اسحب من المخزن' }).click();
  await expect.poll(() => mock.inv.inv_moves.find((x) => x.type === 'reserve' && x.lot_id === LH)).toMatchObject({ qty: 2, ref: 'IB-181668' });
  await expect.poll(() => mock.patches.find((p) => p.table === 'order_items' && p.id === 5001 && p.pulled !== undefined)).toMatchObject({ pulled: true });
  await expect(row(5001).locator('.vchip.pull').first()).toContainText('مخزن ابتكر');
});

// phase 13 decision 58: «نظرة عامة» (the five cards + by reason) then «سجل المخزون» (filters + table), then the other tabs
test('decision 58: the inventory opens on «نظرة عامة» with the cards; «سجل المخزون» holds the filters and the table', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item[data-page="inventory"]').click();
  const pg = page.locator('#pg-inventory');
  await expect(pg.locator('[role=tab]')).toHaveText(['نظرة عامة', 'سجل المخزون', 'تجميع أوردرات', 'المرتجعات', 'حركات المخزن', 'الجرد', 'التقارير']);
  await expect(page).toHaveURL(/#inventory-overview$/);
  await expect(pg.locator('.kpi[aria-label="متاح للبيع"]')).toBeVisible();
  await expect(pg).toContainText('المخزن حسب السبب');
  await expect(pg.locator('[data-inv-toolbar]')).toHaveCount(0);
  await expect(pg.locator('[data-tq-btn]')).toHaveCount(0); // the owner 13 Nov: no «بحث» on the tables of «نظرة عامة»
  await pg.locator('[data-inv-open-now]').click();
  // the owner 13 Nov: «فلتر» and «ترتيب» in the head of «سجل المخزون» next to «بحث»; the «فلاتر المخزن» card is gone
  const log = pg.locator('section.own-filter', { hasText: 'سجل المخزون' });
  await expect(log.locator('.sec-h [data-tq-btn]')).toBeVisible();
  await expect(log.locator('.sec-h [data-fm-btn]')).toBeVisible();
  await expect(log.locator('.sec-h [data-inv-sort]')).toBeVisible();
  await expect(pg).not.toContainText('فلاتر المخزن');
  await log.locator('[data-tq-btn]').click();
  await expect(log.locator('[data-tq-row] input[type=search]')).toHaveAttribute('aria-label', 'بحث في المخزن'); // the page's own search moved in
  await expect(pg.locator('.kpi')).toHaveCount(0);
  await expect(pg).toContainText('سلة كروشيه');
});

test('owner batch 14 Nov decision 10: in an open count — ⋮ changes a lot\'s place, «شيل من المخزن» needs a reason (an out move; the line counts what is left so the approval adds nothing)', async ({ page }) => {
  await openInventory(page);
  await page.getByRole('button', { name: 'جرد جديد' }).click();
  await modal(page, 'جرد جديد').getByRole('button', { name: /ابدأ/ }).click();
  await expect.poll(() => mock.inv.inv_count_lines.length).toBe(2);
  const pop = page.locator('.modal.cnt-modal'); await expect(pop).toBeVisible(); // comments decision 34: the count's popup
  const row = pop.locator('tr', { hasText: 'سلة كروشيه' });
  // the place
  await row.getByRole('button', { name: 'إجراءات سلة كروشيه' }).click();
  await page.getByRole('menuitem', { name: 'تعديل المكان' }).click();
  const pm = modal(page, 'مكان سلة كروشيه');
  await pm.locator('#loc').click(); await page.getByRole('option', { name: 'R — مرتجعات' }).click();
  await pm.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect.poll(() => (mock.inv.inv_lots.find((l) => l.id === L1) || {}).loc).toBe('R');
  // the removal: no reason → refused; a reason → an out move with it
  await row.getByRole('button', { name: 'إجراءات سلة كروشيه' }).click();
  await page.getByRole('menuitem', { name: 'شيل من المخزن' }).click();
  const rm = modal(page, 'شيل من المخزن — سلة كروشيه');
  await rm.locator('#qty').fill('1');
  await rm.getByRole('button', { name: 'شيل من المخزن', exact: true }).click();
  await expect(rm).toContainText('اختار السبب');
  await rm.getByRole('radio', { name: 'حصلها تلف من الشحن' }).click();
  await rm.getByRole('button', { name: 'شيل من المخزن', exact: true }).click();
  await expect.poll(() => mock.inv.inv_moves.find((m) => m.lot_id === L1 && m.type === 'out' && m.reason === 'حصلها تلف من الشحن')).toMatchObject({ qty: 1 });
  await expect.poll(() => (mock.inv.inv_count_lines.find((l) => l.lot_id === L1) || {}).note).toMatch(/^اتشال 1 — حصلها تلف من الشحن/);
  await expect(row.locator('input')).toHaveValue('1'); // what is left (2 − 1): the approval compares with the quantity now
  // the approval: the removed line adds no second adjustment
  await pop.locator('[data-count-match-btn]').click();
  await modal(page, 'مطابقة الجرد').locator('[data-count-approve]').click();
  await expect.poll(() => (mock.inv.inv_counts[0] || {}).status).toBe('approved');
  expect(mock.inv.inv_moves.filter((m) => m.lot_id === L1 && m.type === 'adjust')).toEqual([]);
});

// hub-adjust (Safwat 19 Dec — «اعدل الكمية فى المخزن حتي لو محجوز و يعرفني انه ده محجوز لانهي اوردر و اقدر افك الحجز»)
const L9 = 'b7000000-0000-4000-8000-000000000009';
const heldSeed = () => ({ invLots: [{ id: L9, reason: 'متاح للبيع', status: 'محجوز لأوردر', sku: 'IBTK60120BSHR000011', name: 'سجادة مستطيلة', vendor_id: V1, loc: 'R', cost: 0, mode: 'أمانة' }],
  invMoves: [{ lot_id: L9, type: 'in', qty: 1, label: 'دخول — للبيع', reason: 'متاح للبيع' }, { lot_id: L9, type: 'reserve', qty: 1, label: 'حجز لأوردر', reason: 'متاح للبيع', ref: 'IB-184295', note: 'سحب تلقائي · سطر #5003' }] }); // 5003: a line of the mock's orders
async function heldPage(page) { // the held piece joins the default seed (the beforeEach mock) before the page reads it
  const sd = heldSeed(); const base = mock.inv.inv_lots[0]; const at = mock.inv.inv_moves[0].at;
  sd.invLots.forEach((x) => mock.inv.inv_lots.push(Object.assign({}, base, { product_id: null, ref: null, closed_at: null }, x)));
  sd.invMoves.forEach((x, i) => mock.inv.inv_moves.push(Object.assign({ id: 900 + i, label: null, reason: null, ref: null, note: null, by: mock.inv.inv_moves[0].by, at }, x)));
  await openInventory(page);
}
test('hub-adjust decision 1: «تسوية كمية» on a held piece names the order, takes 0, and after «فك الحجز واحفظ» releases it and adjusts', async ({ page }) => {
  await heldPage(page);
  await rowOf(page, 'سجادة مستطيلة').getByRole('button', { name: 'إجراءات سجادة مستطيلة' }).click();
  await page.getByRole('menuitem', { name: 'تسوية كمية' }).click();
  const m = modal(page, 'تسوية كمية — سجادة مستطيلة');
  await expect(m).toContainText('محجوز 1 لأوردر IB-184295');
  await m.locator('#qty').fill('0');
  await m.locator('#why').click(); await page.getByRole('option', { name: 'خطأ تسجيل' }).click();
  await m.getByRole('button', { name: 'حفظ التسوية' }).click();
  await expect(m.locator('.err-msg')).toHaveCount(0);
  const ask = modal(page, 'الكمية أقل من المحجوز'); await expect(ask).toContainText('IB-184295');
  await ask.getByRole('button', { name: 'فك الحجز واحفظ' }).click();
  await expect.poll(() => mock.invWrites.filter((w) => w.table === 'inv_moves').map((w) => [w.type, w.qty])).toEqual([['release', 1], ['adjust', -1]]);
  expect(mock.invWrites.find((w) => w.table === 'inv_moves' && w.type === 'release')).toMatchObject({ lot_id: L9, ref: 'IB-184295', note: 'سحب تلقائي · سطر #5003' });
  // its order's line goes back to waiting for the maker's notice
  await expect.poll(() => mock.patches.find((p) => p.table === 'order_items' && p.id === 5003 && p.pulled !== undefined)).toMatchObject({ pulled: false });
  await expect.poll(() => (mock.invWrites.find((w) => w.table === 'inv_lots' && w.op === 'update') || {}).status).toBe('متاح');
});
test('hub-adjust decision 2: «فك الحجز — IB-…» in ⋮ releases the hold and keeps the piece in the hub', async ({ page }) => {
  await heldPage(page);
  await rowOf(page, 'سجادة مستطيلة').getByRole('button', { name: 'إجراءات سجادة مستطيلة' }).click();
  await page.getByRole('menuitem', { name: 'فك الحجز — IB-184295' }).click();
  const ask = modal(page, 'فك الحجز — IB-184295'); await expect(ask).toContainText('ترجع «متاح للبيع»');
  await ask.getByRole('button', { name: 'فك الحجز' }).click();
  await expect.poll(() => mock.invWrites.filter((w) => w.table === 'inv_moves').map((w) => w.type)).toEqual(['release']);
  await expect.poll(() => mock.patches.find((p) => p.table === 'order_items' && p.id === 5003 && p.pulled !== undefined)).toMatchObject({ pulled: false });
});
// count-add-piece (Safwat 22 Dec — «اضيف للمخزن حاجة دخلت المخزن و نسيت ادخلها تبقي من ضمن الجرد — اضافة قطعة»;
// docs/superpowers/plans/2026-12-22-count-add-piece.md). He chose: the found piece enters with the count's approval only (1), a short
// form with the site's products (2), «إلغاء الجرد» (3); and the count holds the pieces of its zone now (5).
const FOUND = 'اتلقت في الجرد';
const histRow = (page, id) => page.locator('#pg-inventory table.mini-table tbody tr', { hasText: id });
async function startCount(page, zone) {
  await page.getByRole('button', { name: 'جرد جديد' }).first().click();
  const m = modal(page, 'جرد جديد');
  if (zone) { await m.locator('#zone').click(); await page.getByRole('option', { name: zone }).click(); }
  await m.getByRole('button', { name: /ابدأ/ }).click();
  const pop = page.locator('.modal.cnt-modal'); await expect(pop).toBeVisible(); return pop;
}
test('count-add-piece decision 5: the count holds its zone — «التصوير P» takes the piece in P only, and «جرد جديد» says how many before it starts', async ({ page }) => {
  await openInventory(page);
  await page.getByRole('button', { name: 'جرد جديد' }).first().click();
  const m = modal(page, 'جرد جديد');
  await expect(m.locator('[data-count-scope]')).toContainText('هيدخل الجرد 2 منتج (3 قطعة)');
  await m.locator('#zone').click(); await page.getByRole('option', { name: 'التصوير P' }).click();
  await expect(m.locator('[data-count-scope]')).toContainText('هيدخل الجرد 1 منتج (1 قطعة)');
  await m.getByRole('button', { name: /ابدأ/ }).click();
  await expect.poll(() => mock.inv.inv_count_lines.map((l) => l.lot_id)).toEqual([L2]);
  expect(mock.inv.inv_counts[0].zone).toBe('التصوير P');
});
test('count-add-piece decision 5: a piece that entered the zone after the count started joins it (its quantity now, nothing counted)', async ({ page }) => {
  await openInventory(page);
  const pop = await startCount(page);
  await expect.poll(() => mock.inv.inv_count_lines.length).toBe(2);
  await pop.locator('[data-count-cancel]').click(); await expect(pop).toHaveCount(0);
  // another member receives a piece (a lot + its in-move) while the count is open
  const L3 = 'b7000000-0000-4000-8000-000000000003';
  mock.inv.inv_lots.push(Object.assign({}, mock.inv.inv_lots[0], { id: L3, sku: 'IBT-AR-1001', name: 'طبق خوص', loc: 'R', created_at: new Date().toISOString() }));
  mock.inv.inv_moves.push({ id: 990, lot_id: L3, type: 'in', qty: 4, label: 'دخول — للبيع', reason: 'متاح للبيع', ref: null, note: null, by: mock.inv.inv_moves[0].by, at: new Date().toISOString() });
  await page.evaluate(() => window.IBInventory.load());
  await page.locator('#pg-inventory [role=tab]', { hasText: 'سجل المخزون' }).click();
  await page.locator('#pg-inventory [role=tab]', { hasText: 'الجرد' }).click();
  await expect(page.locator('.toast.show', { hasText: 'دخل الجرد 1 منتج' })).toBeVisible();
  await expect.poll(() => mock.inv.inv_count_lines.find((l) => l.lot_id === L3)).toMatchObject({ system: 4, counted: null });
  expect(mock.inv.inv_count_lines).toHaveLength(3);
  await page.locator('[data-count-open]').click();
  await expect(page.locator('.modal.cnt-modal tr', { hasText: 'طبق خوص' })).toBeVisible();
});
test('count-add-piece decisions 1 and 2: «إضافة قطعة» — the site\'s product by a part of its SKU, a lot with no move and a line «اتلقت في الجرد» (in the system 0); the approval brings it in once', async ({ page }) => {
  await openInventory(page);
  const pop = await startCount(page);
  await pop.locator('[data-count-add]').click();
  const m = modal(page, 'إضافة قطعة للجرد');
  await m.locator('#cnt-fq').fill('PAHC');
  const hit = m.locator('[data-cnt-hit="IBTA4040PAHC000013"]'); await expect(hit).toContainText('Cushion'); await expect(hit).toContainText('Art Craft');
  await expect(m.locator('[data-cnt-hit="IBTOLDTRAY01"]')).toHaveCount(0); // a trashed product is not offered
  await hit.click();
  await expect(m.locator('[data-cnt-picked="IBTA4040PAHC000013"]')).toBeVisible();
  await m.locator('[data-cnt-repick]').click(); // «غيّر»: back to the search, what was typed kept
  await expect(m.locator('#cnt-fq')).toHaveValue('PAHC'); await m.locator('[data-cnt-hit="IBTA4040PAHC000013"]').click();
  await m.locator('#qty').fill('2');
  await m.getByRole('button', { name: 'ضيفها للجرد' }).click();
  await expect(m).toHaveCount(0);
  const lot = () => mock.inv.inv_lots.find((l) => l.note === FOUND);
  await expect.poll(() => (lot() || {}).sku).toBe('IBTA4040PAHC000013');
  expect(lot()).toMatchObject({ name: 'Cushion', vendor_id: V1, reason: 'متاح للبيع', status: 'متاح', ref: 'CNT-01', mode: 'أمانة' });
  expect(mock.inv.inv_moves.filter((x) => x.lot_id === lot().id)).toEqual([]); // not in the hub before the approval
  await expect.poll(() => mock.inv.inv_count_lines.find((l) => l.lot_id === (lot() || {}).id)).toMatchObject({ system: 0, counted: 2, note: FOUND });
  // the count shows it as found: in the system 0, the difference + 2
  const row = pop.locator('tr', { hasText: 'Cushion' });
  await expect(row).toContainText('اتلقت في الجرد'); await expect(row.locator('[data-cnt-diff]')).toContainText('+ 2');
  // the live check (22 Dec): the piece just added is the first row and lit a moment; the progress counts it once — as a piece found,
  // not a «فرق» too («مطابقة» says «فيها فرق 0»)
  await expect(pop.locator('table.cnt-table tbody tr').first()).toContainText('Cushion'); await expect(row).toHaveClass(/cnt-new/);
  await expect(pop.locator('[data-count-done]')).toContainText('0 فروق لحد دلوقتي · 1 قطعة لقيتها');
  // «مطابقة»: the found pieces as a list of their own, then the approval — one «تسوية جرد» move of + 2 with the line's note
  await pop.locator('[data-count-match-btn]').click();
  const rm = modal(page, 'مطابقة الجرد');
  await expect(rm.locator('[data-count-match-found]')).toContainText('Cushion');
  await expect(rm.locator('[data-count-match]')).toContainText('+ 2 قطعة · القطع اللي لقيتها ملهاش قيمة في السيستم'); // not a bare «0.00 ج.م»
  await rm.locator('[data-count-approve]').click();
  await expect.poll(() => mock.inv.inv_moves.filter((x) => x.lot_id === lot().id).map((x) => [x.type, x.qty, x.label, x.note])).toEqual([['adjust', 2, 'تسوية جرد', FOUND]]);
  expect(mock.inv.inv_counts[0].status).toBe('approved');
  await expect(page.locator('.toast.show', { hasText: 'ودخلت المخزن 2 قطعة لقيتها' })).toBeVisible(); // the pieces, not their lines (the live check)
  // decision 9: in «جرد سابق» its «صافي الفرق» is «—» — the piece found has no value in the system (was «0.00 ج»)
  await expect(histRow(page, 'CNT-01').locator('td[data-l="أصناف فيها فرق"]')).toHaveText('1'); await expect(histRow(page, 'CNT-01').locator('td[data-l="صافي الفرق"]')).toHaveText('—');
  // now it is in the hub: the stock record lists it with its two pieces — its «المرجع» the count, as text (not a link to the orders)
  await page.locator('#pg-inventory [role=tab]', { hasText: 'سجل المخزون' }).click();
  await expect(rowOf(page, 'Cushion')).toBeVisible();
  await expect(rowOf(page, 'Cushion')).toContainText('CNT-01'); await expect(rowOf(page, 'Cushion').locator('a', { hasText: 'CNT-01' })).toHaveCount(0);
});
test('count-add-piece (the live checks, 22 Dec): in a long count scrolled down, the piece just added is the first row, lit, on the screen and below the table\'s sticky head — not under it', async ({ page }) => {
  for (let i = 0; i < 24; i++) {
    const id = 'b7100000-0000-4000-8000-' + String(i).padStart(12, '0');
    mock.inv.inv_lots.push(Object.assign({}, mock.inv.inv_lots[0], { id, sku: 'IBT-LONG-' + i, name: 'صنف طويل ' + i, loc: 'R', created_at: new Date().toISOString() }));
    mock.inv.inv_moves.push({ id: 2000 + i, lot_id: id, type: 'in', qty: 1, label: 'دخول — للبيع', reason: 'متاح للبيع', ref: null, note: null, by: mock.inv.inv_moves[0].by, at: new Date().toISOString() });
  }
  await openInventory(page);
  const pop = await startCount(page);
  await expect(pop.locator('input.cnt-in')).toHaveCount(26);
  await pop.locator('input.cnt-in').last().scrollIntoViewIfNeeded(); // counting down the list
  await pop.locator('[data-count-add]').click();
  const m = modal(page, 'إضافة قطعة للجرد');
  await m.locator('[data-cnt-manual]').click();
  await m.locator('#name').fill('كوستر خشب'); await m.locator('#sku').fill('IBT-NEW-0002');
  await m.locator('#vendor').click(); await page.getByRole('option', { name: 'Art Craft' }).click();
  await m.getByRole('button', { name: 'ضيفها للجرد' }).click();
  const first = pop.locator('table.cnt-table tbody tr').first();
  await expect(first).toContainText('كوستر خشب'); await expect(first).toHaveClass(/cnt-new/);
  await expect.poll(() => first.evaluate((tr) => { const head = tr.closest('table').querySelector('thead th').getBoundingClientRect(); const r = tr.getBoundingClientRect(); return r.top >= head.bottom - 1 && r.bottom <= innerHeight; })).toBe(true); // the sticky <th>, where the head is on the screen
});
test('count-add-piece decision 2: a product already in the count says so — «روح لسطره» opens its line; one typed by hand (not on the site) joins too, and «شيل القطعة من الجرد» takes it out', async ({ page }) => {
  await openInventory(page);
  const pop = await startCount(page);
  await pop.locator('[data-count-add]').click();
  let m = modal(page, 'إضافة قطعة للجرد');
  await m.locator('[data-cnt-manual]').click();
  await m.locator('#sku').fill('IBT-AR-0999');
  await expect(m.locator('[data-cnt-dup]')).toContainText('سلة كروشيه'); // the hub's own piece — its real number is typed on its line
  await m.locator('[data-cnt-goline]').click();
  await expect(m).toHaveCount(0);
  await expect(pop.locator('[data-count-q]')).toHaveValue('IBT-AR-0999');
  await expect(pop.locator('input.cnt-in')).toHaveCount(1); await expect(pop.locator('input.cnt-in')).toBeFocused();
  // typed by hand: the name, the SKU, the maker
  await pop.locator('[data-count-add]').click();
  m = modal(page, 'إضافة قطعة للجرد');
  await m.locator('[data-cnt-manual]').click();
  await m.locator('#name').fill('كوستر خشب'); await m.locator('#sku').fill('IBT-NEW-0001');
  await m.locator('#vendor').click(); await page.getByRole('option', { name: 'Art Craft' }).click();
  await m.getByRole('radio', { name: /^تصوير/ }).click();
  await m.getByRole('button', { name: 'ضيفها للجرد' }).click();
  const lot = () => mock.inv.inv_lots.find((l) => l.sku === 'IBT-NEW-0001');
  await expect.poll(() => (lot() || {}).status).toBe('مستني تصوير');
  await expect.poll(() => mock.inv.inv_count_lines.find((l) => l.lot_id === lot().id)).toMatchObject({ system: 0, counted: 1 });
  await pop.locator('[data-count-q]').fill('');
  const row = pop.locator('tr', { hasText: 'كوستر خشب' }); await expect(row).toContainText('اتلقت في الجرد');
  // taken out before the approval: counted 0, its lot closed, the line gone from the count
  await row.getByRole('button', { name: 'إجراءات كوستر خشب' }).click();
  await page.getByRole('menuitem', { name: 'شيل القطعة من الجرد' }).click();
  await modal(page, 'من الجرد؟').getByRole('button', { name: 'شيلها من الجرد' }).click();
  await expect.poll(() => mock.inv.inv_count_lines.find((l) => l.lot_id === lot().id)).toMatchObject({ counted: 0, note: 'اتشالت من الجرد' });
  await expect.poll(() => lot().closed_at).not.toBeNull();
  await expect(pop.locator('tr', { hasText: 'كوستر خشب' })).toHaveCount(0);
  expect(mock.inv.inv_moves.filter((x) => x.lot_id === lot().id)).toEqual([]);
  // the note alone never hides a line from the approver (the push security review): «اتشالت من الجرد» on a line that still counts
  // something — its lot open — stays on the count, since the approval would apply it
  const L4 = 'b7000000-0000-4000-8000-000000000004';
  mock.inv.inv_lots.push(Object.assign({}, mock.inv.inv_lots[0], { id: L4, sku: 'IBT-AR-1004', name: 'سطر متلعب فيه', note: 'اتلقت في الجرد', closed_at: null, created_at: new Date().toISOString() }));
  mock.inv.inv_count_lines.push({ count_id: mock.inv.inv_counts[0].id, lot_id: L4, system: 0, counted: 4, note: 'اتشالت من الجرد' });
  await pop.locator('[data-count-cancel]').click(); await expect(pop).toHaveCount(0);
  await page.evaluate(() => window.IBInventory.load()); await page.locator('[data-count-open]').click();
  await expect(page.locator('.modal.cnt-modal tr', { hasText: 'سطر متلعب فيه' })).toBeVisible();
});
test('count-add-piece decision 3: «إلغاء الجرد» closes it as cancelled — the hub as it is, the pieces found in it never enter (their lots closed), and a new count can start', async ({ page }) => {
  await openInventory(page);
  const pop = await startCount(page);
  await pop.locator('[data-count-add]').click();
  const m = modal(page, 'إضافة قطعة للجرد');
  await m.locator('#cnt-fq').fill('Macrame Cur'); await m.locator('[data-cnt-hit="IBTAMCTOWM200X10014"]').click();
  await m.getByRole('button', { name: 'ضيفها للجرد' }).click();
  const lot = () => mock.inv.inv_lots.find((l) => l.note === FOUND);
  await expect.poll(() => mock.inv.inv_count_lines.filter((l) => l.note === FOUND)).toHaveLength(1);
  await pop.locator('[data-count-cancel]').click(); await expect(pop).toHaveCount(0);
  const pg = page.locator('#pg-inventory');
  await pg.locator('[data-count-drop]').click();
  const ask = modal(page, 'إلغاء الجرد CNT-01؟'); await expect(ask).toContainText('القطع اللي لقيتها فيه (1) مش هتدخل المخزن');
  await ask.getByRole('button', { name: 'إلغاء الجرد' }).click();
  await expect.poll(() => mock.inv.inv_counts[0].status).toBe('cancelled');
  await expect.poll(() => lot().closed_at).not.toBeNull();
  expect(mock.inv.inv_moves.filter((x) => x.type === 'adjust')).toEqual([]);
  await expect(pg).toContainText('مفيش جرد شغال');
  // decision 8 (Safwat 23 Dec): it is in «جرد سابق» — today, who cancelled it (the server's stamp), «—» for the difference, a grey «اتلغى»
  expect(mock.inv.inv_counts[0].cancelled_by).toBe(USERS.find((u) => u.email === ADMIN).id);
  const row = histRow(page, 'CNT-01');
  await expect(row.locator('td[data-l="التاريخ"]')).toHaveText(await page.evaluate((d) => window.IBKit.dshort(d), cairoDay()));
  await expect(row.locator('td[data-l="بواسطة"]')).toHaveText('صفوت كمال');
  await expect(row.locator('td[data-l="أصناف فيها فرق"]')).toHaveText('—'); await expect(row.locator('td[data-l="صافي الفرق"]')).toHaveText('—');
  await expect(row.locator('td[data-l="الحالة"] .tg-neutral')).toHaveText('اتلغى');
  await startCount(page); // a new count starts
  await expect.poll(() => mock.inv.inv_counts.filter((c) => c.status === 'open')).toHaveLength(1);
});
// count-add-piece decision 8 (Safwat 23 Dec — «خلي الجرد الملغي يظهر في جرد سابق»; he chose who cancelled it and when, and «—» for the
// difference): the cancelled counts are listed with the approved ones, newest first; a count cancelled before 0292 with no log row has
// no date and no name; and before 0292 is applied (no such columns) the hub still loads.
const closedCounts = (before0292) => { const admin = USERS.find((u) => u.email === ADMIN).id; const ops = USERS.find((u) => u.email === OPS).id;
  // before 0292 the rows have no such columns at all (the mock answers every column it holds, whatever the select names)
  const row = (x) => { const r = { note: null, started_by: admin, approved_by: null, approved_at: null, paused_at: null, paused_by: null, cancelled_at: null, cancelled_by: null, ...x };
    if (before0292) { delete r.cancelled_at; delete r.cancelled_by; } return r; };
  mock.inv.inv_counts.push(row({ id: 4, zone: 'كل المخزن', status: 'cancelled', started_at: cairoStamp(-9) }),
    row({ id: 5, zone: 'كل المخزن', status: 'approved', started_at: cairoStamp(-6), approved_by: admin, approved_at: cairoStamp(-5) }),
    row({ id: 6, zone: 'التصوير P', status: 'cancelled', started_at: cairoStamp(-4), cancelled_at: cairoStamp(-2), cancelled_by: ops }));
  mock.inv.inv_count_lines.push({ count_id: 5, lot_id: L1, system: 2, counted: 1, note: null }); };
async function historyOf(page) {
  await page.locator('#pg-inventory [role=tab]', { hasText: 'الجرد' }).click();
  await expect(page.locator('#pg-inventory')).toContainText('جرد سابق');
  return page.locator('#pg-inventory table.mini-table tbody tr');
}
test('count-add-piece decision 8: «جرد سابق» lists the cancelled counts with the approved ones, newest first — the day it was cancelled, who cancelled it, «—» for the difference and a grey «اتلغى»', async ({ page }) => {
  closedCounts();
  await openInventory(page);
  const rows = await historyOf(page);
  await expect(rows.locator('td[data-l="رقم الجرد"]')).toHaveText(['CNT-06', 'CNT-05', 'CNT-04']);
  const dshort = (n) => page.evaluate((d) => window.IBKit.dshort(d), cairoDay(n));
  const c6 = histRow(page, 'CNT-06');
  await expect(c6.locator('td[data-l="التاريخ"]')).toHaveText(await dshort(-2)); // the day it was cancelled, not the day it started
  await expect(c6.locator('td[data-l="بواسطة"]')).toHaveText(USERS.find((u) => u.email === OPS).name);
  await expect(c6.locator('td[data-l="أصناف فيها فرق"]')).toHaveText('—'); await expect(c6.locator('td[data-l="صافي الفرق"]')).toHaveText('—');
  await expect(c6.locator('td[data-l="الحالة"] .tg-neutral')).toHaveText('اتلغى');
  const c5 = histRow(page, 'CNT-05'); // the approved one as it was
  await expect(c5.locator('td[data-l="التاريخ"]')).toHaveText(await dshort(-5)); await expect(c5.locator('td[data-l="بواسطة"]')).toHaveText('صفوت كمال');
  await expect(c5.locator('td[data-l="أصناف فيها فرق"]')).toHaveText('1'); await expect(c5.locator('td[data-l="صافي الفرق"]')).toContainText('260');
  await expect(c5.locator('td[data-l="الحالة"] .tg-success')).toHaveText('اتعتمد');
  const c4 = histRow(page, 'CNT-04'); // cancelled before 0292, no log row: no date, no name
  await expect(c4.locator('td[data-l="التاريخ"]')).toHaveText('—'); await expect(c4.locator('td[data-l="بواسطة"]')).toHaveText('—');
  await expect(c4.locator('td[data-l="الحالة"]')).toHaveText('اتلغى');
});
test('count-add-piece decision 8: before 0292 is applied (no cancelled_at / cancelled_by columns) the hub loads and a cancelled count shows without a date or a name', async ({ page }) => {
  closedCounts(true); mock.noCountCancel = true;
  await openInventory(page);
  const rows = await historyOf(page);
  await expect(rows.locator('td[data-l="رقم الجرد"]')).toHaveText(['CNT-06', 'CNT-05', 'CNT-04']);
  await expect(histRow(page, 'CNT-06').locator('td[data-l="التاريخ"]')).toHaveText('—'); await expect(histRow(page, 'CNT-06').locator('td[data-l="بواسطة"]')).toHaveText('—');
  await expect(histRow(page, 'CNT-06').locator('td[data-l="الحالة"]')).toHaveText('اتلغى');
  await expect(histRow(page, 'CNT-05').locator('td[data-l="الحالة"]')).toHaveText('اتعتمد');
});
// count-add-piece decision 9 (Safwat 23 Dec — «خلي صافي الفرق يكتب «—» زي مطابقة»): an approved count whose difference is only pieces with
// no value in the system (a piece found in the count) shows «—» for «صافي الفرق», not «0.00 ج»; with a priced difference too, the value is
// the priced lines' (a hint says the rest has none); a clean count stays «0.00 ج»
test('count-add-piece decision 9: «صافي الفرق» in «جرد سابق» is «—» when the lines that differ have no value in the system — a priced part is its value with a hint, a clean count «0.00 ج»', async ({ page }) => {
  const admin = USERS.find((u) => u.email === ADMIN).id; const L5 = 'b7000000-0000-4000-8000-000000000005'; const L6 = 'b7000000-0000-4000-8000-000000000006';
  const found = (id, sku, ref) => Object.assign({}, mock.inv.inv_lots[0], { id, sku, name: 'قطعة اتلقت ' + ref, ref, cost: 0, note: FOUND, closed_at: null, created_at: new Date().toISOString() });
  mock.inv.inv_lots.push(found(L5, 'IBT-AR-1005', 'CNT-07'), found(L6, 'IBT-AR-1006', 'CNT-08'));
  mock.inv.inv_moves.push({ id: 905, lot_id: L5, type: 'adjust', qty: 1, label: 'تسوية جرد', reason: 'جرد CNT-07', ref: 'CNT-07', note: FOUND, by: admin, at: new Date().toISOString() },
    { id: 906, lot_id: L6, type: 'adjust', qty: 1, label: 'تسوية جرد', reason: 'جرد CNT-08', ref: 'CNT-08', note: FOUND, by: admin, at: new Date().toISOString() });
  const approved = (id, day) => ({ id, zone: 'كل المخزن', status: 'approved', note: null, started_by: admin, started_at: cairoStamp(day - 1), approved_by: admin, approved_at: cairoStamp(day), paused_at: null, paused_by: null, cancelled_at: null, cancelled_by: null });
  mock.inv.inv_counts.push(approved(7, -3), approved(8, -2), approved(9, -1));
  mock.inv.inv_count_lines.push({ count_id: 7, lot_id: L5, system: 0, counted: 1, note: FOUND }, // only a piece found: no value in the system
    { count_id: 8, lot_id: L1, system: 2, counted: 1, note: null }, { count_id: 8, lot_id: L6, system: 0, counted: 1, note: FOUND }, // − 1 × 260 and a found piece
    { count_id: 9, lot_id: L1, system: 2, counted: 2, note: null }); // a clean count
  await openInventory(page);
  const rows = await historyOf(page);
  await expect(rows.locator('td[data-l="رقم الجرد"]')).toHaveText(['CNT-09', 'CNT-08', 'CNT-07']);
  const net = (id) => histRow(page, id).locator('td[data-l="صافي الفرق"]');
  await expect(histRow(page, 'CNT-07').locator('td[data-l="أصناف فيها فرق"]')).toHaveText('1');
  await expect(net('CNT-07')).toHaveText('—'); // not «0.00 ج»
  await expect(net('CNT-07').locator('[data-net-unpriced]')).toHaveAttribute('title', 'الأصناف اللي فيها فرق ملهاش قيمة في السيستم');
  await expect(histRow(page, 'CNT-08').locator('td[data-l="أصناف فيها فرق"]')).toHaveText('2');
  await expect(net('CNT-08')).toContainText('260'); await expect(net('CNT-08')).not.toHaveText('—'); // the priced line's value, as «مطابقة» shows it
  await expect(net('CNT-08').locator('[data-net-unpriced="1"]')).toHaveAttribute('title', 'من غير قيمة الأصناف اللي ملهاش قيمة في السيستم');
  await expect(histRow(page, 'CNT-09').locator('td[data-l="أصناف فيها فرق"]')).toHaveText('0');
  await expect(net('CNT-09')).toHaveText(await page.evaluate(() => window.IBKit.money(0) + ' ج')); await expect(net('CNT-09').locator('[data-net-unpriced]')).toHaveCount(0);
});
