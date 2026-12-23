import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 19 Dec — product stock, stage 1 (docs/superpowers/plans/2026-12-19-product-stock.md, 0271): the products column says where
// the ready pieces are — «عندنا» (the hub's «متاح للبيع» lots by owner, less what orders hold), «عند المبتكر» (the maker's ready pieces
// the team typed) or «بالطلب» — a Variable product counts its variations' SKUs, the filter takes the same words, and the product page
// has «الجاهز فعلًا» with the maker's ready pieces written through product_stock_set. Nothing is sent to the site.
const ADMIN = 'admin.dev@ibtekr.local'; const ACCOUNTS = 'accounts.dev@ibtekr.local';
const CUSHION = 'IBTA4040PAHC000013'; const CURTAIN = 'IBTAMCTOWM200X10014'; const FEATHERS = 'IBTB0CSW6RFTM'; const MIRROR = 'IBTK20035BBLM000003214';
const L1 = '10000000-0000-4000-8000-0000000000a1'; const L2 = '10000000-0000-4000-8000-0000000000a2'; const L3 = '10000000-0000-4000-8000-0000000000a3';
const L4 = '10000000-0000-4000-8000-0000000000a4';
const seed = () => ({
  invLots: [
    { id: L1, reason: 'متاح للبيع', status: 'متاح', sku: CUSHION, name: 'Cushion', mode: 'ملك ابتكر' },
    { id: L2, reason: 'متاح للبيع', status: 'متاح', sku: CUSHION, name: 'Cushion', mode: 'أمانة' },
    { id: L3, reason: 'متاح للبيع', status: 'متاح', sku: CURTAIN + '-BK-40', name: 'Macrame Curtain', mode: 'أمانة' }, // a variation's SKU
    { id: L4, reason: 'تصوير', status: 'متاح', sku: MIRROR, name: 'Boho mirror', mode: 'أمانة' }], // a photo piece: not stock
  invMoves: [{ lot_id: L1, type: 'in', qty: 3 }, { lot_id: L1, type: 'reserve', qty: 1 }, { lot_id: L2, type: 'in', qty: 2 },
    { lot_id: L3, type: 'in', qty: 1 }, { lot_id: L4, type: 'in', qty: 1 }],
  productStock: [{ sku: FEATHERS, maker_ready: 5 }],
});
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, seed());
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});
async function openProducts(page, email = ADMIN) {
  await page.goto('/');
  await page.fill('#lg-id', email);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="products"]').click();
  await page.locator('#pg-products [role=tab]', { hasText: 'سجل المنتجات' }).click(); // the page opens on «نظرة عامة»
  await expect(page.locator('#pg-products .pr-table')).toBeVisible();
}
const rowOf = (page, name) => page.locator('#pg-products .pr-table tbody tr').filter({ has: page.locator('b', { hasText: new RegExp('^' + name + '$') }) });

