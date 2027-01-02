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
  mock = await installSupabaseMock(page, opts); if (more) await more(mock);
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

// the popup of a message (Safwat 30 Dec — the 27 Dec shape): its ⋮ › «تعديل» (or «أضف رسالة»), the words, then the form's «حفظ».
// The popup edits the tab's draft: nothing is written until the tab's own «حفظ».
async function editGreeting(page, i, text) {
  const row = pg(page).locator('[data-sel-greet="' + i + '"]');
  await row.locator('[aria-haspopup=menu]').click();
  await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  await page.fill('#ar', text);
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  await expect(row).toContainText(text);
}
async function addOffer(page, { ar, from = '', to = '' }) {
  await pg(page).locator('[data-sel-offer-add]').click();
  await page.fill('#ar', ar);
  if (from) { await page.fill('#from', from); await page.locator('#from').press('Tab'); }
  if (to) { await page.fill('#to', to); await page.locator('#to').press('Tab'); }
  await page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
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
  await editGreeting(page, 0, 'أهلاً بيك في ابتكر — كل قطعة بضمان.');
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
  expect(mock.seller.cfg.occasions.every((o) => o.en)).toBe(true); // the new one's English from the translation at the save
  expect(mock.seller.translate).toEqual([{ items: [{ id: 'c3', ar: 'رمضان كريم — هدية بإيد مصرية للمّة.' }] }]); // the fixed three come with theirs (S2)
  expect(mock.seller.cfg.occasions[0].en).toContain('Happy New Year');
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
  expect(mock.seller.voice.calls).toEqual([]); // the mock answers the function now, so «no call» is said here
});

// Safwat 29 Dec («دوست ولد اصوات السطور واداني failed»): the key was linked and the switch was on the screen, but not saved — the server
// refused the run as voice_off (409), and the page threw the reason away. The run works on what is SAVED, and a refusal says why.
const AZ_KEY = JSON.stringify({ key: 'a'.repeat(32), region: 'swedencentral' });
const VLINES = [9001, 9002, 9003].map((id) => ({ product_id: id, ar: 'قطعة شغل إيد رقم ' + id, en: 'Handmade piece ' + id, source: 'manual', basis: null }));
const openVoice = (page, cfg, more, email = ADMIN, hash = 'seller') => openSeller(page, email, { vault: { azure: AZ_KEY }, sellerCfg: cfg, sellerLines: VLINES.map((x) => ({ ...x })) }, hash, more);
const genBtn = (page) => pg(page).locator('[data-sel-voice-gen]');
const runLine = (page) => pg(page).locator('[data-sel-voice-run]');
const gens = () => mock.seller.voice.calls.filter((c) => c.action === 'gen');
// a server that answers with something of its own (status, body), or that is not reached at all (no status) — over the mock's own route
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
async function down(page, url, status, body) {
  const seen = [];
  await page.route(url, (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS }); seen.push(r.request().url()); return status ? r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) }) : r.abort(); });
  return seen;
}

test('the paid voice, opened on its own address: «مربوط» at once, and «ولّد أصوات السطور» waits for «حفظ» — the switch, then the voice', async ({ page }) => {
  await openVoice(page, { on: true });
  // the page reads the one link itself: nobody has opened the settings in this visit
  await expect(pg(page).locator('[data-sel-azure]')).toHaveAttribute('data-sel-azure', 'مربوط');
  expect(mock.st.calls.filter((c) => c.fn === 'settings-admin').map((c) => c.action)).toEqual(['status']);
  await pg(page).locator('#sel-azure').click();
  await expect(genBtn(page)).toBeDisabled(); // on the screen only: the server would answer «voice_off»
  await expect(pg(page).locator('[data-sel-voice]')).toContainText('حفظ');
  await expect(pg(page).locator('[data-sel-voice]')).not.toContainText('بنقرا الحالة');
  expect(mock.seller.voice.calls).toEqual([]);
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect(pg(page).locator('[data-sel-voice]')).toContainText('في صوت لـ 0 سطر');
  await expect(genBtn(page)).toBeEnabled(); await expect(pg(page).locator('[data-sel-voice-save]')).toHaveCount(0);
  await genBtn(page).click();
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'done');
  await expect(runLine(page)).toContainText('6'); await expect(page.locator('.toast.show.success')).toContainText('اتعمل 6 صوت');
  await expect(pg(page).locator('[data-sel-voice]')).toContainText('في صوت لـ 6 سطر');
  // another voice picked, not saved: the run would still be made with the old one
  await pg(page).locator('#sel-azure-voice').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'شاكر' }).first().click();
  await expect(genBtn(page)).toBeDisabled(); await expect(pg(page).locator('[data-sel-voice-save]')).toContainText('حفظ');
  expect(gens()).toHaveLength(1);
});

