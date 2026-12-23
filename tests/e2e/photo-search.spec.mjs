import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { photosFrom } from './photo-mock.mjs';
import { picture } from './pics.mjs';

// The product a photo is of (Safwat 22 Dec — «لما ارفع لمساعد خدمة العملاء اي صورة لمنتج عندنا في الموقع يلاقيها حتى لو الكلام مش باين فيها»;
// docs/superpowers/plans/2026-12-23-product-photo-search.md): the site's photos prepared once from the settings, then a photo sent to «خدمة العملاء
// الذكية» gives its product with a reply for the customer — with the real image engine (js/vendor/vision-*), on made-up photos (pics.mjs).
// Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const PIC = 'https://shop.test/wp-content/uploads/';
let mock = null; let pageErrors = [];

// ---- the pictures a member sends: a product's photo as it is, inside a phone's screenshot, a part of it, or a page of lines (no product)
const W = 126; const H = 144;
const png = (rgb, w, h) => {
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y += 1) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const part = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(b.length + 8); out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE(zlib.crc32(b), b.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
};
const paint = (w, h, at) => { const out = new Uint8Array(w * h * 3); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) out.set(at(x, y), (y * w + x) * 3); return png(out, w, h); };
const dot = (rgb, x, y) => { const i = (Math.min(H - 1, Math.floor(y)) * W + Math.min(W - 1, Math.floor(x))) * 3; return rgb.subarray(i, i + 3); };
const plain = (seed) => png(picture(seed), W, H);
const phone = (seed) => { const p = picture(seed); return paint(390, 844, (x, y) => (y < 80 ? [7, 94, 84] : x >= 60 && x < 340 && y >= 190 && y < 510 ? dot(p, ((x - 60) / 280) * W, ((y - 190) / 320) * H) : x >= 120 && x < 360 && y >= 560 && y < 630 ? [255, 255, 255] : [239, 231, 222])); };
const lines = () => paint(360, 640, (x, y) => (x > 30 && x < 330 - ((y >> 4) % 5) * 30 && y % 26 > 8 && y % 26 < 15 && (x >> 2) % 3 ? [30, 30, 30] : [255, 255, 255]));
const file = (name, buffer) => ({ name, mimeType: 'image/png', buffer });

// ---- the shop: a photo a product (photo-<n>.webp), one photo on two sizes of a product, a draft, one that is out of stock, one of two photos
const SHOP = [
  { id: 9801, n: [1], name: 'Olive Wood Mirror', ar: 'مراية خشب زيتون', size: ['60*90 cm', '60*90 سم'], color: ['Brown', 'بني'], sale: 1250, maker: 0 },
  { id: 9802, n: [2], name: 'Wool Kilim Rug', ar: 'كليم صوف', size: ['100*200 cm', '100*200 سم'], color: ['Red', 'أحمر'], sale: 2400, maker: 1 },
  { id: 9803, n: [3], name: 'Boho Wall Hanging', ar: 'معلقة بوهو', size: ['45*70 cm', '45*70 سم'], color: ['Beige', 'بيج'], sale: 780, maker: 0 },
  { id: 9804, n: [3], name: 'Boho Wall Hanging', ar: 'معلقة بوهو', size: ['60*110 cm', '60*110 سم'], color: ['Beige', 'بيج'], sale: 990, maker: 0 },
  { id: 9805, n: [4], name: 'Clay Vase', ar: 'فازة فخار', sale: 450, maker: 1, draft: true },
  { id: 9806, n: [6], name: 'Copper Lamp', ar: 'أباجورة نحاس', color: ['Copper', 'نحاسي'], sale: 1600, maker: 1, out: true },
  { id: 9807, n: [8, 9], name: 'Rattan Basket', ar: 'سبت راتان', sale: 350, maker: 0 },
  { id: 9808, n: [10], name: 'Linen Cushion', ar: 'مخدة كتان', size: ['45*45 cm', '45*45 سم'], sale: 300, maker: 1 },
  { id: 9809, n: [11], name: 'Resin Tray', ar: 'صينية ريزن', sale: 520, maker: 0 },
  { id: 9810, n: [12], name: 'Mosaic Table', ar: 'ترابيزة موزاييك', sale: 3900, maker: 1 }];