test('the column: «عندنا» by owner with what orders hold, a Variable product with its variations, «عند المبتكر», «بالطلب»; the filter takes the same words', async ({ page }) => {
  await openProducts(page);
  const cell = (name) => rowOf(page, name).locator('[data-pstock]');
  await expect(cell('Cushion')).toHaveAttribute('data-pstock', 'hub');
  await expect(cell('Cushion')).toContainText('عندنا · 4'); // 3 − 1 held (mine) + 2 (trust)
  await expect(cell('Cushion')).toContainText('أمانة 2 · ملك ابتكر 2');
  await expect(cell('Cushion')).toContainText('محجوز لأوردرات 1');
  await expect(cell('Macrame Curtain')).toContainText('عندنا · 1'); // the variation's piece counts on its product
  await expect(cell('Macrame Feathers')).toHaveAttribute('data-pstock', 'maker');
  await expect(cell('Macrame Feathers')).toContainText('عند المبتكر · 5');
  await expect(cell('Boho mirror')).toHaveAttribute('data-pstock', 'demand'); // the photo piece is not stock
  await expect(cell('Boho mirror')).toContainText('بالطلب');
  // the filter
  const rows = page.locator('#pg-products .pr-table tbody tr');
  const fbtn = page.locator('#pg-products [data-fm-btn="products"]'); const fm = page.locator('[data-fm-menu="products"]');
  await fbtn.click();
  await fm.locator('[data-fm-tab="stock"]').click();
  // decision 14 (Safwat 21 Dec): «عندنا» by owner — «أمانة» (Cushion and the curtain's variation) · «ملك ابتكر» (Cushion alone)
  await expect(fm.locator('[data-fm-key="stock"] [role=menuitemcheckbox]')).toHaveText(['عندنا — أمانة', 'عندنا — ملك ابتكر', 'عند المبتكر', 'بالطلب', 'محجوز لأوردرات', 'نفد على الموقع']);
  await fm.locator('[data-fm="stock:عندنا — أمانة"]').click();
  await fm.locator('[data-fm-apply]').dispatchEvent('click');
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'مسح الفلاتر' }).click();
  await fbtn.click(); await fm.locator('[data-fm-tab="stock"]').click();
  await fm.locator('[data-fm="stock:عندنا — ملك ابتكر"]').click();
  await fm.locator('[data-fm-apply]').dispatchEvent('click');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Cushion');
  await page.getByRole('button', { name: 'مسح الفلاتر' }).click();
  await fbtn.click(); await fm.locator('[data-fm-tab="stock"]').click();
  await fm.locator('[data-fm="stock:عند المبتكر"]').click();
  await fm.locator('[data-fm-apply]').dispatchEvent('click');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Macrame Feathers');
});

test('the product page: «الجاهز فعلًا» shows the hub by owner, held and the maker; the maker\'s ready pieces are saved on the product\'s SKU; no input without products.edit', async ({ page }) => {
  await openProducts(page);
  await page.locator('[data-pedit="9004"]').click();
  await expect(page.locator('#pg-products [data-pe-sum="real"]')).toContainText('بالطلب');
  await page.getByRole('tab', { name: 'السعر والمخزون' }).click();
  const card = page.locator('#pg-products [data-real-stock]');
  await expect(card).toHaveAttribute('data-real-stock', 'demand');
  // decision 20: one «المخزون» card — «الجاهز فعلًا» first, then «الموقع بياخد المخزون منين؟» (the site's own fields in «بإيدي» only)
  const stock = page.locator('#pg-products [data-stock-card]');
  await expect(stock.locator('.sec-h h2')).toHaveText('المخزون');
  await expect(stock.locator('.pe-sec-h')).toHaveText(['الجاهز فعلًا', 'الموقع بياخد المخزون منين؟']);
  await expect(page.locator('#pg-products .sec-h h2', { hasText: 'المخزون على الموقع' })).toHaveCount(0);
  await expect(page.locator('#e-dem')).toHaveCount(1);
  await page.locator('#e-mk').fill('3');
  await page.locator('[data-mk-save]').click();
  await expect.poll(() => mock.stockSets).toEqual([{ skus: [MIRROR], maker: 3 }]);
  await expect(card).toHaveAttribute('data-real-stock', 'maker');
  await expect(page.locator('[data-rs-maker] b')).toHaveText('3');
  await expect(page.locator('#pg-products [data-pe-sum="real"]')).toContainText('عند المبتكر · 3');
  await expect(page.locator('.unsaved')).toHaveCount(0); // our own figure: not an unsaved edit of the site product
  // the Cushion: the four boxes
  await page.goto('/#products-edit-9001-price');
  await expect(page.locator('[data-rs-mine] b')).toHaveText('2');
  await expect(page.locator('[data-rs-trust] b')).toHaveText('2');
  await expect(page.locator('[data-rs-held] b')).toHaveText('1');
  await expect(page.locator('[data-rs-maker] b')).toHaveText('0');
});

test('a member without products.edit sees the figures and no maker field', async ({ page }) => {
  await openProducts(page, ACCOUNTS);
  await page.goto('/#products-edit-9002-price');
  await expect(page.locator('#pg-products [data-real-stock]')).toHaveAttribute('data-real-stock', 'hub');
  await expect(page.locator('#e-mk')).toHaveCount(0);
});