test('a refused run says the server\'s own reason and what to do — never «failed»', async ({ page }) => {
  await openVoice(page, { on: true, azure: true });
  await expect(genBtn(page)).toBeEnabled();
  const press = async (code, said, not) => {
    await genBtn(page).click();
    await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', code);
    for (const w of said) { await expect(runLine(page)).toContainText(w); await expect(page.locator('.toast.show.error')).toContainText(w); }
    await expect(runLine(page)).not.toContainText(not || 'failed'); await expect(runLine(page)).not.toContainText('failed');
  };
  // the owner's own case: the saved row has the paid voice off (here somebody turned it off after the page was opened)
  mock.seller.cfg = { on: true }; await press('voice_off', ['التشغيل', 'حفظ']); mock.seller.cfg = { on: true, azure: true };
  for (const [stop, said, not] of [
    [{ error: 'azure', code: 'unauthorized' }, ['راجع المفتاح', 'الربط بالمنصات']],
    [{ error: 'azure', code: 'not_found' }, ['راجع المنطقة', 'الربط بالمنصات']],
    [{ error: 'azure', code: 'timeout' }, ['Azure ماردّش'], 'راجع المفتاح'],
    [{ error: 'cap' }, ['سقف الحروف'], 'مصادر الذكاء'], // no field for it there
    [{ error: 'storage' }, ['ماعرفناش نحفظه']],
  ]) { mock.seller.voice.stop = { after: 0, ...stop }; await press(stop.error, said, not); }
  mock.seller.voice.stop = null; expect(mock.seller.voice.files.size).toBe(0);
  delete mock.st.vault.azure; await press('not_linked', ['الربط بالمنصات']); mock.st.vault.azure = AZ_KEY;
  // an answer that is not ours (the gateway's), then no answer at all
  const FN = '**/functions/v1/seller-voice';
  await down(page, FN, 546, { code: 'WORKER_LIMIT', message: 'x' }); await press('failed', ['السيرفر']); await page.unroute(FN);
  await down(page, FN); await press('network', ['تعذّر الاتصال']); await page.unroute(FN);
});

test('one press makes them all: a limit that passes by itself is waited out, and the run goes on from its place', async ({ page }) => {
  await page.clock.install();
  await openVoice(page, { on: true, azure: true }, (m) => { m.seller.voice.stop = { after: 3, error: 'azure', code: 'rate' }; }); // Azure's own minute (20 files on the free plan)
  await genBtn(page).click();
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'hold');
  for (const w of ['اتعمل 3 صوت', 'Azure', 'نكمّل لوحدنا']) await expect(runLine(page)).toContainText(w);
  await expect(genBtn(page)).toHaveText('وقّف التوليد'); await expect(page.locator('.toast.show.error')).toHaveCount(0);
  await page.clock.runFor('00:50'); expect(gens()).toHaveLength(1); // not before its minute
  mock.seller.voice.stop = { after: 2, error: 'busy' }; // the caller's own ten minutes, next
  await page.clock.runFor('00:15'); await expect.poll(() => gens().length).toBe(2);
  await expect(runLine(page)).toContainText('اتعمل 5 صوت'); await expect(runLine(page)).toContainText('10 دقايق');
  mock.seller.voice.stop = null; await page.clock.runFor('01:05');
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'done');
  await expect(runLine(page)).toHaveText('اتعمل 6 صوت جديد'); // the five made before the waits are not «كان موجود»
  expect(gens().map((c) => c.after)).toEqual([0, 0, 0]); expect(mock.seller.voice.files.size).toBe(6);
  await expect(genBtn(page)).toHaveText('ولّد أصوات السطور'); await expect(pg(page).locator('[data-sel-voice]')).toContainText('في صوت لـ 6 سطر');
});

