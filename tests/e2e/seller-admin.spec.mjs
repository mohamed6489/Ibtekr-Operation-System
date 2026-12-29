import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «البائع الذكي» task 3 (docs/superpowers/plans/2026-12-26-smart-seller.md): the seller's page in the side menu under «تخيّل» — on / off on
// the store (with a confirm), the welcome and its other words saved through seller_settings_set (only what differs from the defaults), the
// visitor's states, the occasions, and each published product's line: «محتاج مراجعة» first, edited in a popup, Instinct's file imported
// with a report before anything is written. A member who sees the products reads it. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async () => { test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function openSeller(page, email = ADMIN, opts = {}, hash = 'seller', more) {
  page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, opts); if (more) more(mock);
  await page.goto('/'); await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((x) => { location.hash = x; }, hash);
  await expect(page.locator('#pg-seller h1, #pg-seller .page-head').first()).toBeVisible();
}
const pg = (page) => page.locator('#pg-seller');
// «الكلام» — the tab every word the seller says lives in after 0326 (the greetings, the offers, the occasions, the states' words)
async function openWords(page) {
  await pg(page).locator('[role="tab"]', { hasText: 'الكلام' }).first().click();
  await expect(pg(page).locator('[data-sel-words-card="greetings"]')).toBeVisible();
}

test('the menu: «البائع الذكي» right under «تخيّل»', async ({ page }) => {
  await openSeller(page);
  const pages = await page.locator('nav [data-page]').evaluateAll((l) => l.map((e) => e.getAttribute('data-page')));
  expect(pages.indexOf('seller')).toBe(pages.indexOf('imagine') + 1);
});