// Stage 2 (0273): the site takes the stock from the ready pieces per product — on after a confirm (the figure is the server's:
// product_stock_sync_set, then woo-sync stock_push for those SKUs), «لما يخلص» = back to on-demand or «نفد»; off puts the site back.
// Decision 20 (Safwat 21 Dec — «كارت واحد باختيار»): the switch is «الموقع بياخد المخزون منين؟» — «من الجاهز فعلًا — تلقائي» or «بإيدي
// على الموقع», and the site's own fields show in «بإيدي» only. A Variable product has the maker's ready pieces per variation.
test('decision 20: «الموقع بياخد المخزون منين؟» on a Simple product — «تلقائي» after a confirm (the push for its SKU), «لما يخلص», the site fields in «بإيدي» only', async ({ page }) => {
  await openProducts(page);
  await page.goto('/#products-edit-9004-price');
  const box = page.locator('#pg-products [data-site-sync]');
  await expect(box).toHaveAttribute('data-site-sync', 'off');
  const auto = box.getByRole('radio', { name: /من الجاهز فعلًا/ }); const manual = box.getByRole('radio', { name: /بإيدي على الموقع/ });
  await expect(manual).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#e-dem')).toHaveCount(1);
  // the site holds a piece nobody has (the mirror's piece is a photo piece — not stock)
  await expect(box.locator('[data-stock-gap]')).toHaveText('الموقع بيقول 1 قطعة، ومفيش قطع جاهزة عندنا ولا عند المبتكر.');
  await auto.click();
  await page.locator('.modal').getByRole('button', { name: 'شغّل' }).click();
  await expect.poll(() => mock.stockSync).toEqual([{ product: 9004, items: [{ sku: MIRROR, variation_id: null }], sync: true, when: 'demand' }]);
  await expect.poll(() => mock.stockPushes).toEqual([{ skus: [MIRROR] }]);
  await expect(box).toHaveAttribute('data-site-sync', 'on');
  await expect(auto).toHaveAttribute('aria-checked', 'true');
  await expect(box).toContainText('على الموقع');
  await expect(page.locator('#e-dem')).toHaveCount(0); // the site's own stock fields are not there while it takes the ready pieces
  await expect(box.locator('[data-stock-gap]')).toHaveCount(0);
  await expect(page.locator('#pg-products [data-pe-sum="stock"]')).toContainText('تلقائي');
  await box.locator('[data-when="out"]').click();
  await expect.poll(() => mock.stockSync.at(-1)).toEqual({ product: 9004, items: [{ sku: MIRROR, variation_id: null }], sync: true, when: 'out' });
  await expect(box.locator('[data-when="out"]')).toHaveAttribute('aria-pressed', 'true');
  await manual.click(); // back to «بإيدي»: no confirm (decision 11 — the site gets back what it had)
  await expect.poll(() => mock.stockSync.at(-1).sync).toBe(false);
  await expect(box).toHaveAttribute('data-site-sync', 'off');
  await expect(page.locator('#e-dem')).toHaveCount(1);
  await expect(page.locator('#pg-products [data-pe-sum="stock"]')).not.toContainText('تلقائي');
});

