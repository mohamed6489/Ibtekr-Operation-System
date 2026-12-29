import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { openProduct, openStore } from './imagine-store.mjs';

// «البائع الذكي» on the store (task 2 of docs/superpowers/plans/2026-12-26-smart-seller.md): the one line app/smart-seller.js on a product's
// page — off = nothing; on = the yarn-ball icon above WhatsApp after the page loaded, nothing opens and nothing speaks by itself; a press =
// the visit's one line, the piece's line, made-to-order and when; the browser's voice after the press only, «اسكت» remembered; the × = 90 days
// of silence; the cart from the store's own header, the thank-you page, the birthday asked once; English pages in English; 390 · 820 · 1280.
// And the piece's own audio file (task 5): played in place of the browser's voice, with «اسكت» in a browser that has no Arabic voice too.
const LINE = '<script src="/smart-seller.js" data-cfasync="false" nowprocket defer></script>';
const SOFA = 173671;
let mock = null; let pageErrors = [];
const VOICE = () => { // the browser's voice, heard: what it said and how often it was hushed
  window.__said = []; window.__hush = 0;
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { onvoiceschanged: null, getVoices: () => [{ lang: 'ar-EG', name: 'ar' }, { lang: 'en-US', name: 'en' }],
    speak(u) { window.__said.push([u.lang, u.text]); }, cancel() { window.__hush++; } } });
};
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page); await page.addInitScript(VOICE);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const on = (cfg = {}) => { mock.imagine.seller = { on: true, cfg, info: {} }; };
// the piece's own file: what the page asked to play and how often it was paused. `how`: 'ok' plays · 'dead' = no such file (the browser says it
// twice: an error event and a refused play()) · 'slow' = still on its way (a pause refuses the play() that had not begun)
const FILE = 'https://files.test/seller-voice/ar/173671-0123456789abcdef.mp3?token=t';
const AUDIO = ([how, voices]) => {
  window.__files = []; window.__paused = 0;
  window.Audio = class { constructor(u) { this.src = u; }
    play() { window.__files.push(this.src); if (how === 'dead') { setTimeout(() => this.onerror && this.onerror(), 5); return Promise.reject(new DOMException('no source', 'NotSupportedError')); }
      return how === 'slow' ? new Promise((ok, no) => { this.no = no; }) : Promise.resolve(); }
    pause() { window.__paused++; if (this.no) this.no(new DOMException('interrupted by a call to pause()', 'AbortError')); } };
  window.speechSynthesis.getVoices = () => voices;
};
const AR_VOICE = [{ lang: 'ar-EG', name: 'ar' }];
const withFile = async (page, how = 'ok', voices = AR_VOICE, cfg = {}) => { await page.addInitScript(AUDIO, [how, voices]); on({ azure: true, ...cfg });
  mock.imagine.seller.info[SOFA] = { line: 'كنبة بامبو مقاسها ٢٠٠ في ٩٠ في ٨٠ سم.', voice: FILE, ready: false, eta: { ar: 'من 13 لـ 18 يوم عمل', en: '13 to 18 working days' } }; await open(page); await icon(page).click(); await expect(bubble(page)).toContainText('كنبة بامبو'); };
const heard = (page) => page.evaluate(() => ({ files: window.__files, paused: window.__paused, said: window.__said.length }));
const seller = (page) => page.locator('[data-ibtekr-seller]');
const icon = (page) => seller(page).locator('[data-ibs="icon"]'), bubble = (page) => seller(page).locator('.bb');
const asked = () => mock.imagine.calls.filter((c) => c.action === 'seller');
const said = (page) => page.evaluate(() => window.__said);
const open = (page, o = {}) => openProduct(page, { id: SOFA, end: LINE, ...o });

test('off = no icon and nothing else; the line asks once', async ({ page }) => {
  await open(page); await page.waitForTimeout(1500);
  expect(asked()).toHaveLength(1); await expect(seller(page)).toHaveCount(0);
});