function shop(m) {
  const base = m.products.find((p) => p.id === 9001); const makers = [9001, 9002].map((id) => m.products.find((p) => p.id === id).vendor_id);
  SHOP.forEach((x) => {
    const one = { ...base, id: x.id, sku: 'IBTPH' + x.id, name: x.name, image_url: PIC + 'photo-' + x.n[0] + '.webp', permalink: 'https://shop.test/product/p' + x.id + '/', vendor_id: makers[x.maker], status: x.draft ? 'draft' : 'publish', type: 'simple', regular_price: x.sale + 300, sale_price: x.sale, price: x.sale,
      manage_stock: false, stock_quantity: null, stock_status: x.out ? 'outofstock' : 'instock', translation_ids: { en: x.id, ar: x.id + 100 }, attrs: { size: x.size ? [x.size[0]] : [], colors: x.color ? [x.color[0]] : [] } };
    m.products.push(one, { ...one, id: x.id + 100, name: x.ar, lang: 'ar', attrs: { size: x.size ? [x.size[1]] : [], colors: x.color ? [x.color[1]] : [] } });
  });
  const by = new Map(SHOP.map((x) => [x.id, x.n])); photosFrom(m, (p) => (by.get(p.id) || []).map((n) => PIC + 'photo-' + n + '.webp'));
}
const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');
async function begin(page, o = {}, who = ADMIN) { // an outside company is linked: what the search does not answer goes to it, as before
  mock = await installSupabaseMock(page, { agentRules: true, photos: true, vault: { anthropic: JSON.stringify({ key: 'sk-ant-' + 'a'.repeat(40) }) }, ...o }); shop(mock); await page.route(PIC + '**', (r) => r.fulfill({ contentType: 'image/gif', body: GIF })); if (o.prep) o.prep(mock);
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible(); await page.fill('#lg-id', who); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const pg = (page) => page.locator('#pg-ai'); const bare = (s) => s.replace(/[\u2066-\u2069]/g, '');
const prepared = (page) => page.evaluate(() => window.IBPhotoSearch.prepare()); // what the settings' button does
async function chat(page, name = /خدمة العملاء الذكية/) { await page.evaluate(() => { location.hash = '#ai'; }); await pg(page).getByRole('tab', { name }).click(); await expect(pg(page).getByRole('tab', { name, selected: true })).toBeVisible(); return pg(page); }
// the files with the clip, the words in the box, Enter
async function send(page, files, words = '') {
  const P = pg(page); const fc = page.waitForEvent('filechooser'); await P.locator('[data-mk-attach]').click(); await (await fc).setFiles(files); await expect(P.locator('[data-mk-files="' + [].concat(files).length + '"]')).toBeVisible();
  await P.locator('#mk-ask').fill(words); await P.locator('#mk-ask').press('Enter');
}
const asked = () => mock.mkt.calls.filter((c) => c.action === 'agent'); // what went to an outside company

test('«جهّز صور المنتجات» once from the settings, then a phone\'s screenshot with no words: the product with its data, the reply for the customer copied, nothing sent to an outside company', async ({ page, context }) => {
  await begin(page, { prep: (m) => { m.photos.unread = 4; } });
  await page.evaluate(() => { location.hash = 'settings-ai'; }); await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click(); await page.locator('[data-ag-tab="cs"]').click();
  const set = page.locator('[data-ph-settings]'); await expect(set).toContainText('المنتج من صورته'); await expect(set.locator('[data-ph-set]')).toHaveAttribute('data-ph-set', 'todo'); await expect(set.locator('[data-ph-head]')).toHaveText('11 صورة مستنية التجهيز');
  await set.locator('[data-ph-prepare]').click(); await expect(set.locator('[data-ph-set]')).toHaveAttribute('data-ph-set', 'done'); await expect(set.locator('[data-ph-head]')).toHaveText('كل صور المنتجات جاهزة'); await expect(set.locator('[data-ph-prepare]')).toHaveCount(0);
  expect(mock.photos.rows.every((r) => r.print && r.print.length === 344 && r.by === ADMIN)).toBe(true); expect(mock.photos.calls.filter((c) => c.fn === 'site')).toHaveLength(1); // the addresses no pull had read, first
  expect(mock.photos.calls.filter((c) => c.fn === 'thumbs').flatMap((c) => c.urls).every((u) => u.startsWith(PIC + 'photo-'))).toBe(true);
  // the chat: the suggestion opens the files, and the answer comes by itself — no words needed
  const P = await chat(page); const fc = page.waitForEvent('filechooser'); await P.locator('.mk-agent-chips .chip', { hasText: 'دوّر على منتج بصورته' }).click(); await (await fc).setFiles(file('عميلة.png', phone(2)));
  const card = P.locator('[data-ph-card]'); await expect(card).toBeVisible({ timeout: 20000 }); await expect(P.locator('.mk-msg.user').last()).toContainText('عميلة.png');
  const hit = card.locator('[data-ph-product="9802"]'); await expect(hit).toContainText('ده المنتج'); await expect(hit.locator('.ph-name')).toHaveText('Wool Kilim Rug'); await expect(hit.locator('.ph-ar')).toHaveText('كليم صوف');
  expect((await hit.locator('.ph-chip').allInnerTexts()).map(bare)).toEqual(['100×200 سم', 'أحمر', '2,400 ج.م']); await expect(hit.locator('.ph-kvs')).toContainText('Antikiano'); await expect(hit.locator('.ph-sku')).toContainText('IBTPH9802'); await expect(hit.locator('.ph-kvs')).toContainText('بيتعمل بالطلب');
  await expect(hit.locator('[data-ph-site]')).toHaveAttribute('href', 'https://shop.test/product/p9802/');
  // what goes to the customer: his words, his size — never the maker or the SKU
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); await hit.locator('[data-ph-reply]').click(); await expect(page.locator('.toast', { hasText: 'الرد اتنسخ' })).toBeVisible();
  const said = await page.evaluate(() => navigator.clipboard.readText()); expect(said).toBe('أهلًا بحضرتك 👋\nالمنتج ده «كليم صوف»\nالمقاس: \u200e100×200 سم\nاللون: أحمر\nالسعر: 2,400 ج.م\nمتاح بالطلب — بيتعمل مخصوص لحضرتك.\nصوره وتفاصيله: https://shop.test/product/p9802/\nتحب نسجّل لحضرتك الأوردر؟');
  // «افتح المنتج» = its page behind a popup, and back to the chat
  await hit.locator('[data-ph-open="9802"]').click(); await page.locator('.modal[data-mk-link]').getByRole('button', { name: 'افتح صفحة المنتج' }).click(); await expect(page).toHaveURL(/#products-edit-9802/); await page.getByRole('button', { name: 'رجوع للشات' }).click(); await expect(page).toHaveURL(/#ai/); await expect(P.locator('[data-ph-product="9802"]')).toBeVisible();
  // under it the nearest, if it is not the one: four, then more; a press on one shows it instead
  await expect(card.locator('[data-ph-near]')).toHaveCount(4); await card.locator('[data-ph-more]').click(); await expect(card.locator('[data-ph-near]')).toHaveCount(9); await expect(card.locator('[data-ph-more]')).toHaveCount(0);
  expect(asked()).toEqual([]); expect(JSON.stringify(mock.mkt.writes).length).toBeLessThan(20000); // the picture itself is in no write of the chat's
});

test('a photo of nothing of ours: «مش متأكد» with the nearest ones — a press on one brings its data and its reply, the first list stays; a page of lines finds nothing and says what to do', async ({ page, context }) => {
  await begin(page); await prepared(page); const P = await chat(page); await send(page, file('قريبة.png', plain(33)), 'ده عندنا؟');
  const card = P.locator('[data-ph-card]'); await expect(card.locator('[data-ph-kind="unsure"]')).toBeVisible({ timeout: 20000 }); await expect(P.locator('.mk-msg.ai').last()).toContainText('مش متأكد أنهي واحد فيهم'); await expect(card.locator('[data-ph-product]')).toHaveCount(0);
  const near = card.locator('[data-ph-near]'); await expect(near).toHaveCount(6); const ids = await near.evaluateAll((L) => L.map((x) => x.getAttribute('data-ph-near'))); const id = ids.find((x) => !['9805', '9806'].includes(x)); await card.locator('[data-ph-near="' + id + '"]').click(); const hit = card.locator('[data-ph-product="' + id + '"]'); await expect(hit).toContainText('اللي اخترته'); await expect(hit.locator('[data-ph-reply]')).toBeFocused(); await expect(near).toHaveCount(6); await expect(card.locator('[data-ph-near="' + id + '"]')).toHaveCount(0); await expect(P.locator('.mk-msg.ai').last()).toContainText('تمام — ده اللي اخترته');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); await hit.locator('[data-ph-reply]').click(); await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('https://shop.test/product/p' + id + '/');
  await send(page, file('ورقة.png', lines()), 'ده أنهي منتج؟'); await expect(P.locator('.mk-msg.ai').last()).toContainText('مالقيتش منتج عندنا شبه الصورة دي. جرّب صورة أوضح للمنتج نفسه، أو اكتبلي اسمه أو الـ SKU.', { timeout: 20000 }); expect(asked()).toEqual([]);
  await expect(P.locator('.mk-msg.user').last()).toContainText('ده أنهي منتج؟'); await expect(P.locator('.mk-msg.user').last()).toContainText('ورقة.png');
});