test('decision 20: a site that says something else than the ready pieces — the line and «خلّيه تلقائي»; a figure typed by hand before is never saved over the auto one', async ({ page }) => {
  await openProducts(page);
  await page.goto('/#products-edit-9001-price');
  const box = page.locator('#pg-products [data-site-sync]');
  await expect(box.locator('[data-stock-gap]')).toHaveText('الموقع بيقول 8 قطعة، والجاهز فعلًا 4 قطعة.');
  await page.locator('#e-stk').fill('9'); // the site's figure typed, not saved
  await expect(page.locator('#pg-products .unsaved')).toBeVisible();
  await box.locator('[data-stock-auto]').click();
  const ok = page.locator('.modal', { hasText: 'الموقع ياخد المخزون من الجاهز فعلًا؟' });
  await expect(ok).toContainText('4 قطعة جاهزة');
  await ok.getByRole('button', { name: 'شغّل' }).click();
  await expect.poll(() => mock.stockSync).toEqual([{ product: 9001, items: [{ sku: CUSHION, variation_id: null }], sync: true, when: 'demand' }]);
  await expect(box).toHaveAttribute('data-site-sync', 'on');
  await expect(page.locator('#pg-products .unsaved')).toHaveCount(0); // the typed figure went with the switch
  // a price saved now carries no stock field
  const writes = (mock.productWrites || []).length;
  await page.locator('#e-sale').fill('1150');
  await page.locator('[data-psave]').click();
  await expect.poll(() => (mock.productWrites || []).length).toBe(writes + 1);
  const w = mock.productWrites.at(-1);
  expect(w).toMatchObject({ action: 'product_save', id: 9001, fields: { sale_price: '1150' } });
  expect(Object.keys(w.fields).filter((k) => /stock|backorders/.test(k))).toEqual([]);
});

test('decision 20: opened straight from a link, the figures come by themselves; a read that fails says so — «جرّب تاني» — and the site fields wait', async ({ page }) => {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  mock.stockListFail = true;
  await page.goto('/#products-edit-9001-price'); // not through the records: the mirror comes first, the figures after it
  await expect(page.locator('#pg-products [data-stock-ready]')).toContainText('مقدرناش نحمّل المخزون');
  await expect(page.locator('#pg-products [data-site-sync]')).toHaveAttribute('data-site-sync', 'wait');
  await expect(page.locator('#e-dem')).toHaveCount(0); // never the site's own fields before we know where it takes the stock from
  mock.stockListFail = false;
  await page.locator('#pg-products [data-stock-retry]').click();
  await expect(page.locator('[data-rs-mine] b')).toHaveText('2');
  await expect(page.locator('#pg-products [data-site-sync]')).toHaveAttribute('data-site-sync', 'off');
  await expect(page.locator('#e-dem')).toHaveCount(1);
});

test('stage 2: a Variable product — the maker\'s ready pieces per variation, the switch with each variation\'s id', async ({ page }) => {
  await openProducts(page);
  await page.goto('/#products-edit-9002-price');
  const vars = page.locator('#pg-products [data-mk-vars]');
  await expect(vars).toContainText(CURTAIN + '-R');
  // decision 20: in «بإيدي» the variation whose site figure is not the ready pieces, and the way to its own site fields
  const gap = page.locator('#pg-products [data-stock-gap]');
  await expect(gap).toContainText('تركيبة الموقع فيها بيقول غير الجاهز فعلًا:');
  await expect(gap).toContainText('Red: الموقع بيقول 2 قطعة، ومفيش قطع جاهزة عندنا ولا عند المبتكر.');
  await expect(page.locator('#pg-products [data-stock-vars]')).toHaveText('افتح «المتغيرات»');
  await page.locator('#e-mkv0').fill('4');
  await vars.locator('[data-mk-save]').click();
  await expect.poll(() => mock.stockSets).toEqual([{ skus: [CURTAIN + '-R'], maker: 4 }]);
  // decision 17: after the maker's pieces are saved on a product not on the site yet, the page asks «يسمع على الموقع؟» — yes = the switch
  // for every variation, with «لما يخلص»
  const ask = page.locator('.modal', { hasText: 'المخزون ده يسمع على الموقع؟' });
  await expect(ask).toBeVisible();
  await ask.getByRole('radio', { name: /أيوه/ }).click();
  await ask.getByRole('button', { name: 'تمام' }).click();
  await expect.poll(() => mock.stockSync).toEqual([{ product: 9002, items: [{ sku: CURTAIN + '-R', variation_id: 9901 }], sync: true, when: 'demand' }]);
  await expect(page.locator('#pg-products [data-site-sync]')).toHaveAttribute('data-site-sync', 'on');
  await expect(gap).toHaveCount(0);
  await page.getByRole('tab', { name: 'المتغيرات' }).click();
  await expect(page.locator('#pg-products [data-vv-synced]')).toHaveCount(1); // the variation's stock is set from «الجاهز فعلًا»
});