test('«وقّف التوليد» ends the run where it is, and a limit that never passes ends it with its reason', async ({ page }) => {
  await page.clock.install();
  await openVoice(page, { on: true, azure: true }, (m) => { m.seller.voice.stop = { after: 4, error: 'busy' }; });
  await genBtn(page).click(); await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'hold');
  await genBtn(page).click(); await page.clock.runFor(1000);
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'stopped');
  for (const w of ['وقفت', 'اتعمل 4 صوت', 'هيكمّل من مكانه']) await expect(runLine(page)).toContainText(w);
  await page.clock.runFor('02:00'); expect(gens()).toHaveLength(1);
  // fifteen minutes with nothing made: the reason, and what to do
  await genBtn(page).click();
  for (let i = 0; i < 15; i++) { await expect.poll(() => gens().length).toBe(2 + i); await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'hold'); await page.clock.runFor('01:01'); }
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'busy'); await expect(runLine(page)).toContainText('هيكمّل من مكانه');
  expect(gens()).toHaveLength(17); await expect(genBtn(page)).toHaveText('ولّد أصوات السطور');
});

test('a run that stops midway counts what it made, and the next press goes on from there', async ({ page }) => {
  await openVoice(page, { on: true, azure: true }, (m) => { m.seller.voice.stop = { after: 4, error: 'cap' }; });
  await genBtn(page).click();
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'cap');
  await expect(runLine(page)).toContainText('اتعمل 4 صوت'); await expect(pg(page).locator('[data-sel-voice]')).toContainText('في صوت لـ 4 سطر');
  mock.seller.voice.stop = null; await genBtn(page).click();
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'done'); await expect(runLine(page)).toContainText('2 صوت جديد');
  expect(mock.seller.voice.files.size).toBe(6);
  // nothing left: said as it is, not as a run that made nothing
  await genBtn(page).click(); await expect(page.locator('.toast.show')).toContainText('كلها ليها صوت');
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'same');
});

test('no line saved yet: the run points to «كلام المنتجات», not a green «اتعمل 0»', async ({ page }) => {
  await openVoice(page, { on: true, azure: true }, (m) => m.seller.rows.clear());
  await genBtn(page).click();
  await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'empty');
  await expect(runLine(page)).toContainText('كلام المنتجات'); await expect(page.locator('.toast.show')).toContainText('كلام المنتجات');
  await expect(page.locator('.toast.show.success')).toHaveCount(0);
});