test('one photo on two sizes of a product: both, each with its size and price, one reply for the two; a press on a size = that one alone', async ({ page, context }) => {
  await begin(page); await prepared(page); const P = await chat(page); await send(page, file('معلقة.png', plain(3)));
  const card = P.locator('[data-ph-card]'); const both = card.locator('[data-ph-product="9803 9804"]'); await expect(both).toBeVisible({ timeout: 20000 }); await expect(both).toContainText('نفس الصورة على منتجين'); await expect(both.locator('[data-ph-one]')).toHaveCount(2);
  expect((await both.locator('[data-ph-one]').allInnerTexts()).map((t) => bare(t).replace(/\s*\n\s*/g, ' | '))).toEqual(['45×70 سم · بيج | IBTPH9803 | 780 ج.م | بيتعمل بالطلب', '60×110 سم · بيج | IBTPH9804 | 990 ج.م | بيتعمل بالطلب']); await expect(card.locator('[data-ph-open]')).toHaveCount(0);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); await both.locator('[data-ph-reply]').click(); await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/«معلقة بوهو» موجود بأكتر من اختيار:\n• \u200e45×70 سم · بيج · 780 ج\.م\n.*p9803\/\n• \u200e60×110 سم · بيج · 990 ج\.م\n.*p9804\/\nتحب أنهي واحد/);
  await both.locator('[data-ph-one="9804"]').click(); const one = card.locator('[data-ph-product="9804"]'); await expect(one).toContainText('اللي اخترته'); await expect(one.locator('[data-ph-open="9804"]')).toBeVisible(); await expect(card.locator('[data-ph-near="9803"]')).toBeVisible();
});