test('on / off: turning it on asks first and writes on: true; the first greeting changed is written alone, its English with it', async ({ page }) => {
  await openSeller(page);
  await expect(pg(page).locator('[data-sel-script]')).toHaveText('<script src="https://operation-system.ibtekr.club/smart-seller.js" data-no-minify="1" defer></' + 'script>');
  await pg(page).locator('label[for="sel-on"], #sel-on').first().click();
  await page.getByRole('button', { name: 'شغّله' }).click();
  await expect.poll(() => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').length).toBe(1);
  let set = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set');
  expect(set.at(-1).p).toEqual({ on: true }); await expect(pg(page).locator('#sel-on')).toBeChecked();
  // 0326 §5a: the greeting is a list in «الكلام» — the old single box (#sel-w-ar) is gone
  await openWords(page);
  await page.fill('#sel-g-ar-0', 'أهلاً بيك في ابتكر — كل قطعة بضمان.');
  await expect(pg(page).locator('[data-sel-dirty]')).toHaveText('فيه تغييرات لسه ماتحفظتش');
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect(pg(page).locator('[data-sel-dirty]')).toHaveText('كل حاجة محفوظة');
  set = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set');
  const p = set.at(-1).p;
  // §5b: the English comes from the translation at save time, never typed here
  expect(p.greetings[0].ar).toBe('أهلاً بيك في ابتكر — كل قطعة بضمان.');
  expect(p.greetings[0].en).toContain('أهلاً بيك في ابتكر');
  expect(p.welcome).toBeUndefined(); // the older single box is not written any more
  expect(p.on).toBe(true); // the row goes whole (the function writes it whole): the words' save keeps «التشغيل» as it was saved
  expect(mock.seller.translate || []).toHaveLength(1); // one call, the words that changed
});

test('the states: one turned off and its pause changed → states holds only that', async ({ page }) => {
  await openSeller(page, ADMIN, {}, 'seller-states');
  const cart = pg(page).locator('[data-sel-state="cart"]');
  await expect(pg(page).locator('[data-sel-state]')).toHaveCount(12);
  await expect(cart).toHaveCount(1); await cart.getByRole('switch').click(); await expect(cart.getByRole('switch')).not.toBeChecked();
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect.poll(() => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').length).toBe(1);
  expect(mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').at(-1).p.states).toEqual({ cart: { on: false } });
});

test('the occasions live in «الكلام»: the fixed ones with one press, a new one by its day, and the same day again is refused', async ({ page }) => {
  await openSeller(page);
  await openWords(page);
  const occ = pg(page).locator('[data-sel-words-card="occasions"]');
  await pg(page).locator('[data-sel-occ-fixed]').click();
  await expect(occ.locator('table tbody tr')).toHaveCount(3);
  // pressed again: they are already there — nothing is doubled
  await pg(page).locator('[data-sel-occ-fixed]').click();
  await expect(occ.locator('table tbody tr')).toHaveCount(3);
  // a new occasion by its day: «من» and «لحد» fill ±3 days by themselves (§1-8)
  // Ramadan moves: «السنة دي بس», so its days are kept with the year
  const once = async () => { await page.locator('.modal #kind').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'السنة دي بس' }).first().click(); };
  await pg(page).locator('[data-sel-occ-add]').click();
  await page.fill('#name', 'رمضان'); await once();
  await page.fill('#onDate', '2027-02-08'); await page.locator('#onDate').press('Tab'); // the date field answers on change
  // on the screen, in the system's date shape (يوم/شهر/سنة here) — not only in the form's state
  await expect(page.locator('#from')).toHaveValue('05/02/2027');
  await expect(page.locator('#to')).toHaveValue('11/02/2027');
  await page.fill('#ar', 'رمضان كريم — هدية بإيد مصرية للمّة.');
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  await expect(occ.locator('table tbody tr')).toHaveCount(4);
  expect(mock.seller.calls.filter((c) => c.fn === 'seller_settings_set')).toHaveLength(0); // the form fills the draft — nothing written yet
  // §1-6: two rows never share a day — the draft's rows count, the fixed ones not saved yet among them
  await pg(page).locator('[data-sel-occ-add]').click();
  await page.fill('#name', 'رمضان تاني'); await once();
  await page.fill('#onDate', '2027-02-08'); await page.locator('#onDate').press('Tab');
  await page.fill('#ar', 'كلام تاني');
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  await expect(page.locator('.modal')).toContainText('المناسبة دي موجودة تحت — عدّلها من ⋮');
  await page.keyboard.press('Escape');
  await expect(occ.locator('table tbody tr')).toHaveCount(4);
  // and they are written with the words' save, the four together, once
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect.poll(() => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').length).toBe(1);
  expect(mock.seller.cfg.occasions.map((o) => o.from)).toEqual(['01-01', '02-14', '03-14', '2027-02-05']);
  expect(mock.seller.cfg.occasions.at(-1).to).toBe('2027-02-11');
  expect(mock.seller.cfg.occasions.every((o) => o.en)).toBe(true); // their English from the translation at the save
});

test('a member who sees the products but does not edit «تخيّل» reads it: no switch to press, no save', async ({ page }) => {
  await openSeller(page, OPS);
  await expect(pg(page)).toContainText('بتشوف الصفحة بس');
  await expect(pg(page).locator('#sel-on')).toBeDisabled();
  await expect(pg(page).locator('[data-sel-save-btn]')).toHaveCount(0);
});

test('the products\' lines: the one whose data changed first («محتاج مراجعة»), reviewed in its popup and saved with the fingerprint now', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerLines: [{ product_id: 9001, ar: 'كلام قديم عن مقاس تاني', en: 'Old words', source: 'instinct', basis: '0000000000000000' }] }, 'seller-lines');
  await expect(pg(page).getByRole('tab', { name: /محتاج مراجعة/, selected: true })).toBeVisible();
  await expect(pg(page).locator('table tbody tr')).toHaveCount(1);
  await pg(page).locator('[data-sel-line="9001"]').click();
  await expect(page.locator('.modal')).toContainText('اتغيّرت');
  await page.fill('#ar', 'مخدة قطن بيج ٥٠ في ٥٠ سم. وتقدر تعاينها قبل ما تستلمها.');
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.seller.rows.get(9001) && mock.seller.rows.get(9001).source).toBe('manual');
  expect(mock.seller.rows.get(9001).basis).toMatch(/^[0-9a-f]{16}$/);
  await expect(pg(page).getByRole('tab', { name: /كله/, selected: true })).toBeVisible(); // nothing left to review
});