test('a line\'s own audio: «الصوت مقفول» with nothing to press while the paid voice is off; on, its button says the reason or makes the file', async ({ page }) => {
  await openVoice(page, { on: true }, null, ADMIN, 'seller-lines');
  const chip = (id, lang) => pg(page).locator('[data-sel-voice-b^="' + id + ':' + lang + ':"]');
  await expect(chip(9001, 'ar')).toHaveAttribute('data-sel-voice-b', '9001:ar:off');
  await expect(chip(9001, 'ar')).toContainText('الصوت مقفول'); await expect(pg(page).locator('[data-sel-voice-one]')).toHaveCount(0);
  expect(mock.seller.voice.calls).toEqual([]);
  // on (saved on «التشغيل»)
  await pg(page).locator('[role="tab"]', { hasText: 'التشغيل' }).first().click();
  await expect(pg(page).locator('#sel-azure')).toBeEnabled(); await pg(page).locator('#sel-azure').click(); await pg(page).locator('[data-sel-save-btn]').click();
  await expect(genBtn(page)).toBeEnabled();
  const lines = async () => { await pg(page).locator('[role="tab"]', { hasText: 'كلام المنتجات' }).first().click(); };
  await lines(); await expect(chip(9001, 'ar')).toHaveAttribute('data-sel-voice-b', '9001:ar:none');
  mock.seller.voice.stop = { after: 0, error: 'azure', code: 'unauthorized' };
  await pg(page).locator('[data-sel-voice-one="9001:ar"]').click(); await expect(page.locator('.toast.show.error')).toContainText('راجع المفتاح');
  // the connection lost midway: the chip goes back to what it had (it stayed «بنولّد…» with nothing to press)
  mock.seller.voice.stop = null; const FN = '**/functions/v1/seller-voice'; await down(page, FN);
  await pg(page).locator('[data-sel-voice-one="9001:ar"]').click(); await expect(page.locator('.toast.show.error')).toContainText('تعذّر الاتصال');
  await expect(chip(9001, 'ar')).toHaveAttribute('data-sel-voice-b', '9001:ar:none'); await page.unroute(FN);
  await pg(page).locator('[data-sel-voice-one="9001:ar"]').click();
  await expect(chip(9001, 'ar')).toHaveAttribute('data-sel-voice-b', '9001:ar:ok'); await expect(pg(page).locator('[data-sel-voice-play="9001:ar"]')).toBeVisible();
  // the whole run from «التشغيل», then back: the lines show what is there now — and a voice changed and saved makes the Arabic ones «قديم»
  await pg(page).locator('[role="tab"]', { hasText: 'التشغيل' }).first().click(); await genBtn(page).click(); await expect(runLine(page)).toHaveAttribute('data-sel-voice-run', 'done');
  await lines(); await expect(chip(9002, 'en')).toHaveAttribute('data-sel-voice-b', '9002:en:ok');
  await pg(page).locator('[role="tab"]', { hasText: 'التشغيل' }).first().click();
  await pg(page).locator('#sel-azure-voice').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'شاكر' }).first().click();
  await pg(page).locator('[data-sel-save-btn]').click(); await expect(pg(page).locator('[data-sel-dirty]')).toHaveText('كل حاجة محفوظة');
  await lines(); await expect(chip(9001, 'ar')).toHaveAttribute('data-sel-voice-b', '9001:ar:stale'); await expect(chip(9001, 'en')).toHaveAttribute('data-sel-voice-b', '9001:en:ok');
});