test('three photos in one message: each its own answer, a draft and one out of stock said as they are', async ({ page }) => {
  await begin(page); await prepared(page); const P = await chat(page); await send(page, [file('1.png', plain(4)), file('2.png', lines()), file('3.png', phone(6))], 'بكام دول');
  const card = P.locator('[data-ph-card="3"]'); await expect(card).toBeVisible({ timeout: 20000 }); await expect(P.locator('.mk-msg.ai').last()).toContainText('لقيت 2 من 3 صور:'); await expect(card.locator('[data-ph-shot]')).toHaveCount(3);
  await expect(card.locator('[data-ph-shot="0"] [data-ph-product="9805"]')).toContainText('مسودة'); await expect(card.locator('[data-ph-shot="0"] [data-ph-site]')).toHaveCount(0); await expect(card.locator('[data-ph-shot="1"]')).toContainText('الصورة 2'); await expect(card.locator('[data-ph-shot="1"]')).toContainText('مالقيتش منتج شبهها');
  await expect(card.locator('[data-ph-shot="2"] [data-ph-product="9806"]')).toContainText('نفد على الموقع'); expect(asked()).toEqual([]);
});

test('words that want something else of a picture: nothing of ours in it = the outside assistant with the picture, as before; a product found = its card first, and the rest by a press', async ({ page }) => {
  await begin(page); await prepared(page); const P = await chat(page); await send(page, file('محادثة.png', lines()), 'لخصلي المحادثة دي'); await expect.poll(() => asked().length, { timeout: 20000 }).toBe(1); expect(asked()[0].files).toEqual(['image:محادثة.png']); expect(asked()[0].question).toBe('لخصلي المحادثة دي'); await expect(P.locator('[data-ph-card]')).toHaveCount(0);
  await expect(P.locator('.mk-msg.user')).toHaveCount(1); await expect(P.locator('[data-mk-thinking]')).toHaveCount(0);
  await send(page, file('منتج.png', phone(1)), 'اكتبلي اعتذار للعميلة عن التأخير'); const card = P.locator('[data-ph-card]'); await expect(card.locator('[data-ph-product="9801"]')).toBeVisible({ timeout: 20000 }); expect(asked()).toHaveLength(1);
  await card.locator('[data-ph-outside]').click(); await expect.poll(() => asked().length).toBe(2); expect(asked()[1].files).toEqual(['image:منتج.png']); await expect(card.locator('[data-ph-outside]')).toHaveCount(0);
});