// Safwat 21 Dec (decisions 14–18): the stock cards on «التقارير» open the records filtered; a SKU with its size glued on (no «-») counts on its
// product; «المخزون» sort by the real ready pieces; «تعديل المخزون» asks where the stock is — into the hub (أمانة / ملك) or at the maker
test('the stock cards (reports tab) open the filtered records; a glued size SKU counts; the sort is by the real ready pieces', async ({ page }) => {
  mock.inv.inv_lots.push({ ...mock.inv.inv_lots[0], id: '10000000-0000-4000-8000-0000000000a5', sku: CURTAIN + 'S', name: 'Macrame Curtain', mode: 'ملك ابتكر' });
  mock.inv.inv_moves.push({ ...mock.inv.inv_moves[0], id: 95, lot_id: '10000000-0000-4000-8000-0000000000a5', type: 'in', qty: 2 });
  await openProducts(page);
  const cell = (name) => rowOf(page, name).locator('[data-pstock]');
  await expect(cell('Macrame Curtain')).toContainText('عندنا · 3'); // 1 (…-BK-40) + 2 (…S, no «-»)
  await expect(page.locator('#pg-products [data-pstock-card]')).toHaveCount(0); // Safwat: no short reports on «سجل المنتجات»
  await page.locator('#pg-products [role=tab]', { hasText: 'التقارير' }).first().click();
  const cards = page.locator('#pg-products [data-pstock-card]');
  await expect(cards).toHaveCount(4);
  await expect(page.locator('#pg-products [data-pstock-card="عندنا — ملك ابتكر"]')).toContainText('2');
  await expect(page.locator('#pg-products [data-pstock-card="عند المبتكر"]')).toContainText('1');
  const rows = page.locator('#pg-products .pr-table tbody tr');
  await page.locator('#pg-products [data-pstock-card="عند المبتكر"]').click(); // opens «سجل المنتجات» filtered
  await expect(rows).toHaveCount(1); await expect(rows.first()).toContainText('Macrame Feathers');
  await page.locator('#pg-products').getByRole('button', { name: 'مسح الفلاتر' }).first().click();
  await expect(rows.first()).not.toContainText('Macrame Feathers');
  // the sort: the most ready pieces first (Feathers 5 · Cushion 4 · Curtain 3), the made-to-order after
  await page.locator('#pg-products [data-sm-btn="products"]').click();
  await page.locator('[role=menu], .dropdown, .menu').getByText('المخزون: الأكتر الأول', { exact: true }).first().click();
  await expect(rows.nth(0)).toContainText('Macrame Feathers'); await expect(rows.nth(1)).toContainText('Cushion'); await expect(rows.nth(2)).toContainText('Macrame Curtain');
});