test('the link\'s state is only what was read: a read that failed (the link, or its pause), a paused card — and the settings page\'s own state stands over it', async ({ page }) => {
  const box = pg(page).locator('[data-sel-azure]'); const LINK = '**/functions/v1/settings-admin'; const ROW = '**/rest/v1/settings?*';
  const locked = async (state) => { await expect(box).toHaveAttribute('data-sel-azure', state); await expect(pg(page).locator('#sel-azure')).toBeDisabled(); await expect(genBtn(page)).toHaveCount(0); };
  const again = async () => { await page.evaluate(() => { location.hash = 'seller-words'; }); await expect(pg(page).locator('[data-sel-words-card="greetings"]')).toBeVisible(); await page.evaluate(() => { location.hash = 'seller'; }); };
  // neither answers: «الحالة مش ظاهرة», never «مش مربوط» — asked for once, not again with every redraw
  let asked = null;
  await openVoice(page, { on: true, azure: true }, async (m) => {
    m.settings = m.settings.filter((x) => x.section !== 'integrations').concat([{ section: 'integrations', data: { paused: { azure: '2099-01-01T00:00:00Z' } }, updated_at: null, updated_by: null }]);
    asked = await down(page, LINK, 500, { error: 'failed' }); await down(page, ROW, 500, { message: 'x' });
  });
  await locked('الحالة مش ظاهرة'); await pg(page).locator('#sel-rate').click(); await page.keyboard.press('Escape'); expect(asked).toHaveLength(1);
  // the link answers and its pause does not: still not known (a paused card would read «مربوط»)
  await page.unroute(LINK); await again(); await expect.poll(() => mock.st.calls.filter((c) => c.fn === 'settings-admin').length).toBe(1); await locked('الحالة مش ظاهرة');
  // both answer: the card is paused
  await page.unroute(ROW); await again(); await locked('موقوف مؤقتًا');
  // lifted from its card («افتح الربط» › «كمّل»): the settings page's state is the one shown here, not this page's older read
  await pg(page).locator('[data-sel-azure-link]').click(); await page.locator('#pg-settings [data-integ-resume="azure"]').click();
  await expect(page.locator('#pg-settings [data-integ-pause="azure"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'seller'; }); await expect(box).toHaveAttribute('data-sel-azure', 'مربوط');
  await expect(pg(page).locator('#sel-azure')).toBeEnabled(); await expect(genBtn(page)).toBeEnabled();
});

test('an editor of «تخيّل» who is not the admin is told the link is the admin\'s — not «مش مربوط» of a key he cannot see', async ({ page }) => {
  await openVoice(page, { on: true, azure: true }, (m) => { m.imagine.editors = { ops: ['manager', 'employee'] }; }, OPS);
  await expect(pg(page).locator('[data-sel-azure]')).toHaveAttribute('data-sel-azure', 'عند الأدمن');
  await expect(pg(page).locator('#sel-azure')).toBeDisabled(); await expect(pg(page).locator('[data-sel-azure-link]')).toHaveCount(0); // the settings open for the admin only
  expect(mock.st.calls.filter((c) => c.fn === 'settings-admin')).toEqual([]);
});

test('the translation down: the Arabic is saved, the English stays empty, and the page says when it comes', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: null }, 'seller');
  mock.seller.translateFail = true;
  await openWords(page);
  await editGreeting(page, 0, 'أهلاً بيك — الضمان عندنا.');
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
  await editGreeting(page, 0, 'أهلاً بيك — كلام جديد.');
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
  await addOffer(page, { ar: 'خصم 10% على كل حاجة', from: '2026-12-28', to: '2027-01-05' });
  await expect(offers.locator('[data-sel-offer="0"]')).toBeVisible();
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
  await addOffer(page, { ar: 'شحن مجاني على طول' });
  await pg(page).locator('[data-sel-save-btn]').click();
  await expect.poll(() => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set').length).toBe(1);
  await expect(pg(page).locator('[data-sel-dirty]')).toHaveText('كل حاجة محفوظة');
  const set = mock.seller.calls.filter((c) => c.fn === 'seller_settings_set');
  expect(set.length).toBe(1);
  expect([set[0].p.offers[0].ar, set[0].p.offers[0].from, set[0].p.offers[0].to]).toEqual(['شحن مجاني على طول', '', '']);
  expect(mock.seller.cfg.offers.length).toBe(1);
});

// ---- S2 (Safwat 30 Dec — «هو ده بالضبط»: back to the 27 Dec shape): five types, a card each, every message its switch and its ⋮
const WORDS = { on: true,
  greetings: [{ ar: 'أهلاً بيك في ابتكر', en: 'Welcome to Ibtekr' }, { ar: 'نورتنا تاني', en: 'Good to see you again', on: false }, { ar: 'كل قطعة بإيد مبتكر', en: 'Every piece is made by hand' }],
  offers: [{ ar: 'خصم يناير', en: 'January offer', from: '2027-01-01', to: '2027-01-10' }],
  occasions: [{ name: 'عيد الأم', from: '03-18', to: '03-24', ar: 'كل أم طيبة', en: 'Happy Mother\'s Day' }] };
const sets = () => mock.seller.calls.filter((c) => c.fn === 'seller_settings_set');
async function openMenu(page, row, name) { await row.locator('[aria-haspopup=menu]').click(); await page.getByRole('menuitem', { name, exact: true }).click(); }
const formSave = (page) => page.locator('.modal').getByRole('button', { name: 'حفظ' }).click();