test('Instinct\'s file: a report first (to save · not ours · refused), then the lines written as «instinct»; a member\'s own line stays', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerLines: [{ product_id: 9002, ar: 'كلام الفريق', source: 'manual', basis: null }] }, 'seller-lines');
  await expect(pg(page).locator('[data-sel-import-btn]')).toBeVisible();
  const file = { 9001: { ar: 'مخدة قطن ناعمة. وتقدر تعاينها قبل ما تستلمها.', en: 'A soft cotton cushion.' }, 9002: { ar: 'كلام إنستينكت', en: '' }, 999999: { ar: 'مش عندنا' }, 9003: { ar: '<b>لا</b>' } };
  const chooser = page.waitForEvent('filechooser'); await pg(page).locator('[data-sel-import-btn]').click();
  await (await chooser).setFiles({ name: 'seller-lines.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  const rep = page.locator('[data-sel-import]');
  await expect(rep).toContainText('في الملف'); await expect(page.locator('.modal')).toContainText('مكتوب بإيد الفريق');
  await page.locator('[data-sel-import-go]').click();
  await expect.poll(() => mock.seller.rows.get(9001) && mock.seller.rows.get(9001).source).toBe('instinct');
  expect(mock.seller.rows.get(9002).ar).toBe('كلام الفريق');
  const put = mock.seller.calls.find((c) => c.fn === 'seller_lines_put'); expect(put.p_over).toBe(false); expect(put.p_rows.map((r) => r.id).sort()).toEqual([9001, 9002]);
});


test('«مشاكل الكتالوج»: Instinct\'s points with their products and their state now (still · changed · not here); the system\'s own checks; a product opens its page — nothing edited', async ({ page }) => {
  const add = (m, id, name, extra = {}) => { const r = structuredClone(m.products[0]); Object.assign(r, { id, name, sku: 'IBTX' + id, translation_ids: { en: id }, ...extra }); m.products.push(r); };
  await openSeller(page, ADMIN, {}, 'seller-issues', (m) => { add(m, 135211, 'Abaya'); add(m, 175788, 'Macrame coaster 2 pieces'); add(m, 164471, 'Room Divider', { price: 0, sale_price: null, regular_price: null }); });
  const one = pg(page).locator('[data-sel-iss="1"]'), two = pg(page).locator('[data-sel-iss="2"]');
  await expect(pg(page).locator('[data-sel-iss]')).toHaveCount(17);
  await expect(one.locator('[data-sel-iss-p="135211"]')).toContainText('لسه زي ما هي');
  await expect(two.locator('[data-sel-iss-p="175788"]')).toContainText('اتغيّرت من ساعتها');
  await expect(one.locator('[data-sel-iss-p="135213"]')).toContainText('مش موجود في المنتجات');
  await expect(pg(page).locator('[data-sel-live="price0"]')).toContainText('منشور بسعر صفر');
  await one.locator('[data-sel-iss-p="135211"] button').click();
  await expect(page).toHaveURL(/#products-edit-135211/);
  expect(mock.syncs.filter((x) => /product_save|products_batch/.test(x.action || ''))).toHaveLength(0);
});

// Safwat 27 Dec (brief-azure-voice.md): the paid voice. Its key lives in «الإعدادات › الربط بالمنصات» — this page has no key field, shows the
// link's state, keeps the switch locked while the card is not linked, and never calls the voice function on an ordinary visit.
test('the paid voice: «مش مربوط» with the switch locked, no key field here, «افتح الربط» — and no call to seller-voice on a visit', async ({ page }) => {
  await openSeller(page);
  const box = pg(page).locator('[data-sel-azure]');
  await expect(box).toHaveAttribute('data-sel-azure', 'مش مربوط');
  await expect(box).toContainText('الربط بالمنصات');
  await expect(pg(page).locator('#sel-azure')).toBeDisabled();
  await expect(pg(page).locator('#sel-azure-voice')).toHaveCount(1);
  await expect(pg(page).locator('input[type="password"], [data-sel-azure] input')).toHaveCount(0);
  await expect(pg(page).locator('[data-sel-azure-link]')).toBeVisible();
  await expect(pg(page).locator('[data-sel-voice-gen]')).toHaveCount(0);
  await expect(pg(page).locator('[data-sel-voice]')).toContainText('شغّل الصوت المدفوع الأول');
});

test('the translation down: the Arabic is saved, the English stays empty, and the page says when it comes', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: null }, 'seller');
  mock.seller.translateFail = true;
  await openWords(page);
  await page.fill('#sel-g-ar-0', 'أهلاً بيك — الضمان عندنا.');
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect(page.locator('.toast.show')).toContainText('اتحفظ بالعربي — والإنجليزي هيتترجم مع الحفظ الجاي'); // the kit's toast, outside the page
  const p = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').at(-1).p;
  expect(p.greetings[0].ar).toBe('أهلاً بيك — الضمان عندنا.');
  expect(p.greetings[0].en).toBe(''); // never an old English on a new Arabic
});