test('before the photos\' table is there, and for a member who does not see the products: a picture goes on to the outside assistant as it always did', async ({ page, browser }) => {
  await begin(page, { photos: false }); let P = await chat(page); await send(page, file('عميلة.png', phone(2)), 'ده بكام؟'); await expect.poll(() => asked().length, { timeout: 20000 }).toBe(1); expect(asked()[0].files).toEqual(['image:عميلة.png']); await expect(P.locator('[data-ph-card]')).toHaveCount(0); expect(mock.unhandled).toEqual([]);
  const ctx = await browser.newContext({ locale: 'ar-EG' }); const two = await ctx.newPage(); two.on('pageerror', (e) => pageErrors.push(e.message)); await begin(two, { mktAiAccess: { cs: { ops: ['manager', 'employee'] } }, prep: (m) => { m.profiles.find((x) => x.email === OPS).custom_perms = { 'products.view': 'N' }; } }, OPS);
  P = await chat(two); await send(two, file('عميلة.png', phone(2)), 'ده بكام؟'); await expect.poll(() => asked().length, { timeout: 20000 }).toBe(1); expect(asked()[0].files).toEqual(['image:عميلة.png']); await expect(P.locator('[data-ph-card]')).toHaveCount(0); await ctx.close();
});

test('the photos not prepared yet: the answer says so, and the admin goes to their settings from it; a few new photos are prepared by the search itself, before its answer', async ({ page }) => {
  const more = Array.from({ length: 60 }, (_, i) => PIC + 'photo-' + (100 + i) + '.webp'); await begin(page, { prep: (m) => { more.forEach((url, i) => m.photos.rows.push({ id: 900 + i, product_id: 9807, url, print: null, tries: 0, at: null })); } });
  const P = await chat(page); await send(page, file('عميلة.png', phone(2))); const said = P.locator('.mk-msg.ai').last(); await expect(said).toContainText('صور المنتجات لسه مااتجهّزتش للبحث بالصورة'); expect(mock.photos.calls.some((c) => c.fn === 'thumbs')).toBe(false);
  await P.locator('[data-ph-go-set]').click(); await page.locator('.modal[role=dialog]', { hasText: 'المنتج من صورته' }).getByRole('button', { name: /الإعدادات/ }).click(); const set = page.locator('[data-ph-settings]'); await expect(set).toBeVisible(); await expect(set.locator('[data-ph-head]')).toHaveText('71 صورة مستنية التجهيز');
  await set.locator('[data-ph-prepare]').click(); await expect(set.locator('[data-ph-set]')).toHaveAttribute('data-ph-set', 'done', { timeout: 20000 });
  // a product added after that (the site's pull put its photo in the table): whoever searches next prepares it
  mock.photos.rows.push({ id: 990, product_id: 9809, url: PIC + 'photo-21.webp', print: null, tries: 0, at: null }); mock.photos.calls.length = 0;
  await chat(page); await send(page, file('جديدة.png', phone(21))); await expect(P.locator('[data-ph-card]').last().locator('[data-ph-product="9809"]')).toBeVisible({ timeout: 20000 }); expect(mock.photos.calls.filter((c) => c.fn === 'thumbs').map((c) => c.urls)).toEqual([[PIC + 'photo-21.webp']]); expect(mock.photos.rows.find((r) => r.id === 990).print).toHaveLength(344);
});