test('S2: the strip — five types with a number that is seen and their messages counted in Arabic, and what the visitor really hears; a press lands on the type\'s card', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: WORDS }); await openWords(page);
  const strip = pg(page).locator('[data-sel-types]'); const count = (k) => strip.locator('[data-sel-type-count="' + k + '"]');
  await expect(strip.locator('[data-sel-type] b')).toHaveText(['ترحيب', 'مناسبات', 'عروض', 'كل منتج', 'حالات العميل']);
  await expect(strip.locator('.sel-type-n')).toHaveText(['1', '2', '3', '4', '5']);
  // the number stands on a colour of its own (v1 named a token the system does not have: cream on cream)
  expect(await strip.locator('.sel-type-n').first().evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e.closest('button')).backgroundColor].map((c) => c.replace(/\s/g, '')))).toEqual([expect.not.stringMatching(/,0\)$/), expect.any(String)]);
  await expect(count('greetings')).toHaveText('3 رسايل'); await expect(count('occasions')).toHaveText('رسالة واحدة'); await expect(count('states')).toHaveText('10 رسايل');
  await expect(strip.locator('[data-sel-types-total]')).toHaveText('5 أنواع · 15 رسالة');
  // the store's own order (IBSellerSay.choose — a state, then an occasion, then the greeting): the strip never says «الترحيب دايمًا الأول»
  await expect(strip.locator('[data-sel-heard]')).toContainText('كلام حالته لو ليه حالة، أو المناسبة لو النهارده مناسبة، وإلا الترحيب ومعاه العرض'); await expect(strip).not.toContainText('دايم');
  for (const k of ['states', 'offers']) { await strip.locator('[data-sel-type="' + k + '"]').click(); await expect(pg(page).locator('[data-sel-words-card="' + k + '"] h2')).toBeInViewport(); }
});

test('S2: editing a message leaves its switch as it was and its English until the Arabic changes; the order moves it, and only new words are translated', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: WORDS }); await openWords(page);
  const row = (i) => pg(page).locator('[data-sel-greet="' + i + '"]');
  // the switched-off one: its words change, and it stays off (v1 turned it on — a closed message went to the store)
  await openMenu(page, row(1), 'تعديل'); await page.fill('#ar', 'نورتنا تاني — فيه جديد'); await formSave(page);
  await expect(row(1)).toContainText('فيه جديد'); await expect(row(1).getByRole('switch')).not.toBeChecked();
  await expect(row(1).locator('[data-sel-en]')).toHaveCount(0); // the old English is not shown under the new Arabic
  // the third becomes the first, its words untouched: its English goes with it
  await openMenu(page, row(2), 'تعديل'); await page.locator('.modal #order').click(); await page.locator('[role=listbox] [role=option]', { hasText: '1' }).first().click(); await formSave(page);
  await expect(row(0)).toContainText('كل قطعة بإيد مبتكر'); await expect(row(0).locator('[data-sel-en]')).toHaveText('Every piece is made by hand');
  await pg(page).locator('[data-sel-save-btn]').click(); await expect.poll(() => sets().length).toBe(1);
  expect(mock.seller.translate).toEqual([{ items: [{ id: 'g2', ar: 'نورتنا تاني — فيه جديد' }] }]); // the one new line, not the two that moved
  expect(sets()[0].p.greetings.map((g) => [g.ar, g.en.slice(0, 15), g.on !== false])).toEqual([['كل قطعة بإيد مبتكر', 'Every piece is ', true], ['أهلاً بيك في ابتكر', 'Welcome to Ibte', true], ['نورتنا تاني — فيه جديد', 'The seller says', false]]);
});