test('«تعديل المخزون»: «عندنا في المخزن» receives «متاح للبيع» pieces by owner; «عند المبتكر» writes the maker\'s ready pieces; «على الموقع بإيدك» is the old way', async ({ page }) => {
  await openProducts(page);
  await rowOf(page, 'Boho mirror').locator('[role=checkbox]').click();
  await page.locator('.bulk-bar').getByRole('button', { name: 'تعديل المخزون' }).click();
  const m = page.locator('.modal');
  await expect(m.getByRole('radio', { name: /عندنا في المخزن/ })).toHaveAttribute('aria-checked', 'true');
  await m.getByRole('radio', { name: /ملك ابتكر/ }).click();
  await m.locator('#bq0').fill('3');
  const lots0 = mock.inv.inv_lots.length;
  await m.getByRole('button', { name: 'سجّل في المخزن' }).click();
  await expect(m).toHaveCount(0);
  await expect.poll(() => mock.inv.inv_lots.length).toBe(lots0 + 1);
  const lot = mock.inv.inv_lots.at(-1);
  expect(lot).toMatchObject({ reason: 'متاح للبيع', status: 'متاح', sku: MIRROR, mode: 'ملك ابتكر' });
  expect(mock.inv.inv_moves.filter((x) => x.lot_id === lot.id && x.type === 'in').map((x) => x.qty)).toEqual([3]);
  await expect(rowOf(page, 'Boho mirror').locator('[data-pstock]')).toContainText('عندنا · 3');
  // «عند المبتكر»
  await rowOf(page, 'Boho mirror').locator('[role=checkbox]').click();
  await page.locator('.bulk-bar').getByRole('button', { name: 'تعديل المخزون' }).click();
  await m.getByRole('radio', { name: /^عند المبتكر/ }).click();
  await m.locator('#bq0').fill('7');
  await m.getByRole('button', { name: 'احفظ', exact: true }).click();
  await expect(m).toHaveCount(0);
  await expect(rowOf(page, 'Boho mirror').locator('[data-pstock]')).toContainText('عند المبتكر · 7');
});

// Safwat 21 Dec (decision 19 — «ليه مقدرش اعدل الكمية من هنا»): «عندنا» on the product page is typed like the maker's pieces — more =
// pieces received «متاح للبيع» by the owner asked, fewer = an «out» move with a reason from the pieces not held, the chosen owner first
test('the product page: «عندنا» is typed — more receives pieces into the hub by owner, fewer takes them out with a reason', async ({ page }) => {
  await openProducts(page);
  await page.goto('/#products-edit-9004-price');
  await expect(page.locator('#e-hub')).toHaveValue('0');
  await page.locator('#e-hub').fill('2');
  await page.locator('[data-mk-save]').click();
  const m = page.locator('.modal', { hasText: 'تعديل «عندنا» في المخزن' });
  await expect(m.locator('[data-hub-lines]')).toContainText('0 ← 2');
  await m.getByRole('radio', { name: /ملك ابتكر/ }).click();
  await m.getByRole('button', { name: 'سجّل في المخزن' }).click();
  await expect.poll(() => mock.inv.inv_lots.filter((l) => l.sku === MIRROR && l.reason === 'متاح للبيع').map((l) => l.mode)).toEqual(['ملك ابتكر']);
  const lot = mock.inv.inv_lots.find((l) => l.sku === MIRROR && l.reason === 'متاح للبيع');
  expect(lot).toMatchObject({ name: 'Boho mirror', vendor_id: mock.products.find((p) => p.id === 9004).vendor_id }); // the mirror's name and maker
  await expect.poll(() => mock.inv.inv_moves.filter((x) => x.lot_id === lot.id).map((x) => [x.type, x.qty])).toEqual([['in', 2]]);
  const ask = page.locator('.modal', { hasText: 'المخزون ده يسمع على الموقع؟' }); // then «يسمع على الموقع؟» — no
  await expect(ask).toBeVisible(); await ask.getByRole('button', { name: 'إلغاء' }).click();
  // the Cushion: 4 with us (2 ملك · 2 أمانة, 1 of the ملك held) → 3: one piece out of the أمانة, with its reason
  await page.goto('/#products-edit-9001-price');
  await expect(page.locator('#e-hub')).toHaveValue('4');
  await page.locator('#e-hub').fill('3');
  await page.locator('[data-mk-save]').click();
  const m2 = page.locator('.modal', { hasText: 'تعديل «عندنا» في المخزن' });
  await m2.getByRole('button', { name: 'سجّل في المخزن' }).click();
  await expect(m2.locator('.err-msg')).toContainText('اختار السبب');
  await m2.getByRole('radio', { name: 'حصلها تلف من التخزين' }).click();
  await m2.getByRole('button', { name: 'سجّل في المخزن' }).click();
  await expect.poll(() => mock.inv.inv_moves.filter((x) => x.type === 'out').map((x) => [x.lot_id, x.qty, x.reason])).toEqual([[L2, 1, 'حصلها تلف من التخزين']]);
});