test('a member who may only see the products: a new product\'s photo is prepared on their own device alone — found, nothing written, kept for the next visit, gone once the team has it', async ({ page, browser }) => {
  await begin(page); await prepared(page); const team = mock.photos.rows.map((r) => ({ ...r })); expect(mock.photos.calls.some((c) => c.fn === 'product_prints_put')).toBe(true);
  const ctx = await browser.newContext({ locale: 'ar-EG' }); const two = await ctx.newPage(); two.on('pageerror', (e) => pageErrors.push(e.message)); const NEW = PIC + 'photo-21.webp'; const calls = (fn) => mock.photos.calls.filter((c) => c.fn === fn);
  await begin(two, { mktAiAccess: { cs: { ops: ['manager', 'employee'] } }, prep: (m) => { m.photos.rows = team.concat({ id: 990, product_id: 9809, url: NEW, print: null, tries: 0, at: null }); m.profiles.find((x) => x.email === OPS).custom_perms = { 'products.view': 'F', 'products.edit': 'N' }; } }, OPS);
  const look = async () => { const P = await chat(two); const card = P.locator('[data-ph-card]'); const had = await card.count(); await send(two, file('جديدة.png', phone(21))); await expect(card).toHaveCount(had + 1, { timeout: 20000 }); await expect(card.last().locator('[data-ph-product="9809"]')).toBeVisible(); }; // this photo's own answer, not the one before it
  await look(); expect(calls('thumbs').map((c) => c.urls)).toEqual([[NEW]]); expect(calls('product_prints_put')).toEqual([]); expect(mock.photos.rows.find((r) => r.id === 990)).toMatchObject({ print: null, tries: 0 });
  // the next visit on this device: found with nothing prepared again
  await two.reload(); await expect(two.locator('#root')).toBeVisible(); await look(); expect(calls('thumbs')).toHaveLength(1); expect(calls('product_prints_put')).toEqual([]);
  // whoever may edit the products searched since (or «كمّل تجهيز الصور»): the team's print answers, this device's own is gone
  const row = mock.photos.rows.find((r) => r.id === 990); row.print = await two.evaluate(async () => { const M = window.IBPhotoMatch; const p = await window.IBProductPhotos.prints(M.VERSION); return M.encode(p.prints.slice(-M.DIMS)); }); row.at = Date.now(); await look();
  await expect.poll(() => two.evaluate(() => new Promise((res) => { const q = window.indexedDB.open('ib-product-photos', 1); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('own'); g.onsuccess = () => { q.result.close(); res(g.result.photos.length); }; }; }))).toBe(0); expect(calls('thumbs')).toHaveLength(1); await ctx.close();
});

test('the settings\' card: stopped and gone on from where it was, the photos the site did not give are tried again, a site that is down is said', async ({ page }) => {
  const more = Array.from({ length: 170 }, (_, i) => PIC + 'photo-' + (100 + i) + '.webp'); await begin(page, { prep: (m) => { more.forEach((url, i) => m.photos.rows.push({ id: 700 + i, product_id: 9807, url, print: null, tries: 0, at: null })); m.photos.gone.add(PIC + 'photo-150.webp'); m.photos.rows.find((r) => r.url.endsWith('photo-150.webp')).tries = 2; } });
  await page.evaluate(() => window.IBPages.all().settings.api.openAgents('cs')); const set = page.locator('[data-ph-settings]'); const st = set.locator('[data-ph-set]'); await expect(set.locator('[data-ph-head]')).toHaveText('181 صورة مستنية التجهيز');
  let go = null; const later = new Promise((res) => { go = res; }); mock.photos.hold = (n) => (n > 2 ? later : null); // the site's third answer waits: «وقّف» is pressed while it still runs, on any machine
  await set.locator('[data-ph-prepare]').click(); await expect(set.locator('[data-ph-head]')).toHaveText('48 صورة جاهزة من 181'); await expect(set.locator('[data-ph-note]')).toContainText('بنجهّز الصور — فاضل'); await expect(set.locator('[data-ph-stop]')).toBeFocused(); await set.locator('[data-ph-stop]').click();
  await expect(set.locator('[data-ph-note]')).toContainText('بنقف بعد الصور اللي في إيدينا'); await expect(set.locator('[data-ph-stop]')).toBeDisabled(); mock.photos.hold = null; go(); await expect(set.locator('[data-ph-prepare]')).toHaveText('كمّل تجهيز الصور', { timeout: 15000 }); await expect(set.locator('[data-ph-note]')).toContainText('وقفت — اللي اتجهّز محفوظ'); await expect(set.locator('[data-ph-prepare]')).toBeFocused(); // the keyboard follows the button that took the pressed one's place
  expect(mock.photos.rows.filter((r) => r.print)).toHaveLength(96); // the two in hand were finished and kept, nothing after them was asked for
  await set.locator('[data-ph-prepare]').click(); await expect(st).toHaveAttribute('data-ph-set', 'done', { timeout: 30000 }); expect(mock.photos.rows.filter((r) => r.print)).toHaveLength(180); const bad = set.locator('[data-ph-bad="1"]'); await expect(bad).toContainText('صورة واحدة الموقع مابعتهاش');
  mock.photos.gone.clear(); await bad.locator('[data-ph-again]').click(); await expect(set.locator('[data-ph-bad]')).toHaveCount(0, { timeout: 15000 }); await expect(set.locator('[data-ph-note]')).toContainText('181 صورة'); expect(mock.photos.rows.every((r) => r.print)).toBe(true);
  // the site does not answer: said, what is done stays, and «كمّل» goes on
  mock.photos.unread = 5; mock.photos.down = true; await page.evaluate(() => window.IBPhotoSearch.count()); await expect(set.locator('[data-ph-prepare]')).toHaveText('كمّل تجهيز الصور'); await set.locator('[data-ph-prepare]').click(); await expect(set.locator('[data-ph-note]')).toContainText('الموقع ماردّش', { timeout: 15000 }); await expect(set.locator('[data-ph-note]')).toContainText('اللي اتجهّز محفوظ');
});