test('S2: the translation down — a message that only moved keeps its English, and a state with new words says none, never the English of the old ones', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: WORDS }); await openWords(page); mock.seller.translateFail = true;
  await openMenu(page, pg(page).locator('[data-sel-greet="0"]'), 'حذف'); await page.getByRole('button', { name: 'احذف' }).click();
  await expect(pg(page).locator('[data-sel-greet]')).toHaveCount(2);
  const cart = pg(page).locator('[data-sel-state-word="cart"]');
  await openMenu(page, cart, 'تعديل'); await expect(page.locator('.modal')).toContainText('كلام «عنده سلة»'); await expect(page.locator('.modal #order')).toHaveCount(0);
  await page.fill('#ar', 'سلتك لسه هنا.'); await formSave(page); await expect(cart.locator('[data-sel-en]')).toHaveCount(0);
  await pg(page).locator('[data-sel-save-btn]').click(); await expect.poll(() => sets().length).toBe(1);
  await expect(page.locator('.toast.show')).toContainText('اتحفظ بالعربي');
  expect(sets()[0].p.greetings.map((g) => g.en)).toEqual(['Good to see you again', 'Every piece is made by hand']);
  expect(sets()[0].p.states).toEqual({ cart: { ar: 'سلتك لسه هنا.', en: '' } });
  await expect(cart).toContainText('سلتك لسه هنا.'); await expect(cart.locator('[data-sel-en]')).toHaveCount(0); // after the save too
});

test('S2: what is edited while a save is on its way is not lost — its words are translated too, and a change made during the write waits for its own save', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: WORDS }); await openWords(page);
  const gate = () => { let open; const p = new Promise((r) => { open = r; }); return { p, open }; }; const model = gate(), write = gate(); let asks = 0, writes = 0;
  await page.route('**/functions/v1/ai-content', async (r) => { if (/seller_words/.test(r.request().postData() || '') && asks++ === 0) await model.p; return r.fallback(); });
  await page.route('**/rpc/seller_settings_set', async (r) => { if (r.request().method() === 'POST' && writes++ === 0) await write.p; return r.fallback(); });
  const row = (i) => pg(page).locator('[data-sel-greet="' + i + '"]'); const save = pg(page).locator('[data-sel-save-btn]');
  const edit = async (i, ar) => { await openMenu(page, row(i), 'تعديل'); await page.fill('#ar', ar); await formSave(page); };
  await edit(0, 'أهلاً بيك — فيه جديد'); await save.click(); await expect(save).toHaveText('بنحفظ…');
  await edit(1, 'رجعتلنا تاني'); model.open(); // while the model answers: the second one is asked for as well, and both are written once
  await expect.poll(() => writes).toBe(1); await edit(2, 'كل قطعة ليها حكاية'); write.open(); // while the row is written: it stays, still to be saved
  await expect.poll(() => sets().length).toBe(1);
  expect(mock.seller.translate.map((x) => x.items.map((y) => y.ar))).toEqual([['أهلاً بيك — فيه جديد'], ['رجعتلنا تاني']]);
  expect(sets()[0].p.greetings.map((g) => [g.ar, !!g.en])).toEqual([['أهلاً بيك — فيه جديد', true], ['رجعتلنا تاني', true], ['كل قطعة بإيد مبتكر', true]]);
  await expect(row(2)).toContainText('كل قطعة ليها حكاية'); await expect(pg(page)).toContainText('فيه تغييرات لسه ماتحفظتش');
  await save.click(); await expect.poll(() => sets().length).toBe(2); expect(sets()[1].p.greetings.map((g) => [g.ar, !!g.en])[2]).toEqual(['كل قطعة ليها حكاية', true]);
});