test('a save that read an older row is refused: «حد تاني غيّر الكلام — اتحدّث قدامك»', async ({ page }) => {
  // a saved row with its stamp — the page sends back the stamp it read (with no row at all there is none to send)
  await openSeller(page, ADMIN, { sellerCfg: { on: false } }, 'seller', (m) => { m.seller.cfgAt = '2026-12-28T10:00:00.000Z'; });
  await openWords(page);
  // someone else saves first: the mock's stamp moves on, the page still holds the one it read
  mock.seller.cfgAt = '2026-12-28T10:05:00.000Z';
  await page.fill('#sel-g-ar-0', 'أهلاً بيك — كلام جديد.');
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect(page.locator('.toast.show')).toContainText('حد تاني غيّر الكلام');
  const set = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set');
  expect(set).toHaveLength(1); expect(set[0].p_at).toBe('2026-12-28T10:00:00.000Z');
  expect(mock.seller.cfg).toEqual({ on: false }); // nothing was written
});

test('the offers: a list, each with its own two days', async ({ page }) => {
  await openSeller(page);
  await openWords(page);
  const offers = pg(page).locator('[data-sel-words-card="offers"]');
  await pg(page).locator('[data-sel-offer-add]').click();
  await expect(offers.locator('[data-sel-offer="0"]')).toBeVisible();
  await page.fill('#sel-of-ar-0', 'خصم 10% على كل حاجة');
  await page.fill('#sel-of-from-0', '2026-12-28');
  await page.fill('#sel-of-to-0', '2027-01-05');
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect.poll(() => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').length).toBe(1);
  const o = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').at(-1).p.offers[0];
  expect(o.ar).toBe('خصم 10% على كل حاجة'); expect(o.from).toBe('2026-12-28'); expect(o.to).toBe('2027-01-05');
  expect(o.en).toBeTruthy();
});

// review 29 Dec: «من يوم (اختياري)» — the page let an offer go with no dates, and the server refused the whole row with it (0326's date
// check asked for a date, not for one or nothing); the mock now refuses what the server refuses, so this walk is the server's answer too
test('an offer with no dates is saved: the two days are optional', async ({ page }) => {
  await openSeller(page);
  await openWords(page);
  await pg(page).locator('[data-sel-offer-add]').click();
  await page.fill('#sel-of-ar-0', 'شحن مجاني على طول');
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect(page.locator('.toast.show')).toContainText('اتحفظ');
  const set = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set');
  expect(set.length).toBe(1);
  expect([set[0].p.offers[0].ar, set[0].p.offers[0].from, set[0].p.offers[0].to]).toEqual(['شحن مجاني على طول', '', '']);
  expect(mock.seller.cfg.offers.length).toBe(1);
});

test('«فاضله على الشحن المجاني» carries its {المبلغ} chip — the number is the visitor\'s cart, not a number typed here', async ({ page }) => {
  await openSeller(page);
  await openWords(page);
  const card = pg(page).locator('[data-sel-words-card="state-ship"]');
  await expect(card).toContainText('{المبلغ}');
  await expect(card).toContainText('بيتحسب وقت العرض من سلة الزائر — مش رقم تكتبه.');
});

test('leaving a tab with unsaved words asks first, and «اخرج من غير حفظ» drops the draft', async ({ page }) => {
  await openSeller(page);
  await openWords(page);
  await page.fill('#sel-g-ar-0', 'كلام هيروح.');
  await pg(page).locator('[role="tab"]', { hasText: 'التشغيل' }).first().click();
  await expect(page.locator('.modal')).toContainText('فيه تغييرات لسه ماتحفظتش');
  await page.getByRole('button', { name: 'اخرج من غير حفظ' }).click();
  await expect(pg(page).locator('#sel-on')).toBeVisible();
  await openWords(page);
  await expect(page.locator('#sel-g-ar-0')).not.toHaveValue('كلام هيروح.');
  expect(mock.seller.calls.filter((c) => c.fn === 'seller_settings_set')).toHaveLength(0); // nothing was written
});

test('a tab writes its own keys only: the states\' save names `states`, the words\' save names the four', async ({ page }) => {
  await openSeller(page);
  // «التشغيل»: its own keys (the switch on top writes `on` alone, at once)
  await expect(pg(page).locator('[data-sel-save]')).toHaveAttribute('data-sel-save', 'freeShip,imagine,voice,rate,pitch,azure,azureVoice');
  await page.evaluate(() => { location.hash = 'seller-states'; });
  await expect(pg(page).locator('[data-sel-save]')).toHaveAttribute('data-sel-save', 'states');
  await openWords(page);
  await expect(pg(page).locator('[data-sel-save]')).toHaveAttribute('data-sel-save', 'greetings,offers,occasions,states');
});

test('switched off is not gone: a greeting, an offer and an occasion turned off stay on the page after the save — only the store skips them', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: { on: false,
    greetings: [{ ar: 'أهلاً بيك في ابتكر', en: 'Welcome to Ibtekr' }, { ar: 'نورتنا تاني', en: 'Good to see you again' }],
    offers: [{ ar: 'خصم 10% على كل حاجة', en: '10% off everything', from: '', to: '' }],
    occasions: [{ name: 'رأس السنة', from: '01-01', to: '01-01', ar: 'كل سنة وانت طيب', en: 'Happy New Year' }] } });
  await openWords(page);
  await pg(page).locator('[data-sel-greet="1"]').getByRole('switch').click();
  await pg(page).locator('[data-sel-offer="0"]').getByRole('switch').click();
  const occ = pg(page).locator('[data-sel-words-card="occasions"]');
  await occ.locator('tbody tr').first().locator('[aria-haspopup=menu]').click();
  await page.getByRole('menuitem', { name: 'اقفلها', exact: true }).click();
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect(pg(page).locator('[data-sel-dirty]')).toHaveText('كل حاجة محفوظة');
  const p = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').at(-1).p;
  expect(p.greetings.map((g) => g.on !== false)).toEqual([true, false]);
  expect(p.offers[0].on).toBe(false); expect(p.occasions[0].on).toBe(false);
  // still on the page with their switches off — and nothing waits to be saved (the draft and the saved row agree)
  await expect(pg(page).locator('[data-sel-greet="1"]').getByRole('switch')).not.toBeChecked();
  await expect(pg(page).locator('[data-sel-offer="0"]').getByRole('switch')).not.toBeChecked();
  await expect(occ.locator('tbody tr')).toHaveCount(1);
  await expect(pg(page).locator('[data-sel-save-btn]')).toBeDisabled();
  expect(mock.seller.translate || []).toHaveLength(0); // no words changed — no translation
});

test('the switch on «التشغيل» writes `on` and leaves the words still being typed on that tab as they are', async ({ page }) => {
  await openSeller(page);
  await page.fill('#sel-ship', '1500');
  await pg(page).locator('label[for="sel-on"], #sel-on').first().click();
  await page.getByRole('button', { name: 'شغّله' }).click();
  await expect.poll(() => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').length).toBe(1);
  expect(mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').at(-1).p).toEqual({ on: true });
  await expect(page.locator('#sel-ship')).toHaveValue('1500'); // still the draft, not the saved row
  await expect(pg(page).locator('[data-sel-dirty]')).toHaveText('فيه تغييرات لسه ماتحفظتش');
});