test('«بصورة» in the products step — the operations assistant\'s and the header\'s: the nearest products to pick from, nothing picked by itself, a pasted picture too', async ({ page }) => {
  await begin(page); await prepared(page); const P = await chat(page, /التشغيل/); await P.locator('#mk-ask').fill('امسح منتج'); await P.locator('[data-mk-ask]').click(); const step = P.locator('[data-cf="trash"]'); await expect(step).toBeVisible();
  const by = async (box, f) => { const fc = page.waitForEvent('filechooser'); await box.locator('[data-cf-photo]').click(); await (await fc).setFiles(f); };
  await by(step, file('معلقة.png', phone(3))); const got = step.locator('[data-cf-product]'); await expect(got.first()).toBeVisible({ timeout: 20000 }); expect((await got.evaluateAll((L) => L.slice(0, 2).map((x) => x.getAttribute('data-cf-product')))).sort()).toEqual(['9803', '9804']); await expect(step.locator('[data-cf-shot]')).toBeVisible();
  await expect(step.locator('[data-cf-pcard]')).toHaveCount(0); await expect(step.locator('[data-cf-all]')).toHaveCount(0); await step.locator('[data-cf-product="9804"]').click(); await expect(step.locator('[data-cf-pcard]')).toHaveCount(1); await expect(step.locator('[data-cf-next]')).toBeEnabled();
  await by(step, file('ورقة.png', lines())); await expect(step.locator('[data-cf-photo-none]')).toContainText('مالقيتش منتج', { timeout: 20000 }); await expect(step.locator('[data-cf-pcard]')).toHaveCount(1); expect((mock.productWrites || []).length).toBe(0); expect(asked()).toEqual([]);
  // the header's popup opens on the assistant last talked to, its steps where they were; its manager walks the same step — a picture pasted in the box is a search by it
  await page.evaluate(() => { location.hash = '#dashboard'; }); await page.locator('.ai-btn').first().click(); const A = page.locator('.ai-panel'); await expect(A.locator('[data-cf="trash"] [data-cf-pcard]')).toHaveCount(1); await A.getByRole('tab', { name: 'المدير العام' }).click(); await A.locator('.ai-input').fill('عدّل منتج'); await A.locator('.ai-input').press('Enter'); const two = A.locator('[data-cf="productEdit"]'); await expect(two.locator('[data-cf-in]')).toBeVisible();
  await two.locator('[data-cf-in]').evaluate((el, d) => { const s = atob(d); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i += 1) u[i] = s.charCodeAt(i); const t = new DataTransfer(); t.items.add(new File([u], 'image.png', { type: 'image/png' })); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: t, bubbles: true, cancelable: true })); }, plain(12).toString('base64'));
  await expect(two.locator('[data-cf-product="9810"]')).toBeVisible({ timeout: 20000 }); await expect(two.locator('[data-cf-product]').first()).toHaveAttribute('data-cf-product', '9810');
});