test('S2: the blanks go where the caret is — the visitor\'s name, and the amount of the free shipping; an offer ending before it starts is refused', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: WORDS }); await openWords(page); const modal = page.locator('.modal');
  await pg(page).locator('[data-sel-offer-add]').click(); await expect(modal).toContainText('أضف رسالة في «عروض»');
  await page.fill('#ar', 'خصم ليك يا !'); await page.locator('.modal #ar').evaluate((t) => t.setSelectionRange(11, 11));
  await modal.locator('[data-sel-var="[الاسم]"]').click(); await expect(page.locator('.modal #ar')).toHaveValue('خصم ليك يا [الاسم]!');
  await expect(modal).toContainText('لو عرضين في نفس اليوم، الأول في الترتيب هو اللي بيتقال');
  await page.fill('#from', '2027-02-10'); await page.locator('#from').press('Tab'); await page.fill('#to', '2027-02-01'); await page.locator('#to').press('Tab');
  await formSave(page); await expect(modal).toContainText('آخر يوم قبل أول يوم');
  await page.fill('#to', '2027-02-20'); await page.locator('#to').press('Tab'); await formSave(page); await expect(modal).toHaveCount(0);
  await expect(pg(page).locator('[data-sel-offer="1"]')).toContainText('خصم ليك يا [الاسم]!'); await expect(pg(page).locator('[data-sel-offer="1"]')).toContainText('لحد 20 فبراير 2027');
  // «فاضله على الشحن المجاني»: its number is the visitor's cart, not one typed here
  const ship = pg(page).locator('[data-sel-state-word="ship"]'); await openMenu(page, ship, 'تعديل');
  await expect(modal).toContainText('بيتحط مكانه الفاضل على الشحن المجاني من سلة الزائر — مش رقم تكتبه.');
  await page.fill('#ar', 'فاضلك '); await modal.locator('[data-sel-var="{المبلغ}"]').click(); await formSave(page);
  await expect(ship).toContainText('فاضلك {المبلغ}');
});

test('S2: ⋮ — the last greeting is not deleted and says why, an occasion has its switch on its row, and «روح لكلام المنتجات» asks before it leaves unsaved words', async ({ page }) => {
  await openSeller(page, ADMIN, { sellerCfg: { ...WORDS, greetings: [WORDS.greetings[0]] } }); await openWords(page);
  const first = pg(page).locator('[data-sel-greet="0"]'); await first.locator('[aria-haspopup=menu]').click();
  const del = page.getByRole('menuitem', { name: /حذف/ }); await expect(del).toHaveAttribute('aria-disabled', 'true'); await expect(del).toContainText('لازم ترحيب واحد على الأقل');
  await page.keyboard.press('Escape');
  await pg(page).locator('[data-sel-words-card="occasions"]').getByRole('switch').click();
  await pg(page).locator('[data-sel-to-lines]').click(); await expect(page.locator('.modal')).toContainText('فيه تغييرات لسه ماتحفظتش'); await page.getByRole('button', { name: 'ارجع' }).click();
  await pg(page).locator('[data-sel-save-btn]').click(); await expect.poll(() => sets().length).toBe(1); expect(sets()[0].p.occasions[0].on).toBe(false);
  await pg(page).locator('[data-sel-to-lines]').click(); await expect(page).toHaveURL(/#seller-lines$/);
});

test('S2: a member who only sees the page reads every message with its state, and has no switch, no ⋮ and no «أضف رسالة»', async ({ page }) => {
  await openSeller(page, OPS, { sellerCfg: WORDS }, 'seller-words');
  const words = pg(page).locator('.sel-panel'); await expect(words.locator('[data-sel-greet="1"]')).toContainText('واقفة'); await expect(words.locator('[data-sel-greet="0"]')).toContainText('شغّالة');
  await expect(words.getByRole('switch')).toHaveCount(0); await expect(words.locator('[aria-haspopup=menu]')).toHaveCount(0); await expect(words.getByRole('button', { name: 'أضف رسالة' })).toHaveCount(0);
  await expect(pg(page).locator('[data-sel-save]')).toHaveCount(0);
});

test('leaving a tab with unsaved words asks first, and «اخرج من غير حفظ» drops the draft', async ({ page }) => {
  await openSeller(page);
  await openWords(page);
  await editGreeting(page, 0, 'كلام هيروح.');
  await pg(page).locator('[role="tab"]', { hasText: 'التشغيل' }).first().click();
  await expect(page.locator('.modal')).toContainText('فيه تغييرات لسه ماتحفظتش');
  await page.getByRole('button', { name: 'اخرج من غير حفظ' }).click();
  await expect(pg(page).locator('#sel-on')).toBeVisible();
  await openWords(page);
  await expect(pg(page).locator('[data-sel-greet="0"]')).not.toContainText('كلام هيروح.');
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