for (const [w, h, size] of [[390, 844, 48], [820, 1180, 48], [1100, 800, 52], [1280, 800, 56]]) {
  test(`${w}px: the icon above WhatsApp, its size, in the screen, nothing open and nothing said by itself`, async ({ page }) => {
    on(); await page.setViewportSize({ width: w, height: h }); await open(page);
    await expect(icon(page)).toBeVisible();
    const r = await icon(page).boundingBox(), wa = await page.locator('.chat-bubble').boundingBox();
    expect(await icon(page).evaluate((e) => e.offsetWidth)).toBe(size); // its box, not a frame of the nudge (a transform) expect(r.x + r.width).toBeLessThanOrEqual(w); expect(r.y + r.height).toBeLessThan(wa.y); // over WhatsApp, not on it
    expect(r.x + r.width).toBeGreaterThan(w - 40); // on the side
    await expect(bubble(page)).toHaveCount(0); expect(await said(page)).toEqual([]);
    await expect(seller(page).locator('.dot')).toHaveCount(1); // something to say: a gold dot, not a popup
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('a press: the welcome, the piece\'s line, made-to-order and when; the voice after the press; «اسكت» remembered; Esc closes', async ({ page }) => {
  on(); await open(page); await expect(icon(page)).toBeVisible(); const before = await icon(page).boundingBox(); await icon(page).click();
  await expect(bubble(page).locator('.say')).toContainText('بضمان ضد عيوب التصنيع');
  const after = await icon(page).boundingBox(); // the bubble opens over it; the icon stays where the finger is (its hover grows it a little)
  expect(Math.abs(after.x + after.width / 2 - (before.x + before.width / 2))).toBeLessThan(2); expect(Math.abs(after.y + after.height / 2 - (before.y + before.height / 2))).toBeLessThan(2);
  await expect(bubble(page)).toContainText('القطعة دي مقاسها ٢٠٠ في ٩٠ في ٨٠ سم'); await expect(bubble(page).locator('.mode')).toHaveText('بتتصنع مخصوص لك — من 13 لـ 18 يوم عمل');
  const s = await said(page); expect(s).toHaveLength(1); expect(s[0][0]).toBe('ar-EG'); expect(s[0][1]).toContain('أهلاً بيك في ابتكر');
  await expect(icon(page)).toHaveAttribute('aria-expanded', 'true');
  await seller(page).locator('[data-ibs="hear"]').click(); await expect(seller(page).locator('[data-ibs="hear"]')).toHaveText('اسمعني');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ibSeller')).quiet)).toBe(true);
  await page.keyboard.press('Escape'); await expect(bubble(page)).toHaveCount(0); await expect(icon(page)).toBeFocused();
  // the next piece in the same visit: the piece's line only — the visit's one line was said; quiet stays quiet
  await open(page); await expect(icon(page)).toBeVisible(); await expect(seller(page).locator('.dot')).toHaveCount(0);
  await icon(page).click(); await expect(bubble(page).locator('.say')).toHaveCount(0); await expect(bubble(page)).toContainText('القطعة دي');
  expect(await said(page)).toEqual([]);
});

test('the × silences the seller for 90 days — not even asked after it', async ({ page }) => {
  on(); await open(page); await icon(page).click(); await seller(page).locator('[data-ibs="x"]').click();
  await expect(seller(page)).toHaveCount(0);
  const mute = await page.evaluate(() => JSON.parse(localStorage.getItem('ibSeller')).mute); expect(mute - Date.now()).toBeGreaterThan(89 * 86400e3);
  const n = asked().length; await open(page); await page.waitForTimeout(1500); expect(asked().length).toBe(n); await expect(seller(page)).toHaveCount(0);
});

test('the cart from the store\'s own header, the free shipping gap; no call to the store\'s cart', async ({ page }) => {
  on({ freeShip: 3000, states: { cart: { on: false } } });
  const st = await open(page, { head: '<script>addEventListener("DOMContentLoaded",()=>{document.querySelector(".wd-cart-number").textContent="2";const s=document.createElement("span");s.className="wd-cart-subtotal";s.innerHTML="<span class=\\"amount\\">2,200 ج.م</span>";document.querySelector(".wd-header-cart").append(s);})</script>' });
  await icon(page).click(); await expect(bubble(page).locator('.say')).toHaveText('فاضلك ٨٠٠ جنيه وشحنك يبقى ببلاش.');
  expect(st.calls).toEqual([]);
});

test('after an order: the thank-you page noted, the next product page says it', async ({ page }) => {
  on(); await openStore(page, { path: '/ar/checkout/order-received/123/', cls: 'woocommerce-order-received', inner: '<p>شكرًا لطلبك</p>', end: LINE });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ibSeller')).order > 0)).toBe(true);
  await open(page); await icon(page).click(); await expect(bubble(page).locator('.say')).toHaveText('حمد لله على السلامة! طلبك وصلنا وبنصنعه لك بإيدينا.');
});

test('a later visit: «نوّرت تاني» and the birthday asked once, kept in the browser only', async ({ page }) => {
  on(); await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('ibSeller', JSON.stringify({ visits: 1, last: Date.now() - 3 * 3600e3, welcomed: Date.now() - 3 * 3600e3 })); } });
  await open(page); await icon(page).click(); await expect(bubble(page).locator('.say')).toHaveText('نوّرت تاني! مبسوطين إنك رجعت.');
  await seller(page).locator('[data-ibs="bd-d"]').selectOption('9'); await seller(page).locator('[data-ibs="bd-m"]').selectOption('3'); await seller(page).locator('[data-ibs="bd-save"]').click();
  await expect(seller(page).locator('.bd')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ibSeller')).bday)).toBe('03-09');
  expect(mock.imagine.calls.filter((c) => c.action !== 'seller')).toEqual([]); // nothing about him went anywhere
});

test('an English page in English; the store\'s styles never reach the seller', async ({ page }) => {
  on(); await open(page, { lang: 'en' }); await icon(page).click();
  expect(asked()[0].lang).toBe('en');
  await expect(bubble(page).locator('.say')).toContainText('Welcome to Ibtekr'); await expect(bubble(page).locator('.mode')).toHaveText('Made especially for you — 13 to 18 working days');
  const bg = await seller(page).locator('[data-ibs="hear"]').evaluate((e) => getComputedStyle(e).backgroundColor); expect(bg).not.toBe('rgb(204, 0, 0)'); // the theme paints buttons red
  expect((await said(page))[0][0]).toBe('en-US');
});

test('the piece\'s own file: the press plays it and not the browser\'s voice; «اسكت» stops it and «اسمعني» plays it again — a browser with no Arabic voice too', async ({ page }) => {
  await withFile(page, 'ok', []); const hear = seller(page).locator('[data-ibs="hear"]');
  await expect(hear).toHaveText('اسكت'); await expect(icon(page)).toHaveClass(/talk/); expect(await heard(page)).toEqual({ files: [FILE], paused: 0, said: 0 });
  await hear.click(); await expect(hear).toHaveText('اسمعني'); await expect(icon(page)).not.toHaveClass(/talk/); expect(await heard(page)).toEqual({ files: [FILE], paused: 1, said: 0 });
  await hear.click(); await expect(hear).toHaveText('اسكت'); await expect(icon(page)).toHaveClass(/talk/); expect(await heard(page)).toEqual({ files: [FILE, FILE], paused: 1, said: 0 });
  await page.keyboard.press('Escape'); expect((await heard(page)).paused).toBe(2); // closing hushes it
});

test('a file that does not play = the browser\'s voice says the words, once', async ({ page }) => {
  await withFile(page, 'dead'); await expect.poll(async () => (await heard(page)).said).toBe(1); await page.waitForTimeout(100);
  expect(await heard(page)).toEqual({ files: [FILE], paused: 0, said: 1 }); expect((await said(page))[0][1]).toContain('كنبة بامبو');
});

test('«اسكت» or closing while the file is still on its way: nothing speaks after it', async ({ page }) => {
  await withFile(page, 'slow'); await seller(page).locator('[data-ibs="hear"]').click(); await page.waitForTimeout(100);
  expect(await heard(page)).toEqual({ files: [FILE], paused: 1, said: 0 });
  await seller(page).locator('[data-ibs="hear"]').click(); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  expect(await heard(page)).toEqual({ files: [FILE, FILE], paused: 2, said: 0 }); await expect(icon(page)).not.toHaveClass(/talk/);
});

test('«الزائر يقدر يسمع الكلام» off = silence: neither the file nor the browser\'s voice, and no button for it', async ({ page }) => {
  await withFile(page, 'ok', AR_VOICE, { voice: false });
  await expect(seller(page).locator('[data-ibs="hear"]')).toHaveCount(0); expect(await heard(page)).toEqual({ files: [], paused: 0, said: 0 });
});