test('«المعلم الذكي»: «إزاي أعرف منتج من صورته» walks it on the screen — the assistant, the photo (the member\'s own file), then the ring on the product found', async ({ page }) => {
  await begin(page); await prepared(page); await chat(page, 'المعلم الذكي'); await pg(page).locator('#mk-ask').fill('إزاي أعرف منتج من صورته؟'); await pg(page).locator('[data-mk-ask]').click(); const tip = page.locator('.ibt-tip'); await expect(tip).toBeVisible(); await expect(tip).toContainText('خدمة العملاء الذكية');
  const press = (sel) => expect.poll(() => page.evaluate((q) => { const el = window.IBTour._test.el(); if (!el || !el.isConnected || !el.matches(q)) return false; el.click(); return true; }, sel)).toBe(true); await press('[role="tab"]'); // the thing ringed, once it is the one in the page
  // the chat draws its suggestions again (a read that came back) and the member's press lands on the new one before the ring is on it: the tour goes on with it
  await expect(tip).toContainText('دوّر على منتج بصورته'); await expect.poll(() => page.evaluate(() => { const el = window.IBTour._test.el(); return !!el && el.isConnected && el.hasAttribute('data-mk-photo'); })).toBe(true); const fc = page.waitForEvent('filechooser');
  expect(await page.evaluate(() => { const old = window.IBTour._test.el(); window.IBPages.render('ai'); document.querySelector('#pg-ai [data-mk-photo]').click(); return { redrawn: !old.isConnected, waiting: window.IBTour._test.now().waiting }; })).toEqual({ redrawn: true, waiting: true });
  await expect(tip).toContainText('والسيستم بيدوّر عليها لوحده'); await (await fc).setFiles(file('عميلة.png', phone(2)));
  await expect(tip).toContainText('ده المنتج بمقاسه', { timeout: 20000 }); expect(await page.evaluate(() => window.IBTour._test.el().getAttribute('data-ph-product'))).toBe('9802'); await tip.getByRole('button', { name: 'التالي' }).click(); await expect(tip).toContainText('كده عرفت تجيب أي منتج من صورته');
});

// app/.htaccess's Content-Security-Policy, put on the page here (npm run serve does not read .htaccess): the engine is WebAssembly from js/vendor
const CSP = /Header always set Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('../../app/.htaccess', import.meta.url), 'utf8'))[1];
test('under the production CSP the engine opens and finds the product — nothing refused', async ({ page }) => {
  const refused = []; page.on('console', (m) => { if (/Refused to|Content Security Policy/i.test(m.text())) refused.push(m.text()); });
  await page.route((url) => url.port === '4173' && /^\/(index\.html)?$/.test(url.pathname), async (route) => { const res = await route.fetch(); await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  await begin(page); await prepared(page); const P = await chat(page); await send(page, file('عميلة.png', phone(1))); await expect(P.locator('[data-ph-product="9801"]')).toBeVisible({ timeout: 20000 }); expect(refused).toEqual([]);
});

// a phone and a tablet: the answer opens at its own start, the card takes the chat's width, nothing scrolls sideways; the settings' card too
for (const [w, h] of [[390, 844], [820, 1180]]) {
  test('on ' + w + ' wide: the answer from its start, the card inside the chat, the settings\' card in the page', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'ar-EG', viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); const page = await ctx.newPage(); page.on('pageerror', (e) => pageErrors.push(e.message)); await begin(page); await page.evaluate(() => window.IBPages.all().settings.api.openAgents('cs')); const set = page.locator('[data-ph-settings]');
    await set.locator('[data-ph-prepare]').click(); await expect(set.locator('[data-ph-set]')).toHaveAttribute('data-ph-set', 'done', { timeout: 20000 }); const inside = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1; }); expect(await inside(set)).toBe(true);
    const P = await chat(page); await send(page, file('عميلة.png', phone(2)), 'بكام دي؟'); const card = P.locator('[data-ph-card]'); await expect(card.locator('[data-ph-product="9802"]')).toBeVisible({ timeout: 20000 }); expect(await inside(card)).toBe(true); await expect(card.locator('.ph-name')).toBeInViewport();
    const tap = await card.locator('.ph-acts .btn').evaluateAll((L) => L.map((x) => Math.round(x.getBoundingClientRect().height))); expect(Math.min(...tap)).toBeGreaterThanOrEqual(36); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); await ctx.close();
  });
}
